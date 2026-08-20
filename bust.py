#!/usr/bin/env python3
"""Stamp a version on local asset URLs so the browser can't serve a stale copy.
python -m http.server sends no Cache-Control, and the Unicorn embed only
cache-busts hosted projects, never a local project-src. Run after edits."""
import re, sys, time
v = str(int(time.time()))
p = 'index.html'
s = open(p, encoding='utf-8').read()
s = re.sub(r'(href="css/style\.css)(\?v=\d+)?"',            r'\1?v=' + v + '"', s)
s = re.sub(r'(src="js/[a-z-]+\.js)(\?v=\d+)?"',             r'\1?v=' + v + '"', s)
s = re.sub(r'(data-us-project-src="assets/hero-scene\.json)(\?v=\d+)?"', r'\1?v=' + v + '"', s)
s = re.sub(r'(src="assets/hero-laptop\.webp)(\?v=\d+)?"',   r'\1?v=' + v + '"', s)
s = re.sub(r'(src="assets/app-shot-[a-z]+\.webp)(\?v=\d+)?"', r'\1?v=' + v + '"', s)
open(p, 'w', encoding='utf-8').write(s)
print('cache-bust v=' + v)
