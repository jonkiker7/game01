"""
Star Rotor: missile / rocket effects in a comic-book style (trail, exhaust flame, launch burst,
explosion, smoke puffs).

Sharp, angular, irregular shapes in hard colour bands: white-hot and yellow, into orange, into
neon pink, ending in black smoke. No ink outlines: only solid objects get those. Everything renders with an
orthographic camera into ONE texture sheet the game uses: public/vfx/missile_fx.png (1024 x 1024).

Run it (Blender 4.0 or newer):
    blender -b --factory-startup --python art/vfx/missile_fx.py
It also saves art/vfx/missile_fx.blend for hand tweaks (then render with F12 and save over the
PNG, keeping the layout). If pngquant is installed, the PNG is compressed ~8x.

Sheet layout (pixels, origin top-left) - must match CELLS in src/game/MissileFx.ts:
    trail           0,   0  1024 x 128   (left = the hot head, right = the end of the smoke)
    flame 0..1      0/256, 128  256 x 128 (base on the left, flames to the right)
    launch 0..3     512 + f*128, 128  128 x 128
    boom 0..7       (f % 4) * 256, 256 + (f // 4) * 256  256 x 256
    smoke 0..3      f * 256, 768  256 x 256
"""

import math
import os
import random
import shutil
import subprocess

import addon_utils
import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
OUT_PNG = os.path.join(ROOT, 'public', 'vfx', 'missile_fx.png')
OUT_BLEND = os.path.join(HERE, 'missile_fx.blend')

SHEET = 1024
PPU = 64  # pixels per Blender unit: the sheet is 16 x 16 units

# Comic palette (sRGB). Hot to cold: cream, yellow, orange, neon pink, then smoke.
CREAM = ((1.0, 0.98, 0.86), 1.0)
YELLOW = ((1.0, 0.84, 0.22), 1.0)
ORANGE = ((1.0, 0.52, 0.10), 1.0)
PINK = ((1.0, 0.17, 0.62), 1.0)
HOT_PINK = ((1.0, 0.42, 0.78), 1.0)  # highlight on the pink
SMOKE = ((0.09, 0.06, 0.11), 1.0)
SMOKE_LIT = ((0.30, 0.13, 0.30), 1.0)  # purple-ish highlight on the smoke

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
    s.render.filter_size = 1.0
    s.render.resolution_x = s.render.resolution_y = SHEET
    s.render.resolution_percentage = 100
    s.render.image_settings.file_format = 'PNG'
    s.render.image_settings.color_mode = 'RGBA'
    s.view_settings.view_transform = 'Standard'
    s.view_settings.look = 'None'
    cam_data = bpy.data.cameras.new('SheetCam')
    cam_data.type = 'ORTHO'
    cam_data.ortho_scale = SHEET / PPU
    cam = bpy.data.objects.new('SheetCam', cam_data)
    cam.location = (SHEET / PPU / 2, SHEET / PPU / 2, 20)
    s.collection.objects.link(cam)
    s.camera = cam


_mats = {}


def band_material(band):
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
    tr = nt.nodes.new('ShaderNodeBsdfTransparent')
    mix = nt.nodes.new('ShaderNodeMixShader')
    mix.inputs['Fac'].default_value = alpha
    nt.links.new(tr.outputs[0], mix.inputs[1])
    nt.links.new(em.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs['Surface'])
    m.blend_method = 'BLEND'
    _mats[key] = m
    return m


class Cell:
    """Draws into one cell of the sheet; shapes use cell-local units with (0, 0) at its centre."""

    def __init__(self, name, px, py, w, h):
        self.coll = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(self.coll)
        self.cx = (px + w / 2) / PPU
        self.cy = (SHEET - py - h / 2) / PPU
        self.z = 0.0
        self.n = 0

    def _obj(self, verts, faces, band):
        self.n += 1
        self.z += 0.01  # later shapes draw on top
        me = bpy.data.meshes.new(f'{self.coll.name}_{self.n}')
        me.from_pydata([(self.cx + x, self.cy + y, self.z) for x, y in verts], [], faces)
        me.materials.append(band_material(band))
        ob = bpy.data.objects.new(me.name, me)
        self.coll.objects.link(ob)

    def fan(self, pts, band, center=None):
        """A shape that is star-shaped around `center` (default: its average point)."""
        if center is None:
            center = (sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts))
        n = len(pts)
        self._obj([center] + list(pts), [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)], band)

    def strip(self, top, bottom, band):
        n = len(top)
        self._obj(list(top) + list(bottom), [(i, i + 1, n + i + 1, n + i) for i in range(n - 1)], band)

    def layered(self, pts, bands, center=None):
        """A banded shape: each band a smaller copy of the outline (outermost first). No ink
        outline: in this game only solid objects get outlines, never effects."""
        if center is None:
            center = (sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts))
        cx, cy = center
        for band, s in bands:
            self.fan([(cx + (x - cx) * s, cy + (y - cy) * s) for x, y in pts], band, center)


# ---------------------------------------------------------------------------- shapes


def burst(rng, r, n, jag, cx=0.0, cy=0.0, spin=None):
    """An angular, irregular burst outline: n points alternating out (spikes) and in."""
    a0 = rng.uniform(0, 2 * math.pi) if spin is None else spin
    pts = []
    for i in range(n * 2):
        a = a0 + i / (n * 2) * 2 * math.pi + rng.uniform(-0.12, 0.12)
        rr = r * (rng.uniform(1.0 - jag * 0.2, 1.0 + jag * 0.15) if i % 2 == 0 else rng.uniform(1.0 - jag, 1.0 - jag * 0.6))
        pts.append((cx + math.cos(a) * rr, cy + math.sin(a) * rr))
    return pts


def chunk(rng, cx, cy, r, lobes=None):
    """An angular smoke puff: sharp lobes alternating out and in, like a comic smoke cloud."""
    lobes = lobes or rng.randint(5, 7)
    a0 = rng.uniform(0, 2 * math.pi)
    pts = []
    for i in range(lobes * 2):
        a = a0 + i / (lobes * 2) * 2 * math.pi + rng.uniform(-0.1, 0.1)
        rr = r * (rng.uniform(0.95, 1.15) if i % 2 == 0 else rng.uniform(0.76, 0.86))
        pts.append((cx + math.cos(a) * rr, cy + math.sin(a) * rr))
    return pts


def smoke_chunk(cell, rng, cx, cy, r, lit=True):
    """A black smoke puff with a purple rim light on one side (comic shading)."""
    pts = chunk(rng, cx, cy, r)
    if lit and r > 0.12:
        # The lit side: the same puff nudged up-left, mostly covered by the dark puff.
        cell.fan([(x - r * 0.16, y + r * 0.16) for x, y in pts], SMOKE_LIT, (cx - r * 0.16, cy + r * 0.16))
    cell.fan(pts, SMOKE, (cx, cy))


def shard(cell, a, r0, length, w):
    """A flying shard of fire: a sharp sliver pointing outward."""
    c, s = math.cos(a), math.sin(a)
    mid = r0 + length * 0.3
    pts = [(c * r0, s * r0), (c * mid - s * w, s * mid + c * w), (c * (r0 + length), s * (r0 + length)), (c * mid + s * w, s * mid - c * w)]
    cell.layered(pts, [(ORANGE, 1.0), (YELLOW, 0.6)])


# ---------------------------------------------------------------------------- trail


def build_trail():
    """
    The trail strip, read left (hot head, the newest part of the trail) to right (the end of
    the smoke). Each colour is a strip with zig-zag edges and a jagged end, stacked so the hot
    colours sit inside the cooler ones: it reads as yellow blending into orange, into pink,
    into black smoke that breaks up into angular chunks.
    """
    rng = random.Random(5)
    cell = Cell('Trail', 0, 0, 1024, 128)
    x0, length = -7.8, 15.6  # the cell is 16 units long

    def edge(n, x_from, x_to, width, seed, cut):
        """Top and bottom zig-zag edges from x_from to x_to; `width(t)` is the half-width."""
        r = random.Random(seed)
        top, bot = [], []
        for i in range(n + 1):
            t = i / n
            x = x_from + (x_to - x_from) * t
            # Alternate the zig-zag so the edges look hand-cut and sharp.
            zig = 1.0 if i % 2 == 0 else r.uniform(0.55, 0.8)
            w = width(t) * zig
            # A jagged, slanted end ("cut" shifts top and bottom ends apart).
            top.append((x + (cut if t == 1 else 0), w * r.uniform(0.92, 1.05)))
            bot.append((x - (cut if t == 1 else 0), -w * r.uniform(0.92, 1.05)))
        return top, bot

    def taper(head, body, t_peak=0.15):
        return lambda t: body * min(1.0, head + (1 - head) * t / t_peak)

    # Black smoke body, from the middle out; it breaks into chunks past ~70%.
    for k, (a, b, w) in enumerate([(0.42, 0.72, 0.78)]):
        top, bot = edge(18, x0 + length * a, x0 + length * b, lambda t: w * (0.75 + 0.25 * t), 40 + k, 0.35)
        cell.strip(top, bot, SMOKE)
    for i in range(14):
        t = 0.66 + i / 14 * 0.34
        r = 0.62 * (1 - (t - 0.66) / 0.34 * 0.75) * rng.uniform(0.7, 1.1)
        smoke_chunk(cell, rng, x0 + length * t + rng.uniform(-0.2, 0.2), rng.uniform(-0.25, 0.25), r)
    # Pink: the long middle of the trail, with a hot-pink highlight down one side.
    top, bot = edge(26, x0 + 0.1, x0 + length * 0.58, taper(0.25, 0.66), 2, 0.5)
    cell.strip(top, bot, PINK)
    top, bot = edge(14, x0 + 0.6, x0 + length * 0.45, lambda t: 0.36 * (1 - t * 0.4), 3, 0.3)
    cell.strip([(x, y * 0.5 + 0.22) for x, y in top], [(x, y * 0.2 + 0.22) for x, y in bot], HOT_PINK)
    # Orange inside it, then yellow, then the white-hot core at the head.
    top, bot = edge(18, x0 + 0.05, x0 + length * 0.4, taper(0.3, 0.5), 4, 0.45)
    cell.strip(top, bot, ORANGE)
    top, bot = edge(12, x0 + 0.05, x0 + length * 0.24, taper(0.35, 0.36), 5, 0.35)
    cell.strip(top, bot, YELLOW)
    top, bot = edge(8, x0 + 0.05, x0 + length * 0.11, taper(0.5, 0.2, 0.3), 6, 0.2)
    cell.strip(top, bot, CREAM)


# ---------------------------------------------------------------------------- flame


def build_flames():
    """Exhaust flame, base at the left, licking right: pink tips, hot core."""
    for f in range(2):
        rng = random.Random(70 + f)
        cell = Cell(f'Flame{f}', f * 256, 128, 256, 128)
        bx = -1.6
        pts = [(bx, 0.42), (bx + 0.2, 0.5)]
        # Top edge: a few flame tongues, sharp and uneven.
        tongues = [(0.6, 0.62), (1.4, 0.48), (2.3, 0.3), (3.3, 0.05)]
        for i, (x, y) in enumerate(tongues):
            pts.append((bx + x - 0.35, y * rng.uniform(0.6, 0.8)))
            pts.append((bx + x + rng.uniform(-0.1, 0.15), y * rng.uniform(0.95, 1.25)))
        for i, (x, y) in enumerate(reversed(tongues)):
            pts.append((bx + x + rng.uniform(-0.1, 0.15), -y * rng.uniform(0.95, 1.25)))
            pts.append((bx + x - 0.35, -y * rng.uniform(0.6, 0.8)))
        pts += [(bx + 0.2, -0.5), (bx, -0.42)]
        cell.layered(pts, [(PINK, 1.0), (ORANGE, 0.76), (YELLOW, 0.52), (CREAM, 0.26)], center=(bx + 0.15, 0.0))


# ---------------------------------------------------------------------------- launch


def build_launch():
    """The kick of the launch: a white star, a pink/orange burst, then black puffs."""
    rng = random.Random(90)
    for f in range(4):
        cell = Cell(f'Launch{f}', 512 + f * 128, 128, 128, 128)
        if f == 0:
            cell.layered(burst(rng, 0.85, 7, 0.55), [(YELLOW, 1.0), (CREAM, 0.6)])
        elif f == 1:
            cell.layered(burst(rng, 0.95, 8, 0.5), [(PINK, 1.0), (ORANGE, 0.75), (YELLOW, 0.45)])
        elif f == 2:
            for i in range(4):
                a = i / 4 * 2 * math.pi + rng.uniform(-0.3, 0.3)
                smoke_chunk(cell, rng, math.cos(a) * 0.5, math.sin(a) * 0.5, 0.32)
            cell.fan(burst(rng, 0.35, 5, 0.4), PINK)
        else:
            for i in range(4):
                a = i / 4 * 2 * math.pi + rng.uniform(-0.3, 0.3)
                smoke_chunk(cell, rng, math.cos(a) * 0.7, math.sin(a) * 0.7, 0.16, lit=False)


# ---------------------------------------------------------------------------- explosion


def build_boom():
    """
    8 frames: white-hot flash, big BOOM burst, a lumpy fire cloud with flying shards,
    then the fire cools to pink and breaks into black, angular smoke chunks that scatter.
    """
    rng = random.Random(300)
    shard_angles = [i / 6 * 2 * math.pi + rng.uniform(-0.3, 0.3) for i in range(6)]
    chunk_spots = [(i / 9 * 2 * math.pi + rng.uniform(-0.25, 0.25), rng.uniform(0.85, 1.1)) for i in range(9)]
    for f in range(8):
        cell = Cell(f'Boom{f}', (f % 4) * 256, 256 + (f // 4) * 256, 256, 256)
        r = random.Random(400 + f)
        if f == 0:
            cell.layered(burst(r, 1.1, 12, 0.6), [(YELLOW, 1.0), (CREAM, 0.72)])
        elif f == 1:
            cell.layered(burst(r, 1.75, 11, 0.5), [(PINK, 1.0), (ORANGE, 0.8), (YELLOW, 0.58), (CREAM, 0.32)])
        elif f in (2, 3):
            # The fire cloud: fewer, fatter lobes (blunt spikes), biggest at frame 3.
            big = 1.6 if f == 2 else 1.72
            cell.layered(burst(r, big, 8, 0.28), [(PINK, 1.0), (ORANGE, 0.78), (YELLOW, 0.5 if f == 2 else 0.36)] + ([(CREAM, 0.2)] if f == 2 else []))
            for a in shard_angles:
                shard(cell, a, big * (0.98 if f == 2 else 1.08), 0.5 if f == 2 else 0.32, 0.09)
            if f == 3:
                for a, k in chunk_spots[::3]:
                    smoke_chunk(cell, r, math.cos(a) * 1.45 * k, math.sin(a) * 1.45 * k, 0.32)
        elif f == 4:
            # Cooling: a pink core, orange bits, black chunks taking over the edge.
            for a, k in chunk_spots:
                smoke_chunk(cell, r, math.cos(a) * 1.25 * k, math.sin(a) * 1.25 * k, 0.48)
            cell.layered(burst(r, 1.05, 7, 0.35), [(PINK, 1.0), (ORANGE, 0.55)])
        elif f == 5:
            for a, k in chunk_spots:
                smoke_chunk(cell, r, math.cos(a) * 1.4 * k, math.sin(a) * 1.4 * k, 0.42)
            cell.layered(burst(r, 0.6, 6, 0.4), [(PINK, 1.0)])
        elif f == 6:
            for a, k in chunk_spots:
                smoke_chunk(cell, r, math.cos(a) * 1.55 * k, math.sin(a) * 1.55 * k, 0.28)
            cell.fan(burst(r, 0.3, 5, 0.4), PINK)
        else:
            for i, (a, k) in enumerate(chunk_spots):
                if i % 2:
                    smoke_chunk(cell, r, math.cos(a) * 1.7 * k, math.sin(a) * 1.7 * k, 0.15, lit=False)


def build_smoke():
    """A lingering black smoke puff: one lumpy angular cloud that splits and thins out."""
    rng = random.Random(500)
    for f in range(4):
        cell = Cell(f'Smoke{f}', f * 256, 768, 256, 256)
        r = random.Random(510)  # same layout every frame, just spreading and shrinking
        n = [1, 3, 5, 5][f]
        for i in range(n):
            a = i / max(1, n) * 2 * math.pi + r.uniform(-0.3, 0.3)
            d = [0.0, 0.55, 0.95, 1.25][f]
            size = [1.1, 0.75, 0.48, 0.24][f] * r.uniform(0.8, 1.15)
            smoke_chunk(cell, rng, math.cos(a) * d, math.sin(a) * d, size, lit=f < 3)
        if f == 0:
            cell.fan(burst(rng, 0.35, 5, 0.4, 0.25, 0.2), PINK)


def main():
    reset_scene()
    build_trail()
    build_flames()
    build_launch()
    build_boom()
    build_smoke()
    os.makedirs(os.path.dirname(OUT_PNG), exist_ok=True)
    bpy.context.scene.render.filepath = OUT_PNG
    bpy.ops.render.render(write_still=True)
    if OUT_BLEND:
        bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND, compress=True)
    if shutil.which('pngquant'):
        subprocess.run(['pngquant', '--quality', '80-95', '--speed', '1', '--force', '--ext', '.png', OUT_PNG], check=False)
    print('wrote', OUT_PNG, OUT_BLEND)


main()
