"""The mountain as a piste-map painter would show it: seen from across the valley, summit to village, with
the firs drawn one by one. The run the player has just finished is drawn on it by src/trail-map.js, down
the open piste whose course `lane` gives in shares of the sheet."""
import math
import numpy as np
from scipy import ndimage as ndi
from PIL import Image, ImageDraw
from bake import S, fbm, noise, step, mix, kuwahara, unsrgb

def rgb(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255
def centre(v): return .20 * np.sin(v * 7.3 + .30) * (.42 + .58 * step(.02, .36, v)) - .02
def half(v): return .055 + .078 * v

PEAKS = ((.06, .02, .250, .50, .20), (-.47, .00, .176, .40, .15), (.60, .01, .188, .38, .16), (-.90, .00, .112, .30, .12), (1.00, .00, .118, .30, .13), (-.20, .05, .120, .22, .12), (.33, .05, .128, .22, .12))
def heights(u, v):
    """Relief above the tilted sheet, in shares of its height."""
    # The massif: summits whose ridges run down and outwards, with snowfields hanging between them.
    top = np.zeros_like(u); fan = np.zeros_like(u); r = np.zeros_like(u)
    for k, (x, y, a, w, s) in enumerate(PEAKS):
        du, dv = (u - x) / w, (v - y) / s; q = np.hypot(du, np.maximum(dv, 0) * .92); z = a * .07 * np.logaddexp(0, (1 - q ** .94) / .07) * np.where(dv < 0, np.exp(-(dv * 1.6) ** 2), 1); win = z > top
        turn = np.arctan2(np.maximum(dv, 0) + .10, du); top = np.where(win, z, top); fan = np.where(win, turn * 100 + k * 71, fan); r = np.where(win, q * 100, r)
    rib = 1 - 2 * np.abs(noise(fan + .32 * noise(r, fan, 26, 60, 4) * 60, r, 34, 90, 5)); spur = 1 - 2 * np.abs(noise(fan + .35 * r, r, 15, 34, 6)); crumb = 1 - 2 * np.abs(noise(u * 100, v * 160, 5.2, 7, 9))
    rough = np.clip(top / .07, 0, 1); h = top + rough * (.026 * rib * np.clip(r / 26, 0, 1) + .013 * spur * np.clip(r / 16, 0, 1) + .007 * crumb)
    # Below the rock the ground rolls, and the piste runs in a shallow bowl between two wooded shoulders.
    roll = .040 * noise(u * 100, v * 100, 34, 15, 7) + .016 * noise(u * 100, v * 100, 13, 7, 8); d = (u - centre(v)) / (half(v) * 2.1)
    return h + step(.05, .32, v) * (roll * np.clip(.35 + .65 * np.abs(d), 0, 1) - .034 * np.exp(-d * d) + .030 * np.clip(np.abs(d) - .8, 0, 1.4))

def project(u, v, W, H):
    """Onto the sheet, in pixels: rows spread towards the viewer."""
    return W * (.5 + .5 * u * (.80 + .42 * v)), H * (.300 + .725 * v ** 1.14) - H * heights(u, v)

def lane(n=33):
    t = np.linspace(0, 1, n); v = .045 + .925 * t; c = centre(v); c = mix(PEAKS[0][0], c, step(0, .12, t))
    x, y = project(c, v, 1., 1.); a, _ = project(c + half(v) * .74, v, 1., 1.); return np.round(np.stack([x, y, a - x], 1), 4)

def fir(d, x, y, s, lit, dark, snow, shade, lean=0):
    """Three skirts and a tip, snow on the side of the light."""
    d.polygon([(x + s * .05, y), (x + s * 1.15, y + s * .34), (x + s * .85, y + s * .50), (x - s * .1, y + s * .16)], fill=shade)
    d.rectangle([x - s * .05, y - s * .12, x + s * .05, y + s * .08], fill=(70, 48, 40, 255))
    for k, (b, t, w) in enumerate(((0, .62, .40), (-.30, .92, .31), (-.62, 1.28, .20))):
        yb, yt = y + b * s - s * .06, y - t * s; d.polygon([(x - w * s, yb), (x, yt), (x + w * s, yb), (x + w * s * .3, yb + s * .06), (x - w * s * .35, yb + s * .07)], fill=dark)
        d.polygon([(x - w * s, yb), (x, yt), (x + w * s * .10, yb - s * .10), (x - w * s * .35, yb + s * .07)], fill=lit); d.polygon([(x - w * s * .98, yb - s * .01), (x - s * .01, yt + s * .02), (x - w * s * .30, yb - s * .16)], fill=snow)

def cabin(d, x, y, s):
    d.polygon([(x, y), (x + 1.9 * s, y + .55 * s), (x + 1.5 * s, y + .85 * s), (x - .3 * s, y + .3 * s)], fill=(126, 150, 196, 150)); d.rectangle([x - s * .8, y - s * .7, x + s * .8, y + s * .1], fill=(118, 58, 32, 255)); d.rectangle([x + s * .1, y - s * .7, x + s * .8, y + s * .1], fill=(84, 38, 24, 255))
    d.polygon([(x - s * 1.12, y - s * .58), (x, y - s * 1.62), (x + s * 1.12, y - s * .58)], fill=(108, 124, 168, 255)); d.polygon([(x - s * 1.12, y - s * .58), (x, y - s * 1.62), (x + s * .12, y - s * .58)], fill=(255, 246, 236, 255))
    for q in (-.48, .28): d.rectangle([x + q * s, y - s * .45, x + (q + .26) * s, y - s * .12], fill=(255, 196, 92, 255))

def paint_mountain(W, H, seed=3):
    """Colour in linear light, H x W x 3, for a sheet of W by H samples."""
    w, h = W, H; X, Y = np.meshgrid(np.arange(w) + .5, np.arange(h) + .5); px, py = X / S, Y / S; o = np.zeros_like(X)
    # Sky, with a few brushed clouds.
    t = np.clip(Y / (h * .34), 0, 1)[..., None]; img = mix(rgb('#8fb0d6'), rgb('#f6dccb'), t ** 1.25); c = step(.10, .62, fbm(px, py * 2.6, 90, 34, seed, 4) + .25 * noise(px, py, 30, 3, seed + 9)); img = mix(img, rgb('#fff6ee'), (c * .72 * (1 - t[..., 0] * .35))[..., None])
    # Far ranges, one behind the other.
    for k, (base, amp, col, lite) in enumerate(((.225, .060, '#a9bbd9', '#e9dfe6'), (.262, .050, '#93a9d0', '#f3e2dd'))):
        ridge = h * (base - amp * np.abs(noise(px[0] * 1., px[0] * 0, 46 - 12 * k, 1, seed + 20 + k)) - amp * .35 * noise(px[0], px[0] * 0, 13, 1, seed + 30 + k)); on = Y > ridge; slope = np.gradient(ndi.gaussian_filter1d(ridge, 5 * S / 3)); face = step(.10, -.10, slope)[None] * np.exp(-(Y - ridge) / (h * .05)); img = np.where(on[..., None], mix(rgb(col), rgb(lite), np.clip(face, 0, 1)[..., None]), img)
    # The mountain itself, row by row from the back.
    nv, nu = 900, w; us = np.linspace(-1.62, 1.62, int(nu * 1.5)); vs = np.linspace(0, 1.06, nv); U, V = np.meshgrid(us, vs); hh = heights(U, V); gx = np.gradient(ndi.gaussian_filter(hh, (1.2, 1.6)), us, axis=1); gv = np.gradient(ndi.gaussian_filter(hh, (1.2, 1.6)), vs, axis=0)
    light = np.clip(.63 + .78 * gx + .10 * gv, 0, 1.25); steep = np.clip(np.hypot(gx, gv * .5), 0, 3)
    d = np.abs(U - centre(V)) / half(V); wash = .5 + .5 * noise(U * 100, V * 100, 21, 9, seed + 40)
    lit, mid, sha, deep = rgb('#fff7ec'), rgb('#e8e6ee'), rgb('#9fb3da'), rgb('#6f86b8'); k = light[..., None]
    snow = np.where(k > .62, mix(mid, lit, np.clip((k - .62) / .22, 0, 1)), np.where(k > .34, mix(sha, mid, (k - .34) / .28), mix(deep, sha, np.clip(k / .34, 0, 1)))); snow = mix(snow, rgb('#f7c9bd'), (.34 * step(.55, .95, light) * step(.42, .0, V) * wash)[..., None])
    crag = step(.95, 1.75, steep + .55 * noise(U * 100, V * 100, 5, 7, seed + 41)) * step(.34, .12, V) * step(-.25, .35, noise(U * 100, V * 100, 8, 5, seed + 42)); stone = mix(rgb('#5b5468'), rgb('#a97c6c'), np.clip(light, 0, 1)[..., None]); snow = mix(snow, stone, (crag * .80)[..., None])
    # Corduroy on the piste, bluish hollows beside it.
    groom = step(1.02, .84, d) * step(.16, .30, V); snow = mix(snow, rgb('#fffdf8'), (groom * .60)[..., None]); snow = snow * (1 - .035 * groom * (np.sin((U - centre(V)) / half(V) * 26) > .2))[..., None]
    sx, sy = project(U, V, w, h); ztop = np.full(w, h + 5.); out = img.copy(); yi = np.arange(h)
    for i in range(nv - 1, -1, -1):            # front to back: each row fills only what still shows above the last
        yy = np.interp(np.arange(w) + .5, sx[i], sy[i]); col = np.stack([np.interp(np.arange(w) + .5, sx[i], snow[i, :, c]) for c in range(3)], -1); a = np.clip(np.floor(yy), 0, h).astype(int); b = np.clip(np.ceil(ztop), 0, h).astype(int); m = a < b
        if i == nv - 1: b = np.full(w, h); m = a < b
        for x in np.nonzero(m)[0]: out[a[x]:b[x], x] = col[x]
        ztop = np.minimum(ztop, yy)
    out = kuwahara(out, 1.5 * S / 2, 8.)
    # Firs in their thousands, thick on the shoulders and thin towards the rock, then the lift and the cabins.
    q = 2; im = Image.new('RGBA', (w * q, h * q), (0, 0, 0, 0)); dr = ImageDraw.Draw(im); rng = np.random.default_rng(seed); n = 5200; v = rng.random(n) ** .82 * .94 + .10; u = rng.uniform(-1.35, 1.35, n); dd = np.abs(u - centre(v)) / half(v); grove = noise(u * 100, v * 100, 24, 13, seed + 50) + .5 * noise(u * 100, v * 100, 9, 6, seed + 51)
    keep = (dd > 1.18 + .25 * rng.random(n)) & (rng.random(n) < step(.13, .34, v) * np.clip(.36 + .95 * grove + .20 * np.clip(dd - 1.2, 0, 1.5), .02, 1)) & (v < 1.03); u, v = u[keep], v[keep]; order = np.argsort(v); x, y = project(u, v, w * q, h * q); cab = [(-.21, .42, 1.25), (.27, .60, 1.4), (-.27, .83, 1.7), (-.40, .86, 1.5)]
    items = [(v[i], 0, i) for i in order] + [(b, 1, j) for j, (a, b, c) in enumerate(cab)]; items.sort()
    tones = [((66, 104, 106, 255), (32, 62, 78, 255)), ((56, 92, 100, 255), (27, 53, 70, 255)), ((82, 116, 104, 255), (38, 70, 76, 255)), ((60, 92, 112, 255), (30, 52, 78, 255))]
    for z, kind, i in items:
        if kind: a, b, s = cab[i]; cx, cy = project(np.array(a), np.array(b), w * q, h * q); cabin(dr, float(cx), float(cy), 3.1 * S * q * s * (.7 + .5 * b)); continue
        s = (2.5 + 5.0 * v[i]) * S * q * rng.uniform(.80, 1.18); l, dk = tones[rng.integers(4)]; fir(dr, x[i], y[i], s, l, dk, (248, 240, 236, 235), (122, 146, 196, 120))
    # A gondola line from the village to the shoulder.
    a, b = project(np.array(.86), np.array(.93), w * q, h * q), project(np.array(.60), np.array(.12), w * q, h * q); P = lambda t: (float(a[0] + (b[0] - a[0]) * t), float(a[1] + (b[1] - a[1]) * t - h * q * .055 * (1 - t * .5)))
    for z in np.linspace(0, 1, 6): cx, cy = P(z); g = 1 - .45 * z; dr.line([(cx, cy), (cx, cy + h * q * .050 * g)], fill=(66, 50, 58, 255), width=max(1, int(1.1 * S * q * g))); dr.line([(cx - 3.2 * S * q * g, cy), (cx + 3.2 * S * q * g, cy)], fill=(66, 50, 58, 255), width=max(1, int(.9 * S * q * g)))
    dr.line([P(z) for z in np.linspace(0, 1, 40)], fill=(66, 50, 58, 255), width=max(1, int(.45 * S * q)))
    for z in (.10, .31, .50, .71, .88): cx, cy = P(z); g = (1 - .45 * z) * S * q; dr.line([(cx, cy), (cx, cy + 2.2 * g)], fill=(66, 50, 58, 255), width=max(1, int(.4 * g))); dr.rounded_rectangle([cx - 2.5 * g, cy + 2.0 * g, cx + 2.5 * g, cy + 5.6 * g], .9 * g, fill=(200, 66, 34, 255)); dr.rectangle([cx - 1.8 * g, cy + 2.8 * g, cx + 1.8 * g, cy + 4.0 * g], fill=(255, 226, 170, 255))
    t = np.asarray(im.resize((w, h), Image.LANCZOS)) / 255.; al = t[..., 3:]; out = out * (1 - al) + t[..., :3] * al
    # Pigment gathers in the tooth of the paper.
    out = out * (1 + .030 * fbm(px, py, 60, 60, seed + 60, 3)[..., None] + .022 * noise(px, py, 1.3, 1.3, seed + 61)[..., None]); return unsrgb(np.clip(out, 0, 1))

if __name__ == '__main__':
    import time
    from bake import unsrgb as _
    t = time.time(); a = paint_mountain(320 * S, 384 * S); g = np.where(a <= .0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - .055); print('%.1f s' % (time.time() - t)); im = Image.fromarray((np.clip(g, 0, 1) * 255).astype(np.uint8)); d = ImageDraw.Draw(im); L = lane(); pts = [(x * im.width, y * im.height) for x, y, _w in L]
    im.save('artifacts/panorama.png'); d.line(pts, fill=(200, 40, 40), width=4); [d.line([(x * im.width - w * im.width, y * im.height), (x * im.width + w * im.width, y * im.height)], fill=(40, 40, 200)) for x, y, w in L]; im.save('artifacts/panorama-lane.png'); print('export const LANE=' + str([[round(float(q), 3) for q in p] for p in L]).replace(' ', '') + ';')
