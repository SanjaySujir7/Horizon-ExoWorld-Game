import { createNoise2D, type NoiseFunction2D } from 'simplex-noise'
import { BLOCK } from './blocks'
import { biomes, strata, terrain as cfg } from './terrainConfig'
import { createLumoraTrees } from './objects/lumoraTree'
import { createBiomeFeatures } from './objects/biomeFeatures'
import type { ChunkFill } from './worldgen'

function field(seed: number, salt: number): NoiseFunction2D {
    let state = seed ^ salt
    const random = () => {
        state = (state + 0x9e3779b9) | 0
        let n = Math.imul(state ^ (state >>> 16), 0x21f0aaad)
        n = Math.imul(n ^ (n >>> 15), 0x735a2d97)
        return ((n ^ (n >>> 15)) >>> 0) / 4294967296
    }
    const noise = createNoise2D(random)
    // Simplex always crosses zero at its origin; offset it independently per field.
    const ox = random() * 1024, oz = random() * 1024
    return (x, z) => noise(x + ox, z + oz)
}

function fbm(noise: NoiseFunction2D, x: number, z: number, scale: number, gain: number): number {
    x /= scale
    z /= scale
    return (noise(x, z) + gain * noise(x * 2, z * 2) + gain * gain * noise(x * 4, z * 4)) /
        (1 + gain + gain * gain)
}

function smooth(edge: number, value: number): number {
    const t = Math.max(0, Math.min(1, (value - edge + cfg.blendWidth) / (2 * cfg.blendWidth)))
    return t * t * (3 - 2 * t)
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t

// Rare, deterministic asteroid impact craters scattered across the planet.
const CRATER_CELL = 480
const CRATER_CHANCE = 0.22
const CRATER_MIN_R = 14
const CRATER_MAX_R = 36
const CRATER_RIM_MULT = 1.38

function craterHash(seed: number, cx: number, cz: number, salt: number): number {
    let h = Math.imul(cx, 374761393) + Math.imul(cz, 668265263) + Math.imul(seed ^ salt, 1442695041)
    h = Math.imul(h ^ (h >>> 13), 1274126177)
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

export function createAlienTerrain(seed: number, biomeScale = cfg.biomeScale, withLumoraTrees = false) {
    const continent = field(seed, 1), erosion = field(seed, 2), detail = field(seed, 3)
    const region = field(seed, 4), ridge = field(seed, 5), warp = field(seed, 6)
    const geology = field(seed, 7), formation = field(seed, 8), thickness = field(seed, 9)

    function craterAt(x: number, z: number): { delta: number; scorch: number } {
        const cx = Math.floor(x / CRATER_CELL)
        const cz = Math.floor(z / CRATER_CELL)
        let delta = 0
        let scorch = 0
        // Check only the current cell and immediate neighbors that can reach across edges.
        for (let dx = -1; dx <= 1; dx++) {
            for (let dz = -1; dz <= 1; dz++) {
                const ncx = cx + dx
                const ncz = cz + dz
                if (craterHash(seed, ncx, ncz, 0x51c7) >= CRATER_CHANCE) continue
                const r = CRATER_MIN_R + craterHash(seed, ncx, ncz, 0x2f83) * (CRATER_MAX_R - CRATER_MIN_R)
                const pad = r * CRATER_RIM_MULT + 6
                const span = Math.max(1, CRATER_CELL - pad * 2)
                const ox = ncx * CRATER_CELL + pad + craterHash(seed, ncx, ncz, 0x71a9) * span
                const oz = ncz * CRATER_CELL + pad + craterHash(seed, ncx, ncz, 0x9b31) * span
                const dist = Math.hypot(x - ox, z - oz)
                const rimOuter = r * CRATER_RIM_MULT
                if (dist > rimOuter) continue

                const depth = r * 0.34
                // Slight organic irregularity so rims aren't perfect circles.
                const t = dist / r
                if (t < 1) {
                    const bowl = 1 - t * t
                    delta -= depth * bowl
                    scorch = Math.max(scorch, 1 - t)
                } else {
                    const rt = (t - 1) / (CRATER_RIM_MULT - 1)
                    const rim = (1 - rt) * (1 - rt)
                    delta += depth * 0.26 * rim
                    scorch = Math.max(scorch, rim * 0.35)
                }
            }
        }
        return { delta, scorch }
    }

    function sample(x: number, z: number) {
        const wx = x + cfg.warpAmplitude * warp(x / cfg.warpScale, z / cfg.warpScale)
        const wz = z + cfg.warpAmplitude * warp(x / cfg.warpScale + 17, z / cfg.warpScale)
        // Secondary low-frequency warp on the biome zone creates organic, irregular
        // biome lengths so every valley, mesa, and highland stretches unpredictably.
        const zoneWarpX = wx + 520 * warp(x / 1800 + 31, z / 1800 - 19)
        const zoneWarpZ = wz + 520 * warp(x / 1800 - 23, z / 1800 + 41)
        const zone = fbm(region, zoneWarpX, zoneWarpZ, biomeScale, cfg.biomeGain)
        const base = cfg.referenceY + cfg.continentAmplitude * fbm(continent, wx, wz, cfg.continentScale, cfg.continentGain)
        const relief = 0.72 + 0.38 * erosion(wx / cfg.erosionScale, wz / cfg.erosionScale)
        let elevation = 0
        let remainingWeight = 1
        for (let i = 0; i < biomes.length; i++) {
            const biome = biomes[i]
            const nextWeight = i + 1 < biomes.length ? smooth(biomes[i + 1].from, zone) : 0
            const weight = remainingWeight - nextWeight
            remainingWeight = nextWeight
            if (weight <= 0) continue
            let shape = fbm(detail, wx, wz, biome.wavelength, biome.roughness)
            if (biome.shape === 'ridged') {
                // Void Highlands: sharp jagged crystalline spires and dramatic crests.
                const crest = 1 - Math.abs(ridge(wx / biome.wavelength, wz / biome.wavelength))
                const spire = Math.pow(crest, 2.4)
                shape = spire * 0.92 + shape * biome.roughness * 0.75
            } else if (biome.shape === 'plateau') {
                // Crimson Wastes: flat-topped canyon mesas with stepped terraced edges.
                const raw = Math.max(-0.8, Math.min(0.8, shape * 1.45))
                const terraces = Math.round(raw * 3.0) / 3.0
                shape = mix(raw, terraces, 0.58)
            } else {
                // Luminous Valley: gentle flowing meadows with soft amphitheater basins.
                shape = shape * 0.85 + 0.15 * Math.sin(shape * Math.PI)
            }
            elevation += weight * (biome.elevation + biome.amplitude * relief * shape)
        }
        const crater = craterAt(x, z)
        return { height: base + elevation + crater.delta, crater: crater.scorch, zone,
            contact: geology(x / cfg.geologyScale, z / cfg.geologyScale),
            lens: formation(x / cfg.formationScale, z / cfg.formationScale),
            soil: thickness(x / cfg.thicknessScale, z / cfg.thicknessScale) }
    }
    type Node = ReturnType<typeof sample>
    // One horizontal footprint per cache. Adjacent tiles share global lattice coordinates.
    type Grid = { x: number; z: number; size: number; width: number; nodes: Node[]; columns: ReturnType<typeof column>[] }
    type Lattice = (x: number, z: number, size: number) => Grid
    function createLattice(): Lattice {
        let tile: Grid | undefined
        return (x, z, size) => {
            if (tile && tile.x === x && tile.z === z && tile.size === size) return tile
            const width = Math.ceil(size / cfg.sampleStep) + 1
            const nodes: Node[] = []
            for (let i = 0; i < width; i++) for (let k = 0; k < width; k++) {
                nodes.push(sample(x + i * cfg.sampleStep, z + k * cfg.sampleStep))
            }
            return tile = { x, z, size, width, nodes, columns: [] }
        }
    }
    // Tree placement queries single columns; a separate footprint keeps those
    // samples from evicting the chunk grid reused by fillTerrain across vertical chunks.
    const terrainLattice = createLattice()
    const treeLattice = createLattice()

    function column(grid: Grid, i: number, k: number) {
        const gx = i / cfg.sampleStep, gz = k / cfg.sampleStep
        const index = Math.floor(gx) * grid.width + Math.floor(gz)
        const a = grid.nodes[index], b = grid.nodes[index + grid.width]
        const c = grid.nodes[index + 1], d = grid.nodes[index + grid.width + 1]
        const tx = gx % 1, tz = gz % 1
        function interpolate(v00: number, v10: number, v01: number, v11: number) {
            return mix(mix(v00, v10, tx), mix(v01, v11, tx), tz)
        }
        const zone = interpolate(a.zone, b.zone, c.zone, d.zone)
        let biome: typeof biomes[number] = biomes[0]
        for (let band = 1; band < biomes.length && zone >= biomes[band].from; band++) biome = biomes[band]
        const crater = interpolate(a.crater, b.crater, c.crater, d.crater)
        return { height: Math.max(cfg.coreTop + 1, Math.min(cfg.maxY, Math.floor(interpolate(a.height, b.height, c.height, d.height)))),
            biome, crater, soil: Math.round(mix(cfg.subsurfaceMin, cfg.subsurfaceMax, (1 + interpolate(a.soil, b.soil, c.soil, d.soil)) / 2)),
            contact: Math.round(cfg.boundaryVariation * interpolate(a.contact, b.contact, c.contact, d.contact)), lens: interpolate(a.lens, b.lens, c.lens, d.lens) }
    }

    function columnAtWith(lattice: Lattice, x: number, z: number) {
        const x0 = Math.floor(x / cfg.sampleStep) * cfg.sampleStep
        const z0 = Math.floor(z / cfg.sampleStep) * cfg.sampleStep
        return column(lattice(x0, z0, cfg.sampleStep), x - x0, z - z0)
    }
    const columnAt = (x: number, z: number) => columnAtWith(terrainLattice, x, z)

    const lumora = withLumoraTrees
        ? createLumoraTrees(seed, (x, z) => columnAtWith(treeLattice, x, z), cfg.maxY)
        : null
    const features = withLumoraTrees
        ? createBiomeFeatures(seed, (x, z) => columnAtWith(treeLattice, x, z), cfg.maxY)
        : null

    function fillTerrain(x: number, y: number, z: number, size: number): ChunkFill {
        if (y > cfg.maxY || y + size <= cfg.minY) return { fill: BLOCK.air, voxels: null }
        const grid = terrainLattice(x, z, size)
        if (grid.nodes.every(n => n.height < y) && y > cfg.coreTop + 1) return { fill: BLOCK.air, voxels: null }
        const top = y + size - 1
        if (y >= strata[0].bottom + cfg.boundaryVariation &&
            grid.nodes.every(n => Math.floor(n.height) - cfg.subsurfaceMax > top) && top < cfg.maxY - cfg.subsurfaceMax) {
            return { fill: BLOCK.exostone, voxels: null }
        }
        let first = -1
        let voxels: Uint16Array | null = null
        for (let i = 0; i < size; i++) for (let k = 0; k < size; k++) {
            const col = grid.columns[i * size + k] ??= column(grid, i, k)
            // Emit material runs from the surface down. Each slice is clipped to
            // this chunk, so a tall solid column needs only one material decision.
            let cursor = top
            function downTo(bottom: number, block: number) {
                const end = Math.max(y, bottom)
                if (cursor < end) return
                if (first === -1) first = block
                if (first !== block && !voxels) voxels = new Uint16Array(size ** 3).fill(first)
                if (voxels && block !== first) {
                    let index = (i * size + end - y) * size + k
                    for (let level = end; level <= cursor; level++, index += size) voxels[index] = block
                }
                cursor = end - 1
            }
            downTo(col.height + 1, BLOCK.air)
            const surfaceBlock = col.crater > 0.42
                ? BLOCK.basalt
                : col.crater > 0.24
                    ? BLOCK.regolith
                    : col.biome.surface
            downTo(col.height, surfaceBlock)
            const subBlock = col.crater > 0.42 ? BLOCK.exostone : col.biome.subsurface
            downTo(Math.max(cfg.coreTop + 1, col.height - col.soil), subBlock)
            for (const layer of strata) {
                if (cursor < y || cursor <= cfg.coreTop) break
                const bottom = Math.max(cfg.coreTop + 1, layer.bottom + col.contact)
                if (layer.lens && col.lens * layer.lens.polarity > cfg.formationThreshold) {
                    downTo(bottom + cfg.lensThickness, layer.block)
                    downTo(bottom, layer.lens.block)
                } else {
                    downTo(bottom, layer.block)
                }
            }
            downTo(cfg.coreTop + 1, BLOCK.abyssal_slate)
            downTo(cfg.minY, BLOCK.corestone)
            downTo(y, BLOCK.air)
        }
        return { fill: voxels ? -1 : first, voxels }
    }

    function fillChunk(x: number, y: number, z: number, size: number): ChunkFill {
        const terrain = fillTerrain(x, y, z, size)
        let voxels = terrain.voxels
        let changed = false

        if (lumora) {
            const trees = lumora.treesInChunk(x, y, z, size)
            if (trees.length) {
                if (!voxels) voxels = new Uint16Array(size ** 3).fill(terrain.fill)
                if (lumora.stampChunk(voxels, x, y, z, size, trees)) changed = true
            }
        }
        if (features) {
            const found = features.featuresInChunk(x, y, z, size)
            if (found.length) {
                if (!voxels) voxels = new Uint16Array(size ** 3).fill(terrain.fill)
                if (features.stampChunk(voxels, x, y, z, size, found)) changed = true
            }
        }
        return changed && voxels ? { fill: -1, voxels } : terrain
    }
    return {
        heightAt: (x: number, z: number) => columnAt(x, z).height,
        surfaceAt: (x: number, z: number) => columnAt(x, z).biome.surface,
        hasTreeAt: (x: number, z: number) => lumora?.hasTreeAt(x, z) ?? false,
        fillChunk,
    }
}

