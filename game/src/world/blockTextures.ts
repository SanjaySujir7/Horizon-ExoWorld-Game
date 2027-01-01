const texture = (path: string) => `${import.meta.env.BASE_URL}textures/blocks/${path}`

// Material name -> texture URL. Extra names (not standalone blocks) are used for
// face-only materials such as grass sides and wood tops. Every texture is loaded
// directly (no atlas); replace any generated fallback PNG with new art if desired.
export const MATERIAL_TEXTURES = {
    // Supplied 16x16 pixel-art textures.
    luminous_grass: texture('top/alien_grass_top_16x16_s1337.png'),
    luminous_grass_side: texture('sides/alien_grass_side_16x16_s1337.png'),
    crimson_sand: texture('top/alien_crimson_sand_16x16_s1337.png'),
    crimson_sand_side: texture('sides/alien_crimson_sand_side_16x16_s1337.png'),
    voidstone: texture('top/alien_voidstone_top_16x16_s1337.png'),
    voidstone_side: texture('sides/alien_voidstone_side_16x16_s1337.png'),
    lumora_wood: texture('sides/lumora_bark_side_16x16_s1337.png'),
    lumora_wood_top: texture('top/lumora_bark_top_16x16_s1337.png'),

    // Generated 16x16 fallbacks for materials without supplied art yet.
    exostone: texture('generated/exostone.png'),
    exosoil: texture('generated/exosoil.png'),
    regolith: texture('generated/regolith.png'),
    stratastone: texture('generated/stratastone.png'),
    deepstone: texture('generated/deepstone.png'),
    abyssal_slate: texture('generated/abyssal_slate.png'),
    corestone: texture('generated/corestone.png'),
    basalt: texture('generated/basalt.png'),
    pale_shale: texture('generated/pale_shale.png'),
    lumora_leaves: texture('generated/lumora_leaves.png'),
} as const
