import type { Engine } from 'noa-engine'
import { AIR, BLOCK } from '../world/blocks'

const DIG_TIME_MS = 500

export function enableDigging(noa: Engine, onDig: (x: number, y: number, z: number) => void): void {
    const meter = document.querySelector<HTMLProgressElement>('#dig-progress')!
    meter.max = DIG_TIME_MS
    let elapsed = 0
    let x = 0, y = 0, z = 0, block = AIR

    function reset(): void {
        elapsed = 0
        block = AIR
        if (!meter.hidden) meter.hidden = true
    }

    window.addEventListener('blur', reset)
    document.addEventListener('pointerlockchange', reset)
    document.addEventListener('pointercancel', reset)
    const events = noa as unknown as { on(event: 'tick', listener: (dt: number) => void): void }
    events.on('tick', (dt: number) => {
        const target = noa.targetedBlock
        if (!noa.inputs.state.fire || !target || target.blockID === BLOCK.corestone ||
            (noa.container.supportsPointerLock && !noa.container.hasPointerLock)) {
            if (elapsed) reset()
            return
        }
        const pos = target.position
        if (x !== pos[0] || y !== pos[1] || z !== pos[2] || block !== target.blockID) {
            x = pos[0]
            y = pos[1]
            z = pos[2]
            block = target.blockID
            elapsed = 0
        }
        elapsed += dt
        meter.hidden = false
        meter.value = elapsed
        if (elapsed < DIG_TIME_MS) return
        noa.setBlock(AIR, x, y, z)
        onDig(x, y, z)
        reset()
    })
}
