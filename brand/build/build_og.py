"""README banner (1280x400) and Open Graph image (1200x630)."""
from __future__ import annotations
from lib import *
from render import svg_to_png

P = PALETTE
O = BRAND / "og"

# ---- README banner: grain on the left, white lockup sitting in the dense blue
W, H = 1280, 400
defs, tex = grain_texture(W, H, seed=11, mass="left", uid="b")
lock, lw, lh = horizontal_svg("#FFFFFF", "#FFFFFF", "#FFFFFF")
# the lockup svg is a standalone document: inline its body at a chosen scale
body = lock[lock.index(">") + 1: lock.rindex("</svg>")]
s = 1.25
body = body.replace('role="img"', "")
banner = (
    f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img" '
    f'aria-label="Nerve Protocol">{defs}{tex}'
    f'<g transform="translate(96 {H/2 - lh*s/2:.1f}) scale({s})">{body}</g></svg>\n'
)
write(O / "readme-banner.svg", banner)
svg_to_png(O / "readme-banner.svg", O / "readme-banner.png", W, H, transparent=False)

# ---- OG: flat paper on the left carries the type, grain on the right carries the mark
W, H = 1200, 630
split = 700
defs, tex = grain_texture(W - split, H, seed=23, mass="left", uid="o")
fg = P["ink"]
head1, w1, _ = text_path("Capital is the", "grotesk", 76, 72, 330, -0.02, fill=fg)
head2, w2, _ = text_path("nerve of war.", "grotesk", 76, 72, 330 + 84, -0.02, fill=fg)
sub1, _, _ = text_path("Revenue-based financing for fintechs worldwide.", "text", 24, 72, 480, 0, fill=P["ink-soft"])
sub2, _, _ = text_path("Repaid pro rata. Proven in zero-knowledge.", "text", 24, 72, 516, 0, fill=P["ink-soft"])
foot, _, _ = text_path("STELLAR TESTNET  /  REVENUE ORACLE MOCKED", "mono", 15, 72, 574, 0.08, fill=P["ink-soft"])
lock_svg, lw, lh = horizontal_svg(P["blue"], P["ink"], P["ink"])
lbody = lock_svg[lock_svg.index(">") + 1: lock_svg.rindex("</svg>")]
ls = 0.46
og = (
    f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}">{defs}'
    f'<rect width="{W}" height="{H}" fill="{P["paper"]}"/>'
    f'<g transform="translate({split} 0)">{tex}</g>'
    f'<line x1="{split}" y1="0" x2="{split}" y2="{H}" stroke="{P["mist"]}"/>'
    f'{place_symbol("#FFFFFF", split + 170, H/2, 200)}'
    f'<g transform="translate(72 72) scale({ls})">{lbody}</g>'
    f'{head1}{head2}{sub1}{sub2}{foot}</svg>\n'
)
write(O / "og-image.svg", og)
svg_to_png(O / "og-image.svg", O / "og-image.png", W, H, transparent=False)
