import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial'
import { Color3 } from '@babylonjs/core/Maths/math.color'
import { CreateBoxVertexData } from '@babylonjs/core/Meshes/Builders/boxBuilder'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import type { Scene } from '@babylonjs/core/scene'
import type { Engine } from 'noa-engine'

// The flat cloud pattern repeats every tile. Moving the layer in whole tiles
// keeps clouds world-anchored while its geometry covers every camera position.
const CLOUD_TILE = 256
// Above the highest terrain any biome can reach.
const CLOUD_HEIGHT = 240
// Wide enough that recentering the repeating pattern happens beyond useful view.
const TILE_RANGE = 4
const CLUSTERS_PER_TILE = 4
const CLOUD_BOX_HEIGHT = 3
const DRIFT_X = 1.2 // blocks per second
const DRIFT_Z = 0.4

export type CloudBox = { x: number; y: number; z: number; width: number; height: number; depth: number }

function hash(a: number, b: number): number {
    let h = Math.imul(a + 1, 374761393) + Math.imul(b + 1, 668265263)
    h = Math.imul(h ^ (h >>> 13), 1274126177)
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

const range = (n: number, salt: number, min: number, max: number) => min + hash(n, salt) * (max - min)

function patternBoxes(): CloudBox[] {
    const boxes: CloudBox[] = []
    for (let n = 0; n < CLUSTERS_PER_TILE; n++) {
        const x = range(n, 1, 44, CLOUD_TILE - 44)
        const z = range(n, 2, 44, CLOUD_TILE - 44)
        const width = range(n, 3, 24, 36)
        const depth = range(n, 4, 14, 22)
        boxes.push({ x, y: 0, z, width, height: CLOUD_BOX_HEIGHT, depth })
        boxes.push({ x: x + width * 0.22, y: 2, z: z + depth * 0.18,
            width: range(n, 5, 12, 20), height: CLOUD_BOX_HEIGHT, depth: range(n, 6, 10, 14) })
        boxes.push({ x: x - width * 0.24, y: 1.5, z: z - depth * 0.16,
            width: range(n, 7, 10, 16), height: 2, depth: range(n, 8, 8, 12) })
    }
    return boxes
}

export function buildCloudBoxes(): CloudBox[] {
    const pattern = patternBoxes()
    const boxes: CloudBox[] = []
    for (let tx = -TILE_RANGE; tx <= TILE_RANGE; tx++) for (let tz = -TILE_RANGE; tz <= TILE_RANGE; tz++) {
        for (const box of pattern) {
            boxes.push({ ...box, x: box.x + tx * CLOUD_TILE, z: box.z + tz * CLOUD_TILE })
        }
    }
    return boxes
}

function buildCloudMesh(scene: Scene): Mesh {
    const boxes = buildCloudBoxes()
    const template = CreateBoxVertexData({ size: 1 })
    const positions = template.positions!
    const normals = template.normals!
    const uvs = template.uvs!
    const indices = template.indices!
    const vertexCount = positions.length / 3

    const mergedPositions = new Float32Array(boxes.length * positions.length)
    const mergedNormals = new Float32Array(boxes.length * normals.length)
    const mergedUvs = new Float32Array(boxes.length * uvs.length)
    const mergedIndices = new Uint32Array(boxes.length * indices.length)
    for (let b = 0; b < boxes.length; b++) {
        const box = boxes[b]
        const posOffset = b * positions.length
        for (let v = 0; v < vertexCount; v++) {
            const j = v * 3
            mergedPositions[posOffset + j] = positions[j] * box.width + box.x
            mergedPositions[posOffset + j + 1] = positions[j + 1] * box.height + box.y
            mergedPositions[posOffset + j + 2] = positions[j + 2] * box.depth + box.z
        }
        mergedNormals.set(normals, b * normals.length)
        mergedUvs.set(uvs, b * uvs.length)
        const indexOffset = b * indices.length
        for (let i = 0; i < indices.length; i++) mergedIndices[indexOffset + i] = indices[i] + b * vertexCount
    }

    const data = new VertexData()
    data.positions = mergedPositions
    data.normals = mergedNormals
    data.uvs = mergedUvs
    data.indices = mergedIndices
    const mesh = new Mesh('clouds', scene)
    data.applyToMesh(mesh, false)
    return mesh
}

export function startClouds(noa: Engine): void {
    const scene = noa.rendering.getScene()
    const mesh = buildCloudMesh(scene)
    const material = new StandardMaterial('cloud-material', scene)
    material.disableLighting = true
    material.emissiveColor = new Color3(0.96, 0.98, 1)
    material.fogEnabled = false
    mesh.material = material
    mesh.isPickable = false
    mesh.alwaysSelectAsActiveMesh = true
    material.freeze()
    noa.rendering.addMeshToScene(mesh, false)

    const worldPos = [0, CLOUD_HEIGHT, 0]
    const localPos = [0, 0, 0]
    let driftX = 0
    let driftZ = 0
    function update(dt: number): void {
        const seconds = dt / 1000
        driftX = (driftX + seconds * DRIFT_X) % CLOUD_TILE
        driftZ = (driftZ + seconds * DRIFT_Z) % CLOUD_TILE
        const camera = noa.camera.getTargetPosition()
        worldPos[0] = Math.floor(camera[0] / CLOUD_TILE) * CLOUD_TILE + driftX
        worldPos[2] = Math.floor(camera[2] / CLOUD_TILE) * CLOUD_TILE + driftZ
        noa.globalToLocal(worldPos, null, localPos)
        mesh.position.set(localPos[0], localPos[1], localPos[2])
    }
    update(0)
    const events = noa as unknown as { on(event: 'beforeRender', listener: (dt: number) => void): void }
    events.on('beforeRender', update)
}
