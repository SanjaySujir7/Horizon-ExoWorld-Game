import type { Engine } from 'noa-engine'
import { playFootstep } from './sfx'

const STEP_DISTANCE = 3.2            // blocks travelled between footsteps
const MIN_WALK_SPEED = 1.5           // blocks/second
const FOOT_DEPTH = 0.05              // sample the block just below the player's feet

export function enableFootsteps(noa: Engine): void {
    const player = noa.playerEntity
    let stride = 0

    const events = noa as unknown as { on(event: 'tick', listener: (dt: number) => void): void }
    events.on('tick', (dt: number) => {
        const body = noa.entities.getPhysicsBody(player)
        if (!body) return
        const v = body.velocity
        const speed = Math.hypot(v[0], v[2])
        if (body.atRestY() >= 0 || speed < MIN_WALK_SPEED) {
            stride = 0
            return
        }
        stride += speed * dt / 1000
        if (stride < STEP_DISTANCE) return
        stride %= STEP_DISTANCE

        const pos = noa.entities.getPosition(player)
        const block: unknown = noa.getBlock(
            Math.floor(pos[0]),
            Math.floor(pos[1] - FOOT_DEPTH),
            Math.floor(pos[2]),
        )
        if (typeof block === 'number') playFootstep(block)
    })
}
