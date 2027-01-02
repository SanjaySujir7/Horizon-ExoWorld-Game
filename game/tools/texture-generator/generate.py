#!/usr/bin/env python3
"""Offline procedural 16x16 PNG texture generator for Horizon: Exoworld."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Dict, List, Tuple

from PIL import Image, ImageDraw

from materials import MATERIALS

TOOL_DIR = Path(__file__).resolve().parent
DEFAULT_CONFIG = TOOL_DIR / "config.json"


def load_config(path: Path) -> dict:
    with path.open("r", encoding="utf-8") as f:
        return json.load(f)


def render_material(name: str, size: int, seed: int) -> Image.Image:
    fn = MATERIALS[name]
    img = Image.new("RGB", (size, size))
    px = img.load()
    for y in range(size):
        for x in range(size):
            px[x, y] = fn(x, y, size, seed)
    return img


def build_contact_sheet(
    items: List[Tuple[str, int, Image.Image]],
    output_path: Path,
) -> None:
    """Create a labeled contact sheet with enlarged 1x and 4x4 tiled previews."""
    scale_single = 6
    scale_tile = 2
    cols = 2
    rows = (len(items) + cols - 1) // cols

    single_px = 16 * scale_single
    tile_px = 16 * 4 * scale_tile
    pad = 16
    label_h = 24
    cell_w = single_px + 12 + tile_px + pad * 2
    cell_h = max(single_px, tile_px) + label_h + pad * 2

    sheet = Image.new("RGB", (cols * cell_w + pad, rows * cell_h + pad), (20, 18, 28))
    draw = ImageDraw.Draw(sheet)

    for idx, (name, seed, img) in enumerate(items):
        col = idx % cols
        row = idx // cols
        x0 = pad + col * cell_w
        y0 = pad + row * cell_h

        draw.rectangle([x0, y0, x0 + cell_w - pad, y0 + cell_h - pad], fill=(32, 29, 44), outline=(68, 62, 88))
        draw.text((x0 + pad, y0 + 8), f"{name}  (seed {seed})", fill=(228, 224, 240))

        big = img.resize((single_px, single_px), Image.Resampling.NEAREST)
        sheet.paste(big, (x0 + pad, y0 + label_h + pad // 2))

        tiled = Image.new("RGB", (img.width * 4, img.height * 4))
        for ty in range(4):
            for tx in range(4):
                tiled.paste(img, (tx * img.width, ty * img.height))
        tiled_big = tiled.resize((tile_px, tile_px), Image.Resampling.NEAREST)
        sheet.paste(tiled_big, (x0 + pad + single_px + 12, y0 + label_h + pad // 2))

    output_path.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(output_path)


def validate_texture(path: Path, size: int) -> Tuple[bool, str]:
    if not path.exists():
        return False, "missing"
    with Image.open(path) as img:
        if img.size != (size, size):
            return False, f"wrong size {img.size}"
        rgb = img.convert("RGB")
        pixels = rgb.get_flattened_data() if hasattr(rgb, "get_flattened_data") else rgb.getdata()
        colors = len(set(pixels))
        if colors < 2:
            return False, "flat single color"
    return True, f"{size}x{size}, {colors} colors"


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate procedural 16x16 alien block textures.")
    parser.add_argument("--config", type=Path, default=DEFAULT_CONFIG, help="Path to config.json")
    parser.add_argument("--all", action="store_true", help="Generate all configured materials")
    parser.add_argument("--material", type=str, help="Generate a single material by name")
    parser.add_argument("--seed", type=int, help="Override seed (single material or variants)")
    parser.add_argument("--variants", type=int, default=1, help="Generate N seed variants into preview/")
    parser.add_argument("--output", type=Path, help="Override output directory")
    parser.add_argument("--preview", action="store_true", help="Also generate preview contact sheet")
    args = parser.parse_args()

    cfg = load_config(args.config)
    size = int(cfg.get("size", 16))
    mat_cfg: Dict[str, dict] = cfg["materials"]
    out_dir = (args.output if args.output else (TOOL_DIR / cfg["outputDir"])).resolve()
    preview_path = (TOOL_DIR / cfg.get("previewPath", "preview/contact_sheet.png")).resolve()

    if args.material:
        if args.material not in MATERIALS:
            raise SystemExit(f"Unknown material '{args.material}'. Choose from: {', '.join(MATERIALS)}")
        targets = [args.material]
    elif args.all:
        targets = list(mat_cfg.keys())
    else:
        parser.print_help()
        return

    out_dir.mkdir(parents=True, exist_ok=True)
    preview_items: List[Tuple[str, int, Image.Image]] = []

    for name in targets:
        base_seed = args.seed if args.seed is not None else int(mat_cfg.get(name, {}).get("seed", 1337))
        if args.variants > 1:
            variant_dir = preview_path.parent / "variants" / name
            variant_dir.mkdir(parents=True, exist_ok=True)
            for i in range(args.variants):
                vseed = base_seed + i * 101
                img = render_material(name, size, vseed)
                img.save(variant_dir / f"{name}_s{vseed}.png")
                preview_items.append((f"{name} #{i + 1}", vseed, img))
            print(f"Generated {args.variants} variants of {name} -> {variant_dir}")
        else:
            img = render_material(name, size, base_seed)
            out_path = out_dir / f"{name}.png"
            img.save(out_path)
            ok, info = validate_texture(out_path, size)
            status = "OK" if ok else "FAIL"
            print(f"[{status}] {name:14s} seed={base_seed:<5d} {info} -> {out_path}")
            preview_items.append((name, base_seed, img))

    if args.preview or args.all or args.variants > 1:
        build_contact_sheet(preview_items, preview_path)
        print(f"[OK] Preview contact sheet -> {preview_path}")


if __name__ == "__main__":
    main()
