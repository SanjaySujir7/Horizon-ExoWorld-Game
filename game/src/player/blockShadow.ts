import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder'
import type { Engine } from 'noa-engine'
import { AIR } from '../world/blocks'

const SHADOW_SIZE = 0.72
const MAX_HEIGHT = 8
const BASE_ALPHA = 0.42
const TEX_SIZE = 8

function createSquareShadowTexture(scene: ReturnType<Engine['rendering']['getScene']>): RawTexture {
    const data = new Uint8Array(TEX_SIZE * TEX_SIZE * 4)
    for (let y = 0; y < TEX_SIZE; y++) {
        for (let x = 0; x < TEX_SIZE; x++) {
            const edge = Math.max(Math.abs(x - (TEX_SIZE - 1) / 2), Math.abs(y - (TEX_SIZE - 1) / 2))
            const alpha = edge > 2.6 ? 90 : 220
            const idx = (y * TEX_SIZE + x) * 4
            data[idx] = 0
            data[idx + 1] = 0
            data[idx + 2] = 0
            data[idx + 3] = alpha
        }
    }
    const tex = RawTexture.CreateRGBATexture(
        data, TEX_SIZE, TEX_SIZE, scene,
        false, false, Texture.NEAREST_SAMPLINGMODE,
    )
    tex.hasAlpha = true
    tex.wrapU = Texture.CLAMP_ADDRESSMODE
    tex.wrapV = Texture.CLAMP_ADDRESSMODE
    return tex
}

/** Replaces NOA's round player shadow disc with a crisp blocky square shadow. */
export function enableSquarePlayerShadow(noa: Engine): void {
    const entities = noa.entities as unknown as {
        removeComponent(id: number, name: string): void
    }
    entities.removeComponent(noa.playerEntity, 'shadow')

    const scene = noa.rendering.getScene()
    const quad = CreateGround('player-square-shadow', { width: SHADOW_SIZE, height: SHADOW_SIZE }, scene)
    const mat = noa.rendering.makeStandardMaterial('player-square-shadow-mat')
    const tex = createSquareShadowTexture(scene)
    mat.diffuseTexture = tex
    mat.diffuseTexture.hasAlpha = true
    mat.useAlphaFromDiffuseTexture = true
    mat.diffuseColor.set(0, 0, 0)
    mat.ambientColor.set(0, 0, 0)
    mat.alpha = BASE_ALPHA
    mat.disableLighting = true
    quad.material = mat
    quad.isPickable = false
    quad.alwaysSelectAsActiveMesh = true
    quad.setEnabled(false)
    noa.rendering.addMeshToScene(quad, false)

    const local = [0, 0, 0]
    const events = noa as unknown as {
        on(event: 'beforeRender', listener: (dt: number) => void): void
    }
    events.on('beforeRender', () => {
        const pos = noa.entities.getPosition(noa.playerEntity)
        if (!pos) return
        const bx = Math.floor(pos[0])
        const bz = Math.floor(pos[2])
        const startY = Math.floor(pos[1])

        let groundY = Number.NaN
        for (let y = startY; y >= startY - MAX_HEIGHT; y--) {
            if (noa.getBlock(bx, y, bz) !== AIR) {
                groundY = y + 1
                break
            }
        }
        if (Number.isNaN(groundY)) {
            if (quad.isEnabled()) quad.setEnabled(false)
            return
        }

        const heightAbove = Math.max(0, pos[1] - groundY)
        const fade = Math.max(0, 1 - heightAbove / MAX_HEIGHT)
        const scale = 1 - heightAbove * 0.05
        noa.globalToLocal([pos[0], groundY + 0.015, pos[2]], null, local)
        quad.position.set(local[0], local[1], local[2])
        quad.scaling.set(scale, 1, scale)
        mat.alpha = BASE_ALPHA * fade
        if (!quad.isEnabled()) quad.setEnabled(true)
    })
}
