"""Packs what the workshop baked for the game: python tools/workshop/pack.py <folder of pictures>.
Three samples to a pixel, as WebP. What hangs small or lies behind words needs less."""
import os, sys
from PIL import Image
SOURCE, TARGET = sys.argv[1], 'assets/ui'
QUALITY = {'logo': 86, 'map': 84, 'panel': 66, 'roof': 78, 'paper': 62, 'banner': 66, 'pennant': 66, 'post': 72, 'snow-wide': 80}
SCALE = {'panel': 2 / 3, 'paper': 2 / 3, 'roof': .8}      # shown larger than they were laid out, or without detail
total = 0
for f in sorted(os.listdir(SOURCE)):
    name, ext = os.path.splitext(f)
    if ext != '.png': continue
    im = Image.open(os.path.join(SOURCE, f)).convert('RGBA'); k = SCALE.get(name, 1)
    if k != 1: im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    if im.getextrema()[3][0] == 255: im = im.convert('RGB')
    out = os.path.join(TARGET, name + '.webp'); im.save(out, 'WEBP', quality=QUALITY.get(name, 80), alpha_quality=90, method=6); size = os.path.getsize(out); total += size; print('%-14s %4d x %-4d %4d KB' % (name, im.width, im.height, round(size / 1024)))
print('together', round(total / 1024), 'KB')
