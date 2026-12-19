"""Page background for the website: the logo's blue mass, graded from signature
blue at the top to deep blue below, with fine grain. Never lighter than the
signature blue behind running text (paper on #1F5FD6 is 5.3:1)."""
from __future__ import annotations
from lib import *

P = PALETTE
W, H = 1600, 1200
sd = 120
svg = (
    f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" preserveAspectRatio="xMidYMin slice">'
    f'<defs>'
    f'<linearGradient id="g" x1="0" y1="0" x2="0" y2="1">'
    f'<stop offset="0" stop-color="{P["blue"]}"/><stop offset="0.55" stop-color="#18489F"/>'
    f'<stop offset="1" stop-color="{P["blue-deep"]}"/></linearGradient>'
    f'<filter id="f" filterUnits="userSpaceOnUse" x="0" y="0" width="{W}" height="{H}" color-interpolation-filters="sRGB">'
    f'<feGaussianBlur in="SourceGraphic" stdDeviation="{sd}" result="b"/>'
    f'<feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="41" stitchTiles="stitch" result="n"/>'
    f'<feColorMatrix in="n" type="matrix" values="0.33 0.33 0.33 0 0  0.33 0.33 0.33 0 0  0.33 0.33 0.33 0 0  0 0 0 0 1" result="gr"/>'
    f'<feComposite in="b" in2="gr" operator="arithmetic" k1="0" k2="1" k3="0.16" k4="-0.08"/>'
    f'</filter>'
    f'<clipPath id="c"><rect width="{W}" height="{H}"/></clipPath></defs>'
    f'<g clip-path="url(#c)"><g filter="url(#f)">'
    f'<rect x="{-W}" y="{-H}" width="{3*W}" height="{3*H}" fill="{P["blue-deep"]}"/>'
    f'<rect x="{-W}" y="{-H}" width="{3*W}" height="{H*1.9:.0f}" fill="url(#g)"/>'
    f'<ellipse cx="{W*0.12:.0f}" cy="{H*0.18:.0f}" rx="{W*0.38:.0f}" ry="{H*0.30:.0f}" fill="{P["blue"]}"/>'
    f'<ellipse cx="{W*0.92:.0f}" cy="{H*0.10:.0f}" rx="{W*0.26:.0f}" ry="{H*0.22:.0f}" fill="#2B6BE0" opacity="0.8"/>'
    f'</g></g></svg>\n'
)
write(BRAND / "page-bg.svg", svg)
