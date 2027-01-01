import { createAlienTerrain } from './alienTerrain'
import { terrain } from './terrainConfig'
import type { GeneratorVersion } from './generatorVersion'
import * as legacy from './worldgen'

export function createGenerator(seed: number, version: GeneratorVersion) {
    if (version !== 1) return createAlienTerrain(seed, version === 2 ? terrain.legacyBiomeScale : terrain.biomeScale)
    return {
        heightAt: (x: number, z: number) => legacy.heightAt(x, z, seed),
        surfaceAt: (x: number, z: number) => {
            const height = legacy.heightAt(x, z, seed)
            return legacy.blockAtHeight(height, height)
        },
        fillChunk: (x: number, y: number, z: number, size: number) => legacy.fillChunk(x, y, z, size, seed),
    }
}
