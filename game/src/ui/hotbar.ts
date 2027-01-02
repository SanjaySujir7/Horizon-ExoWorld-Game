import { AIR, BLOCK, getBlockColor, getBlockName, getBlockTexture } from '../world/blocks'

const SLOT_COUNT = 9
const MAX_STACK = 64

export type InventorySlot = { blockID: number; count: number }

export type HotbarInit = {
    slots?: readonly InventorySlot[]
    selected?: number
    onChange?: () => void
}

const hex = (rgb: number) => `#${rgb.toString(16).padStart(6, '0')}`

/**
 * Classic 9-slot bottom hotbar for holding mined blocks.
 * Supports number keys 1-9 and mouse wheel selection.
 */
export function createHotbar(init: HotbarInit = {}) {
    const container = document.getElementById('hotbar') as HTMLDivElement | null
    const slotsEl = document.getElementById('hotbar-slots') as HTMLDivElement | null
    const labelEl = document.getElementById('hotbar-label') as HTMLDivElement | null

    const slots: InventorySlot[] = Array.from({ length: SLOT_COUNT }, (_, i) => {
        const saved = init.slots?.[i]
        if (saved && saved.blockID !== AIR && saved.count > 0) {
            return { blockID: saved.blockID, count: Math.min(MAX_STACK, saved.count) }
        }
        return { blockID: AIR, count: 0 }
    })
    let selected = typeof init.selected === 'number' && init.selected >= 0 && init.selected < SLOT_COUNT
        ? init.selected
        : 0
    let labelTimer: number | undefined

    const slotNodes: HTMLButtonElement[] = []
    if (slotsEl) {
        slotsEl.innerHTML = ''
        for (let i = 0; i < SLOT_COUNT; i++) {
            const btn = document.createElement('button')
            btn.type = 'button'
            btn.className = 'hotbar-slot'
            btn.dataset.slot = String(i)
            btn.innerHTML = `<span class="hotbar-key">${i + 1}</span><span class="hotbar-icon" hidden></span><span class="hotbar-count"></span>`
            btn.addEventListener('click', () => select(i))
            slotsEl.appendChild(btn)
            slotNodes.push(btn)
        }
    }

    if (container) container.hidden = false

    function renderSlot(i: number): void {
        const node = slotNodes[i]
        if (!node) return
        const slot = slots[i]
        const icon = node.querySelector('.hotbar-icon') as HTMLSpanElement
        const count = node.querySelector('.hotbar-count') as HTMLSpanElement
        node.classList.toggle('active', i === selected)

        if (slot.blockID === AIR || slot.count <= 0) {
            icon.hidden = true
            icon.style.backgroundImage = ''
            icon.style.backgroundColor = ''
            count.textContent = ''
            return
        }

        const texture = getBlockTexture(slot.blockID)
        icon.hidden = false
        if (texture) {
            icon.style.backgroundImage = `url("${texture}")`
            icon.style.backgroundColor = 'transparent'
        } else {
            icon.style.backgroundImage = ''
            icon.style.backgroundColor = hex(getBlockColor(slot.blockID))
        }
        count.textContent = slot.count > 1 ? String(slot.count) : ''
    }

    function showLabel(text: string): void {
        if (!labelEl) return
        labelEl.textContent = text
        labelEl.classList.toggle('visible', text.length > 0)
        if (labelTimer !== undefined) window.clearTimeout(labelTimer)
        if (text) {
            labelTimer = window.setTimeout(() => labelEl.classList.remove('visible'), 1600)
        }
    }

    function select(index: number): void {
        const next = ((index % SLOT_COUNT) + SLOT_COUNT) % SLOT_COUNT
        if (next === selected) {
            const name = slots[selected].blockID !== AIR ? getBlockName(slots[selected].blockID) : ''
            showLabel(name)
            return
        }
        const prev = selected
        selected = next
        renderSlot(prev)
        renderSlot(selected)
        init.onChange?.()
        const name = slots[selected].blockID !== AIR ? getBlockName(slots[selected].blockID) : ''
        showLabel(name)
    }

    function add(blockID: number): boolean {
        if (blockID === AIR || blockID === BLOCK.corestone || blockID === BLOCK.luminous_tuft) return false
        // Stack onto an existing matching slot first.
        for (let i = 0; i < SLOT_COUNT; i++) {
            const slot = slots[i]
            if (slot.blockID === blockID && slot.count < MAX_STACK) {
                slot.count++
                renderSlot(i)
                init.onChange?.()
                return true
            }
        }
        // Otherwise place into the first empty slot.
        for (let i = 0; i < SLOT_COUNT; i++) {
            const slot = slots[i]
            if (slot.blockID === AIR) {
                slot.blockID = blockID
                slot.count = 1
                renderSlot(i)
                if (i === selected) showLabel(getBlockName(blockID))
                init.onChange?.()
                return true
            }
        }
        return false
    }

    window.addEventListener('keydown', (event) => {
        if (event.repeat || event.ctrlKey || event.altKey || event.metaKey) return
        if (document.querySelector('dialog[open]')) return
        const code = event.code
        if (code.startsWith('Digit')) {
            const n = Number(code.slice(5))
            if (n >= 1 && n <= SLOT_COUNT) select(n - 1)
        }
    })
    window.addEventListener('wheel', (event) => {
        if (document.querySelector('dialog[open]')) return
        if (Math.abs(event.deltaY) < 4) return
        select(selected + (event.deltaY > 0 ? 1 : -1))
    }, { passive: true })

    for (let i = 0; i < SLOT_COUNT; i++) renderSlot(i)

    return {
        add,
        getSelected: () => (slots[selected].count > 0 ? slots[selected].blockID : AIR),
        consumeSelected: () => {
            const slot = slots[selected]
            if (slot.blockID === AIR || slot.count <= 0) return AIR
            const id = slot.blockID
            slot.count--
            if (slot.count <= 0) slot.blockID = AIR
            renderSlot(selected)
            init.onChange?.()
            return id
        },
        getState: () => ({
            slots: slots.map(s => ({ blockID: s.blockID, count: s.count })),
            selected,
        }),
    }
}
