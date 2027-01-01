import type { Engine } from 'noa-engine'
import { AIR, BLOCK } from '../world/blocks'
import { playBlockBreak } from '../audio/sfx'

export function enableDigging(noa: Engine, onDig: (x: number, y: number, z: number) => void): void {
    const events = noa as unknown as { on(event: 'tick', listener: (dt: number) => void): void }
    events.on('tick', () => {
        const target = noa.targetedBlock
        if (!noa.inputs.state.fire || !target || target.blockID === BLOCK.corestone ||
            (noa.container.supportsPointerLock && !noa.container.hasPointerLock)) return
        const [x, y, z] = target.position
        const block = target.blockID
        noa.setBlock(AIR, x, y, z)
        playBlockBreak(block)
        onDig(x, y, z)
        if (noa.getBlock(x, y + 1, z) === BLOCK.luminous_tuft) {
            noa.setBlock(AIR, x, y + 1, z)
            onDig(x, y + 1, z)
        }
    })
}
