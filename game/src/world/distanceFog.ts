import { Scene } from '@babylonjs/core/scene'
import type { Engine } from 'noa-engine'

/** Hide the outer ring, where neighbouring chunks may not yet have a mesh. */
export function setDistanceFog(noa: Engine, renderDistance: number, chunkSize: number): void {
    const scene = noa.rendering.getScene()
    const sky = scene.clearColor
    scene.fogColor.set(sky.r, sky.g, sky.b)
    scene.fogMode = Scene.FOGMODE_LINEAR
    scene.fogEnd = Math.min(renderDistance * 0.9, renderDistance - chunkSize)
    scene.fogStart = scene.fogEnd * 0.55
}
