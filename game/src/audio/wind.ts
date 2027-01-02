import type { Engine } from 'noa-engine'
import { getAudioBus } from './context'

const BUFFER_SECONDS = 4
const BASE_LOW_GAIN = 0.055
const BASE_HIGH_GAIN = 0.022
const MAX_ALTITUDE_BOOST = 0.55

/** Creates a seamless 4-second pink-ish noise buffer for smooth ambient wind. */
function createWindBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * BUFFER_SECONDS)
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
    const data = buffer.getChannelData(0)

    let b0 = 0, b1 = 0, b2 = 0
    for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1
        b0 = 0.997 * b0 + white * 0.029
        b1 = 0.985 * b1 + white * 0.032
        b2 = 0.950 * b2 + white * 0.048
        data[i] = (b0 + b1 + b2 + white * 0.02) * 1.8
    }

    // Crossfade the last 2048 samples into the start so looping has zero seam.
    const fade = Math.min(2048, length >> 2)
    for (let i = 0; i < fade; i++) {
        const t = i / fade
        data[length - fade + i] = data[length - fade + i] * (1 - t) + data[i] * t
    }
    return buffer
}

/**
 * Ambient alien wind synthesizer using the shared AudioBus.
 * Blends a low atmospheric howl with a whistling high breeze modulated by
 * slow organic gusts and player altitude.
 */
export function enableAmbientWind(noa: Engine): () => void {
    let source: AudioBufferSourceNode | null = null
    let lowFilter: BiquadFilterNode | null = null
    let highFilter: BiquadFilterNode | null = null
    let lowGain: GainNode | null = null
    let highGain: GainNode | null = null
    let masterGain: GainNode | null = null
    let started = false
    let disposed = false
    let time = 0

    function ensureStarted(): boolean {
        if (started) return true
        const bus = getAudioBus()
        if (!bus) return false
        const { ctx, out } = bus

        const buffer = createWindBuffer(ctx)
        source = ctx.createBufferSource()
        source.buffer = buffer
        source.loop = true

        lowFilter = ctx.createBiquadFilter()
        lowFilter.type = 'bandpass'
        lowFilter.frequency.value = 210
        lowFilter.Q.value = 1.4

        highFilter = ctx.createBiquadFilter()
        highFilter.type = 'bandpass'
        highFilter.frequency.value = 720
        highFilter.Q.value = 1.0

        lowGain = ctx.createGain()
        lowGain.gain.value = 0
        highGain = ctx.createGain()
        highGain.gain.value = 0

        masterGain = ctx.createGain()
        masterGain.gain.value = 0

        source.connect(lowFilter).connect(lowGain).connect(masterGain)
        source.connect(highFilter).connect(highGain).connect(masterGain)
        masterGain.connect(out)
        source.start()
        started = true
        return true
    }

    const events = noa as unknown as {
        on(event: 'tick', listener: (dt: number) => void): void
    }
    events.on('tick', (dtMs: number) => {
        if (disposed || !ensureStarted()) return
        const bus = getAudioBus()
        if (!bus || !lowFilter || !highFilter || !lowGain || !highGain || !masterGain) return

        time += Math.min(dtMs, 100) / 1000
        const now = bus.ctx.currentTime

        // Non-repeating layered gust swell.
        const gustA = 0.5 + 0.5 * Math.sin(time * 0.23)
        const gustB = 0.5 + 0.5 * Math.sin(time * 0.57 + 1.3)
        const gust = 0.35 + gustA * 0.42 + gustB * 0.23

        const pos = noa.entities.getPosition(noa.playerEntity)
        const alt = pos ? pos[1] : 50
        const altBoost = 1 + Math.max(0, Math.min(MAX_ALTITUDE_BOOST, (alt - 55) / 60))

        const paused = !!(noa as unknown as { _paused?: boolean })._paused
        const masterTarget = paused ? 0.25 : 1.0

        lowFilter.frequency.setTargetAtTime(145 + gust * 185, now, 0.35)
        highFilter.frequency.setTargetAtTime(520 + gust * 560, now, 0.40)
        lowGain.gain.setTargetAtTime(BASE_LOW_GAIN * gust * altBoost, now, 0.30)
        highGain.gain.setTargetAtTime(BASE_HIGH_GAIN * (gust * gust) * altBoost, now, 0.35)
        masterGain.gain.setTargetAtTime(masterTarget, now, 0.25)
    })

    return () => {
        disposed = true
        try { source?.stop() } catch { /* Already stopped. */ }
        source?.disconnect()
        lowFilter?.disconnect()
        highFilter?.disconnect()
        lowGain?.disconnect()
        highGain?.disconnect()
        masterGain?.disconnect()
    }
}
