import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder'
import '@babylonjs/core/Meshes/thinInstanceMesh'
import type { Engine } from 'noa-engine'

const MAX_PARTICLES = 120
const PARTICLES_PER_BREAK = 20
const PARTICLE_SIZE = 0.095
const GRAVITY = -18 // blocks / s^2

type Particle = {
    x: number
    y: number
    z: number
    vx: number
    vy: number
    vz: number
    scale: number
    life: number
    maxLife: number
    r: number
    g: number
    b: number
    floorY: number
}

/**
 * Pooled thin-instance particle burst for Minecraft-style shattered block
 * debris. Renders all active fragments in a single draw call.
 */
export function createBreakParticles(noa: Engine) {
    const scene = noa.rendering.getScene()
    const box = CreateBox('block-break-particle', { size: PARTICLE_SIZE }, scene)
    const material = noa.rendering.makeStandardMaterial('break-particle-mat')
    material.emissiveColor.set(0.06, 0.06, 0.06)
    box.material = material
    box.isPickable = false
    box.alwaysSelectAsActiveMesh = true
    box.doNotSyncBoundingInfo = true
    box.isVisible = false
    noa.rendering.addMeshToScene(box, false)

    const matrices = new Float32Array(MAX_PARTICLES * 16)
    const colors = new Float32Array(MAX_PARTICLES * 4)
    const pool: Particle[] = []
    const local = [0, 0, 0]
    // Initialize dynamic GPU buffers once; update in place via thinInstanceBufferUpdated.
    box.thinInstanceSetBuffer('matrix', matrices, 16, false)
    box.thinInstanceSetBuffer('color', colors, 4, false)
    box.thinInstanceCount = 0

    function spawn(bx: number, by: number, bz: number, rgb: number): void {
        const baseR = ((rgb >> 16) & 255) / 255
        const baseG = ((rgb >> 8) & 255) / 255
        const baseB = (rgb & 255) / 255

        for (let i = 0; i < PARTICLES_PER_BREAK; i++) {
            if (pool.length >= MAX_PARTICLES) pool.shift()
            const ox = Math.random() - 0.5
            const oy = Math.random() - 0.5
            const oz = Math.random() - 0.5
            const shade = 0.72 + Math.random() * 0.42
            const maxLife = 0.48 + Math.random() * 0.34
            pool.push({
                x: bx + 0.5 + ox * 0.75,
                y: by + 0.5 + oy * 0.75,
                z: bz + 0.5 + oz * 0.75,
                vx: ox * 4.2 + (Math.random() - 0.5) * 1.4,
                vy: 1.8 + Math.random() * 2.6,
                vz: oz * 4.2 + (Math.random() - 0.5) * 1.4,
                scale: 0.65 + Math.random() * 0.60,
                life: maxLife,
                maxLife,
                r: Math.min(1, baseR * shade),
                g: Math.min(1, baseG * shade),
                b: Math.min(1, baseB * shade),
                floorY: by + PARTICLE_SIZE * 0.5,
            })
        }
    }

    const events = noa as unknown as {
        on(event: 'beforeRender', listener: (dt: number) => void): void
    }
    events.on('beforeRender', (dtMs: number) => {
        if (pool.length === 0) {
            if (box.isVisible) box.isVisible = false
            return
        }
        // Keep base mesh at local (0,0,0) so thin-instance localPos matches world.
        box.position.set(0, 0, 0)
        const dt = Math.min(dtMs, 50) / 1000

        let write = 0
        for (let i = 0; i < pool.length; i++) {
            const p = pool[i]
            p.life -= dt
            if (p.life <= 0) continue

            p.vy += GRAVITY * dt
            p.x += p.vx * dt
            p.y += p.vy * dt
            p.z += p.vz * dt

            if (p.y < p.floorY && p.vy < 0) {
                p.y = p.floorY
                p.vy *= -0.32
                p.vx *= 0.68
                p.vz *= 0.68
            }

            const lifeFrac = p.life / p.maxLife
            const shrink = lifeFrac < 0.35 ? lifeFrac / 0.35 : 1
            const s = p.scale * shrink

            noa.globalToLocal([p.x, p.y, p.z], null, local)
            const o = write * 16
            matrices[o] = s
            matrices[o + 1] = 0
            matrices[o + 2] = 0
            matrices[o + 3] = 0
            matrices[o + 4] = 0
            matrices[o + 5] = s
            matrices[o + 6] = 0
            matrices[o + 7] = 0
            matrices[o + 8] = 0
            matrices[o + 9] = 0
            matrices[o + 10] = s
            matrices[o + 11] = 0
            matrices[o + 12] = local[0]
            matrices[o + 13] = local[1]
            matrices[o + 14] = local[2]
            matrices[o + 15] = 1

            const c = write * 4
            colors[c] = p.r
            colors[c + 1] = p.g
            colors[c + 2] = p.b
            colors[c + 3] = 1

            pool[write] = p
            write++
        }
        pool.length = write

        if (write === 0) {
            box.isVisible = false
            return
        }
        // Update thinInstanceCount BEFORE thinInstanceBufferUpdated so Babylon
        // uploads all active particles instead of the previous frame's count.
        box.thinInstanceCount = write
        box.thinInstanceBufferUpdated('matrix')
        box.thinInstanceBufferUpdated('color')
        box.isVisible = true
    })

    return { spawn }
}
