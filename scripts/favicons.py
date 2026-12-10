#!/usr/bin/env python3
"""Build the site's favicons from the app icon, assets/img/icon.svg.

    python3 scripts/favicons.py

Writes, all under assets/img/ except favicon.ico, which browsers also look for at the site root:
  favicon.svg            the icon with rounded corners and a lifted background (see below)
  favicon-48/96/192.png  PNG fallbacks of favicon.svg, transparent outside the rounded corners
  /favicon.ico           16, 32 and 48 px, for old browsers and anything that asks for /favicon.ico

apple-touch-icon.png stays square and opaque: iOS rounds it itself, and a transparent one gets a black or white plate.

Why the background is lifted: Safari puts a white tile behind a favicon it judges too low in contrast against its tab
bar (#282828 in dark mode). The app icon's navy edge is nearly that colour, so once the corners are transparent the
favicon would get the white box. Brighter background stops and a faint light rim keep the tile's own edge visible.

Needs Google Chrome (renders the SVG) and Pillow (scales and writes the PNGs and the ICO).
"""
import re
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
IMG = ROOT / "assets" / "img"
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"

SIZE = 848            # icon.svg's own viewBox
RADIUS = 190          # about 22% of the side, the same rounding as the header logo and the app icon
PNG_SIZES = (48, 96, 192)
ICO_SIZES = (16, 32, 48)

# icon.svg's background stops, and the lighter ones the favicon uses instead
BACKGROUND = {
    '<stop offset="0" stop-color="#1d2836"/>': '<stop offset="0" stop-color="#3b5270"/>',
    '<stop offset="0.62" stop-color="#0d1219"/>': '<stop offset="0.62" stop-color="#1f2c3d"/>',
    '<stop offset="1" stop-color="#1a0f0a"/>': '<stop offset="1" stop-color="#4a2412"/>',
}
RIM = (f'<rect x="6" y="6" width="{SIZE - 12}" height="{SIZE - 12}" rx="{RADIUS - 6}" fill="none" '
       'stroke="#ffffff" stroke-opacity="0.22" stroke-width="12"/>')


def favicon_svg(icon: str) -> str:
    for old, new in BACKGROUND.items():
        if old not in icon:
            sys.exit(f"icon.svg no longer has {old}: update BACKGROUND in {Path(__file__).name}")
        icon = icon.replace(old, new)
    clip = f'<clipPath id="round"><rect width="{SIZE}" height="{SIZE}" rx="{RADIUS}"/></clipPath>\n</defs>'
    icon = icon.replace("</defs>", clip, 1)
    head, body = icon.split("</defs>", 1)
    body = body.rsplit("</svg>", 1)[0]
    return f'{head}</defs>\n<g clip-path="url(#round)">{body}</g>\n{RIM}\n</svg>\n'


def render(svg: Path, out: Path, px: int) -> None:
    """Draw the SVG at px x px with a transparent background using headless Chrome."""
    page = out.with_suffix(".html")
    page.write_text(f'<html><body style="margin:0;background:transparent">'
                    f'<img src="{svg.as_uri()}" width="{px}" height="{px}" style="display:block"></body></html>')
    subprocess.run([CHROME, "--headless", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1",
                    "--default-background-color=00000000", f"--window-size={px},{px}",
                    f"--screenshot={out}", page.as_uri()], check=True, capture_output=True)


def main() -> None:
    svg = IMG / "favicon.svg"
    svg.write_text(favicon_svg((IMG / "icon.svg").read_text()))
    with tempfile.TemporaryDirectory() as tmp:
        big = Path(tmp) / "favicon-1024.png"
        render(svg, big, 1024)
        master = Image.open(big).convert("RGBA")
        if master.getpixel((0, 0))[3] != 0:
            sys.exit("Chrome drew an opaque corner: the favicon must be transparent outside the rounded square")
        for px in PNG_SIZES:
            master.resize((px, px), Image.LANCZOS).save(IMG / f"favicon-{px}.png", optimize=True)
        master.resize((256, 256), Image.LANCZOS).save(ROOT / "favicon.ico", sizes=[(s, s) for s in ICO_SIZES])
    print("Wrote", ", ".join(["assets/img/favicon.svg"] + [f"assets/img/favicon-{px}.png" for px in PNG_SIZES]
                             + ["favicon.ico"]))


if __name__ == "__main__":
    main()
