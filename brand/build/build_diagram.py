"""'How it works' diagram: rectangular nodes, hairlines, outlined text."""
from __future__ import annotations
from lib import *
from render import svg_to_png

P = PALETTE
W, H = 1000, 400
out = []
LABEL, SUB = 12, 13


def label(t, x, y, anchor="start", fill=None, size=LABEL):
    s, w, _ = text_path(t, "mono-500", size, x, y, 0.07, anchor, fill or P["ink"])
    out.append(s)
    return w


def sub(t, x, y, anchor="start", fill=None, maxw=None):
    s, w, _ = text_path(t, "text", SUB, x, y, 0, anchor, fill or P["ink-soft"])
    if maxw:
        assert w <= maxw, (t, w, maxw)
    out.append(s)


def box(x, y, w, h, title, lines, dashed=False, stroke=None):
    d = ' stroke-dasharray="4 3"' if dashed else ""
    out.append(f'<rect x="{x}.5" y="{y}.5" width="{w}" height="{h}" fill="{P["paper"]}" stroke="{stroke or P["ink"]}"{d}/>')
    label(title, x + 14, y + 26)
    for i, l in enumerate(lines):
        sub(l, x + 14, y + 48 + 18 * i, maxw=w - 28)


def arrow(x1, y1, x2, y2):
    out.append(f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{P["ink"]}"/>')
    dx = (x2 > x1) - (x2 < x1)
    dy = (y2 > y1) - (y2 < y1)
    if dx:
        out.append(f'<path d="M{x2 - 7 * dx} {y2 - 4}L{x2} {y2}L{x2 - 7 * dx} {y2 + 4}" fill="none" stroke="{P["ink"]}"/>')
    else:
        out.append(f'<path d="M{x2 - 4} {y2 - 7 * dy}L{x2} {y2}L{x2 + 4} {y2 - 7 * dy}" fill="none" stroke="{P["ink"]}"/>')


# columns
LX, LW = 24, 130
PX, PW = 266, 230
FX, FW = 608, 140
SX, SW = 860, 116
TOP, BH = 88, 96

box(LX, TOP, LW, BH, "LENDERS", ["Deposit tUSDC", "Pick a tranche"])
# pool with two tranches
out.append(f'<rect x="{PX}.5" y="40.5" width="{PW}" height="196" fill="none" stroke="{P["ink"]}"/>')
label("POOL", PX + 14, 66)
out.append(f'<rect x="{PX+14}.5" y="80.5" width="{PW-28}" height="68" fill="{P["paper"]}" stroke="{P["blue"]}"/>')
label("SENIOR", PX + 26, 104, fill=P["blue"])
sub("Paid first. Lower yield.", PX + 26, 126, maxw=PW - 52)
out.append(f'<rect x="{PX+14}.5" y="156.5" width="{PW-28}" height="68" fill="{P["paper"]}" stroke="{P["ink"]}"/>')
label("JUNIOR", PX + 26, 180)
sub("First loss. Higher yield.", PX + 26, 202, maxw=PW - 52)
box(FX, TOP, FW, BH, "FACILITY", ["One per startup", "Cap and due dates"])
box(SX, TOP, SW, BH, "STARTUP", ["Pays a share", "of revenue"])

# horizontal flows: forward at y=120, back at y=152
def pair(xa, xb, fwd, back):
    arrow(xa + 10, 120, xb - 10, 120)
    arrow(xb - 10, 152, xa + 10, 152)
    mid = (xa + xb) / 2
    label(fwd, mid, 112, "middle", size=11)
    label(back, mid, 174, "middle", size=11)

pair(LX + LW, PX, "DEPOSIT", "WITHDRAW")
pair(PX + PW, FX, "ADVANCE", "REPAYMENT")
pair(FX + FW, SX, "ADVANCE", "REPAY + PROOF")

# lower row
BY, BH2 = 292, 84
box(FX, BY, FW, BH2, "VERIFIER", ["UltraHonk proof", "One use a period"])
box(SX, BY, SW, BH2, "ORACLE", ["Signs revenue", "Mocked"], dashed=True)
arrow(FX + 70, TOP + BH, FX + 70, BY - 2)
label("VERIFY", FX + 82, 240, size=11)
arrow(SX + 58, BY - 2 + 2, SX + 58, TOP + BH + 2)
label("SIGNED REVENUE", SX + 46, 240, "end", size=11)

# waterfall note
label("WATERFALL", PX, 300)
sub("Each repayment fills Senior first, then Junior.", PX, 322)
out.append(f'<rect x="{PX}" y="340" width="8" height="8" fill="{P["brick"]}"/>')
sub("A default loss hits Junior first, then Senior.", PX + 16, 349)

svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img" '
       f'aria-label="Lenders deposit into a pool with Senior and Junior tranches. The pool advances funds to a facility, which pays a startup. '
       f'The startup repays with a zero-knowledge proof checked by a verifier. An oracle signs revenue.">'
       f'<rect width="{W}" height="{H}" fill="{P["paper"]}"/>{"".join(out)}</svg>\n')
write(BRAND / "diagrams" / "how-it-works.svg", svg)
svg_to_png(BRAND / "diagrams" / "how-it-works.svg", BRAND / "diagrams" / "how-it-works.png", W, H, transparent=False)
