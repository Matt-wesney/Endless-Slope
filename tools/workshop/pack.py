"""Packs what the workshop baked for the game: python tools/workshop/pack.py <folder of pictures>.
Three samples to a pixel, as WebP. What hangs small or lies behind words needs less."""
import os, sys
import numpy as np
from PIL import Image, ImageFilter
SOURCE, TARGET, S = sys.argv[1], 'assets/ui', 3
QUALITY = {'lesson': 74, 'lesson-tall': 72, 'logo': 86, 'map': 84, 'panel': 66, 'rack': 66, 'roof': 78, 'paper': 62, 'banner': 66, 'pennant': 66, 'post': 72, 'post-top': 76}
SCALE = {'panel': 2 / 3, 'rack': 2 / 3, 'paper': 2 / 3, 'roof': .8}      # shown larger than they were laid out, or without detail
ease = lambda n: (lambda t: t * t * (3 - 2 * t))((np.arange(n) + .5) / n)
def fold(a, m, axis):
    """A repeat with `m` samples of itself on both sides: the far border is faded in at the near edge."""
    a = np.moveaxis(a, axis, 0); n = a.shape[0] - 2 * m; core = a[m:m + n].copy(); k = ease(m).reshape(-1, *([1] * (a.ndim - 1))); core[:m] = a[m + n:m + n + m] * (1 - k) + core[:m] * k; return np.moveaxis(core, 0, axis)
def even(a, sigma):
    """Takes the lamp's falloff out of a repeating surface, and leaves its own light and dark boards alone."""
    from scipy import ndimage as ndi
    lum = a[..., :3].mean(-1); low = ndi.gaussian_filter(lum, sigma, mode='wrap'); a[..., :3] *= (low.mean() / low)[..., None]; return a
def whole(a, rows=4):
    """The same wall in whole boards: every row is moved along until its joint is at the edge, under a post."""
    lum = a[..., :3].mean(-1); step = a.shape[0] // rows; first = int(lum.mean(1)[:step].argmin()); out = a.copy()
    for r in range(rows):
        y = np.arange(first + r * step + 2 * S, first + (r + 1) * step - 2 * S + 1) % a.shape[0]; out[y] = np.roll(a[y], -int(lum[y].mean(0).argmin()), 1)
    return out
def pieces(name, im):
    a = np.asarray(im).astype(float)
    if name == 'panel': a = even(fold(fold(a, 24 * S, 0), 24 * S, 1), 90 * S); return {'panel': a, 'rack': whole(a)}
    if name == 'post':
        # The sawn top stays; below it the log goes on for as long as the page needs.
        cap, soft, run = 18 * S, 46 * S, 390 * S; body = a[cap:cap + run].copy(); k = ease(soft)[:, None, None]; body[:soft] = a[cap + run:cap + run + soft] * (1 - k) + body[:soft] * k; return {'post-top': a[:cap + soft], 'post': body}
    return {name: a}
def app_icons():
    """The shadow box as a browser tab, a home screen and an installed app want it. Tabs get the one with the broad line."""
    import io, struct
    box, small, full = (Image.open(os.path.join(SOURCE, n + '.png')).convert('RGBA') for n in ('icon', 'icon-small', 'icon-full')); fit = lambda im, n: im.resize((n, n), Image.LANCZOS)
    trim = lambda im, by: im.crop((by, by, im.width - by, im.height - by))
    def png(im): b = io.BytesIO(); im.save(b, 'PNG', optimize=True); return b.getvalue()
    for name, im in (('icon-192', fit(trim(box, 5 * S), 192)), ('icon-512', fit(trim(box, 5 * S), 512)), ('apple-touch-icon', fit(trim(full, 22 * S), 180).convert('RGB')), ('maskable-512', fit(trim(full, 6 * S), 512).convert('RGB'))):
        with open(os.path.join('assets/icons', name + '.png'), 'wb') as f: f.write(png(im))
    sizes = (16, 24, 32, 48, 64, 128, 256); frames = [png(fit(trim(small if n < 64 else box, 6 * S), n).filter(ImageFilter.UnsharpMask(.6, 70, 0)) if n < 64 else fit(trim(box, 5 * S), n)) for n in sizes]; at = 6 + 16 * len(sizes)
    with open('favicon.ico', 'wb') as f:
        f.write(struct.pack('<HHH', 0, 1, len(sizes)))
        for n, d in zip(sizes, frames): f.write(struct.pack('<BBBBHHII', n % 256, n % 256, 0, 0, 1, 32, len(d), at)); at += len(d)
        for d in frames: f.write(d)
    print('app icons', [round(os.path.getsize('assets/icons/' + n) / 1024) for n in sorted(os.listdir('assets/icons'))], round(os.path.getsize('favicon.ico') / 1024), 'KB')
if __name__ == '__main__':
    total = 0
    for f in sorted(os.listdir(SOURCE)):
        base, ext = os.path.splitext(f)
        if ext != '.png' or base.startswith('icon'): continue
        for name, a in pieces(base, Image.open(os.path.join(SOURCE, f)).convert('RGBA')).items():
            im = Image.fromarray(np.clip(a + .5, 0, 255).astype(np.uint8)); k = SCALE.get(name, 1)
            if k != 1: im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
            if im.getextrema()[3][0] >= 254: im = im.convert('RGB')
            out = os.path.join(TARGET, name + '.webp'); im.save(out, 'WEBP', quality=QUALITY.get(name, 80), alpha_quality=90, method=6); size = os.path.getsize(out); total += size; print('%-14s %4d x %-4d %4d KB' % (name, im.width, im.height, round(size / 1024)))
    print('together', round(total / 1024), 'KB')
    if os.path.exists(os.path.join(SOURCE, 'icon.png')): app_icons()
