#!/usr/bin/env python3
"""Bake the app screenshot into the laptop mockup as one image.

Positioning the screenshot over the mockup with CSS percentages leaves a bright
rim: the glass sits at 103..779 x 14..471 in an 881x721 file, which is 11.80% /
2.08% / 76.62% / 63.25%, and those percentages land on fractional device pixels
at every viewport width. The browser antialiases the gap, and the mockup's own
wallpaper — which is bright — shows through as a hairline on all four sides.

Compositing here removes the failure mode instead of tuning it: the paste is
pixel-exact, overfills the glass by a couple of pixels so rounding cannot open a
gap, and ships as a single image, so there is no second element to misalign.

    python3 scripts/build_hero_laptop.py <app.png> <out.webp> [--accent=] [--tol=]
        [--precrop=x0,y0,x1,y1] [--scale=2.0] [--raw]

--raw skips the palette remap, for a screenshot that is already in the site's
colours; recolouring one of those drags its neutrals off a second time.
"""
import sys
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, __file__.rsplit('/', 1)[0])
from recolor_app_shot import recolour, fit

MOCKUP = 'assets/laptop-mockup.png'
GLASS = (103, 14, 779, 471)      # measured by gradient probes, not eyeballed
OVERFILL = 2                     # px of bleed under the bezel, kills rounding gaps
RADIUS = 9


def build(app_path, out_path, accent, tol, precrop, scale, raw=False):
    lap = Image.open(MOCKUP).convert('RGBA')
    app = Image.open(app_path) if raw else recolour(Image.open(app_path), accent, tol)
    if precrop:
        app = app.crop(precrop)

    x0, y0, x1, y1 = GLASS
    box = (x0 - OVERFILL, y0 - OVERFILL, x1 + OVERFILL, y1 + OVERFILL)
    tw, th = box[2] - box[0], box[3] - box[1]

    # scale the whole composite first, so the screenshot is resampled once,
    # straight to its final pixel size, rather than down then back up
    S = scale
    lap = lap.resize((round(lap.width * S), round(lap.height * S)), Image.LANCZOS)
    box = tuple(round(v * S) for v in box)
    tw, th = box[2] - box[0], box[3] - box[1]

    app = fit(app, tw / th, anchor=(0.0, 0.0))
    if tw > app.width:
        app = app.resize((tw, th), Image.LANCZOS).filter(
            ImageFilter.UnsharpMask(radius=1.1, percent=70, threshold=2))
    else:
        app = app.resize((tw, th), Image.LANCZOS)

    mask = Image.new('L', (tw, th), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, tw - 1, th - 1),
                                           radius=round(RADIUS * S), fill=255)
    lap.paste(app, box[:2], mask)
    lap.save(out_path, quality=92, method=6)
    print('%-30s %dx%d   glass %dx%d @ %.1fx' % (out_path, lap.width, lap.height, tw, th, S))


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    # a bare --flag reads as --flag=1
    o = dict((x[2:].split('=') + ['1'])[:2] for x in sys.argv[1:] if x.startswith('--'))
    pre = tuple(int(v) for v in o['precrop'].split(',')) if 'precrop' in o else None
    build(args[0], args[1], float(o.get('accent', 202)), float(o.get('tol', 20)),
          pre, float(o.get('scale', 2.0)), bool(o.get('raw')))
