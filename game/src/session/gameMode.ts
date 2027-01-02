import type { Engine } from 'noa-engine'

export type GameMode = 'survival' | 'creative'

const DOUBLE_TAP_MS = 320
const FLY_VERTICAL_SPEED = 7.5
const FLY_HORIZONTAL_SPEED = 11.0
const FLY_MOVE_FORCE = 75

export type GameModeController = {
    getMode(): GameMode
    isCreative(): boolean
    isFlying(): boolean
    toggleMode(): void
}

/**
 * Manages Survival <-> Creative mode switching (G key) and double-tap Space
 * flight in Creative mode (Space = up, Shift/C = down).
 */
export function enableGameMode(noa: Engine): GameModeController {
    let mode: GameMode = 'survival'
    let flying = false
    let lastSpaceMs = 0
    let spaceHeld = false
    let cHeld = false
    let shiftHeld = false
    const isDescending = () => cHeld || shiftHeld

    const body = noa.entities.getPhysicsBody(noa.playerEntity)
    const movement = noa.entities.getMovement(noa.playerEntity)
    // NOA initializes the player with gravityMultiplier = 2 (less floaty than 1).
    const defaultGravity = body ? body.gravityMultiplier : 2

    function setFlying(active: boolean): void {
        flying = active
        if (!body) return
        body.gravityMultiplier = active ? 0 : defaultGravity
        if (active) body.velocity[1] = 0
    }

    function toggleMode(): void {
        mode = mode === 'survival' ? 'creative' : 'survival'
        if (mode === 'survival') setFlying(false)
    }

    window.addEventListener('keydown', (e) => {
        if (document.querySelector('dialog[open]')) return
        if (e.code === 'KeyG' && !e.repeat && !e.ctrlKey && !e.altKey && !e.metaKey) {
            toggleMode()
            return
        }
        if (e.code === 'Space') {
            if (!e.repeat && mode === 'creative') {
                const now = performance.now()
                if (now - lastSpaceMs <= DOUBLE_TAP_MS) {
                    setFlying(!flying)
                    lastSpaceMs = 0
                } else {
                    lastSpaceMs = now
                }
            }
            spaceHeld = true
        }
        if (e.code === 'KeyC') cHeld = true
        if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') shiftHeld = true
    }, { capture: true })

    window.addEventListener('keyup', (e) => {
        if (e.code === 'Space') spaceHeld = false
        if (e.code === 'KeyC') cHeld = false
        if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') shiftHeld = false
    }, { capture: true })

    window.addEventListener('blur', () => {
        spaceHeld = false
        cHeld = false
        shiftHeld = false
    })

    const events = noa as unknown as {
        on(event: 'tick', listener: (dt: number) => void): void
    }
    events.on('tick', () => {
        if (!flying || !body) return
        body.gravityMultiplier = 0
        movement.maxSpeed = FLY_HORIZONTAL_SPEED
        movement.moveForce = FLY_MOVE_FORCE
        // Vertical thrust: Space ascends, Shift/C descends, hover when neither held.
        const descending = isDescending()
        const vy = (spaceHeld ? 1 : 0) - (descending ? 1 : 0)
        body.velocity[1] = vy * FLY_VERTICAL_SPEED
        // Auto-exit flight if the player lands firmly while pressing descend.
        if (descending && body.atRestY() < 0) setFlying(false)
    })

    return {
        getMode: () => mode,
        isCreative: () => mode === 'creative',
        isFlying: () => flying,
        toggleMode,
    }
}
