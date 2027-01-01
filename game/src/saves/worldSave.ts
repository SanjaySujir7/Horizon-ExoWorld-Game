import { SUPPORTED_GENERATORS, type GeneratorVersion } from '../world/generatorVersion'
import { normalizeRenderDistance } from '../world/streamSettings'
import { isDugBlocks, type DugBlocks } from '../world/dugBlocks'

const PREFIX = 'horizon-craft:world:v1:'
export const LAST_WORLD_KEY = 'horizon-craft:last-world'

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
    dugBlocks?: DugBlocks
}

function isCheckpoint(value: unknown): value is PlayerCheckpoint {
    if (!value || typeof value !== 'object') return false
    const player = value as Partial<PlayerCheckpoint>
    return Array.isArray(player.position) && player.position.length === 3 &&
        player.position.every(Number.isFinite) &&
        Number.isFinite(player.heading) && Number.isFinite(player.pitch)
}

export function loadWorlds(): Map<string, WorldSave> {
    const worlds = new Map<string, WorldSave>()
    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i)
        if (!key?.startsWith(PREFIX)) continue
        try {
            const world = JSON.parse(localStorage.getItem(key) ?? 'null') as WorldSave | null
            if (world && typeof world.name === 'string' && world.name.trim() && world.name.length <= 48 &&
                Number.isInteger(world.seed) && world.seed >= -2147483648 && world.seed <= 2147483647 &&
                [16, 24, 32].includes(world.chunkSize) && (world.player === null || isCheckpoint(world.player))) {
                if (world.generatorVersion === undefined) world.generatorVersion = 1
                if (world.dugBlocks !== undefined && !isDugBlocks(world.dugBlocks, world.chunkSize)) continue
                world.renderDistance = normalizeRenderDistance(world.renderDistance, world.chunkSize)
                if (world.renderDistance === undefined) delete world.renderDistance
                if (SUPPORTED_GENERATORS.includes(world.generatorVersion)) worlds.set(key, world)
            }
        } catch (error) {
            if (!(error instanceof SyntaxError)) throw error
            console.warn('Unreadable Horizon:Exoworld save:', key)
        }
    }
    return worlds
}

export function newWorldKey(): string {
    return PREFIX + Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
}

export function saveWorld(key: string, world: WorldSave): void {
    localStorage.setItem(key, JSON.stringify(world))
}

export function deleteWorld(key: string): void {
    if (!key.startsWith(PREFIX)) throw new Error('Invalid world key')
    if (localStorage.getItem(LAST_WORLD_KEY) === key) localStorage.removeItem(LAST_WORLD_KEY)
    localStorage.removeItem(key)
}
