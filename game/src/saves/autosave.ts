import type { Engine } from 'noa-engine'
import { saveWorld, type WorldSave } from './worldSave'

export function startAutosave(noa: Engine, key: string, world: WorldSave) {
    let saveWarning = ''
    let saved = false
    let deleted = false
    window.addEventListener('storage', event => {
        if (event.storageArea === localStorage && event.newValue === null && (event.key === key || event.key === null)) {
            deleted = true
            saveWarning = '\nThis save was deleted. Autosave is off.'
        }
    })
    function checkpoint(): boolean {
        if (deleted) return false
        const pos = noa.entities.getPositionData(noa.playerEntity)?.position
        if (!pos) return false
        const { heading, pitch } = noa.camera
        const previous = world.player
        if (saved && previous && previous.heading === heading && previous.pitch === pitch &&
            previous.position.every((coord, i) => coord === pos[i])) return true
        world.player = { position: [pos[0], pos[1], pos[2]], heading, pitch }
        try {
            saveWorld(key, world)
            saved = true
            saveWarning = ''
        } catch {
            saved = false
            saveWarning = '\nAutosave unavailable: check browser storage.'
        }
        return saved
    }
    checkpoint()
    setInterval(checkpoint, 5000)
    window.addEventListener('pagehide', checkpoint)
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) checkpoint()
    })

    function saveSettings(): boolean {
        saved = false
        return checkpoint()
    }
    return { checkpoint, saveSettings, markDirty: () => { saved = false }, getWarning: () => saveWarning }
}
