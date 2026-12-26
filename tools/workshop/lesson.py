"""The ski-school poster: one rider, five moments along one line, printed straight onto the lodge's paper.
Where the sheet is bare it shows through, so the picture belongs to whatever hangs behind it."""
import math, os
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from scipy.interpolate import CubicSpline
from scipy.spatial import cKDTree
from bake import noise, fbm, step, mix, kuwahara, HERE

def ink(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255
def picture(name, h, flip):
    im = Image.open(os.path.join(HERE, 'pictures', name + '.webp')).convert('RGBA'); im = im.transpose(Image.FLIP_LEFT_RIGHT) if flip else im
    return im.resize((max(1, round(im.width * h / im.height)), max(1, round(h))), Image.LANCZOS)

# Two sheets: a broad one, and a tall one for phones. Everything is in CSS pixels of the sheet.
# line: x, y and half the width of the track, from the summit to the rider's last turn.
# moments: picture, mirrored, foot x and y, height, how far above the snow, spray.
SHEETS = {
    'lesson': dict(size=(592, 512), summit=(322, 12), k=.66, crest=[(0, 146), (90, 134), (200, 124), (330, 122), (440, 128), (520, 140), (592, 134)],
        line=[(326, 16, .7), (333, 34, 1.0), (324, 54, 1.4), (308, 72, 1.7), (305, 92, 2.1), (322, 112, 2.6), (354, 132, 3.2), (402, 154, 3.9), (438, 182, 4.6), (440, 212, 5.4), (400, 240, 6.3), (322, 258, 7.2), (238, 278, 8.1), (182, 310, 9), (196, 346, 10), (262, 368, 10.8), (330, 384, 11.4), (402, 414, 12.2), (404, 446, 13), (330, 466, 13.8), (232, 478, 14.4)], land=432, lip=(330, 398, 118),
        moments=[('lesson-tuck', False, 352, 146, 54, 0, 0), ('lesson-right', True, 446, 226, 78, 0, 0), ('lesson-left', True, 172, 334, 100, 0, 0), ('lesson-jump', False, 404, 379, 112, 36, 0), ('lesson-brake', True, 196, 494, 132, 0, 1)],
        trees=[('spruce', 34, 240, 116), ('fir', 74, 212, 62), ('grove', 566, 214, 92), ('fir', 536, 182, 44), ('fir', 118, 186, 44), ('spruce', 574, 452, 146), ('fir', 528, 486, 84), ('spruce', 14, 440, 128)]),
    'lesson-tall': dict(size=(364, 458), summit=(200, 8), k=.48, crest=[(0, 108), (60, 100), (130, 92), (200, 90), (270, 96), (320, 104), (364, 100)],
        line=[(203, 11, .6), (208, 26, .8), (201, 40, 1.1), (190, 53, 1.3), (188, 67, 1.6), (200, 82, 2.0), (224, 98, 2.5), (258, 114, 3.1), (284, 134, 3.7), (286, 158, 4.4), (252, 178, 5.2), (190, 192, 5.9), (124, 208, 6.6), (84, 232, 7.3), (90, 260, 8.1), (134, 280, 8.8), (184, 292, 9.3), (246, 322, 10.1), (256, 352, 10.8), (214, 376, 11.4), (140, 394, 12)], land=342, lip=(182, 306, 92),
        moments=[('lesson-tuck', False, 222, 110, 42, 0, 0), ('lesson-right', True, 292, 170, 62, 0, 0), ('lesson-left', True, 74, 252, 80, 0, 0), ('lesson-jump', False, 254, 299, 90, 28, 0), ('lesson-brake', True, 104, 424, 108, 0, 1)],
        trees=[('spruce', 24, 190, 78), ('fir', 56, 164, 42), ('grove', 344, 164, 60), ('spruce', 354, 392, 104), ('spruce', 8, 344, 88), ('fir', 86, 142, 30)]),
}

def lesson(name, K=2.5):
    s = SHEETS[name]; W, H = s['size']; nx, ny = round(W * K), round(H * K); x, y = np.meshgrid((np.arange(nx) + .5) / K, (np.arange(ny) + .5) / K); o = np.zeros_like(x); rgb = np.zeros((ny, nx, 3)); al = np.zeros((ny, nx))
    def over(colour, a):
        nonlocal rgb, al
        a = np.clip(a, 0, 1); c = ink(colour) if isinstance(colour, str) else colour; out = a + al * (1 - a); rgb = np.where(out[..., None] > 1e-4, (c * a[..., None] + rgb * (al * (1 - a))[..., None]) / np.maximum(out, 1e-4)[..., None], rgb); al = out
    brush = .5 + .5 * fbm(x, y, 60, 5, 900, 4); tooth = .5 + .5 * noise(x, y, 1.5, 1.5, 901); crest = np.interp(x, *zip(*s['crest'])) + 1.6 * noise(x, o, 26, 1, 902); sx, sy = s['summit']; k = s['k']; px, py = (x - sx) / k + 139, (y - sy) / k + 44
    # First light behind the mountain, brushed on thin towards the top.
    t = np.clip(y / np.maximum(crest, 1), 0, 1); over(mix(ink('#ffd9a0'), ink('#f7a57c'), step(.30, 1, t + .16 * (brush - .5))[..., None]), step(.06, .75, t + .30 * (brush - .5)) * .92)
    far = sy + k * 1.25 * (np.interp((x - sx) / k + 139, [-300, -230, -180, -120, -60, -20, 22, 50, 84, 210, 236, 262, 300, 350, 400, 460, 520, 600], [170, 128, 158, 118, 152, 126, 150, 172, 146, 160, 134, 156, 130, 152, 120, 156, 132, 166]) - 44) * .80 + 2 * noise(x, o, 7, 1, 903); over(mix(ink('#8ea3d6'), ink('#cdb9d6'), step(0, 34, y - far)[..., None]), step(-.4, .6, y - far) * .94)
    # The mountain of the house sign and the app's icon: rose where the light falls, blue in the shade.
    top = np.interp(px, [-80, -30, 20, 52, 74, 96, 118, 134, 141, 160, 178, 196, 214, 232, 262, 330, 380], [330, 262, 208, 168, 150, 112, 76, 46, 44, 74, 96, 104, 136, 152, 190, 250, 300]) + 2.6 * noise(px, o, 8, 1, 803) + 1.4 * noise(px, o, 3.4, 1, 804); depth = py - top; m = step(-.5 / k, .6 / k, depth)
    spine = 139 + (py - 46) * .10 + 11 * noise(py, o, 24, 1, 805) + 5 * noise(py, o, 8, 1, 806) + 3 * noise(px, py, 7, 7, 807); lit = step(-1.2, 1.2, px - spine); rib = step(.12, .5, noise(px * .8 + py * .55, py * .35 - px * .3, 17, 26, 808)); shade = mix(ink('#4a69ad'), ink('#8fa9dc'), step(6, 150, depth)[..., None]) * (1 - .10 * rib[..., None]); sun = mix(ink('#fffaf0'), ink('#f6bda6'), step(20, 170, depth)[..., None]) * (1 - .10 * rib[..., None] * np.array([.3, 1, 1.]))
    over(mix(shade, sun, lit[..., None]), m); rock = m * step(.46, .60, .5 + .5 * noise(px * 1.1 + py * .5, py * .30, 13, 15, 809)) * step(30, 80, depth) * step(230, 150, py); over('#7a4630', rock * (.55 + .4 * tooth))
    # The run: white gouache with blue in its hollows, and the groomer's faint lines.
    d = y - crest; roll = .5 + .5 * noise(x * .9 - y * .6, y * 1.5, 92, 60, 904); snow = mix(ink('#fffcf5'), ink('#d3ddf2'), (step(.44, .92, roll) * .85 + .25 * step(14, 0, d))[..., None]); persp = (x - sx) / (y - sy + 30); corduroy = np.sin(persp * 95) * step(20, 120, d) * step(1.1, .5, np.abs(persp)); over(snow * (1 - .018 * (corduroy > .2)[..., None]), step(-.4, .6, d) * .985)
    # Trees, with their shadows lying down the slope to the left.
    def cast(im, cx, foot, lean=-.82, flat=.34, strength=.50):
        """The silhouette laid on the snow: a point v above the foot falls lean*v aside and flat*v down."""
        a = np.asarray(im)[..., 3] / 255.; v = (y - foot) * K / flat; u = (x - cx) * K - lean * v + a.shape[1] / 2; sh = ndi.map_coordinates(a, [a.shape[0] - 1 - v, u], order=1, cval=0, mode='constant') * (v >= 0); sh = ndi.gaussian_filter(sh, .55 * K); over('#6f8fcb', sh * strength * (.82 + .3 * tooth) * step(0, 6, d))
    def put(im, cx, foot, radius=.62, line=0):
        a = np.asarray(im) / 255.; al_ = a[..., 3]; c = np.where(al_[..., None] > .03, a[..., :3], .6); c = np.clip(kuwahara(c, radius * K), 0, 1); g = c @ np.array([.3, .59, .11]); c = np.clip(g[..., None] + (c - g[..., None]) * 1.10, 0, 1); c = np.clip((c - .02) * 1.12, 0, 1); full, cover = np.zeros((ny, nx, 3)), np.zeros((ny, nx)); hh, ww = al_.shape; y0, x0 = round(foot * K) - hh, round(cx * K - ww / 2); ya, xa, yb, xb = max(y0, 0), max(x0, 0), min(y0 + hh, ny), min(x0 + ww, nx)
        if yb > ya and xb > xa: full[ya:yb, xa:xb] = c[ya - y0:yb - y0, xa - x0:xb - x0]; cover[ya:yb, xa:xb] = al_[ya - y0:yb - y0, xa - x0:xb - x0]
        # White wool on white snow needs an edge: a soft blue pencil line, hugging the shape.
        if line: over(ink('#5574b8'), np.clip(ndi.gaussian_filter(cover, line * K) * 1.9 - .16, 0, 1) * (1 - cover) * .72)
        over(full, cover)
    woods = [(picture('lesson-' + n, h * K, i % 2), cx, foot) for i, (n, cx, foot, h) in enumerate(sorted(s['trees'], key=lambda q: q[2]))]
    for im, cx, foot in woods: cast(im, cx, foot - 3)
    # The line: two grooves pressed into the snow, light on one lip.
    pts = np.array(s['line'], float); c = CubicSpline(np.arange(len(pts)), pts)(np.linspace(0, len(pts) - 1, 1400)); cut = np.nonzero(c[:, 1] > s['lip'][1] - 8)[0][0]; land = np.nonzero(c[:, 1] > s['land'])[0][0]; far_ = np.r_[np.full(cut, 1e3), np.r_[0, np.cumsum(np.hypot(*np.diff(c[land:, :2], axis=0).T))]]; c = np.r_[c[:cut], c[land:]]; dd, ii = cKDTree(c[:, :2]).query(np.stack([x.ravel(), y.ravel()], -1)); near = lambda a: a[ii].reshape(x.shape); dd, w = dd.reshape(x.shape), near(c[:, 2]); tan = np.gradient(c[:, :2], axis=0); q = np.sign((y - near(c[:, 1])) * near(tan[:, 0]) - (x - near(c[:, 0])) * near(tan[:, 1])) * dd / w
    split = step(1.6, 3.2, w); half = mix(1., .30, split); mid = .62 * split; press = step(0, 46, near(far_)); near_ = np.minimum(np.abs(q - mid), np.abs(q + mid)) + .5 * (1 - press); soft = .45 / w; over('#ffffff', step(half + .34 + soft, half + .06, near_) * .85 * step(1.5, 3, w) * press); g = step(half + soft, half - soft, near_) * press; over(mix(ink('#9db6e6'), ink('#4d72ba'), step(-.9, .9, q / np.maximum(half, .3))[..., None]), g * (.86 + .14 * tooth))
    lx, ly, lw = s['lip']; lip = picture('lesson-lip', lw * K * .60, True); a = np.asarray(lip).astype(float); a[..., :3] = np.clip(a[..., :3] * 1.10 + 6, 0, 255); put(Image.fromarray(a.astype(np.uint8), 'RGBA'), lx, ly + lw * .16, .3)
    for im, cx, foot in woods: put(im, cx, foot, .5)
    # The rider, five times.
    rng = np.random.default_rng(11)
    for n, flip, cx, foot, h, air, spray in s['moments']:
        im = picture(n, h * K, flip); cast(im, cx - air * .82, foot + air * .92, strength=.62 if not air else .50)
        put(im, cx, foot, line=.95)
        if spray:       # powder thrown out from under the board: a low cloud, and the grains that outrun it
            u, v = (x - cx) / (h * .78), (foot + h * .02 - y) / h; swell = .5 + .5 * fbm(x, y, .10 * h, .08 * h, 920 + int(h), 3); body = step(1.02, .55, np.abs(u + .10)) * step(-.17 - .03 * swell, -.05, v) * step(.10 + .26 * swell * step(1.2, .2, np.abs(np.abs(u) - .72) * 2.2), .02, v); body = np.clip(body * (.35 + 1.2 * swell), 0, 1)
            over(mix(ink('#a9bfe8'), ink('#ffffff'), step(.30, .68, swell + .9 * v)[..., None]), step(.30, .62, body) * .96)
            for i in range(120):
                a_ = rng.uniform(math.pi * .98, math.pi * 2.02); L = h * (.30 + .52 * rng.random() ** 1.4); gx, gy, sr = cx + 1.25 * L * math.cos(a_), foot + .02 * h + L * .34 * math.sin(a_) * rng.uniform(-1, .6), h * rng.uniform(.003, .010); over('#7f9ad2', step(sr + .5, sr - .2, np.hypot(x - gx + .3, y - gy - .35)) * .7); over('#ffffff', step(sr + .25, sr - .25, np.hypot(x - gx, y - gy)))
    # A brushed edge, thin where the bristles ran dry.
    e = np.minimum(np.minimum(x + 5 * noise(y, o, 9, 1, 910) + 4 * noise(y, o, 2.6, 1, 911), W - x + 5 * noise(y, o, 8, 1, 912) + 4 * noise(y, o, 2.4, 1, 913)), H - y + 4 * noise(x, o, 24, 1, 914) + 2.4 * noise(x, o, 5, 1, 915)); dry = .5 + .5 * noise(x, y, 26, 1.1, 916); al *= step(5, 9 + 11 * dry, e)
    return Image.fromarray((np.clip(np.dstack([rgb, al]), 0, 1) * 255).round().astype(np.uint8), 'RGBA')

if __name__ == '__main__':
    import sys, time
    for n in sys.argv[2:] or SHEETS: t = time.time(); im = lesson(n, float(os.environ.get('K', '2.5'))); os.makedirs(sys.argv[1], exist_ok=True); im.save(os.path.join(sys.argv[1], n + '.png')); print(n, im.size, '%.0f s' % (time.time() - t))
