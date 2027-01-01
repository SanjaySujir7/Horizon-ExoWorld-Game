import { GRASS } from '../world/blocks'
import { createGenerator } from '../world/generator'
import type { GeneratorVersion } from '../world/generatorVersion'

export function findSpawn(seed: number, version: GeneratorVersion): [number, number, number] {
    const generator = createGenerator(seed, version)
    const stride = 64
    const maxRings = 12
    const probes = [[-4, -4], [0, -4], [4, -4], [-4, 0], [4, 0], [-4, 4], [0, 4], [4, 4]]
    let bestScore = Infinity
    let best: [number, number, number] = [8.5, generator.heightAt(8, 8) + 1, 8.5]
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
            const blocked = (score < bestScore || (onGrass && relief <= 1)) && generator.hasTreeAt(x, z)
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
