import { Material } from '@babylonjs/core/Materials/material'
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder'
import type { Engine } from 'noa-engine'

const TEX_SIZE = 16
const STAGE_COUNT = 8
// Slightly larger than 1.0 so the crack overlay sits cleanly outside voxel faces.
const BOX_SIZE = 1.004

// Asymmetric jagged fracture lines (classic blocky stone cracks rather than a radial web).
const CRACK_PATHS: readonly (readonly [number, number])[][] = [
    [[5, 6], [6, 7], [7, 8], [7, 10], [8, 12], [6, 14]],
    [[7, 8], [9, 8], [10, 6], [12, 5], [14, 6]],
    [[9, 8], [11, 9], [12, 11], [14, 12]],
    [[6, 7], [4, 5], [3, 3], [1, 2]],
    [[7, 10], [5, 11], [3, 12], [1, 13]],
    [[10, 6], [10, 4], [11, 2]],
    [[12, 11], [11, 13], [10, 15]],
    [[4, 5], [2, 6], [0, 7]],
]

function drawPixel(data: Uint8Array, x: number, y: number, alpha: number): void {
    if (x < 0 || x >= TEX_SIZE || y < 0 || y >= TEX_SIZE) return
    const idx = (y * TEX_SIZE + x) * 4
    // Crisp dark crack pixel with subtle highlight edge left untouched.
    if (data[idx + 3] >= alpha) return
    data[idx] = 16
    data[idx + 1] = 12
    data[idx + 2] = 20
    data[idx + 3] = alpha
}

function drawSegment(data: Uint8Array, x0: number, y0: number, x1: number, y1: number): void {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))
    for (let s = 0; s <= steps; s++) {
        const t = steps === 0 ? 0 : s / steps
        drawPixel(data, Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t), 220)
    }
}

function createStageTexture(scene: ReturnType<Engine['rendering']['getScene']>, stage: number): RawTexture {
    const data = new Uint8Array(TEX_SIZE * TEX_SIZE * 4)
    const frac = (stage + 1) / STAGE_COUNT
    const activePaths = Math.max(2, Math.ceil(CRACK_PATHS.length * frac))

    for (let p = 0; p < activePaths; p++) {
        const path = CRACK_PATHS[p]
        const maxSegments = Math.max(1, Math.ceil((path.length - 1) * frac))
        for (let s = 0; s < maxSegments; s++) {
            const [x0, y0] = path[s]
            const [x1, y1] = path[s + 1]
            drawSegment(data, x0, y0, x1, y1)
        }
    }

    // Center chip deepens on later stages.
    if (stage >= 2) drawPixel(data, 7, 8, 220)
    if (stage >= 4) {
        drawPixel(data, 8, 7, 220)
        drawPixel(data, 9, 8, 220)
    }
    if (stage >= 6) {
        drawPixel(data, 8, 9, 220)
        drawPixel(data, 7, 7, 220)
        drawPixel(data, 9, 9, 220)
    }

    const texture = RawTexture.CreateRGBATexture(
        data, TEX_SIZE, TEX_SIZE, scene,
        false, false, Texture.NEAREST_SAMPLINGMODE,
    )
    texture.name = `block-crack-${stage}`
    texture.hasAlpha = true
    texture.wrapU = Texture.CLAMP_ADDRESSMODE
    texture.wrapV = Texture.CLAMP_ADDRESSMODE
    return texture
}

/**
 * Reusable cube overlay showing classic Minecraft-style progressive pixel
 * cracks on the block currently being mined.
 */
export function createBreakOverlay(noa: Engine) {
    const scene = noa.rendering.getScene()
    const stages = Array.from({ length: STAGE_COUNT }, (_, i) => createStageTexture(scene, i))

    const box = CreateBox('block-break-overlay', { size: BOX_SIZE }, scene)
    const material = noa.rendering.makeStandardMaterial('block-break-mat')
    material.diffuseTexture = stages[0]
    material.diffuseTexture.hasAlpha = true
    material.useAlphaFromDiffuseTexture = true
    material.transparencyMode = Material.MATERIAL_ALPHATEST
    material.alphaCutOff = 0.5
    material.emissiveColor.set(0, 0, 0)
    material.backFaceCulling = true
    box.material = material
    box.isPickable = false
    box.alwaysSelectAsActiveMesh = true
    box.setEnabled(false)
    noa.rendering.addMeshToScene(box, false)

    const local = [0, 0, 0]
    let currentStage = 0

    function update(position: readonly number[], progress: number): void {
        const clamped = Math.max(0, Math.min(0.999, progress))
        const stage = Math.floor(clamped * STAGE_COUNT)
        if (stage !== currentStage) {
            currentStage = stage
            material.diffuseTexture = stages[stage]
        }
        // Re-convert every update so the overlay survives NOA origin rebasing.
        noa.globalToLocal(position, null, local)
        box.position.set(local[0] + 0.5, local[1] + 0.5, local[2] + 0.5)
        if (!box.isEnabled()) box.setEnabled(true)
    }

    function hide(): void {
        if (box.isEnabled()) box.setEnabled(false)
    }

    return { update, hide }
}
