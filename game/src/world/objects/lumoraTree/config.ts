import { BLOCK } from '../../blocks'

export const LUMORA_TREE = {
    name: 'Lumora Tree',
    ground: BLOCK.luminous_grass,
    trunk: BLOCK.lumora_wood,
    leaves: BLOCK.lumora_leaves,
    // Giant groves: roughly one ancient tree per 3900 blocks² of Luminous Valley.
    // Each cell is large enough for huge, overlapping crowns and winding roots.
    cellSize: 56,
    margin: 8,
    density: 0.8,
    // Hard bounds used for chunk culling and offset packing in the tree builder.
    maxReach: 26,
    maxHeight: 46,
    maxRootDepth: 10,
} as const
