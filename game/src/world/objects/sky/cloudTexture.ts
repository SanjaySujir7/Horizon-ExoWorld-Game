import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import type { Scene } from '@babylonjs/core/scene'

// Small tiling noise texture sampled by the sky shader for soft cloud layers.
// Kept tiny because it is generated once on the main thread at world start.
const CLOUD_TEXTURE_SIZE = 128

function hash2(x: number, y: number, seed: number): number {
    let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1274126177)
    h = Math.imul(h ^ (h >>> 13), 1274126177)
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

const smooth = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)

/** Value noise with a repeating lattice, so the resulting texture tiles seamlessly. */
function periodicNoise(x: number, y: number, period: number, seed: number): number {
    const x0 = Math.floor(x)
    const y0 = Math.floor(y)
    const fx = smooth(x - x0)
    const fy = smooth(y - y0)
    const ax = ((x0 % period) + period) % period
    const ay = ((y0 % period) + period) % period
    const bx = (ax + 1) % period
    const by = (ay + 1) % period

    const v00 = hash2(ax, ay, seed)
    const v10 = hash2(bx, ay, seed)
    const v01 = hash2(ax, by, seed)
    const v11 = hash2(bx, by, seed)
    const top = v00 + (v10 - v00) * fx
    const bottom = v01 + (v11 - v01) * fx
    return top + (bottom - top) * fy
}

function fractalNoise(u: number, v: number, basePeriod: number, octaves: number, seed: number): number {
    let value = 0
    let total = 0
    let amplitude = 1
    let period = basePeriod
    for (let octave = 0; octave < octaves; octave++) {
        value += periodicNoise(u * period, v * period, period, seed + octave * 1013) * amplitude
        total += amplitude
        amplitude *= 0.5
        period *= 2
    }
    return value / total
}

/**
 * Builds a seamless RGBA noise texture for the sky shader:
 * R = broad cloud shapes, G = medium erosion detail, B = fine wispy texture.
 */
export function createCloudTexture(scene: Scene): RawTexture {
    const size = CLOUD_TEXTURE_SIZE
    const data = new Uint8Array(size * size * 4)
    for (let y = 0; y < size; y++) {
        const v = y / size
        for (let x = 0; x < size; x++) {
            const u = x / size
            const index = (y * size + x) * 4
            data[index] = Math.round(fractalNoise(u, v, 3, 5, 17) * 255)
            data[index + 1] = Math.round(fractalNoise(u, v, 6, 4, 251) * 255)
            data[index + 2] = Math.round(fractalNoise(u, v, 12, 3, 997) * 255)
            data[index + 3] = 255
        }
    }

    const texture = RawTexture.CreateRGBATexture(
        data, size, size, scene,
        true, false, Texture.TRILINEAR_SAMPLINGMODE,
    )
    texture.name = 'cloud-noise'
    texture.wrapU = Texture.WRAP_ADDRESSMODE
    texture.wrapV = Texture.WRAP_ADDRESSMODE
    return texture
}
