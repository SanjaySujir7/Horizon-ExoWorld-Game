import type { DirectionalLight } from '@babylonjs/core/Lights/directionalLight'
import type { Engine } from 'noa-engine'
import { BLOCK } from './blocks'
import {
    CLASSIC_RENDER_OPTIONS,
    SKY_HORIZON_COLOR,
    SKY_MID_COLOR,
    SKY_TOP_COLOR,
} from './classicLook'
import type { SkyCycleTarget } from './objects/sky'

type RGB = [number, number, number]

interface CycleKeyframe {
    time: number
    horizon: RGB
    mid: RGB
    top: RGB
    cloudLight: RGB
    cloudShadow: RGB
    ambient: RGB
    lightDiffuse: RGB
    dayFactor: number
    duskFactor: number
}

// Full alien day/night cycle duration in real seconds (30 minutes).
export const DAY_DURATION_SECONDS = 1800
// Start in early morning so the black hole sits low in front of you on spawn and rises across the sky.
const INITIAL_TIME_OF_DAY = 0.08

const KEYFRAMES: readonly CycleKeyframe[] = [
    {
        // Dawn: warm amber-rose horizon emerging from deep indigo night.
        time: 0.0,
        horizon: [0.64, 0.36, 0.44],
        mid: [0.24, 0.18, 0.38],
        top: [0.09, 0.07, 0.22],
        cloudLight: [0.92, 0.68, 0.64],
        cloudShadow: [0.30, 0.18, 0.36],
        ambient: [0.40, 0.34, 0.46],
        lightDiffuse: [0.66, 0.38, 0.20],
        dayFactor: 0.50,
        duskFactor: 1.0,
    },
    {
        // Day: matches classicLook.ts mysterious purple alien atmosphere.
        time: 0.25,
        horizon: [...SKY_HORIZON_COLOR],
        mid: [...SKY_MID_COLOR],
        top: [...SKY_TOP_COLOR],
        cloudLight: [0.82, 0.72, 0.88],
        cloudShadow: [0.36, 0.24, 0.46],
        ambient: [
            CLASSIC_RENDER_OPTIONS.ambientColor[0],
            CLASSIC_RENDER_OPTIONS.ambientColor[1],
            CLASSIC_RENDER_OPTIONS.ambientColor[2],
        ],
        lightDiffuse: [
            CLASSIC_RENDER_OPTIONS.lightDiffuse[0],
            CLASSIC_RENDER_OPTIONS.lightDiffuse[1],
            CLASSIC_RENDER_OPTIONS.lightDiffuse[2],
        ],
        dayFactor: 1.0,
        duskFactor: 0.0,
    },
    {
        // Dusk: fiery orange-magenta horizon reflecting the black hole glow.
        time: 0.50,
        horizon: [0.66, 0.34, 0.38],
        mid: [0.24, 0.16, 0.36],
        top: [0.08, 0.06, 0.20],
        cloudLight: [0.96, 0.64, 0.50],
        cloudShadow: [0.28, 0.16, 0.34],
        ambient: [0.38, 0.30, 0.44],
        lightDiffuse: [0.72, 0.36, 0.18],
        dayFactor: 0.45,
        duskFactor: 1.0,
    },
    {
        // Night: deep dark cosmic indigo sky while keeping terrain dimly readable.
        time: 0.75,
        horizon: [0.055, 0.04, 0.11],
        mid: [0.028, 0.02, 0.075],
        top: [0.01, 0.008, 0.038],
        cloudLight: [0.14, 0.12, 0.22],
        cloudShadow: [0.04, 0.03, 0.09],
        ambient: [0.12, 0.12, 0.22],
        lightDiffuse: [0.09, 0.11, 0.20],
        dayFactor: 0.0,
        duskFactor: 0.0,
    },
]

function lerp(a: number, b: number, t: number): number {
    return a + (b - a) * t
}

function lerpRgb(out: RGB, a: RGB, b: RGB, t: number): void {
    out[0] = lerp(a[0], b[0], t)
    out[1] = lerp(a[1], b[1], t)
    out[2] = lerp(a[2], b[2], t)
}

export interface DayNightControls {
    getTime(): number
    setTime(timeOfDay: number): void
    getDay(): number
    getLabel(): string
    isPaused(): boolean
    setPaused(paused: boolean): void
    getSpeed(): number
    setSpeed(multiplier: number): void
}

/**
 * Drives the alien day/night cycle on NOA's fixed simulation tick loop.
 * Updates sky colors, clouds, fog/clearColor, ambient light, and directional light.
 */
export function enableDayNightCycle(
    noa: Engine,
    sky: SkyCycleTarget,
    initial?: { timeOfDay?: number; day?: number },
): DayNightControls {
    const scene = noa.rendering.getScene()
    const light = (noa.rendering as unknown as { light?: DirectionalLight }).light

    // Pre-allocated buffers to avoid per-tick garbage collection.
    const horizon: RGB = [0, 0, 0]
    const mid: RGB = [0, 0, 0]
    const top: RGB = [0, 0, 0]
    const cloudLight: RGB = [0, 0, 0]
    const cloudShadow: RGB = [0, 0, 0]
    const ambient: RGB = [0, 0, 0]
    const lightDiffuse: RGB = [0, 0, 0]

    let timeOfDay = typeof initial?.timeOfDay === 'number' && Number.isFinite(initial.timeOfDay)
        ? ((initial.timeOfDay % 1) + 1) % 1
        : INITIAL_TIME_OF_DAY
    let day = typeof initial?.day === 'number' && Number.isInteger(initial.day) && initial.day >= 1
        ? initial.day
        : 1
    let paused = false
    let speed = 1

    // Subtle biome atmosphere tint blended smoothly on top of the day/night palette.
    const biomeTint: RGB = [0, 0, 0]
    const targetTint: RGB = [0, 0, 0]
    let tintCheckMs = 0

    const updateBiomeTint = (dtMs: number) => {
        tintCheckMs += dtMs
        if (tintCheckMs >= 450) {
            tintCheckMs = 0
            const pos = noa.entities.getPosition(noa.playerEntity)
            if (pos) {
                const px = Math.floor(pos[0])
                const py = Math.floor(pos[1])
                const pz = Math.floor(pos[2])
                let valley = 0, crimson = 0, voidH = 0
                for (let dx = -12; dx <= 12; dx += 12) {
                    for (let dz = -12; dz <= 12; dz += 12) {
                        for (let wy = py + 2; wy >= py - 6; wy--) {
                            const b = noa.getBlock(px + dx, wy, pz + dz)
                            if (b === BLOCK.luminous_grass) { valley++; break }
                            if (b === BLOCK.crimson_sand) { crimson++; break }
                            if (b === BLOCK.voidstone) { voidH++; break }
                            if (b !== BLOCK.air) break
                        }
                    }
                }
                const total = valley + crimson + voidH
                if (total > 0) {
                    // Subtle cool teal-purple (Valley), warm rust (Crimson), deep indigo (Void).
                    targetTint[0] = (valley * -0.04 + crimson * 0.11 + voidH * -0.04) / total
                    targetTint[1] = (valley * 0.04 + crimson * -0.03 + voidH * -0.05) / total
                    targetTint[2] = (valley * 0.04 + crimson * -0.07 + voidH * 0.06) / total
                }
            }
        }
        const blend = Math.min(1, (dtMs / 1000) * 1.2)
        biomeTint[0] += (targetTint[0] - biomeTint[0]) * blend
        biomeTint[1] += (targetTint[1] - biomeTint[1]) * blend
        biomeTint[2] += (targetTint[2] - biomeTint[2]) * blend
    }

    const apply = () => {
        const count = KEYFRAMES.length
        let prevIdx = count - 1
        for (let i = 0; i < count; i++) {
            if (timeOfDay >= KEYFRAMES[i].time) prevIdx = i
        }
        const nextIdx = (prevIdx + 1) % count
        const a = KEYFRAMES[prevIdx]
        const b = KEYFRAMES[nextIdx]
        const span = nextIdx === 0 ? 1.0 - a.time : b.time - a.time
        const raw = nextIdx === 0 && timeOfDay < a.time
            ? (timeOfDay + 1.0 - a.time) / span
            : (timeOfDay - a.time) / span
        // Smoothstep eases smoothly across dawn, midday, dusk, and midnight.
        const t = raw * raw * (3 - 2 * raw)

        lerpRgb(horizon, a.horizon, b.horizon, t)
        lerpRgb(mid, a.mid, b.mid, t)
        lerpRgb(top, a.top, b.top, t)
        lerpRgb(cloudLight, a.cloudLight, b.cloudLight, t)
        lerpRgb(cloudShadow, a.cloudShadow, b.cloudShadow, t)
        lerpRgb(ambient, a.ambient, b.ambient, t)
        lerpRgb(lightDiffuse, a.lightDiffuse, b.lightDiffuse, t)

        const dayFactor = lerp(a.dayFactor, b.dayFactor, t)
        const duskFactor = lerp(a.duskFactor, b.duskFactor, t)
        const tintWeight = 0.45 + 0.55 * dayFactor

        horizon[0] = Math.max(0, Math.min(1, horizon[0] + biomeTint[0] * tintWeight))
        horizon[1] = Math.max(0, Math.min(1, horizon[1] + biomeTint[1] * tintWeight))
        horizon[2] = Math.max(0, Math.min(1, horizon[2] + biomeTint[2] * tintWeight))
        mid[0] = Math.max(0, Math.min(1, mid[0] + biomeTint[0] * tintWeight * 0.55))
        mid[1] = Math.max(0, Math.min(1, mid[1] + biomeTint[1] * tintWeight * 0.55))
        mid[2] = Math.max(0, Math.min(1, mid[2] + biomeTint[2] * tintWeight * 0.55))

        sky.setCycleState(horizon, mid, top, cloudLight, cloudShadow, dayFactor, duskFactor, timeOfDay)
        scene.clearColor.set(horizon[0], horizon[1], horizon[2], 1)
        scene.fogColor.set(horizon[0], horizon[1], horizon[2])
        scene.ambientColor.set(ambient[0], ambient[1], ambient[2])

        if (light) {
            light.diffuse.set(lightDiffuse[0], lightDiffuse[1], lightDiffuse[2])
            // Slowly arc the key light across the sky during the cycle.
            const angle = timeOfDay * Math.PI * 2
            light.direction.set(
                0.18 + Math.cos(angle) * 0.42,
                -Math.max(0.28, 0.35 + Math.abs(Math.sin(angle)) * 0.55),
                -0.60,
            )
            light.direction.normalize()
        }
    }

    const getPhase = (): string => {
        if (timeOfDay < 0.08 || timeOfDay >= 0.92) return 'Dawn'
        if (timeOfDay < 0.42) return 'Day'
        if (timeOfDay < 0.58) return 'Dusk'
        return 'Night'
    }

    const getLabel = (): string => {
        // Map timeOfDay so 0.00 = 06:00, 0.25 = 12:00, 0.50 = 18:00, 0.75 = 00:00.
        const totalMinutes = Math.floor(((timeOfDay * 24 + 6) % 24) * 60)
        const hh = String(Math.floor(totalMinutes / 60)).padStart(2, '0')
        const mm = String(totalMinutes % 60).padStart(2, '0')
        return `${getPhase()} ${day} · ${hh}:${mm}`
    }

    apply()

    const events = noa as unknown as {
        on(event: 'tick', listener: (dt: number) => void): void
    }
    events.on('tick', (dtMs: number) => {
        updateBiomeTint(dtMs)
        if (!paused) {
            timeOfDay += ((dtMs / 1000) * speed) / DAY_DURATION_SECONDS
            if (timeOfDay >= 1) {
                day += Math.floor(timeOfDay)
                timeOfDay -= Math.floor(timeOfDay)
            }
        }
        apply()
    })

    const controls: DayNightControls = {
        getTime: () => timeOfDay,
        setTime: (t: number) => {
            timeOfDay = ((t % 1) + 1) % 1
            apply()
        },
        getDay: () => day,
        getLabel,
        isPaused: () => paused,
        setPaused: (value: boolean) => { paused = value },
        getSpeed: () => speed,
        setSpeed: (multiplier: number) => { speed = Math.max(0, multiplier) },
    }
    ;(window as unknown as { __dayNight?: DayNightControls }).__dayNight = controls
    return controls
}
