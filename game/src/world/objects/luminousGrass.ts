import { Material } from '@babylonjs/core/Materials/material'
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import '@babylonjs/core/Meshes/thinInstanceMesh'
import type { Engine } from 'noa-engine'
import { AIR, BLOCK } from '../blocks'

const TEX_SIZE = 16

const SHORT_GRASS_DENSITY = 0.09
const TALL_GRASS_DENSITY = 0.025
const MUSHROOM_DENSITY = 0.012

// Only render flora close to the player so nothing floats over distant
// un-meshed chunks or pokes out of the horizon fog.
const RENDER_RADIUS = 44
const FADE_START = 32
const REBUILD_STEP = 4
const MAX_SHORT = 1400
const MAX_TALL = 500
const MAX_MUSHROOMS = 260

function scatterHash(seed: number, x: number, z: number, salt = 0): number {
    let h = Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(seed ^ salt, 1442695041)
    h = Math.imul(h ^ (h >>> 13), 1274126177)
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

function createGrassTexture(
    scene: ReturnType<Engine['rendering']['getScene']>,
    name: string,
    blades: readonly [number, number, number][],
    brightTip: boolean,
): RawTexture {
    const data = new Uint8Array(TEX_SIZE * TEX_SIZE * 4)
    for (const [bx, height, lean] of blades) {
        for (let row = 0; row < height; row++) {
            const t = row / Math.max(1, height - 1)
            const px = Math.max(0, Math.min(TEX_SIZE - 1, Math.round(bx + lean * t * t)))
            const idx = (row * TEX_SIZE + px) * 4
            const r = Math.round(42 + t * (brightTip ? 68 : 50))
            const g = Math.round(136 + t * (brightTip ? 104 : 88))
            const b = Math.round(138 + t * (brightTip ? 92 : 74))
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
    const texture = RawTexture.CreateRGBATexture(data, TEX_SIZE, TEX_SIZE, scene, false, false, Texture.NEAREST_SAMPLINGMODE)
    texture.name = name
    texture.hasAlpha = true
    texture.wrapU = Texture.CLAMP_ADDRESSMODE
    texture.wrapV = Texture.CLAMP_ADDRESSMODE
    return texture
}

/** Crisp 16x16 pixel-art glowing alien mushroom (pale stalk + bioluminescent cap). */
function createMushroomTexture(scene: ReturnType<Engine['rendering']['getScene']>): RawTexture {
    const data = new Uint8Array(TEX_SIZE * TEX_SIZE * 4)
    const setPx = (x: number, y: number, r: number, g: number, b: number) => {
        if (x < 0 || x >= TEX_SIZE || y < 0 || y >= TEX_SIZE) return
        const i = (y * TEX_SIZE + x) * 4
        data[i] = r
        data[i + 1] = g
        data[i + 2] = b
        data[i + 3] = 255
    }

    // Main tall glowing mushroom (center-left).
    for (let y = 0; y < 7; y++) {
        setPx(6, y, 210, 206, 224)
        setPx(7, y, 186, 180, 204)
    }
    for (let x = 3; x <= 10; x++) setPx(x, 6, 46, 210, 206)
    for (let x = 3; x <= 10; x++) setPx(x, 7, 74, 244, 232)
    for (let x = 4; x <= 9; x++) setPx(x, 8, 92, 250, 238)
    for (let x = 5; x <= 8; x++) setPx(x, 9, 130, 255, 248)
    // Tiny glowing speckles on the cap.
    setPx(4, 7, 220, 255, 252)
    setPx(8, 8, 220, 255, 252)

    // Smaller companion mushroom (right side).
    for (let y = 0; y < 4; y++) setPx(12, y, 206, 198, 222)
    for (let x = 10; x <= 14; x++) setPx(x, 4, 80, 242, 228)
    for (let x = 11; x <= 13; x++) setPx(x, 5, 136, 255, 248)

    const texture = RawTexture.CreateRGBATexture(data, TEX_SIZE, TEX_SIZE, scene, false, false, Texture.NEAREST_SAMPLINGMODE)
    texture.name = 'luminous-mushroom'
    texture.hasAlpha = true
    texture.wrapU = Texture.CLAMP_ADDRESSMODE
    texture.wrapV = Texture.CLAMP_ADDRESSMODE
    return texture
}

function createCrossedQuadMesh(
    noa: Engine,
    name: string,
    width: number,
    height: number,
    texture: RawTexture,
    emissive: [number, number, number],
): Mesh {
    const scene = noa.rendering.getScene()
    const d = width * 0.5 * Math.SQRT1_2
    const positions = [
        -d, 0, -d,   d, 0,  d,   d, height,  d,  -d, height, -d,
        -d, 0,  d,   d, 0, -d,   d, height, -d,  -d, height,  d,
    ]
    const uvs = [
        0, 0,  1, 0,  1, 1,  0, 1,
        0, 0,  1, 0,  1, 1,  0, 1,
    ]
    const normals = [
        0, 1, 0,  0, 1, 0,  0, 1, 0,  0, 1, 0,
        0, 1, 0,  0, 1, 0,  0, 1, 0,  0, 1, 0,
    ]
    const indices = [0, 1, 2,  0, 2, 3,  4, 5, 6,  4, 6, 7]

    const mesh = new Mesh(name, scene)
    const vertexData = new VertexData()
    vertexData.positions = positions
    vertexData.uvs = uvs
    vertexData.normals = normals
    vertexData.indices = indices
    vertexData.applyToMesh(mesh)

    const material = noa.rendering.makeStandardMaterial(`${name}-mat`)
    material.diffuseTexture = texture
    material.diffuseTexture.hasAlpha = true
    material.useAlphaFromDiffuseTexture = true
    material.transparencyMode = Material.MATERIAL_ALPHATEST
    material.alphaCutOff = 0.5
    material.fogEnabled = true
    material.emissiveColor.set(emissive[0], emissive[1], emissive[2])
    material.backFaceCulling = false

    mesh.material = material
    mesh.isPickable = false
    mesh.alwaysSelectAsActiveMesh = true
    mesh.doNotSyncBoundingInfo = true
    mesh.isVisible = false
    noa.rendering.addMeshToScene(mesh, false)
    return mesh
}

function writeMatrix(out: Float32Array, index: number, localPos: number[], scale: number): void {
    const o = index * 16
    out[o] = scale
    out[o + 1] = 0
    out[o + 2] = 0
    out[o + 3] = 0
    out[o + 4] = 0
    out[o + 5] = scale
    out[o + 6] = 0
    out[o + 7] = 0
    out[o + 8] = 0
    out[o + 9] = 0
    out[o + 10] = scale
    out[o + 11] = 0
    out[o + 12] = localPos[0]
    out[o + 13] = localPos[1]
    out[o + 14] = localPos[2]
    out[o + 15] = 1
}

/**
 * Renders deterministic seeded short grass, tall grass, and glowing alien
 * mushrooms strictly on top of loaded `luminous_grass` blocks near the player
 * using per-chunk caching and in-place ThinInstance buffer updates (3 draw calls total).
 */
export function enableLuminousGrass(
    noa: Engine,
    seed: number,
    getTimeOfDay?: () => number,
): (wx?: number, wz?: number) => void {
    const scene = noa.rendering.getScene()
    const COL_SIZE = 16

    const shortMesh = createCrossedQuadMesh(
        noa, 'luminous-tuft-short', 0.64, 0.40,
        createGrassTexture(scene, 'luminous-grass-short', [
            [2, 7, -1], [4, 10, -1], [6, 12, 0], [8, 14, 1], [10, 11, 1], [12, 8, 1], [14, 6, 1],
        ], false),
        [0, 0, 0],
    )
    const tallMesh = createCrossedQuadMesh(
        noa, 'luminous-tuft-tall', 0.72, 0.76,
        createGrassTexture(scene, 'luminous-grass-tall', [
            [2, 10, -2], [5, 14, -1], [8, 16, 1], [11, 13, 2], [14, 9, 2],
        ], true),
        [0.02, 0.08, 0.08],
    )
    const mushroomMesh = createCrossedQuadMesh(
        noa, 'luminous-mushroom-instanced', 0.62, 0.56,
        createMushroomTexture(scene),
        [0.14, 0.46, 0.44],
    )

    const shortMatrices = new Float32Array(MAX_SHORT * 16)
    const tallMatrices = new Float32Array(MAX_TALL * 16)
    const mushroomMatrices = new Float32Array(MAX_MUSHROOMS * 16)
    // Allocate dynamic GPU buffers once; subsequent updates call thinInstanceBufferUpdated.
    shortMesh.thinInstanceSetBuffer('matrix', shortMatrices, 16, false)
    tallMesh.thinInstanceSetBuffer('matrix', tallMatrices, 16, false)
    mushroomMesh.thinInstanceSetBuffer('matrix', mushroomMatrices, 16, false)
    shortMesh.thinInstanceCount = 0
    tallMesh.thinInstanceCount = 0
    mushroomMesh.thinInstanceCount = 0

    type FloraSpot = { x: number; y: number; z: number; kind: 1 | 2 | 3 }
    // Cache flora positions per 16x16 horizontal chunk so digging/placing only
    // re-scans the single affected column chunk instead of all 6,077 columns.
    const chunkCache = new Map<string, FloraSpot[]>()
    const localPos = [0, 0, 0]

    let lastCellX = Number.NaN
    let lastCellY = Number.NaN
    let lastCellZ = Number.NaN
    let lastOffsetX = noa.worldOriginOffset[0]
    let lastOffsetY = noa.worldOriginOffset[1]
    let lastOffsetZ = noa.worldOriginOffset[2]
    let dirty = true

    function upload(mesh: Mesh, count: number): void {
        mesh.thinInstanceCount = count
        if (count > 0) mesh.thinInstanceBufferUpdated('matrix')
        mesh.isVisible = count > 0
    }

    function scanColumnChunk(cx: number, cz: number, minY: number, maxY: number): FloraSpot[] {
        const spots: FloraSpot[] = []
        const startX = cx * COL_SIZE
        const startZ = cz * COL_SIZE
        for (let lx = 0; lx < COL_SIZE; lx++) {
            const wx = startX + lx
            for (let lz = 0; lz < COL_SIZE; lz++) {
                const wz = startZ + lz
                const mushRoll = scatterHash(seed, wx, wz, 0x3a91)
                const tallRoll = scatterHash(seed, wx, wz, 0x7b21)
                const shortRoll = scatterHash(seed, wx, wz)

                let kind: 0 | 1 | 2 | 3 = 0 // 1=short, 2=tall, 3=mushroom
                if (mushRoll < MUSHROOM_DENSITY) kind = 3
                else if (tallRoll < TALL_GRASS_DENSITY) kind = 2
                else if (shortRoll < SHORT_GRASS_DENSITY) kind = 1
                if (kind === 0) continue

                for (let wy = maxY; wy >= minY; wy--) {
                    if (noa.getBlock(wx, wy, wz) !== BLOCK.luminous_grass) continue
                    if (noa.getBlock(wx, wy + 1, wz) !== AIR) break
                    spots.push({ x: wx + 0.5, y: wy + 1, z: wz + 0.5, kind })
                    break
                }
            }
        }
        return spots
    }

    function rebuild(px: number, py: number, pz: number): void {
        const minCx = Math.floor((px - RENDER_RADIUS) / COL_SIZE)
        const maxCx = Math.floor((px + RENDER_RADIUS) / COL_SIZE)
        const minCz = Math.floor((pz - RENDER_RADIUS) / COL_SIZE)
        const maxCz = Math.floor((pz + RENDER_RADIUS) / COL_SIZE)
        const minY = Math.floor(py) - 24
        const maxY = Math.floor(py) + 28
        let nShort = 0
        let nTall = 0
        let nMush = 0

        // Evict cached chunks well outside render radius to keep memory bounded.
        if (chunkCache.size > 80) {
            for (const key of chunkCache.keys()) {
                const sep = key.indexOf(',')
                const kx = Number(key.slice(0, sep))
                const kz = Number(key.slice(sep + 1))
                if (kx < minCx - 2 || kx > maxCx + 2 || kz < minCz - 2 || kz > maxCz + 2) {
                    chunkCache.delete(key)
                }
            }
        }

        for (let cx = minCx; cx <= maxCx; cx++) {
            for (let cz = minCz; cz <= maxCz; cz++) {
                const key = `${cx},${cz}`
                let spots = chunkCache.get(key)
                if (!spots) {
                    spots = scanColumnChunk(cx, cz, minY, maxY)
                    chunkCache.set(key, spots)
                }
                for (let i = 0; i < spots.length; i++) {
                    const spot = spots[i]
                    const dist = Math.hypot(spot.x - px, spot.z - pz)
                    if (dist > RENDER_RADIUS) continue
                    const fade = dist <= FADE_START
                        ? 1
                        : Math.max(0, 1 - (dist - FADE_START) / (RENDER_RADIUS - FADE_START))
                    if (fade <= 0.05) continue

                    noa.globalToLocal([spot.x, spot.y, spot.z], null, localPos)
                    if (spot.kind === 3 && nMush < MAX_MUSHROOMS) writeMatrix(mushroomMatrices, nMush++, localPos, fade)
                    else if (spot.kind === 2 && nTall < MAX_TALL) writeMatrix(tallMatrices, nTall++, localPos, fade)
                    else if (spot.kind === 1 && nShort < MAX_SHORT) writeMatrix(shortMatrices, nShort++, localPos, fade)
                }
            }
        }

        upload(shortMesh, nShort)
        upload(tallMesh, nTall)
        upload(mushroomMesh, nMush)
        dirty = false
    }

    const mushroomMat = mushroomMesh.material as { emissiveColor: { set(r: number, g: number, b: number): void } } | null
    let glowTime = 0

    const events = noa as unknown as {
        on(event: 'beforeRender', listener: (dt: number) => void): void
    }
    events.on('beforeRender', (dtMs: number) => {
        // Keep base meshes at local (0,0,0) so thin-instance localPos matches world.
        shortMesh.position.set(0, 0, 0)
        tallMesh.position.set(0, 0, 0)
        mushroomMesh.position.set(0, 0, 0)

        // Bioluminescent mushroom glow ramps up smoothly as night falls (0.50 -> 0.75 -> 1.00).
        if (mushroomMat) {
            glowTime += Math.min(dtMs, 100) / 1000
            const t = getTimeOfDay ? getTimeOfDay() : 0.25
            // Distance from midday (0.25): 0 = noon, 0.5 = midnight.
            const distFromNoon = Math.abs((((t - 0.25) % 1) + 1.5) % 1 - 0.5)
            const rawNight = Math.max(0, Math.min(1, (distFromNoon - 0.22) / 0.16))
            const nightGlow = rawNight * rawNight * (3 - 2 * rawNight)
            const pulse = 1 + 0.08 * Math.sin(glowTime * 2.1) * nightGlow
            const r = (0.06 + 0.20 * nightGlow) * pulse
            const g = (0.20 + 0.76 * nightGlow) * pulse
            const b = (0.19 + 0.72 * nightGlow) * pulse
            mushroomMat.emissiveColor.set(r, g, b)
        }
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

    const invalidateAll = () => {
        chunkCache.clear()
        dirty = true
    }
    setTimeout(invalidateAll, 400)
    setTimeout(invalidateAll, 1200)

    return (wx?: number, wz?: number) => {
        if (typeof wx === 'number' && typeof wz === 'number') {
            chunkCache.delete(`${Math.floor(wx / COL_SIZE)},${Math.floor(wz / COL_SIZE)}`)
        } else {
            chunkCache.clear()
        }
        dirty = true
    }
}
