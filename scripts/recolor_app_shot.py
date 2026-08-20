#!/usr/bin/env python3
"""Recolour an Ar/Cut app screenshot from the product palette into the site's.

The app ships a warm brown-black neutral ramp with a mint accent; the site is a
cool blue-black with cyan. Structure, type and layout are left untouched — only
the palette is remapped, per pixel:

  neutrals  luminance is looked up against a ramp built from the site's own
            dark tokens, so #0C0B09 -> #08090C, #1A1613 -> #0F1218 and so on.
            Using luminance (not hue) keeps every border, shadow and antialiased
            glyph edge exactly where it was.
  accent    saturated pixels keep their saturation and value but take the cyan
            hue. Blending in on a smoothstep of saturation means antialiased
            edges around mint text cross over gradually instead of fringing.
"""
import sys
import numpy as np
from PIL import Image, ImageFilter

# source luminance -> site colour. Anchored on the tokens in css/style.css.
RAMP = [
    (0,   (0x00, 0x00, 0x00)),
    (9,   (0x05, 0x06, 0x0A)),   # top bar      #090909
    (11,  (0x08, 0x09, 0x0C)),   # page ground  #0C0B09 -> --bg
    (22,  (0x0F, 0x12, 0x18)),   # sidebar      #1A1613
    (32,  (0x16, 0x1A, 0x21)),   # cards        #241F1B -> ~--layer
    (131, (0x8B, 0x93, 0xA1)),   # muted UI     #86827F
    (250, (0xE9, 0xEC, 0xF1)),   # near-white   #FAFAFA -> ~--text
    (255, (0xFF, 0xFF, 0xFF)),
]
ACCENT_DST = 186.3               # --cyan #00E5FF, degrees
SAT_LO, SAT_HI = 0.12, 0.34      # crossover band from neutral to colour


def hsv2rgb(h, s, v):
    i = np.floor(h * 6.0).astype(np.int32)
    f = h * 6.0 - i
    p, q, t = v * (1 - s), v * (1 - f * s), v * (1 - (1 - f) * s)
    i %= 6
    pick = lambda *c: np.select([i == n for n in range(6)], c)
    return np.stack([pick(v, q, p, p, t, v),
                     pick(t, v, v, q, p, p),
                     pick(p, p, t, v, v, q)], axis=-1)


def recolour(img, accent_src, accent_tol):
    """accent_src/accent_tol (degrees) select which hues are the app's accent.

    Only pixels inside that window are rotated onto the site's cyan. Anything
    else colourful keeps its own hue untouched — which matters the moment a
    screenshot contains real video: the editor's preview and clip thumbnails
    are full-colour footage, and a blanket hue rotation would repaint the
    footage along with the UI.
    """
    a = np.asarray(img.convert('RGB'), dtype=np.float32) / 255.0
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    mx, mn = a.max(-1), a.min(-1)
    d = mx - mn
    sat = np.where(mx > 1e-6, d / np.maximum(mx, 1e-6), 0.0)

    safe = np.maximum(d, 1e-6)
    rc, gc, bc = (mx - r) / safe, (mx - g) / safe, (mx - b) / safe
    hue = np.where(mx == r, bc - gc, np.where(mx == g, 2.0 + rc - bc, 4.0 + gc - rc))
    hue = (hue / 6.0) % 1.0

    lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) * 255.0
    xs = [p[0] for p in RAMP]
    neutral = np.stack([np.interp(lum, xs, [p[1][c] for p in RAMP]) / 255.0
                        for c in range(3)], axis=-1)

    # shortest angular distance to the source accent, in degrees
    dist = np.abs((hue * 360.0 - accent_src + 180.0) % 360.0 - 180.0)
    inwin = np.clip(1.0 - (dist - accent_tol * 0.6) / max(accent_tol * 0.4, 1e-6), 0, 1)
    inwin = (inwin * inwin * (3 - 2 * inwin))[..., None]

    shifted = hsv2rgb(np.full_like(mx, ACCENT_DST / 360.0), sat, mx)
    colour = a * (1 - inwin) + shifted * inwin

    w = np.clip((sat - SAT_LO) / (SAT_HI - SAT_LO), 0, 1)
    w = (w * w * (3 - 2 * w))[..., None]          # smoothstep, no fringing
    out = neutral * (1 - w) + colour * w
    return Image.fromarray(np.clip(out * 255, 0, 255).astype(np.uint8))


def fit(img, aspect, anchor=(0.0, 0.0)):
    """Crop to an aspect ratio, never scaling up to reach it.

    Anchored rather than centred, because this screenshot cannot lose its
    edges: centring horizontally slices the sidebar in half, and centring
    vertically cuts the top bar. Anchor (0,0) keeps both and spends the crop
    on the empty space bottom-right instead.
    """
    w, h = img.size
    ax, ay = anchor
    if w / h > aspect:
        nw = int(round(h * aspect))
        x = int(round((w - nw) * ax))
        box = (x, 0, x + nw, h)
    else:
        nh = int(round(w / aspect))
        y = int(round((h - nh) * ay))
        box = (0, y, w, y + nh)
    return img.crop(box)


def resample(img, size):
    """Land on exactly `size`, sharpening only when pixels were invented.

    A render that arrives larger than the slot still has to come down to it:
    left at source density a 5504px screenshot ships megabytes to fill a
    2224px box. Downscaling needs no unsharp — Lanczos averaging keeps the
    edges. Upscaling does: it softens 1px UI borders and thin type, and this
    puts the edge back without the halo a heavier radius would leave.
    """
    if size == img.size:
        return img
    out = img.resize(size, Image.LANCZOS)
    if size[0] <= img.size[0]:
        return out
    return out.filter(ImageFilter.UnsharpMask(radius=1.1, percent=72, threshold=2))


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    # a bare --flag reads as --flag=1
    opts = dict((o[2:].split('=') + ['1'])[:2] for o in sys.argv[1:] if o.startswith('--'))
    src = Image.open(args[0])
    # --raw: the render is already in the site's colours, and remapping one of
    # those drags its neutrals off a second time
    tinted = src if opts.get('raw') else recolour(
        src, float(opts.get('accent', 155)), float(opts.get('tol', 40)))
    for spec in args[1:]:
        pre = None
        if '@' in spec:                       # path=WxH@x0,y0,x1,y1
            spec, rect = spec.split('@')
            pre = tuple(int(v) for v in rect.split(','))
        path, dims = spec.split('=')
        tw, th = (int(v) for v in dims.split('x'))
        base = tinted.crop(pre) if pre else tinted
        out = resample(fit(base, tw / th), (tw, th))
        # WebP at 92 is ~80% lighter than PNG here and both crops are displayed
        # at under half their pixel size, so the downscale averages away any
        # artefact long before it reaches a screen.
        out.save(path, quality=92, method=6)
        print('%-34s %dx%d  (source %dx%d%s)' % (path, out.size[0], out.size[1],
                                                 *src.size, ', pre-cropped' if pre else ''))
