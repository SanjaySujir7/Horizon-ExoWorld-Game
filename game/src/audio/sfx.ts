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

function playVariant(bus: AudioBus, variants: readonly AudioBuffer[], pitchSpread: number): void {
    const { ctx, out } = bus
    const source = ctx.createBufferSource()
    source.buffer = variants[Math.floor(Math.random() * variants.length)]
    source.playbackRate.value = 1 + (Math.random() * 2 - 1) * pitchSpread
    const gain = ctx.createGain()
    gain.gain.value = 0.94 + Math.random() * 0.06
    source.connect(gain).connect(out)
    source.start()
}

export function playFootstep(block: number): void {
    if (block === BLOCK.air) return
    const bus = getAudioBus()
    if (!bus) return
    playVariant(bus, samplesFor(bus.ctx, surfaceOf(block)).steps, 0.07)
}

export function playBlockBreak(block: number): void {
    if (block === BLOCK.air) return
    const bus = getAudioBus()
    if (!bus) return
    playVariant(bus, samplesFor(bus.ctx, surfaceOf(block)).breaks, 0.035)
}
