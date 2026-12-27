"""Refresh the generated files after adding pictures or scenarios. Optional.

    pip install pillow numpy
    python tools/refresh.py

Reads   scenarios.json and pics/
Writes  thumbs/              small copies for the picture wall
        assets/edge.webp     the painted book edge at the top of the page
        assets/tints.js      one colour per picture
        assets/local-copy.js a copy of the scenarios, so index.html also opens by double-click
Never writes to scenarios.json or pics/.
"""
import json, math
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
CELL_W, CELL_H = 40, 300          # one page of the book edge, in pixels
PER_ROW = 200                     # pages side by side in edge.webp before a new row starts (book.js uses the same number)
THUMB = (300, 450)

M1 = np.array([[.4122214708, .5363325363, .0514459929], [.2119034982, .6806995451, .1073969566], [.0883024619, .2817188376, .6299787005]])
M2 = np.array([[.2104542553, .793617785, -.0040720468], [1.9779984951, -2.428592205, .4505937099], [.0259040371, .7827717662, -.808675766]])
M1I, M2I = np.linalg.inv(M1), np.linalg.inv(M2)


def to_oklab(rgb):
    x = rgb.astype(float) / 255
    x = np.where(x <= .04045, x / 12.92, ((x + .055) / 1.055) ** 2.4)
    return np.cbrt(x @ M1.T) @ M2.T



def tint(im):
    """The picture's leading hue and strength, looking past skin tones."""
    lab = to_oklab(np.asarray(im.resize((52, 78), Image.BOX)))
    L, a, b = lab[..., 0], lab[..., 1], lab[..., 2]
    c, h = np.hypot(a, b), np.degrees(np.arctan2(b, a)) % 360
    edge = np.abs(np.arange(52) - 25.5) / 25.5
    w = (.45 + .55 * edge) * np.where((h > 25) & (h < 82) & (c < .13) & (L > .3), .22, 1)
    v = np.clip(c - .035, 0, None) ** 1.25 * w
    hist = np.bincount((h // 10).astype(int).ravel() % 36, v.ravel(), 36)
    smooth = sum(np.roll(hist, k) * g for k, g in ((-2, .25), (-1, .75), (0, 1), (1, .75), (2, .25)))
    peak = smooth.argmax() * 10 + 5
    ww = v * (np.abs((h - peak + 180) % 360 - 180) < 25)
    if ww.sum() / ww.size < .00095:      # close to black and white
        return round(float(peak)) % 360, 0
    r = np.radians(h)
    hue = math.degrees(math.atan2((np.sin(r) * ww).sum(), (np.cos(r) * ww).sum())) % 360
    return round(hue) % 360, round(float((c * ww).sum() / ww.sum()), 3)


def sliver(im, h, c):
    """The middle of the picture, dyed in its own colour."""
    s = im.resize((520, 780)).crop((208, 0, 312, 780)).resize((CELL_W, CELL_H), Image.LANCZOS)
    g = np.asarray(s.convert('L')).astype(float) / 255
    L = .24 + .56 * np.clip(g * .85 + .1, 0, 1)
    chroma = np.where(c == 0, .015, np.clip(c * 1.25, .12, .2)) * (1 - np.abs(L - .55) * .9)
    lab_c = np.broadcast_to(chroma, L.shape)
    out = np.stack([L, lab_c * math.cos(math.radians(h)), lab_c * math.sin(math.radians(h))], -1)
    x = np.clip(((out @ M2I.T) ** 3) @ M1I.T, 0, 1)
    return np.where(x <= .0031308, x * 12.92, 1.055 * x ** (1 / 2.4) - .055) * 255


def main():
    book = json.loads((ROOT / 'scenarios.json').read_text(encoding='utf-8'))
    (ROOT / 'thumbs').mkdir(exist_ok=True)
    # A WebP can be 16383 pixels wide at most, so a long book continues on the next row
    strip = Image.new('RGB', (CELL_W * min(len(book), PER_ROW), CELL_H * math.ceil(len(book) / PER_ROW)))
    tints = {}
    for i, d in enumerate(book):
        name = f"{d['n']:03d}.webp"
        im = Image.open(ROOT / 'pics' / name).convert('RGB')
        im.resize(THUMB, Image.LANCZOS).save(ROOT / 'thumbs' / name, quality=70, method=6)
        h, c = tint(im)
        tints[d['n']] = [h, c, i]
        strip.paste(Image.fromarray(sliver(im, h, c).astype('uint8')), (i % PER_ROW * CELL_W, i // PER_ROW * CELL_H))
    strip.save(ROOT / 'assets' / 'edge.webp', quality=58, method=6)
    small = lambda x: json.dumps(x, ensure_ascii=False, separators=(',', ':'))
    (ROOT / 'assets' / 'tints.js').write_text(f'window.TINTS={small(tints)};\n', encoding='utf-8')
    (ROOT / 'assets' / 'local-copy.js').write_text(f'window.BOOK={small(book)};\n', encoding='utf-8')
    print(f'{len(book)} scenarios refreshed')


if __name__ == '__main__':
    main()
