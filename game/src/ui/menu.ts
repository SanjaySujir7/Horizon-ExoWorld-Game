import {
    deleteWorld,
    getLastWorldId,
    loadWorldEdits,
    loadWorlds,
    newWorldKey,
    onWorldDeleted,
    setLastWorldId,
    type WorldSave,
} from '../saves/worldSave'
import { CURRENT_GENERATOR } from '../world/generatorVersion'
import { unlockAudio } from '../audio/context'

const start = document.querySelector<HTMLButtonElement>('#start')!
const setup = document.querySelector<HTMLDialogElement>('#setup')!
const form = document.querySelector<HTMLFormElement>('#world-form')!
const back = document.querySelector<HTMLButtonElement>('#back')!
const create = form.querySelector<HTMLButtonElement>('[type=submit]')!
const launchStatus = document.querySelector<HTMLOutputElement>('#status')!

const seedInput = form.querySelector<HTMLInputElement>('[name="seed"]')!
const savedWorld = document.querySelector<HTMLSelectElement>('#saved-world')!
const newWorld = document.querySelector<HTMLButtonElement>('#new-world')!
const remove = document.querySelector<HTMLButtonElement>('#delete-world')!
const menuStatus = document.querySelector<HTMLOutputElement>('#menu-status')!
const library = document.querySelector<HTMLElement>('#library')!
const worlds = new Map<string, WorldSave>()
let ready = false
let launching = false
let deleting = false

function updateLibrary(): void {
    const empty = worlds.size === 0
    const locked = !ready || launching || deleting
    library.hidden = empty
    newWorld.hidden = remove.hidden = empty
    start.textContent = empty ? 'Start Game' : 'Continue'
    start.disabled = locked
    newWorld.disabled = locked
    remove.disabled = locked || empty
    create.disabled = launching
    back.disabled = launching
}

function forgetWorld(key: string): void {
    if (!worlds.delete(key)) return
    for (const option of savedWorld.options) {
        if (option.value === key) {
            option.remove()
            break
        }
    }
    updateLibrary()
}

updateLibrary()

async function loadLibrary(): Promise<void> {
    try {
        const loaded = await loadWorlds()
        for (const [key, world] of loaded) {
            worlds.set(key, world)
            savedWorld.add(new Option(`${world.name} · ${world.seed}`, key))
        }
        if (worlds.size) {
            try {
                const last = await getLastWorldId()
                if (last && worlds.has(last)) savedWorld.value = last
            } catch (error) {
                console.warn('Could not load the last world selection', error)
            }
        }
    } catch (error) {
        console.error('Could not load saved worlds', error)
        menuStatus.value = 'Browser storage is unavailable. Progress cannot be saved.'
    } finally {
        ready = true
        updateLibrary()
    }
}
void loadLibrary()

onWorldDeleted(forgetWorld)

remove.addEventListener('click', async () => {
    if (!ready || deleting) return
    const key = savedWorld.value
    const world = worlds.get(key)
    if (!world || !window.confirm(`Permanently delete “${world.name}” (seed ${world.seed}) and its saved progress?`)) return
    deleting = true
    updateLibrary()
    try {
        await deleteWorld(key)
        forgetWorld(key)
        menuStatus.value = `Deleted “${world.name}”.`
        start.focus()
    } catch (error) {
        console.error('Could not delete world', error)
        menuStatus.value = 'Could not delete the world. Check browser storage.'
    } finally {
        deleting = false
        updateLibrary()
    }
})

function fillRandomSeed(): void {
    seedInput.valueAsNumber = crypto.getRandomValues(new Int32Array(1))[0]
}

function openSetup(): void {
    if (!seedInput.value) fillRandomSeed()
    setup.showModal()
}
newWorld.addEventListener('click', openSetup)
start.addEventListener('click', () => {
    if (!ready || launching || deleting) return
    const world = worlds.get(savedWorld.value)
    if (world) void launch(savedWorld.value, world)
    else openSetup()
})
back.addEventListener('click', () => setup.close())
setup.addEventListener('cancel', event => {
    if (create.disabled) event.preventDefault()
})

form.addEventListener('submit', async event => {
    event.preventDefault()
    if (create.disabled) return
    const fields = new FormData(form)
    const name = String(fields.get('worldName')).trim()
    const chunkSize = Number(fields.get('chunkSize'))
    if (!name || ![16, 24, 32].includes(chunkSize)) return
    if (!seedInput.value) fillRandomSeed()
    const seed = seedInput.valueAsNumber
    await launch(newWorldKey(), { name, seed, chunkSize, player: null, generatorVersion: CURRENT_GENERATOR })
})

async function launch(key: string, world: WorldSave): Promise<void> {
    if (launching) return
    // Counts as a user gesture; the audio context starts suspended otherwise.
    unlockAudio()
    launching = true
    updateLibrary()
    const status = setup.open ? launchStatus : menuStatus
    status.value = 'Starting world…'
    try {
        const { startWorld } = await import('../session/startWorld')
        const edits = await loadWorldEdits(key, world.chunkSize)
        try {
            await setLastWorldId(key)
        } catch (error) {
            console.warn('Could not remember the last world', error)
        }
        startWorld(key, { ...world, blockEdits: edits })
        setup.close()
        document.querySelector('main')!.remove()
        document.querySelector<HTMLElement>('#hud')!.hidden = false
        document.querySelector<HTMLElement>('#crosshair')!.hidden = false
    } catch (error) {
        console.error('Could not start world', error)
        launching = false
        updateLibrary()
        status.value = 'Could not start the world. Check browser storage and reload to try again.'
    }
}
