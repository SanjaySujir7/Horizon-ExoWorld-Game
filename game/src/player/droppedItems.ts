import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder'
import '@babylonjs/core/Meshes/thinInstanceMesh'
import type { Engine } from 'noa-engine'
import { AIR, BLOCK, getBlockColor, getBlockFaceTextures } from '../world/blocks'

const MAX_DROPS_PER_TYPE = 32
const DROP_SIZE = 0.28
const GRAVITY = -16
const BOB_AMPLITUDE = 0.08
const BOB_SPEED = 3.2
const SPIN_SPEED = 2.0
const MAGNET_RADIUS = 1.8
const COLLECT_RADIUS = 0.65
const MAGNET_SPEED = 8.0
const PICKUP_DELAY_S = 0.35

type DroppedItem = {
    x: number
    y: number
    z: number
    vx: number
    vy: number
    vz: number
    age: number
    phase: number
    grounded: boolean
}

type DropGroup = {
    blockID: number
    mesh: Mesh
    matrices: Float32Array
    items: DroppedItem[]
}

/**
 * Pooled per-block-type thin-instance renderer for dropped spinning block cubes.
 * Each block type gets one reusable textured mesh (1 draw call per type on the ground).
 */
export function createDroppedItems(noa: Engine, onCollect: (blockID: number) => boolean) {
    const scene = noa.rendering.getScene()
    const groups = new Map<number, DropGroup>()
    const local = [0, 0, 0]

    function getGroup(blockID: number): DropGroup {
        const existing = groups.get(blockID)
        if (existing) return existing

        const faces = getBlockFaceTextures(blockID)
        const mesh = CreateBox(`dropped-item-${blockID}`, { size: DROP_SIZE }, scene)
        const material = noa.rendering.makeStandardMaterial(`dropped-item-mat-${blockID}`)
        if (faces) {
            // Use the block's top texture cleanly across the floating cube (no atlas timing issues).
            const tex = new Texture(faces[0], scene, false, true, Texture.NEAREST_SAMPLINGMODE)
            tex.wrapU = Texture.CLAMP_ADDRESSMODE
            tex.wrapV = Texture.CLAMP_ADDRESSMODE
            material.diffuseTexture = tex
        } else {
            const rgb = getBlockColor(blockID)
            material.diffuseColor.set(
                ((rgb >> 16) & 255) / 255,
                ((rgb >> 8) & 255) / 255,
                (rgb & 255) / 255,
            )
        }
        material.emissiveColor.set(0.05, 0.05, 0.05)
        mesh.material = material
        mesh.isPickable = false
        mesh.alwaysSelectAsActiveMesh = true
        mesh.doNotSyncBoundingInfo = true
        mesh.isVisible = false
        noa.rendering.addMeshToScene(mesh, false)

        const matrices = new Float32Array(MAX_DROPS_PER_TYPE * 16)
        // Initialize dynamic GPU buffer once; update in place via thinInstanceBufferUpdated.
        mesh.thinInstanceSetBuffer('matrix', matrices, 16, false)
        mesh.thinInstanceCount = 0

        const group: DropGroup = {
            blockID,
            mesh,
            matrices,
            items: [],
        }
        groups.set(blockID, group)
        return group
    }

    function spawn(bx: number, by: number, bz: number, blockID: number): void {
        if (blockID === AIR || blockID === BLOCK.corestone || blockID === BLOCK.luminous_tuft) return
        const group = getGroup(blockID)
        if (group.items.length >= MAX_DROPS_PER_TYPE) group.items.shift()

        const angle = Math.random() * Math.PI * 2
        const speed = 0.7 + Math.random() * 0.8
        group.items.push({
            x: bx + 0.5,
            y: by + 0.5,
            z: bz + 0.5,
            vx: Math.cos(angle) * speed,
            vy: 3.0 + Math.random() * 1.0,
            vz: Math.sin(angle) * speed,
            age: 0,
            phase: Math.random() * Math.PI * 2,
            grounded: false,
        })
    }

    const events = noa as unknown as {
        on(event: 'beforeRender', listener: (dt: number) => void): void
    }
    events.on('beforeRender', (dtMs: number) => {
        const dt = Math.min(dtMs, 50) / 1000
        const playerPos = noa.entities.getPosition(noa.playerEntity)
        const px = playerPos ? playerPos[0] : 0
        const py = playerPos ? playerPos[1] + 0.85 : 0
        const pz = playerPos ? playerPos[2] : 0

        for (const group of groups.values()) {
            const { items, mesh, matrices, blockID } = group
            if (items.length === 0) {
                if (mesh.isVisible) mesh.isVisible = false
                continue
            }
            // Keep base mesh at local (0,0,0) so thin-instance localPos matches world.
            mesh.position.set(0, 0, 0)

            let write = 0
            for (let i = 0; i < items.length; i++) {
                const item = items[i]
                item.age += dt

                let magnetized = false
                if (playerPos && item.age >= PICKUP_DELAY_S) {
                    const dx = px - item.x
                    const dy = py - item.y
                    const dz = pz - item.z
                    const dist = Math.hypot(dx, dy, dz)
                    if (dist < COLLECT_RADIUS) {
                        // Keep item on the ground if inventory is full.
                        if (onCollect(blockID)) continue
                    }
                    if (dist < MAGNET_RADIUS && dist > 1e-4) {
                        magnetized = true
                        const pull = (MAGNET_SPEED * dt) / dist
                        item.x += dx * Math.min(1, pull)
                        item.y += dy * Math.min(1, pull)
                        item.z += dz * Math.min(1, pull)
                        item.grounded = false
                    }
                }

                if (!magnetized) {
                    const bx = Math.floor(item.x)
                    const bz = Math.floor(item.z)
                    // Check the block directly beneath the resting hover height (top + 0.24).
                    const supportY = Math.floor(item.y - 0.26)
                    const solidBelow = noa.getBlock(bx, supportY, bz) !== AIR

                    // If the block under a grounded item is mined away, let it fall again.
                    if (item.grounded && !solidBelow) item.grounded = false

                    if (!item.grounded) {
                        item.vy += GRAVITY * dt
                        item.x += item.vx * dt
                        item.y += item.vy * dt
                        item.z += item.vz * dt

                        const hitY = Math.floor(item.y - 0.24)
                        const hasFloor = noa.getBlock(Math.floor(item.x), hitY, Math.floor(item.z)) !== AIR
                        if (hasFloor && item.vy <= 0) {
                            const floorY = hitY + 1 + 0.24
                            if (item.y <= floorY) {
                                item.y = floorY
                                if (Math.abs(item.vy) > 1.8) {
                                    item.vy *= -0.28
                                    item.vx *= 0.55
                                    item.vz *= 0.55
                                } else {
                                    item.vy = 0
                                    item.vx = 0
                                    item.vz = 0
                                    item.grounded = true
                                }
                            }
                        }
                    }
                }

                const bob = item.grounded ? Math.sin(item.age * BOB_SPEED + item.phase) * BOB_AMPLITUDE : 0
                const spin = item.age * SPIN_SPEED + item.phase
                const cs = Math.cos(spin)
                const sn = Math.sin(spin)

                noa.globalToLocal([item.x, item.y + bob, item.z], null, local)
                const o = write * 16
                matrices[o] = cs
                matrices[o + 1] = 0
                matrices[o + 2] = sn
                matrices[o + 3] = 0
                matrices[o + 4] = 0
                matrices[o + 5] = 1
                matrices[o + 6] = 0
                matrices[o + 7] = 0
                matrices[o + 8] = -sn
                matrices[o + 9] = 0
                matrices[o + 10] = cs
                matrices[o + 11] = 0
                matrices[o + 12] = local[0]
                matrices[o + 13] = local[1]
                matrices[o + 14] = local[2]
                matrices[o + 15] = 1

                items[write] = item
                write++
            }
            items.length = write

            if (write === 0) {
                mesh.isVisible = false
                continue
            }
            // Update thinInstanceCount BEFORE thinInstanceBufferUpdated so Babylon
            // uploads the full new count instead of only the previous frame's count.
            mesh.thinInstanceCount = write
            mesh.thinInstanceBufferUpdated('matrix')
            mesh.isVisible = true
        }
    })

    return { spawn }
}
