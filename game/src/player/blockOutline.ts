import { Color3 } from '@babylonjs/core/Maths/math.color'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { CreateLineSystem } from '@babylonjs/core/Meshes/Builders/linesBuilder'
import type { Engine } from 'noa-engine'

// Slightly larger than the voxel so the wireframe doesn't z-fight its faces.
const HALF = 0.5 + 0.002
const EDGE_COLOR = new Color3(0.02, 0.02, 0.03)
const EDGE_ALPHA = 0.65

const CORNERS = [
    [-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1],
    [-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1],
] as const
const EDGES = [
    [0, 1], [1, 2], [2, 3], [3, 0],
    [4, 5], [5, 6], [6, 7], [7, 4],
    [0, 4], [1, 5], [2, 6], [3, 7],
] as const

/**
 * Classic Minecraft-style black wireframe around the targeted block. Replaces
 * NOA's default face highlight (enable with `skipDefaultHighlighting: true`).
 */
export function enableBlockOutline(noa: Engine): void {
    const scene = noa.rendering.getScene()
    const lines = EDGES.map(([a, b]) => [
        new Vector3(CORNERS[a][0] * HALF, CORNERS[a][1] * HALF, CORNERS[a][2] * HALF),
        new Vector3(CORNERS[b][0] * HALF, CORNERS[b][1] * HALF, CORNERS[b][2] * HALF),
    ])
    const outline = CreateLineSystem('block-outline', { lines, updatable: false }, scene)
    outline.color = EDGE_COLOR
    outline.alpha = EDGE_ALPHA
    outline.isPickable = false
    outline.alwaysSelectAsActiveMesh = true
    outline.setEnabled(false)
    noa.rendering.addMeshToScene(outline, false)

    const local = [0, 0, 0]
    function update(): void {
        const target = noa.targetedBlock
        if (!target) {
            if (outline.isEnabled()) outline.setEnabled(false)
            return
        }
        // Re-convert every frame so the outline survives origin rebasing.
        noa.globalToLocal(target.position, null, local)
        outline.position.set(local[0] + 0.5, local[1] + 0.5, local[2] + 0.5)
        if (!outline.isEnabled()) outline.setEnabled(true)
    }
    const events = noa as unknown as { on(event: 'beforeRender', listener: (dt: number) => void): void }
    events.on('beforeRender', update)
    update()
}
