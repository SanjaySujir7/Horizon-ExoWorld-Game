import { AIR } from '../../blocks'
import { LUMORA_TREE as cfg } from './config'

export type LumoraTree = { x: number; z: number; baseY: number; trunk: number }
type TreeColumn = { height: number; biome: { surface: number } }

// Bounded so workers keep memory in check while retaining the visible region.
const CACHE_LIMIT = 2048
const CELL_SPAN = cfg.cellSize - 2 * cfg.margin
const TRUNK_SPREAD = cfg.maxTrunk - cfg.minTrunk + 1

function hash(seed: number, x: number, z: number, salt: number): number {
    let h = Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(seed ^ salt, 1442695041)
    h = Math.imul(h ^ (h >>> 13), 1274126177)
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/** Generates Lumora Trees deterministically so they can cross chunk boundaries. */
export function createLumoraTrees(seed: number, columnAt: (x: number, z: number) => TreeColumn, maxY: number) {
    const cache = new Map<string, LumoraTree | null>()

    function treeAtCell(cx: number, cz: number): LumoraTree | null {
        const key = `${cx},${cz}`
        const cached = cache.get(key)
        if (cached !== undefined) return cached
        let tree: LumoraTree | null = null
        if (hash(seed, cx, cz, 0x1a2b) < cfg.density) {
            const x = cx * cfg.cellSize + cfg.margin + Math.floor(hash(seed, cx, cz, 0x3c4d) * CELL_SPAN)
            const z = cz * cfg.cellSize + cfg.margin + Math.floor(hash(seed, cx, cz, 0x5e6f) * CELL_SPAN)
            const column = columnAt(x, z)
            if (column.biome.surface === cfg.ground) {
                const baseY = column.height + 1
                const trunk = cfg.minTrunk + Math.floor(hash(seed, cx, cz, 0x7081) * TRUNK_SPREAD)
                // The extra two blocks are the top canopy layer.
                if (baseY + trunk + 1 <= maxY) tree = { x, z, baseY, trunk }
            }
        }
        if (cache.size >= CACHE_LIMIT) {
            const oldest = cache.keys().next().value
            if (oldest !== undefined) cache.delete(oldest)
        }
        cache.set(key, tree)
        return tree
    }

    function treesInChunk(x: number, y: number, z: number, size: number): LumoraTree[] {
        const r = cfg.canopyRadius
        const last = cfg.cellSize - 1 - cfg.margin
        const maxX = x + size - 1
        const maxYInChunk = y + size - 1
        const maxZ = z + size - 1
        const minCx = Math.ceil((x - r - last) / cfg.cellSize)
        const maxCx = Math.floor((maxX + r - cfg.margin) / cfg.cellSize)
        const minCz = Math.ceil((z - r - last) / cfg.cellSize)
        const maxCz = Math.floor((maxZ + r - cfg.margin) / cfg.cellSize)
        const trees: LumoraTree[] = []
        for (let cx = minCx; cx <= maxCx; cx++) for (let cz = minCz; cz <= maxCz; cz++) {
            const tree = treeAtCell(cx, cz)
            if (!tree) continue
            const top = tree.baseY + tree.trunk + 1
            if (tree.baseY > maxYInChunk || top < y) continue
            if (tree.x + r < x || tree.x - r > maxX) continue
            if (tree.z + r < z || tree.z - r > maxZ) continue
            trees.push(tree)
        }
        return trees
    }

    function stampChunk(voxels: Uint16Array, x0: number, y0: number, z0: number, size: number, trees: LumoraTree[]): boolean {
        const maxX = x0 + size - 1
        const maxY = y0 + size - 1
        const maxZ = z0 + size - 1
        let placed = false
        function put(x: number, y: number, z: number, block: number): void {
            if (x < x0 || x > maxX || y < y0 || y > maxY || z < z0 || z > maxZ) return
            const index = ((x - x0) * size + y - y0) * size + z - z0
            if (voxels[index] !== AIR) return
            voxels[index] = block
            placed = true
        }
        for (const tree of trees) {
            for (let dy = 0; dy < tree.trunk; dy++) put(tree.x, tree.baseY + dy, tree.z, cfg.trunk)
            const top = tree.baseY + tree.trunk - 1
            for (let dy = -1; dy <= 1; dy++) {
                const radius = dy === 1 ? 1 : cfg.canopyRadius
                for (let dx = -radius; dx <= radius; dx++) for (let dz = -radius; dz <= radius; dz++) {
                    if (radius === cfg.canopyRadius && Math.abs(dx) === radius && Math.abs(dz) === radius) continue
                    put(tree.x + dx, top + dy, tree.z + dz, cfg.leaves)
                }
            }
            put(tree.x, top + 2, tree.z, cfg.leaves)
        }
        return placed
    }

    function hasTreeAt(x: number, z: number): boolean {
        const tree = treeAtCell(Math.floor(x / cfg.cellSize), Math.floor(z / cfg.cellSize))
        return tree !== null && tree.x === x && tree.z === z
    }

    return { treesInChunk, stampChunk, hasTreeAt }
}
