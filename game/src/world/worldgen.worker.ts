import { createGenerator } from './generator'
import type { GeneratorVersion } from './generatorVersion'
import type { ChunkFill } from './worldgen'

export type ChunkRequest = { x: number; y: number; z: number; size: number }
type WorldgenRequest = { chunks: ChunkRequest[]; seed: number; version: GeneratorVersion }
export type WorldgenResponse = ChunkFill

// Minimal typing for the worker global, so this file compiles under the DOM lib
const ctx = self as unknown as {
    onmessage: ((e: MessageEvent<WorldgenRequest>) => void) | null
    postMessage(msg: WorldgenResponse[], transfer: Transferable[]): void
}

// Each worker belongs to one world's pool for its entire lifetime.
let generator: ReturnType<typeof createGenerator>
ctx.onmessage = (e) => {
    const { chunks, seed, version } = e.data
    generator ??= createGenerator(seed, version)
    const transfer: Transferable[] = []
    const results = chunks.map(({ x, y, z, size }) => {
        const result = generator.fillChunk(x, y, z, size)
        if (result.voxels) transfer.push(result.voxels.buffer)
        return result
    })
    ctx.postMessage(results, transfer)
}
