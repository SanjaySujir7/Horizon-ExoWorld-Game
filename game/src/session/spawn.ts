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
    const stride = 64
    const maxRings = 12
    const probes = [[-4, -4], [0, -4], [4, -4], [-4, 0], [4, 0], [-4, 4], [0, 4], [4, 4]]
    let bestScore = Infinity
    let best: [number, number, number] = [8.5, generator.heightAt(8, 8) + 1.01, 8.5]
    for (let radius = 0; radius <= maxRings; radius++) {
        for (let i = -radius; i <= radius; i++) for (let k = -radius; k <= radius; k++) {
            if (Math.max(Math.abs(i), Math.abs(k)) !== radius) continue
            const x = 8 + i * stride, z = 8 + k * stride
            const height = generator.heightAt(x, z)
            let min = height, max = height
            for (const [dx, dz] of probes) {
                const neighbor = generator.heightAt(x + dx, z + dz)
                min = Math.min(min, neighbor)
                max = Math.max(max, neighbor)
            }
            const onGrass = generator.surfaceAt(x, z) === GRASS
            const relief = max - min
            const score = relief + (onGrass ? 0 : 2)
            const blocked = (score < bestScore || (onGrass && relief <= 1)) &&
                (generator.hasTreeAt(x, z) || !hasVoxelClearance(generator, x, height + 1, z))
            if (blocked) continue
            if (score < bestScore) {
                bestScore = score
                best = [x + 0.5, height + 1.01, z + 0.5]
            }
            if (onGrass && relief <= 1) return [x + 0.5, height + 1.01, z + 0.5]
        }
    }
    return best
}
