import type { Engine } from 'noa-engine'
import { onWorldDeleted, saveWorldState, type PlayerCheckpoint, type WorldSave } from './worldSave'

const AUTOSAVE_INTERVAL_MS = 5000

function samePlayer(a: PlayerCheckpoint | null, b: PlayerCheckpoint): boolean {
    return !!a && a.heading === b.heading && a.pitch === b.pitch &&
        a.position.every((coord, i) => coord === b.position[i])
}

export type AutosaveStateSource = {
    inventory?: () => { slots: Array<{ blockID: number; count: number }>; selected: number }
    time?: () => { timeOfDay: number; day: number }
}

export function startAutosave(noa: Engine, key: string, world: WorldSave, sources: AutosaveStateSource = {}) {
    let saveWarning = ''
    let deleted = false
    let metaVersion = 0
    let savedMetaVersion = -1
    let lastSavedPlayer: PlayerCheckpoint | null = null
    let lastSavedTime = -1
    const dirtyChunks = new Set<string>()
    let chain: Promise<unknown> = Promise.resolve()

    onWorldDeleted(otherKey => {
        if (otherKey !== key) return
        deleted = true
        saveWarning = '\nThis save was deleted. Autosave is off.'
    })

    async function persist(): Promise<boolean> {
        if (deleted) return false
        const pos = noa.entities.getPositionData(noa.playerEntity)?.position
        if (!pos) return false
        const { heading, pitch } = noa.camera
        const player: PlayerCheckpoint = {
            position: [pos[0], pos[1], pos[2]],
            heading,
            pitch,
        }
        const time = sources.time?.()
        const timeChanged = !!time && Math.abs(time.timeOfDay - lastSavedTime) > 1e-4
        const playerChanged = !samePlayer(lastSavedPlayer, player)
        if (!playerChanged && !timeChanged && savedMetaVersion === metaVersion && dirtyChunks.size === 0) return true

        // Snapshot the dirty set before awaiting so edits made during the write
        // stay queued for the next checkpoint.
        const chunks = [...dirtyChunks]
        dirtyChunks.clear()
        const version = metaVersion
        world.player = player
        if (sources.inventory) {
            const inv = sources.inventory()
            world.inventory = inv.slots
            world.selectedSlot = inv.selected
        }
        if (time) {
            world.timeOfDay = time.timeOfDay
            world.day = time.day
        }
        try {
            await saveWorldState(key, world, chunks)
            lastSavedPlayer = player
            if (time) lastSavedTime = time.timeOfDay
            savedMetaVersion = version
            saveWarning = ''
            return true
        } catch {
            for (const chunkKey of chunks) dirtyChunks.add(chunkKey)
            saveWarning = '\nAutosave unavailable: check browser storage.'
            return false
        }
    }

    function checkpoint(): Promise<boolean> {
        // Serialize writes so an older save can never land after a newer one.
        const run = chain.then(persist)
        chain = run.catch(() => false)
        return run
    }

    void checkpoint()
    setInterval(() => { void checkpoint() }, AUTOSAVE_INTERVAL_MS)
    window.addEventListener('pagehide', () => { void checkpoint() })
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) void checkpoint()
    })

    function saveSettings(): Promise<boolean> {
        metaVersion++
        return checkpoint()
    }
    return {
        checkpoint,
        saveSettings,
        markChunkDirty: (chunkKey: string) => { dirtyChunks.add(chunkKey) },
        markMetaDirty: () => { metaVersion++ },
        getWarning: () => saveWarning,
    }
}
