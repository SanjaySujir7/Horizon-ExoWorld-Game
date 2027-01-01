import { Material } from '@babylonjs/core/Materials/material'
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import '@babylonjs/core/Meshes/thinInstanceMesh'
import type { Engine } from 'noa-engine'
import { AIR, BLOCK } from '../blocks'

const TEX_SIZE = 16
const TUFT_WIDTH = 0.64
const TUFT_HEIGHT = 0.40
const LUMINOUS_GRASS_DENSITY = 0.03

// Only render tufts close to the player so they never float over distant
// un-meshed chunks or poke out of the horizon fog.
const RENDER_RADIUS = 44
const FADE_START = 32
const REBUILD_STEP = 4
const MAX_TUFTS = 1200

function scatterHash(seed: number, x: number, z: number): number {
    let h = Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(seed, 1442695041)
    h = Math.imul(h ^ (h >>> 13), 1274126177)
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/**
 * Generates a crisp 16x16 pixel-art alien grass tuft texture matched to the
 * cool cyan-turquoise palette of alien_grass_top_16x16_s1337.png.
 */
function createTuftTexture(scene: ReturnType<Engine['rendering']['getScene']>): RawTexture {
    const data = new Uint8Array(TEX_SIZE * TEX_SIZE * 4)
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

function createTuftBaseMesh(noa: Engine): Mesh {
    const scene = noa.rendering.getScene()
    const d = TUFT_WIDTH * 0.5 * Math.SQRT1_2
    const y0 = 0
    const y1 = TUFT_HEIGHT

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

    const mesh = new Mesh('luminous-tuft-instanced', scene)
    const vertexData = new VertexData()
    vertexData.positions = positions
    vertexData.uvs = uvs
    vertexData.normals = normals
    vertexData.indices = indices
    vertexData.applyToMesh(mesh)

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

    mesh.material = material
    mesh.isPickable = false
    mesh.alwaysSelectAsActiveMesh = true
    mesh.doNotSyncBoundingInfo = true
    return mesh
}

/**
 * Renders deterministic seeded grass tufts strictly on top of loaded
 * `luminous_grass` blocks near the player (1 draw call via ThinInstance).
 * Avoids NOA's ObjectMesher rendering tufts over un-meshed distant chunks.
 */
export function enableLuminousGrass(noa: Engine, seed: number): () => void {
    const mesh = createTuftBaseMesh(noa)
    noa.rendering.addMeshToScene(mesh, false)

    const matrices = new Float32Array(MAX_TUFTS * 16)
    const localPos = [0, 0, 0]
    let lastCellX = Number.NaN
    let lastCellY = Number.NaN
    let lastCellZ = Number.NaN
    let dirty = true

    function rebuild(px: number, py: number, pz: number): void {
        const cx = Math.floor(px)
        const cy = Math.floor(py)
        const cz = Math.floor(pz)
        const minY = cy - 16
        const maxY = cy + 20
        let count = 0

        for (let dx = -RENDER_RADIUS; dx <= RENDER_RADIUS && count < MAX_TUFTS; dx++) {
            const wx = cx + dx
            for (let dz = -RENDER_RADIUS; dz <= RENDER_RADIUS && count < MAX_TUFTS; dz++) {
                const dist = Math.hypot(dx, dz)
                if (dist > RENDER_RADIUS) continue
                const wz = cz + dz
                if (scatterHash(seed, wx, wz) >= LUMINOUS_GRASS_DENSITY) continue

                // Find the topmost luminous_grass block with air above it in this column.
                for (let wy = maxY; wy >= minY; wy--) {
                    if (noa.getBlock(wx, wy, wz) !== BLOCK.luminous_grass) continue
                    if (noa.getBlock(wx, wy + 1, wz) !== AIR) break

                    const fade = dist <= FADE_START
                        ? 1
                        : Math.max(0, 1 - (dist - FADE_START) / (RENDER_RADIUS - FADE_START))
                    if (fade <= 0.05) break

                    noa.globalToLocal([wx + 0.5, wy + 1, wz + 0.5], null, localPos)
                    const o = count * 16
                    // Identity matrix with distance-tapered scale so tufts shrink away smoothly.
                    matrices[o] = fade
                    matrices[o + 1] = 0
                    matrices[o + 2] = 0
                    matrices[o + 3] = 0
                    matrices[o + 4] = 0
                    matrices[o + 5] = fade
                    matrices[o + 6] = 0
                    matrices[o + 7] = 0
                    matrices[o + 8] = 0
                    matrices[o + 9] = 0
                    matrices[o + 10] = fade
                    matrices[o + 11] = 0
                    matrices[o + 12] = localPos[0]
                    matrices[o + 13] = localPos[1]
                    matrices[o + 14] = localPos[2]
                    matrices[o + 15] = 1
                    count++
                    break
                }
            }
        }

        mesh.thinInstanceSetBuffer('matrix', matrices, 16, false)
        mesh.thinInstanceCount = count
        mesh.isVisible = count > 0
        dirty = false
    }

    const events = noa as unknown as {
        on(event: 'beforeRender', listener: (dt: number) => void): void
    }
    let lastOffsetX = noa.worldOriginOffset[0]
    let lastOffsetY = noa.worldOriginOffset[1]
    let lastOffsetZ = noa.worldOriginOffset[2]

    events.on('beforeRender', () => {
        // Keep the base mesh at local (0,0,0) so thin-instance localPos matrices
        // are never double-shifted after NOA's origin rebasing.
        mesh.position.set(0, 0, 0)
        const pos = noa.entities.getPosition(noa.playerEntity)
        if (!pos) return
        const ox = noa.worldOriginOffset[0]
        const oy = noa.worldOriginOffset[1]
        const oz = noa.worldOriginOffset[2]
        const cellX = Math.floor(pos[0] / REBUILD_STEP)
        const cellY = Math.floor(pos[1] / REBUILD_STEP)
        const cellZ = Math.floor(pos[2] / REBUILD_STEP)
        if (dirty || cellX !== lastCellX || cellY !== lastCellY || cellZ !== lastCellZ ||
            ox !== lastOffsetX || oy !== lastOffsetY || oz !== lastOffsetZ) {
            lastCellX = cellX
            lastCellY = cellY
            lastCellZ = cellZ
            lastOffsetX = ox
            lastOffsetY = oy
            lastOffsetZ = oz
            rebuild(pos[0], pos[1], pos[2])
        }
    })

    // Refresh after initial chunks stream in.
    setTimeout(() => { dirty = true }, 400)
    setTimeout(() => { dirty = true }, 1200)

    return () => { dirty = true }
}
