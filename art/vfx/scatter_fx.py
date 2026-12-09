"""
Star Rotor: Scatter Cannon effects (pellets, muzzle blast, hit pops, ground hits).

Same comic language as the machine gun (gun_fx.py): flat hard-edged colour bands, a white-hot
core cooling into pink and black smoke. What makes it the Scatter Cannon: everything is short,
fat and chunky. Pellets are blunt slugs with a stubby tail, the muzzle blast is a wide fan, and
hits are round "pops" that burst into flying chunks instead of thin sparks.

Run it (Blender 4.0 or newer):
    blender -b --factory-startup --python art/vfx/scatter_fx.py
    FX_PALETTE=cryo blender -b --factory-startup --python art/vfx/scatter_fx.py   (and plasma, arc)
It writes public/vfx/scatter_fx.png (or scatter_fx_<element>.png) and art/vfx/scatter_fx.blend.

Sheet layout (pixels, origin top-left) - must match SCATTER_LOOK in src/game/GunFx.ts:
    pellet 0..3     0/256/512/768, 0     256 x 128   (tip points right)
    flash 0..3      0/256/512/768, 128   256 x 256   (base on the left, fires right)
    hit 0..3        0/256/512/768, 384   256 x 256   (pellet hitting an enemy)
    ground 0..3     0/256/512/768, 640   256 x 256   (pellet hitting the ground)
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
OUT_PNG = os.path.join(ROOT, 'public', 'vfx', 'scatter_fx.png')
OUT_BLEND = os.path.join(HERE, 'scatter_fx.blend')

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


def chunk(rng, r, sides=5):
    """An irregular, chunky polygon (a lump of shrapnel) of about radius r, around the origin."""
    a0 = rng.uniform(0, 2 * math.pi)
    return [(math.cos(a0 + k * 2 * math.pi / sides + rng.uniform(-0.25, 0.25)) * r * rng.uniform(0.75, 1.15),
             math.sin(a0 + k * 2 * math.pi / sides + rng.uniform(-0.25, 0.25)) * r * rng.uniform(0.75, 1.15))
            for k in range(sides)]


def moved(pts, dx, dy):
    return [(x + dx, y + dy) for x, y in pts]


# ---------------------------------------------------------------------------- pellets


def build_pellet(coll, index):
    """A blunt, fat slug: a faceted nose, widest just behind it, and a short stubby tail that
    cools into pink and a black smoke tip."""
    rng = random.Random(41 + index * 13)
    cx, cy = cell_origin(index * 256, 0, 256, 128)
    length = 3.5
    half_w = 0.42 * rng.uniform(0.9, 1.1)
    head = rng.uniform(0.7, 0.76)
    x0 = -length / 2

    def width(t):
        if t < head:
            return half_w * (0.15 + 0.85 * (t / head) ** 0.6)
        return half_w * (1 - (t - head) / (1 - head)) ** 0.45  # blunt nose

    ts = [k / 20 for k in range(21)]
    # Chunky, irregular edges: big notches rather than a fine wobble.
    top_j = [1 - (rng.random() ** 2) * 0.3 for _ in ts]
    bot_j = [1 - (rng.random() ** 2) * 0.3 for _ in ts]
    a1 = rng.uniform(0.14, 0.2)
    a2 = rng.uniform(0.34, 0.42)

    def band(name, k, colours, z, delay=0.0):
        def zone(t):
            return 0 if t < a1 + delay else 1 if t < a2 + delay else 2
        top = [(x0 + t * length, width(t) * k * top_j[i]) for i, t in enumerate(ts)]
        bot = [(x0 + t * length, -width(t) * k * bot_j[i]) for i, t in enumerate(ts)]
        run = [0]
        for j in range(1, len(ts)):
            mid = (ts[j - 1] + ts[j]) / 2
            end_run = j == len(ts) - 1 or zone((ts[j] + ts[j + 1]) / 2) != zone(mid)
            run.append(j)
            if end_run:
                band_ = colours[zone(mid)]
                if band_ is not None and len(run) > 1:
                    strip(f'{name}_{zone(mid)}', [top[r] for r in run], [bot[r] for r in run], band_, coll, cx, cy, z)
                run = [j]

    band(f'pellet{index}_halo', 1.4, (SMOKE_HALO, PINK_HALO, HALO), 0.0, -0.03)
    band(f'pellet{index}_orange', 1.0, (SMOKE, PINK, ORANGE), 0.1)
    band(f'pellet{index}_yellow', 0.66, (SMOKE_LIT, ORANGE, YELLOW), 0.2, 0.08)
    band(f'pellet{index}_core', 0.36, (None, None, CREAM), 0.3, 0.16)


# ---------------------------------------------------------------------------- muzzle blast


def build_flash(coll, index):
    """A wide fan blast: many stubby spikes spread over a broad cone, plus lumps flung ahead."""
    rng = random.Random(71 + index * 19)
    cx, cy = cell_origin(index * 256, 128, 256, 256)
    ox, oy = cx - 1.55, cy  # the barrel end sits near the cell's left edge

    spikes = []
    n = 9
    for k in range(n):
        a = (k / (n - 1) - 0.5) * 1.5 + rng.uniform(-0.05, 0.05)
        reach = 1.0 - 0.45 * abs(a) / 0.75
        spikes.append((a, rng.uniform(2.3, 3.2) * reach, 0.11))

    def valley(a):
        return 0.45 + 0.9 * max(0.0, math.cos(a * 1.3)) ** 3

    outline = star(spikes, valley, back=0.3)
    poly(f'sflash{index}_halo', scaled(outline, 1.08, 0.4), HALO, coll, ox, oy, 0.0)
    poly(f'sflash{index}_orange', outline, ORANGE, coll, ox, oy, 0.1)
    inner = [(a, 0.25 + (length - 0.25) * 0.6, hw * 0.9) for a, length, hw in spikes]
    poly(f'sflash{index}_yellow', star(inner, lambda a: valley(a) * 0.65, back=0.22), YELLOW, coll, ox, oy, 0.2)
    core = [(a, 0.2 + (length - 0.2) * 0.35, hw * 0.8) for a, length, hw in spikes if abs(a) < 0.5]
    poly(f'sflash{index}_core', star(core, lambda a: valley(a) * 0.4, back=0.16), CREAM, coll, ox, oy, 0.3)
    # A few lumps thrown out ahead of the blast.
    for k in range(3):
        a = rng.uniform(-0.6, 0.6)
        d = rng.uniform(2.6, 3.3)
        c = moved(chunk(rng, rng.uniform(0.12, 0.2)), math.cos(a) * d, math.sin(a) * d)
        spark(f'sflash{index}_lump{k}', c, YELLOW if k else ORANGE, coll, ox, oy, 0.2)


# ---------------------------------------------------------------------------- hits


def build_hits(coll):
    """A pellet hitting an enemy: a fat round pop that bursts into chunks."""
    rng = random.Random(97)
    lobes = [(i / 8 * 2 * math.pi + rng.uniform(-0.2, 0.2), rng.uniform(0.85, 1.0)) for i in range(8)]
    chunks = [(rng.uniform(0, 2 * math.pi), rng.uniform(0.8, 1.0), rng.uniform(0.13, 0.2), random.Random(i)) for i in range(7)]
    for f in range(4):
        cx, cy = cell_origin(f * 256, 384, 256, 256)
        if f == 0:
            # A fat star with short, wide points: a "pop" rather than a spark.
            sp = [(a, 1.05 * k, 0.3) for a, k in lobes]
            poly('shit0_halo', star(sp, lambda a: 0.85, back=0.85), HALO, coll, cx, cy, 0.0)
            poly('shit0_yellow', star([(a, 0.85 * k, 0.28) for a, k in lobes], lambda a: 0.68, back=0.68), YELLOW, coll, cx, cy, 0.1)
            poly('shit0_core', star([(a, 0.6 * k, 0.26) for a, k in lobes], lambda a: 0.46, back=0.46), CREAM, coll, cx, cy, 0.2)
        elif f == 1:
            sp = [(a, 1.6 * k, 0.24) for a, k in lobes]
            poly('shit1_orange', star(sp, lambda a: 1.1, back=1.1), ORANGE, coll, cx, cy, 0.0)
            poly('shit1_yellow', star([(a, 1.2 * k, 0.22) for a, k in lobes], lambda a: 0.8, back=0.8), YELLOW, coll, cx, cy, 0.1)
            poly('shit1_core', star([(a, 0.7 * k, 0.2) for a, k in lobes], lambda a: 0.45, back=0.45), CREAM, coll, cx, cy, 0.2)
        else:
            # The pop breaks up into lumps flying outward, cooling to pink then smoke.
            out = 1.3 if f == 2 else 1.75
            for i, (a, k, r, crng) in enumerate(chunks):
                d = out * k
                lump = moved(chunk(crng, r * (1.25 if f == 2 else 0.95)), math.cos(a) * d, math.sin(a) * d)
                band = (ORANGE if i % 2 else PINK) if f == 2 else (PINK if i % 3 == 0 else SMOKE)
                spark(f'shit{f}_lump{i}', lump, band, coll, cx, cy, 0.1)
            if f == 2:
                poly('shit2_core', star([(a, 0.55 * k, 0.25) for a, k in lobes], lambda a: 0.35, back=0.35), YELLOW, coll, cx, cy, 0.2)


def build_ground(coll):
    """A pellet hitting the ground: a squat puff, a spray of dirt lumps, then smoke bits."""
    rng = random.Random(131)
    lumps = [(i / 8 * 2 * math.pi + rng.uniform(-0.3, 0.3), rng.uniform(0.75, 1.0), rng.uniform(0.2, 0.28), 50 + i) for i in range(8)]
    for f in range(4):
        cx, cy = cell_origin(f * 256, 640, 256, 256)
        if f == 0:
            pts = chunk(random.Random(5), 0.75, sides=7)
            spark('sgnd0_halo', scaled(pts, 1.25), HALO, coll, cx, cy, 0.0)
            spark('sgnd0_yellow', pts, YELLOW, coll, cx, cy, 0.1)
            spark('sgnd0_core', scaled(pts, 0.55), CREAM, coll, cx, cy, 0.2)
            continue
        d0 = [0.95, 1.35, 1.7][f - 1]
        size = [1.0, 0.85, 0.6][f - 1]
        for i, (a, k, r, seed) in enumerate(lumps):
            d = d0 * k
            lump = moved(chunk(random.Random(seed), r * size), math.cos(a) * d, math.sin(a) * d)
            band = [ORANGE, PINK, SMOKE][f - 1] if i % 2 else [YELLOW, ORANGE, SMOKE_LIT][f - 1]
            spark(f'sgnd{f}_lump{i}', lump, band, coll, cx, cy, 0.1)
        if f == 1:
            puff = chunk(random.Random(6), 0.6, sides=6)
            spark('sgnd1_puff', puff, ORANGE, coll, cx, cy, 0.05)
            spark('sgnd1_puffcore', scaled(puff, 0.55), YELLOW, coll, cx, cy, 0.06)
        elif f == 2:
            spark('sgnd2_smoke', chunk(random.Random(7), 0.45, sides=6), SMOKE, coll, cx, cy, 0.05)


def main():
    reset_scene()
    pellets = collection('Pellet')
    for i in range(4):
        build_pellet(pellets, i)
    flashes = collection('MuzzleBlast')
    for i in range(4):
        build_flash(flashes, i)
    build_hits(collection('HitPop'))
    build_ground(collection('GroundHit'))

    os.makedirs(os.path.dirname(OUT_PNG), exist_ok=True)
    bpy.context.scene.render.filepath = OUT_PNG
    bpy.ops.render.render(write_still=True)
    if OUT_BLEND:
        bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND, compress=True)
    if shutil.which('pngquant'):
        subprocess.run(['pngquant', '--quality', '80-95', '--speed', '1', '--force', '--ext', '.png', OUT_PNG], check=False)
    print('wrote', OUT_PNG, OUT_BLEND)


main()
