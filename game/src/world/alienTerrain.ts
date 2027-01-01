import { createNoise2D, type NoiseFunction2D } from 'simplex-noise'
import { BLOCK } from './blocks'
import { biomes, strata, terrain as cfg } from './terrainConfig'
import { createLumoraTrees } from './objects/lumoraTree'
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

// Fast deterministic integer hash for scattering biome grass tufts.
function scatterHash(seed: number, x: number, z: number): number {
    let h = Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(seed, 1442695041)
    h = Math.imul(h ^ (h >>> 13), 1274126177)
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

const LUMINOUS_GRASS_DENSITY = 0.10

export function createAlienTerrain(seed: number, biomeScale = cfg.biomeScale, withLumoraTrees = false) {
    const continent = field(seed, 1), erosion = field(seed, 2), detail = field(seed, 3)
    const region = field(seed, 4), ridge = field(seed, 5), warp = field(seed, 6)
    const geology = field(seed, 7), formation = field(seed, 8), thickness = field(seed, 9)

    function sample(x: number, z: number) {
        const wx = x + cfg.warpAmplitude * warp(x / cfg.warpScale, z / cfg.warpScale)
        const wz = z + cfg.warpAmplitude * warp(x / cfg.warpScale + 17, z / cfg.warpScale)
        const zone = fbm(region, wx, wz, biomeScale, cfg.biomeGain)
        const base = cfg.referenceY + cfg.continentAmplitude * fbm(continent, wx, wz, cfg.continentScale, cfg.continentGain)
        const relief = 0.75 + 0.25 * erosion(wx / cfg.erosionScale, wz / cfg.erosionScale)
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
                const crest = 1 - Math.abs(ridge(wx / biome.wavelength, wz / biome.wavelength))
                shape = crest * crest + shape * biome.roughness
            } else if (biome.shape === 'plateau') {
                shape = Math.min(0.45, shape * 1.6)
            }
            elevation += weight * (biome.elevation + biome.amplitude * relief * shape)
        }
        return { height: base + elevation, zone, contact: geology(x / cfg.geologyScale, z / cfg.geologyScale),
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
        return { height: Math.max(cfg.coreTop + 1, Math.min(cfg.maxY, Math.floor(interpolate(a.height, b.height, c.height, d.height)))),
            biome, soil: Math.round(mix(cfg.subsurfaceMin, cfg.subsurfaceMax, (1 + interpolate(a.soil, b.soil, c.soil, d.soil)) / 2)),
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

    function fillTerrain(x: number, y: number, z: number, size: number): ChunkFill {
        if (y > cfg.maxY || y + size <= cfg.minY) return { fill: BLOCK.air, voxels: null }
        const grid = terrainLattice(x, z, size)
        if (grid.nodes.every(n => n.height + 1 < y) && y > cfg.coreTop + 1) return { fill: BLOCK.air, voxels: null }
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
            downTo(col.height, col.biome.surface)
            downTo(Math.max(cfg.coreTop + 1, col.height - col.soil), col.biome.subsurface)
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

        // Stamp trees first so trunks/roots win over decorative grass tufts.
        if (lumora) {
            const trees = lumora.treesInChunk(x, y, z, size)
            if (trees.length) {
                if (!voxels) voxels = new Uint16Array(size ** 3).fill(terrain.fill)
                if (lumora.stampChunk(voxels, x, y, z, size, trees)) changed = true
            }
        }

        // Scatter alien grass tufts deterministically from the world seed,
        // strictly on Luminous Valley ground (luminous_grass).
        if (y <= cfg.maxY && y + size > cfg.coreTop + 1) {
            const grid = terrainLattice(x, z, size)
            const top = y + size - 1
            for (let i = 0; i < size; i++) for (let k = 0; k < size; k++) {
                const col = grid.columns[i * size + k] ??= column(grid, i, k)
                if (col.biome.surface !== BLOCK.luminous_grass) continue
                const grassY = col.height + 1
                if (grassY < y || grassY > top) continue
                if (scatterHash(seed, x + i, z + k) >= LUMINOUS_GRASS_DENSITY) continue
                if (!voxels) voxels = new Uint16Array(size ** 3).fill(terrain.fill)
                const index = (i * size + grassY - y) * size + k
                if (voxels[index] !== BLOCK.air) continue
                // Guard against placing tufts on anything other than luminous_grass.
                if (grassY - 1 >= y && voxels[index - size] !== BLOCK.luminous_grass) continue
                voxels[index] = BLOCK.luminous_tuft
                changed = true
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

