"""Bespoke 16x16 procedural alien material generators for Horizon: Exoworld."""

from __future__ import annotations

import math
from typing import Callable, List, Tuple

from noise import clamp01, fbm, hash01, value_noise, voronoi, warp
from palettes import PALETTES, RGB, sample_ramp

MaterialFn = Callable[[int, int, int, int], RGB]


def _exostone(x: int, y: int, size: int, seed: int) -> RGB:
    pal = PALETTES["exostone"]
    ramp: List[RGB] = pal["ramp"]  # type: ignore[assignment]
    u, v = warp(x / size, y / size, 2, 0.08, seed)
    f1, edge, cid = voronoi(u, v, 3, 3, seed + 11, jitter=0.9)
    grain = fbm(u, v, 4, 4, 2, seed + 37, 0.55)
    t = clamp01(0.58 * grain + 0.24 * cid + 0.18 * (1.0 - f1))
    # Occasional fine pale mineral seams along plate borders (calm when tiled).
    if edge < 0.058 and hash01(x, y, seed + 199) > 0.45:
        return pal["seam"]  # type: ignore[return-value]
    if edge < 0.052 and grain < 0.36:
        return pal["deep"]  # type: ignore[return-value]
    return sample_ramp(ramp, t)


def _exosoil(x: int, y: int, size: int, seed: int) -> RGB:
    pal = PALETTES["exosoil"]
    ramp: List[RGB] = pal["ramp"]  # type: ignore[assignment]
    u, v = warp(x / size, y / size, 4, 0.07, seed)
    clumps = fbm(u, v, 4, 4, 2, seed + 19, 0.55)
    fine = value_noise(u, v, 8, 8, seed + 61)
    r = hash01(x, y, seed + 101)
    # Subtle dark mineral flecks matching grass-side soil contrast (no teal dots).
    if r < 0.12 and fine < 0.45:
        return pal["pebble"]  # type: ignore[return-value]
    if r > 0.93 and clumps > 0.54:
        return pal["teal_hint"]  # type: ignore[return-value]
    return sample_ramp(ramp, clamp01(0.65 * clumps + 0.35 * fine))


def _regolith(x: int, y: int, size: int, seed: int) -> RGB:
    pal = PALETTES["regolith"]
    ramp: List[RGB] = pal["ramp"]  # type: ignore[assignment]
    u, v = warp(x / size, y / size, 2, 0.06, seed)
    drift = fbm(u, v, 4, 2, 2, seed + 17, 0.5)
    dust = value_noise(u, v, 8, 8, seed + 73)
    # Gentle low-contrast surface with occasional tiny eroded dimple.
    if hash01(x, y, seed + 149) < 0.065 and dust < 0.42:
        return pal["speck"]  # type: ignore[return-value]
    return sample_ramp(ramp, clamp01(0.58 * drift + 0.42 * dust))


def _stratastone(x: int, y: int, size: int, seed: int) -> RGB:
    pal = PALETTES["stratastone"]
    ramp: List[RGB] = pal["ramp"]  # type: ignore[assignment]
    u = x / size
    v = y / size
    # Domain-distort V for natural irregular geological layers (not straight stripes).
    w = (value_noise(u, v, 2, 2, seed + 5) - 0.5) * 0.22
    w += (value_noise(u, v, 4, 4, seed + 29) - 0.5) * 0.08
    band_v = (v + w) % 1.0
    wave = 0.5 + 0.5 * math.sin(band_v * math.tau * 3.0 + value_noise(u, v, 2, 4, seed + 53) * 1.6)
    texture = fbm(u, v, 4, 8, 2, seed + 83, 0.5)
    t = clamp01(0.68 * wave + 0.32 * texture)
    if hash01(x, y, seed + 193) > 0.92 and wave > 0.65:
        return pal["accent"]  # type: ignore[return-value]
    return sample_ramp(ramp, t)


def _deepstone(x: int, y: int, size: int, seed: int) -> RGB:
    pal = PALETTES["deepstone"]
    ramp: List[RGB] = pal["ramp"]  # type: ignore[assignment]
    u, v = warp(x / size, y / size, 2, 0.07, seed)
    f1, edge, cid = voronoi(u, v, 4, 4, seed + 23, jitter=0.88)
    dense = fbm(u, v, 4, 4, 2, seed + 67, 0.5)
    if edge > 0.28 and hash01(x, y, seed + 157) > 0.88:
        return pal["inclusion"]  # type: ignore[return-value]
    t = clamp01(0.42 * dense + 0.36 * cid + 0.22 * (1.0 - f1))
    return sample_ramp(ramp, t)


def _abyssal_slate(x: int, y: int, size: int, seed: int) -> RGB:
    pal = PALETTES["abyssal_slate"]
    ramp: List[RGB] = pal["ramp"]  # type: ignore[assignment]
    u, v = warp(x / size, y / size, 2, 0.09, seed)
    _, edge, cid = voronoi(u, v, 3, 4, seed + 31, jitter=0.92)
    plate = value_noise(u, v, 4, 4, seed + 97)
    # Narrow angular fracture lines between compressed dark plates.
    if edge < 0.095:
        return pal["crack"]  # type: ignore[return-value]
    if edge < 0.16 and plate > 0.48:
        return pal["edge"]  # type: ignore[return-value]
    return sample_ramp(ramp, clamp01(0.55 * cid + 0.45 * plate))


def _corestone(x: int, y: int, size: int, seed: int) -> RGB:
    pal = PALETTES["corestone"]
    ramp: List[RGB] = pal["ramp"]  # type: ignore[assignment]
    u, v = warp(x / size, y / size, 2, 0.12, seed)
    _, edge, cid = voronoi(u, v, 4, 4, seed + 41, jitter=0.95)
    rock = fbm(u, v, 4, 4, 2, seed + 79, 0.5)
    # Sparse, broken, thin geothermal mineral veins (~6-9% of the tile).
    vein_zone = value_noise(u, v, 3, 3, seed + 131)
    if edge < 0.056 and vein_zone > 0.52 and hash01(x, y, seed + 251) > 0.25:
        if hash01(x, y, seed + 227) > 0.65:
            return pal["vein_amber"]  # type: ignore[return-value]
        return pal["vein_crimson"]  # type: ignore[return-value]
    return sample_ramp(ramp, clamp01(0.62 * rock + 0.38 * cid))


def _basalt(x: int, y: int, size: int, seed: int) -> RGB:
    pal = PALETTES["basalt"]
    ramp: List[RGB] = pal["ramp"]  # type: ignore[assignment]
    u, v = warp(x / size, y / size, 3, 0.06, seed)
    f1, edge, cid = voronoi(u, v, 4, 3, seed + 47, jitter=0.82)
    fine = value_noise(u, v, 8, 8, seed + 89)
    if hash01(x, y, seed + 167) < 0.075 and fine < 0.36:
        return pal["pore"]  # type: ignore[return-value]
    if 0.09 < edge < 0.18 and cid > 0.58 and hash01(x, y, seed + 211) > 0.52:
        return pal["glint"]  # type: ignore[return-value]
    return sample_ramp(ramp, clamp01(0.52 * cid + 0.28 * (1.0 - f1) + 0.20 * fine))


def _pale_shale(x: int, y: int, size: int, seed: int) -> RGB:
    pal = PALETTES["pale_shale"]
    ramp: List[RGB] = pal["ramp"]  # type: ignore[assignment]
    u = x / size
    v = y / size
    w = (value_noise(u, v, 2, 2, seed + 13) - 0.5) * 0.18
    band = 0.5 + 0.5 * math.sin(((v + w) % 1.0) * math.tau * 4.0)
    dust = fbm(u, v, 4, 4, 2, seed + 59, 0.48)
    t = clamp01(0.52 * band + 0.48 * dust)
    if hash01(x, y, seed + 181) > 0.87 and band > 0.58:
        return pal["warm"]  # type: ignore[return-value]
    return sample_ramp(ramp, t)


def _lumora_leaves(x: int, y: int, size: int, seed: int) -> RGB:
    pal = PALETTES["lumora_leaves"]
    ramp: List[RGB] = pal["ramp"]  # type: ignore[assignment]
    u, v = warp(x / size, y / size, 4, 0.09, seed)
    f1, _, cid = voronoi(u, v, 5, 5, seed + 19, jitter=0.92)
    foliage = fbm(u, v, 4, 4, 3, seed + 71, 0.58)
    r = hash01(x, y, seed + 233)
    # Soft organic teal pockets (avoids repeating dark rings in 4x4 tiling).
    if foliage < 0.34 and cid < 0.42:
        return pal["shadow"]  # type: ignore[return-value]
    # Sparse pale cyan bioluminescent spore-dots matching lumora_bark pores.
    if r > 0.962 and foliage > 0.48:
        return pal["spore"]  # type: ignore[return-value]
    return sample_ramp(ramp, clamp01(0.60 * foliage + 0.22 * cid + 0.18 * (1.0 - f1)))


MATERIALS: dict[str, MaterialFn] = {
    "exostone": _exostone,
    "exosoil": _exosoil,
    "regolith": _regolith,
    "stratastone": _stratastone,
    "deepstone": _deepstone,
    "abyssal_slate": _abyssal_slate,
    "corestone": _corestone,
    "basalt": _basalt,
    "pale_shale": _pale_shale,
    "lumora_leaves": _lumora_leaves,
}
