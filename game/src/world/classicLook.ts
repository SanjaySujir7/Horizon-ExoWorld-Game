// Classic Minecraft-inspired lighting: bright, slightly warm tops, cool shaded
// sides, and ambient-occlusion corners that stay readable instead of crushing
// to black. These options are passed straight to NOA's Engine constructor.
export const CLASSIC_RENDER_OPTIONS = {
    ambientColor: [0.58, 0.61, 0.67],
    lightDiffuse: [0.44, 0.42, 0.36],
    lightSpecular: [0, 0, 0],
    lightVector: [0.45, -1, 0.35],
    useAO: true,
    AOmultipliers: [0.9, 0.76, 0.52],
    reverseAOmultiplier: 1.0,
}

// Simple Minecraft-style blue sky dome replaces the flat clear colour. Fog
// reuses the horizon colour (via scene.clearColor) so distant terrain melts
// into the sky.
export const SKY_HORIZON_COLOR: [number, number, number] = [0.68, 0.84, 0.99]
export const SKY_MID_COLOR: [number, number, number] = [0.42, 0.64, 0.95]
export const SKY_TOP_COLOR: [number, number, number] = [0.23, 0.44, 0.88]
