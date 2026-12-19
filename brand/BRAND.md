# Nerve Protocol brand guide

Source mark: `brand/source/nerve-logo.png`, supplied. Everything else here is derived from it.

## Logo

![Nerve Protocol](logo/nerve-horizontal-blue-512.png)

The symbol is ten round nodes joined by links. Three branches, one detached dot. The dot is the upper twin of the lower right branch. Nodes have radius 24, links are 27 wide, on a 262 by 296 unit grid. It was redrawn from the PNG as parametric geometry, not traced. Overlaid on the source the intersection over union is 0.94; the difference is mostly the source's softer inner corners.

| File | Use |
|---|---|
| `logo/nerve-symbol-{blue,black,white}.svg` | mark alone |
| `logo/nerve-horizontal-{blue,black,white}.svg` | mark and wordmark |
| `logo/*-512.png`, `*-1024.png` | raster exports, transparent |
| `logo/favicon.svg`, `favicon-16.png`, `favicon-32.png`, `apple-touch-icon-180.png` | favicons |

**Wordmark.** `Nerve` in Schibsted Grotesk Medium, tracking -2%. `PROTOCOL` in IBM Plex Mono Medium, capitals, tracked until both lines have the same width. That equal width is the lockup rule. Text in the SVGs is outlined, so no font is needed to display them.

**Clear space.** One node diameter (16% of the symbol height) on every side.
**Minimum size.** Symbol 16 px or 4 mm. Horizontal lockup 200 px or 40 mm wide. Below that, use the symbol alone.
**Colour.** Blue on paper or mist. White on blue, on the texture, or on ink. Black (ink) for one-colour print. Never recolour, outline, rotate or add effects.

## Palette

| Token | Hex | Role |
|---|---|---|
| `blue` | `#1F5FD6` | signature. Links, actions, key figures, the mark |
| `blue-deep` | `#123A8A` | hover, the dense part of the texture |
| `blue-light` | `#7BA0EA` | accent on dark surfaces (terminal) |
| `paper` | `#F4F6FA` | page background. Cold off-white |
| `mist` | `#C9D4E6` | hairlines, table headers. The grey-blue of the logo background |
| `ink` | `#0E1526` | text |
| `ink-soft` | `#4B566C` | secondary text, labels |
| `brick` | `#A23B2C` | the only alert colour. Defaults and losses, nothing else |
| `brick-light` | `#E4806F` | the same alert hue, lifted for dark surfaces |

Sampled from the source: the blue mass reads `#0C4BAC` to `#1F63CF`, the light field `#C5D1E1`. `blue` is set a little lighter than the darkest sample so it holds as text on paper.

### Contrast, WCAG 2.1 AA

Computed by `build/build_tokens.py`. Every pair used in the repo is listed. Body text needs 4.5.

| Foreground | Background | Use | Ratio | Needs | |
|---|---|---|---:|---:|---|
| `ink` #0E1526 | `paper` #F4F6FA | body text | 16.82 | 4.5 | pass |
| `ink-soft` #4B566C | `paper` #F4F6FA | secondary text, labels | 6.82 | 4.5 | pass |
| `blue` #1F5FD6 | `paper` #F4F6FA | links, [actions], key figures | 5.29 | 4.5 | pass |
| `blue-deep` #123A8A | `paper` #F4F6FA | link hover | 9.71 | 4.5 | pass |
| `brick` #A23B2C | `paper` #F4F6FA | default and loss states | 6.07 | 4.5 | pass |
| `ink` #0E1526 | `mist` #C9D4E6 | text on table header rows | 12.17 | 4.5 | pass |
| `ink-soft` #4B566C | `mist` #C9D4E6 | labels on table header rows | 4.93 | 4.5 | pass |
| `paper` #F4F6FA | `blue` #1F5FD6 | inverted text on solid blue | 5.29 | 4.5 | pass |
| `paper` #F4F6FA | `blue-deep` #123A8A | inverted text on deep blue | 9.71 | 4.5 | pass |
| `blue-light` #7BA0EA | `ink` #0E1526 | terminal: accent on dark | 6.98 | 4.5 | pass |
| `paper` #F4F6FA | `ink` #0E1526 | terminal: text on dark | 16.82 | 4.5 | pass |
| `mist` #C9D4E6 | `ink` #0E1526 | terminal: secondary text on dark | 12.17 | 4.5 | pass |
| `brick-light` #E4806F | `ink` #0E1526 | terminal: default state on dark | 6.60 | 4.5 | pass |

## Type

Commercial faces go first in every `font-family`, free ones behind them. Only the free ones are in the repo.

| Role | Intended | Shipped (SIL OFL) |
|---|---|---|
| Headings, key figures | FK Grotesk | Schibsted Grotesk, 500 |
| Text | Untitled Sans | Hanken Grotesk, 400 and 500 |
| Labels, amounts, code | FK Grotesk Mono | IBM Plex Mono, 400 and 500 |

Six sizes, nothing else: 12 / 16 (mono labels, capitals, +8%), 14 / 20 (tables), 16 / 24 (body), 20 / 28 (lead, -1%), 32 / 36 (headings, -2%), 56 / 56 (display and key figures, -2.5%).

**Numbers.** Amounts, rates and dates are tabular and right-aligned. Schibsted Grotesk has a `tnum` feature and carries the large key figures. The Hanken Grotesk file as shipped has none, so amounts in running text and tables use IBM Plex Mono, which is tabular by construction.

## Texture

A blue mass dissolving into grey-blue, with fine grain. Built in SVG: ellipses, `feGaussianBlur`, then `feTurbulence` composited as grain. No raster in the file. Used on the README banner, the OG image and a dashboard hero. Never behind running text. The generator is `grain_texture()` in `build/lib.py`.

## Components

- **Actions** are bracketed mono text: `[Deposit]`, `[Open facility]`, `[View on explorer]`. No filled buttons.
- **Key figures**: a mono capital label above a large tabular number. `SENIOR RETURN` over `+1.00%`.
- **Tables** have 1 px hairlines in `mist` and no card, no shadow.
- **States** are mono text, optionally after an 8 px square: `ACTIVE`, `REPAID`, `DEFAULTED`. Only `DEFAULTED` is red.
- **Shape.** Radius 0 to 2 px. One hairline weight.
- **Diagram.** Rectangular nodes, thin arrows, outlined mono labels. `diagrams/how-it-works.svg`.

## Voice

Short and declarative. Sentences of four to ten words. Figures instead of adjectives. Say what is mocked and what is testnet, every time it matters. No investors, partners or logo bands that do not exist.

> Capital is the nerve of war.
> Revenue-based financing for fintechs worldwide. Repaid pro rata. Proven in zero-knowledge.

The line plays on « l'argent est le nerf de la guerre ».

## Do and do not

| Do | Do not |
|---|---|
| Left-align text. Let whitespace carry the layout | Centre a hero with two buttons |
| Write `[View on explorer]` | Draw a button, a pill or a badge |
| Use one hairline between rows | Use cards with shadows |
| Show the number, then the label | Put an icon next to a heading |
| Use `brick` for a default or a loss | Use red for emphasis, or any second accent |
| Keep the texture to one banner or hero | Put it behind a paragraph |
| Say "testnet" and "mocked" in plain words | Add shields.io badges or status chips |

## Files

```
brand/
  source/         the supplied PNG
  logo/           SVG, PNG, favicons
  og/             og-image 1200x630, readme-banner 1280x400
  diagrams/       how-it-works.svg
  fonts/          woff2 and OFL licences
  screenshots/    README images
  tokens.css  tokens.json  contrast.md
  build/          generators (Python 3, fonttools, uharfbuzz, Chrome). Outputs are committed
```

Rebuild: `pip install fonttools brotli uharfbuzz`, then `python3 brand/build/build_all.py`.
