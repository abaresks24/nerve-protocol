"""Brand build helpers: outlined text, the symbol geometry, the grain texture.

Dev-time tooling only. Generated files are committed, so nobody needs
fonttools or uharfbuzz to run the protocol. See brand/BRAND.md.
"""
from __future__ import annotations

import io
from pathlib import Path

import uharfbuzz as hb
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

BRAND = Path(__file__).resolve().parent.parent
FONTS = BRAND / "fonts"

PALETTE = {
    "paper": "#F4F6FA",
    "mist": "#C9D4E6",
    "blue-deep": "#123A8A",
    "blue": "#1F5FD6",
    "blue-light": "#7BA0EA",
    "ink": "#0E1526",
    "ink-soft": "#4B566C",
    "brick": "#A23B2C",
    "brick-light": "#E4806F",  # the same alert hue, lifted for dark surfaces
}

# ---------------------------------------------------------------- fonts
_cache: dict = {}


def _font(file: str, wght: int | None):
    key = (file, wght)
    if key in _cache:
        return _cache[key]
    tt = TTFont(FONTS / file)
    if wght is not None and "fvar" in tt:
        tt = instancer.instantiateVariableFont(tt, {"wght": wght})
    buf = io.BytesIO()
    tt.flavor = None
    tt.save(buf)
    data = buf.getvalue()
    face = hb.Face(data)
    font = hb.Font(face)
    tt2 = TTFont(io.BytesIO(data))
    _cache[key] = (tt2, font, tt2["head"].unitsPerEm)
    return _cache[key]


FACES = {
    "grotesk": ("schibsted-grotesk-latin-wght-normal.woff2", 500),
    "grotesk-600": ("schibsted-grotesk-latin-wght-normal.woff2", 600),
    "text": ("hanken-grotesk-latin-wght-normal.woff2", 400),
    "text-500": ("hanken-grotesk-latin-wght-normal.woff2", 500),
    "mono": ("ibm-plex-mono-latin-400-normal.woff2", None),
    "mono-500": ("ibm-plex-mono-latin-500-normal.woff2", None),
}


def shape(text: str, face: str, size: float, tracking: float = 0.0):
    """Return (list of (glyph_name, x_offset_px), width_px, scale)."""
    tt, font, upm = _font(*FACES[face])
    buf = hb.Buffer()
    buf.add_str(text)
    buf.guess_segment_properties()
    hb.shape(font, buf, {"kern": True, "liga": False})
    scale = size / upm
    order = tt.getGlyphOrder()
    x = 0.0
    out = []
    n = len(buf.glyph_infos)
    for i, (info, pos) in enumerate(zip(buf.glyph_infos, buf.glyph_positions)):
        out.append((order[info.codepoint], x + pos.x_offset * scale))
        x += pos.x_advance * scale
        if i < n - 1:
            x += tracking * size
    return out, x, scale


def text_path(text, face, size, x=0.0, y=0.0, tracking=0.0, anchor="start", fill=None):
    """Outlined text as one <path>. Baseline at y. Returns (svg, width, bbox)."""
    tt, _font_obj, _ = _font(*FACES[face])
    glyphs, width, scale = shape(text, face, size, tracking)
    gs = tt.getGlyphSet()
    if anchor == "middle":
        x -= width / 2
    elif anchor == "end":
        x -= width
    pen = SVGPathPen(gs, ntos=lambda v: f"{v:.2f}".rstrip("0").rstrip("."))
    bpen = BoundsPen(gs)
    for name, gx in glyphs:
        t = (scale, 0, 0, -scale, x + gx, y)
        gs[name].draw(TransformPen(pen, t))
        gs[name].draw(TransformPen(bpen, t))
    d = pen.getCommands()
    f = f' fill="{fill}"' if fill else ""
    return f'<path d="{d}"{f}/>', width, bpen.bounds


def text_width(text, face, size, tracking=0.0):
    return shape(text, face, size, tracking)[1]


# --------------------------------------------------------------- symbol
# Geometry in a local unit system, origin at the symbol centre, y down.
# Eight nodes of radius 24 joined by links 27 wide. The detached dot is the
# upper twin of the lower right branch.  Upper half; the lower half mirrors it.
NODE_R = 24
LINK_W = 27
VIEWBOX = (-131, -148, 262, 296)

_LINKS = [
    # spine, top end -> upper junction -> hub, then mirrored
    "M0 -124C-2 -102 -32 -87 -32 -62",
    "M-32 -62C-32 -39 0 -20 0 0",
    "M0 124C-2 102 -32 87 -32 62",
    "M-32 62C-32 39 0 20 0 0",
    # left arms
    "M-106 -62H-32",
    "M-106 62H-32",
    # hub -> elbow -> lower right branch
    "M0 0H71",
    "M71 0C73 0 108 56 108 62",
]
_NODES = [
    (0, -124), (0, 124),
    (-32, -62), (-32, 62),
    (-106, -62), (-106, 62),
    (0, 0), (71, 0),
    (108, 62), (108, -62),
]


def symbol_group(color: str) -> str:
    links = "".join(f'<path d="{d}"/>' for d in _LINKS)
    nodes = "".join(f'<circle cx="{x}" cy="{y}" r="{NODE_R}"/>' for x, y in _NODES)
    return (
        f'<g fill="{color}" stroke="none">{nodes}</g>'
        f'<g fill="none" stroke="{color}" stroke-width="{LINK_W}" stroke-linecap="round">{links}</g>'
    )


def symbol_svg(color: str, pad: float = 0.0) -> str:
    x, y, w, h = VIEWBOX
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x - pad} {y - pad} {w + 2 * pad} {h + 2 * pad}" '
        f'role="img" aria-label="Nerve Protocol">{symbol_group(color)}</svg>\n'
    )


def place_symbol(color: str, cx: float, cy: float, height: float) -> str:
    s = height / VIEWBOX[3]
    return f'<g transform="translate({cx:.2f} {cy:.2f}) scale({s:.5f})">{symbol_group(color)}</g>'


# ------------------------------------------------------------- lockup
def wordmark(color_word: str, color_sub: str, size: float = 100.0):
    """Return (svg_group_at_origin, width, height). 'Nerve' on top, 'PROTOCOL'
    below, tracked so both lines have exactly the same width."""
    tracking_word = -0.02
    word_svg, ww, wb = text_path("Nerve", "grotesk", size, 0, 0, tracking_word, fill=color_word)
    sub_size = size * 0.215
    # solve mono tracking so PROTOCOL spans the same width as Nerve
    n = len("PROTOCOL")
    base = text_width("PROTOCOL", "mono-500", sub_size, 0.0)
    tracking = (ww - base) / (n - 1) / sub_size
    gap = size * 0.2
    top, bottom = wb[1], wb[3]  # bounds are in svg coords (y down), baseline 0
    cap_h = -top
    sub_baseline = gap + sub_size * 0.698  # Plex cap height 698/1000
    sub_svg, sw, sb = text_path("PROTOCOL", "mono-500", sub_size, 0, sub_baseline, tracking, fill=color_sub)
    total_top = top
    total_bottom = sub_baseline
    return f"{word_svg}{sub_svg}", ww, (total_top, total_bottom)


def horizontal_svg(color_symbol: str, color_word: str, color_sub: str, bg: str | None = None) -> tuple[str, float, float]:
    size = 100.0
    text_group, tw, (t, b) = wordmark(color_word, color_sub, size)
    text_h = b - t
    sym_h = 124.0
    gap = 34.0
    sym_w = sym_h * VIEWBOX[2] / VIEWBOX[3]
    H = sym_h
    cy = H / 2
    ty = cy - (t + b) / 2  # baseline origin so the block is vertically centred
    W = sym_w + gap + tw
    bgr = f'<rect width="{W:.2f}" height="{H}" fill="{bg}"/>' if bg else ""
    body = (
        f"{bgr}{place_symbol(color_symbol, sym_w / 2, cy, sym_h)}"
        f'<g transform="translate({sym_w + gap:.2f} {ty:.2f})">{text_group}</g>'
    )
    svg = (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W:.2f} {H}" role="img" '
        f'aria-label="Nerve Protocol">{body}</svg>\n'
    )
    return svg, W, H


# ------------------------------------------------------------- texture
def grain_texture(w, h, seed=7, mass="left", uid="t"):
    """The signature: a blue mass dissolving into grey-blue, with fine grain.
    Pure SVG (feTurbulence + blur). Returns defs + a <g> filling w x h."""
    P = PALETTE
    if mass == "left":
        blobs = (
            f'<ellipse cx="{w*0.20:.0f}" cy="{h*0.55:.0f}" rx="{w*0.34:.0f}" ry="{h*0.52:.0f}" fill="{P["blue-deep"]}"/>'
            f'<ellipse cx="{w*0.26:.0f}" cy="{h*0.50:.0f}" rx="{w*0.30:.0f}" ry="{h*0.44:.0f}" fill="{P["blue"]}"/>'
            f'<ellipse cx="{w*0.60:.0f}" cy="{h*0.30:.0f}" rx="{w*0.18:.0f}" ry="{h*0.30:.0f}" fill="{P["blue-light"]}" opacity="0.55"/>'
            f'<ellipse cx="{w*0.93:.0f}" cy="{h*0.02:.0f}" rx="{w*0.12:.0f}" ry="{h*0.22:.0f}" fill="{P["blue-light"]}" opacity="0.5"/>'
        )
    else:  # fills the frame, dense in the middle
        blobs = (
            f'<ellipse cx="{w*0.40:.0f}" cy="{h*0.55:.0f}" rx="{w*0.62:.0f}" ry="{h*0.60:.0f}" fill="{P["blue-deep"]}"/>'
            f'<ellipse cx="{w*0.46:.0f}" cy="{h*0.48:.0f}" rx="{w*0.50:.0f}" ry="{h*0.48:.0f}" fill="{P["blue"]}"/>'
            f'<ellipse cx="{w*1.02:.0f}" cy="{h*0.10:.0f}" rx="{w*0.30:.0f}" ry="{h*0.40:.0f}" fill="{P["blue-light"]}" opacity="0.7"/>'
        )
    sd = max(w, h) * 0.075
    defs = (
        f'<defs>'
        f'<linearGradient id="{uid}-base" x1="0" y1="0" x2="1" y2="1">'
        f'<stop offset="0" stop-color="{P["paper"]}"/><stop offset="1" stop-color="{P["mist"]}"/></linearGradient>'
        f'<filter id="{uid}-f" filterUnits="userSpaceOnUse" x="0" y="0" width="{w}" height="{h}" color-interpolation-filters="sRGB">'
        f'<feGaussianBlur in="SourceGraphic" stdDeviation="{sd:.0f}" result="b"/>'
        f'<feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="{seed}" stitchTiles="stitch" result="n"/>'
        f'<feColorMatrix in="n" type="matrix" values="0.33 0.33 0.33 0 0  0.33 0.33 0.33 0 0  0.33 0.33 0.33 0 0  0 0 0 0 1" result="g"/>'
        f'<feComposite in="b" in2="g" operator="arithmetic" k1="0" k2="1" k3="0.20" k4="-0.10"/>'
        f'</filter>'
        f'<clipPath id="{uid}-c"><rect width="{w}" height="{h}"/></clipPath>'
        f'</defs>'
    )
    g = (
        f'<g clip-path="url(#{uid}-c)"><g filter="url(#{uid}-f)">'
        f'<rect x="{-w}" y="{-h}" width="{3*w}" height="{3*h}" fill="url(#{uid}-base)"/>{blobs}</g></g>'
    )
    return defs, g


def write(path: Path, content: str):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content)
    print("wrote", path.relative_to(BRAND.parent))
