#!/usr/bin/env python3
"""Regenerate the .aura block in css/style.css from a spec.

Falloff is (1 - t^2)^3 sampled at fixed stops: flat at the centre, zero slope
at the rim, so no radius reads as an edge.
"""
import re, sys

STOPS = [0, 15, 30, 42, 54, 66, 78, 88, 100]
CURVE = [(1 - (t / 100) ** 2) ** 3 for t in STOPS]

# name, css-var for colour, geometry, peak alpha
LOBES = [
    ('cy-core', '--aura-cy',  '--aura-cy-core', 0.28),
    ('cy-halo', '--aura-cy',  '--aura-cy-halo', 0.10),
    ('in-core', '--aura-in',  '--aura-in-core', 0.32),
    ('in-halo', '--aura-in',  '--aura-in-halo', 0.12),
    ('bind',    '--aura-mid', '--aura-bind',    0.07),
]

GEO = {
    '--aura-cy-core': '24% 28% at 33% 40%',
    '--aura-cy-halo': '38% 44% at 31% 44%',
    '--aura-in-core': '25% 29% at 66% 53%',
    '--aura-in-halo': '41% 46% at 69% 50%',
    '--aura-bind':    '48% 44% at 50% 47%',
}
BLUR, ROT, SX, SY, INSET = '90px', '-14deg', '1.16', '.9', '-12%'


def fmt(a):
    return ('%.3f' % a).rstrip('0').rstrip('.').lstrip('0') or '0'


def gradient(colour_var, geo_var, peak):
    lines = ['    radial-gradient(var(' + geo_var + '),']
    for i, (t, c) in enumerate(zip(STOPS, CURVE)):
        a = fmt(peak * c) if i < len(STOPS) - 1 else '0'
        end = ',' if i < len(STOPS) - 1 else ')'
        lines.append('      rgb(var(' + colour_var + ') / ' + a + ') ' + str(t) + '%' + end)
    return '\n'.join(lines)


def build():
    grads = ',\n'.join(gradient(c, g, p) for _, c, g, p in LOBES)
    geo = '\n'.join('  ' + k + ':' + v + ';' for k, v in GEO.items())
    blend = ', '.join(['screen'] * (len(LOBES) - 1) + ['normal'])
    out = TEMPLATE
    for k, v in dict(BLUR=BLUR, ROT=ROT, SX=SX, SY=SY, INSET=INSET,
                     GEO=geo, BLEND=blend, GRADS=grads).items():
        out = out.replace('{' + k + '}', v)
    return out


TEMPLATE = '''/* =========================================================
   Aura — atmospheric accent field
   ---------------------------------------------------------
   A pocket of coloured light sitting behind the layout, not a shape drawn on
   top of it. Four things keep it from reading as an object:

   1. Falloff. Every lobe fades on a (1 - t^2)^3 curve, written out as explicit
      stops. A plain `colour -> transparent` ramp terminates on a straight
      slope, and the eye finds that termination and reads it as a contour. This
      curve is flat at the centre and reaches zero with zero slope, so no
      radius anywhere resolves into an edge.
   2. Mixing. Cyan and indigo are `screen` blended, so they add like light
      instead of painting over one another, and a fifth wash in a mid tone
      spans both cores so the middle never dips. The transition zone ends up
      wider than either core, which leaves no seam to find.
   3. Irregularity. The stack is rotated and scaled non-uniformly, pulling
      every ellipse off its own axis so the envelope stops reading as
      overlapping circles.
   4. Restraint. Lobes terminate well inside the box, so the element keeps a
      wide margin of untouched black around the lit area.

   Regenerate with scripts/gen_aura.py rather than hand-editing the stops.
   Geometry lives in custom properties, so a variant overrides placement,
   proportion and lean without touching the colour treatment.
   ========================================================= */
.aura{
  position:absolute;
  z-index:0;
  pointer-events:none;
  isolation:isolate;          /* keep the blend modes off whatever sits behind */

  --aura-blur:{BLUR};
  --aura-rot:{ROT};
  --aura-sx:{SX};           /* non-uniform, so the rotation actually skews */
  --aura-sy:{SY};

  --aura-cy:0 229 255;
  --aura-in:99 102 241;
  --aura-mid:56 150 250;      /* between the two — binds the field together */

  /* lobe geometry: ellipse radii, then centre */
{GEO}
}
.aura::before,
.aura::after{
  content:"";
  position:absolute;
  inset:{INSET};            /* room for the blur to fall off unclipped */
}
.aura::before{
  transform:rotate(var(--aura-rot)) scale(var(--aura-sx), var(--aura-sy));
  filter:blur(var(--aura-blur));
  background-blend-mode:{BLEND};
  background-image:
{GRADS};
}
/* Grain. Five wide gradients over near-black band at 8 bits, and the banding
   rings are themselves readable contours. Masked to the lit area so it never
   lifts the surrounding black, and left unblurred — blurring the noise would
   defeat the point of it. */
.aura::after{
  background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='200'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='200' height='200' filter='url(%23n)'/%3E%3C/svg%3E");
  background-size:200px 200px;
  opacity:.05;
  -webkit-mask-image:radial-gradient(52% 48% at 50% 50%, #000 0%, rgba(0,0,0,.55) 46%, transparent 82%);
  mask-image:radial-gradient(52% 48% at 50% 50%, #000 0%, rgba(0,0,0,.55) 46%, transparent 82%);
}

/* Variant 1 — wide field behind a centred section header. */
.aura--wide{
  top:-20%; left:50%; transform:translateX(-50%);
  width:min(1400px, 106vw); height:clamp(620px, 68vw, 860px);
}
'''

if __name__ == '__main__':
    path = sys.argv[1] if len(sys.argv) > 1 else 'css/style.css'
    css = open(path, encoding='utf-8').read()
    pat = re.compile(r'/\* =+\n   Aura — atmospheric accent field.*?\n\.aura--wide\{.*?\n\}\n',
                     re.S)
    assert pat.search(css), 'aura block not found'
    css = pat.sub(build(), css)
    open(path, 'w', encoding='utf-8').write(css)
    print('aura regenerated')
