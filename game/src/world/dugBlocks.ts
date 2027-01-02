import { AIR } from './blocks'

// Legacy format kept only for validating migrated localStorage JSON saves.
export type DugBlocks = Record<string, number[]>

// Runtime sparse edit map: chunk origin key -> Map<voxelOffset, blockID> (0 = AIR).
export type BlockEdits = Record<string, Map<number, number>>

export function isValidChunkKey(key: string, size: number): boolean {
    const coords = key.split(',').map(Number)
    return coords.length === 3 && coords.join(',') === key &&
        coords.every(n => Number.isSafeInteger(n) && n % size === 0)
}

export function isDugBlocks(value: unknown, size: number): value is DugBlocks {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false
    const maxOffset = size ** 3
    return Object.entries(value).every(([key, offsets]) =>
        isValidChunkKey(key, size) &&
        Array.isArray(offsets) && offsets.length <= maxOffset &&
        offsets.every(n => Number.isInteger(n) && n >= 0 && n < maxOffset),
    )
}

/** Records any block modification (dig = AIR, place = blockID) without duplicates. */
export function recordBlockEdit(
    edits: BlockEdits,
    size: number,
    x: number,
    y: number,
    z: number,
    blockID: number,
): string {
    const ox = Math.floor(x / size) * size
    const oy = Math.floor(y / size) * size
    const oz = Math.floor(z / size) * size
    const chunkKey = `${ox},${oy},${oz}`
    const map = edits[chunkKey] ??= new Map<number, number>()
    const offset = ((x - ox) * size + y - oy) * size + z - oz
    map.set(offset, blockID)
    return chunkKey
}

/** Records a dug block (AIR) and returns the chunk key it belongs to. */
export function recordDig(edits: BlockEdits, size: number, x: number, y: number, z: number): string {
    return recordBlockEdit(edits, size, x, y, z, AIR)
}

export function applyBlockEdits(voxels: Uint16Array, chunkEdits: ReadonlyMap<number, number>): void {
    for (const [offset, blockID] of chunkEdits) voxels[offset] = blockID
}
