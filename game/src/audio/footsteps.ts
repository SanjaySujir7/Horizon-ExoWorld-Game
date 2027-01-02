import type { Engine } from 'noa-engine'
import { playFootstep } from './sfx'

const STEP_DISTANCE = 2.05           // blocks travelled between footsteps (matches Minecraft feel)
const MIN_WALK_SPEED = 1.1           // blocks/second
const LAND_MIN_AIR_S = 0.22          // minimum airtime before playing a landing step
const FOOT_DEPTH = 0.05              // sample the block just below the player's feet

export function enableFootsteps(noa: Engine): void {
    const player = noa.playerEntity
    let stride = STEP_DISTANCE * 0.65 // trigger the first step promptly when starting to walk
    let airTime = 0
    let leftFoot = true

    const blockUnder = (): number | null => {
        const pos = noa.entities.getPosition(player)
        if (!pos) return null
        const block: unknown = noa.getBlock(
            Math.floor(pos[0]),
            Math.floor(pos[1] - FOOT_DEPTH),
            Math.floor(pos[2]),
        )
        return typeof block === 'number' ? block : null
    }

    const events = noa as unknown as { on(event: 'tick', listener: (dt: number) => void): void }
    events.on('tick', (dt: number) => {
        const body = noa.entities.getPhysicsBody(player)
        if (!body) return
        const grounded = body.atRestY() < 0
        if (!grounded) {
            airTime += dt / 1000
            return
        }

        // Play a soft landing thud when touching down from a jump/fall.
        if (airTime >= LAND_MIN_AIR_S) {
            const landingBlock = blockUnder()
            if (landingBlock !== null) {
                playFootstep(landingBlock, Math.min(1.15, 0.72 + airTime * 0.45), leftFoot)
                leftFoot = !leftFoot
            }
            stride = 0
        }
        airTime = 0

        const v = body.velocity
        const speed = Math.hypot(v[0], v[2])
        if (speed < MIN_WALK_SPEED) {
            stride = STEP_DISTANCE * 0.65
            return
        }
        stride += (speed * dt) / 1000
        if (stride < STEP_DISTANCE) return
        stride %= STEP_DISTANCE

        const block = blockUnder()
        if (block !== null) {
            // Scale volume gently from walking (~0.52) up to sprinting (~0.82).
            const intensity = Math.min(0.88, 0.42 + speed * 0.055)
            playFootstep(block, intensity, leftFoot)
            leftFoot = !leftFoot
        }
    })
}
