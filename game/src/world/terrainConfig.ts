import { BLOCK } from './blocks'

export const terrain = {
    minY: -64, maxY: 319, referenceY: 63,
    // Lattice spacing divides every supported chunk edge (16, 24, 32).
    sampleStep: 8, biomeScale: 6480, legacyBiomeScale: 720, blendWidth: 0.12, biomeGain: 0.30, continentGain: 0.44,
    continentScale: 920, continentAmplitude: 28, erosionScale: 195,
    warpScale: 420, warpAmplitude: 46,
    subsurfaceMin: 3, subsurfaceMax: 5, thicknessScale: 38,
    geologyScale: 96, boundaryVariation: 2,
    coreTop: -60, formationScale: 88, formationThreshold: 0.54, lensThickness: 5,
}

// Elevations are offsets from referenceY; wavelengths and amplitudes are in blocks.
// Ordered by the lower bound of each biome's region-noise band.
export const biomes = [
    { name: 'Crimson Wastes', from: -Infinity, shape: 'plateau', elevation: 4, amplitude: 32, wavelength: 108, roughness: 0.40,
        surface: BLOCK.crimson_sand, subsurface: BLOCK.regolith },
    { name: 'Luminous Valley', from: -0.22, shape: 'rolling', elevation: -5, amplitude: 10, wavelength: 124, roughness: 0.26,
        surface: BLOCK.luminous_grass, subsurface: BLOCK.exosoil },
    { name: 'Void Highlands', from: 0.22, shape: 'ridged', elevation: 18, amplitude: 104, wavelength: 158, roughness: 0.52,
        surface: BLOCK.voidstone, subsurface: BLOCK.exostone },
] as const

// Descending lower bounds. A common offset moves contacts without crossing them.
export const strata = [
    { bottom: 16, block: BLOCK.exostone, lens: null },
    { bottom: 0, block: BLOCK.stratastone, lens: { block: BLOCK.pale_shale, polarity: -1 } },
    { bottom: -31, block: BLOCK.deepstone, lens: { block: BLOCK.basalt, polarity: 1 } },
    { bottom: -59, block: BLOCK.abyssal_slate, lens: null },
] as const
