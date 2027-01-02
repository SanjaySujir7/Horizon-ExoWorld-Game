"""Deterministic, seamlessly tileable 2D procedural noise helpers.

All functions evaluate on a toroidal [0, 1) x [0, 1) domain so generated
16x16 textures wrap cleanly on both X and Y axes without edge seams.
"""

from __future__ import annotations

import math
from typing import Tuple


def _hash2(ix: int, iy: int, seed: int) -> int:
    """Fast deterministic 32-bit integer hash."""
    h = (ix * 374761393 + iy * 668265263 + seed * 1442695041) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    return (h ^ (h >> 16)) & 0xFFFFFFFF


def hash01(ix: int, iy: int, seed: int) -> float:
    return _hash2(ix, iy, seed) / 4294967296.0


def _smoothstep(t: float) -> float:
    return t * t * (3.0 - 2.0 * t)


def lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def clamp01(v: float) -> float:
    if v < 0.0:
        return 0.0
    if v > 1.0:
        return 1.0
    return v


def value_noise(u: float, v: float, period_x: int, period_y: int, seed: int) -> float:
    """Seamless periodic value noise in [0, 1]."""
    px = (u % 1.0) * period_x
    py = (v % 1.0) * period_y
    x0 = math.floor(px)
    y0 = math.floor(py)
    fx = _smoothstep(px - x0)
    fy = _smoothstep(py - y0)
    ix0 = x0 % period_x
    iy0 = y0 % period_y
    ix1 = (ix0 + 1) % period_x
    iy1 = (iy0 + 1) % period_y

    a = hash01(ix0, iy0, seed)
    b = hash01(ix1, iy0, seed)
    c = hash01(ix0, iy1, seed)
    d = hash01(ix1, iy1, seed)
    return lerp(lerp(a, b, fx), lerp(c, d, fx), fy)


def fbm(
    u: float,
    v: float,
    base_px: int,
    base_py: int,
    octaves: int,
    seed: int,
    persistence: float = 0.5,
) -> float:
    """Seamless fractal Brownian motion normalized to [0, 1]."""
    total = 0.0
    amp = 1.0
    norm = 0.0
    px, py = base_px, base_py
    for i in range(octaves):
        total += value_noise(u, v, px, py, seed + i * 97) * amp
        norm += amp
        amp *= persistence
        px *= 2
        py *= 2
    return total / norm if norm > 0.0 else 0.0


def voronoi(
    u: float,
    v: float,
    cells_x: int,
    cells_y: int,
    seed: int,
    jitter: float = 0.85,
) -> Tuple[float, float, float]:
    """Toroidal Voronoi returning (f1, f2 - f1, cell_id) in roughly [0, 1]."""
    px = (u % 1.0) * cells_x
    py = (v % 1.0) * cells_y
    cx = math.floor(px)
    cy = math.floor(py)
    f1 = 1e9
    f2 = 1e9
    best_id = 0.0

    for ox in (-1, 0, 1):
        for oy in (-1, 0, 1):
            nx = (cx + ox) % cells_x
            ny = (cy + oy) % cells_y
            jx = (hash01(nx, ny, seed) - 0.5) * jitter + 0.5
            jy = (hash01(nx, ny, seed + 53) - 0.5) * jitter + 0.5
            dx = (cx + ox + jx) - px
            dy = (cy + oy + jy) - py
            d = math.hypot(dx, dy)
            if d < f1:
                f2 = f1
                f1 = d
                best_id = hash01(nx, ny, seed + 131)
            elif d < f2:
                f2 = d

    return min(1.0, f1), min(1.0, f2 - f1), best_id


def warp(u: float, v: float, freq: int, strength: float, seed: int) -> Tuple[float, float]:
    """Periodic domain distortion for natural, non-mechanical shapes."""
    du = (value_noise(u, v, freq, freq, seed) - 0.5) * strength
    dv = (value_noise(u, v, freq, freq, seed + 211) - 0.5) * strength
    return (u + du) % 1.0, (v + dv) % 1.0
