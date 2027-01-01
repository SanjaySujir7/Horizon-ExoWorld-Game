// Mysterious purple alien atmosphere lighting: readable violet-tinted ambient
// light with a warm orange key light reflecting from the black hole side.
export const CLASSIC_RENDER_OPTIONS = {
    ambientColor: [0.54, 0.50, 0.64],
    lightDiffuse: [0.60, 0.42, 0.26],
    lightSpecular: [0, 0, 0],
    lightVector: [0.18, -0.78, -0.60],
    useAO: true,
    AOmultipliers: [0.9, 0.74, 0.50],
    reverseAOmultiplier: 1.0,
}

// Mysterious purple alien exoworld sky palette: dusky violet-mauve horizon haze
// rising into rich alien purple and deep cosmic indigo-violet overhead.
// Fog reuses SKY_HORIZON_COLOR via scene.clearColor.
export const SKY_HORIZON_COLOR: [number, number, number] = [0.56, 0.42, 0.62]
export const SKY_MID_COLOR: [number, number, number] = [0.30, 0.24, 0.48]
export const SKY_TOP_COLOR: [number, number, number] = [0.14, 0.10, 0.28]
