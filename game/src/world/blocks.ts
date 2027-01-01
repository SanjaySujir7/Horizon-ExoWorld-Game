import type { Engine } from 'noa-engine'
import type { GeneratorVersion } from './generatorVersion'

export const AIR = 0
export const STONE = 1
export const DIRT = 2
export const GRASS = 3
export const SAND = 4

export const BLOCK = {
    air: AIR, exostone: STONE, exosoil: DIRT, luminous_grass: GRASS, crimson_sand: SAND,
    voidstone: 5, regolith: 6, stratastone: 7, deepstone: 8, abyssal_slate: 9,
    corestone: 10, basalt: 11, pale_shale: 12,
    lumora_wood: 13, lumora_leaves: 14,
} as const

const colours: Record<Exclude<keyof typeof BLOCK, 'air'>, number> = {
    exostone: 0x53505f, exosoil: 0x64446f, luminous_grass: 0x46c8b4,
    voidstone: 0x292630, crimson_sand: 0xb85b43, regolith: 0x817581,
    stratastone: 0x786d83, deepstone: 0x343342, abyssal_slate: 0x25232e,
    corestone: 0x111119, basalt: 0x40383a, pale_shale: 0x9a92a1,
    lumora_wood: 0x4b3166, lumora_leaves: 0x9be86f,
}

export function registerBlocks(noa: Engine, version: GeneratorVersion): void {
    if (version !== 1) {
        for (const key of Object.keys(colours) as (keyof typeof colours)[]) {
            const rgb = colours[key]
            noa.registry.registerMaterial(key, { color: [(rgb >> 16) / 255, ((rgb >> 8) & 255) / 255, (rgb & 255) / 255] })
            noa.registry.registerBlock(BLOCK[key], { material: key })
        }
        return
    }
    noa.registry.registerMaterial('stone', { color: [0.55, 0.55, 0.58] })
    noa.registry.registerMaterial('dirt', { color: [0.45, 0.32, 0.2] })
    noa.registry.registerMaterial('grass', { color: [0.3, 0.65, 0.25] })
    noa.registry.registerMaterial('sand', { color: [0.85, 0.8, 0.6] })

    noa.registry.registerBlock(STONE, { material: 'stone' })
    noa.registry.registerBlock(DIRT, { material: 'dirt' })
    noa.registry.registerBlock(GRASS, { material: 'grass' })
    noa.registry.registerBlock(SAND, { material: 'sand' })
}
