"""The lodge's workshop. Every board, rope, lantern and pennant of the interface is made here: the shape,
the grain and the paint are worked out with numpy, and Blender's path tracer lights them with the same
fire, window and sky as the game. Runs on GitHub (.github/workflows/workshop.yml):

    python tools/workshop/bake.py <piece> [<piece> ...]     writes artifacts/workshop/<piece>.png

Lengths are CSS pixels. One Blender unit is a hundred of them."""
import math, os, sys, time
import numpy as np
from scipy import ndimage as ndi
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = 'artifacts/workshop'
S = 3            # samples, and finished pixels, per CSS pixel
U = .01          # Blender units per CSS pixel

# ---- numbers ---------------------------------------------------------------------------------------
def lin(h):
    c = np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def unsrgb(a): return np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)
def step(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, t): return a + (b - a) * t
def noise(X, Y, cx, cy, seed):
    """Smooth noise in -1..1 with cells of cx by cy pixels."""
    rng = np.random.default_rng(seed); u, v = X / cx, Y / cy
    iu, iv = np.floor(u).astype(int), np.floor(v).astype(int); fu, fv = u - iu, v - iv
    iu -= iu.min(); iv -= iv.min(); g = rng.random((iv.max() + 2, iu.max() + 2)) * 2 - 1
    s = lambda t: t * t * t * (t * (t * 6 - 15) + 10); fu, fv = s(fu), s(fv)
    return mix(mix(g[iv, iu], g[iv, iu + 1], fu), mix(g[iv + 1, iu], g[iv + 1, iu + 1], fu), fv)
def fbm(X, Y, cx, cy, seed, octaves=4, gain=.5):
    out, amp, total = 0, 1, 0
    for i in range(octaves): out = out + amp * noise(X, Y, cx / 2 ** i, cy / 2 ** i, seed + i * 101); total += amp; amp *= gain
    return out / total

# ---- wood ------------------------------------------------------------------------------------------
WOODS = {   # early wood, late wood, and the tone in between: taken from the lodge's logs, floor and hearth
    'log':  ('#8a4a26', '#3a1408', '#67301a'),
    'pine': ('#dda566', '#94532a', '#c4874c'),
    'dark': ('#5e2b16', '#210804', '#431a0d'),
}
class Relief:
    """A thing seen from the front: height in pixels, colour, roughness, and where it is at all."""
    def __init__(self, w, h, margin):
        self.w, self.h, self.m = w, h, margin
        nx, ny = int(round((w + 2 * margin) * S)), int(round((h + 2 * margin) * S))
        self.X, self.Y = np.meshgrid((np.arange(nx) + .5) / S - margin, (np.arange(ny) + .5) / S - margin)
        self.z = np.zeros((ny, nx)); self.rgb = np.zeros((ny, nx, 3)); self.rough = np.full((ny, nx), .6); self.metal = np.zeros((ny, nx)); self.inside = np.zeros((ny, nx), bool)

def silhouette(r, seed, wobble=1.6, corner=4, slant=2.5, live=0):
    """Hand-cut edges: a slow bow, small waves, ends sawn not quite square."""
    X, Y, W, H = r.X, r.Y, r.w, r.h; rng = np.random.default_rng(seed)
    o = np.zeros_like(X)
    top = wobble * (noise(X, o, 90, 1, seed) + .5 * noise(X, o, 31, 1, seed + 1) + .22 * noise(X, o, 9, 1, seed + 2)) + live * noise(X, o, 120, 1, seed + 3)
    bot = wobble * (noise(X, o, 80, 1, seed + 4) + .5 * noise(X, o, 27, 1, seed + 5) + .22 * noise(X, o, 8, 1, seed + 6)) + live * noise(X, o, 140, 1, seed + 7)
    a, b = rng.uniform(-slant, slant, 2); yy = Y / H - .5
    left = a * yy + .7 * noise(Y, o, 14, 1, seed + 8) + .35 * noise(Y, o, 4, 1, seed + 9); right = b * yy + .7 * noise(Y, o, 13, 1, seed + 10) + .35 * noise(Y, o, 4, 1, seed + 11)
    m = (Y > top) & (Y < H + bot) & (X > left) & (X < W + right)
    return ndi.gaussian_filter(m.astype(float), corner * S * .5) > .5

def grain(r, seed, wood, scale=1.0, knots=1):
    """Growth rings cut by the plank's face, bent around knots; fibres and pores on top."""
    X, Y, W, H = r.X, r.Y, r.w, r.h; rng = np.random.default_rng(seed); o = np.zeros_like(X)
    centre = H * rng.uniform(.25, .75); depth = 7 + 9 * noise(X, o, 210, 1, seed + 20) + X * rng.uniform(-.025, .025)
    wav = 2.6 * noise(X, Y, 95, 30, seed + 21) + .9 * noise(X, Y, 34, 12, seed + 22)
    ring = np.sqrt((Y - centre + wav) ** 2 + (depth * 1.6) ** 2)
    dark = np.zeros_like(X)
    for _ in range(knots):
        kx, ky, s = rng.uniform(.12, .88) * W, rng.uniform(.2, .8) * H, rng.uniform(4.2, 7.5) * scale
        q = ((X - kx) / (s * 3.2)) ** 2 + ((Y - ky) / (s * 1.5)) ** 2
        ring = ring + 17 * scale * np.exp(-q); core = ((X - kx) / (s * 1.05)) ** 2 + ((Y - ky) / (s * .82)) ** 2
        dark = np.maximum(dark, np.exp(-core * 1.25))
    t = ring / (4.3 * scale) + .25 * noise(X, Y, 40, 6, seed + 23); f = t - np.floor(t)
    late = step(.35, .93, f) * (1 - step(.94, 1, f))
    fibre = .6 * noise(X, Y, 46, .9, seed + 24) + .4 * noise(X, Y, 17, .55, seed + 25)
    pores = step(.52, .82, noise(X, Y, 9, .5, seed + 26)) * step(-.2, .5, noise(X, Y, 60, 14, seed + 27))
    tone = .5 * fbm(X, Y, 130, 38, seed + 28, 3) + .28 * noise(X, Y, 320, 24, seed + 29)
    early, latec, mid = [lin(c) for c in WOODS[wood]]
    k = np.clip(late * .72 + fibre * .20 + .12 - tone * .32, 0, 1)[..., None]
    rgb = np.where(k < .5, mix(early, mid, k * 2), mix(mid, latec, k * 2 - 1))
    rgb = rgb * (1 - .55 * pores[..., None] * .6) * (1 - .78 * dark[..., None])
    relief = .30 * late + .34 * fibre - .5 * pores + .9 * noise(X, Y, 70, 26, seed + 30) + .5 * noise(X, Y, 24, 13, seed + 31) - .5 * dark
    return rgb, relief, late, fibre

def cracks(r, seed, n=3):
    X, Y, W, H = r.X, r.Y, r.w, r.h; rng = np.random.default_rng(seed + 60); c = np.zeros_like(X); o = np.zeros_like(X)
    for _ in range(n):
        right = rng.random() < .5; L = rng.uniform(16, 58); y0 = rng.uniform(.18, .82) * H; along = (W - X) if right else X
        path = y0 + 1.6 * noise(X, o, 22, 1, rng.integers(1 << 30)) + .5 * noise(X, o, 6, 1, rng.integers(1 << 30))
        width = np.clip(1.15 * (1 - along / L), 0, 1.15); c = np.maximum(c, np.where(width > 0, step(1, 0, np.abs(Y - path) / np.maximum(width, 1e-3)), 0))
    return c

def lettering(r, text, font, size, x, y, track=0, anchor='ls', angle=0):
    """Coverage of a word on the board: x and y are the start of its baseline."""
    k = 2; ny, nx = r.X.shape; im = Image.new('L', (nx * k, ny * k), 0); d = ImageDraw.Draw(im); f = ImageFont.truetype(font, int(size * S * k))
    px, py = (x + r.m) * S * k, (y + r.m) * S * k
    if track or anchor == 'ls':
        for i, ch in enumerate(text):
            d.text((px, py), ch, font=f, fill=255, anchor='ls'); px += f.getlength(text[i:i + 2]) - f.getlength(text[i + 1:i + 2]) + track * S * k if i + 1 < len(text) else 0
    else: d.text((px, py), text, font=f, fill=255, anchor=anchor)
    if angle: im = im.rotate(angle, Image.BICUBIC, center=((x + r.m) * S * k, (y + r.m) * S * k))
    return np.asarray(im.resize((nx, ny), Image.LANCZOS)) / 255.

def carve(r, cover, depth=3.2, slope=1.0, paint=None, worn=.35, seed=0):
    """A V cut that runs deeper where the stroke is wider, and paint rubbed into it."""
    inside = ndi.distance_transform_edt(cover > .5) / S; cut = np.minimum(inside * slope, depth); edge = step(0, .5, inside)
    r.z -= cut * (cover > .5); r.z -= .0
    if paint is not None:
        n = .5 + .5 * fbm(r.X, r.Y, 26, 7, seed + 90, 4); keep = edge * step(worn - .22, worn + .12, n + .25 * step(0, 2.2, inside))
        r.rgb = mix(r.rgb, lin(paint) * (.90 + .16 * n[..., None]), (keep * np.clip(cover * 1.4, 0, 1))[..., None]); r.rough = mix(r.rough, .42, keep)
    return cut

def kuwahara(img, radius, sharp=8.):
    """Turns a picture of the mountain into flat, brushed strokes that keep their edges."""
    n = int(math.ceil(radius)) * 2 + 1; c = n // 2; y, x = np.mgrid[:n, :n] - c; rr = np.hypot(x, y); a = np.arctan2(y, x)
    g = np.exp(-(rr / (radius * .62)) ** 2) * (rr <= radius + .5); num = np.zeros_like(img); den = np.zeros(img.shape[:2])
    lum = img @ np.array([.3, .59, .11])
    for i in range(8):
        d = np.abs((a - i * math.pi / 4 + math.pi) % (2 * math.pi) - math.pi); k = g * np.clip(1 - d / (math.pi / 4 * 1.12), 0, 1) ** .7; k[c, c] = g[c, c] / 8; k /= k.sum()
        mean = np.stack([ndi.convolve(img[..., j], k, mode='nearest') for j in range(3)], -1); m = ndi.convolve(lum, k, mode='nearest'); v = np.maximum(ndi.convolve(lum * lum, k, mode='nearest') - m * m, 0)
        w = 1 / (1 + (np.sqrt(v) * 255) ** (sharp / 2)); num += mean * w[..., None]; den += w
    return num / den[..., None]

def board(w, h, seed, wood='pine', margin=16, picture=None, wobble=1.6, thick=15, bevel=5.5, knots=1, live=0, corner=4, worn=.30, scale=1.0, n_cracks=3):
    r = Relief(w, h, margin); r.inside = silhouette(r, seed, wobble, corner, live=live)
    d = ndi.distance_transform_edt(r.inside) / S; d = np.maximum(d - .2, 0)
    rgb, relief, late, fibre = grain(r, seed, wood, scale, knots); o = np.zeros_like(d)
    # The edge is taken off with a knife, in short strokes of uneven width.
    strokes = 1 + .42 * ndi.gaussian_filter(np.repeat(np.random.default_rng(seed + 5).uniform(-1, 1, (1, r.X.shape[1] // (15 * S) + 2)), 15 * S, 1)[:, :r.X.shape[1]], (0, 2.2 * S)); bev = bevel * strokes
    t = np.clip(d / bev, 0, 1); r.z = thick - bev * (1 - np.sqrt(np.clip(1 - (1 - t) ** 2, 0, 1))) + relief * step(0, 5, d)
    c = cracks(r, seed, n_cracks); r.z -= 3.4 * c; rgb = rgb * (1 - .85 * c[..., None])
    rgb = rgb * mix(.62, 1, step(0, 7, d))[..., None] * mix(1.22, 1, step(1.2, 4.2, np.abs(d - bev * .55)))[..., None]
    r.rgb = rgb; r.rough = .58 - .12 * late + .1 * fibre; r.d = d; r.late = late; r.fibre = fibre
    if picture is not None:
        # Oil paint straight on the wood: gone where hands and weather have been, thin along the grain.
        n = .5 + .5 * fbm(r.X, r.Y, 40, 10, seed + 70, 4); fine = .5 + .5 * noise(r.X, r.Y, 15, 1.1, seed + 71)
        gone = np.clip(step(5.5, 1.6, d + 3.2 * (n - .5)) + step(1 - worn * .62, 1 - worn * .62 + .16, .55 * n + .45 * fine) + 1.2 * c, 0, 1)
        r.rgb = mix(r.rgb, picture, (1 - gone)[..., None] * (1 - .10 * late[..., None])); r.rough = mix(r.rough, .40, 1 - gone); r.z += .55 * (1 - gone); r.paint = 1 - gone
    return r

def picture(name, r, focus=(.5, .4), zoom=1.0, radius=3.4, gain=1.0, sat=1.12, shade=None):
    """A view from the game, cropped to the board and painted over."""
    im = Image.open(os.path.join(HERE, 'pictures', name)).convert('RGB'); ny, nx = r.X.shape; a = nx / ny
    w = im.width / zoom; h = w / a
    if h > im.height: h = im.height; w = h * a
    x0 = np.clip(focus[0] * im.width - w / 2, 0, im.width - w); y0 = np.clip(focus[1] * im.height - h / 2, 0, im.height - h)
    p = np.asarray(im.resize((nx, ny), Image.LANCZOS, box=(x0, y0, x0 + w, y0 + h))) / 255.
    p = kuwahara(p, radius * S / 2); g = p @ np.array([.3, .59, .11]); p = np.clip(g[..., None] + (p - g[..., None]) * sat, 0, 1)
    p = unsrgb(p) * gain
    if shade is not None: p = p * shade[..., None]
    return p

# ---- light -----------------------------------------------------------------------------------------
def scene_for(r, rig, samples=96):
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; cy = sc.cycles
    cy.device = 'CPU'; cy.samples = samples; cy.use_adaptive_sampling = True; cy.adaptive_threshold = .02; cy.use_denoising = True; cy.denoiser = 'OPENIMAGEDENOISE'; cy.denoising_input_passes = 'RGB_ALBEDO_NORMAL'
    cy.max_bounces = 6; cy.caustics_reflective = False; cy.caustics_refractive = False; sc.render.film_transparent = True; sc.render.threads_mode = 'AUTO'
    sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.image_settings.color_depth = '8'; sc.render.image_settings.compression = 60
    W, H = (r.w + 2 * r.m) * U, (r.h + 2 * r.m) * U; sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = r.X.shape[1], r.X.shape[0], 100
    cam = bpy.data.cameras.new('cam'); cam.type = 'ORTHO'; cam.ortho_scale = max(W, H); co = bpy.data.objects.new('cam', cam); co.location = (0, 0, 20); sc.collection.objects.link(co); sc.camera = co
    world = bpy.data.worlds.new('w'); world.use_nodes = True; bg = world.node_tree.nodes['Background']; sc.world = world
    def area(name, at, size, power, colour, to=(0, 0, 0)):
        L = bpy.data.lights.new(name, 'AREA'); L.shape = 'DISK'; L.size = size; L.energy = power; L.color = colour; ob = bpy.data.objects.new(name, L); ob.location = at
        import mathutils; ob.rotation_euler = (mathutils.Vector(to) - mathutils.Vector(at)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(ob); return ob
    if rig == 'fire':       # the hearth stands to the right and a little below, candles hang above it, and night is at the window
        bg.inputs[0].default_value = (.20, .085, .040, 1); bg.inputs[1].default_value = .85
        area('fire', (5.2, -1.6, 2.7), 1.7, 430, (1, .47, .17)); area('candles', (2.6, 4.6, 4.2), 1.2, 250, (1, .68, .36)); area('window', (-5.4, 1.4, 2.0), 1.8, 120, (.22, .42, 1))
    elif rig == 'sky':      # sun low on the left, as on the mountain, and a blue dome over everything
        bg.inputs[0].default_value = (.50, .66, 1, 1); bg.inputs[1].default_value = .62
        area('sun', (-5.0, 3.6, 4.6), .9, 720, (1, .93, .82))
    return bpy, sc

def material(bpy, r, name='board', coat=.25):
    ny, nx = r.X.shape
    def image(tag, a):
        im = bpy.data.images.new(name + tag, nx, ny, alpha=True, float_buffer=True); im.colorspace_settings.name = 'Non-Color'
        px = np.ones((ny, nx, 4), np.float32); px[..., :a.shape[-1] if a.ndim == 3 else 3] = a if a.ndim == 3 else a[..., None]; im.pixels.foreach_set(px[::-1].ravel()); im.update(); return im
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; tc = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping')
    mp.inputs['Scale'].default_value = (1 / (nx / S * U), 1 / (ny / S * U), 1); mp.inputs['Location'].default_value = (.5, .5, 0); nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])
    def tex(im):
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = im; t.interpolation = 'Linear'; t.extension = 'EXTEND'; nt.links.new(mp.outputs['Vector'], t.inputs['Vector']); return t
    nt.links.new(tex(image('rgb', np.clip(r.rgb, 0, 1))).outputs['Color'], b.inputs['Base Color'])
    pack = np.stack([np.clip(r.rough, .05, 1), r.metal, ndi.gaussian_filter(r.inside.astype(float), .55)], -1); t = tex(image('pack', pack)); sp = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(t.outputs['Color'], sp.inputs['Color'])
    nt.links.new(sp.outputs['Red'], b.inputs['Roughness']); nt.links.new(sp.outputs['Green'], b.inputs['Metallic']); nt.links.new(sp.outputs['Blue'], b.inputs['Alpha'])
    b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .32; b.inputs['Specular IOR Level'].default_value = .4
    return m

def solid(bpy, r, mat, name='board'):
    """The relief as a mesh: one vertex a sample, walls falling away behind the outline."""
    ny, nx = r.X.shape; keep = ndi.binary_dilation(r.inside, iterations=2); z = np.where(r.inside, r.z, -2.0)
    idx = -np.ones(ny * nx, int); q = keep[:-1, :-1] & keep[1:, :-1] & keep[:-1, 1:] & keep[1:, 1:]; iy, ix = np.nonzero(q)
    quad = np.stack([iy * nx + ix, (iy + 1) * nx + ix, (iy + 1) * nx + ix + 1, iy * nx + ix + 1], 1); used = np.unique(quad); idx[used] = np.arange(len(used)); quad = idx[quad]
    x = (r.X.ravel()[used] - r.w / 2) * U; y = -(r.Y.ravel()[used] - r.h / 2) * U; co = np.stack([x, y, z.ravel()[used] * U], 1).astype(np.float32)
    me = bpy.data.meshes.new(name); me.vertices.add(len(co)); me.vertices.foreach_set('co', co.ravel()); me.loops.add(quad.size); me.loops.foreach_set('vertex_index', quad.ravel().astype(np.int32)); me.polygons.add(len(quad)); me.polygons.foreach_set('loop_start', np.arange(0, quad.size, 4, dtype=np.int32))
    me.update(calc_edges=True); me.polygons.foreach_set('use_smooth', np.ones(len(quad), bool)); me.materials.append(mat); ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob); return ob

def wall(bpy, r, back=14, strength=.5):
    """What hangs casts a shadow on what is behind it."""
    me = bpy.data.meshes.new('wall'); a = 30; z = -back * U; me.from_pydata([(-a, -a, z), (a, -a, z), (a, a, z), (-a, a, z)], [], [(0, 1, 2, 3)]); ob = bpy.data.objects.new('wall', me); bpy.context.scene.collection.objects.link(ob); ob.is_shadow_catcher = True
    return ob

def shoot(bpy, sc, name):
    os.makedirs(OUT, exist_ok=True); sc.render.filepath = os.path.abspath(OUT + '/' + name + '.png'); t = time.time(); bpy.ops.render.render(write_still=True); print(name, sc.render.resolution_x, 'x', sc.render.resolution_y, '%.0f s' % (time.time() - t), flush=True)

def finish(name, r, rig, samples=96, coat=.25, shadow=True, extra=None):
    bpy, sc = scene_for(r, rig, samples); solid(bpy, r, material(bpy, r, coat=coat))
    if extra: extra(bpy, sc, r)
    if shadow: wall(bpy, r)
    shoot(bpy, sc, name)

# ---- hardware --------------------------------------------------------------------------------------
def simple(bpy, name, colour, rough=.5, metal=0., emit=None, power=0., **more):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*lin(colour), 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if emit: b.inputs['Emission Color'].default_value = (*lin(emit), 1); b.inputs['Emission Strength'].default_value = power
    for k, v in more.items(): b.inputs[k.replace('_', ' ')].default_value = v
    return m
def tube(bpy, pts, radius, mat, name='tube', closed=False):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = radius * U; cu.bevel_resolution = 5; s = cu.splines.new('POLY'); s.points.add(len(pts) - 1); s.points.foreach_set('co', np.c_[np.asarray(pts) * U, np.ones(len(pts))].astype(np.float32).ravel()); s.use_cyclic_u = closed; s.use_smooth = True
    ob = bpy.data.objects.new(name, cu); cu.materials.append(mat); bpy.context.scene.collection.objects.link(ob); return ob
def at(r, x, y, z=0): return np.array([x - r.w / 2, -(y - r.h / 2), z])
def rope(bpy, a, b, mat, radius=2.5, pitch=15., strands=3):
    """Three strands laid round each other."""
    a, b = np.asarray(a, float), np.asarray(b, float); L = np.linalg.norm(b - a); n = max(8, int(L * 1.4)); t = np.linspace(0, L, n); d = (b - a) / L; u = np.cross(d, [0, 0, 1.]); u /= np.linalg.norm(u); v = np.cross(d, u)
    for k in range(strands):
        p = 2 * np.pi * (t / pitch + k / strands); tube(bpy, a + np.outer(t, d) + radius * .52 * (np.outer(np.cos(p), u) + np.outer(np.sin(p), v)), radius * .60, mat, 'rope')
def eye(bpy, r, x, y, iron, z=8, size=5.2):
    """An iron eye screwed into the top edge, for the rope to run through."""
    a = np.linspace(0, 2 * np.pi, 40, endpoint=False); c = at(r, x, y - size - 1.5, z); tube(bpy, c + np.c_[np.cos(a) * size, np.sin(a) * size, np.zeros(40)], 1.55, iron, 'eye', True); tube(bpy, np.array([c + [0, -size, 0], c + [0, -size - 7, 0]]), 1.9, iron, 'shank')
def nail(bpy, r, x, y, iron, z=15.2, size=2.6):
    import bmesh
    me = bpy.data.meshes.new('nail'); bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=12, radius=size * U); bm.to_mesh(me); bm.free(); me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); ob = bpy.data.objects.new('nail', me); ob.location = at(r, x, y, z) * U; ob.scale = (1, 1, .45); me.materials.append(iron); bpy.context.scene.collection.objects.link(ob)

FONT = lambda name: os.path.join('fonts', name + '.ttf')
CREAM, SNOW, BURN = '#ffe9c4', '#fff8ee', '#2a0c04'

# ---- pieces ----------------------------------------------------------------------------------------
def trail(name, title, w, h, seed, pic, focus, zoom, size, font, gain=1.0):
    def make():
        r = board(w, h, seed, 'log', knots=1, worn=.28); left = .42 + .58 * step(.10, .62, r.X / w); r = board(w, h, seed, 'log', knots=1, worn=.28, picture=picture(pic, r, focus, zoom, shade=left, gain=gain))
        carve(r, lettering(r, title, FONT(font), size, 22, h / 2 + size * .345), depth=2.6, paint=SNOW, worn=.16, seed=seed)
        def hang(bpy, sc, r):
            iron = simple(bpy, 'iron', '#4a4038', .38, .9); hemp = simple(bpy, 'hemp', '#b98a58', .85)
            for x in (34, w - 34): eye(bpy, r, x, 1.5, iron); rope(bpy, at(r, x, -11, 8), at(r, x, -r.m - 6, 8), hemp)
        finish(name, r, 'fire', extra=hang)
    return make
def plank(name, w, h, seed, rig, wood='pine', word=None, font='display', size=22):
    def make():
        r = board(w, h, seed, wood, knots=1)
        if word: carve(r, lettering(r, word, FONT(font), size, 24, h / 2 + size * .345), depth=2.4, paint=BURN if wood == 'pine' else CREAM, worn=.10, seed=seed)
        def iron(bpy, sc, r):
            m = simple(bpy, 'iron', '#4a4038', .42, .9)
            for x in (10, w - 10): nail(bpy, r, x, h / 2, m)
        finish(name, r, rig, extra=iron)
    return make

PIECES = {}
if __name__ == '__main__':
    import pieces
    PIECES.update(pieces.make(sys.modules[__name__]))
    for p in sys.argv[1:] or PIECES: PIECES[p]()
