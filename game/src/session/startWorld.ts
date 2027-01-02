import { Engine } from 'noa-engine'
import { findSpawn } from './spawn'
import { setupPauseMenu } from '../ui/pauseMenu'
import { BLOCK, registerBlocks } from '../world/blocks'
import { startChunkStreaming } from '../world/chunkStreaming'
import { startAutosave } from '../saves/autosave'
import type { WorldSave } from '../saves/worldSave'
import { showHud } from '../ui/hud'
import { chunkDistances, defaultRenderDistanceChunks } from '../world/streamSettings'
import { setDistanceFog } from '../world/distanceFog'
import { startAlienSky } from '../world/objects/sky'
import { enableDayNightCycle } from '../world/dayNight'
import { CLASSIC_RENDER_OPTIONS, SKY_HORIZON_COLOR } from '../world/classicLook'
import { enableDigging } from '../player/digging'
import { enableBlockOutline } from '../player/blockOutline'
import { enableFootsteps } from '../audio/footsteps'
import { enableAmbientWind } from '../audio/wind'
import { recordBlockEdit, recordDig } from '../world/dugBlocks'
import { enableLuminousGrass } from '../world/objects/luminousGrass'
import { enableAlienSpores } from '../world/objects/alienSpores'
import { enableLumoraBarkGlow } from '../world/objects/lumoraGlow'
import { createHotbar } from '../ui/hotbar'
import { createDroppedItems } from '../player/droppedItems'
import { enableSquarePlayerShadow } from '../player/blockShadow'
import { enablePlacing } from '../player/placing'
import { enableAstronautCharacter } from '../player/astronaut'
import { enableGameMode } from './gameMode'
import { createFpsLimit } from './fpsLimit'
import { enableDevMenu } from '../ui/devMenu'

// Keep combined tick + render chunk budgets inside a 16.67ms 60 FPS frame
// so exploring doesn't cause min-FPS dips to 30-40.
const MAX_PROCESSING_PER_TICK = 7                 // ms
const MAX_PROCESSING_PER_RENDER = 3               // ms
const MAX_CHUNKS_PENDING = 128
// With NOA's default player mass and gravity this clears one block, but not two.
const PLAYER_JUMP_IMPULSE = 7.5
// Classic Minecraft speeds (blocks/s).
const PLAYER_WALK_SPEED = 4.317
const PLAYER_SPRINT_SPEED = 8.0
const PLAYER_WALK_FORCE = 28
const PLAYER_SPRINT_FORCE = 60
const SPRINT_FOV_BOOST = 0.11 // radians (~6.3°), subtle Minecraft-style sprint kick

export function startWorld(key: string, world: WorldSave): void {
    const { seed, chunkSize, player, generatorVersion } = world
    const renderDistance = world.renderDistance ?? defaultRenderDistanceChunks(chunkSize)
    const noa = new Engine({
        // spawn just above the ground, inside the same vertical chunk layer as the terrain
        playerStart: player?.position ?? findSpawn(seed, generatorVersion),
        chunkSize,
        blockTestDistance: 5,
        ...chunkDistances(renderDistance, chunkSize),
        showFPS: true,                 // Noa's built-in FPS / min-FPS readout (top right)
        clearColor: SKY_HORIZON_COLOR,
        skipDefaultHighlighting: true, // replaced by our classic block outline
        ...CLASSIC_RENDER_OPTIONS,
        debug: false,
    })
    setDistanceFog(noa, renderDistance, chunkSize)
    const sky = startAlienSky(noa)
    const dayNight = enableDayNightCycle(noa, sky, { timeOfDay: world.timeOfDay, day: world.day })
    const movement = noa.entities.getMovement(noa.playerEntity)
    movement.airJumps = 0
    movement.jumpTime = 0
    movement.jumpImpulse = PLAYER_JUMP_IMPULSE
    movement.airMoveMult = 0.72
    movement.maxSpeed = PLAYER_WALK_SPEED
    movement.moveForce = PLAYER_WALK_FORCE
    noa.inputs.bind('sprint', 'ShiftLeft', 'ShiftRight')
    let shiftHeld = false
    window.addEventListener('keydown', (e) => {
        if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.key === 'Shift') shiftHeld = true
    }, { capture: true })
    window.addEventListener('keyup', (e) => {
        if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.key === 'Shift') shiftHeld = false
    }, { capture: true })
    window.addEventListener('blur', () => { shiftHeld = false })
    const cam = noa.rendering.getScene().activeCamera
    const baseFov = cam ? cam.fov : 0.8
    let currentFov = baseFov
    const engineEvents = noa as unknown as {
        on(event: 'tick' | 'beforeRender', listener: (dt: number) => void): void
    }
    const gameMode = enableGameMode(noa)
    engineEvents.on('tick', () => {
        if (gameMode.isFlying()) return
        const sprinting = !!(noa.inputs.state.sprint || shiftHeld)
        movement.maxSpeed = sprinting ? PLAYER_SPRINT_SPEED : PLAYER_WALK_SPEED
        movement.moveForce = sprinting ? PLAYER_SPRINT_FORCE : PLAYER_WALK_FORCE
    })
    engineEvents.on('beforeRender', (dtMs: number) => {
        if (!cam) return
        const body = noa.entities.getPhysicsBody(noa.playerEntity)
        const moving = body ? Math.hypot(body.velocity[0], body.velocity[2]) > 2.5 : false
        const targetFov = (noa.inputs.state.sprint || shiftHeld) && moving ? baseFov + SPRINT_FOV_BOOST : baseFov
        const alpha = Math.min(1, (dtMs / 1000) * 10)
        currentFov += (targetFov - currentFov) * alpha
        cam.fov = currentFov
    })
    if (player) {
        noa.camera.heading = player.heading
        noa.camera.pitch = player.pitch
    }

    noa.world.maxProcessingPerTick = MAX_PROCESSING_PER_TICK
    noa.world.maxProcessingPerRender = MAX_PROCESSING_PER_RENDER
    noa.world.maxChunksPendingCreation = MAX_CHUNKS_PENDING
    noa.world.maxChunksPendingMeshing = MAX_CHUNKS_PENDING

    // expose for the devtools console
    ;(window as unknown as { __noa: Engine }).__noa = noa

    registerBlocks(noa, generatorVersion)
    const edits = world.blockEdits ??= {}
    const getChunkCount = startChunkStreaming(noa, seed, generatorVersion, edits)
    const refreshGrass = generatorVersion !== 1 ? enableLuminousGrass(noa, seed, dayNight.getTime) : () => {}
    if (generatorVersion !== 1) {
        enableAlienSpores(noa, dayNight.getTime)
        enableLumoraBarkGlow(noa, dayNight.getTime)
    }
    let markMetaDirty = () => {}
    const hotbar = createHotbar({
        slots: world.inventory,
        selected: world.selectedSlot,
        onChange: () => markMetaDirty(),
    })
    const drops = createDroppedItems(noa, (blockID) => hotbar.add(blockID))
    const autosave = startAutosave(noa, key, world, {
        inventory: hotbar.getState,
        time: () => ({ timeOfDay: dayNight.getTime(), day: dayNight.getDay() }),
    })
    markMetaDirty = autosave.markMetaDirty
    enableDigging(noa, (x, y, z, blockID) => {
        autosave.markChunkDirty(recordDig(edits, chunkSize, x, y, z))
        // Like Minecraft, breaking grass drops plain soil (exosoil).
        const dropID = blockID === BLOCK.luminous_grass ? BLOCK.exosoil : blockID
        drops.spawn(x, y, z, dropID)
        refreshGrass(x, z)
    }, gameMode.isCreative)
    enablePlacing(noa, hotbar, (x, y, z, blockID) => {
        autosave.markChunkDirty(recordBlockEdit(edits, chunkSize, x, y, z, blockID))
        refreshGrass(x, z)
    }, gameMode.isCreative)
    enableFootsteps(noa)
    enableAmbientWind(noa)
    enableBlockOutline(noa)
    enableSquarePlayerShadow(noa)
    enableAstronautCharacter(noa)
    const fpsLimit = createFpsLimit(noa)
    const showPosition = setupPauseMenu(noa, world, autosave, fpsLimit)
    showHud(
        noa, world, getChunkCount, autosave.getWarning, showPosition,
        () => gameMode.isCreative() ? (gameMode.isFlying() ? 'Creative · Flying' : 'Creative') : 'Survival',
        dayNight.getLabel,
    )
    // Dev menu (removable: delete this line, the import above, and game/src/ui/devMenu.ts).
    enableDevMenu({ noa, dayNight, gameMode, fpsLimit })
}
