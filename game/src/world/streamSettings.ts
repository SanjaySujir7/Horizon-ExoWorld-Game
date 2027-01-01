export const MIN_RENDER_DISTANCE_CHUNKS = 2
const MAX_FETCH_RADIUS_BLOCKS = 384
const DEFAULT_FETCH_RADIUS_BLOCKS = 160
const verticalReachBlocks = 64
// Block-based values used by earlier saves, before render distance was measured in chunks.
const LEGACY_RENDER_DISTANCES = [64, 96, 128, 160, 192, 224, 256, 320, 384] as const

/** Horizontal chunk radius; capped so every chunk size has the same worst-case reach. */
export function maxRenderDistanceChunks(chunkSize: number): number {
    return Math.floor(MAX_FETCH_RADIUS_BLOCKS / chunkSize)
}

export function defaultRenderDistanceChunks(chunkSize: number): number {
    return Math.ceil(DEFAULT_FETCH_RADIUS_BLOCKS / chunkSize)
}

/** Converts legacy block distances to chunks and returns undefined for invalid values. */
export function normalizeRenderDistance(value: unknown, chunkSize: number): number | undefined {
    const chunks = typeof value === 'number' && (LEGACY_RENDER_DISTANCES as readonly number[]).includes(value)
        ? Math.ceil(value / chunkSize)
        : value
    if (typeof chunks !== 'number' || !Number.isInteger(chunks)) return undefined
    return chunks >= MIN_RENDER_DISTANCE_CHUNKS && chunks <= maxRenderDistanceChunks(chunkSize) ? chunks : undefined
}

export function chunkDistances(renderDistanceChunks: number, chunkSize: number) {
    const vertical = Math.ceil(verticalReachBlocks / chunkSize)
    return {
        chunkAddDistance: [renderDistanceChunks, vertical],
        chunkRemoveDistance: [renderDistanceChunks + 1, vertical + 1],
    }
}
