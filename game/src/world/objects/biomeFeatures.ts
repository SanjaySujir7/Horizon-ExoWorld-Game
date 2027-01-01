import { AIR, BLOCK } from '../blocks'

export type FeatureColumn = { height: number; biome: { surface: number } }
export type FeatureColumnLookup = (x: number, z: number) => FeatureColumn

type FeatureKind = 'crimson_hoodoo' | 'crimson_rock' | 'void_obelisk' | 'void_cairn' | 'valley_cluster'

type Feature = {
    x: number
    z: number
    baseY: number
    kind: FeatureKind
    rngSeed: number
}

const CELL_SIZE = 28
const MARGIN = 5
const CELL_SPAN = CELL_SIZE - 2 * MARGIN
const MAX_REACH = 4
const MAX_HEIGHT = 13

function hashInt(seed: number, x: number, z: number, salt: number): number {
    let h = Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(seed ^ salt, 1442695041)
    h = Math.imul(h ^ (h >>> 13), 1274126177)
    return (h ^ (h >>> 16)) >>> 0
}

const hash01 = (seed: number, x: number, z: number, salt: number) =>
    hashInt(seed, x, z, salt) / 4294967296

function makeRng(seed: number): () => number {
    let state = seed >>> 0
    return () => {
        state = (state + 0x6d2b79f5) | 0
        let t = state
        t = Math.imul(t ^ (t >>> 15), t | 1)
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
}

function buildFeatureBlocks(feature: Feature): Array<[number, number, number, number]> {
    const rng = makeRng(feature.rngSeed)
    const out: Array<[number, number, number, number]> = []
    const put = (dx: number, dy: number, dz: number, block: number) => {
        if (Math.abs(dx) > MAX_REACH || Math.abs(dz) > MAX_REACH) return
        if (dy < -1 || dy > MAX_HEIGHT) return
        out.push([dx, dy, dz, block])
    }

    switch (feature.kind) {
        case 'crimson_hoodoo': {
            // Tapering alien hoodoo pillar of basalt/stratastone with a wide pale_shale cap.
            const h = 5 + Math.floor(rng() * 5)
            for (let y = -1; y <= h; y++) {
                const mat = y < 2 ? BLOCK.basalt : y === h ? BLOCK.pale_shale : BLOCK.stratastone
                put(0, y, 0, mat)
                if (y <= 1) {
                    if (rng() < 0.75) put(1, y, 0, BLOCK.basalt)
                    if (rng() < 0.75) put(-1, y, 0, BLOCK.basalt)
                    if (rng() < 0.75) put(0, y, 1, BLOCK.basalt)
                    if (rng() < 0.75) put(0, y, -1, BLOCK.basalt)
                }
            }
            // Wide eroded flat cap.
            const capMat = rng() < 0.6 ? BLOCK.pale_shale : BLOCK.regolith
            for (let dx = -1; dx <= 1; dx++) {
                for (let dz = -1; dz <= 1; dz++) {
                    if (Math.abs(dx) + Math.abs(dz) <= 2) put(dx, h, dz, capMat)
                }
            }
            if (rng() < 0.5) put(0, h + 1, 0, BLOCK.regolith)
            break
        }
        case 'crimson_rock': {
            // Low scattered basalt outcrop half-buried in crimson sand.
            const r = 1 + (rng() < 0.35 ? 1 : 0)
            for (let dx = -r; dx <= r; dx++) {
                for (let dz = -r; dz <= r; dz++) {
                    const dist = Math.hypot(dx, dz)
                    if (dist > r + 0.2) continue
                    const top = dist < 0.6 ? 1 : 0
                    for (let y = -1; y <= top; y++) {
                        put(dx, y, dz, rng() < 0.7 ? BLOCK.basalt : BLOCK.stratastone)
                    }
                }
            }
            break
        }
        case 'void_obelisk': {
            // Stark ancient monolith of abyssal_slate & deepstone with pale_shale collar bands.
            const h = 7 + Math.floor(rng() * 5)
            const ringY = Math.floor(h * 0.55)
            for (let y = -1; y <= h; y++) {
                const mat = y === ringY || y === h ? BLOCK.pale_shale
                    : y < 2 ? BLOCK.deepstone : BLOCK.abyssal_slate
                put(0, y, 0, mat)
                if (y <= 1) {
                    put(1, y, 0, BLOCK.deepstone)
                    put(-1, y, 0, BLOCK.deepstone)
                    put(0, y, 1, BLOCK.deepstone)
                    put(0, y, -1, BLOCK.deepstone)
                }
            }
            // Stepped collar around the obelisk shaft.
            put(1, ringY, 0, BLOCK.pale_shale)
            put(-1, ringY, 0, BLOCK.pale_shale)
            put(0, ringY, 1, BLOCK.pale_shale)
            put(0, ringY, -1, BLOCK.pale_shale)
            break
        }
        case 'void_cairn': {
            // Small weathered deepstone + pale_shale marker cairn.
            const h = 2 + Math.floor(rng() * 3)
            for (let dx = -1; dx <= 1; dx++) {
                for (let dz = -1; dz <= 1; dz++) {
                    if (Math.abs(dx) + Math.abs(dz) <= 1) put(dx, -1, dz, BLOCK.deepstone)
                }
            }
            for (let y = 0; y <= h; y++) {
                put(0, y, 0, y === h ? BLOCK.pale_shale : BLOCK.abyssal_slate)
            }
            break
        }
        case 'valley_cluster': {
            // Small alien spore/shrub cluster (low lumora_wood stub + bright lumora_leaves cap).
            const h = 1 + Math.floor(rng() * 2)
            for (let y = 0; y < h; y++) put(0, y, 0, BLOCK.lumora_wood)
            for (let dx = -1; dx <= 1; dx++) {
                for (let dz = -1; dz <= 1; dz++) {
                    if (Math.abs(dx) + Math.abs(dz) <= 1 || rng() < 0.35) {
                        put(dx, h, dz, BLOCK.lumora_leaves)
                    }
                }
            }
            if (rng() < 0.6) put(0, h + 1, 0, BLOCK.lumora_leaves)
            break
        }
    }
    return out
}

/**
 * Generates deterministic small landmarks and ground features tailored to each
 * alien biome (Crimson Wastes, Void Highlands, and Luminous Valley).
 */
export function createBiomeFeatures(seed: number, columnAt: FeatureColumnLookup, maxY: number) {
    const cache = new Map<string, Feature | null>()

    function featureAtCell(cx: number, cz: number): Feature | null {
        const key = `${cx},${cz}`
        const cached = cache.get(key)
        if (cached !== undefined) return cached

        let feature: Feature | null = null
        const x = cx * CELL_SIZE + MARGIN + Math.floor(hash01(seed, cx, cz, 0x41a7) * CELL_SPAN)
        const z = cz * CELL_SIZE + MARGIN + Math.floor(hash01(seed, cx, cz, 0x72b3) * CELL_SPAN)
        const col = columnAt(x, z)
        const roll = hash01(seed, cx, cz, 0x91c5)
        const shapeRoll = hash01(seed, cx, cz, 0x55d1)
        const baseY = col.height + 1

        if (baseY + MAX_HEIGHT <= maxY + 1) {
            let kind: FeatureKind | null = null
            if (col.biome.surface === BLOCK.crimson_sand && roll < 0.55) {
                kind = shapeRoll < 0.42 ? 'crimson_hoodoo' : 'crimson_rock'
            } else if (col.biome.surface === BLOCK.voidstone && roll < 0.50) {
                kind = shapeRoll < 0.38 ? 'void_obelisk' : 'void_cairn'
            } else if (col.biome.surface === BLOCK.luminous_grass && roll < 0.24) {
                kind = 'valley_cluster'
            }
            if (kind) {
                feature = { x, z, baseY, kind, rngSeed: hashInt(seed, cx, cz, 0x2f6b) }
            }
        }

        if (cache.size >= 1024) {
            const oldest = cache.keys().next().value
            if (oldest !== undefined) cache.delete(oldest)
        }
        cache.set(key, feature)
        return feature
    }

    function featuresInChunk(x: number, y: number, z: number, size: number): Feature[] {
        const last = CELL_SIZE - 1 - MARGIN
        const maxX = x + size - 1
        const maxYInChunk = y + size - 1
        const maxZ = z + size - 1
        const minCx = Math.ceil((x - MAX_REACH - last) / CELL_SIZE)
        const maxCx = Math.floor((maxX + MAX_REACH - MARGIN) / CELL_SIZE)
        const minCz = Math.ceil((z - MAX_REACH - last) / CELL_SIZE)
        const maxCz = Math.floor((maxZ + MAX_REACH - MARGIN) / CELL_SIZE)
        const found: Feature[] = []
        for (let cx = minCx; cx <= maxCx; cx++) for (let cz = minCz; cz <= maxCz; cz++) {
            const f = featureAtCell(cx, cz)
            if (!f) continue
            if (f.baseY - 1 > maxYInChunk || f.baseY + MAX_HEIGHT < y) continue
            if (f.x + MAX_REACH < x || f.x - MAX_REACH > maxX) continue
            if (f.z + MAX_REACH < z || f.z - MAX_REACH > maxZ) continue
            found.push(f)
        }
        return found
    }

    function stampChunk(voxels: Uint16Array, x0: number, y0: number, z0: number, size: number, features: Feature[]): boolean {
        const maxX = x0 + size - 1
        const maxY = y0 + size - 1
        const maxZ = z0 + size - 1
        let placed = false
        for (const feature of features) {
            const blocks = buildFeatureBlocks(feature)
            for (let i = 0; i < blocks.length; i++) {
                const [dx, dy, dz, block] = blocks[i]
                const wx = feature.x + dx
                if (wx < x0 || wx > maxX) continue
                const wy = feature.baseY + dy
                if (wy < y0 || wy > maxY) continue
                const wz = feature.z + dz
                if (wz < z0 || wz > maxZ) continue
                const index = ((wx - x0) * size + wy - y0) * size + wz - z0
                if (voxels[index] !== AIR) continue
                voxels[index] = block
                placed = true
            }
        }
        return placed
    }

    return { featuresInChunk, stampChunk }
}
