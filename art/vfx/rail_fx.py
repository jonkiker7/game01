"""
Star Rotor: Rail Lance effects (bolts, muzzle shock, pierce hits).

Same comic language as the machine gun (gun_fx.py): flat hard-edged colour bands, a white-hot
core cooling into pink and black smoke. What makes it the Rail Lance: everything is long,
straight and precise. The bolt is a ruler-straight lance with a diamond head and chevrons along
it, the muzzle fires a needle spike through shockwave rings, and hits are a sharp X slash with
a ring (it pierces, so the hit is a cut, not a burst).

Run it (Blender 4.0 or newer):
    blender -b --factory-startup --python art/vfx/rail_fx.py
    FX_PALETTE=cryo blender -b --factory-startup --python art/vfx/rail_fx.py   (and plasma, arc)
It writes public/vfx/rail_fx.png (or rail_fx_<element>.png) and art/vfx/rail_fx.blend.

Sheet layout (pixels, origin top-left) - must match RAIL_LOOK in src/game/GunFx.ts:
    bolt 0..1       0, 0/128          1024 x 128   (tip points right)
    flash 0..3      0/512, 256/512    512 x 256    (base on the left, fires right)
    hit 0..3        0/256/512/768, 768  256 x 256  (bolt piercing an enemy; also the ground hit)
"""

import math
import os
import random
import shutil
import subprocess
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
OUT_PNG = os.path.join(ROOT, 'public', 'vfx', 'rail_fx.png')
OUT_BLEND = os.path.join(HERE, 'rail_fx.blend')

# Toon palette (fire). Other elements swap these through palettes.py.
HALO = ((1.0, 0.27, 0.02), 0.55)
ORANGE = ((1.0, 0.50, 0.10), 1.0)
YELLOW = ((1.0, 0.82, 0.25), 1.0)
CREAM = ((1.0, 0.98, 0.88), 1.0)
PINK = ((1.0, 0.17, 0.62), 1.0)
HOT_PINK = ((1.0, 0.42, 0.78), 1.0)
PINK_HALO = ((0.78, 0.06, 0.42), 0.55)
SMOKE = ((0.09, 0.06, 0.11), 1.0)
SMOKE_LIT = ((0.30, 0.13, 0.30), 1.0)
SMOKE_HALO = ((0.09, 0.06, 0.11), 0.45)

sys.path.insert(0, HERE)
import palettes  # noqa: E402

OUT_PNG, OUT_BLEND = palettes.apply(globals(), OUT_PNG, OUT_BLEND)

from fxlib import *  # noqa: E402,F401,F403  (sheet setup, band materials, shapes)


def ring_arcs(cx, cy, r, thick, gaps, squash=1.0):
    """A ring broken into arcs between `gaps` (angles); squash < 1 flattens it across x, like a
    ring seen edge-on. Returns a list of (outer, inner) edge pairs for strip()."""
    out = []
    for i in range(len(gaps)):
        a0 = gaps[i] + 0.22
        a1 = gaps[(i + 1) % len(gaps)] - 0.22 + (2 * math.pi if i + 1 == len(gaps) else 0)
        if a1 - a0 < 0.2:
            continue
        o, n = crescent(0, 0, r, a0, a1, thick)
        out.append(([(cx + x * squash, cy + y) for x, y in o], [(cx + x * squash, cy + y) for x, y in n]))
    return out


# ---------------------------------------------------------------------------- bolt


def build_bolt(coll, index):
    """A ruler-straight lance: needle-thin body, a diamond head, chevrons riding along it, and a
    tail that cools into pink and a black smoke tip."""
    rng = random.Random(201 + index * 7)
    cx, cy = cell_origin(0, index * 128, 1024, 128)
    length = 15.0
    x0 = -length / 2
    head = 0.88
    a1, a2 = 0.16, 0.38

    def width(t):
        body = 0.13 + 0.06 * t
        if t < head - 0.06:
            return body
        if t < head:
            return body + (0.42 - body) * (t - (head - 0.06)) / 0.06  # flare into the diamond
        return 0.42 * (1 - (t - head) / (1 - head))

    ts = sorted(set([k / 60 for k in range(61)] + [head - 0.06, head]))

    def zone(t, delay=0.0):
        return 0 if t < a1 + delay else 1 if t < a2 + delay else 2

    def band(name, k, colours, z, delay=0.0):
        top = [(x0 + t * length, width(t) * k) for t in ts]
        bot = [(x0 + t * length, -width(t) * k) for t in ts]
        run = [0]
        for j in range(1, len(ts)):
            mid = (ts[j - 1] + ts[j]) / 2
            end_run = j == len(ts) - 1 or zone((ts[j] + ts[j + 1]) / 2, delay) != zone(mid, delay)
            run.append(j)
            if end_run:
                band_ = colours[zone(mid, delay)]
                if band_ is not None and len(run) > 1:
                    strip(f'{name}_{zone(mid, delay)}', [top[r] for r in run], [bot[r] for r in run], band_, coll, cx, cy, z)
                run = [j]

    band(f'bolt{index}_halo', 2.0, (SMOKE_HALO, PINK_HALO, HALO), 0.0, -0.03)
    band(f'bolt{index}_orange', 1.35, (SMOKE, PINK, ORANGE), 0.1)
    band(f'bolt{index}_yellow', 0.85, (SMOKE_LIT, ORANGE, YELLOW), 0.2, 0.06)
    band(f'bolt{index}_core', 0.45, (None, None, CREAM), 0.3, 0.12)

    # Chevrons ">" riding along the bolt, shrinking toward the tail.
    step = 1.15
    x = x0 + head * length - 1.4 - rng.uniform(0, 0.5) - index * step / 2
    k = 0
    while x > x0 + a1 * length:
        t = (x - x0) / length
        s = 0.45 + 0.55 * t
        band_ = [None, PINK, YELLOW][zone(t)]
        if band_:
            for side in (1, -1):
                arm = [(x + 0.28 * s, 0.0), (x - 0.22 * s, side * 0.5 * s), (x - 0.4 * s, side * 0.5 * s), (x + 0.04 * s, 0.0)]
                spark(f'bolt{index}_chev{k}_{side}', arm, band_, coll, cx, cy, 0.25)
        x -= step
        k += 1


# ---------------------------------------------------------------------------- muzzle shock


def build_flash(coll, index, px, py):
    """A needle spike punching through two or three shockwave rings."""
    rng = random.Random(233 + index * 11)
    cx, cy = cell_origin(px, py, 512, 256)
    ox, oy = cx - 3.6, cy

    spikes = [(rng.uniform(-0.01, 0.01), rng.uniform(6.6, 7.1), 0.06)]
    for side in (-1, 1):
        spikes.append((side * rng.uniform(0.1, 0.14), rng.uniform(2.4, 3.0), 0.07))
        spikes.append((side * rng.uniform(0.5, 0.7), rng.uniform(0.9, 1.2), 0.1))

    def valley(a):
        return 0.32 + 0.75 * max(0.0, math.cos(a)) ** 10

    outline = star(spikes, valley, back=0.26)
    poly(f'rflash{index}_halo', scaled(outline, 1.1, 0.4), HALO, coll, ox, oy, 0.0)
    poly(f'rflash{index}_orange', outline, ORANGE, coll, ox, oy, 0.1)
    inner = [(a, 0.2 + (length - 0.2) * 0.7, hw * 0.8) for a, length, hw in spikes]
    poly(f'rflash{index}_yellow', star(inner, lambda a: valley(a) * 0.62, back=0.18), YELLOW, coll, ox, oy, 0.2)
    core = [(a, 0.2 + (length - 0.2) * 0.5, hw * 0.7) for a, length, hw in spikes if length > 2]
    poly(f'rflash{index}_core', star(core, lambda a: valley(a) * 0.35, back=0.12), CREAM, coll, ox, oy, 0.3)

    # Shockwave rings around the spike, seen edge-on (flattened), cooler the further out.
    rings = 3 if index % 2 == 0 else 2
    for k in range(rings):
        d = 0.9 + k * rng.uniform(1.0, 1.2)
        r = 1.25 - 0.18 * k
        gaps = [rng.uniform(0, 2 * math.pi) + i * 2 * math.pi / 3 for i in range(3)]
        band_ = [CREAM, YELLOW, ORANGE][k]
        for j, (o, n) in enumerate(ring_arcs(ox + d, oy, r, 0.22 - 0.04 * k, sorted(g % (2 * math.pi) for g in gaps), squash=0.32)):
            strip(f'rflash{index}_ring{k}_{j}', o, n, band_, coll, 0, 0, 0.25)


# ---------------------------------------------------------------------------- hits


def build_hits(coll):
    """A bolt piercing an enemy: a sharp X slash and a ring that snaps outward and breaks."""
    rng = random.Random(277)
    base = rng.uniform(0, math.pi)
    gaps = sorted((base + i * 2 * math.pi / 3 + rng.uniform(-0.3, 0.3)) % (2 * math.pi) for i in range(3))

    def slash(name, a, half_len, w, band_, cx, cy, z):
        c, s = math.cos(a), math.sin(a)
        pts = [(c * half_len, s * half_len), (-s * w, c * w), (-c * half_len, -s * half_len), (s * w, -c * w)]
        spark(name, pts, band_, coll, cx, cy, z)

    for f in range(4):
        cx, cy = cell_origin(f * 256, 768, 256, 256)
        if f == 0:
            for i, a in enumerate((base, base + math.pi / 2)):
                slash(f'rhit0_o{i}', a, 1.6, 0.2, ORANGE, cx, cy, 0.0)
                slash(f'rhit0_y{i}', a, 1.3, 0.12, YELLOW, cx, cy, 0.1)
                slash(f'rhit0_c{i}', a, 0.95, 0.06, CREAM, cx, cy, 0.2)
            poly('rhit0_core', star([(base + i * math.pi / 4, 0.45, 0.2) for i in range(8)], lambda a: 0.22, back=0.22), CREAM, coll, cx, cy, 0.3)
        elif f == 1:
            for i, a in enumerate((base, base + math.pi / 2)):
                slash(f'rhit1_o{i}', a, 1.95, 0.16, ORANGE, cx, cy, 0.0)
                slash(f'rhit1_y{i}', a, 1.6, 0.09, YELLOW, cx, cy, 0.1)
            for j, (o, n) in enumerate(ring_arcs(0, 0, 0.9, 0.2, gaps)):
                strip(f'rhit1_ring{j}', o, n, CREAM, coll, cx, cy, 0.2)
        elif f == 2:
            for i, a in enumerate((base, base + math.pi / 2)):
                slash(f'rhit2_p{i}', a, 1.9, 0.08, PINK, cx, cy, 0.0)
            for j, (o, n) in enumerate(ring_arcs(0, 0, 1.35, 0.14, gaps)):
                strip(f'rhit2_ring{j}', o, n, ORANGE, coll, cx, cy, 0.2)
        else:
            for j, (o, n) in enumerate(ring_arcs(0, 0, 1.7, 0.07, gaps)):
                strip(f'rhit3_ring{j}', o, n, PINK, coll, cx, cy, 0.2)
            for i in range(4):
                a = base + math.pi / 4 + i * math.pi / 2
                spark(f'rhit3_spark{i}', diamond(a, 1.2, 1.75, 0.06), YELLOW if i % 2 else ORANGE, coll, cx, cy, 0.1)


def main():
    reset_scene()
    bolts = collection('Bolt')
    for i in range(2):
        build_bolt(bolts, i)
    flashes = collection('MuzzleShock')
    for i, (px, py) in enumerate([(0, 256), (512, 256), (0, 512), (512, 512)]):
        build_flash(flashes, i, px, py)
    build_hits(collection('PierceHit'))

    os.makedirs(os.path.dirname(OUT_PNG), exist_ok=True)
    bpy.context.scene.render.filepath = OUT_PNG
    bpy.ops.render.render(write_still=True)
    if OUT_BLEND:
        bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND, compress=True)
    if shutil.which('pngquant'):
        subprocess.run(['pngquant', '--quality', '80-95', '--speed', '1', '--force', '--ext', '.png', OUT_PNG], check=False)
    print('wrote', OUT_PNG, OUT_BLEND)


main()
