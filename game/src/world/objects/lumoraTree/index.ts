import { AIR } from '../../blocks'
import { LUMORA_TREE as cfg } from './config'
import {
    buildTreeStructure,
    TREE_PACKING,
    type ColumnLookup,
    type LumoraTree,
    type TreeStructure,
} from './structure'

export type { LumoraTree, TreeColumn } from './structure'

const TREE_CACHE_LIMIT = 512
// Structures are large; a handful is enough for the chunks a worker meshes at once.
const STRUCTURE_CACHE_LIMIT = 8
const CELL_SPAN = cfg.cellSize - 2 * cfg.margin
const SPAWN_CLEARANCE = 5

function hashInt(seed: number, x: number, z: number, salt: number): number {
    let h = Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(seed ^ salt, 1442695041)
    h = Math.imul(h ^ (h >>> 13), 1274126177)
    return (h ^ (h >>> 16)) >>> 0
}

const hash01 = (seed: number, x: number, z: number, salt: number) =>
    hashInt(seed, x, z, salt) / 4294967296

type IndexedTreeStructure = {
    chunkSize: number
    buckets: Map<string, number[]>
}

/** Generates ancient Lumora Trees deterministically so they can cross chunk boundaries. */
export function createLumoraTrees(seed: number, columnAt: ColumnLookup, maxY: number) {
    const treeCache = new Map<string, LumoraTree | null>()
    const structureCache = new Map<LumoraTree, IndexedTreeStructure>()

    function treeAtCell(cx: number, cz: number): LumoraTree | null {
        const key = `${cx},${cz}`
        const cached = treeCache.get(key)
        if (cached !== undefined) return cached
        let tree: LumoraTree | null = null
        if (hash01(seed, cx, cz, 0x1a2b) < cfg.density) {
            const x = cx * cfg.cellSize + cfg.margin + Math.floor(hash01(seed, cx, cz, 0x3c4d) * CELL_SPAN)
            const z = cz * cfg.cellSize + cfg.margin + Math.floor(hash01(seed, cx, cz, 0x5e6f) * CELL_SPAN)
            const column = columnAt(x, z)
            if (column.biome.surface === cfg.ground) {
                const baseY = column.height + 1
                if (baseY + cfg.maxHeight <= maxY + 1) {
                    tree = { x, z, baseY, rngSeed: hashInt(seed, cx, cz, 0x6c8e) }
                }
            }
        }
        if (treeCache.size >= TREE_CACHE_LIMIT) {
            const oldest = treeCache.keys().next().value
            if (oldest !== undefined) treeCache.delete(oldest)
        }
        treeCache.set(key, tree)
        return tree
    }

    function indexStructureByChunk(tree: LumoraTree, structure: TreeStructure, size: number): IndexedTreeStructure {
        const { bias, offsetMask } = TREE_PACKING
        const buckets = new Map<string, number[]>()
        const packedBlocks = structure.blocks
        for (let i = 0; i < packedBlocks.length; i++) {
            const packed = packedBlocks[i]
            const key = packed & offsetMask
            const rest = key >> 7
            const dx = (rest >> 7) - bias
            const dz = (rest & 0x7f) - bias
            const dy = (key & 0x7f) - bias
            const ox = Math.floor((tree.x + dx) / size) * size
            const oy = Math.floor((tree.baseY + dy) / size) * size
            const oz = Math.floor((tree.z + dz) / size) * size
            const chunkKey = `${ox},${oy},${oz}`
            let list = buckets.get(chunkKey)
            if (!list) {
                list = []
                buckets.set(chunkKey, list)
            }
            list.push(packed)
        }
        return { chunkSize: size, buckets }
    }

    function structureFor(tree: LumoraTree, size: number): IndexedTreeStructure {
        const cached = structureCache.get(tree)
        if (cached && cached.chunkSize === size) {
            // Refresh recency so trees shared by nearby vertical chunks stay warm.
            structureCache.delete(tree)
            structureCache.set(tree, cached)
            return cached
        }
        const indexed = indexStructureByChunk(tree, buildTreeStructure(tree, columnAt), size)
        if (structureCache.size >= STRUCTURE_CACHE_LIMIT) {
            const oldest = structureCache.keys().next().value
            if (oldest !== undefined) structureCache.delete(oldest)
        }
        structureCache.set(tree, indexed)
        return indexed
    }

    function treesInChunk(x: number, y: number, z: number, size: number): LumoraTree[] {
        const reach = cfg.maxReach
        const last = cfg.cellSize - 1 - cfg.margin
        const maxX = x + size - 1
        const maxYInChunk = y + size - 1
        const maxZ = z + size - 1
        const minCx = Math.ceil((x - reach - last) / cfg.cellSize)
        const maxCx = Math.floor((maxX + reach - cfg.margin) / cfg.cellSize)
        const minCz = Math.ceil((z - reach - last) / cfg.cellSize)
        const maxCz = Math.floor((maxZ + reach - cfg.margin) / cfg.cellSize)
        const trees: LumoraTree[] = []
        for (let cx = minCx; cx <= maxCx; cx++) for (let cz = minCz; cz <= maxCz; cz++) {
            const tree = treeAtCell(cx, cz)
            if (!tree) continue
            if (tree.baseY - cfg.maxRootDepth > maxYInChunk) continue
            if (tree.baseY + cfg.maxHeight < y) continue
            if (tree.x + reach < x || tree.x - reach > maxX) continue
            if (tree.z + reach < z || tree.z - reach > maxZ) continue
            trees.push(tree)
        }
        return trees
    }

    function stampChunk(voxels: Uint16Array, x0: number, y0: number, z0: number, size: number, trees: LumoraTree[]): boolean {
        const chunkKey = `${x0},${y0},${z0}`
        const { bias, leafShift, offsetMask } = TREE_PACKING
        let placed = false
        for (const tree of trees) {
            const packedBlocks = structureFor(tree, size).buckets.get(chunkKey)
            if (!packedBlocks) continue
            for (let i = 0; i < packedBlocks.length; i++) {
                const packed = packedBlocks[i]
                const key = packed & offsetMask
                const rest = key >> 7
                const dx = (rest >> 7) - bias
                const dz = (rest & 0x7f) - bias
                const dy = (key & 0x7f) - bias
                const index = ((tree.x + dx - x0) * size + tree.baseY + dy - y0) * size + tree.z + dz - z0
                if (voxels[index] !== AIR) continue
                voxels[index] = packed >>> leafShift
                placed = true
            }
        }
        return placed
    }

    /** True when a huge trunk or root plate occupies space near this column. */
    function hasTreeAt(x: number, z: number): boolean {
        const reach = SPAWN_CLEARANCE
        const last = cfg.cellSize - 1 - cfg.margin
        const minCx = Math.ceil((x - reach - last) / cfg.cellSize)
        const maxCx = Math.floor((x + reach - cfg.margin) / cfg.cellSize)
        const minCz = Math.ceil((z - reach - last) / cfg.cellSize)
        const maxCz = Math.floor((z + reach - cfg.margin) / cfg.cellSize)
        for (let cx = minCx; cx <= maxCx; cx++) for (let cz = minCz; cz <= maxCz; cz++) {
            const tree = treeAtCell(cx, cz)
            if (tree && Math.abs(tree.x - x) <= reach && Math.abs(tree.z - z) <= reach) return true
        }
        return false
    }

    return { treesInChunk, stampChunk, hasTreeAt }
}
