import { SUPPORTED_GENERATORS, type GeneratorVersion } from '../world/generatorVersion'
import { normalizeRenderDistance } from '../world/streamSettings'
import { AIR } from '../world/blocks'
import { isDugBlocks, isValidChunkKey, type BlockEdits, type DugBlocks } from '../world/dugBlocks'
import type { InventorySlot } from '../ui/hotbar'
import { openDatabase, requestToPromise, STORES, transactionComplete } from './database'

// World IDs keep the legacy prefix so existing localStorage saves can be
// migrated one-to-one (the full key becomes the IndexedDB world id).
const WORLD_KEY_PREFIX = 'horizon-craft:world:v1:'
const LEGACY_LAST_WORLD_KEY = 'horizon-craft:last-world'
const LAST_WORLD_META_KEY = 'lastWorld'
const SAVE_CHANNEL_NAME = 'horizon-exoworld:saves'

export type PlayerCheckpoint = {
    position: [number, number, number]
    heading: number
    pitch: number
}

export type WorldSave = {
    generatorVersion: GeneratorVersion
    name: string
    seed: number
    chunkSize: number
    /** Horizontal render radius in chunks. Legacy block values are migrated on load. */
    renderDistance?: number
    player: PlayerCheckpoint | null
    inventory?: InventorySlot[]
    selectedSlot?: number
    timeOfDay?: number
    day?: number
    dugBlocks?: DugBlocks
    blockEdits?: BlockEdits
}

/** Metadata persisted in the `worlds` store; chunk edits live in `chunks`. */
type WorldRecord = {
    id: string
    generatorVersion: GeneratorVersion
    name: string
    seed: number
    chunkSize: number
    renderDistance?: number
    player: PlayerCheckpoint | null
    inventory?: InventorySlot[]
    selectedSlot?: number
    timeOfDay?: number
    day?: number
    updatedAt: number
}

type ChunkRecord = {
    worldId: string
    chunkKey: string
    offsets: Uint32Array
    /** Parallel block IDs for each offset. Absent in legacy dig-only saves (all AIR). */
    blocks?: Uint32Array
}

function isWorldKey(key: unknown): key is string {
    return typeof key === 'string' && key.startsWith(WORLD_KEY_PREFIX)
}

function isCheckpoint(value: unknown): value is PlayerCheckpoint {
    if (!value || typeof value !== 'object') return false
    const player = value as Partial<PlayerCheckpoint>
    return Array.isArray(player.position) && player.position.length === 3 &&
        player.position.every(Number.isFinite) &&
        Number.isFinite(player.heading) && Number.isFinite(player.pitch)
}

function isInventory(value: unknown): value is InventorySlot[] {
    return Array.isArray(value) && value.length <= 9 && value.every(slot =>
        !!slot && typeof slot === 'object' &&
        Number.isInteger((slot as InventorySlot).blockID) && (slot as InventorySlot).blockID >= 0 &&
        Number.isInteger((slot as InventorySlot).count) && (slot as InventorySlot).count >= 0 &&
        (slot as InventorySlot).count <= 64,
    )
}

/** Validates and normalizes a world record loaded from storage or legacy JSON. */
function parseWorld(value: unknown, validateEdits: boolean): WorldSave | null {
    if (!value || typeof value !== 'object') return null
    const raw = value as Partial<WorldSave>
    const name = raw.name
    const seed = raw.seed
    const chunkSize = raw.chunkSize
    if (typeof name !== 'string' || !name.trim() || name.length > 48) return null
    if (typeof seed !== 'number' || !Number.isInteger(seed) || seed < -2147483648 || seed > 2147483647) return null
    if (chunkSize !== 16 && chunkSize !== 24 && chunkSize !== 32) return null
    if (raw.player !== null && !isCheckpoint(raw.player)) return null
    if (validateEdits && raw.dugBlocks !== undefined && !isDugBlocks(raw.dugBlocks, chunkSize)) return null
    const version = raw.generatorVersion ?? 1
    if (!SUPPORTED_GENERATORS.includes(version as GeneratorVersion)) return null

    const renderDistance = normalizeRenderDistance(raw.renderDistance, chunkSize)
    const world: WorldSave = {
        generatorVersion: version as GeneratorVersion,
        name,
        seed,
        chunkSize,
        player: raw.player,
    }
    if (renderDistance !== undefined) world.renderDistance = renderDistance
    if (isInventory(raw.inventory)) world.inventory = raw.inventory.map(s => ({ blockID: s.blockID, count: s.count }))
    if (typeof raw.selectedSlot === 'number' && Number.isInteger(raw.selectedSlot) && raw.selectedSlot >= 0 && raw.selectedSlot < 9) {
        world.selectedSlot = raw.selectedSlot
    }
    if (typeof raw.timeOfDay === 'number' && Number.isFinite(raw.timeOfDay)) {
        world.timeOfDay = ((raw.timeOfDay % 1) + 1) % 1
    }
    if (typeof raw.day === 'number' && Number.isInteger(raw.day) && raw.day >= 1) world.day = raw.day
    if (validateEdits && raw.dugBlocks !== undefined) world.dugBlocks = raw.dugBlocks
    return world
}

function toRecord(id: string, world: WorldSave): WorldRecord {
    const record: WorldRecord = {
        id,
        generatorVersion: world.generatorVersion,
        name: world.name,
        seed: world.seed,
        chunkSize: world.chunkSize,
        player: world.player,
        updatedAt: Date.now(),
    }
    if (world.renderDistance !== undefined) record.renderDistance = world.renderDistance
    if (world.inventory !== undefined) record.inventory = world.inventory
    if (world.selectedSlot !== undefined) record.selectedSlot = world.selectedSlot
    if (world.timeOfDay !== undefined) record.timeOfDay = world.timeOfDay
    if (world.day !== undefined) record.day = world.day
    return record
}

function chunkRange(worldId: string): IDBKeyRange {
    return IDBKeyRange.bound([worldId, ''], [worldId, '\uffff'])
}

/*
 * Cross-tab notification. IndexedDB has no storage event, so deleting a world
 * in one tab is broadcast to menus and running autosave loops in other tabs.
 */
let saveChannel: BroadcastChannel | null = null
if (typeof BroadcastChannel === 'function') {
    try {
        saveChannel = new BroadcastChannel(SAVE_CHANNEL_NAME)
    } catch (error) {
        console.warn('Cross-tab save notifications are unavailable', error)
    }
}

export function onWorldDeleted(listener: (key: string) => void): () => void {
    const channel = saveChannel
    if (!channel) return () => { /* No cross-tab channel in this browser. */ }
    const handler = (event: MessageEvent<unknown>) => {
        if (typeof event.data === 'string') listener(event.data)
    }
    channel.addEventListener('message', handler)
    return () => channel.removeEventListener('message', handler)
}

/*
 * Legacy localStorage migration. Valid worlds are copied into IndexedDB in one
 * transaction and only removed from localStorage after that transaction commits.
 */
async function migrateLegacySaves(): Promise<void> {
    const entries: { key: string; raw: string }[] = []
    let lastWorld: string | null = null
    try {
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i)
            if (!isWorldKey(key)) continue
            const raw = localStorage.getItem(key)
            if (raw !== null) entries.push({ key, raw })
        }
        lastWorld = localStorage.getItem(LEGACY_LAST_WORLD_KEY)
    } catch (error) {
        console.warn('Could not read legacy localStorage saves', error)
        return
    }
    if (!entries.length) return

    const migrated: { key: string; world: WorldSave }[] = []
    for (const { key, raw } of entries) {
        try {
            const world = parseWorld(JSON.parse(raw), true)
            if (world) migrated.push({ key, world })
            else console.warn('Skipping unreadable Horizon:Exoworld save:', key)
        } catch (error) {
            if (!(error instanceof SyntaxError)) throw error
            console.warn('Unreadable Horizon:Exoworld save:', key)
        }
    }
    if (!migrated.length) return

    const db = await openDatabase()
    const tx = db.transaction([STORES.worlds, STORES.chunks, STORES.meta], 'readwrite')
    const done = transactionComplete(tx)
    try {
        const worlds = tx.objectStore(STORES.worlds)
        const chunks = tx.objectStore(STORES.chunks)
        for (const { key, world } of migrated) {
            worlds.put(toRecord(key, world))
            for (const [chunkKey, offsets] of Object.entries(world.dugBlocks ?? {})) {
                if (!offsets.length) continue
                const record: ChunkRecord = { worldId: key, chunkKey, offsets: new Uint32Array(offsets) }
                chunks.put(record)
            }
        }
        const lastMigrated = lastWorld !== null && migrated.some(entry => entry.key === lastWorld)
        if (lastMigrated && lastWorld !== null) tx.objectStore(STORES.meta).put(lastWorld, LAST_WORLD_META_KEY)
    } catch (error) {
        try { tx.abort() } catch { /* Transaction already finished. */ }
        // The abort rejects the completion promise; consume it before rethrowing.
        await done.catch(() => { /* Original failure is reported below. */ })
        throw error
    }
    await done

    try {
        for (const { key } of migrated) localStorage.removeItem(key)
        if (lastWorld !== null && migrated.some(entry => entry.key === lastWorld)) {
            localStorage.removeItem(LEGACY_LAST_WORLD_KEY)
        }
    } catch (error) {
        console.warn('Could not clean up migrated localStorage saves', error)
    }
}

/** Loads every saved world's metadata (chunk edits are loaded on launch). */
export async function loadWorlds(): Promise<Map<string, WorldSave>> {
    await migrateLegacySaves()
    const db = await openDatabase()
    const tx = db.transaction(STORES.worlds, 'readonly')
    const records = await requestToPromise(tx.objectStore(STORES.worlds).getAll()) as unknown[]
    const worlds = new Map<string, WorldSave>()
    for (const record of records) {
        if (!record || typeof record !== 'object') continue
        const id = (record as { id?: unknown }).id
        if (!isWorldKey(id)) continue
        const world = parseWorld(record, false)
        if (!world) {
            console.warn('Unreadable Horizon:Exoworld save:', id)
            continue
        }
        worlds.set(id, world)
    }
    return worlds
}

/** Loads all sparse block edits for one world into deduplicated per-chunk maps. */
export async function loadWorldEdits(key: string, chunkSize: number): Promise<BlockEdits> {
    const db = await openDatabase()
    const tx = db.transaction(STORES.chunks, 'readonly')
    const records = await requestToPromise(tx.objectStore(STORES.chunks).getAll(chunkRange(key))) as unknown[]
    const edits: BlockEdits = {}
    const maxOffset = chunkSize ** 3
    for (const record of records) {
        if (!record || typeof record !== 'object') continue
        const { chunkKey, offsets, blocks } = record as Partial<ChunkRecord>
        if (typeof chunkKey !== 'string' || !isValidChunkKey(chunkKey, chunkSize) || !(offsets instanceof Uint32Array)) {
            console.warn('Skipping invalid chunk edit record for world:', key)
            continue
        }
        const hasBlocks = blocks instanceof Uint32Array && blocks.length === offsets.length
        const map = new Map<number, number>()
        for (let i = 0; i < offsets.length; i++) {
            const offset = offsets[i]
            if (offset < maxOffset) map.set(offset, hasBlocks ? blocks[i] : AIR)
        }
        if (map.size) edits[chunkKey] = map
    }
    return edits
}

export function newWorldKey(): string {
    return WORLD_KEY_PREFIX + Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
}

/**
 * Atomically saves world metadata and the listed chunk edits. Chunk edits are
 * stored as parallel Uint32Array offsets + block IDs, and removed if empty.
 */
export async function saveWorldState(key: string, world: WorldSave, chunkKeys: readonly string[]): Promise<void> {
    if (!isWorldKey(key)) throw new Error('Invalid world key')
    const db = await openDatabase()
    const tx = db.transaction([STORES.worlds, STORES.chunks], 'readwrite')
    const done = transactionComplete(tx)
    try {
        tx.objectStore(STORES.worlds).put(toRecord(key, world))
        const chunks = tx.objectStore(STORES.chunks)
        for (const chunkKey of chunkKeys) {
            const map = world.blockEdits?.[chunkKey]
            if (map?.size) {
                const offsets = new Uint32Array(map.size)
                const blocks = new Uint32Array(map.size)
                let i = 0
                for (const [offset, blockID] of map) {
                    offsets[i] = offset
                    blocks[i] = blockID
                    i++
                }
                const record: ChunkRecord = { worldId: key, chunkKey, offsets, blocks }
                chunks.put(record)
            } else {
                chunks.delete([key, chunkKey])
            }
        }
    } catch (error) {
        try { tx.abort() } catch { /* Transaction already finished. */ }
        // The abort rejects the completion promise; consume it before rethrowing.
        await done.catch(() => { /* Original failure is reported below. */ })
        throw error
    }
    await done
}

export async function deleteWorld(key: string): Promise<void> {
    if (!isWorldKey(key)) throw new Error('Invalid world key')
    const db = await openDatabase()
    const tx = db.transaction([STORES.worlds, STORES.chunks, STORES.meta], 'readwrite')
    const done = transactionComplete(tx)
    tx.objectStore(STORES.worlds).delete(key)
    tx.objectStore(STORES.chunks).delete(chunkRange(key))
    const meta = tx.objectStore(STORES.meta)
    const lastRequest = meta.get(LAST_WORLD_META_KEY)
    lastRequest.onsuccess = () => {
        if (lastRequest.result === key) meta.delete(LAST_WORLD_META_KEY)
    }
    await done
    saveChannel?.postMessage(key)
}

export async function getLastWorldId(): Promise<string | null> {
    const db = await openDatabase()
    const tx = db.transaction(STORES.meta, 'readonly')
    const value = await requestToPromise(tx.objectStore(STORES.meta).get(LAST_WORLD_META_KEY)) as unknown
    return isWorldKey(value) ? value : null
}

export async function setLastWorldId(key: string): Promise<void> {
    if (!isWorldKey(key)) throw new Error('Invalid world key')
    const db = await openDatabase()
    const tx = db.transaction(STORES.meta, 'readwrite')
    const done = transactionComplete(tx)
    tx.objectStore(STORES.meta).put(key, LAST_WORLD_META_KEY)
    await done
}
