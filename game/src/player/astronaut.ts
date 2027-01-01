import { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder'
import type { Engine } from 'noa-engine'

const THIRD_PERSON_ZOOM = 5.2
// Classic Minecraft character scale: 32 px tall = 1.8 blocks (1 px = 0.05625).
const PX = 1.8 / 32

function pixelTexture(
    scene: ReturnType<Engine['rendering']['getScene']>,
    name: string,
    w: number,
    h: number,
    paint: (x: number, y: number) => [number, number, number],
): RawTexture {
    const data = new Uint8Array(w * h * 4)
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const [r, g, b] = paint(x, y)
            const idx = (y * w + x) * 4
            data[idx] = r
            data[idx + 1] = g
            data[idx + 2] = b
            data[idx + 3] = 255
        }
    }
    const tex = RawTexture.CreateRGBATexture(data, w, h, scene, false, false, Texture.NEAREST_SAMPLINGMODE)
    tex.name = name
    tex.wrapU = Texture.CLAMP_ADDRESSMODE
    tex.wrapV = Texture.CLAMP_ADDRESSMODE
    return tex
}

/**
 * Classic Minecraft-proportioned blocky astronaut character with crisp
 * pixel-art suit textures, 1st-person arm, walk/sprint swing, and V/F5 toggle.
 */
export function enableAstronautCharacter(noa: Engine): void {
    const scene = noa.rendering.getScene()
    const root = new TransformNode('astronaut-root', scene)

    function matFromTex(name: string, tex: RawTexture, er = 0, eg = 0, eb = 0) {
        const mat = noa.rendering.makeStandardMaterial(name)
        mat.diffuseTexture = tex
        mat.emissiveColor.set(er, eg, eb)
        return mat
    }

    function solidMat(name: string, r: number, g: number, b: number, er = 0, eg = 0, eb = 0) {
        const mat = noa.rendering.makeStandardMaterial(name)
        mat.diffuseColor.set(r, g, b)
        mat.emissiveColor.set(er, eg, eb)
        return mat
    }

    // Crisp 8x8 helmet visor texture (dark glass with golden-amber reflection).
    const visorTex = pixelTexture(scene, 'astro-visor-tex', 8, 8, (x, y) => {
        if (x === 0 || x === 7 || y === 0 || y === 7) return [224, 228, 236]
        if (y === 1 && (x === 1 || x === 6)) return [192, 198, 210]
        if (y >= 2 && y <= 5 && x >= 1 && x <= 6) {
            // Diagonal reflection glint across the dark golden visor.
            if (x === 2 && y === 5) return [255, 228, 170]
            if (x === 3 && y === 4) return [245, 195, 118]
            if (x === 2 && y === 4) return [232, 172, 92]
            if (x === 5 && y === 2) return [110, 72, 42]
            return [36, 38, 56]
        }
        return [216, 220, 230]
    })

    // Subtle paneled white suit torso front (chest control unit + belt).
    const torsoTex = pixelTexture(scene, 'astro-torso-tex', 8, 12, (x, y) => {
        if (y <= 1) return [52, 56, 68] // dark belt
        if (y === 2) return [196, 200, 210]
        // Chest control box.
        if (x >= 2 && x <= 5 && y >= 6 && y <= 9) {
            if (y === 8 && x === 3) return [70, 212, 196] // teal indicator
            if (y === 8 && x === 4) return [232, 126, 56] // amber indicator
            if (y === 7 && (x === 3 || x === 4)) return [92, 98, 114]
            return [142, 148, 162]
        }
        if (x === 0 || x === 7) return [208, 214, 224]
        if (y === 11 && x >= 2 && x <= 5) return [118, 124, 138] // collar trim
        return [228, 232, 238]
    })

    // Classic Minecraft sleeve/glove texture (4x12) with black palm/glove.
    const armTex = pixelTexture(scene, 'astro-arm-tex', 4, 12, (x, y) => {
        if (y <= 2) return [16, 16, 20] // black glove / palm
        if (y === 3) return [226, 122, 52] // amber wrist ring
        if (y === 11) return [202, 208, 218]
        return x === 0 || x === 3 ? [212, 218, 226] : [230, 234, 240]
    })

    // Classic Minecraft leg/boot texture (4x12).
    const legTex = pixelTexture(scene, 'astro-leg-tex', 4, 12, (x, y) => {
        if (y <= 2) return [44, 48, 58] // dark boot
        if (y === 3) return [108, 114, 128] // ankle cuff
        if (y === 7) return [192, 198, 210] // knee pad line
        return x === 0 || x === 3 ? [208, 214, 224] : [226, 230, 238]
    })

    const whiteMat = solidMat('mc-astro-white', 0.89, 0.91, 0.94)
    const packMat = solidMat('mc-astro-pack', 0.72, 0.75, 0.80)
    const visorMat = matFromTex('mc-astro-visor', visorTex, 0.08, 0.05, 0.02)
    const torsoMat = matFromTex('mc-astro-torso', torsoTex)
    const armMat = matFromTex('mc-astro-arm', armTex)
    const legMat = matFromTex('mc-astro-leg', legTex)

    function box(
        name: string,
        w: number, h: number, d: number,
        x: number, y: number, z: number,
        mat: ReturnType<typeof solidMat>,
        parent: TransformNode,
    ) {
        const mesh = CreateBox(name, { width: w * PX, height: h * PX, depth: d * PX }, scene)
        mesh.position.set(x * PX, y * PX, z * PX)
        mesh.material = mat
        mesh.isPickable = false
        mesh.alwaysSelectAsActiveMesh = true
        mesh.parent = parent
        return mesh
    }

    // --- Exact Minecraft proportions (32 px tall) ---
    // Legs: 4 x 12 x 4 (y: 0 -> 12)
    const leftLeg = new TransformNode('astro-leg-l', scene)
    leftLeg.position.set(-2 * PX, 12 * PX, 0)
    leftLeg.parent = root
    box('astro-leg-l-mesh', 4, 12, 4, 0, -6, 0, legMat, leftLeg)

    const rightLeg = new TransformNode('astro-leg-r', scene)
    rightLeg.position.set(2 * PX, 12 * PX, 0)
    rightLeg.parent = root
    box('astro-leg-r-mesh', 4, 12, 4, 0, -6, 0, legMat, rightLeg)

    // Torso: 8 x 12 x 4 (y: 12 -> 24)
    box('astro-torso', 8, 12, 4, 0, 18, 0, torsoMat, root)
    // Flush chunky oxygen backpack: 6 x 9 x 2.5
    box('astro-pack', 6, 9, 2.5, 0, 18.5, -3.25, packMat, root)

    // Arms: 4 x 12 x 4 (pivoted at shoulder y = 24)
    const leftArm = new TransformNode('astro-arm-l', scene)
    leftArm.position.set(-6 * PX, 24 * PX, 0)
    leftArm.parent = root
    box('astro-arm-l-mesh', 4, 12, 4, 0, -6, 0, armMat, leftArm)

    const rightArm = new TransformNode('astro-arm-r', scene)
    rightArm.position.set(6 * PX, 24 * PX, 0)
    rightArm.parent = root
    box('astro-arm-r-mesh', 4, 12, 4, 0, -6, 0, armMat, rightArm)

    // Head / Helmet: 8 x 8 x 8 cube (y: 24 -> 32)
    const head = new TransformNode('astro-head', scene)
    head.position.set(0, 24 * PX, 0)
    head.parent = root
    box('astro-helmet', 8, 8, 8, 0, 4, 0, whiteMat, head)
    // Front visor overlay plane just flush on the +Z face of the helmet.
    box('astro-visor-face', 8.02, 8.02, 0.1, 0, 4, 4.01, visorMat, head)

    // Register every actual Mesh (never the TransformNode root) with NOA's octree.
    const bodyMeshes = root.getChildMeshes()
    for (const m of bodyMeshes) noa.rendering.addMeshToScene(m, false)

    // First-person Minecraft astronaut right arm (pivoted at elbow, clearly visible in lower-right).
    const cam = (noa.rendering as unknown as { camera?: typeof scene.activeCamera }).camera ?? scene.activeCamera
    const fpPivot = new TransformNode('astro-fp-pivot', scene)
    const fpArm = new TransformNode('astro-fp-arm', scene)
    const fpBaseX = 0.39
    const fpBaseY = -0.41
    const fpBaseZ = 0.31
    const fpBaseRotX = 1.02
    const fpBaseRotY = -0.32
    const fpBaseRotZ = -0.28
    fpPivot.position.set(fpBaseX, fpBaseY, fpBaseZ)
    fpArm.rotation.set(fpBaseRotX, fpBaseRotY, fpBaseRotZ)
    if (cam) fpPivot.parent = cam
    fpArm.parent = fpPivot
    // Distinct sleeve + amber cuff + true matte-black glove/palm extending from elbow pivot (y = 0)
    // (ambientColor must also be darkened so scene.ambientColor doesn't wash it grey).
    const palmBlack = solidMat('mc-fp-glove', 0.06, 0.06, 0.08)
    palmBlack.ambientColor.set(0.06, 0.06, 0.08)
    box('astro-fp-sleeve', 2.4, 5.2, 2.4, 0, 2.6, 0, whiteMat, fpArm)
    box('astro-fp-cuff', 2.55, 0.9, 2.55, 0, 5.4, 0, solidMat('mc-fp-amber', 0.90, 0.48, 0.20), fpArm)
    box('astro-fp-glove', 2.45, 2.2, 2.45, 0, 6.8, 0, palmBlack, fpArm)
    const fpMeshes = fpArm.getChildMeshes()
    for (const m of fpMeshes) noa.rendering.addMeshToScene(m, false)

    // Toggle 1st-person <-> 3rd-person camera with V (or F5).
    let thirdPerson = false
    window.addEventListener('keydown', (e) => {
        if (e.repeat || document.querySelector('dialog[open]')) return
        if (e.code === 'KeyV' || e.code === 'F5') {
            e.preventDefault()
            thirdPerson = !thirdPerson
            noa.camera.zoomDistance = thirdPerson ? THIRD_PERSON_ZOOM : 0
        }
    })

    // Minecraft swing timing: ~6 ticks (0.28s) per forward swing; always completes forward.
    const SWING_DURATION = 0.28
    let isSwinging = false
    let swingProgress = 0
    const startSwing = () => {
        if (!isSwinging || swingProgress > 0.5) {
            isSwinging = true
            swingProgress = 0
        }
    }
    noa.inputs.down.on('alt-fire', () => {
        if (noa.container.supportsPointerLock && !noa.container.hasPointerLock) return
        startSwing()
    })

    let phase = 0
    let idleTime = 0
    let walkWeight = 0
    let smoothSpeed = 0
    let airTime = 0
    let bodyYaw = noa.camera.heading
    let lastTime = performance.now()
    let showingThirdPerson: boolean | null = null
    const setView = (showBody: boolean) => {
        if (showBody === showingThirdPerson) return
        showingThirdPerson = showBody
        for (const m of bodyMeshes) m.isVisible = showBody
        for (const m of fpMeshes) m.isVisible = !showBody
    }
    setView(false)

    const local = [0, 0, 0]
    const events = noa as unknown as {
        on(event: 'beforeRender', listener: (dt: number) => void): void
    }
    events.on('beforeRender', () => {
        const now = performance.now()
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000))
        lastTime = now
        idleTime += dt
        const show = noa.camera.currentZoom >= 1.1
        setView(show)

        const body = noa.entities.getPhysicsBody(noa.playerEntity)
        const rawSpeed = body ? Math.hypot(body.velocity[0], body.velocity[2]) : 0
        smoothSpeed += (rawSpeed - smoothSpeed) * Math.min(1, dt * 10)
        const rawGround = body ? body.atRestY() < 0 : true
        if (rawGround) airTime = 0
        else airTime += dt
        // Debounce brief micro-bounces so walk/jump poses never flicker.
        const isAirborne = airTime > 0.16
        const isMoving = smoothSpeed > 0.3 && !isAirborne

        const targetWalk = isMoving ? Math.min(1, smoothSpeed / 4.3) : 0
        walkWeight += (targetWalk - walkWeight) * Math.min(1, dt * 8)
        if (isMoving) phase += dt * Math.min(5.2, smoothSpeed * 0.85)

        const mining = !!(noa.inputs.state.fire && (!noa.container.supportsPointerLock || noa.container.hasPointerLock))
        if (mining && !isSwinging) {
            isSwinging = true
            swingProgress = 0
        }
        if (isSwinging) {
            swingProgress += dt / SWING_DURATION
            if (swingProgress >= 1) {
                if (mining) {
                    swingProgress -= 1
                } else {
                    swingProgress = 0
                    isSwinging = false
                }
            }
        }

        // Authentic Minecraft sqrt(t) easing: fast punch out, smooth follow-through back.
        const f = Math.sqrt(swingProgress)
        const sinSqrt = Math.sin(f * Math.PI)
        const sinSqrt2 = Math.sin(f * Math.PI * 2)
        const sinPi = Math.sin(swingProgress * Math.PI)
        const sinSq = Math.sin(swingProgress * swingProgress * Math.PI)

        if (!show) {
            const bobAmp = 0.014 * walkWeight
            const bobX = -Math.sin(phase) * bobAmp
            const bobY = -Math.abs(Math.cos(phase)) * bobAmp
            const breathe = Math.sin(idleTime * 1.8) * 0.003

            fpPivot.position.set(
                fpBaseX + bobX - 0.18 * sinSqrt,
                fpBaseY + bobY + breathe + 0.09 * sinSqrt2,
                fpBaseZ + 0.16 * sinPi,
            )
            // Babylon left-handed coords: +rotX pitches forward (+Z), -rotZ rolls inward (-X).
            fpArm.rotation.set(
                fpBaseRotX + 0.50 * sinSqrt - 0.14 * sinSq,
                fpBaseRotY - 0.45 * sinSqrt + 0.15 * sinSq,
                fpBaseRotZ - 0.28 * sinSqrt,
            )
            return
        }

        // Use NOA's interpolated _renderPosition instead of raw physics position
        // so 3rd-person movement stays silky-smooth at any monitor refresh rate.
        const posData = noa.entities.getPositionData(noa.playerEntity) as { _renderPosition?: number[]; position: number[] } | null
        if (posData?._renderPosition) {
            const rp = posData._renderPosition
            root.position.set(rp[0], rp[1], rp[2])
        } else if (posData?.position) {
            noa.globalToLocal(posData.position, null, local)
            root.position.set(local[0], local[1], local[2])
        }
        // Keep body planted when standing still; turn smoothly only while moving.
        if (body && smoothSpeed > 0.45) {
            const moveYaw = Math.atan2(body.velocity[0], body.velocity[2])
            let dyaw = moveYaw - bodyYaw
            while (dyaw > Math.PI) dyaw -= Math.PI * 2
            while (dyaw < -Math.PI) dyaw += Math.PI * 2
            bodyYaw += dyaw * Math.min(1, dt * 6)
        }
        root.rotation.y = bodyYaw
        let headYaw = noa.camera.heading - bodyYaw
        while (headYaw > Math.PI) headYaw -= Math.PI * 2
        while (headYaw < -Math.PI) headYaw += Math.PI * 2
        head.rotation.y = Math.max(-0.95, Math.min(0.95, headYaw))
        head.rotation.x = Math.max(-0.55, Math.min(0.55, noa.camera.pitch * 0.6))

        // Smoothly blend idle, walk, and natural jump/fall poses.
        const vy = body ? body.velocity[1] : 0
        const wave = Math.sin(phase) * 0.52 * walkWeight
        const idleSway = Math.sin(idleTime * 1.5) * 0.03 * (1 - walkWeight)
        // Subtle velocity-driven jump pose: light forward tuck rising, gentle brace falling.
        const jumpTilt = isAirborne ? Math.max(-0.22, Math.min(0.22, vy * 0.035)) : 0
        const targetLL = isAirborne ? jumpTilt : wave
        const targetRL = isAirborne ? -jumpTilt * 0.6 : -wave
        const targetLA = isAirborne ? -0.18 - jumpTilt * 0.6 : -wave * 0.8 + idleSway
        const targetRA = (isAirborne ? 0.18 + jumpTilt * 0.6 : wave * 0.8 - idleSway) - sinSqrt * 0.95
        const smooth = Math.min(1, dt * 10)
        leftLeg.rotation.x += (targetLL - leftLeg.rotation.x) * smooth
        rightLeg.rotation.x += (targetRL - rightLeg.rotation.x) * smooth
        leftArm.rotation.x += (targetLA - leftArm.rotation.x) * smooth
        rightArm.rotation.x += (targetRA - rightArm.rotation.x) * smooth
    })
}
