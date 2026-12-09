"""
Star Rotor: machine gun effects (muzzle flash, tracer, hit sparks).

Builds every effect as flat, hard-edged toon shapes (stacked colour bands, no soft gradients),
then renders them with an orthographic camera into ONE texture sheet the game uses:
public/vfx/gun_fx.png (1024 x 1024, transparent).

Run it (Blender 4.0 or newer):
    blender -b --factory-startup --python art/vfx/gun_fx.py
(If pngquant is installed, the PNG is then compressed ~8x.) It also saves art/vfx/gun_fx.blend so the shapes can be tweaked by hand. After editing the
.blend, re-render it (F12 / Render Image) and save over public/vfx/gun_fx.png, keeping the
same layout, or edit the numbers here and re-run the script.

Sheet layout (pixels, origin top-left) - must match CELLS in src/game/GunFx.ts:
    tracer 0..3     0/512, 0/64  512 x 64 each   (tip points right)
    flash 0..3      0/512, 128/320  512 x 192 each   (base on the left, fires right)
    hit 0..3        0/256/512/768, 512  256 x 256   (spark on an enemy)
    ground 0..3     0/256/512/768, 768  256 x 256   (bullet hitting the ground)
"""

import math
import os
import random
import shutil
import subprocess

import addon_utils
import bmesh
import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
OUT_PNG = os.path.join(ROOT, 'public', 'vfx', 'gun_fx.png')
OUT_BLEND = os.path.join(HERE, 'gun_fx.blend')

SHEET = 1024  # pixels
PPU = 64  # pixels per Blender unit, so the sheet is 16 x 16 units

# Toon palette: each effect is drawn as stacked bands, outermost first.
HALO = ((1.0, 0.27, 0.02), 0.55)  # deep red-orange, see-through outer band
ORANGE = ((1.0, 0.50, 0.10), 1.0)
YELLOW = ((1.0, 0.82, 0.25), 1.0)
CREAM = ((1.0, 0.98, 0.88), 1.0)
# The tracer's tail cools like the missile trail: into neon pink, then black smoke.
PINK = ((1.0, 0.17, 0.62), 1.0)
PINK_HALO = ((0.78, 0.06, 0.42), 0.55)
SMOKE = ((0.09, 0.06, 0.11), 1.0)
SMOKE_LIT = ((0.30, 0.13, 0.30), 1.0)
SMOKE_HALO = ((0.09, 0.06, 0.11), 0.45)

# Swap the colours for an element ($FX_PALETTE: fire, cryo, plasma or arc; see palettes.py).
import sys  # noqa: E402

sys.path.insert(0, HERE)
import palettes  # noqa: E402

OUT_PNG, OUT_BLEND = palettes.apply(globals(), OUT_PNG, OUT_BLEND)


def srgb_to_linear(c):
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


# ---------------------------------------------------------------------------- scene


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    addon_utils.enable('cycles', default_set=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.device = 'CPU'
    s.cycles.samples = 32
    s.cycles.use_denoising = False
    s.cycles.max_bounces = 0
    s.render.film_transparent = True
    s.render.filter_size = 1.0  # crisp toon edges, still anti-aliased
    s.render.resolution_x = s.render.resolution_y = SHEET
    s.render.resolution_percentage = 100
    s.render.image_settings.file_format = 'PNG'
    s.render.image_settings.color_mode = 'RGBA'
    s.render.image_settings.color_depth = '8'
    s.view_settings.view_transform = 'Standard'  # colours come out exactly as picked
    s.view_settings.look = 'None'

    cam_data = bpy.data.cameras.new('SheetCam')
    cam_data.type = 'ORTHO'
    cam_data.ortho_scale = SHEET / PPU
    cam = bpy.data.objects.new('SheetCam', cam_data)
    cam.location = (SHEET / PPU / 2, SHEET / PPU / 2, 20)
    s.collection.objects.link(cam)
    s.camera = cam
    return s


_mats = {}


def band_material(band):
    """Flat emission with a fixed opacity: no lighting, so every band is one solid colour."""
    color, alpha = band
    key = (color, alpha)
    if key in _mats:
        return _mats[key]
    m = bpy.data.materials.new(f'band_{len(_mats)}')
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = (*srgb_to_linear(color), 1)
    em.inputs['Strength'].default_value = 1.0
    tr = nt.nodes.new('ShaderNodeBsdfTransparent')
    mix = nt.nodes.new('ShaderNodeMixShader')
    mix.inputs['Fac'].default_value = alpha
    nt.links.new(tr.outputs[0], mix.inputs[1])
    nt.links.new(em.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs['Surface'])
    m.blend_method = 'BLEND'
    _mats[key] = m
    return m


def collection(name):
    c = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(c)
    return c


def mesh_obj(name, verts, faces, band, coll, cx, cy, z):
    me = bpy.data.meshes.new(name)
    me.from_pydata([(cx + x, cy + y, z) for x, y in verts], [], faces)
    me.materials.append(band_material(band))
    ob = bpy.data.objects.new(name, me)
    coll.objects.link(ob)
    return ob


def poly(name, pts, band, coll, cx, cy, z, center=(0.0, 0.0)):
    """A flat filled shape that is star-shaped around `center` (stars, sparks): a triangle fan."""
    verts = [center] + list(pts)
    n = len(pts)
    faces = [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)]
    return mesh_obj(name, verts, faces, band, coll, cx, cy, z)


def spark(name, pts, band, coll, cx, cy, z):
    """A small convex shape (diamond): fanned from its own middle."""
    mx = sum(x for x, _ in pts) / len(pts)
    my = sum(y for _, y in pts) / len(pts)
    return poly(name, pts, band, coll, cx, cy, z, center=(mx, my))


def strip(name, top, bottom, band, coll, cx, cy, z):
    """A flat band between two matching edge lines (slashes, rings, the tracer): a quad strip."""
    n = len(top)
    faces = [(i, i + 1, n + i + 1, n + i) for i in range(n - 1)]
    return mesh_obj(name, list(top) + list(bottom), faces, band, coll, cx, cy, z)


def cell_origin(px, py, w, h):
    """World position of a cell's centre, from its pixel rect (origin top-left)."""
    return (px + w / 2) / PPU, (SHEET - py - h / 2) / PPU


# ---------------------------------------------------------------------------- shapes


def star(spikes, valley, back=0.3, steps=10):
    """
    A star outline around the origin. `spikes` is a list of (angle, length, half_width_angle);
    `valley(angle)` gives the radius between spikes. The back (angles past the outermost spikes)
    is a small rounded cap of radius `back`.
    """
    spikes = sorted(spikes)
    pts = []
    for i, (a, length, hw) in enumerate(spikes):
        pts.append((math.cos(a - hw) * valley(a - hw), math.sin(a - hw) * valley(a - hw)))
        pts.append((math.cos(a) * length, math.sin(a) * length))
        pts.append((math.cos(a + hw) * valley(a + hw), math.sin(a + hw) * valley(a + hw)))
        if i + 1 < len(spikes):
            mid = (a + hw + spikes[i + 1][0] - spikes[i + 1][2]) / 2
            r = valley(mid) * 0.92
            pts.append((math.cos(mid) * r, math.sin(mid) * r))
    # Rounded back cap from the last spike round to the first.
    a0 = spikes[-1][0] + spikes[-1][2]
    a1 = spikes[0][0] - spikes[0][2] + 2 * math.pi
    for k in range(1, steps):
        a = a0 + (a1 - a0) * k / steps
        pts.append((math.cos(a) * back, math.sin(a) * back))
    return pts


def scaled(pts, k, ox=0.0, oy=0.0):
    return [(ox + (x - ox) * k, oy + (y - oy) * k) for x, y in pts]


def crescent(cx, cy, r, a0, a1, thick, steps=14):
    """A thin curved slash (like a sword swipe), thickest in the middle, pointed at both ends.
    Returns its (outer, inner) edges for strip()."""
    outer, inner = [], []
    for k in range(steps + 1):
        t = k / steps
        a = a0 + (a1 - a0) * t
        w = thick * math.sin(math.pi * t) ** 0.8
        outer.append((cx + math.cos(a) * (r + w / 2), cy + math.sin(a) * (r + w / 2)))
        inner.append((cx + math.cos(a) * (r - w / 2), cy + math.sin(a) * (r - w / 2)))
    return outer, inner


def diamond(a, r0, r1, w):
    """A thin spark streak pointing outward along angle `a`, from radius r0 to r1."""
    c, s = math.cos(a), math.sin(a)
    mid = r0 + (r1 - r0) * 0.35
    return [  # convex, so the fan from its first point (see spark()) fills it
        (c * r0, s * r0),
        (c * mid - s * w, s * mid + c * w),
        (c * r1, s * r1),
        (c * mid + s * w, s * mid - c * w),
    ]


# ---------------------------------------------------------------------------- muzzle flash


def build_flash(coll, px, py, seed):
    """A forward cone burst: one long spike, a few diagonal ones, short side ones, crescents."""
    rng = random.Random(seed)
    cx, cy = cell_origin(px, py, 512, 192)
    base_x = -3.4  # the barrel end sits near the cell's left edge
    ox, oy = cx + base_x, cy

    spikes = [(rng.uniform(-0.03, 0.03), rng.uniform(5.3, 5.8), 0.09)]
    for side in (-1, 1):
        spikes.append((side * rng.uniform(0.15, 0.22), rng.uniform(3.6, 4.4), 0.09))
        spikes.append((side * rng.uniform(0.38, 0.5), rng.uniform(2.1, 2.6), 0.1))
        if rng.random() < 0.8:
            spikes.append((side * rng.uniform(0.95, 1.2), rng.uniform(0.9, 1.2), 0.12))

    def valley(a):
        # A solid cone body straight ahead, slim at the barrel; the spikes poke out of it.
        return 0.42 + 2.3 * max(0.0, math.cos(a)) ** 6

    outline = star(spikes, valley, back=0.3)
    poly('flash_halo', scaled(outline, 1.08, 0.5), HALO, coll, ox, oy, 0.0)
    poly('flash_orange', outline, ORANGE, coll, ox, oy, 0.1)

    inner_spikes = [(a, 0.25 + (length - 0.25) * 0.66, hw * 0.9) for a, length, hw in spikes]
    poly('flash_yellow', star(inner_spikes, lambda a: valley(a) * 0.68, back=0.22), YELLOW, coll, ox, oy, 0.2)
    core_spikes = [(a, 0.2 + (length - 0.2) * 0.45, hw * 0.8) for a, length, hw in spikes if length > 3]
    poly('flash_core', star(core_spikes, lambda a: valley(a) * 0.4, back=0.16), CREAM, coll, ox, oy, 0.3)

    # Curved slashes either side of the barrel (from the 2D FX reference).
    for side in (-1, 1):
        if rng.random() < 0.85:
            r = rng.uniform(0.85, 1.05)
            a_mid = side * rng.uniform(1.0, 1.3)
            span = rng.uniform(0.55, 0.8)
            o, i = crescent(0.1, 0.0, r, a_mid - span / 2, a_mid + span / 2, rng.uniform(0.12, 0.17))
            strip('flash_slash', o, i, YELLOW, coll, ox, oy, 0.25)


# ---------------------------------------------------------------------------- tracer


# Four tracer drawings, so a stream of fire never repeats. Each is (seed, centreline knots,
# tail dash): knots are (t, sideways offset) with t from 0 at the tail to 1 at the tip; the
# centreline is straight lines between them, so kinks are sharp. Every drawing runs straight
# for the last stretch so the bright head sits on the bullet's real position.
TRACERS = [
    (7, [(0.0, 0.02), (0.8, 0.0)], False),
    (19, [(0.0, 0.09), (0.45, -0.07), (0.82, 0.0)], True),
    (23, [(0.0, -0.08), (0.2, 0.07), (0.4, -0.06), (0.6, 0.04), (0.8, 0.0)], False),
    (31, [(0.0, 0.1), (0.3, 0.04), (0.34, -0.07), (0.6, -0.03), (0.64, 0.05), (0.82, 0.0)], True),
]
TRACER_CELLS = [(0, 0), (512, 0), (0, 64), (512, 64)]


def build_tracer(coll, index):
    """
    A streak with jagged, hand-drawn-looking edges, sharp zig-zag kinks, a needle tip, cream
    core and orange rim. Some drawings break off a separate dash at the tail.
    """
    seed, knots, dash = TRACERS[index]
    rng = random.Random(seed)
    px, py = TRACER_CELLS[index]
    cx, cy = cell_origin(px, py, 512, 64)
    length = 7.5
    half_w = 0.2 * rng.uniform(0.9, 1.1)
    head = rng.uniform(0.84, 0.88)
    x0 = -length / 2

    def width(t):
        # Thin tail, widest just behind the head, needle tip.
        if t < head:
            return half_w * (0.12 + 0.88 * (t / head) ** 0.8)
        return half_w * (1 - (t - head) / (1 - head)) ** 0.7

    def centre(t):
        if t >= knots[-1][0]:
            return 0.0
        for (ta, ya), (tb, yb) in zip(knots, knots[1:]):
            if ta <= t <= tb:
                return ya + (yb - ya) * (t - ta) / (tb - ta)
        return knots[0][1]

    # Sample evenly, plus exactly on every knot so the kinks stay sharp.
    ts = sorted(set([k / 56 for k in range(57)] + [t for t, _ in knots]))
    top_j = [1 - (rng.random() ** 3) * 0.35 for _ in ts]
    bot_j = [1 - (rng.random() ** 3) * 0.35 for _ in ts]
    # A tail dash: the streak breaks, leaving a separate sliver behind it.
    gap = (rng.uniform(0.2, 0.26), rng.uniform(0.29, 0.33)) if dash else None

    # Where the colours change along the streak (tail = 0): black smoke below a1, neon pink up
    # to a2, hot orange and yellow beyond. Each inner band changes a bit later than the one
    # around it, so it cools from the outside in.
    a1 = rng.uniform(0.2, 0.27)
    a2 = rng.uniform(0.44, 0.52)

    def band(name, k, colours, z, lift=0.0, delay=0.0):
        """`colours`: (smoke, pink, hot) bands for the three stretches; None leaves a gap."""

        def zone(t):
            return 0 if t < a1 + delay else 1 if t < a2 + delay else 2
        pieces = [[i for i, t in enumerate(ts) if not gap or t <= gap[0]]]
        if gap:
            pieces = [[i for i, t in enumerate(ts) if t <= gap[0]], [i for i, t in enumerate(ts) if t >= gap[1]]]
        for pi, idx in enumerate(pieces):
            top = [(x0 + ts[i] * length, centre(ts[i]) + width(ts[i]) * k * top_j[i] + lift) for i in idx]
            bot = [(x0 + ts[i] * length, centre(ts[i]) - width(ts[i]) * k * bot_j[i] + lift) for i in idx]
            if gap:
                # Both sides of the break come to a sharp point.
                end = -1 if pi == 0 else 0
                top[end] = bot[end] = (top[end][0], centre(ts[idx[end]]) + lift)
            # Cut the strip where its colour changes (the cut point is shared, so no seams).
            run = [0]
            for j in range(1, len(idx)):
                mid = (ts[idx[j - 1]] + ts[idx[j]]) / 2
                end_run = j == len(idx) - 1 or zone((ts[idx[j]] + ts[idx[j + 1]]) / 2) != zone(mid)
                run.append(j)
                if end_run:
                    band_ = colours[zone(mid)]
                    if band_ is not None and len(run) > 1:
                        strip(f'{name}{pi}_{zone(mid)}', [top[r] for r in run], [bot[r] for r in run], band_, coll, cx, cy, z)
                    run = [j]

    band(f'tracer{index}_halo', 1.45, (SMOKE_HALO, PINK_HALO, HALO), 0.0, delay=-0.03)
    band(f'tracer{index}_orange', 1.0, (SMOKE, PINK, ORANGE), 0.1)
    band(f'tracer{index}_yellow', 0.62, (SMOKE_LIT, ORANGE, YELLOW), 0.2, 0.01, delay=0.06)
    band(f'tracer{index}_core', 0.34, (None, None, CREAM), 0.3, 0.015, delay=0.12)


# ---------------------------------------------------------------------------- hits


def build_hits(coll):
    """Spark star on an enemy, 4 frames: flash, burst, streaks fly off, last bits."""
    rng = random.Random(11)
    spikes = []
    for i in range(9):
        a = i / 9 * 2 * math.pi + rng.uniform(-0.25, 0.25)
        spikes.append((a, rng.uniform(0.75, 1.0)))
    for f in range(4):
        cx, cy = cell_origin(f * 256, 512, 256, 256)
        if f == 0:
            star_sp = [(a, 1.25 * k, 0.16) for a, k in spikes]
            poly('hit0_halo', star(star_sp, lambda a: 0.75, back=0.75), HALO, coll, cx, cy, 0.0)
            poly('hit0_yellow', star([(a, 1.0 * k, 0.15) for a, k in spikes], lambda a: 0.55, back=0.55), YELLOW, coll, cx, cy, 0.1)
            poly('hit0_core', star([(a, 0.7 * k, 0.15) for a, k in spikes], lambda a: 0.42, back=0.42), CREAM, coll, cx, cy, 0.2)
        elif f == 1:
            for i, (a, k) in enumerate(spikes):
                spark(f'hit1_spark{i}', diamond(a, 0.2, 1.85 * k, 0.15), ORANGE, coll, cx, cy, 0.1)
                spark(f'hit1_sparkY{i}', diamond(a, 0.25, 1.35 * k, 0.08), YELLOW, coll, cx, cy, 0.2)
            poly('hit1_core', star([(a, 0.75 * k, 0.2) for a, k in spikes], lambda a: 0.38, back=0.38), CREAM, coll, cx, cy, 0.3)
        elif f == 2:
            for i, (a, k) in enumerate(spikes):
                spark(f'hit2_spark{i}', diamond(a, 0.9 * k, 1.9 * k, 0.1), ORANGE, coll, cx, cy, 0.1)
                spark(f'hit2_sparkY{i}', diamond(a, 1.0 * k, 1.6 * k, 0.05), YELLOW, coll, cx, cy, 0.2)
            poly('hit2_core', star([(a, 0.45 * k, 0.2) for a, k in spikes], lambda a: 0.22, back=0.22), YELLOW, coll, cx, cy, 0.2)
        else:
            for i, (a, k) in enumerate(spikes):
                if i % 3 == 2:
                    continue
                spark(f'hit3_spark{i}', diamond(a, 1.45 * k, 1.95 * k, 0.06), ORANGE, coll, cx, cy, 0.1)


def build_ground(coll):
    """Bullet hitting the ground: flat flash, a broken ring that spreads, chips flying out."""
    rng = random.Random(23)
    chips = [(rng.uniform(0, 2 * math.pi), rng.uniform(0.8, 1.0), rng.uniform(0.07, 0.12)) for _ in range(7)]
    off = rng.uniform(0, 2 * math.pi)
    gaps = [off + i * 2 * math.pi / 3 + rng.uniform(-0.3, 0.3) for i in range(3)]

    def ring(cx, cy, r, thick, band, name, z):
        # Four arcs with gaps between them.
        for i in range(len(gaps)):
            a0 = gaps[i] + 0.25
            a1 = gaps[(i + 1) % len(gaps)] - 0.25 + (2 * math.pi if i + 1 == len(gaps) else 0)
            if a1 - a0 > 0.2:
                strip(f'{name}{i}', *crescent(0, 0, r, a0, a1, thick), band, coll, cx, cy, z)

    for f in range(4):
        cx, cy = cell_origin(f * 256, 768, 256, 256)
        if f == 0:
            sp = [(a, 1.0 * k, 0.22) for a, k, _ in chips]
            poly('gnd0_halo', star(sp, lambda a: 0.65, back=0.65), HALO, coll, cx, cy, 0.0)
            poly('gnd0_yellow', star([(a, 0.75 * k, 0.22) for a, k, _ in chips], lambda a: 0.48, back=0.48), YELLOW, coll, cx, cy, 0.1)
            poly('gnd0_core', scaled(star([(a, 0.5 * k, 0.22) for a, k, _ in chips], lambda a: 0.32, back=0.32), 1.0), CREAM, coll, cx, cy, 0.2)
        else:
            r = [0.8, 1.15, 1.4][f - 1]
            thick = [0.26, 0.16, 0.07][f - 1]
            ring(cx, cy, r, thick, ORANGE if f > 1 else YELLOW, f'gnd{f}_ring', 0.1)
            for i, (a, k, w) in enumerate(chips):
                d = (0.8 + 0.35 * f) * k
                chip = diamond(a, d, d + 0.35 - 0.08 * f, w * (1.3 - 0.25 * f))
                spark(f'gnd{f}_chip{i}', chip, ORANGE, coll, cx, cy, 0.2)
            if f == 1:
                poly('gnd1_core', star([(a, 0.5 * k, 0.25) for a, k, _ in chips], lambda a: 0.3, back=0.3), YELLOW, coll, cx, cy, 0.2)


# ---------------------------------------------------------------------------- main


def main():
    reset_scene()
    tracers = collection('Tracer')
    for i in range(len(TRACERS)):
        build_tracer(tracers, i)
    flashes = collection('MuzzleFlash')
    for i, (px, py) in enumerate([(0, 128), (512, 128), (0, 320), (512, 320)]):
        build_flash(flashes, px, py, seed=101 + i * 17)
    build_hits(collection('HitSpark'))
    build_ground(collection('GroundHit'))

    os.makedirs(os.path.dirname(OUT_PNG), exist_ok=True)
    bpy.context.scene.render.filepath = OUT_PNG
    bpy.ops.render.render(write_still=True)
    if OUT_BLEND:
        bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND, compress=True)
    # Shrink the PNG ~8x for phones (flat colours quantize cleanly), if pngquant is installed.
    if shutil.which('pngquant'):
        subprocess.run(['pngquant', '--quality', '80-95', '--speed', '1', '--force', '--ext', '.png', OUT_PNG], check=False)
    print('wrote', OUT_PNG, OUT_BLEND)


main()
