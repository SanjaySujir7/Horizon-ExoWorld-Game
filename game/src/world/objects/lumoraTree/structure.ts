import { LUMORA_TREE as cfg } from './config'

export type TreeColumn = { height: number; biome: { surface: number } }
export type ColumnLookup = (x: number, z: number) => TreeColumn

export type TreeStructure = { blocks: Uint32Array }

export type LumoraTree = {
    x: number
    z: number
    baseY: number
    /** Per-tree random seed; every tree grows a unique shape. */
    rngSeed: number
}

type Point = { x: number; y: number; z: number }
type Stem = {
    p0: Point
    p1: Point
    p2: Point
    p3: Point
    r0: number
    r1: number
}
type CrownSpec = {
    lenMin: number
    lenMax: number
    upMin: number
    upMax: number
    clumpMin: number
    clumpMax: number
    /** Maximum sideways curl as a fraction of branch length. */
    curl: number
    secondaryMin: number
    secondaryMax: number
    tertiaryChance: number
    aerialRoots: boolean
    leaderMin: number
    leaderMax: number
    leaderLenMin: number
    leaderLenMax: number
    leaderUpMin: number
    leaderUpMax: number
    leaderClumpMin: number
    leaderClumpMax: number
}

const TAU = Math.PI * 2
const GOLDEN_ANGLE = 2.399963229728653
const BIAS = 64
const LEAF_SHIFT = 21
const OFFSET_MASK = 0x1fffff
const WOOD = cfg.trunk
const LEAVES = cfg.leaves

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

const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const rand = (rng: () => number, min: number, max: number) => min + (max - min) * rng()
const pickInt = (rng: () => number, min: number, max: number) => Math.floor(rand(rng, min, max + 1))

/** Stable per-block noise used to fray leaf clouds without touching branch order. */
function blockNoise(x: number, y: number, z: number, seed: number): number {
    let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ Math.imul(z, 0x9e3779b1) ^ seed
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b)
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

function createStem(p0: Point, p1: Point, p2: Point, p3: Point, r0: number, r1: number): Stem {
    return { p0, p1, p2, p3, r0, r1 }
}

function stemPoint(stem: Stem, t: number): Point {
    const u = 1 - t
    const a = u * u * u
    const b = 3 * u * u * t
    const c = 3 * u * t * t
    const d = t * t * t
    return {
        x: a * stem.p0.x + b * stem.p1.x + c * stem.p2.x + d * stem.p3.x,
        y: a * stem.p0.y + b * stem.p1.y + c * stem.p2.y + d * stem.p3.y,
        z: a * stem.p0.z + b * stem.p1.z + c * stem.p2.z + d * stem.p3.z,
    }
}

const stemRadius = (stem: Stem, t: number) => lerp(stem.r0, stem.r1, t)

/**
 * Builds the full block layout for one ancient Lumora Tree in tree-relative
 * coordinates. The map deduplicates overlapping limbs and lets wood replace
 * leaves, so branches always remain visible through the canopy.
 */
export function buildTreeStructure(tree: LumoraTree, columnAt: ColumnLookup): TreeStructure {
    const rng = makeRng(tree.rngSeed)
    const blocks = new Map<number, number>()

    function put(dx: number, dy: number, dz: number, block: number): void {
        const x = Math.round(dx)
        const y = Math.round(dy)
        const z = Math.round(dz)
        if (Math.abs(x) > cfg.maxReach || Math.abs(z) > cfg.maxReach) return
        if (y > cfg.maxHeight || y < -cfg.maxRootDepth) return
        const key = ((x + BIAS) << 14) | ((z + BIAS) << 7) | (y + BIAS)
        if (block === LEAVES) {
            if (!blocks.has(key)) blocks.set(key, LEAVES)
        } else {
            blocks.set(key, WOOD)
        }
    }

    function drawSphere(cx: number, cy: number, cz: number, radius: number, block: number): void {
        const r = Math.max(0.45, radius)
        const ir = Math.ceil(r)
        const x0 = Math.round(cx)
        const y0 = Math.round(cy)
        const z0 = Math.round(cz)
        const limit = r * r + 0.25
        for (let dx = -ir; dx <= ir; dx++) {
            const dx2 = dx * dx
            if (dx2 > limit) continue
            for (let dy = -ir; dy <= ir; dy++) {
                const dxy = dx2 + dy * dy
                if (dxy > limit) continue
                for (let dz = -ir; dz <= ir; dz++) {
                    if (dxy + dz * dz <= limit) put(x0 + dx, y0 + dy, z0 + dz, block)
                }
            }
        }
    }

    function drawLine(a: Point, b: Point, r0: number, r1: number, block: number): void {
        const distance = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z)
        const steps = Math.max(2, Math.ceil(distance * 1.8))
        for (let i = 0; i <= steps; i++) {
            const t = i / steps
            drawSphere(lerp(a.x, b.x, t), lerp(a.y, b.y, t), lerp(a.z, b.z, t), lerp(r0, r1, t), block)
        }
    }

    function drawStem(stem: Stem, steps: number, flare = 0): void {
        const flareHeight = 0.2
        for (let i = 0; i <= steps; i++) {
            const t = i / steps
            const point = stemPoint(stem, t)
            let radius = stemRadius(stem, t)
            if (flare > 0 && t < flareHeight) {
                const amount = 1 - t / flareHeight
                radius += flare * amount * amount
            }
            drawSphere(point.x, point.y, point.z, radius, WOOD)
        }
    }

    function drawLeafLobe(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, seed: number): void {
        const x0 = Math.round(cx)
        const y0 = Math.round(cy)
        const z0 = Math.round(cz)
        const ix = Math.ceil(rx)
        const iy = Math.ceil(ry)
        const iz = Math.ceil(rz)
        const rx2 = rx * rx, ry2 = ry * ry, rz2 = rz * rz
        for (let dx = -ix; dx <= ix; dx++) {
            const nx = (dx * dx) / rx2
            if (nx > 1) continue
            for (let dy = -iy; dy <= iy; dy++) {
                const nxy = nx + (dy * dy) / ry2
                if (nxy > 1) continue
                for (let dz = -iz; dz <= iz; dz++) {
                    const n = nxy + (dz * dz) / rz2
                    if (n > 1) continue
                    // Fray only the outer shell while keeping the core solid.
                    if (n > 0.62) {
                        const keepChance = 0.94 - (n - 0.62) * 0.95
                        if (blockNoise(x0 + dx, y0 + dy, z0 + dz, seed) > keepChance) continue
                    }
                    put(x0 + dx, y0 + dy, z0 + dz, LEAVES)
                }
            }
        }
    }

    function addLeafCanopy(center: Point, scale: number): void {
        const seed = (rng() * 0xffffffff) >>> 0
        const rx = scale * rand(rng, 1.0, 1.3)
        const ry = scale * rand(rng, 0.62, 0.82)
        const rz = scale * rand(rng, 1.0, 1.3)
        drawLeafLobe(center.x, center.y, center.z, rx, ry, rz, seed)

        // A couple of offset lobes break up the silhouette of each crown.
        const satellites = scale > 3.4 ? 2 : 1
        for (let i = 0; i < satellites; i++) {
            const angle = rng() * TAU
            const distance = scale * rand(rng, 0.35, 0.72)
            const size = scale * rand(rng, 0.48, 0.72)
            drawLeafLobe(
                center.x + Math.cos(angle) * distance,
                center.y + rand(rng, -0.32, 0.5) * scale,
                center.z + Math.sin(angle) * distance,
                size * rand(rng, 0.95, 1.25),
                size * rand(rng, 0.62, 0.84),
                size * rand(rng, 0.95, 1.25),
                seed ^ (0x9e3779b9 * (i + 1)),
            )
        }

        // Hanging curtains of lumora leaves falling from the underside.
        const strands = pickInt(rng, 0, 2) + (scale > 4 ? 1 : 0)
        for (let i = 0; i < strands; i++) {
            const angle = rng() * TAU
            const distance = Math.sqrt(rng()) * Math.min(rx, rz) * 0.78
            const dx = Math.round(center.x + Math.cos(angle) * distance)
            const dz = Math.round(center.z + Math.sin(angle) * distance)
            const startY = Math.round(center.y - ry * 0.35)
            const length = Math.round(rand(rng, 2, 2.5 + scale * 1.35))
            for (let k = 0; k < length; k++) put(dx, startY - k, dz, LEAVES)
        }
    }

    function addAerialRoot(from: Point, radius: number): void {
        const col = columnAt(tree.x + Math.round(from.x), tree.z + Math.round(from.z))
        if (col.biome.surface !== cfg.ground) return
        const top = Math.round(from.y) - 1
        const groundDy = col.height + 1 - tree.baseY
        const bottom = Math.max(-cfg.maxRootDepth + 1, groundDy)
        if (top - bottom < 3) return
        const endX = from.x + rand(rng, -1.3, 1.3)
        const endZ = from.z + rand(rng, -1.3, 1.3)
        drawLine(
            { x: from.x, y: top, z: from.z },
            { x: endX, y: bottom + 0.2, z: endZ },
            radius, 0.45, WOOD,
        )
        // Flared foot where the aerial root meets the soil.
        drawSphere(endX, bottom + 0.45, endZ, 0.9, WOOD)
    }

    function growBranch(parent: Stem, anchorT: number, angle: number, depth: number, spec: CrownSpec): void {
        const start = stemPoint(parent, anchorT)
        const parentRadius = stemRadius(parent, anchorT)
        const sizeScale = depth === 0 ? 1 : depth === 1 ? 0.62 : 0.45
        const len = rand(rng, spec.lenMin, spec.lenMax) * sizeScale
        const rise = rand(rng, spec.upMin, spec.upMax) * (depth === 0 ? 1 : depth === 1 ? 0.72 : 0.5)
        const curl = rand(rng, -spec.curl, spec.curl) * len
        const dx = Math.cos(angle)
        const dz = Math.sin(angle)
        const px = -dz
        const pz = dx
        const p1: Point = {
            x: start.x + dx * len * 0.32 + px * curl * 0.12,
            y: start.y + rise * 0.35,
            z: start.z + dz * len * 0.32 + pz * curl * 0.12,
        }
        const p2: Point = {
            x: start.x + dx * len * 0.68 + px * curl * 0.6,
            y: start.y + rise * 0.72,
            z: start.z + dz * len * 0.68 + pz * curl * 0.6,
        }
        const p3: Point = {
            x: start.x + dx * len + px * curl,
            y: start.y + rise,
            z: start.z + dz * len + pz * curl,
        }
        const stem = createStem(
            start, p1, p2, p3,
            Math.max(0.5, parentRadius * (depth === 0 ? 0.62 : 0.52)),
            0.4,
        )
        drawStem(stem, Math.max(6, Math.ceil(len * 1.6)))
        const clumpScale = rand(rng, spec.clumpMin, spec.clumpMax) * (depth === 0 ? 1 : depth === 1 ? 0.78 : 0.6)
        addLeafCanopy(p3, clumpScale)

        if (spec.aerialRoots && depth < 2) {
            const rootCount = depth === 0 ? pickInt(rng, 1, 2) : (rng() < 0.35 ? 1 : 0)
            for (let i = 0; i < rootCount; i++) addAerialRoot(stemPoint(stem, rand(rng, 0.42, 0.8)), rand(rng, 0.5, 0.8))
        }

        if (depth === 0) {
            const secondaries = pickInt(rng, spec.secondaryMin, spec.secondaryMax)
            for (let i = 0; i < secondaries; i++) {
                const side = angle + (rng() < 0.5 ? -1 : 1) * rand(rng, 0.65, 1.3)
                growBranch(stem, rand(rng, 0.36, 0.78), side, 1, spec)
            }
        } else if (depth === 1 && rng() < spec.tertiaryChance) {
            const side = angle + (rng() < 0.5 ? -1 : 1) * rand(rng, 0.65, 1.15)
            growBranch(stem, rand(rng, 0.4, 0.75), side, 2, spec)
        }
    }

    function addLeaders(trunk: Stem, spec: CrownSpec): void {
        const count = pickInt(rng, spec.leaderMin, spec.leaderMax)
        const phase = rng() * TAU
        for (let i = 0; i < count; i++) {
            const anchorT = rand(rng, 0.8, 0.95)
            const start = stemPoint(trunk, anchorT)
            const angle = phase + (i / count) * TAU + rand(rng, -0.35, 0.35)
            const len = rand(rng, spec.leaderLenMin, spec.leaderLenMax)
            const rise = rand(rng, spec.leaderUpMin, spec.leaderUpMax)
            const curl = rand(rng, -0.4, 0.4) * len
            const dx = Math.cos(angle), dz = Math.sin(angle)
            const px = -dz, pz = dx
            const p0 = start
            const p1 = { x: start.x + dx * len * 0.3 + px * curl * 0.2, y: start.y + rise * 0.35, z: start.z + dz * len * 0.3 + pz * curl * 0.2 }
            const p2 = { x: start.x + dx * len * 0.7 + px * curl * 0.65, y: start.y + rise * 0.7, z: start.z + dz * len * 0.7 + pz * curl * 0.65 }
            const p3 = { x: start.x + dx * len + px * curl, y: start.y + rise, z: start.z + dz * len + pz * curl }
            const leader = createStem(p0, p1, p2, p3, Math.max(0.55, stemRadius(trunk, anchorT) * 0.75), 0.42)
            drawStem(leader, Math.max(8, Math.ceil((len + rise) * 1.2)))
            addLeafCanopy(p3, rand(rng, spec.leaderClumpMin, spec.leaderClumpMax))
            if (rng() < 0.55) {
                const side = angle + (rng() < 0.5 ? -1 : 1) * rand(rng, 0.8, 1.4)
                growBranch(leader, rand(rng, 0.35, 0.7), side, 2, spec)
            }
        }
    }

    function addRoots(countMin: number, countMax: number, lenMin: number, lenMax: number, baseRadius: number): void {
        const count = pickInt(rng, countMin, countMax)
        const phase = rng() * TAU
        for (let i = 0; i < count; i++) {
            const angle = phase + (i / count) * TAU + rand(rng, -0.22, 0.22)
            const len = rand(rng, lenMin, lenMax)
            const offset = Math.min(1.1, baseRadius * 0.35)
            const start: Point = {
                x: Math.cos(angle) * offset,
                y: rand(rng, 0.8, 1.8),
                z: Math.sin(angle) * offset,
            }
            const startRadius = Math.max(0.95, baseRadius * rand(rng, 0.38, 0.52))
            const segments = Math.max(3, Math.ceil(len / 1.5))
            const bend = rand(rng, -0.22, 0.22)
            const arch = rand(rng, 0.25, 1.1)
            const path: Point[] = [start]
            let previous = start
            let previousRadius = startRadius
            for (let s = 1; s <= segments; s++) {
                const t = s / segments
                const distance = len * t
                const curve = bend * distance * t
                const px = Math.cos(angle) * distance - Math.sin(angle) * curve
                const pz = Math.sin(angle) * distance + Math.cos(angle) * curve
                const col = columnAt(tree.x + Math.round(px), tree.z + Math.round(pz))
                const groundDy = Math.max(-cfg.maxRootDepth + 1, col.height + 1 - tree.baseY)
                const point: Point = {
                    x: px,
                    y: lerp(start.y, groundDy + 0.25, t) + Math.sin(Math.PI * t) * arch,
                    z: pz,
                }
                const radius = lerp(startRadius, 0.45, t)
                drawLine(previous, point, previousRadius, radius, WOOD)
                previous = point
                previousRadius = radius
                path.push(point)
            }

            // Forked rootlets make the root plate spread wider and look gnarled.
            if (len >= 5 && rng() < 0.55) {
                const base = path[Math.floor(path.length * rand(rng, 0.35, 0.62))]
                const side = angle + (rng() < 0.5 ? -1 : 1) * rand(rng, 0.55, 1.0)
                const rootletLength = rand(rng, 1.8, 3.4)
                let lastPoint = base
                let lastRadius = 0.65
                for (let s = 1; s <= 2; s++) {
                    const t = s / 2
                    const px = base.x + Math.cos(side) * rootletLength * t
                    const pz = base.z + Math.sin(side) * rootletLength * t
                    const col = columnAt(tree.x + Math.round(px), tree.z + Math.round(pz))
                    const groundDy = Math.max(-cfg.maxRootDepth + 1, col.height + 1 - tree.baseY)
                    const point: Point = { x: px, y: lerp(base.y, groundDy + 0.25, t), z: pz }
                    const radius = lerp(0.65, 0.35, t)
                    drawLine(lastPoint, point, lastRadius, radius, WOOD)
                    lastPoint = point
                    lastRadius = radius
                }
            }
        }
    }

    function buildSingleTrunk(archetype: 'elder' | 'spire' | 'banyan' | 'spiral'): void {
        let height: number, baseRadius: number, sway: number, lean: number
        let branchMin: number, branchMax: number, tMin: number, tMax: number
        let rootMin: number, rootMax: number, rootLenMin: number, rootLenMax: number
        let spec: CrownSpec
        switch (archetype) {
            case 'elder':
                height = rand(rng, 17, 23)
                baseRadius = rand(rng, 2.2, 2.9)
                sway = rand(rng, 1.0, 2.6)
                lean = rand(rng, 0.4, 2.2)
                branchMin = 6; branchMax = 8; tMin = 0.34; tMax = 0.82
                rootMin = 6; rootMax = 8; rootLenMin = 4.5; rootLenMax = 8
                spec = {
                    lenMin: 7.2, lenMax: 11, upMin: 2.2, upMax: 4.8, clumpMin: 3.6, clumpMax: 4.8,
                    curl: 0.38, secondaryMin: 1, secondaryMax: 2, tertiaryChance: 0.3, aerialRoots: false,
                    leaderMin: 2, leaderMax: 3, leaderLenMin: 1.8, leaderLenMax: 4.2,
                    leaderUpMin: 4.5, leaderUpMax: 8.5, leaderClumpMin: 3.5, leaderClumpMax: 4.7,
                }
                break
            case 'spire':
                height = rand(rng, 22, 29)
                baseRadius = rand(rng, 1.5, 2.1)
                sway = rand(rng, 0.4, 1.1)
                lean = rand(rng, 0.3, 1.6)
                branchMin = 8; branchMax = 11; tMin = 0.25; tMax = 0.88
                rootMin = 5; rootMax = 6; rootLenMin = 3; rootLenMax = 6
                spec = {
                    lenMin: 5.2, lenMax: 9.2, upMin: 3.5, upMax: 6.8, clumpMin: 2.8, clumpMax: 3.9,
                    curl: 0.28, secondaryMin: 0, secondaryMax: 1, tertiaryChance: 0.12, aerialRoots: false,
                    leaderMin: 1, leaderMax: 2, leaderLenMin: 1.2, leaderLenMax: 2.8,
                    leaderUpMin: 6, leaderUpMax: 10, leaderClumpMin: 2.5, leaderClumpMax: 3.5,
                }
                break
            case 'banyan':
                height = rand(rng, 13, 18)
                baseRadius = rand(rng, 1.7, 2.4)
                sway = rand(rng, 0.8, 2.0)
                lean = rand(rng, 0.4, 2.0)
                branchMin = 6; branchMax = 8; tMin = 0.45; tMax = 0.86
                rootMin = 7; rootMax = 9; rootLenMin = 5; rootLenMax = 9
                spec = {
                    lenMin: 8.8, lenMax: 12.4, upMin: 0.6, upMax: 2.8, clumpMin: 3.7, clumpMax: 4.9,
                    curl: 0.42, secondaryMin: 1, secondaryMax: 2, tertiaryChance: 0.28, aerialRoots: true,
                    leaderMin: 1, leaderMax: 2, leaderLenMin: 1, leaderLenMax: 2.8,
                    leaderUpMin: 3.2, leaderUpMax: 5.5, leaderClumpMin: 3.4, leaderClumpMax: 4.4,
                }
                break
            case 'spiral':
                height = rand(rng, 18, 24)
                baseRadius = rand(rng, 1.7, 2.3)
                sway = rand(rng, 2.4, 3.8)
                lean = rand(rng, 0.3, 1.5)
                branchMin = 7; branchMax = 9; tMin = 0.3; tMax = 0.86
                rootMin = 6; rootMax = 8; rootLenMin = 4; rootLenMax = 7.5
                spec = {
                    lenMin: 7, lenMax: 10.8, upMin: 2.5, upMax: 5.2, clumpMin: 3.3, clumpMax: 4.5,
                    curl: 0.42, secondaryMin: 1, secondaryMax: 2, tertiaryChance: 0.25, aerialRoots: false,
                    leaderMin: 2, leaderMax: 3, leaderLenMin: 1.6, leaderLenMax: 3.8,
                    leaderUpMin: 4.5, leaderUpMax: 8, leaderClumpMin: 3.2, leaderClumpMax: 4.3,
                }
                break
            default:
                throw new Error('Unknown Lumora tree archetype')
        }

        const leanAngle = rng() * TAU
        const swayAngle = rng() * TAU
        const p0: Point = { x: 0, y: 0, z: 0 }
        const p3: Point = { x: Math.cos(leanAngle) * lean, y: height, z: Math.sin(leanAngle) * lean }
        const p1: Point = {
            x: Math.cos(swayAngle) * sway,
            y: height * rand(rng, 0.3, 0.38),
            z: Math.sin(swayAngle) * sway,
        }
        const p2: Point = {
            x: Math.cos(swayAngle + Math.PI) * sway * rand(rng, 0.55, 0.9) + p3.x * 0.4,
            y: height * rand(rng, 0.62, 0.72),
            z: Math.sin(swayAngle + Math.PI) * sway * rand(rng, 0.55, 0.9) + p3.z * 0.4,
        }
        const trunk = createStem(p0, p1, p2, p3, baseRadius, 0.75)
        drawStem(trunk, Math.max(24, Math.ceil(height * 2.3)), rand(rng, 0.8, 1.25))
        addRoots(rootMin, rootMax, rootLenMin, rootLenMax, baseRadius)

        const branches = pickInt(rng, branchMin, branchMax)
        const phase = rng() * TAU
        for (let i = 0; i < branches; i++) {
            const t = Math.min(0.9, tMin + (tMax - tMin) * ((i + rand(rng, 0.15, 0.85)) / branches))
            const angle = phase + i * GOLDEN_ANGLE + rand(rng, -0.25, 0.25)
            growBranch(trunk, t, angle, 0, spec)
        }
        addLeaders(trunk, spec)
    }

    function buildTwinTrunk(): void {
        const splitHeight = Math.round(rand(rng, 5, 9))
        const topHeight = rand(rng, 17, 24)
        const baseRadius = rand(rng, 1.9, 2.6)
        const leanAngle = rng() * TAU
        const lean = rand(rng, 0.2, 1.6)
        const p0: Point = { x: 0, y: 0, z: 0 }
        const p3: Point = { x: Math.cos(leanAngle) * lean, y: splitHeight, z: Math.sin(leanAngle) * lean }
        const p1: Point = {
            x: Math.cos(leanAngle + 1.1) * rand(rng, 0.4, 0.9),
            y: splitHeight * 0.34,
            z: Math.sin(leanAngle + 1.1) * rand(rng, 0.4, 0.9),
        }
        const p2: Point = {
            x: Math.cos(leanAngle - 1.0) * rand(rng, 0.4, 0.9) + p3.x * 0.5,
            y: splitHeight * 0.68,
            z: Math.sin(leanAngle - 1.0) * rand(rng, 0.4, 0.9) + p3.z * 0.5,
        }
        const trunk = createStem(p0, p1, p2, p3, baseRadius, baseRadius * 0.72)
        drawStem(trunk, Math.max(14, Math.ceil(splitHeight * 2.4)), rand(rng, 0.8, 1.2))
        addRoots(5, 7, 4.5, 8, baseRadius)

        const spec: CrownSpec = {
            lenMin: 6.2, lenMax: 9.5, upMin: 2, upMax: 4.2, clumpMin: 3.2, clumpMax: 4.4,
            curl: 0.35, secondaryMin: 1, secondaryMax: 2, tertiaryChance: 0.25, aerialRoots: false,
            leaderMin: 1, leaderMax: 2, leaderLenMin: 1.2, leaderLenMax: 2.6,
            leaderUpMin: 3.5, leaderUpMax: 6.5, leaderClumpMin: 3.0, leaderClumpMax: 4.0,
        }
        const forkCount = rng() < 0.3 ? 3 : 2
        const baseAngle = rng() * TAU
        const start = stemPoint(trunk, 1)
        for (let f = 0; f < forkCount; f++) {
            const angle = baseAngle + (f / forkCount) * TAU + rand(rng, -0.22, 0.22)
            const reach = rand(rng, 4.6, 7.6) * (forkCount === 3 ? 0.82 : 1)
            const rise = rand(rng, Math.max(4, topHeight - splitHeight - 2), topHeight - splitHeight + 2)
            const dx = Math.cos(angle), dz = Math.sin(angle)
            const px = -dz, pz = dx
            const twist = rand(rng, -1.8, 1.8)
            const topY = Math.min(cfg.maxHeight - 14, start.y + rise)
            const fp1: Point = { x: start.x + dx * reach * 0.22, y: start.y + (topY - start.y) * 0.36, z: start.z + dz * reach * 0.22 }
            const fp2: Point = { x: start.x + dx * reach * 0.62 + px * twist, y: start.y + (topY - start.y) * 0.72, z: start.z + dz * reach * 0.62 + pz * twist }
            const fp3: Point = { x: start.x + dx * reach + px * twist * 0.6, y: topY, z: start.z + dz * reach + pz * twist * 0.6 }
            const fork = createStem(start, fp1, fp2, fp3, baseRadius * 0.72, 0.6)
            drawStem(fork, Math.max(14, Math.ceil((rise + reach) * 1.8)))
            addLeafCanopy(fp3, rand(rng, spec.clumpMin, spec.clumpMax) * rand(rng, 0.9, 1.08))

            const branchCount = pickInt(rng, 2, forkCount === 3 ? 2 : 3)
            const phase = rng() * TAU
            for (let b = 0; b < branchCount; b++) {
                const t = rand(rng, 0.32, 0.8)
                const bAngle = phase + b * GOLDEN_ANGLE + rand(rng, -0.3, 0.3)
                growBranch(fork, t, bAngle, 0, spec)
            }
            addLeaders(fork, spec)
        }
    }

    const archetypeRoll = rng()
    if (archetypeRoll < 0.2) buildSingleTrunk('elder')
    else if (archetypeRoll < 0.4) buildTwinTrunk()
    else if (archetypeRoll < 0.6) buildSingleTrunk('spire')
    else if (archetypeRoll < 0.8) buildSingleTrunk('banyan')
    else buildSingleTrunk('spiral')

    const packed = new Uint32Array(blocks.size)
    let index = 0
    for (const [key, block] of blocks) packed[index++] = key | (block << LEAF_SHIFT)
    return { blocks: packed }
}

export const TREE_PACKING = {
    bias: BIAS,
    leafShift: LEAF_SHIFT,
    offsetMask: OFFSET_MASK,
} as const
