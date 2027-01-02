// Procedural foley: every footstep and break sound is rendered into cached
// AudioBuffers the first time a surface is used. Layering filtered noise,
// granular debris, and damped resonant tones gives more body and texture than
// short live oscillator/noise bursts.
export type Surface = 'grass' | 'soil' | 'sand' | 'stone' | 'wood' | 'leaves'
type FilterType = 'lowpass' | 'highpass' | 'bandpass'

interface NoiseSpec {
    time?: number
    gain: number
    length: number
    attack: number
    decay: number
    filter: FilterType
    freq: number
    q?: number
}

interface ToneSpec {
    time?: number
    gain: number
    length: number
    attack: number
    decay: number
    from: number
    to: number
}

interface GrainSpec {
    time?: number
    count: number
    window: number
    gain: number
    length: [number, number]
    freq: [number, number]
    q?: number
}

interface SoundRecipe {
    duration: number
    peak: number
    noise: NoiseSpec[]
    tones: ToneSpec[]
    grains: GrainSpec[]
}

export interface SurfaceSamples {
    readonly steps: readonly AudioBuffer[]
    readonly breaks: readonly AudioBuffer[]
}

const RECIPES: Record<Surface, { step: SoundRecipe; break: SoundRecipe }> = {
    grass: {
        step: {
            duration: 0.15, peak: 0.46,
            noise: [
                { gain: 1.3, length: 0.11, attack: 0.005, decay: 0.026, filter: 'lowpass', freq: 240, q: 0.7 },
                { gain: 1.1, length: 0.13, attack: 0.010, decay: 0.038, filter: 'bandpass', freq: 1450, q: 0.65 },
                { gain: 0.42, length: 0.10, attack: 0.009, decay: 0.030, filter: 'highpass', freq: 2800, q: 0.6 },
            ],
            tones: [{ gain: 0.24, length: 0.08, attack: 0.004, decay: 0.020, from: 92, to: 56 }],
            grains: [{ count: 6, window: 0.07, length: [0.006, 0.015], gain: 0.34, freq: [1600, 3400], q: 1.1 }],
        },
        break: {
            duration: 0.44, peak: 0.92,
            noise: [
                { gain: 3.2, length: 0.34, attack: 0.003, decay: 0.062, filter: 'lowpass', freq: 210, q: 0.8 },
                { gain: 1.5, length: 0.38, attack: 0.006, decay: 0.09, filter: 'bandpass', freq: 900, q: 0.55 },
                { gain: 0.65, length: 0.3, attack: 0.013, decay: 0.08, filter: 'bandpass', freq: 2300, q: 0.6 },
            ],
            tones: [{ gain: 0.9, length: 0.24, attack: 0.003, decay: 0.058, from: 98, to: 46 }],
            grains: [{ count: 12, window: 0.25, length: [0.01, 0.032], gain: 0.55, freq: [900, 3300], q: 1.0 }],
        },
    },
    soil: {
        step: {
            duration: 0.19, peak: 0.62,
            noise: [
                { gain: 2.8, length: 0.17, attack: 0.003, decay: 0.042, filter: 'lowpass', freq: 190, q: 0.8 },
                { gain: 1.2, length: 0.15, attack: 0.005, decay: 0.045, filter: 'bandpass', freq: 520, q: 0.8 },
            ],
            tones: [{ gain: 0.65, length: 0.12, attack: 0.003, decay: 0.032, from: 78, to: 48 }],
            grains: [{ count: 4, window: 0.06, length: [0.01, 0.024], gain: 0.4, freq: [700, 1800], q: 1.5 }],
        },
        break: {
            duration: 0.46, peak: 0.92,
            noise: [
                { gain: 3.6, length: 0.36, attack: 0.003, decay: 0.075, filter: 'lowpass', freq: 160, q: 0.8 },
                { gain: 1.6, length: 0.35, attack: 0.004, decay: 0.09, filter: 'bandpass', freq: 480, q: 0.7 },
            ],
            tones: [{ gain: 1.1, length: 0.28, attack: 0.003, decay: 0.07, from: 84, to: 42 }],
            grains: [{ count: 12, window: 0.28, length: [0.012, 0.036], gain: 0.65, freq: [500, 2200], q: 1.2 }],
        },
    },
    sand: {
        step: {
            duration: 0.21, peak: 0.58,
            noise: [
                { gain: 1.3, length: 0.15, attack: 0.006, decay: 0.035, filter: 'lowpass', freq: 300, q: 0.7 },
                { gain: 0.9, length: 0.19, attack: 0.012, decay: 0.06, filter: 'bandpass', freq: 1900, q: 0.5 },
                { gain: 0.4, length: 0.14, attack: 0.02, decay: 0.05, filter: 'highpass', freq: 3500, q: 0.5 },
            ],
            tones: [],
            grains: [{ count: 10, window: 0.13, length: [0.006, 0.016], gain: 0.5, freq: [1800, 4800], q: 1.2 }],
        },
        break: {
            duration: 0.5, peak: 0.9,
            noise: [
                { gain: 2.1, length: 0.31, attack: 0.004, decay: 0.06, filter: 'lowpass', freq: 250, q: 0.7 },
                { gain: 1.3, length: 0.44, attack: 0.01, decay: 0.11, filter: 'bandpass', freq: 1600, q: 0.45 },
                { gain: 0.7, length: 0.38, attack: 0.015, decay: 0.1, filter: 'highpass', freq: 3200, q: 0.5 },
            ],
            tones: [{ gain: 0.55, length: 0.2, attack: 0.004, decay: 0.05, from: 76, to: 40 }],
            grains: [{ count: 22, window: 0.36, length: [0.006, 0.022], gain: 0.7, freq: [1600, 5200], q: 1.1 }],
        },
    },
    stone: {
        step: {
            duration: 0.15, peak: 0.62,
            noise: [
                { gain: 2.6, length: 0.14, attack: 0.002, decay: 0.03, filter: 'lowpass', freq: 170, q: 0.8 },
                { gain: 1.4, length: 0.045, attack: 0.001, decay: 0.009, filter: 'bandpass', freq: 1800, q: 1.4 },
                { gain: 0.4, length: 0.09, attack: 0.003, decay: 0.024, filter: 'bandpass', freq: 3200, q: 0.9 },
            ],
            tones: [{ gain: 0.85, length: 0.11, attack: 0.002, decay: 0.026, from: 135, to: 68 }],
            grains: [{ count: 4, window: 0.04, length: [0.004, 0.01], gain: 0.35, freq: [2000, 5000], q: 2 }],
        },
        break: {
            duration: 0.52, peak: 0.95,
            noise: [
                { gain: 4.2, length: 0.42, attack: 0.002, decay: 0.085, filter: 'lowpass', freq: 130, q: 0.8 },
                { gain: 1.7, length: 0.34, attack: 0.004, decay: 0.085, filter: 'bandpass', freq: 680, q: 0.7 },
                { gain: 1.9, length: 0.06, attack: 0.001, decay: 0.012, filter: 'bandpass', freq: 1900, q: 0.8 },
                { time: 0.085, gain: 0.9, length: 0.055, attack: 0.001, decay: 0.013, filter: 'bandpass', freq: 1200, q: 1.2 },
            ],
            tones: [{ gain: 1.45, length: 0.32, attack: 0.002, decay: 0.075, from: 112, to: 40 }],
            grains: [{ count: 16, window: 0.34, length: [0.008, 0.032], gain: 0.85, freq: [700, 4200], q: 1.4 }],
        },
    },
    wood: {
        step: {
            duration: 0.16, peak: 0.62,
            noise: [
                { gain: 1.3, length: 0.1, attack: 0.002, decay: 0.026, filter: 'lowpass', freq: 165, q: 0.8 },
                { gain: 1.0, length: 0.04, attack: 0.001, decay: 0.009, filter: 'bandpass', freq: 1100, q: 1.3 },
            ],
            tones: [
                { gain: 0.85, length: 0.12, attack: 0.002, decay: 0.031, from: 178, to: 148 },
                { gain: 0.38, length: 0.1, attack: 0.002, decay: 0.023, from: 340, to: 292 },
                { gain: 0.2, length: 0.085, attack: 0.002, decay: 0.018, from: 555, to: 480 },
            ],
            grains: [],
        },
        break: {
            duration: 0.48, peak: 0.95,
            noise: [
                { gain: 2.7, length: 0.32, attack: 0.003, decay: 0.06, filter: 'lowpass', freq: 175, q: 0.8 },
                { gain: 1.9, length: 0.055, attack: 0.001, decay: 0.011, filter: 'bandpass', freq: 1400, q: 1.0 },
                { gain: 1.05, length: 0.32, attack: 0.01, decay: 0.07, filter: 'bandpass', freq: 1000, q: 0.9 },
            ],
            tones: [
                { gain: 1.25, length: 0.36, attack: 0.002, decay: 0.078, from: 172, to: 138 },
                { gain: 0.75, length: 0.32, attack: 0.002, decay: 0.062, from: 312, to: 248 },
                { gain: 0.48, length: 0.28, attack: 0.002, decay: 0.05, from: 520, to: 425 },
                { gain: 0.28, length: 0.24, attack: 0.002, decay: 0.036, from: 790, to: 650 },
                { time: 0.047, gain: 0.4, length: 0.22, attack: 0.002, decay: 0.052, from: 238, to: 176 },
            ],
            grains: [{ count: 14, window: 0.32, length: [0.006, 0.022], gain: 0.7, freq: [700, 3600], q: 1.6 }],
        },
    },
    leaves: {
        step: {
            duration: 0.21, peak: 0.56,
            noise: [
                { gain: 1.1, length: 0.1, attack: 0.005, decay: 0.026, filter: 'lowpass', freq: 360, q: 0.8 },
                { gain: 1.1, length: 0.2, attack: 0.02, decay: 0.062, filter: 'bandpass', freq: 3500, q: 0.45 },
                { gain: 0.55, length: 0.14, attack: 0.015, decay: 0.045, filter: 'highpass', freq: 5200, q: 0.5 },
            ],
            tones: [{ gain: 0.25, length: 0.08, attack: 0.005, decay: 0.022, from: 110, to: 65 }],
            grains: [{ count: 9, window: 0.14, length: [0.006, 0.018], gain: 0.6, freq: [2400, 6000], q: 1.0 }],
        },
        break: {
            duration: 0.52, peak: 0.9,
            noise: [
                { gain: 1.4, length: 0.17, attack: 0.005, decay: 0.037, filter: 'lowpass', freq: 380, q: 0.8 },
                { gain: 1.4, length: 0.42, attack: 0.015, decay: 0.1, filter: 'bandpass', freq: 3000, q: 0.45 },
                { gain: 0.8, length: 0.34, attack: 0.015, decay: 0.085, filter: 'highpass', freq: 5000, q: 0.5 },
            ],
            tones: [
                { time: 0.02, gain: 0.55, length: 0.055, attack: 0.001, decay: 0.012, from: 430, to: 215 },
                { time: 0.13, gain: 0.4, length: 0.06, attack: 0.001, decay: 0.014, from: 290, to: 150 },
            ],
            grains: [{ count: 26, window: 0.42, length: [0.006, 0.024], gain: 0.85, freq: [1800, 6500], q: 0.9 }],
        },
    },
}

const SEEDS: Record<Surface, number> = { grass: 11, soil: 23, sand: 37, stone: 41, wood: 53, leaves: 67 }
const STEP_VARIANTS = 3
const BREAK_VARIANTS = 2

interface Biquad {
    b0: number
    b1: number
    b2: number
    a1: number
    a2: number
    x1: number
    x2: number
    y1: number
    y2: number
}

function makeRandom(seed: number): () => number {
    let state = seed | 0 || 1
    return () => {
        state ^= state << 13
        state ^= state >>> 17
        state ^= state << 5
        return (state >>> 0) / 4294967296
    }
}

function makeBiquad(type: FilterType, frequency: number, q: number, sampleRate: number): Biquad {
    const w0 = 2 * Math.PI * Math.min(frequency, sampleRate * 0.45) / sampleRate
    const cos = Math.cos(w0)
    const sin = Math.sin(w0)
    const alpha = sin / (2 * q)
    let b0: number, b1: number, b2: number
    const a0 = 1 + alpha
    const a1 = -2 * cos
    const a2 = 1 - alpha
    if (type === 'lowpass') {
        b0 = (1 - cos) / 2
        b1 = 1 - cos
        b2 = (1 - cos) / 2
    } else if (type === 'highpass') {
        b0 = (1 + cos) / 2
        b1 = -(1 + cos)
        b2 = (1 + cos) / 2
    } else {
        b0 = alpha
        b1 = 0
        b2 = -alpha
    }
    return { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: a1 / a0, a2: a2 / a0, x1: 0, x2: 0, y1: 0, y2: 0 }
}

function addNoise(data: Float32Array, sampleRate: number, rand: () => number, spec: NoiseSpec): void {
    const startIndex = Math.max(0, Math.floor((spec.time ?? 0) * sampleRate))
    const count = Math.min(data.length - startIndex, Math.ceil(spec.length * sampleRate))
    if (count <= 0) return
    const filter = makeBiquad(spec.filter, spec.freq, spec.q ?? 1, sampleRate)
    for (let i = 0; i < count; i++) {
        const t = i / sampleRate
        let env = spec.attack > 0 ? Math.min(1, t / spec.attack) : 1
        env *= Math.exp(-t / spec.decay)
        const tail = spec.length - t
        if (tail < 0.008) env *= Math.max(0, tail / 0.008)
        const x = (rand() * 2 - 1) * env
        const y = filter.b0 * x + filter.b1 * filter.x1 + filter.b2 * filter.x2 -
            filter.a1 * filter.y1 - filter.a2 * filter.y2
        filter.x2 = filter.x1
        filter.x1 = x
        filter.y2 = filter.y1
        filter.y1 = y
        data[startIndex + i] += y * spec.gain
    }
}

function addTone(data: Float32Array, sampleRate: number, spec: ToneSpec): void {
    const startIndex = Math.max(0, Math.floor((spec.time ?? 0) * sampleRate))
    const count = Math.min(data.length - startIndex, Math.ceil(spec.length * sampleRate))
    if (count <= 0) return
    let phase = 0
    const dropRate = 1 / Math.max(0.008, spec.decay * 0.85)
    for (let i = 0; i < count; i++) {
        const t = i / sampleRate
        let env = spec.attack > 0 ? Math.min(1, t / spec.attack) : 1
        env *= Math.exp(-t / spec.decay)
        const tail = spec.length - t
        if (tail < 0.008) env *= Math.max(0, tail / 0.008)
        const frequency = spec.to + (spec.from - spec.to) * Math.exp(-t * dropRate)
        phase += 2 * Math.PI * frequency / sampleRate
        data[startIndex + i] += Math.sin(phase) * env * spec.gain
    }
}

function addGrains(data: Float32Array, sampleRate: number, rand: () => number, spec: GrainSpec): void {
    const base = spec.time ?? 0
    for (let i = 0; i < spec.count; i++) {
        const length = spec.length[0] + rand() * (spec.length[1] - spec.length[0])
        addNoise(data, sampleRate, rand, {
            time: base + rand() * spec.window,
            gain: spec.gain * (0.55 + rand() * 0.45),
            length,
            attack: Math.min(0.0015, length * 0.2),
            decay: length * 0.32,
            filter: 'bandpass',
            freq: spec.freq[0] + rand() * (spec.freq[1] - spec.freq[0]),
            q: spec.q ?? 1.2,
        })
    }
}

function renderRecipe(ctx: BaseAudioContext, recipe: SoundRecipe, seed: number): AudioBuffer {
    const sampleRate = ctx.sampleRate
    const buffer = ctx.createBuffer(1, Math.max(1, Math.ceil(recipe.duration * sampleRate)), sampleRate)
    const data = buffer.getChannelData(0)
    const rand = makeRandom(seed)
    for (const spec of recipe.noise) addNoise(data, sampleRate, rand, spec)
    for (const spec of recipe.tones) addTone(data, sampleRate, spec)
    for (const spec of recipe.grains) addGrains(data, sampleRate, rand, spec)

    let peak = 0
    for (let i = 0; i < data.length; i++) {
        const magnitude = Math.abs(data[i])
        if (magnitude > peak) peak = magnitude
    }
    if (peak > 0) {
        const scale = recipe.peak / peak
        for (let i = 0; i < data.length; i++) data[i] *= scale
    }
    const fadeLength = Math.min(data.length, Math.floor(sampleRate * 0.008))
    for (let i = 0; i < fadeLength; i++) data[data.length - 1 - i] *= i / fadeLength
    return buffer
}

export function createSurfaceSamples(ctx: BaseAudioContext, surface: Surface): SurfaceSamples {
    const recipe = RECIPES[surface]
    const seed = SEEDS[surface]
    const render = (source: SoundRecipe, offset: number, count: number) =>
        Array.from({ length: count }, (_, i) => renderRecipe(ctx, source, seed + offset + i * 101))
    return {
        steps: render(recipe.step, 1, STEP_VARIANTS),
        breaks: render(recipe.break, 500, BREAK_VARIANTS),
    }
}
