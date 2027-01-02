import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder'
import '@babylonjs/core/Meshes/thinInstanceMesh'
import type { Engine } from 'noa-engine'

const MAX_SPORES = 110
const BOX_RADIUS = 13
const BOX_HEIGHT = 12
const SPORE_SIZE = 0.055

type Spore = {
    ox: number
    oy: number
    oz: number
    fallSpeed: number
    swaySpeed: number
    phase: number
    scale: number
    r: number
    g: number
    b: number
}

/**
 * Drifting bioluminescent alien spores and dust motes around the player
 * (single ThinInstance draw call). Gently drifts with the wind and glows
 * brighter as night sets in.
 */
export function enableAlienSpores(noa: Engine, getTimeOfDay: () => number): () => void {
    const scene = noa.rendering.getScene()
    const mesh = CreateBox('alien-spores', { size: SPORE_SIZE }, scene)
    const mat = noa.rendering.makeStandardMaterial('alien-spores-mat')
    mat.diffuseColor.set(0.9, 0.95, 1.0)
    mat.emissiveColor.set(0.32, 0.72, 0.74)
    mat.specularColor.set(0, 0, 0)
    mat.disableLighting = true
    mat.alpha = 0.65
    mesh.material = mat
    mesh.isPickable = false
    mesh.alwaysSelectAsActiveMesh = true
    mesh.doNotSyncBoundingInfo = true
    noa.rendering.addMeshToScene(mesh, false)

    const matrices = new Float32Array(MAX_SPORES * 16)
    const colors = new Float32Array(MAX_SPORES * 4)
    const spores: Spore[] = []

    for (let i = 0; i < MAX_SPORES; i++) {
        const tint = Math.random()
        // Mix soft cyan spores with pale lavender and subtle violet-white dust motes.
        let r = 0.34, g = 0.94, b = 0.86
        if (tint > 0.68) {
            r = 0.74; g = 0.56; b = 0.96
        } else if (tint > 0.48) {
            r = 0.82; g = 0.80; b = 1.0
        }
        const scale = 0.65 + Math.random() * 0.95
        spores.push({
            ox: (Math.random() - 0.5) * BOX_RADIUS * 2,
            oy: (Math.random() - 0.4) * BOX_HEIGHT,
            oz: (Math.random() - 0.5) * BOX_RADIUS * 2,
            fallSpeed: 0.22 + Math.random() * 0.38,
            swaySpeed: 0.6 + Math.random() * 0.9,
            phase: Math.random() * Math.PI * 2,
            scale,
            r, g, b,
        })
        const c = i * 4
        colors[c] = r
        colors[c + 1] = g
        colors[c + 2] = b
        colors[c + 3] = 1
    }

    // Initialize dynamic GPU buffers once; update matrices in place every frame.
    mesh.thinInstanceSetBuffer('matrix', matrices, 16, false)
    mesh.thinInstanceSetBuffer('color', colors, 4, false)
    mesh.thinInstanceCount = MAX_SPORES

    const local = [0, 0, 0]
    let time = 0

    const wrap = (val: number, span: number) => {
        const half = span * 0.5
        return ((((val + half) % span) + span) % span) - half
    }

    const events = noa as unknown as {
        on(event: 'beforeRender', listener: (dt: number) => void): void
    }
    const listener = (dtMs: number) => {
        const dt = Math.min(dtMs, 50) / 1000
        time += dt
        const pos = noa.entities.getPosition(noa.playerEntity)
        if (!pos) return

        // Glow brighter & slightly larger at night, soft subtle dust during the day.
        const t = getTimeOfDay()
        const distFromNoon = Math.abs((((t - 0.25) % 1) + 1.5) % 1 - 0.5)
        const rawNight = Math.max(0, Math.min(1, (distFromNoon - 0.20) / 0.18))
        const night = rawNight * rawNight * (3 - 2 * rawNight)
        mat.alpha = 0.28 + night * 0.58
        const em = 0.35 + night * 0.65
        mat.emissiveColor.set(0.38 * em, 0.85 * em, 0.82 * em)

        // Keep base mesh pinned at local (0,0,0) so thin-instance localPos matches world.
        mesh.position.set(0, 0, 0)
        const spanXZ = BOX_RADIUS * 2

        for (let i = 0; i < MAX_SPORES; i++) {
            const s = spores[i]
            // Gentle wind drift (+X / +Z) and slow floating fall.
            s.ox += (0.55 + 0.35 * Math.sin(time * s.swaySpeed + s.phase)) * dt
            s.oz += (0.28 + 0.25 * Math.cos(time * s.swaySpeed * 0.8 + s.phase)) * dt
            s.oy -= s.fallSpeed * dt

            const wx = pos[0] + wrap(s.ox - pos[0], spanXZ)
            const wy = pos[1] + 2.5 + wrap(s.oy - (pos[1] + 2.5), BOX_HEIGHT)
            const wz = pos[2] + wrap(s.oz - pos[2], spanXZ)

            noa.globalToLocal([wx, wy, wz], null, local)
            const sc = s.scale * (0.72 + night * 0.38)
            const o = i * 16
            matrices[o] = sc
            matrices[o + 1] = 0
            matrices[o + 2] = 0
            matrices[o + 3] = 0
            matrices[o + 4] = 0
            matrices[o + 5] = sc
            matrices[o + 6] = 0
            matrices[o + 7] = 0
            matrices[o + 8] = 0
            matrices[o + 9] = 0
            matrices[o + 10] = sc
            matrices[o + 11] = 0
            matrices[o + 12] = local[0]
            matrices[o + 13] = local[1]
            matrices[o + 14] = local[2]
            matrices[o + 15] = 1
        }
        mesh.thinInstanceCount = MAX_SPORES
        mesh.thinInstanceBufferUpdated('matrix')
    }
    events.on('beforeRender', listener)

    return () => {
        mesh.dispose(false, true)
    }
}
