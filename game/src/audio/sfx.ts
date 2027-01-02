import { BLOCK } from '../world/blocks'
import { getAudioBus, type AudioBus } from './context'
import { createSurfaceSamples, type Surface, type SurfaceSamples } from './synth'

const SURFACES: Partial<Record<number, Surface>> = {
    [BLOCK.exostone]: 'stone',
    [BLOCK.exosoil]: 'soil',
    [BLOCK.luminous_grass]: 'grass',
    [BLOCK.crimson_sand]: 'sand',
    [BLOCK.voidstone]: 'stone',
    [BLOCK.regolith]: 'sand',
    [BLOCK.stratastone]: 'stone',
    [BLOCK.deepstone]: 'stone',
    [BLOCK.abyssal_slate]: 'stone',
    [BLOCK.corestone]: 'stone',
    [BLOCK.basalt]: 'stone',
    [BLOCK.pale_shale]: 'stone',
    [BLOCK.lumora_wood]: 'wood',
    [BLOCK.lumora_leaves]: 'leaves',
}

// Sample buffers belong to an AudioContext, so cache them per context.
const cache = new WeakMap<BaseAudioContext, Map<Surface, SurfaceSamples>>()

function surfaceOf(block: number): Surface {
    return SURFACES[block] ?? 'stone'
}

function samplesFor(ctx: BaseAudioContext, surface: Surface): SurfaceSamples {
    let surfaces = cache.get(ctx)
    if (!surfaces) {
        surfaces = new Map()
        cache.set(ctx, surfaces)
    }
    let samples = surfaces.get(surface)
    if (!samples) {
        samples = createSurfaceSamples(ctx, surface)
        surfaces.set(surface, samples)
    }
    return samples
}

let lastStepVariant = -1

function playVariant(
    bus: AudioBus,
    variants: readonly AudioBuffer[],
    pitchSpread: number,
    volume: number,
    avoidRepeat: boolean,
    pitchBias = 0,
): void {
    const { ctx, out } = bus
    let idx = Math.floor(Math.random() * variants.length)
    if (avoidRepeat && variants.length > 1 && idx === lastStepVariant) {
        idx = (idx + 1 + Math.floor(Math.random() * (variants.length - 1))) % variants.length
    }
    if (avoidRepeat) lastStepVariant = idx
    const source = ctx.createBufferSource()
    source.buffer = variants[idx]
    source.playbackRate.value = 1 + pitchBias + (Math.random() * 2 - 1) * pitchSpread
    const gain = ctx.createGain()
    gain.gain.value = volume * (0.90 + Math.random() * 0.16)
    source.connect(gain).connect(out)
    source.start()
}

export function playFootstep(block: number, intensity = 0.62, leftFoot = true): void {
    if (block === BLOCK.air) return
    const bus = getAudioBus()
    if (!bus) return
    const footBias = leftFoot ? -0.03 : 0.03
    playVariant(bus, samplesFor(bus.ctx, surfaceOf(block)).steps, 0.085, intensity, true, footBias)
}

export function playBlockBreak(block: number): void {
    if (block === BLOCK.air) return
    const bus = getAudioBus()
    if (!bus) return
    playVariant(bus, samplesFor(bus.ctx, surfaceOf(block)).breaks, 0.035, 0.96, false)
}
