import type { Engine } from 'noa-engine'
import { AIR, BLOCK, getBlockColor } from '../world/blocks'
import { playBlockBreak } from '../audio/sfx'
import { createBreakOverlay } from './breakOverlay'
import { createBreakParticles } from './breakParticles'

const DEFAULT_BREAK_MS = 950
// Per-block mining duration in milliseconds (hand breaking).
const BREAK_TIME_MS: Partial<Record<number, number>> = {
    [BLOCK.lumora_leaves]: 220,
    [BLOCK.crimson_sand]: 360,
    [BLOCK.regolith]: 420,
    [BLOCK.exosoil]: 450,
    [BLOCK.luminous_grass]: 520,
    [BLOCK.lumora_wood]: 820,
    [BLOCK.pale_shale]: 900,
    [BLOCK.exostone]: 1050,
    [BLOCK.stratastone]: 1150,
    [BLOCK.basalt]: 1250,
    [BLOCK.voidstone]: 1350,
    [BLOCK.deepstone]: 1400,
    [BLOCK.abyssal_slate]: 1550,
}

export function enableDigging(
    noa: Engine,
    onDig: (x: number, y: number, z: number, blockID: number) => void,
    isInstant: () => boolean = () => false,
): void {
    const overlay = createBreakOverlay(noa)
    const particles = createBreakParticles(noa)
    let targetX = Number.NaN
    let targetY = Number.NaN
    let targetZ = Number.NaN
    let elapsedMs = 0

    function reset(): void {
        targetX = Number.NaN
        targetY = Number.NaN
        targetZ = Number.NaN
        elapsedMs = 0
        overlay.hide()
    }

    const events = noa as unknown as { on(event: 'tick', listener: (dt: number) => void): void }
    events.on('tick', (dt: number) => {
        const target = noa.targetedBlock
        if (!noa.inputs.state.fire || !target || target.blockID === BLOCK.corestone ||
            (noa.container.supportsPointerLock && !noa.container.hasPointerLock)) {
            reset()
            return
        }

        const [x, y, z] = target.position
        const block = target.blockID
        if (x !== targetX || y !== targetY || z !== targetZ) {
            targetX = x
            targetY = y
            targetZ = z
            elapsedMs = 0
        }

        const duration = isInstant() ? 0 : (BREAK_TIME_MS[block] ?? DEFAULT_BREAK_MS)
        elapsedMs += dt
        if (elapsedMs < duration) {
            overlay.update(target.position, elapsedMs / duration)
            return
        }

        reset()
        noa.setBlock(AIR, x, y, z)
        particles.spawn(x, y, z, getBlockColor(block))
        playBlockBreak(block)
        onDig(x, y, z, block)
        if (noa.getBlock(x, y + 1, z) === BLOCK.luminous_tuft) {
            noa.setBlock(AIR, x, y + 1, z)
            onDig(x, y + 1, z, BLOCK.luminous_tuft)
        }
    })
}
