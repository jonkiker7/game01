"""
Star Rotor: effects for the special missiles: Swarm Rockets, Cluster Bomb bomblets, Siege Bomb.

Same comic language as the missile effects (missile_fx.py), each with its own character:
  - Swarm Rockets: a dashed trail of small diamonds (many rockets at once, so light and quick)
    and a small four-point sparkle pop.
  - Cluster Bomb: the bomblets you see hopping out of the blast (a little spinning bomb with a
    fuse spark) and their "POP": a ring of speed lines rather than a fireball.
  - Siege Bomb: a heavy, lumpy smoke trail and a ground slam: a big jagged burst plus a broken
    shockwave ring with rocks thrown out.

Run it (Blender 4.0 or newer):
    blender -b --factory-startup --python art/vfx/ordnance_fx.py
    FX_PALETTE=cryo blender -b --factory-startup --python art/vfx/ordnance_fx.py   (and plasma, arc)
It writes public/vfx/ordnance_fx.png (or ordnance_fx_<element>.png) and art/vfx/ordnance_fx.blend.

Sheet layout (pixels, origin top-left) - must match CELLS in src/game/OrdnanceFx.ts:
    swarm trail     0,   0  1024 x 64    (newest / hottest on the left)
    siege trail     0,  64  1024 x 64
    swarm pop 0..3  0/128/256/384, 128  128 x 128
    bomblet 0..3    512/640/768/896, 128  128 x 128   (spinning)
    cluster pop     0/256/512/768, 256  256 x 256
    siege slam      0/256/512/768, 512  256 x 256
    siege ring      0/256/512/768, 768  256 x 256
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
OUT_PNG = os.path.join(ROOT, 'public', 'vfx', 'ordnance_fx.png')
OUT_BLEND = os.path.join(HERE, 'ordnance_fx.blend')

# Toon palette (fire), matching missile_fx.py. Other elements swap these through palettes.py.
HALO = ((1.0, 0.27, 0.02), 0.55)
CREAM = ((1.0, 0.98, 0.86), 1.0)
YELLOW = ((1.0, 0.84, 0.22), 1.0)
ORANGE = ((1.0, 0.52, 0.10), 1.0)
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
    """An irregular, chunky polygon of about radius r around the origin."""
    a0 = rng.uniform(0, 2 * math.pi)
    return [(math.cos(a0 + k * 2 * math.pi / sides + rng.uniform(-0.25, 0.25)) * r * rng.uniform(0.75, 1.15),
             math.sin(a0 + k * 2 * math.pi / sides + rng.uniform(-0.25, 0.25)) * r * rng.uniform(0.75, 1.15))
            for k in range(sides)]


def moved(pts, dx, dy):
    return [(x + dx, y + dy) for x, y in pts]


def rot(pts, a):
    c, s = math.cos(a), math.sin(a)
    return [(x * c - y * s, x * s + y * c) for x, y in pts]


def sparkle(r, w, n=4, a0=0.0):
    """A sharp n-point sparkle star."""
    return star([(a0 + i * 2 * math.pi / n, r, w) for i in range(n)], lambda a: r * 0.22, back=r * 0.22)


def broken_ring(name, coll, cx, cy, r, thick, gaps, band, z):
    for i in range(len(gaps)):
        a0 = gaps[i] + 0.22
        a1 = gaps[(i + 1) % len(gaps)] - 0.22 + (2 * math.pi if i + 1 == len(gaps) else 0)
        if a1 - a0 > 0.2:
            strip(f'{name}{i}', *crescent(0, 0, r, a0, a1, thick), band, coll, cx, cy, z)


# ---------------------------------------------------------------------------- trails


def build_swarm_trail(coll):
    """A short solid hot streak behind the rocket, then a dashed line of diamonds cooling into
    pink and smoke dots."""
    rng = random.Random(301)
    cx, cy = cell_origin(0, 0, 1024, 64)
    x0 = -8.0
    # Solid hot start.
    strip('st_hot_o', [(x0, 0.22), (x0 + 3.0, 0.14)], [(x0, -0.22), (x0 + 3.0, -0.14)], ORANGE, coll, cx, cy, 0.0)
    strip('st_hot_y', [(x0, 0.13), (x0 + 2.6, 0.07)], [(x0, -0.13), (x0 + 2.6, -0.07)], YELLOW, coll, cx, cy, 0.1)
    strip('st_hot_c', [(x0, 0.06), (x0 + 1.6, 0.03)], [(x0, -0.06), (x0 + 1.6, -0.03)], CREAM, coll, cx, cy, 0.2)
    x = x0 + 3.2
    k = 0
    while x < 7.6:
        t = (x + 8) / 16
        size = 0.36 * (1 - 0.55 * t) * rng.uniform(0.8, 1.1)
        length = 0.9 * (1 - 0.4 * t)
        band = YELLOW if t < 0.35 else ORANGE if t < 0.5 else PINK if t < 0.7 else SMOKE_LIT if t < 0.82 else SMOKE
        y = rng.uniform(-0.08, 0.08)
        d = [(x, y), (x + length * 0.35, y + size), (x + length, y), (x + length * 0.35, y - size)]
        spark(f'st_dash{k}', d, band, coll, cx, cy, 0.1)
        x += length + 0.28 + 0.25 * t
        k += 1


def build_siege_trail(coll):
    """A short hot core, then heavy lumpy smoke that fills the strip and thins out."""
    rng = random.Random(311)
    cx, cy = cell_origin(0, 64, 1024, 64)
    x0 = -8.0
    strip('sg_hot_o', [(x0, 0.3), (x0 + 1.8, 0.4)], [(x0, -0.3), (x0 + 1.8, -0.4)], ORANGE, coll, cx, cy, 0.3)
    strip('sg_hot_y', [(x0, 0.2), (x0 + 1.2, 0.22)], [(x0, -0.2), (x0 + 1.2, -0.22)], YELLOW, coll, cx, cy, 0.35)
    strip('sg_hot_c', [(x0, 0.1), (x0 + 0.6, 0.08)], [(x0, -0.1), (x0 + 0.6, -0.08)], CREAM, coll, cx, cy, 0.4)
    x = x0 + 1.2
    k = 0
    while x < 7.7:
        t = (x + 8) / 16
        r = 0.46 * (1 - 0.45 * t) * rng.uniform(0.85, 1.05)
        y = rng.uniform(-0.06, 0.06)
        lump = moved(chunk(rng, r, sides=6), x, y)
        band = PINK if t < 0.2 else SMOKE
        spark(f'sg_lump{k}', lump, band, coll, cx, cy, 0.1 + 0.001 * k)
        if t < 0.75:
            hi = moved(chunk(rng, r * 0.45, sides=5), x - r * 0.2, y + r * 0.3)
            spark(f'sg_hi{k}', hi, HOT_PINK if t < 0.2 else SMOKE_LIT, coll, cx, cy, 0.2 + 0.001 * k)
        x += r * rng.uniform(1.1, 1.4)
        k += 1


# ---------------------------------------------------------------------------- swarm pop


def build_swarm_pop(coll):
    rng = random.Random(321)
    a0 = rng.uniform(0, 1)
    for f in range(4):
        cx, cy = cell_origin(f * 128, 128, 128, 128)
        if f == 0:
            poly('sp0_y', sparkle(0.7, 0.2, 4, a0), YELLOW, coll, cx, cy, 0.0)
            poly('sp0_c', sparkle(0.45, 0.16, 4, a0), CREAM, coll, cx, cy, 0.1)
        elif f == 1:
            poly('sp1_o', sparkle(0.95, 0.16, 4, a0 + 0.785), ORANGE, coll, cx, cy, 0.0)
            poly('sp1_y', sparkle(0.85, 0.14, 4, a0), YELLOW, coll, cx, cy, 0.1)
            poly('sp1_c', sparkle(0.4, 0.14, 4, a0), CREAM, coll, cx, cy, 0.2)
        elif f == 2:
            for i in range(6):
                a = a0 + i * math.pi / 3
                pts = moved(sparkle(0.24, 0.1, 4, a), math.cos(a) * 0.62, math.sin(a) * 0.62)
                poly(f'sp2_s{i}', pts, PINK if i % 2 else ORANGE, coll, cx, cy, 0.1)
        else:
            for i in range(6):
                a = a0 + i * math.pi / 3 + 0.3
                pts = moved(chunk(rng, 0.08), math.cos(a) * 0.8, math.sin(a) * 0.8)
                spark(f'sp3_d{i}', pts, PINK if i % 3 == 0 else SMOKE, coll, cx, cy, 0.1)


# ---------------------------------------------------------------------------- bomblet


def build_bomblet(coll):
    """A little round bomb with a pink band and a fuse spark, in 4 spin steps."""
    body = [(math.cos(i * math.pi / 4 + math.pi / 8) * 0.42, math.sin(i * math.pi / 4 + math.pi / 8) * 0.42) for i in range(8)]
    for f in range(4):
        cx, cy = cell_origin(512 + f * 128, 128, 128, 128)
        a = f * math.pi / 8
        spark(f'bb{f}_body', rot(body, a), SMOKE, coll, cx, cy, 0.0)
        spark(f'bb{f}_hi', rot(moved(scaled(body, 0.45), -0.1, 0.12), a), SMOKE_LIT, coll, cx, cy, 0.1)
        band = [(-0.42, 0.08), (0.42, 0.08), (0.42, -0.08), (-0.42, -0.08)]
        spark(f'bb{f}_band', rot(band, a + 0.5), PINK, coll, cx, cy, 0.15)
        # Fuse spark at the top, flickering in size.
        fx, fy = rot([(0.0, 0.48)], a)[0]
        poly(f'bb{f}_fuse_y', moved(sparkle(0.3 if f % 2 else 0.22, 0.25, 4, a), fx, fy), YELLOW, coll, cx, cy, 0.2)
        poly(f'bb{f}_fuse_c', moved(sparkle(0.14, 0.25, 4, a), fx, fy), CREAM, coll, cx, cy, 0.25)


# ---------------------------------------------------------------------------- cluster pop


def build_cluster_pop(coll):
    """A bomblet going off: a flash, then a POP of speed lines and a pink ring, then puffs."""
    rng = random.Random(331)
    rays = [(i / 12 * 2 * math.pi + rng.uniform(-0.2, 0.2), rng.uniform(0.8, 1.0)) for i in range(12)]
    gaps = sorted(rng.uniform(0, 2 * math.pi) for _ in range(3))
    for f in range(4):
        cx, cy = cell_origin(f * 256, 256, 256, 256)
        if f == 0:
            circle = [(math.cos(i * math.pi / 5) * 0.75, math.sin(i * math.pi / 5) * 0.75) for i in range(10)]
            spark('cp0_y', circle, YELLOW, coll, cx, cy, 0.0)
            spark('cp0_c', scaled(circle, 0.6), CREAM, coll, cx, cy, 0.1)
        elif f == 1:
            for i, (a, k) in enumerate(rays):
                spark(f'cp1_ray{i}', diamond(a, 0.75 * k, 1.75 * k, 0.07), YELLOW if i % 2 else ORANGE, coll, cx, cy, 0.0)
            broken_ring('cp1_ring', coll, cx, cy, 0.85, 0.28, gaps, PINK, 0.1)
            circle = [(math.cos(i * math.pi / 5) * 0.55, math.sin(i * math.pi / 5) * 0.55) for i in range(10)]
            spark('cp1_core', circle, CREAM, coll, cx, cy, 0.2)
        elif f == 2:
            for i, (a, k) in enumerate(rays[::2]):
                spark(f'cp2_ray{i}', diamond(a, 1.35 * k, 1.9 * k, 0.05), PINK, coll, cx, cy, 0.0)
            broken_ring('cp2_ring', coll, cx, cy, 1.25, 0.16, gaps, ORANGE, 0.1)
            for i in range(4):
                a = rng.uniform(0, 2 * math.pi)
                spark(f'cp2_puff{i}', moved(chunk(rng, 0.28, 6), math.cos(a) * 0.5, math.sin(a) * 0.5), SMOKE, coll, cx, cy, 0.2)
        else:
            broken_ring('cp3_ring', coll, cx, cy, 1.55, 0.07, gaps, PINK, 0.1)
            for i in range(5):
                a = rng.uniform(0, 2 * math.pi)
                spark(f'cp3_puff{i}', moved(chunk(rng, 0.2, 6), math.cos(a) * 0.8, math.sin(a) * 0.8), SMOKE if i % 2 else SMOKE_LIT, coll, cx, cy, 0.2)


# ---------------------------------------------------------------------------- siege bomb


def build_siege_slam(coll):
    """The Siege Bomb hitting the ground: a huge jagged burst that turns into a smoke cloud."""
    rng = random.Random(341)
    spikes = [(i / 12 * 2 * math.pi + rng.uniform(-0.15, 0.15), rng.uniform(1.5, 1.9), 0.13) for i in range(12)]
    for f in range(4):
        cx, cy = cell_origin(f * 256, 512, 256, 256)
        if f == 0:
            poly('ss0_y', star([(a, k * 0.75, w) for a, k, w in spikes], lambda a: 0.75, back=0.75), YELLOW, coll, cx, cy, 0.0)
            poly('ss0_c', star([(a, k * 0.55, w) for a, k, w in spikes], lambda a: 0.6, back=0.6), CREAM, coll, cx, cy, 0.1)
        elif f == 1:
            poly('ss1_p', star(spikes, lambda a: 1.2, back=1.2), PINK, coll, cx, cy, 0.0)
            poly('ss1_o', star([(a, k * 0.85, w) for a, k, w in spikes], lambda a: 1.0, back=1.0), ORANGE, coll, cx, cy, 0.1)
            poly('ss1_y', star([(a, k * 0.6, w) for a, k, w in spikes], lambda a: 0.75, back=0.75), YELLOW, coll, cx, cy, 0.2)
            poly('ss1_c', star([(a, k * 0.35, w) for a, k, w in spikes], lambda a: 0.45, back=0.45), CREAM, coll, cx, cy, 0.3)
        elif f == 2:
            # Fire cloud of lumps, ringed by smoke.
            for i in range(9):
                a = i / 9 * 2 * math.pi + rng.uniform(-0.2, 0.2)
                spark(f'ss2_smoke{i}', moved(chunk(rng, 0.55, 6), math.cos(a) * 1.25, math.sin(a) * 1.25), SMOKE, coll, cx, cy, 0.0)
            spark('ss2_fire', chunk(rng, 1.15, 9), PINK, coll, cx, cy, 0.1)
            spark('ss2_fire2', chunk(rng, 0.8, 8), ORANGE, coll, cx, cy, 0.2)
            spark('ss2_core', chunk(rng, 0.4, 7), YELLOW, coll, cx, cy, 0.3)
        else:
            for i in range(10):
                a = i / 10 * 2 * math.pi + rng.uniform(-0.2, 0.2)
                d = rng.uniform(0.6, 1.5)
                spark(f'ss3_smoke{i}', moved(chunk(rng, rng.uniform(0.35, 0.55), 6), math.cos(a) * d, math.sin(a) * d), SMOKE if i % 3 else SMOKE_LIT, coll, cx, cy, 0.0 + i * 0.001)
            spark('ss3_ember', chunk(rng, 0.3, 6), PINK, coll, cx, cy, 0.1)


def build_siege_ring(coll):
    """The ground shockwave: a thick broken ring snapping outward, with rocks thrown out."""
    rng = random.Random(351)
    gaps = sorted(rng.uniform(0, 2 * math.pi) for _ in range(4))
    rocks = [(rng.uniform(0, 2 * math.pi), rng.uniform(0.85, 1.1), rng.uniform(0.1, 0.17), 400 + i) for i in range(10)]
    for f in range(4):
        cx, cy = cell_origin(f * 256, 768, 256, 256)
        r = [0.75, 1.2, 1.55, 1.85][f]
        thick = [0.42, 0.3, 0.18, 0.08][f]
        band = [CREAM, YELLOW, ORANGE, PINK][f]
        if f < 3:
            broken_ring(f'sr{f}_halo', coll, cx, cy, r, thick * 1.6, gaps, HALO if f < 2 else PINK_HALO, 0.0)
        broken_ring(f'sr{f}_ring', coll, cx, cy, r, thick, gaps, band, 0.1)
        for i, (a, k, size, seed) in enumerate(rocks):
            d = r * k * 1.05
            rock = moved(chunk(random.Random(seed), size * (1.2 - 0.15 * f)), math.cos(a) * d, math.sin(a) * d)
            spark(f'sr{f}_rock{i}', rock, SMOKE if i % 2 else SMOKE_LIT, coll, cx, cy, 0.2)


def main():
    reset_scene()
    build_swarm_trail(collection('SwarmTrail'))
    build_siege_trail(collection('SiegeTrail'))
    build_swarm_pop(collection('SwarmPop'))
    build_bomblet(collection('Bomblet'))
    build_cluster_pop(collection('ClusterPop'))
    build_siege_slam(collection('SiegeSlam'))
    build_siege_ring(collection('SiegeRing'))

    os.makedirs(os.path.dirname(OUT_PNG), exist_ok=True)
    bpy.context.scene.render.filepath = OUT_PNG
    bpy.ops.render.render(write_still=True)
    if OUT_BLEND:
        bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND, compress=True)
    if shutil.which('pngquant'):
        subprocess.run(['pngquant', '--quality', '80-95', '--speed', '1', '--force', '--ext', '.png', OUT_PNG], check=False)
    print('wrote', OUT_PNG, OUT_BLEND)


main()
