import { Engine } from 'noa-engine'
import { findSpawn } from './spawn'
import { setupPauseMenu } from '../ui/pauseMenu'
import { registerBlocks } from '../world/blocks'
import { startChunkStreaming } from '../world/chunkStreaming'
import { startAutosave } from '../saves/autosave'
import type { WorldSave } from '../saves/worldSave'
import { showHud } from '../ui/hud'
import { chunkDistances, defaultRenderDistanceChunks } from '../world/streamSettings'
import { setDistanceFog } from '../world/distanceFog'
import { startAlienSky } from '../world/objects/sky'
import { CLASSIC_RENDER_OPTIONS, SKY_HORIZON_COLOR } from '../world/classicLook'
import { enableDigging } from '../player/digging'
import { enableBlockOutline } from '../player/blockOutline'
import { enableFootsteps } from '../audio/footsteps'
import { recordDig } from '../world/dugBlocks'
import { enableLuminousGrass } from '../world/objects/luminousGrass'

// Noa's chunk pipeline defaults are conservative (5ms/tick, 3ms/render, 50
// pending chunks). These raise the per-frame CPU budget so the world fills in
// quickly, while keeping queues bounded.
const MAX_PROCESSING_PER_TICK = 20                // ms
const MAX_PROCESSING_PER_RENDER = 8               // ms
const MAX_CHUNKS_PENDING = 300
// With NOA's default player mass and gravity this clears one block, but not two.
const PLAYER_JUMP_IMPULSE = 7.5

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
    startAlienSky(noa)
    const movement = noa.entities.getMovement(noa.playerEntity)
    movement.airJumps = 0
    movement.jumpTime = 0
    movement.jumpImpulse = PLAYER_JUMP_IMPULSE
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
    const edits = world.dugBlocks ??= {}
    const getChunkCount = startChunkStreaming(noa, seed, generatorVersion, edits)
    const refreshGrass = generatorVersion !== 1 ? enableLuminousGrass(noa, seed) : () => {}
    const autosave = startAutosave(noa, key, world)
    enableDigging(noa, (x, y, z) => {
        autosave.markChunkDirty(recordDig(edits, chunkSize, x, y, z))
        refreshGrass()
    })
    enableFootsteps(noa)
    enableBlockOutline(noa)
    const showPosition = setupPauseMenu(noa, world, autosave)
    showHud(noa, world, getChunkCount, autosave.getWarning, showPosition)
}
