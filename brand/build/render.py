"""Rasterise SVG/HTML with headless Chrome (dev-time only)."""
from __future__ import annotations
import subprocess, tempfile
from pathlib import Path

CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"


def shot(src: Path, out: Path, w: int, h: int, transparent: bool = False, scale: float = 1.0):
    out.parent.mkdir(parents=True, exist_ok=True)
    args = [CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-sandbox",
            f"--window-size={w},{h}", f"--force-device-scale-factor={scale}",
            "--virtual-time-budget=3000", f"--screenshot={out}"]
    if transparent:
        args.append("--default-background-color=00000000")
    args.append(src.resolve().as_uri() if isinstance(src, Path) else src)
    subprocess.run(args, check=True, capture_output=True)


def svg_to_png(svg: Path, out: Path, w: int, h: int, transparent=True, bg: str | None = None):
    """Wrap the SVG in a page of exactly w x h and screenshot it."""
    style = f"background:{bg};" if bg else ""
    html = (f'<!doctype html><meta charset="utf-8"><style>html,body{{margin:0;{style}}}'
            f'img{{display:block;width:{w}px;height:{h}px}}</style><img src="{svg.resolve().as_uri()}">')
    with tempfile.NamedTemporaryFile("w", suffix=".html", delete=False) as f:
        f.write(html)
    shot(Path(f.name), out, w, h, transparent=transparent and not bg)
