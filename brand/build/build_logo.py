"""Generate logo SVGs, PNGs and favicons into brand/logo."""
from __future__ import annotations
from lib import *
from render import svg_to_png

L = BRAND / "logo"
P = PALETTE

# symbol only
write(L / "nerve-symbol-blue.svg", symbol_svg(P["blue"]))
write(L / "nerve-symbol-black.svg", symbol_svg(P["ink"]))
write(L / "nerve-symbol-white.svg", symbol_svg("#FFFFFF"))

# horizontal lockup
variants = {
    "blue": (P["blue"], P["blue"], P["blue"]),
    "black": (P["ink"], P["ink"], P["ink"]),
    "white": ("#FFFFFF", "#FFFFFF", "#FFFFFF"),
}
dims = {}
for name, cols in variants.items():
    svg, W, H = horizontal_svg(*cols)
    write(L / f"nerve-horizontal-{name}.svg", svg)
    dims[name] = (W, H)

# favicon: symbol with a little air
write(L / "favicon.svg", symbol_svg(P["blue"], pad=14))
sym = L / "nerve-symbol-blue.svg"
for size in (16, 32):
    svg_to_png(L / "favicon.svg", L / f"favicon-{size}.png", size, size)
# apple touch icon: paper tile, symbol inset
x, y, w, h = VIEWBOX
tile = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 180"><rect width="180" height="180" fill="{P["paper"]}"/>'
        f'{place_symbol(P["blue"], 90, 90, 112)}</svg>')
write(L / "apple-touch-icon.svg", tile)
svg_to_png(L / "apple-touch-icon.svg", L / "apple-touch-icon-180.png", 180, 180, transparent=False)
(L / "apple-touch-icon.svg").unlink()

# PNG exports
for px in (512, 1024):
    svg_to_png(sym, L / f"nerve-symbol-blue-{px}.png", round(px * w / h), px)
    W, H = dims["blue"]
    svg_to_png(L / "nerve-horizontal-blue.svg", L / f"nerve-horizontal-blue-{px}.png", px, round(px * H / W))
