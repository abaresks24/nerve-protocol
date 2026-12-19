"""Render a captured terminal session (ANSI) to a PNG in the brand's dark terminal look."""
from __future__ import annotations
import html, re, sys, tempfile
from pathlib import Path
from lib import PALETTE as P, FONTS
from render import shot

def convert(text: str) -> str:
    out, fg, bold = [], None, False
    def span(s):
        st = f"color:{fg};" if fg else ""
        st += "font-weight:500;" if bold else ""
        return f'<span style="{st}">{html.escape(s)}</span>' if st else html.escape(s)
    pos = 0
    for m in re.finditer(r"\x1b\[([0-9;]*)m", text):
        out.append(span(text[pos:m.start()])); pos = m.end()
        code = m.group(1)
        if code in ("0", ""): fg, bold = None, False
        elif code.startswith("1;38;2;"): bold = True; r, g, b = code.split(";")[-3:]; fg = f"rgb({r},{g},{b})"
        elif code.startswith("38;2;"): r, g, b = code.split(";")[-3:]; fg = f"rgb({r},{g},{b})"
        elif code == "1": bold = True
        elif code == "39": fg = None
    out.append(span(text[pos:]))
    return "".join(out)

def render(txt: Path, out: Path, lines: slice, width: int = 1100):
    raw = txt.read_text(errors="replace").replace("\r", "")
    rows = raw.split("\n")[lines]
    body = convert("\n".join(rows))
    n = len(rows)
    font = FONTS.resolve().as_uri()
    page = f"""<!doctype html><meta charset=utf-8><style>
@font-face{{font-family:Plex;font-weight:400;src:url({font}/ibm-plex-mono-latin-400-normal.woff2)}}
@font-face{{font-family:Plex;font-weight:500;src:url({font}/ibm-plex-mono-latin-500-normal.woff2)}}
html,body{{margin:0;background:{P['ink']}}}
pre{{margin:0;padding:28px 32px;font:400 15px/22px Plex,monospace;color:{P['paper']};white-space:pre;width:{width-64}px}}
</style><pre>{body}</pre>"""
    h = n * 22 + 56
    f = Path(tempfile.mkstemp(suffix=".html")[1]); f.write_text(page)
    shot(f, out, width, h, scale=2)

if __name__ == "__main__":
    a, b = int(sys.argv[3]), int(sys.argv[4])
    render(Path(sys.argv[1]), Path(sys.argv[2]), slice(a, b))
