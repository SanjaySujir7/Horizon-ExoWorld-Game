import { BLOCK } from '../../blocks'

export const LUMORA_TREE = {
    name: 'Lumora Tree',
    ground: BLOCK.luminous_grass,
    trunk: BLOCK.lumora_wood,
    leaves: BLOCK.lumora_leaves,
    // Sparse groves: about one tree per 2000 blocks² of Luminous Valley.
    cellSize: 20, margin: 2, canopyRadius: 2, density: 0.2,
    minTrunk: 4, maxTrunk: 6,
} as const
