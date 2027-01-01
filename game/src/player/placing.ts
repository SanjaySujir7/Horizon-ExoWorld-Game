import type { Engine } from 'noa-engine'
import { AIR, BLOCK } from '../world/blocks'
import { playBlockBreak } from '../audio/sfx'

type HotbarSource = {
    getSelected(): number
    consumeSelected(): number
}

// Player collision half-width and height matching NOA defaults.
const PLAYER_HALF_W = 0.32
const PLAYER_HEIGHT = 1.8

function overlapsPlayer(noa: Engine, bx: number, by: number, bz: number): boolean {
    const pos = noa.entities.getPosition(noa.playerEntity)
    if (!pos) return false
    const minX = pos[0] - PLAYER_HALF_W
    const maxX = pos[0] + PLAYER_HALF_W
    const minY = pos[1]
    const maxY = pos[1] + PLAYER_HEIGHT
    const minZ = pos[2] - PLAYER_HALF_W
    const maxZ = pos[2] + PLAYER_HALF_W
    return maxX > bx && minX < bx + 1 &&
        maxY > by && minY < by + 1 &&
        maxZ > bz && minZ < bz + 1
}

/**
 * Enables classic right-click (`alt-fire`) block placing from the active
 * hotbar slot, preventing placement inside the player's own bounding box.
 */
export function enablePlacing(
    noa: Engine,
    hotbar: HotbarSource,
    onPlace: (x: number, y: number, z: number, blockID: number) => void,
    isInfinite: () => boolean = () => false,
): void {
    noa.inputs.down.on('alt-fire', () => {
        if (noa.container.supportsPointerLock && !noa.container.hasPointerLock) return
        const target = noa.targetedBlock
        if (!target) return
        const selected = hotbar.getSelected()
        if (selected === AIR) return

        const [x, y, z] = target.adjacent
        const existing = noa.getBlock(x, y, z)
        if (existing !== AIR && existing !== BLOCK.luminous_tuft) return
        if (overlapsPlayer(noa, x, y, z)) return

        const blockID = isInfinite() ? selected : hotbar.consumeSelected()
        if (blockID === AIR) return
        noa.setBlock(blockID, x, y, z)
        playBlockBreak(blockID)
        onPlace(x, y, z, blockID)
    })
}
