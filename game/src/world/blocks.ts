import type { Engine } from 'noa-engine'
import type { GeneratorVersion } from './generatorVersion'
import { MATERIAL_TEXTURES } from './blockTextures'
import { createLuminousGrassMesh } from './objects/luminousGrass'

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
    luminous_tuft: 15,
} as const

type SolidBlockKey = Exclude<keyof typeof BLOCK, 'air' | 'luminous_tuft'>

const colours: Record<SolidBlockKey, number> = {
    exostone: 0x53505f, exosoil: 0x64446f, luminous_grass: 0x46c8b4,
    voidstone: 0x292630, crimson_sand: 0xb85b43, regolith: 0x817581,
    stratastone: 0x786d83, deepstone: 0x343342, abyssal_slate: 0x25232e,
    corestone: 0x111119, basalt: 0x40383a, pale_shale: 0x9a92a1,
    lumora_wood: 0x4b3166, lumora_leaves: 0x9be86f,
}

// Extra face-only materials that are not standalone blocks. Their colours are
// only used if a matching texture is ever removed.
const faceColours: Record<string, number> = {
    luminous_grass_side: colours.exosoil,
    crimson_sand_side: colours.crimson_sand,
    voidstone_side: colours.voidstone,
    lumora_wood_top: colours.lumora_wood,
}
const materialColours: Record<string, number> = { ...colours, ...faceColours }
const materialTextures: Record<string, string | undefined> = MATERIAL_TEXTURES

// NOA face-material order: [top, bottom, sides]. Blocks not listed here use
// the same material on every face.
const faceMaterials: Partial<Record<keyof typeof colours, string[]>> = {
    // Grass has a textured top and side; its bottom is exposed soil.
    luminous_grass: ['luminous_grass', 'exosoil', 'luminous_grass_side'],
    // Sand and voidstone have their own top and side art.
    crimson_sand: ['crimson_sand', 'crimson_sand', 'crimson_sand_side'],
    voidstone: ['voidstone', 'voidstone', 'voidstone_side'],
    // Wood uses bark top/bottom and bark on the four sides.
    lumora_wood: ['lumora_wood_top', 'lumora_wood_top', 'lumora_wood'],
}

export function registerBlocks(noa: Engine, version: GeneratorVersion): void {
    if (version !== 1) {
        for (const [name, rgb] of Object.entries(materialColours)) {
            const textureURL = materialTextures[name]
            if (textureURL) {
                noa.registry.registerMaterial(name, { textureURL })
            } else {
                noa.registry.registerMaterial(name, { color: [(rgb >> 16) / 255, ((rgb >> 8) & 255) / 255, (rgb & 255) / 255] })
            }
        }
        for (const key of Object.keys(colours) as (keyof typeof colours)[]) {
            noa.registry.registerBlock(BLOCK[key], { material: faceMaterials[key] ?? key })
        }
        // Decorative non-solid grass tuft placed exclusively in Luminous Valley.
        noa.registry.registerBlock(BLOCK.luminous_tuft, {
            solid: false,
            opaque: false,
            blockMesh: createLuminousGrassMesh(noa),
        })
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
