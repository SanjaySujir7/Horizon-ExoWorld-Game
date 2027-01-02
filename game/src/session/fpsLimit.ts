import type { Engine } from 'noa-engine'

const STORAGE_KEY = 'horizon-exoworld:display:fps-limit'
export const FPS_LIMIT_OPTIONS = [30, 60, 120, 0] as const

export interface FpsLimitController {
    getLimit(): number
    setLimit(limit: number): void
    onChange(listener: (limit: number) => void): () => void
}

function normalizeLimit(value: number): number {
    return (FPS_LIMIT_OPTIONS as readonly number[]).includes(value) ? value : 0
}

function readSavedLimit(): number {
    try {
        const raw = localStorage.getItem(STORAGE_KEY)
        if (raw === null) return 0
        return normalizeLimit(Number(raw))
    } catch {
        return 0
    }
}

/**
 * Single source of truth for the game's persisted FPS limit.
 * Applies immediately to NOA's native `micro-game-shell` `maxRenderRate`.
 */
export function createFpsLimit(noa: Engine): FpsLimitController {
    const shell = (noa.container as unknown as {
        _shell?: { maxRenderRate?: number }
    })._shell
    const listeners = new Set<(limit: number) => void>()
    let limit = readSavedLimit()

    const apply = () => {
        if (shell) shell.maxRenderRate = limit
    }
    apply()

    return {
        getLimit: () => limit,
        setLimit: (next: number) => {
            limit = normalizeLimit(next)
            apply()
            try {
                localStorage.setItem(STORAGE_KEY, String(limit))
            } catch { /* Storage unavailable; still applies for this session. */ }
            for (const listener of listeners) listener(limit)
        },
        onChange: (listener) => {
            listeners.add(listener)
            return () => listeners.delete(listener)
        },
    }
}
