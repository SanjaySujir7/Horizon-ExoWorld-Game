import type { Engine } from 'noa-engine'
import type { GameModeController } from '../session/gameMode'
import type { DayNightControls } from '../world/dayNight'

export interface DevMenuDeps {
    noa: Engine
    dayNight: DayNightControls
    gameMode: GameModeController
}

const STYLE_ID = 'dev-menu-style'

function injectStyles(): void {
    if (document.getElementById(STYLE_ID)) return
    const style = document.createElement('style')
    style.id = STYLE_ID
    style.textContent = `
        #dev-menu {
            position: fixed;
            top: 46px;
            right: 12px;
            width: 248px;
            padding: 12px;
            border: 1px solid rgba(255, 255, 255, 0.22);
            border-radius: 6px;
            background: rgba(14, 14, 24, 0.84);
            backdrop-filter: blur(8px);
            color: #f0f2f8;
            font: 12px/1.4 monospace;
            z-index: 30;
            user-select: none;
            box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
        }
        #dev-menu[hidden] { display: none; }
        .dev-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            margin-bottom: 10px;
            padding-bottom: 6px;
            border-bottom: 1px solid rgba(255, 255, 255, 0.14);
            font-weight: 700;
            letter-spacing: 0.04em;
        }
        .dev-close {
            width: auto;
            min-width: 0;
            flex: 0 0 auto;
            background: transparent;
            border: none;
            color: #b8bed0;
            cursor: pointer;
            font: 15px/1 monospace;
            padding: 2px 6px;
        }
        .dev-close:hover { color: #fff; }
        .dev-section { margin-top: 10px; }
        .dev-section:first-of-type { margin-top: 0; }
        .dev-title {
            color: #9ba5c2;
            font-size: 11px;
            text-transform: uppercase;
            letter-spacing: 0.06em;
            margin-bottom: 6px;
            display: flex;
            justify-content: space-between;
        }
        .dev-row {
            display: flex;
            gap: 4px;
            margin-top: 6px;
        }
        .dev-btn {
            flex: 1;
            padding: 5px 6px;
            border: 1px solid rgba(255, 255, 255, 0.18);
            border-radius: 4px;
            background: rgba(255, 255, 255, 0.08);
            color: #e8ecf8;
            font: 11px/1.2 monospace;
            cursor: pointer;
        }
        .dev-btn:hover { background: rgba(255, 255, 255, 0.16); }
        .dev-btn.active {
            background: rgba(126, 98, 224, 0.52);
            border-color: rgba(180, 158, 255, 0.85);
            color: #fff;
        }
        .dev-slider {
            width: 100%;
            accent-color: #9e7cff;
            cursor: pointer;
        }
        .dev-hint {
            margin-top: 10px;
            padding-top: 6px;
            border-top: 1px solid rgba(255, 255, 255, 0.1);
            color: #8892b0;
            font-size: 10px;
        }
    `
    document.head.appendChild(style)
}

/**
 * Self-contained, removable developer overlay toggled with backquote (`) or F8.
 * To remove completely: delete this file and its single call in startWorld.ts.
 */
export function enableDevMenu({ noa, dayNight, gameMode }: DevMenuDeps): () => void {
    injectStyles()

    const panel = document.createElement('div')
    panel.id = 'dev-menu'
    panel.hidden = true

    const header = document.createElement('div')
    header.className = 'dev-header'
    const title = document.createElement('span')
    title.textContent = 'DEV MENU'
    const closeBtn = document.createElement('button')
    closeBtn.className = 'dev-close'
    closeBtn.textContent = '×'
    header.append(title, closeBtn)
    panel.append(header)

    const addSection = (label: string, rightText?: HTMLElement): HTMLElement => {
        const sec = document.createElement('div')
        sec.className = 'dev-section'
        const heading = document.createElement('div')
        heading.className = 'dev-title'
        const left = document.createElement('span')
        left.textContent = label
        heading.append(left)
        if (rightText) heading.append(rightText)
        sec.append(heading)
        panel.append(sec)
        return sec
    }

    // --- Day / Night Cycle ---
    const clockReadout = document.createElement('span')
    const timeSec = addSection('Time Cycle', clockReadout)

    const slider = document.createElement('input')
    slider.className = 'dev-slider'
    slider.type = 'range'
    slider.min = '0'
    slider.max = '1'
    slider.step = '0.002'
    slider.value = String(dayNight.getTime())
    slider.addEventListener('input', () => {
        dayNight.setTime(Number(slider.value))
        sync()
    })
    timeSec.append(slider)

    const phaseRow = document.createElement('div')
    phaseRow.className = 'dev-row'
    const phases: ReadonlyArray<[string, number]> = [
        ['Dawn', 0.0],
        ['Day', 0.25],
        ['Dusk', 0.5],
        ['Night', 0.75],
    ]
    for (const [label, t] of phases) {
        const btn = document.createElement('button')
        btn.className = 'dev-btn'
        btn.textContent = label
        btn.addEventListener('click', () => {
            dayNight.setTime(t)
            sync()
        })
        phaseRow.append(btn)
    }
    timeSec.append(phaseRow)

    const speedRow = document.createElement('div')
    speedRow.className = 'dev-row'
    const pauseBtn = document.createElement('button')
    pauseBtn.className = 'dev-btn'
    pauseBtn.addEventListener('click', () => {
        dayNight.setPaused(!dayNight.isPaused())
        sync()
    })
    speedRow.append(pauseBtn)

    const speedButtons: Array<[number, HTMLButtonElement]> = []
    for (const mult of [1, 10, 60]) {
        const btn = document.createElement('button')
        btn.className = 'dev-btn'
        btn.textContent = `${mult}×`
        btn.addEventListener('click', () => {
            dayNight.setSpeed(mult)
            if (dayNight.isPaused()) dayNight.setPaused(false)
            sync()
        })
        speedButtons.push([mult, btn])
        speedRow.append(btn)
    }
    timeSec.append(speedRow)

    // --- Player / Game Mode ---
    const modeSec = addSection('Player')
    const modeRow = document.createElement('div')
    modeRow.className = 'dev-row'
    const modeBtn = document.createElement('button')
    modeBtn.className = 'dev-btn'
    modeBtn.addEventListener('click', () => {
        gameMode.toggleMode()
        sync()
    })
    modeRow.append(modeBtn)
    modeSec.append(modeRow)

    // --- FPS Limiter & Readout ---
    const fpsReadout = document.createElement('span')
    const fpsSec = addSection('FPS', fpsReadout)

    const shell = (noa.container as unknown as {
        _shell?: { maxRenderRate?: number }
    })._shell
    let fpsLimit = 0 // 0 = unlimited (native micro-game-shell maxRenderRate)
    let sampleStart = performance.now()
    let sampleFrames = 0
    let measuredFps = 0
    let measuredFrameMs = 0

    const events = noa as unknown as {
        on(event: 'beforeRender', listener: (dt: number) => void): void
    }
    events.on('beforeRender', () => {
        const now = performance.now()
        sampleFrames++
        const elapsed = now - sampleStart
        if (elapsed >= 500) {
            measuredFps = Math.round((sampleFrames * 1000) / elapsed)
            measuredFrameMs = elapsed / sampleFrames
            sampleFrames = 0
            sampleStart = now
        }
    })

    const fpsRow = document.createElement('div')
    fpsRow.className = 'dev-row'
    const fpsButtons: Array<[number, HTMLButtonElement]> = []
    for (const limit of [30, 60, 120, 0]) {
        const btn = document.createElement('button')
        btn.className = 'dev-btn'
        btn.textContent = limit === 0 ? 'Max' : String(limit)
        btn.addEventListener('click', () => {
            fpsLimit = limit
            if (shell) shell.maxRenderRate = limit
            sampleStart = performance.now()
            sampleFrames = 0
            sync()
        })
        fpsButtons.push([limit, btn])
        fpsRow.append(btn)
    }
    fpsSec.append(fpsRow)

    const hudFpsRow = document.createElement('div')
    hudFpsRow.className = 'dev-row'
    const hudFpsBtn = document.createElement('button')
    hudFpsBtn.className = 'dev-btn'
    hudFpsBtn.addEventListener('click', () => {
        const counter = document.getElementById('noa_fps')
        if (counter) counter.hidden = !counter.hidden
        sync()
    })
    hudFpsRow.append(hudFpsBtn)
    fpsSec.append(hudFpsRow)

    const hint = document.createElement('div')
    hint.className = 'dev-hint'
    hint.textContent = 'Toggle: ` or F8  ·  Future tools plug in here'
    panel.append(hint)

    document.body.append(panel)

    let open = false
    const sync = () => {
        clockReadout.textContent = dayNight.getLabel()
        slider.value = dayNight.getTime().toFixed(3)
        const paused = dayNight.isPaused()
        pauseBtn.textContent = paused ? 'Resume' : 'Pause'
        pauseBtn.classList.toggle('active', paused)
        const speed = dayNight.getSpeed()
        for (const [mult, btn] of speedButtons) {
            btn.classList.toggle('active', !paused && speed === mult)
        }
        const creative = gameMode.isCreative()
        modeBtn.textContent = `Mode: ${creative ? 'Creative' : 'Survival'}`
        modeBtn.classList.toggle('active', creative)

        fpsReadout.textContent = measuredFps > 0
            ? `${measuredFps} FPS · ${measuredFrameMs.toFixed(1)} ms`
            : '—'
        for (const [limit, btn] of fpsButtons) {
            btn.classList.toggle('active', fpsLimit === limit)
        }
        const counter = document.getElementById('noa_fps')
        const hudVisible = counter ? !counter.hidden : false
        hudFpsBtn.textContent = `HUD FPS: ${hudVisible ? 'On' : 'Off'}`
        hudFpsBtn.classList.toggle('active', hudVisible)
    }

    const setOpen = (next: boolean) => {
        open = next
        panel.hidden = !open
        if (open) {
            document.documentElement.dataset.devMenuOpen = '1'
            document.exitPointerLock?.()
            sync()
        } else {
            delete document.documentElement.dataset.devMenuOpen
        }
    }

    closeBtn.addEventListener('click', () => setOpen(false))

    const onKeyDown = (e: KeyboardEvent) => {
        if (e.repeat || document.querySelector('dialog[open]')) return
        if (e.code === 'Backquote' || e.code === 'F8') {
            e.preventDefault()
            setOpen(!open)
        }
    }
    window.addEventListener('keydown', onKeyDown)

    const timer = window.setInterval(() => {
        if (open) sync()
    }, 150)

    return () => {
        if (shell) shell.maxRenderRate = 0
        window.removeEventListener('keydown', onKeyDown)
        window.clearInterval(timer)
        panel.remove()
        document.getElementById(STYLE_ID)?.remove()
    }
}
