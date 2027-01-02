"""Curated alien planetary palettes harmonized with supplied game textures.

Reference anchors (from game/public/textures/blocks/):
  luminous_grass top : #47c3b0 (turquoise-cyan bioluminescent turf)
  luminous_grass side: dark plum-slate soil underneath turquoise cap
  crimson_sand       : #b85d45 (warm terracotta-rust regolith)
  voidstone          : #2b2834 (deep muted violet-charcoal rock)
  lumora_bark        : #463663 (violet bark with pale cyan glowing pores)
"""

from __future__ import annotations

from typing import List, Tuple

RGB = Tuple[int, int, int]


def hex_to_rgb(value: str) -> RGB:
    v = value.lstrip("#")
    return (int(v[0:2], 16), int(v[2:4], 16), int(v[4:6], 16))


def sample_ramp(ramp: List[RGB], t: float) -> RGB:
    """Crisp nearest-step palette sampling (avoids muddy interpolated blends)."""
    if t <= 0.0:
        return ramp[0]
    if t >= 1.0:
        return ramp[-1]
    idx = min(len(ramp) - 1, int(t * len(ramp)))
    return ramp[idx]


PALETTES: dict[str, dict[str, List[RGB] | RGB]] = {
    "exostone": {
        "ramp": [hex_to_rgb(c) for c in ("#42475a", "#494f64", "#50566b", "#595f75", "#626880")],
        "seam": hex_to_rgb("#6c718a"),
        "deep": hex_to_rgb("#3b4052"),
    },
    "exosoil": {
        # Matched directly to the lower soil rows of alien_grass_side_16x16_s1337.png (avg #403344).
        "ramp": [hex_to_rgb(c) for c in ("#302634", "#372c3b", "#3e3142", "#453749", "#4e3e52")],
        "pebble": hex_to_rgb("#261e29"),
        "teal_hint": hex_to_rgb("#57465b"),
    },
    "regolith": {
        "ramp": [hex_to_rgb(c) for c in ("#7e788a", "#888294", "#918b9e", "#9b95a8", "#a59fb2")],
        "speck": hex_to_rgb("#736d7f"),
    },
    "stratastone": {
        "ramp": [hex_to_rgb(c) for c in ("#4e465c", "#594f66", "#65586f", "#716680", "#5f647a", "#7b748c")],
        "accent": hex_to_rgb("#8b839c"),
    },
    "deepstone": {
        "ramp": [hex_to_rgb(c) for c in ("#252938", "#2d3244", "#34394c", "#3c4257", "#454c63")],
        "inclusion": hex_to_rgb("#5d657e"),
    },
    "abyssal_slate": {
        "ramp": [hex_to_rgb(c) for c in ("#191824", "#1e1d2b", "#242332", "#2d2b3d", "#373549")],
        "edge": hex_to_rgb("#49455e"),
        "crack": hex_to_rgb("#13121c"),
    },
    "corestone": {
        "ramp": [hex_to_rgb(c) for c in ("#31212b", "#3a2733", "#47303e", "#503646", "#583c4c")],
        "vein_crimson": hex_to_rgb("#7d3846"),
        "vein_amber": hex_to_rgb("#965a44"),
    },
    "basalt": {
        "ramp": [hex_to_rgb(c) for c in ("#2a2730", "#322f38", "#39363f", "#44404b", "#4f4a57")],
        "glint": hex_to_rgb("#686273"),
        "pore": hex_to_rgb("#211e26"),
    },
    "pale_shale": {
        "ramp": [hex_to_rgb(c) for c in ("#8f8a98", "#9d97a6", "#aaa5b1", "#b6b1bc", "#c0bac3")],
        "warm": hex_to_rgb("#beb2b0"),
    },
    "lumora_leaves": {
        "ramp": [hex_to_rgb(c) for c in ("#246162", "#2d7574", "#358681", "#398e88", "#489f97", "#5ab0a5")],
        "shadow": hex_to_rgb("#1e5054"),
        "spore": hex_to_rgb("#88ded0"),
    },
}
