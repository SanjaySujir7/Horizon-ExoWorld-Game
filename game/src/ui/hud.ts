import type { Engine } from 'noa-engine'
import type { WorldSave } from '../saves/worldSave'
import { defaultRenderDistanceChunks } from '../world/streamSettings'

export function showHud(
    noa: Engine,
    world: WorldSave,
    getChunkCount: () => number,
    getSaveWarning: () => string,
    showPosition: () => boolean,
    getModeLabel: () => string = () => 'Survival',
): void {
    const { name, seed, chunkSize } = world
    const hud = document.getElementById('hud') as HTMLDivElement | null
    setInterval(() => {
        const el = hud
        if (!el) return
        const pos = showPosition() ? noa.entities.getPositionData(noa.playerEntity)?.position : null
        const renderDistance = world.renderDistance ?? defaultRenderDistanceChunks(chunkSize)
        el.textContent =
            `${name} · ${getModeLabel()}\nSeed ${seed} · ${chunkSize}³ · render distance ${renderDistance} chunks · loaded ${getChunkCount()}\n` +
            (pos ? `pos ${pos[0].toFixed(1)} ${pos[1].toFixed(1)} ${pos[2].toFixed(1)}` : '') + getSaveWarning()
    }, 100)
}
