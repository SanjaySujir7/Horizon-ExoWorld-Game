import type { Engine } from 'noa-engine'
import type { GeneratorVersion } from './generatorVersion'
import { WorldgenPool } from './worldgenPool'
import { applyDigs, type DugBlocks } from './dugBlocks'

export function startChunkStreaming(noa: Engine, seed: number, version: GeneratorVersion, edits: DugBlocks): () => number {
    type ChunkArray = {
        shape: [number, number, number]
        data: Uint16Array
    }

    type WorldEvents = {
        on(event: 'worldDataNeeded', cb: (id: string, data: ChunkArray, x: number, y: number, z: number) => void): void
    }

    const workerCount = Math.max(2, Math.min(6, (navigator.hardwareConcurrency || 4) - 1))
    const pool = new WorldgenPool(workerCount, seed, version)
    let chunksGenerated = 0

    ;(noa.world as unknown as WorldEvents).on('worldDataNeeded', (id, data, x, y, z) => {
        const size = data.shape[0]
        pool.generate(x, y, z, size, ({ fill, voxels }) => {
            const offsets = edits[`${x},${y},${z}`]
            if (fill >= 0 && !offsets) {
                // entire chunk is one block type (all air / all stone) -> Noa fast path
                noa.world.setChunkData(id, data, null, fill)
            } else {
                if (voxels) data.data.set(voxels)
                else data.data.fill(fill)
                if (offsets) applyDigs(data.data, offsets)
                noa.world.setChunkData(id, data)
            }
            chunksGenerated++
        })
    })

    return () => chunksGenerated
}
