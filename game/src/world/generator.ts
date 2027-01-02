import { createAlienTerrain } from './alienTerrain'
import { terrain } from './terrainConfig'
import type { GeneratorVersion } from './generatorVersion'
import * as legacy from './worldgen'

export function createGenerator(seed: number, version: GeneratorVersion) {
    if (version !== 1) {
        const biomeScale = version === 2 ? terrain.legacyBiomeScale : terrain.biomeScale
        // Explicit version check so future generator versions never alter saved v4 worlds.
        return createAlienTerrain(seed, biomeScale, version >= 4)
    }
    return {
        heightAt: (x: number, z: number) => legacy.heightAt(x, z, seed),
        surfaceAt: (x: number, z: number) => {
            const height = legacy.heightAt(x, z, seed)
            return legacy.blockAtHeight(height, height)
        },
        hasTreeAt: () => false,
        fillChunk: (x: number, y: number, z: number, size: number) => legacy.fillChunk(x, y, z, size, seed),
    }
}
