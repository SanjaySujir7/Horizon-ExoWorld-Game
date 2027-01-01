import { Scene } from '@babylonjs/core/scene'
import type { Engine } from 'noa-engine'

/** Hide the outer ring, where neighbouring chunks may not yet have a mesh. */
export function setDistanceFog(noa: Engine, renderDistanceChunks: number, chunkSize: number): void {
    const scene = noa.rendering.getScene()
    const sky = scene.clearColor
    const distanceBlocks = renderDistanceChunks * chunkSize
    scene.fogColor.set(sky.r, sky.g, sky.b)
    scene.fogMode = Scene.FOGMODE_LINEAR
    scene.fogEnd = Math.max(chunkSize, Math.min(distanceBlocks * 0.85, distanceBlocks - chunkSize * 2))
    scene.fogStart = scene.fogEnd * 0.50
}
