// Minimal, deterministic voxel worldgen.
// No textures, no biomes — just gentle hills from seeded value noise.

import { AIR, STONE, DIRT, GRASS, SAND } from './blocks'

const SEED = 1337
const SEA_LEVEL = 9

/** Integer hash -> [0, 1) */
function hash2(x: number, z: number, seed: number): number {
    let h = Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(seed, 1442695041)
    h = Math.imul(h ^ (h >>> 13), 1274126177)
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

function smooth(t: number): number {
    return t * t * (3 - 2 * t)
}

function valueNoise(x: number, z: number, seed: number): number {
    const x0 = Math.floor(x)
    const z0 = Math.floor(z)
    const fx = smooth(x - x0)
    const fz = smooth(z - z0)
    const a = hash2(x0, z0, seed)
    const b = hash2(x0 + 1, z0, seed)
    const c = hash2(x0, z0 + 1, seed)
    const d = hash2(x0 + 1, z0 + 1, seed)
    return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz
}

/** Surface height (top solid voxel y) at world column x, z */
export function heightAt(x: number, z: number, seed = SEED): number {
    const big = valueNoise(x / 64, z / 64, seed)
    const small = valueNoise(x / 20, z / 20, seed + 17)
    const n = big * 0.7 + small * 0.3
    return Math.floor(4 + n * 16) // 4 .. 20
}

/** Voxel ID for a given y in a column whose surface height is `h` */
export function blockAtHeight(y: number, h: number): number {
    if (y > h) return AIR
    if (y === h) return h <= SEA_LEVEL ? SAND : GRASS
    if (y >= h - 3) return h <= SEA_LEVEL ? SAND : DIRT
    return STONE
}

/** Voxel ID at world position */
export function voxelAt(x: number, y: number, z: number): number {
    return blockAtHeight(y, heightAt(x, z))
}

export type ChunkFill = {
    /** If the whole chunk is one block type, its ID here (and voxels is null) */
    fill: number
    /** Raw voxel data in Noa's index order (i*sy*sz + j*sz + k), or null if uniform */
    voxels: Uint16Array | null
}

/**
 * Generate a whole `size`³ chunk starting at world coords (x0, y0, z0).
 * Uniform chunks (all air, all stone, ...) return just `fill` so the caller
 * can use Noa's fast path (`setChunkData(id, data, null, fillVoxelID)`).
 */
export function fillChunk(x0: number, y0: number, z0: number, size: number, seed = SEED): ChunkFill {
    // surface height only depends on x/z, so compute it once per column
    const heights = new Int32Array(size * size)
    for (let i = 0; i < size; i++) {
        for (let k = 0; k < size; k++) {
            heights[i * size + k] = heightAt(x0 + i, z0 + k, seed)
        }
    }

    const voxels = new Uint16Array(size * size * size)
    let first = -1
    let uniform = true
    let idx = 0
    for (let i = 0; i < size; i++) {
        for (let j = 0; j < size; j++) {
            const y = y0 + j
            for (let k = 0; k < size; k++, idx++) {
                const block = blockAtHeight(y, heights[i * size + k])
                voxels[idx] = block
                if (first < 0) first = block
                else if (block !== first) uniform = false
            }
        }
    }
    if (uniform) return { fill: first < 0 ? AIR : first, voxels: null }
    return { fill: -1, voxels }
}
