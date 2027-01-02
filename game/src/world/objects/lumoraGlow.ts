import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial'
import type { Engine } from 'noa-engine'
import { MATERIAL_TEXTURES } from '../blockTextures'

const BARK_MATS = [
    { name: 'lumora_wood', url: MATERIAL_TEXTURES.lumora_wood },
    { name: 'lumora_wood_top', url: MATERIAL_TEXTURES.lumora_wood_top },
] as const

/** Builds an emissive mask keeping only bright cyan pores (violet bark stays black). */
function buildPoreMask(
    scene: ReturnType<Engine['rendering']['getScene']>,
    url: string,
    onReady: (tex: RawTexture) => void,
): void {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
        const w = img.naturalWidth || 16
        const h = img.naturalHeight || 16
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d')
        if (!ctx) return
        ctx.drawImage(img, 0, 0, w, h)
        const src = ctx.getImageData(0, 0, w, h).data
        const out = new Uint8Array(w * h * 4)
        for (let i = 0; i < src.length; i += 4) {
            const r = src[i]
            const g = src[i + 1]
            const b = src[i + 2]
            // Match the bright bioluminescent cyan pores in lumora_bark_*.png.
            if (g > 140 && b > 120) {
                out[i] = r
                out[i + 1] = g
                out[i + 2] = b
                out[i + 3] = 255
            } else {
                out[i + 3] = 255
            }
        }
        const tex = RawTexture.CreateRGBATexture(out, w, h, scene, false, false, Texture.NEAREST_SAMPLINGMODE)
        tex.name = `${url}-emissive-mask`
        tex.wrapU = Texture.CLAMP_ADDRESSMODE
        tex.wrapV = Texture.CLAMP_ADDRESSMODE
        onReady(tex)
    }
    img.src = url
}

/**
 * Makes only the cyan pores on giant Lumora tree trunks softly glow at night
 * without modifying the supplied bark PNGs or adding any draw calls.
 */
export function enableLumoraBarkGlow(noa: Engine, getTimeOfDay: () => number): void {
    const scene = noa.rendering.getScene()
    const materials: StandardMaterial[] = []

    for (const { name, url } of BARK_MATS) {
        const mat = scene.getMaterialByName(name) as StandardMaterial | null
        if (!mat || !url) continue
        materials.push(mat)
        buildPoreMask(scene, url, (mask) => {
            mat.emissiveTexture = mask
            mat.emissiveColor.set(0.08, 0.14, 0.12)
        })
    }
    if (materials.length === 0) return

    let glowTime = 0
    const events = noa as unknown as {
        on(event: 'beforeRender', listener: (dt: number) => void): void
    }
    events.on('beforeRender', (dtMs: number) => {
        glowTime += Math.min(dtMs, 100) / 1000
        const t = getTimeOfDay()
        const distFromNoon = Math.abs((((t - 0.25) % 1) + 1.5) % 1 - 0.5)
        const rawNight = Math.max(0, Math.min(1, (distFromNoon - 0.22) / 0.16))
        const night = rawNight * rawNight * (3 - 2 * rawNight)
        const pulse = 1 + 0.08 * Math.sin(glowTime * 1.7) * night
        const strength = (0.10 + night * 0.90) * pulse
        for (const mat of materials) {
            if (!mat.emissiveTexture) continue
            mat.emissiveColor.set(strength * 0.72, strength, strength * 0.92)
        }
    })
}
