import { Material } from '@babylonjs/core/Materials/material'
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import type { Engine } from 'noa-engine'

const TEX_SIZE = 16
const TUFT_WIDTH = 0.78
const TUFT_HEIGHT = 0.58

/**
 * Generates a crisp 16x16 pixel-art alien grass tuft texture matched to the
 * cool aqua-teal palette of luminous_grass (#46c8b4) so it blends naturally
 * with the ground.
 */
function createTuftTexture(scene: ReturnType<Engine['rendering']['getScene']>): RawTexture {
    const data = new Uint8Array(TEX_SIZE * TEX_SIZE * 4)
    // Blade silhouettes: [baseX, heightPixels, leanAtTip]
    const blades: readonly [number, number, number][] = [
        [2, 7, -1],
        [4, 10, -1],
        [6, 12, 0],
        [8, 14, 1],
        [10, 11, 1],
        [12, 8, 1],
        [14, 6, 1],
    ]

    for (const [bx, height, lean] of blades) {
        for (let row = 0; row < height; row++) {
            const t = row / Math.max(1, height - 1)
            const px = Math.max(0, Math.min(TEX_SIZE - 1, Math.round(bx + lean * t * t)))
            const idx = (row * TEX_SIZE + px) * 4

            // Cool cyan-turquoise ramp matching alien_grass_top_16x16_s1337.png
            // (blue stays close to green so it reads aqua-teal, not leaf-green).
            const r = Math.round(42 + t * 50)
            const g = Math.round(136 + t * 88)
            const b = Math.round(138 + t * 74)
            data[idx] = r
            data[idx + 1] = g
            data[idx + 2] = b
            data[idx + 3] = 255

            if (row < 3 && px + 1 < TEX_SIZE) {
                const idx2 = (row * TEX_SIZE + px + 1) * 4
                if (data[idx2 + 3] === 0) {
                    data[idx2] = Math.round(r * 0.88)
                    data[idx2 + 1] = Math.round(g * 0.88)
                    data[idx2 + 2] = Math.round(b * 0.88)
                    data[idx2 + 3] = 255
                }
            }
        }
    }

    const texture = RawTexture.CreateRGBATexture(
        data, TEX_SIZE, TEX_SIZE, scene,
        false, false, Texture.NEAREST_SAMPLINGMODE,
    )
    texture.name = 'luminous-grass-tuft'
    texture.hasAlpha = true
    texture.wrapU = Texture.CLAMP_ADDRESSMODE
    texture.wrapV = Texture.CLAMP_ADDRESSMODE
    return texture
}

/**
 * Builds a crossed-quad base mesh for NOA's default instanced object path.
 * NOA centers default instances at (+0.5, +0.5, +0.5), so placing the bottom
 * vertices at y = -0.5 keeps every tuft flush on top of the block below.
 */
export function createLuminousGrassMesh(noa: Engine): Mesh {
    const scene = noa.rendering.getScene()
    const d = TUFT_WIDTH * 0.5 * Math.SQRT1_2
    const y0 = -0.5
    const y1 = y0 + TUFT_HEIGHT

    const positions = [
        -d, y0, -d,   d, y0,  d,   d, y1,  d,  -d, y1, -d,
        -d, y0,  d,   d, y0, -d,   d, y1, -d,  -d, y1,  d,
    ]
    const uvs = [
        0, 0,  1, 0,  1, 1,  0, 1,
        0, 0,  1, 0,  1, 1,  0, 1,
    ]
    const normals = [
        0, 1, 0,  0, 1, 0,  0, 1, 0,  0, 1, 0,
        0, 1, 0,  0, 1, 0,  0, 1, 0,  0, 1, 0,
    ]
    const indices = [
        0, 1, 2,  0, 2, 3,
        4, 5, 6,  4, 6, 7,
    ]

    const mesh = new Mesh('luminous-tuft-base', scene)
    const vertexData = new VertexData()
    vertexData.positions = positions
    vertexData.uvs = uvs
    vertexData.normals = normals
    vertexData.indices = indices
    vertexData.applyToMesh(mesh)

    // Match NOA's terrain material defaults (ambientColor = 1, diffuseColor = 1,
    // specularColor = 0) so tufts receive identical lighting and blend with the ground.
    const material = noa.rendering.makeStandardMaterial('luminous-tuft-mat')
    const texture = createTuftTexture(scene)
    material.diffuseTexture = texture
    material.diffuseTexture.hasAlpha = true
    material.useAlphaFromDiffuseTexture = true
    material.transparencyMode = Material.MATERIAL_ALPHATEST
    material.alphaCutOff = 0.5
    material.fogEnabled = true
    material.emissiveColor.set(0, 0, 0)
    material.backFaceCulling = false
    // Do NOT freeze: NOA updates thinInstance buffers dynamically as chunks stream in/out.

    mesh.material = material
    mesh.isPickable = false
    return mesh
}
