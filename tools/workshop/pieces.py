"""What the workshop makes. Sizes are CSS pixels. Pieces lit by 'fire' hang in the lodge; the rest are lit
by a white sun and take the colour of the hour, or of the hearth, on the page (src/hours.js)."""
import math
import numpy as np
from scipy import ndimage as ndi
from bake import *
from panorama import paint_mountain

IRON, HEMP, FELT = '#4a4038', '#c2935c', '#c9c9c9'
def hexes(*h): return [lin(c) for c in h]
def poly(r, pts, k=2):
    """Coverage of a polygon given in board pixels."""
    ny, nx = r.X.shape; im = Image.new('L', (nx * k, ny * k), 0); ImageDraw.Draw(im).polygon([((x + r.m) * S * k, (y + r.m) * S * k) for x, y in pts], fill=255)
    return np.asarray(im.resize((nx, ny), Image.LANCZOS)) / 255.
def dist(mask, soft=0): d = ndi.distance_transform_edt(mask) / S; return ndi.gaussian_filter(d, soft * S) if soft else d
def paint(r, colour, cover, seed, worn=.2, thick=.5, rough=.42):
    """Opaque paint with the wear of hands and weather."""
    n = .5 + .5 * fbm(r.X, r.Y, 34, 9, seed + 300, 4); fine = .5 + .5 * noise(r.X, r.Y, 13, 1.1, seed + 301)
    keep = np.clip(cover, 0, 1) * (1 - step(1 - worn * .62, 1 - worn * .62 + .16, .55 * n + .45 * fine))
    r.rgb = mix(r.rgb, colour if isinstance(colour, np.ndarray) and colour.ndim == 3 else lin(colour) * (.92 + .13 * n[..., None]), keep[..., None]); r.rough = mix(r.rough, rough, keep); r.z += thick * keep
    return keep

def make(b):
    P = {}
    def piece(f): P[f.__name__.replace('_', '-')] = f; return f

    # ---- the lodge ---------------------------------------------------------------------------------
    @piece
    def logo():
        """The house sign: its top is sawn along the ridge, its letters are cut out and nailed on."""
        W, H = 400, 158; ridge = [(-8, 74), (22, 60), (40, 66), (74, 34), (92, 43), (132, 2), (150, 18), (160, 14), (196, 50), (216, 41), (246, 18), (262, 30), (290, 52), (312, 43), (338, 26), (356, 40), (380, 56), (408, 70)]
        def cut(r):
            body = silhouette(r, 101, 1.8, 3); line = poly(r, ridge + [(W + 20, H + 20), (-20, H + 20)]) > .5
            return ndi.gaussian_filter((body & line).astype(float), 1.6) > .5
        r = board(W, H, 101, 'log', margin=10, outline=cut, thick=16, bevel=5, knots=1, n_cracks=2)
        X, Y = r.X, r.Y; o = np.zeros_like(X); sky = np.interp(X, [p[0] for p in ridge], [p[1] for p in ridge]); deep = Y - sky
        # Snow on the peaks: rose where the light falls, blue in the shade, and a ragged lower edge.
        peaks = [(22, 60, .3), (74, 34, .52), (338, 26, .66), (246, 18, .80), (132, 2, 1.0)]; best = np.full_like(X, -1e9); side = np.zeros_like(X); reach = np.zeros_like(X); taken = np.zeros_like(X, bool)
        for i, (px, py, s) in enumerate(peaks):         # the smaller ones first: a taller peak stands in front of them
            spine = px + 10 * s * noise(Y, o, 21, 1, 700 + i) + 5 * noise(Y, o, 7, 1, 720 + i) + (Y - py) * (.16 if i % 2 else -.10); flank = py + np.abs(X - px) * (.86 + .10 * noise(X, Y, 14, 14, 760 + i)); v = -flank; w = np.where(Y > flank - 1, True, ~taken & (v > best))
            best = np.where(w, v, best); taken |= Y > flank - 1; side = np.where(w, X - spine, side); reach = np.where(w, 30 * s + 12, reach)
        ragged = reach + 13 * noise(X, Y, 15, 34, 740) + 7 * noise(X, Y, 6, 15, 741) + 6 * np.abs(noise(X, o, 9, 1, 742)); snow = step(1.2, -1.2, deep - ragged) * step(0, 2.5, r.d)
        lit = step(-1.2, 1.2, side + 5 * noise(X, Y, 11, 9, 743)); tone = (.90 + .14 * noise(X, Y, 30, 12, 744))[..., None]
        shade = mix(lin('#3c5586'), lin('#6f86b5'), step(0, 46, deep)[..., None]); light = mix(lin('#ffe6d6'), lin('#f2b3ab'), step(0, 50, deep)[..., None])
        paint(r, mix(shade, light, lit[..., None]) * tone, snow, 101, .16, 1.1)
        # A pair of tracks from the summit, running out under the letters.
        t = np.linspace(0, 1, 700); tx = 136 + 210 * t ** 1.25 + 30 * np.sin(t * 7.2) * (1 - t * .3); ty = 14 + 150 * t; tr = np.zeros_like(X); im = Image.new('L', (X.shape[1] * 2, X.shape[0] * 2), 0); d = ImageDraw.Draw(im)
        for q in (-1, 1): d.line([((x + q * (1.3 + 2.0 * u) + r.m) * S * 2, (y + r.m) * S * 2) for x, y, u in zip(tx, ty, t)], fill=255, width=int(1.5 * S * 2))
        carve(r, np.asarray(im.resize((X.shape[1], X.shape[0]), Image.LANCZOS)) / 255., depth=1.6, slope=2, paint='#2a0c04', worn=.02, seed=9)
        # Raised letters.
        word = lettering(r, 'Endless Slope', FONT('display'), 69, 19, 138); inside = dist(word > .5); up = np.clip(inside / 2.6, 0, 1); r.z = np.where(word > .5, 16 + 7.5 - 2.6 * (1 - np.sqrt(np.clip(1 - (1 - up) ** 2, 0, 1))) + .25 * r.fibre, r.z)
        side_ = (word > .5) & (inside < .8); r.rgb[word > .5] = lin('#8a4a26'); paint(r, '#ffe9c4', (word > .5) * step(.5, 1.3, inside), 102, .17, .2); r.rgb[side_] *= .8
        def hang(bpy, sc, r):
            iron = simple(bpy, 'iron', IRON, .38, .9)
            for x, y in ((38, 62), (W - 38, 47)): eye(bpy, r, x, y, iron, size=4.6)
        finish('logo', r, 'fire', 128, extra=hang)

    # Trail boards. The place is painted on them; a glaze of its own colour keeps the name in the clear, and the
    # name is cut in, filled with white and given a sign-writer's shade.
    PLACE = {'endless': ('endless.jpg', (.49, .50), '#0c2f3a', 1.20), 'daily': ('daily.jpg', (.50, .36), '#1c4179', .92), 'zen': ('zen.jpg', (.50, .42), '#4b3767', 1.20), 'park': ('tricks.jpg', (.50, .60), '#8c2f12', .98)}
    def scenic(name, place, w, h, seed, title=None, size=40, x=20, reach=(.16, .64), zoom=1.0, focus=None, rig='fire', radius=2.1, eyes=True):
        pic, at_, glaze, gain = PLACE[place]
        def f():
            o = dict(margin=14, knots=1, worn=.22); r = board(w, h, seed, 'log', **o); p = picture(pic, r, focus or at_, zoom, gain=gain, radius=radius, sat=1.18)
            u = r.X / w + .06 * noise(r.X, r.Y, 46, 5, seed + 80) + .035 * noise(r.X, r.Y, 15, 2.2, seed + 81); g = step(reach[1], reach[0], u) * .90
            p = mix(p, lin(glaze) * (1 + .25 * noise(r.X, r.Y, 60, 4, seed + 82))[..., None], g[..., None]); r = board(w, h, seed, 'log', picture=p, **o)
            if title:
                base = h / 2 + size * .345; shade = lettering(r, title, FONT('display'), size, x + size * .05, base + size * .06); word = lettering(r, title, FONT('display'), size, x, base)
                paint(r, '#170200', shade, seed + 3, .04, .15); carve(r, word, depth=1.7, slope=.8, paint=SNOW, worn=.08, seed=seed); k = np.clip(shade + word, 0, 1)[..., None]; r.emit = r.emit * (1 - k) + lin(SNOW) * (np.clip(word * 1.3 - .2, 0, 1) * .20)[..., None]
            def hang(bpy, sc, r):
                iron = simple(bpy, 'iron', IRON, .38, .9)
                for q in ((34, w - 34) if w > 250 else (20, w - 20)): eye(bpy, r, q, 2, iron, size=4.6 if w > 250 else 3.6)
            finish(name, r, rig, extra=hang if eyes else None)
        P[name] = f
    scenic('trail-endless', 'endless', 392, 112, 11, 'Endless', 56); scenic('trail-daily', 'daily', 392, 76, 23, 'Daily', 41); scenic('trail-zen', 'zen', 392, 76, 31, 'Zen', 41); scenic('trail-park', 'park', 392, 76, 47, 'Tricks', 41)
    # Phones: two by two.
    near = dict(size=30, x=13, reach=(.12, .80), radius=1.7); scenic('small-endless', 'endless', 174, 84, 12, 'Endless', focus=(.44, .46), zoom=1.5, **near); scenic('small-daily', 'daily', 174, 84, 24, 'Daily', focus=(.72, .42), zoom=1.7, **near); scenic('small-zen', 'zen', 174, 84, 32, 'Zen', focus=(.56, .40), zoom=1.6, **near); scenic('small-park', 'park', 174, 84, 48, 'Tricks', focus=(.70, .52), zoom=1.7, **near)
    # Out on the mountain: the same places without a name, in white light, for the page to write on.
    for i, q in enumerate(PLACE): scenic('ride-' + q, q, 340, 72, 140 + i * 9, rig='sky', reach=(.30, .80), eyes=False)

    def rider(name):
        """A portrait in oils on a slice of a log."""
        def f():
            W = 72; r = trunk(W, 3); im = Image.open(os.path.join(HERE, 'pictures', name + '.png')).convert('RGB'); ny, nx = r.X.shape; q = int(round((W - 8) * S)); a = np.asarray(im.resize((q, q), Image.LANCZOS)) / 255.; a = unsrgb(np.clip(kuwahara(a, 1.25 * S / 2), 0, 1)); full = np.zeros((ny, nx, 3)); o = (nx - q) // 2; full[o:o + q, o:o + q] = a
            rr = np.hypot(r.X - W / 2, r.Y - W / 2); on = step(30.6, 29.4, rr + .7 * noise(r.X, r.Y, 9, 9, 5)); r.rgb = mix(r.rgb, full * 1.05, on[..., None]); r.rough = mix(r.rough, .38, on); r.emit = full * on[..., None] * .42; finish(name, r, 'fire', 128)
        P[name] = f
    rider('finn'); rider('mira')

    @piece
    def pegs():
        """A rail by the door for coats and gear."""
        r = board(372, 30, 61, 'dark', margin=12, knots=1, thick=13, bevel=4)
        def hang(bpy, sc, r):
            wood = simple(bpy, 'peg', '#a46a3d', .45); iron = simple(bpy, 'iron', IRON, .38, .9)
            for x in (54, 142, 230, 318):
                a = at(r, x, 15, 12); tube(bpy, np.array([a, a + [0, 3, 14], a + [0, 6, 20]]), 4.2, wood, 'peg')
                import bmesh; me = bpy.data.meshes.new('cap'); bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=16, radius=6.6 * U); bm.to_mesh(me); bm.free(); me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); me.materials.append(wood); ob = bpy.data.objects.new('cap', me); ob.location = (a + [0, 6, 22]) * U; ob.scale = (1, 1, .7); sc.collection.objects.link(ob)
            for x in (10, 362): nail(bpy, r, x, 15, iron, 13)
        finish('pegs', r, 'fire', extra=hang)

    # ---- gear, as it hangs there -------------------------------------------------------------------
    def deck(r, cx, cy, length, width, angle, waist=.16, seed=1):
        """Distance along and across a ski or board, and its outline."""
        a = math.radians(angle); x, y = r.X - cx, r.Y - cy; u = x * math.sin(a) - y * math.cos(a); v = x * math.cos(a) + y * math.sin(a); L = length / 2; t = np.clip(np.abs(u) / L, 0, 1)
        half = width / 2 * (1 - waist * (1 - t ** 2)) * np.sqrt(np.clip(1 - np.clip((np.abs(u) - (L - width * .62)) / (width * .62), 0, 1) ** 2.2, 0, 1)); return u, v, np.abs(v) < half, half
    @piece
    def gear_board():
        r = Relief(84, 104, 6); u, v, on, half = deck(r, 42, 52, 98, 30, 16); r.inside = on; d = dist(on); r.z = 5 - 2.4 * (1 - np.clip(d / 2.4, 0, 1)) ** 2 + 5 * step(34, 50, np.abs(u))
        r.rgb[:] = lin('#22495e'); r.rgb = mix(r.rgb, lin('#d95e26'), step(-1, 1, u + 6 + .9 * v)[..., None]); r.rgb = mix(r.rgb, lin('#ffdf8a'), (step(-1, 1, u + 6 + .9 * v) * step(3.4, 1.4, np.abs(u - 4 + .9 * v)))[..., None])
        m = step(-.8, .8, (u + 44) - 1.35 * np.abs(v + 2)) ; peak = step(.8, -.8, u + 16 + 1.3 * np.abs(v)) * step(.8, -.8, -(u + 40)); r.rgb = mix(r.rgb, lin('#f6c7c0'), (peak * step(-1, 1, v))[..., None]); r.rgb = mix(r.rgb, lin('#7692c4'), (peak * step(1, -1, v))[..., None])
        r.rgb = mix(r.rgb, lin('#170200'), step(1.5, .7, d)[..., None]); r.rough[:] = .22
        for c in (-19, 19):
            pad = (np.abs(u - c) < 6.5) & (np.abs(v) < 9.5); q = dist(pad); r.z += np.where(pad, 3.6 * np.clip(q / 1.5, 0, 1), 0); r.rgb[pad] = lin('#1b1512'); strap = (np.abs(u - c) < 2.2) & (np.abs(v) < 9.5); r.z += np.where(strap, 3.2, 0); r.rgb[strap] = lin('#a46a3d'); r.rough[pad] = .6
        finish('gear-board', r, 'fire', coat=.6)
    @piece
    def gear_ski():
        r = Relief(84, 104, 6); r.rough[:] = .22
        for k, (cx, ang) in enumerate(((31, 8), (53, 21))):
            u, v, on, half = deck(r, cx, 52, 99, 11.5, ang, .24); d = dist(on); z = 4 + 6 * k - 1.8 * (1 - np.clip(d / 1.8, 0, 1)) ** 2 + 6 * step(38, 50, u); w = on & (z > np.where(r.inside, r.z, -1)); r.z = np.where(w, z, r.z); r.inside |= on
            c = np.broadcast_to(lin('#933519'), r.rgb.shape).copy(); c = mix(c, lin('#ffe9c4'), (step(1, -1, np.abs(u + 26) - 9))[..., None]); c = mix(c, lin('#28456d'), step(1, -1, np.abs(u + 26) - 3)[..., None]); c = mix(c, lin('#ffab4e'), step(1, -1, np.abs(u - 30) - 5)[..., None]); c = mix(c, lin('#170200'), step(1.2, .6, d)[..., None]); r.rgb = np.where(w[..., None], c, r.rgb)
            for off, ln in ((-5, 4), (6, 4)):
                q = w & (np.abs(u - off) < ln) & (np.abs(v) < 4.4); r.z += np.where(q, 5, 0); r.rgb[q] = lin('#1b1512'); r.rough[q] = .5
        finish('gear-ski', r, 'fire', coat=.6)

    # ---- boards ------------------------------------------------------------------------------------
    def plank(name, w, h, seed, wood, nails=True, **k):
        def f():
            r = board(w, h, seed, wood, **{'knots': 1, **k})
            def iron(bpy, sc, r):
                m = simple(bpy, 'iron', IRON, .42, .9)
                for x in (11, w - 11): nail(bpy, r, x, h / 2, m)
            finish(name, r, 'sky', extra=iron if nails else None)
        P[name] = f
    plank('plank', 260, 50, 5, 'pine'); plank('plank-b', 260, 50, 9, 'pine'); plank('plank-dark', 260, 50, 6, 'dark'); plank('plank-log', 260, 66, 8, 'log')
    @piece
    def panel():
        """Four boards, one above the other, that repeat downwards without a seam."""
        W, h, n = 600, 62, 4; r = Relief(W, h * n, 0); r.m = 0; parts = []
        for i in range(n): parts.append(board(W, h - 1.2, 400 + i * 7, 'dark', margin=0, knots=2, wobble=.55, thick=13, bevel=3.4, n_cracks=3))
        r.X, r.Y = np.meshgrid((np.arange(int(W * S)) + .5) / S, (np.arange(int(h * n * S)) + .5) / S); ny, nx = r.X.shape; r.z = np.zeros((ny, nx)); r.rgb = np.zeros((ny, nx, 3)); r.rough = np.full((ny, nx), .7); r.metal = np.zeros((ny, nx)); ins = np.zeros((ny, nx), bool)
        for i, p in enumerate(parts):
            y = int(i * h * S); q = p.X.shape; r.z[y:y + q[0], :q[1]] = np.where(p.inside, p.z, 2); r.rgb[y:y + q[0], :q[1]] = np.where(p.inside[..., None], p.rgb, lin('#0d0200')); r.rough[y:y + q[0], :q[1]] = p.rough
            ends = ndi.binary_fill_holes(p.inside); row = ends.any(1); a = np.argmax(ends, 1); z = nx - 1 - np.argmax(ends[:, ::-1], 1); a[~row] = a[row][0]; z[~row] = z[row][0]; ins[y:y + q[0]] = (np.arange(nx)[None] >= a[:, None]) & (np.arange(nx)[None] <= z[:, None])
        for y in range(ny):
            if not ins[y].any(): ins[y] = ins[y - 1]
        r.inside = ins; r.rgb[(r.z <= 2.01) & ins] = lin('#0d0200'); finish('panel', r, 'sky')
    @piece
    def beam():
        """A round log that boards hang from: ends showing their rings."""
        W, H = 420, 30; r = Relief(W, H, 4); wob = .8 * noise(r.X, np.zeros_like(r.X), 80, 1, 5); yy = (r.Y - H / 2 + wob) / (H / 2 - 1); r.inside = (np.abs(yy) < 1) & (r.X > 1 + 3.2 * (1 - np.sqrt(np.clip(1 - yy ** 2, 0, 1)))) & (r.X < W - 1 - 3.2 * (1 - np.sqrt(np.clip(1 - yy ** 2, 0, 1))))
        rgb, relief, late, fibre = grain(r, 77, 'log', 1.25, 2); r.z = 6 + 15 * np.sqrt(np.clip(1 - yy ** 2, 0, 1)) + relief * 1.2; r.rgb = rgb; r.rough = .62 - .1 * late; c = cracks(r, 77, 4); r.z -= 3 * c; r.rgb *= (1 - .85 * c[..., None])
        for x0, s in ((0, 1), (W, -1)): e = step(7, 4.5, np.abs(r.X - x0)); r.rgb = mix(r.rgb, mix(lin('#c4874c'), lin('#7a4322'), (.5 + .5 * np.sin(yy * 26))[..., None]), e[..., None]); r.z -= 3 * e
        finish('beam', r, 'sky')

    # ---- snow --------------------------------------------------------------------------------------
    def snow(name, w, seed, h=17, bulge=8):
        def f():
            r = Relief(w, h + 9, 3); o = np.zeros_like(r.X); X, Y = r.X, r.Y; e = np.clip(np.minimum(X, w - X) / 13, 0, 1); round_ = np.sqrt(np.clip(1 - (1 - e) ** 2, 0, 1))
            top = h - (h - 2) * round_ * (.80 + .20 * noise(X, o, 74, 1, seed)) - 1.5 * noise(X, o, 23, 1, seed + 1); lip = h - 1 + 3.4 * noise(X, o, 31, 1, seed + 2) + 2.4 * noise(X, o, 12, 1, seed + 3) + 4.2 * np.maximum(0, noise(X, o, 19, 1, seed + 4)) ** 2 * 2
            r.inside = ndi.gaussian_filter(((Y > top) & (Y < lip * (.35 + .65 * round_) + h * .65 * (1 - round_) * .0 + 1)).astype(float), 2.4) > .5; d = dist(r.inside, .5); q = np.clip(d / bulge, 0, 1)
            r.z = 12 + 13 * np.sqrt(np.clip(1 - (1 - q) ** 2, 0, 1)) + .8 * noise(X, Y, 26, 12, seed + 5) + .22 * noise(X, Y, 3, 3, seed + 6) + .12 * noise(X, Y, 1.2, 1.2, seed + 7); r.rgb[:] = (.90, .93, .97); r.rough[:] = .85; finish(name, r, 'sky', coat=0)
        P[name] = f
    snow('snow', 260, 31); snow('snow-b', 260, 57); snow('snow-wide', 600, 83, 20, 10)

    # ---- small things ------------------------------------------------------------------------------
    @piece
    def rope_():
        r = Relief(12, 45, 0); r.rgb[:] = lin(HEMP)
        def lay(bpy, sc, r):
            m = simple(bpy, 'hemp', HEMP, .9); rope(bpy, at(r, 6, -60, 6), at(r, 6, 105, 6), m, 3.3, 15.)
        bpy, sc = scene_for(r, 'sky', 96); lay(bpy, sc, r); shoot(bpy, sc, 'rope')
    P['rope'] = P.pop('rope-')
    def trunk(W=72, margin=3):
        """A round cut from a trunk."""
        r = Relief(W, W, margin); x, y = r.X - W / 2, r.Y - W / 2; th = np.arctan2(y, x); rr = np.hypot(x, y); wob = 1.0 * np.sin(th * 3 + 1) + .7 * np.sin(th * 5 + 2.2) + .5 * np.sin(th * 11); R = 34.6 + .8 * wob; r.inside = rr < R; q = rr / R
        cx, cy = 3.2, -2.4; rc = np.hypot(x - cx * (1 - q), y - cy * (1 - q)) + 1.1 * noise(x, y, 17, 17, 3) + .5 * noise(x, y, 6, 6, 4); f = rc / 2.55 + .12 * noise(x, y, 9, 9, 5); f = f - np.floor(f); late = step(.35, .92, f) * (1 - step(.94, 1, f)); ray = noise(th * 40, rr, .55, 14, 6)
        k = np.clip(late * .62 + .16 * ray + .15 + .30 * step(.55, 0, q), 0, 1)[..., None]; r.rgb = mix(lin('#e2b070'), lin('#8a4c24'), k); bark = step(.885, .915, q); r.z = 12 + .5 * late + .25 * ray - 1.6 * step(.84, .90, q) * (1 - bark) ; d = np.maximum(R - rr, 0)
        lump = noise(th * 60, rr, 5, 3, 7) + .6 * noise(th * 60, rr, 2, 2, 8); r.z += bark * (1.4 * lump + 2.6 * np.sqrt(np.clip(1 - (1 - np.clip(d / 3.6, 0, 1)) ** 2, 0, 1)) - 1.6); r.rgb = mix(r.rgb, mix(lin('#4a2815'), lin('#1d0c05'), (.5 + .5 * lump)[..., None]), bark[..., None])
        for a, L, wd in ((-2.2, 25, 1.0), (.75, 15, .7)): off = ((th - a + math.pi) % (2 * math.pi) - math.pi) * rr; c = step(wd, 0, np.abs(off + .8 * noise(rr, rr * 0, 6, 1, 9)) / np.clip((rr - (31 - L)) / L, .02, 1)) * (rr > 31 - L) * (1 - bark); r.z -= 3 * c; r.rgb *= (1 - .8 * c[..., None])
        r.rough = .55 + .3 * bark; return r
    P['slice'] = lambda: finish('slice', trunk(), 'sky', 128)
    @piece
    def key():
        """A wooden key; the page stretches its middle for the space bar."""
        r = board(48, 48, 71, 'pine', margin=5, wobble=.45, corner=6, thick=14, bevel=4.2, knots=0, n_cracks=0, scale=.9, slant=.8); d = r.d; r.z -= 1.6 * step(6.5, 9.5, d) ; finish('key', r, 'sky')

    def lantern(name, lit):
        def f():
            r = Relief(52, 78, 2)
            def lathe(bpy, prof, mat, n=64):
                p = np.array(prof, float); a = np.linspace(0, 2 * np.pi, n, endpoint=False); v = np.stack([np.outer(p[:, 0], np.cos(a)), np.repeat(p[:, 1:2], n, 1), np.outer(p[:, 0], np.sin(a))], -1).reshape(-1, 3); idx = np.arange(len(p) * n).reshape(len(p), n)
                q = np.stack([idx[:-1], np.roll(idx, -1, 1)[:-1], np.roll(idx, -1, 1)[1:], idx[1:]], -1).reshape(-1, 4); me = bpy.data.meshes.new('lathe'); me.from_pydata((v * U).tolist(), [], q.tolist()); me.polygons.foreach_set('use_smooth', np.ones(len(q), bool)); me.materials.append(mat); ob = bpy.data.objects.new('lathe', me); bpy.context.scene.collection.objects.link(ob); return ob
            bpy, sc = scene_for(r, 'sky', 160); iron = simple(bpy, 'iron', '#3b2f2a', .36, .75); brass = simple(bpy, 'brass', '#c98a35', .28, .95); bars = simple(bpy, 'bars', '#8a5a26', .4, .6); parts = []
            glass = simple(bpy, 'glass', '#ffd66a', .3, 0, '#ffdc6e', 2.1) if lit else simple(bpy, 'glass', '#3d4558', .12, 0)
            parts.append(lathe(bpy, [(0, 27), (5.5, 27), (7, 26), (8, 23), (10.5, 18.5), (15, 14.5), (21, 12), (23, 10.6), (23, 8), (21.5, 6.6), (14, 6.4), (0, 6.4)], iron)); parts.append(lathe(bpy, [(0, 7), (13.2, 7), (13.6, 0), (13.6, -15), (13.2, -21), (0, -21)], glass)); parts.append(lathe(bpy, [(0, -20), (16, -20), (17.4, -21.4), (17.4, -24), (18.8, -26), (20.4, -28.4), (20.4, -31.5), (18.6, -33.4), (0, -33.4)], iron))
            for a in (25, 65, 115, 155, 205, 335): c, s = math.cos(math.radians(a)) * 14.2, math.sin(math.radians(a)) * 14.2; parts.append(tube(bpy, np.array([[c, 7, s], [c, -21, s]]), 1.25, bars))
            a = np.linspace(-.35, math.pi + .35, 40); parts.append(tube(bpy, np.c_[np.cos(a) * 7.2, 29.5 + np.sin(a) * 7.2, np.zeros(40)], 1.35, brass))
            import mathutils
            for ob in parts: ob.matrix_world = mathutils.Matrix.Translation((0, -.005, .3)) @ mathutils.Matrix.Rotation(math.radians(13), 4, 'X') @ ob.matrix_world
            if lit: L = bpy.data.lights.new('in', 'POINT'); L.energy = 6; L.color = (1, .62, .22); L.shadow_soft_size = .08; ob = bpy.data.objects.new('in', L); ob.location = (0, -.07, .62); sc.collection.objects.link(ob)
            shoot(bpy, sc, name)
        P[name] = f
    lantern('lantern', True); lantern('lantern-out', False)

    @piece
    def pennant():
        """Felt, two seams and a band. Its colour is given on the page."""
        W, H = 400, 92; r = Relief(W, H, 5); X, Y = r.X, r.Y; o = np.zeros_like(X); wave = 2.6 * np.sin(X / 42 + .6) * step(20, 240, X); half = mix(H / 2 - 2, 3.5, np.clip((X - 14) / (W - 18), 0, 1) ** 1.04); c = H / 2 + wave
        r.inside = (np.abs(Y - c) < half + .35 * noise(X, o, 5, 1, 2)) & (X > 1) & (X < W - 2); d = dist(r.inside); fuzz = .5 * noise(X, Y, 2.2, 2.2, 3) + .35 * noise(X, Y, 6, 3, 4) + .3 * noise(X, Y, 1.1, 1.1, 5); r.z = 6 + 2.6 * np.sqrt(np.clip(1 - (1 - np.clip(d / 2.6, 0, 1)) ** 2, 0, 1)) + .75 * fuzz + 6.5 * np.sin(X / 42 + .2) * step(10, 260, X); r.rgb = (lin(FELT) * (1 + .22 * fuzz[..., None])); r.rough[:] = .95
        band = step(23, 21.5, X); r.z += 2.2 * band * step(0, 2, d); r.rgb = mix(r.rgb, lin('#f3ead8') * (1 + .2 * fuzz[..., None]), band[..., None])
        for line, along in ((np.where(X > 26, np.abs(d - 6.2), 9), X), (np.abs(X - 18.5), Y)):
            on = step(.95, .5, line) * step(-.25, .15, np.sin(along * 2 * math.pi / 7.5)); r.z += 1.3 * on - .9 * step(1.8, .6, line) * (1 - on); r.rgb = mix(r.rgb, lin('#fff3d6'), (on * .95)[..., None])
        finish('pennant', r, 'sky', coat=0)
    @piece
    def banner():
        """The same felt with a swallow tail: room for a long name."""
        W, H = 380, 84; r = Relief(W, H, 5); X, Y = r.X, r.Y; o = np.zeros_like(X); wave = 1.5 * np.sin(X / 46 + .6) * step(20, 240, X); c = H / 2 + wave; tail = W - 2 - 24 * np.clip(1 - np.abs(Y - c) / (H / 2 - 3), 0, 1)
        r.inside = (np.abs(Y - c) < H / 2 - 3 + .35 * noise(X, o, 5, 1, 12)) & (X > 1) & (X < tail + .4 * noise(Y, o, 5, 1, 13)); d = dist(r.inside); fuzz = .5 * noise(X, Y, 2.2, 2.2, 13) + .35 * noise(X, Y, 6, 3, 14) + .3 * noise(X, Y, 1.1, 1.1, 15); r.z = 6 + 2.6 * np.sqrt(np.clip(1 - (1 - np.clip(d / 2.6, 0, 1)) ** 2, 0, 1)) + .75 * fuzz + 4.6 * np.sin(X / 46 + .2) * step(10, 260, X); r.rgb = (lin(FELT) * (1 + .22 * fuzz[..., None])); r.rough[:] = .95
        band = step(20, 18.5, X); r.z += 2.2 * band * step(0, 2, d); r.rgb = mix(r.rgb, lin('#f3ead8') * (1 + .2 * fuzz[..., None]), band[..., None])
        for line, along in ((np.where(X > 23, np.abs(d - 5.4), 9), X + Y * (X > tail - 8)), (np.abs(X - 15.5), Y)):
            on = step(.95, .5, line) * step(-.25, .15, np.sin(along * 2 * math.pi / 7.5)); r.z += 1.3 * on - .9 * step(1.8, .6, line) * (1 - on); r.rgb = mix(r.rgb, lin('#fff3d6'), (on * .95)[..., None])
        finish('banner', r, 'sky', coat=0)

    def sheet(W, H, seed=0, folds=True):
        """Paper that has been folded, carried and pinned up."""
        r = Relief(W, H, 5); X, Y = r.X, r.Y; o = np.zeros_like(X); e = lambda t, s: 1.2 * noise(t, o, 40, 1, s + seed) + .5 * noise(t, o, 7, 1, s + 1 + seed) + .25 * noise(t, o, 2.4, 1, s + 2 + seed)
        r.inside = (X > 1.5 + e(Y, 1)) & (X < W - 1.5 + e(Y, 5)) & (Y > 1.5 + e(X, 9)) & (Y < H - 1.5 + e(X, 13)); d = dist(r.inside); u, v = X / W, Y / H; curl = 26 * np.clip((u + v - 1.72) / .28, 0, 1) ** 2 + 12 * np.clip((1 - u + v - 1.80) / .2, 0, 1) ** 2
        lines = (X - W / 2, Y - H / 3, Y - 2 * H / 3) if folds else (); fold = sum(1.7 * np.exp(-(np.abs(t) / 7)) for t in lines) if folds else 0; crease = sum(step(.9, 0, np.abs(t + .5 * noise(X, Y, 18, 18, 21 + seed))) for t in lines) if folds else o; buckle = 1.6 * noise(X, Y, 150, 120, 22 + seed) + .7 * noise(X, Y, 60, 44, 23 + seed)
        r.z = 4 + curl * folds + fold + buckle + .10 * noise(X, Y, 2, 2, 24); stain = .5 + .5 * fbm(X, Y, 120, 100, 25 + seed, 4); r.crease = crease; r.d = d
        r.rgb = mix(lin('#f0e0bf'), lin('#d6b888'), (np.clip(.10 + .42 * step(.45, .9, stain) + .55 * step(16, 0, d) * (.4 + .6 * stain) + .35 * crease, 0, 1))[..., None]) * (1 + .035 * noise(X, Y, 2.4, 1.1, 26)[..., None]); r.rough[:] = .85; return r
    P['paper'] = lambda: finish('paper', sheet(320, 230, 40, False), 'sky', coat=0)
    @piece
    def map():
        """The piste map: the mountain painted on the folded sheet, inside a brushed edge."""
        W, H = 320, 384; r = sheet(W, H); ny, nx = r.X.shape; a = paint_mountain(int(W * S), int(H * S)); full = np.zeros((ny, nx, 3)); m = int(r.m * S); full[m:m + a.shape[0], m:m + a.shape[1]] = a
        rag = 10 + 1.8 * noise(r.X, r.Y, 26, 26, 71) + 1.1 * noise(r.X, r.Y, 7, 7, 72) + .5 * noise(r.X, r.Y, 2, 2, 73); edge = np.minimum.reduce([r.X, r.Y, W - r.X, H - r.Y]); on = step(rag - .5, rag + .9, edge) * (1 - .42 * r.crease)
        r.rgb = mix(r.rgb, full * .97, (on * .96)[..., None]); r.rough = mix(r.rough, .7, on); finish('map', r, 'sky', coat=0)
    @piece
    def tag():
        """A paper label with an iron tack; the page stretches its middle."""
        W, H = 120, 27; r = sheet(W, H, 60, False); r.z = r.z + 2
        finish('tag', r, 'sky', coat=0, extra=lambda bpy, sc, r: nail(bpy, r, 9, H / 2, simple(bpy, 'iron', IRON, .42, .9), 6.4, 2.3))
    @piece
    def post():
        """An upright log."""
        W, H = 38, 460; r = Relief(W, H, 4); t = Relief(H, W, 4); rgb, relief, late, fibre = grain(t, 177, 'log', 1.25, 3); c = cracks(t, 177, 5); wob = .9 * noise(r.Y, r.Y * 0, 80, 1, 5); xx = (r.X - W / 2 + wob) / (W / 2 - 1); top = 3.5 * xx ** 2 + .8 * noise(r.X, r.X * 0, 7, 1, 6); r.inside = (np.abs(xx) < 1) & (r.Y > 1 + top) & (r.Y < H)
        turn = lambda q: np.swapaxes(q, 0, 1); round_ = np.sqrt(np.clip(1 - xx ** 2, 0, 1)); r.z = 4 + 17 * round_ + turn(relief) * 1.2 - 3 * turn(c); r.rgb = turn(rgb) * (1 - .85 * turn(c)[..., None]); r.rough = .62 - .1 * turn(late); cut = step(7, 4.5, r.Y - top); r.rgb = mix(r.rgb, mix(lin('#c4874c'), lin('#7a4322'), (.5 + .5 * np.sin(xx * 24))[..., None]), cut[..., None]); r.z -= 3 * cut; finish('post', r, 'sky')
    @piece
    def knob():
        """What a slider is held by: turned pine."""
        W = 30; r = Relief(W, W, 3); x, y = r.X - W / 2, r.Y - W / 2; q = np.hypot(x, y) / (W / 2 - .8); r.inside = q < 1; g, relief, late, fibre = grain(r, 33, 'pine', .7, 0); r.rgb = g; dome = np.sqrt(np.clip(1 - q ** 2.6, 0, 1)); r.z = 4 + 11 * dome - 2.2 * np.exp(-((q - .62) / .07) ** 2) + .4 * relief; r.rgb = r.rgb * (1 - .45 * np.exp(-((q - .62) / .06) ** 2))[..., None]; r.rough[:] = .36; finish('knob', r, 'sky', 128, coat=.6)

    @piece
    def roof():
        """The little roof over the trail map, with a winter on it."""
        W, H = 840, 104; r = Relief(W, H, 6); X, Y = r.X, r.Y; o = np.zeros_like(X); s = np.abs(X - W / 2) / (W / 2); eave = 26 + 58 * s; under = (Y > eave) & (Y < eave + 19) & (s < .985); r.inside = under.copy(); rgb, relief, late, fibre = grain(r, 90, 'log', 1.2, 2); d = dist(under); r.z = np.where(under, 24 - 4 * (1 - np.sqrt(np.clip(1 - (1 - np.clip(d / 4, 0, 1)) ** 2, 0, 1))) + relief, 0); r.rgb = rgb
        gable = (Y >= eave + 15) & (Y < 96) & (s < .93); g2, rel2, l2, f2 = grain(r, 95, 'dark', 1.0, 3); use = gable & ~under; r.z = np.where(use, 8 + rel2, r.z); r.rgb = np.where(use[..., None], g2, r.rgb); r.inside |= gable
        top = eave - 19 - 4 * noise(X, o, 90, 1, 91) - 2 * noise(X, o, 30, 1, 92) + 14 * step(.93, 1.0, s) ** 1.5; lip = eave + 5 + 3 * noise(X, o, 34, 1, 93) + 2.4 * noise(X, o, 13, 1, 94) + 5 * np.maximum(0, noise(X, o, 21, 1, 96)) ** 1.5; cap = ndi.gaussian_filter(((Y > top) & (Y < lip) & (s < .998)).astype(float), 3) > .5; q = np.clip(dist(cap, .8) / 11, 0, 1); zc = 30 + 17 * np.sqrt(np.clip(1 - (1 - q) ** 2, 0, 1)) + .8 * noise(X, Y, 28, 13, 97) + .2 * noise(X, Y, 3, 3, 98)
        r.z = np.where(cap, zc, r.z); r.rgb = np.where(cap[..., None], np.array([.90, .93, .97]), r.rgb); r.rough = np.where(cap, .85, .6); r.inside |= cap; rng = np.random.default_rng(12); ice = np.zeros_like(X, bool)
        for x in np.concatenate([rng.uniform(20, 120, 6), rng.uniform(W - 120, W - 20, 6), rng.uniform(150, W - 150, 7)]):
            L = rng.uniform(7, 19); y0 = np.interp(abs(x - W / 2) / (W / 2), [0, 1], [26, 84]) + 17; t = np.clip((Y - y0) / L, 0, 1); w = 2.1 * (1 - t) ** .8; m = (Y > y0 - 2) & (Y < y0 + L) & (np.abs(X - x + .5 * np.sin(Y / 3)) < w); ice |= m; r.z = np.where(m, 28 + 2 * np.sqrt(np.clip(1 - ((X - x) / np.maximum(w, .2)) ** 2, 0, 1)), r.z)
        r.rgb = np.where(ice[..., None], np.array([.72, .85, .97]), r.rgb); r.rough = np.where(ice, .08, r.rough); r.inside |= ice; finish('roof', r, 'sky')

    def pin(name, metal, enamel):
        def f():
            r = Relief(60, 60, 3); x, y = r.X - 30, r.Y - 30; rr = np.hypot(x, y); r.inside = rr < 28.5; r.z = 7 + 2.2 * np.sqrt(np.clip(1 - (rr / 29) ** 2, 0, 1)) - 2 * step(26.5, 28.5, rr); r.rgb[:] = lin(metal); r.metal[:] = .92; r.rough[:] = .24
            ridge = np.interp(x, [-30, -18, -11, -2, 5, 11, 17, 30], [12, -1, 4, -15, -3, -8, 2, 14]); sky = (rr < 22.5) & (y < ridge - .9); land = (rr < 22.5) & (y > ridge + .9); spine = 1.8 * np.sin(y * .5) + x + 2; low = y > 8.5 + 2.5 * np.sin(x * .35)
            for m, c in ((sky, enamel[0]), (land & (spine > .7), enamel[1]), (land & (spine < -.7), enamel[2]), (land & low, enamel[3])): d = dist(m); r.rgb = np.where(m[..., None], lin(c), r.rgb); r.metal = np.where(m, 0, r.metal); r.z = np.where(m, r.z - 1.5 * np.clip(d / .8, 0, 1), r.z); r.rough = np.where(m, .12, r.rough)
            for q in (-1.7, 1.7): t = np.abs(x - 7 * np.sin((y - 4) * .22) - q) < .8; t &= land & (y > -2); r.rgb[t] = lin(metal); r.metal[t] = .92; r.z[t] += 1.4
            r.z = ndi.gaussian_filter(r.z, .7); finish(name, r, 'sky', 128, coat=.7)
        P[name] = f
    pin('pin-gold', '#ffb53d', ('#933519', '#fff3d6', '#f2b3ab', '#ffe6d6')); pin('pin-silver', '#d5dbe4', ('#28456d', '#ffffff', '#9fb6dc', '#dfeafa')); pin('pin-bronze', '#c9713a', ('#22495e', '#f6c7c0', '#a98fb0', '#f3d9cf'))
    return P
