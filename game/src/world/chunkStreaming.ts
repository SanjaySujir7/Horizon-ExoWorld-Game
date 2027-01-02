import type { Engine } from 'noa-engine'
import type { GeneratorVersion } from './generatorVersion'
import { WorldgenPool } from './worldgenPool'
import { applyBlockEdits, type BlockEdits } from './dugBlocks'

export function startChunkStreaming(noa: Engine, seed: number, version: GeneratorVersion, edits: BlockEdits): () => number {
    type ChunkArray = {
        shape: [number, number, number]
        data: Uint16Array
    }

    type WorldEvents = {
        on(event: 'worldDataNeeded', cb: (id: string, data: ChunkArray, x: number, y: number, z: number) => void): void
        on(event: 'chunkBeingRemoved', cb: (id: string) => void): void
    }

    const workerCount = Math.max(2, Math.min(6, (navigator.hardwareConcurrency || 4) - 1))
    const pool = new WorldgenPool(workerCount, seed, version)
    const loadedChunks = new Set<string>()
    const worldEvents = noa.world as unknown as WorldEvents

    worldEvents.on('chunkBeingRemoved', (id) => {
        loadedChunks.delete(id)
    })

    worldEvents.on('worldDataNeeded', (id, data, x, y, z) => {
        const size = data.shape[0]
        pool.generate(x, y, z, size, ({ fill, voxels }) => {
            const chunkEdits = edits[`${x},${y},${z}`]
            if (fill >= 0 && (!chunkEdits || chunkEdits.size === 0)) {
                // entire chunk is one block type (all air / all stone) -> Noa fast path
                noa.world.setChunkData(id, data, null, fill)
            } else {
                if (voxels) data.data.set(voxels)
                else data.data.fill(fill)
                if (chunkEdits && chunkEdits.size > 0) applyBlockEdits(data.data, chunkEdits)
                noa.world.setChunkData(id, data)
            }
            loadedChunks.add(id)
        })
    })

    return () => loadedChunks.size
}
