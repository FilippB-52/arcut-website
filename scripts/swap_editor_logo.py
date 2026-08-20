#!/usr/bin/env python3
"""Replace the generated wordmark in a UI render with the real Ar/Cut logo.

These screens come out of an image model, so their "ar/cut" is an invented
lookalike — wrong letterforms, wrong slash, wrong weights, and it differs from
render to render. Everything else is already on-palette, so the fix is local:
erase that one wordmark and stamp assets/arcut-logo.png in its place.

Nothing here is hardcoded to a particular render. Three measurements are taken
off the pixels each time:

  ink      bounding box of the generated wordmark — a luminance threshold over
           the top-left corner, where the sidebar background sits around 20/255
           and the glyphs run well past 60.
  letter   height of the leading "a" in each wordmark, taken as the vertical
           extent of the leftmost fifth of the ink. Matching *that* rather than
           the full bounding box is what makes the swap read as the same size:
           the real logo's slash overhangs its letters far more than a
           generated one's does, so matching outer boxes lands the type ~15%
           small.
  patch    the flattest same-height window of background further along the
           sidebar, picked by lowest peak luminance so a stray UI element can
           never be sampled into the fill.

Copying the fill from the same rows brings the background's grain and level
along with it, and a feathered mask keeps the seam out of sight.

    python3 scripts/swap_editor_logo.py <in.png> <out.png>
"""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

LOGO = 'assets/arcut-logo.png'
SEARCH = (0.09, 0.06)     # fraction of W/H to hunt the wordmark in, from top-left
THRESH = 60               # luminance that separates glyph from sidebar
LEAD = 0.23               # fraction of the ink width that is the leading "a"
PAD = 7                   # margin around the ink, to catch faint antialiasing
FEATHER = 5


def luminance(img):
    return np.asarray(img.convert('RGB'), np.float32) @ [0.2126, 0.7152, 0.0722]


def ink_box(lum, w, h):
    sub = lum[0:round(h * SEARCH[1]), 0:round(w * SEARCH[0])]
    ys, xs = np.nonzero(sub > THRESH)
    if not len(xs):
        raise SystemExit('no wordmark found in the top-left search window')
    return xs.min(), ys.min(), xs.max(), ys.max()


def lead_rows(mask2d, x0, x1):
    """Vertical extent of the leading letter — same measure on render and logo."""
    seg = mask2d[:, x0:x0 + max(1, round((x1 - x0 + 1) * LEAD))]
    rows = np.nonzero(seg.max(1))[0]
    return rows.min(), rows.max()


def clean_patch_x(lum, box, w):
    """Flattest background window at the same rows, to the right of the ink.

    Bounded by the same search window the wordmark was found in, so the sample
    can never wander out of the sidebar and into the main content, which sits
    at a different level.
    """
    bw, y0, y1 = box[2] - box[0], box[1], box[3]
    start, stop = box[2] + 12, round(w * SEARCH[0]) - bw
    if stop <= start:
        raise SystemExit('no room beside the wordmark to sample a fill from')
    return min(range(start, stop, 4), key=lambda x: lum[y0:y1, x:x + bw].max())


def swap(src_path, out_path):
    img = Image.open(src_path).convert('RGB')
    lum = luminance(img)

    ix0, iy0, ix1, iy1 = ink_box(lum, img.width, img.height)
    box = (ix0 - PAD, iy0 - PAD, ix1 + PAD, iy1 + PAD)
    w, h = box[2] - box[0], box[3] - box[1]

    # measured inside the ink box only — the same columns lower down the
    # sidebar hold nav icons, which would swallow the measurement whole
    r_top, r_bot = lead_rows((lum > THRESH)[iy0:iy1 + 1], ix0, ix1)
    r_top, r_bot = r_top + iy0, r_bot + iy0

    px = clean_patch_x(lum, box, img.width)
    patch = img.crop((px, box[1], px + w, box[3]))
    mask = Image.new('L', (w, h), 0)
    ImageDraw.Draw(mask).rectangle((FEATHER, FEATHER, w - FEATHER, h - FEATHER), fill=255)
    img.paste(patch, box[:2], mask.filter(ImageFilter.GaussianBlur(FEATHER * 0.6)))

    logo = Image.open(LOGO).convert('RGBA')
    alpha = np.asarray(logo)[..., 3] > 30
    lx0 = np.nonzero(alpha.max(0))[0].min()
    l_top, l_bot = lead_rows(alpha, lx0, np.nonzero(alpha.max(0))[0].max())

    s = (r_bot - r_top + 1) / (l_bot - l_top + 1)
    logo = logo.resize((round(logo.width * s), round(logo.height * s)), Image.LANCZOS)

    # anchor on the leading letter, so the type sits where the old type sat
    x = round(ix0 - lx0 * s)
    y = round(r_top - l_top * s)
    img.paste(logo, (x, y), logo)

    img.save(out_path)
    print('%s\n  ink %d,%d..%d,%d   lead %dpx   patch x=%d   logo %dx%d @ %d,%d'
          % (out_path, ix0, iy0, ix1, iy1, r_bot - r_top + 1, px,
             logo.width, logo.height, x, y))


if __name__ == '__main__':
    swap(sys.argv[1], sys.argv[2])
