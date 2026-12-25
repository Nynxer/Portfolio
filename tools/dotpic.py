#!/usr/bin/env python3
"""Turn photos into small dot-matrix colour grids for the site (dev-only feature).

    python3 tools/dotpic.py          # rebuilds js/photos.js from the list below

Only the tiny grids go into the repo, never the source photos. Needs Pillow (pip install pillow).
`python3 tools/dotpic.py --full` also writes img/photos/<key>.webp, the real picture behind the dots for the large view:
the same crop, at most 1600 px and about 200 KB, with all metadata (GPS included) left out.

Each entry: key -> (source image, crop box (l, t, r, b) or None, columns, background)
background: None (keep everything), "light" (flood-fill a white/grey backdrop from the edges),
"green" (drop green pixels, e.g. a cutting mat), "vignette" (fade the edges into the dark page; "vignette:0.5,0.35" moves its centre to x, y as fractions),
"mono" (1-bit screen capture, e.g. an e-paper menu: the dark text becomes lit dots, shading is evened out first)
"""
import json, os, sys
from PIL import Image, ImageEnhance, ImageOps, ImageFilter

SRC = os.environ.get("DOTPIC_SRC", "photos-src")   # keep originals outside the repo, or in a git-ignored folder
PHOTOS = {
    "me":       ("me-utrecht.jpg", (620, 820, 1659, 1640), 150, "vignette:0.52,0.42"),
    "me-tiger": ("me-tiger.jpg",   (120, 0, 2140, 1180), 140, "vignette:0.52,0.42"),
    "inkiniki-hand": ("inkiniki-hand.jpg", (0, 380, 1440, 1500), 140, "vignette"),
}

# The grids are stored as text a web server's gzip can shrink: each colour value as the difference from what its neighbours
# predict (left + above - above left, kept between them), red and blue also minus green's difference, written as one letter,
# or two for a big one. Nothing is lost. js/figure/photo.js (unpack) reads it back.
FIRST, PLAIN = 35, 90                 # letters from "#" on, without the backslash
def letter(z):
    if z < PLAIN: return chr(FIRST + z + (FIRST + z >= 92))
    return " " + letter(z - PLAIN) if z < 2 * PLAIN else "!" + letter(z - 2 * PLAIN)
def pack(w, h, px):
    steps = [[], [], []]
    for i in range(w * h):
        x, y, d = i % w, i // w, []
        for c in range(3):
            at = lambda n: px[3 * n + c]
            left = at(i - 1) if x else at(i - w) if y else 0
            above = at(i - w) if y else left
            corner = at(i - w - 1) if x and y else above
            d.append(at(i) - max(min(left, above), min(max(left, above), left + above - corner)))
        for c, v in enumerate((d[0] - d[1], d[1], d[2] - d[1])):
            v = (v + 128) % 256 - 128
            steps[c].append(letter(2 * v if v >= 0 else -2 * v - 1))
    return {"w": w, "h": h, "px": "".join(steps[1] + steps[0] + steps[2])}

def grid(path, crop, cols, bgmode):
    im = ImageOps.exif_transpose(Image.open(path)).convert("RGB")
    if crop: im = im.crop(crop)
    rows0 = max(1, round(cols * im.height / im.width))
    raw = im.resize((cols, rows0), Image.LANCZOS)   # background test on the untouched colours
    bgmode = bgmode or ""
    if bgmode == "mono":
        g = ImageOps.grayscale(im).resize((cols, rows0), Image.LANCZOS)
        bgl = g.filter(ImageFilter.GaussianBlur(cols / 10))            # the screen's own shading
        out = bytearray()
        for y in range(rows0):
            for x in range(cols):
                ink = g.getpixel((x, y)) / max(1, bgl.getpixel((x, y))) < 0.8   # clearly darker than its surroundings = text
                out += bytes((233, 251, 255) if ink else (0, 0, 0))
        return pack(cols, rows0, out)
    im = ImageOps.autocontrast(im, cutoff=1)
    im = ImageEnhance.Contrast(ImageEnhance.Color(im).enhance(1.25)).enhance(1.12)
    rows = max(1, round(cols * im.height / im.width))
    sm = im.resize((cols, rows), Image.LANCZOS)
    px = [[sm.getpixel((x, y)) for x in range(cols)] for y in range(rows)]
    bg = set()
    if bgmode == "green":
        for y in range(rows):
            for x in range(cols):
                r, g, b = raw.getpixel((x, y))
                if g - r > 30 and g > 60: bg.add((x, y))
    if bgmode == "light":   # flood-fill the light, grey background in from the edges
        light = lambda c: min(c) > 175 and max(c) - min(c) < 40
        todo = [(x, y) for x in range(cols) for y in (0, rows - 1)] + [(x, y) for y in range(rows) for x in (0, cols - 1)]
        while todo:
            x, y = todo.pop()
            if (x, y) in bg or not (0 <= x < cols and 0 <= y < rows) or not light(px[y][x]): continue
            bg.add((x, y)); todo += [(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)]
    if bgmode.startswith("vignette"):   # radial fade to black, so the photo melts into the page
        cx, cy = map(float, bgmode.split(":")[1].split(",")) if ":" in bgmode else (.5, .52)
        for y in range(rows):
            for x in range(cols):
                dx, dy = (x + .5) / cols - cx, (y + .5) / rows - cy
                k = max(0.0, min(1.0, 1.5 - 2.1 * (dx * dx * 1.45 + dy * dy * 1.5) ** 0.5))
                k = k * k * (3 - 2 * k)
                r, g, b = px[y][x]; px[y][x] = (int(r * k), int(g * k), int(b * k))
                if max(px[y][x]) < 10: bg.add((x, y))
    out = bytearray()
    for y in range(rows):
        for x in range(cols):
            r, g, b = (0, 0, 0) if (x, y) in bg else px[y][x]   # 0,0,0 = empty dot
            if (x, y) not in bg and r == g == b == 0: r = g = b = 1
            out += bytes((r, g, b))
    return pack(cols, rows, out)

PEOPLE = {"me", "me-tiger"}   # photos of people stay dots on purpose: no web version of these, ever

def full(path, crop, key, root):
    if key in PEOPLE: return print(f"no full photo for {key}: photos of people stay dots")
    im = ImageOps.exif_transpose(Image.open(path)).convert("RGB")
    if crop: im = im.crop(crop)
    clean = Image.new("RGB", im.size); clean.paste(im)      # pixels only: no EXIF, GPS, colour profile or comments
    clean.thumbnail((1600, 1600), Image.LANCZOS)
    os.makedirs(os.path.join(root, "img", "photos"), exist_ok=True)
    out = os.path.join(root, "img", "photos", key + ".webp")
    for q in range(82, 30, -6):
        clean.save(out, "WEBP", quality=q, method=6)
        if os.path.getsize(out) <= 200_000: break
    print(f'full: {{ src: "img/photos/{key}.webp", w: {clean.width}, h: {clean.height} }}   ({os.path.getsize(out) // 1000} KB)')

def main():
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    try:   # grids whose original isn't on this machine are kept as they are in js/photos.js
        old = open(os.path.join(root, "js", "photos.js")).read()
        old = json.loads(old[old.index("NK.photos = ") + 12:].strip().rstrip(";"))
    except (OSError, ValueError):
        old = {}
    data = {}
    for k, (f, c, n, d) in PHOTOS.items():
        if os.path.exists(os.path.join(SRC, f)):
            data[k] = grid(os.path.join(SRC, f), c, n, d)
            if "--full" in sys.argv: full(os.path.join(SRC, f), c, k, root)
        elif k in old: data[k] = old[k]; print(f"kept {k} (no {SRC}/{f} here)")
        else: sys.exit(f"missing {SRC}/{f}")
    with open(os.path.join(root, "js", "photos.js"), "w") as fh:
        fh.write("/* GENERATED by tools/dotpic.py: dot-matrix photo grids (RGB, 0,0,0 = empty). Fetched when the first figure is shown; js/figure/photo.js reads them. */\n")
        fh.write("window.NK = window.NK || {};\nNK.photos = " + json.dumps(data, separators=(",", ":")) + ";\n")
    print("wrote js/photos.js", {k: (v["w"], v["h"]) for k, v in data.items()})

if __name__ == "__main__":
    main()
