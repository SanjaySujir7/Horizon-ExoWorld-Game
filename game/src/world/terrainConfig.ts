import { BLOCK } from './blocks'

export const terrain = {
    minY: -64, maxY: 319, referenceY: 63,
    // Lattice spacing divides every supported chunk edge (16, 24, 32).
    sampleStep: 8, biomeScale: 4320, legacyBiomeScale: 720, blendWidth: 0.13, biomeGain: 0.22, continentGain: 0.42,
    continentScale: 850, continentAmplitude: 24, erosionScale: 180,
    warpScale: 340, warpAmplitude: 22,
    subsurfaceMin: 3, subsurfaceMax: 5, thicknessScale: 38,
    geologyScale: 96, boundaryVariation: 2,
    coreTop: -60, formationScale: 88, formationThreshold: 0.54, lensThickness: 5,
}

// Elevations are offsets from referenceY; wavelengths and amplitudes are in blocks.
// Ordered by the lower bound of each biome's region-noise band.
export const biomes = [
    { name: 'Crimson Wastes', from: -Infinity, shape: 'plateau', elevation: 2, amplitude: 21, wavelength: 97, roughness: 0.38,
        surface: BLOCK.crimson_sand, subsurface: BLOCK.regolith },
    { name: 'Luminous Valley', from: -0.23, shape: 'rolling', elevation: -5, amplitude: 6, wavelength: 116, roughness: 0.24,
        surface: BLOCK.luminous_grass, subsurface: BLOCK.exosoil },
    { name: 'Void Highlands', from: 0.23, shape: 'ridged', elevation: 14, amplitude: 84, wavelength: 166, roughness: 0.48,
        surface: BLOCK.voidstone, subsurface: BLOCK.exostone },
] as const

// Descending lower bounds. A common offset moves contacts without crossing them.
export const strata = [
    { bottom: 16, block: BLOCK.exostone, lens: null },
    { bottom: 0, block: BLOCK.stratastone, lens: { block: BLOCK.pale_shale, polarity: -1 } },
    { bottom: -31, block: BLOCK.deepstone, lens: { block: BLOCK.basalt, polarity: 1 } },
    { bottom: -59, block: BLOCK.abyssal_slate, lens: null },
] as const
