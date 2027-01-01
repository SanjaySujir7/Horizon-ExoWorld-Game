import { AIR } from './blocks'

// Keys are chunk origins; offsets use NOA's x/y/z array order.
export type DugBlocks = Record<string, number[]>

export function isDugBlocks(value: unknown, size: number): value is DugBlocks {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false
    return Object.entries(value).every(([key, offsets]) => {
        const coords = key.split(',').map(Number)
        return coords.length === 3 && coords.join(',') === key &&
            coords.every(n => Number.isSafeInteger(n) && n % size === 0) &&
            Array.isArray(offsets) && offsets.length <= size ** 3 &&
            offsets.every(n => Number.isInteger(n) && n >= 0 && n < size ** 3)
    })
}

export function recordDig(edits: DugBlocks, size: number, x: number, y: number, z: number): void {
    const ox = Math.floor(x / size) * size
    const oy = Math.floor(y / size) * size
    const oz = Math.floor(z / size) * size
    const offsets = edits[`${ox},${oy},${oz}`] ??= []
    offsets.push(((x - ox) * size + y - oy) * size + z - oz)
}

export function applyDigs(voxels: Uint16Array, offsets: number[]): void {
    for (const offset of offsets) voxels[offset] = AIR
}
