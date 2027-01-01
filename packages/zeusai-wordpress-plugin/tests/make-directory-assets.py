#!/usr/bin/env python3
"""Generate the WordPress.org directory assets for ZeusAI AI-Readiness.

Brand: dark navy field, gold lightning bolt, light wordmark (the hub's
visual language). Outputs into the package's assets/ folder:

  banner-772x250.png, banner-1544x500.png, icon-128x128.png, icon-256x256.png

These four PNGs are WordPress.org SVN assets: after plugin approval they
are committed to the SVN assets/ folder (sibling of trunk/), never inside
the plugin ZIP. Requires Pillow and a bold sans font (DejaVu Sans Bold by
default). Run: python3 tests/make-directory-assets.py
"""
from PIL import Image, ImageDraw, ImageFont
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "assets"
BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
REG = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"

BG_TOP = (7, 11, 20)       # #070B14
BG_BOT = (13, 21, 38)      # #0D1526
GOLD = (255, 197, 61)      # #FFC53D
WHITE = (234, 240, 255)
MUTE = (147, 164, 196)
LINE = (38, 52, 82)


def gradient(w, h):
    img = Image.new("RGB", (w, h))
    px = img.load()
    for y in range(h):
        t = y / max(h - 1, 1)
        r = int(BG_TOP[0] + (BG_BOT[0] - BG_TOP[0]) * t)
        g = int(BG_TOP[1] + (BG_BOT[1] - BG_TOP[1]) * t)
        b = int(BG_TOP[2] + (BG_BOT[2] - BG_TOP[2]) * t)
        for x in range(w):
            px[x, y] = (r, g, b)
    return img


def bolt(draw, cx, cy, s, color):
    """Lightning bolt centred on (cx, cy); s = half-height."""
    pts = [
        (cx + 0.18 * s, cy - 1.00 * s),
        (cx - 0.42 * s, cy + 0.22 * s),
        (cx - 0.02 * s, cy + 0.22 * s),
        (cx - 0.18 * s, cy + 1.00 * s),
        (cx + 0.42 * s, cy - 0.22 * s),
        (cx + 0.02 * s, cy - 0.22 * s),
    ]
    draw.polygon(pts, fill=color)


def banner(w, h, path):
    img = gradient(w, h)
    d = ImageDraw.Draw(img)
    u = h / 250.0  # unit scale (design at 250 tall)
    d.rectangle([0, 0, w, max(2, int(3 * u))], fill=GOLD)
    mx, my, mr = int(118 * u), h // 2, int(74 * u)
    d.ellipse([mx - mr, my - mr, mx + mr, my + mr], outline=LINE, width=max(2, int(3 * u)))
    d.ellipse([mx - mr + 6 * u, my - mr + 6 * u, mx + mr - 6 * u, my + mr - 6 * u],
              outline=(58, 76, 116), width=max(1, int(2 * u)))
    bolt(d, mx, my, int(46 * u), GOLD)
    f_name = ImageFont.truetype(BOLD, int(64 * u))
    f_sub = ImageFont.truetype(BOLD, int(25 * u))
    tx = int(228 * u)
    d.text((tx, int(52 * u)), "ZeusAI", font=f_name, fill=WHITE)
    name_w = d.textlength("ZeusAI", font=f_name)
    d.text((tx + name_w + 16 * u, int(84 * u)), "AI-READINESS", font=f_sub, fill=GOLD)

    def fit(text, y, start_size):
        size = start_size
        while size > 10:
            f = ImageFont.truetype(REG, int(size * u))
            if d.textlength(text, font=f) <= w - tx - int(28 * u):
                d.text((tx, y), text, font=f, fill=MUTE)
                return
            size -= 1
        d.text((tx, y), text, font=ImageFont.truetype(REG, int(10 * u)), fill=MUTE)

    fit("See how AI search reads your site.", int(140 * u), 24)
    fit("Free scan  ·  llms.txt  ·  AI-crawler guidance  ·  JSON-LD", int(178 * u), 24)
    img.save(path, "PNG", optimize=True)
    print(path, img.size)


def icon(size, path):
    ss = 4  # supersample
    S = size * ss
    img = gradient(S, S)
    d = ImageDraw.Draw(img)
    r = int(S * 0.20)
    d.rounded_rectangle([int(S * 0.04), int(S * 0.04), int(S * 0.96), int(S * 0.96)],
                        radius=r, outline=LINE, width=int(S * 0.02))
    bolt(d, S // 2, S // 2, int(S * 0.34), GOLD)
    img = img.resize((size, size), Image.LANCZOS)
    img.save(path, "PNG", optimize=True)
    print(path, img.size)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    banner(1544, 500, OUT / "banner-1544x500.png")
    banner(772, 250, OUT / "banner-772x250.png")
    icon(256, OUT / "icon-256x256.png")
    icon(128, OUT / "icon-128x128.png")
