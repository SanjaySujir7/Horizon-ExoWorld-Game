import { AIR, GRASS } from '../world/blocks'
import { createGenerator } from '../world/generator'
import type { GeneratorVersion } from '../world/generatorVersion'

const CHECK_SIZE = 16

function hasVoxelClearance(
    generator: ReturnType<typeof createGenerator>,
    wx: number,
    baseY: number,
    wz: number,
): boolean {
    const ox = Math.floor(wx / CHECK_SIZE) * CHECK_SIZE
    const oz = Math.floor(wz / CHECK_SIZE) * CHECK_SIZE
    const lx = wx - ox
    const lz = wz - oz
    // Check feet (baseY), torso (baseY + 1), and head (baseY + 2).
    for (let dy = 0; dy < 3; dy++) {
        const wy = baseY + dy
        const oy = Math.floor(wy / CHECK_SIZE) * CHECK_SIZE
        const ly = wy - oy
        const { fill, voxels } = generator.fillChunk(ox, oy, oz, CHECK_SIZE)
        const block = voxels ? voxels[(lx * CHECK_SIZE + ly) * CHECK_SIZE + lz] : fill
        if (block !== AIR) return false
    }
    return true
}

export function findSpawn(seed: number, version: GeneratorVersion): [number, number, number] {
    const generator = createGenerator(seed, version)
    // Wide search covers large biomes (biomeScale 6480) so new worlds spawn in Luminous Valley.
    const stride = 128
    const maxRings = 24
    const probes = [[-4, -4], [0, -4], [4, -4], [-4, 0], [4, 0], [-4, 4], [0, 4], [4, 4]]
    let bestGrassScore = Infinity
    let bestGrass: [number, number, number] | null = null
    let bestAnyScore = Infinity
    let bestAny: [number, number, number] = [8.5, generator.heightAt(8, 8) + 1.15, 8.5]

    for (let radius = 0; radius <= maxRings; radius++) {
        for (let i = -radius; i <= radius; i++) for (let k = -radius; k <= radius; k++) {
            if (Math.max(Math.abs(i), Math.abs(k)) !== radius) continue
            const x = 8 + i * stride, z = 8 + k * stride
            const onGrass = generator.surfaceAt(x, z) === GRASS
            // Once we've found a grass candidate, skip non-grass columns entirely.
            if (!onGrass && bestGrass) continue

            const height = generator.heightAt(x, z)
            let min = height, max = height
            for (const [dx, dz] of probes) {
                const neighbor = generator.heightAt(x + dx, z + dz)
                min = Math.min(min, neighbor)
                max = Math.max(max, neighbor)
            }
            const relief = max - min
            const blocked = generator.hasTreeAt(x, z) || !hasVoxelClearance(generator, x, height + 1, z)
            if (blocked) continue

            const candidate: [number, number, number] = [x + 0.5, height + 1.15, z + 0.5]
            if (onGrass) {
                if (relief <= 1) return candidate
                if (relief < bestGrassScore) {
                    bestGrassScore = relief
                    bestGrass = candidate
                }
            } else if (relief < bestAnyScore) {
                bestAnyScore = relief
                bestAny = candidate
            }
        }
    }
    return bestGrass ?? bestAny
}
