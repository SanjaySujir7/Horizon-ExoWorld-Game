import { deleteWorld, LAST_WORLD_KEY, loadWorlds, newWorldKey, type WorldSave } from '../saves/worldSave'
import { CURRENT_GENERATOR } from '../world/generatorVersion'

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
let worlds = new Map<string, WorldSave>()
try {
    worlds = loadWorlds()
} catch {
    menuStatus.value = 'Browser storage is unavailable. Progress cannot be saved.'
}
for (const [key, world] of worlds) {
    savedWorld.add(new Option(`${world.name} · ${world.seed}`, key))
}
function updateLibrary(): void {
    const empty = worlds.size === 0
    library.hidden = empty
    newWorld.hidden = remove.hidden = empty
    start.textContent = empty ? 'Start Game' : 'Continue'
}
const library = document.querySelector<HTMLElement>('#library')!
updateLibrary()
if (worlds.size) {
    try {
        const last = localStorage.getItem(LAST_WORLD_KEY)
        if (last && worlds.has(last)) savedWorld.value = last
    } catch { /* The world picker still works without the last selection. */ }
}

function forgetWorld(key: string): void {
    worlds.delete(key)
    for (const option of savedWorld.options) {
        if (option.value === key) {
            option.remove()
            break
        }
    }
    updateLibrary()
}
window.addEventListener('storage', event => {
    if (event.newValue !== null || event.storageArea !== localStorage) return
    if (event.key === null) {
        worlds.clear()
        savedWorld.replaceChildren()
        updateLibrary()
    } else if (worlds.has(event.key)) forgetWorld(event.key)
})

remove.addEventListener('click', () => {
    const key = savedWorld.value
    const world = worlds.get(key)
    if (!world || !window.confirm(`Permanently delete “${world.name}” (seed ${world.seed}) and its saved progress?`)) return
    try {
        deleteWorld(key)
    } catch {
        menuStatus.value = 'Could not delete the world. Check browser storage.'
        return
    }
    forgetWorld(key)
    menuStatus.value = `Deleted “${world.name}”.`
    start.focus()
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
    start.disabled = newWorld.disabled = remove.disabled = create.disabled = back.disabled = true
    const status = setup.open ? launchStatus : menuStatus
    status.value = 'Starting world…'
    try {
        const { startWorld } = await import('../session/startWorld')
        startWorld(key, world)
        try {
            localStorage.setItem(LAST_WORLD_KEY, key)
        } catch { /* World saving reports storage failures in the HUD. */ }
        setup.close()
        document.querySelector('main')!.remove()
        document.querySelector<HTMLElement>('#hud')!.hidden = false
        document.querySelector<HTMLElement>('#crosshair')!.hidden = false
    } catch (error) {
        console.error('Could not start world', error)
        status.value = 'Could not start the world. Reload the page to try again.'
        back.disabled = false
    }
}
