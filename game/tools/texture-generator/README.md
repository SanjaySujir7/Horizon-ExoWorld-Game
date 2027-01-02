# Horizon: Exoworld — Procedural Texture Generator

Offline Python tool that generates crisp, seamlessly tileable **16×16** pixel-art PNG textures for the alien exoplanet terrain blocks directly at target resolution (no downscaling, no external APIs, no runtime cost).

## Structure

- `generate.py` — CLI entry point, PNG exporter, validator, and contact-sheet builder.
- `noise.py` — Deterministic toroidal (seamless) value noise, fBm, Voronoi (`F1`, `F2 - F1`, cell ID), and domain warp.
- `palettes.py` — Curated alien mineral and bioluminescent palettes harmonized with the 4 supplied textures (`luminous_grass`, `crimson_sand`, `voidstone`, `lumora_wood`).
- `materials.py` — Per-material procedural algorithms for all 10 generated blocks.
- `config.json` — Default resolution (`16`), output path, preview path, and deterministic seeds.

## Commands

Run from `game/tools/texture-generator/`:

```bash
# Generate all 10 textures + labeled preview contact sheet
python3 generate.py --all

# Regenerate one material
python3 generate.py --material exostone

# Regenerate one material with a custom seed
python3 generate.py --material corestone --seed 42

# Export 4 candidate seed variants for review (saved under preview/variants/)
python3 generate.py --material basalt --variants 4

# Custom output directory
python3 generate.py --all --output /tmp/test-textures
```

## Notes

- **Never overwrites** the 4 manually supplied textures in `game/public/textures/blocks/top/` and `sides/`.
- Output PNGs write directly to `game/public/textures/blocks/generated/`, matching `game/src/world/blockTextures.ts`.
- Only **Pillow** is required at runtime; **NumPy** is listed in `requirements.txt` as optional.
- `lumora_leaves.png` is generated opaque to match the current block registration in `game/src/world/blocks.ts`.
