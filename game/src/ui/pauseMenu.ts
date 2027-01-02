import type { Engine } from 'noa-engine'
import type { WorldSave } from '../saves/worldSave'
import { chunkDistances, defaultRenderDistanceChunks, maxRenderDistanceChunks, MIN_RENDER_DISTANCE_CHUNKS } from '../world/streamSettings'
import { setDistanceFog } from '../world/distanceFog'
import { unlockAudio } from '../audio/context'
import type { FpsLimitController } from '../session/fpsLimit'

type Autosave = {
    checkpoint(): Promise<boolean>
    saveSettings(): Promise<boolean>
}

export function setupPauseMenu(
    noa: Engine,
    world: WorldSave,
    autosave: Autosave,
    fpsLimit?: FpsLimitController,
): () => boolean {
    const menu = document.querySelector<HTMLDialogElement>('#pause-menu')!
    const button = document.querySelector<HTMLButtonElement>('#pause-button')!
    const fps = document.querySelector<HTMLInputElement>('#show-fps')!
    const position = document.querySelector<HTMLInputElement>('#show-position')!
    const status = document.querySelector<HTMLOutputElement>('#pause-status')!
    const counter = document.getElementById('noa_fps')!
    const distance = document.querySelector<HTMLInputElement>('#render-distance')!
    const distanceValue = document.querySelector<HTMLOutputElement>('#render-distance-value')!
    distance.min = String(MIN_RENDER_DISTANCE_CHUNKS)
    distance.max = String(maxRenderDistanceChunks(world.chunkSize))
    const initialDistance = world.renderDistance ?? defaultRenderDistanceChunks(world.chunkSize)
    distance.value = String(initialDistance)
    function showDistance(chunks: number): void {
        distanceValue.value = `${chunks} chunks`
    }
    showDistance(initialDistance)
    distance.addEventListener('input', () => showDistance(Number(distance.value)))
    distance.addEventListener('change', () => {
        const chunks = Number(distance.value)
        showDistance(chunks)
        world.renderDistance = chunks
        const { chunkAddDistance, chunkRemoveDistance } = chunkDistances(chunks, world.chunkSize)
        noa.world.setAddRemoveDistance(chunkAddDistance, chunkRemoveDistance)
        setDistanceFog(noa, chunks, world.chunkSize)
        void autosave.saveSettings().then(ok => {
            status.value = ok ? '' : 'Could not save render distance.'
        })
    })

    const fpsSelect = document.querySelector<HTMLSelectElement>('#fps-limit')
    if (fpsSelect && fpsLimit) {
        fpsSelect.value = String(fpsLimit.getLimit())
        fpsSelect.addEventListener('change', () => {
            fpsLimit.setLimit(Number(fpsSelect.value))
        })
        fpsLimit.onChange((limit) => {
            fpsSelect.value = String(limit)
        })
    }

    for (const input of [fps, position]) {
        const key = `horizon-exoworld:display:${input.id}`
        try {
            input.checked = localStorage.getItem(key) !== 'off'
        } catch { /* Use the default while storage is unavailable. */ }
        input.addEventListener('change', () => {
            if (input === fps) counter.hidden = !fps.checked
            try {
                localStorage.setItem(key, input.checked ? 'on' : 'off')
            } catch {
                status.value = 'Display settings apply for this session only.'
            }
        })
    }
    counter.hidden = !fps.checked

    let savingQuit = false

    function pause(): void {
        if (menu.open) return
        noa.setPaused(true)
        menu.showModal()
        if (document.pointerLockElement) noa.container.setPointerLock(false)
    }
    function resume(): void {
        if (savingQuit) return
        unlockAudio()
        menu.close()
        noa.setPaused(false)
        noa.container.element.focus()
        if (noa.container.supportsPointerLock) noa.container.setPointerLock(true)
    }
    button.hidden = false
    button.addEventListener('click', pause)
    document.querySelector('#resume')!.addEventListener('click', resume)
    menu.addEventListener('cancel', event => {
        event.preventDefault()
        resume()
    })
    document.addEventListener('pointerlockchange', () => {
        if (!document.pointerLockElement && !document.documentElement.dataset.devMenuOpen) pause()
    })
    document.addEventListener('keydown', event => {
        if (event.repeat || event.ctrlKey || event.altKey || event.metaKey) return
        if (event.code === 'KeyP' || event.key === 'Escape') {
            event.preventDefault()
            if (menu.open) resume()
            else pause()
        }
    })
    const saveQuit = document.querySelector<HTMLButtonElement>('#save-quit')!
    saveQuit.addEventListener('click', () => {
        if (savingQuit) return
        savingQuit = true
        saveQuit.disabled = true
        void autosave.checkpoint().then(ok => {
            if (ok) {
                location.reload()
                return
            }
            savingQuit = false
            saveQuit.disabled = false
            status.value = 'Could not save. You are still in the world; check browser storage.'
        })
    })
    return () => position.checked
}
