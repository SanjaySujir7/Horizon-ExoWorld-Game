// Gameplay sound is synthesized with Web Audio, so there are no audio assets to
// download. The context is created lazily on a user gesture to satisfy browser
// autoplay rules.
const INPUT_GAIN = 1
const MASTER_GAIN = 1.15

export interface AudioBus {
    readonly ctx: AudioContext
    readonly out: GainNode
}

let bus: AudioBus | null = null

function createBus(): AudioBus | null {
    if (bus) return bus
    const Ctor = window.AudioContext ??
        (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return null
    try {
        const ctx = new Ctor()
        const out = ctx.createGain()
        out.gain.value = INPUT_GAIN

        // Compress overlapping layers, then lift the whole mix for clear,
        // punchy gameplay volume without letting peaks clip.
        const compressor = ctx.createDynamicsCompressor()
        compressor.threshold.value = -3
        compressor.knee.value = 6
        compressor.ratio.value = 5
        compressor.attack.value = 0.002
        compressor.release.value = 0.15
        const master = ctx.createGain()
        master.gain.value = MASTER_GAIN
        out.connect(compressor).connect(master).connect(ctx.destination)

        bus = { ctx, out }
        return bus
    } catch {
        return null
    }
}

/** Create/resume the audio context from a click, tap, or key press. */
export function unlockAudio(): void {
    const audio = createBus()
    if (!audio || audio.ctx.state === 'running') return
    void audio.ctx.resume().catch(() => { /* Audio is optional; gameplay continues without it. */ })
}

/** Returns the bus only while audio is unlocked and running. */
export function getAudioBus(): AudioBus | null {
    return bus && bus.ctx.state === 'running' ? bus : null
}
