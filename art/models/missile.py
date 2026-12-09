"""
Star Rotor: the rocket models: missile, swarm (Swarm Rockets), cluster (Cluster Bomb canister)
and bomb (Siege Bomb). One family look: chunky, faceted comic ordnance with a cream body, a
hot-pink nose and fins, a yellow band and dark details; each with its own silhouette. Low-poly,
flat faces; the game shades them with the same toon material and ink outline as the ships.

Run it (Blender 4.0 or newer):
    blender -b --factory-startup --python art/models/missile.py
It writes public/models/<name>.glb for each (what the game loads) and art/models/missile.blend
with all four side by side (to edit by hand: select one, then File > Export > glTF 2.0 (.glb)
over its file, with +Y Up and "Selected Objects" on, after moving it back to x = 0).

Conventions the game relies on (src/game/Missiles.ts):
  - The nose points along Blender -Y (glTF / three.js +Z); the origin is the missile's centre.
  - The missile is about 2.3 units long with its nozzle's back end at Blender y = +1.05 (the
    exhaust flame starts there); the others are sized to match (see MODELS).
  - Material names don't matter; each material's Base Color becomes a toon colour in the game.
"""

import math
import os

import bmesh
import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
OUT_DIR = os.path.join(ROOT, 'public', 'models')
OUT_BLEND = os.path.join(HERE, 'missile.blend')

COLOURS = {
    'Body': '#efe2c4',  # cream, like the ship's hull highlights
    'Nose': '#ff2f8e',  # hot pink, the trail's tertiary colour
    'Band': '#ffc21f',  # yellow-orange, the trail's main colour
    'Dark': '#2b2433',  # nozzle and fin tips
}



def hex_to_linear(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c) + (1.0,)


def material(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = hex_to_linear(COLOURS[name])
    bsdf.inputs['Roughness'].default_value = 0.6
    m.diffuse_color = hex_to_linear(COLOURS[name])
    return m


def build(name, rings, sides, fins, x_offset):
    """
    One rocket: a body of revolution from `rings` (a, radius, material of the faces from this ring
    to the next; `a` runs tail (-) to nose (+), Blender y = -a so the nose points down -Y), plus
    fins: (angle, root0, root1, tip0, tip1, span, thickness, material, root radius).
    Placed at x = x_offset in the .blend (exported centred).
    """
    order = list(COLOURS)
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    for n in order:
        mesh.materials.append(MATS[n])
    bm = bmesh.new()
    # Half a step of twist so a flat face, not an edge, is on top (reads better from above).
    twist = math.pi / sides
    loops = []
    for a, r, _ in rings:
        if r == 0:
            loops.append([bm.verts.new((0, -a, 0))])
            continue
        loop = []
        for k in range(sides):
            t = twist + k / sides * 2 * math.pi
            loop.append(bm.verts.new((math.cos(t) * r, -a, math.sin(t) * r)))
        loops.append(loop)
    for i in range(len(rings) - 1):
        mi = order.index(rings[i][2])
        A, B = loops[i], loops[i + 1]
        for k in range(sides):
            k2 = (k + 1) % sides
            vs = [A[k], A[k2], B[0]] if len(B) == 1 else [A[k], A[k2], B[k2], B[k]]
            f = bm.faces.new(vs)
            f.material_index = mi
    if len(loops[0]) > 1:
        cap = bm.faces.new(list(reversed(loops[0])))
        cap.material_index = order.index('Dark')

    for angle, root0, root1, tip0, tip1, span, thick, mat, root_r in fins:
        ca, sa = math.cos(angle), math.sin(angle)
        out = lambda a, r: (ca * r, -a, sa * r)  # noqa: E731
        side = (-sa * thick, 0, ca * thick)
        outline = [out(root0, root_r), out(root1, root_r), out(tip1, span), out(tip0, span)]
        top = [bm.verts.new((x + side[0], y, z + side[2])) for x, y, z in outline]
        bot = [bm.verts.new((x - side[0], y, z - side[2])) for x, y, z in outline]
        mi = order.index(mat)
        faces = [top, list(reversed(bot))]
        for k in range(4):
            k2 = (k + 1) % 4
            faces.append([top[k2], top[k], bot[k], bot[k2]])
        for vs in faces:
            f = bm.faces.new(vs)
            f.material_index = mi

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = False
    obj.location.x = x_offset
    return obj


def x_fins(n, *spec, start=math.pi / 4):
    return [(start + q * 2 * math.pi / n, *spec) for q in range(n)]


MODELS = {
    # The missile: hexagonal cream body, pink nose and X fins, yellow band, dark nozzle.
    'missile': dict(
        sides=6,
        rings=[
            (-1.05, 0.13, 'Dark'),  # nozzle mouth
            (-0.92, 0.17, 'Dark'),
            (-0.86, 0.23, 'Body'),  # tail shoulder
            (0.18, 0.25, 'Band'),
            (0.36, 0.25, 'Body'),
            (0.52, 0.245, 'Nose'),  # nose cone base
            (0.95, 0.13, 'Nose'),
            (1.25, 0.0, None),  # tip
        ],
        fins=x_fins(4, -0.86, -0.2, -1.08, -0.78, 0.62, 0.035, 'Nose', 0.2)
        + x_fins(4, 0.22, 0.46, 0.14, 0.26, 0.38, 0.025, 'Dark', 0.2),
    ),
    # Swarm Rocket: a slim dart, all nose and three big swept fins (a "Y" from above).
    'swarm': dict(
        sides=5,
        rings=[
            (-0.7, 0.09, 'Dark'),
            (-0.6, 0.14, 'Body'),
            (0.05, 0.15, 'Band'),
            (0.2, 0.15, 'Nose'),
            (0.95, 0.0, None),
        ],
        fins=x_fins(3, -0.6, -0.05, -0.82, -0.55, 0.5, 0.03, 'Nose', 0.12, start=math.pi / 2),
    ),
    # Cluster Bomb: a fat, blunt canister in bands (it splits open), with four stubby fins.
    'cluster': dict(
        sides=8,
        rings=[
            (-1.0, 0.2, 'Dark'),
            (-0.9, 0.33, 'Body'),
            (-0.55, 0.38, 'Band'),
            (-0.4, 0.38, 'Body'),
            (0.0, 0.38, 'Dark'),
            (0.06, 0.38, 'Body'),
            (0.45, 0.38, 'Band'),
            (0.6, 0.37, 'Nose'),
            (0.85, 0.3, 'Nose'),
            (1.02, 0.16, 'Nose'),
            (1.08, 0.0, None),
        ],
        fins=x_fins(4, -0.9, -0.45, -1.1, -0.95, 0.62, 0.04, 'Nose', 0.3),
    ),
    # Siege Bomb: a heavy teardrop bomb, round nose, tapering tail with a tall box of fins.
    'bomb': dict(
        sides=8,
        rings=[
            (-1.2, 0.12, 'Dark'),
            (-0.75, 0.3, 'Body'),
            (-0.3, 0.5, 'Body'),
            (0.1, 0.56, 'Band'),
            (0.28, 0.56, 'Body'),
            (0.62, 0.48, 'Nose'),
            (0.88, 0.32, 'Nose'),
            (1.02, 0.0, None),
        ],
        fins=x_fins(4, -1.25, -0.6, -1.3, -1.0, 0.72, 0.05, 'Nose', 0.2, start=0.0),
    ),
}


def main():
    global MATS
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATS = {n: material(n) for n in COLOURS}
    objs = {}
    for i, (name, spec) in enumerate(MODELS.items()):
        objs[name] = build(name, spec['rings'], spec['sides'], spec['fins'], x_offset=i * 3.0)
    os.makedirs(OUT_DIR, exist_ok=True)
    for name, obj in objs.items():
        # Export each one centred, on its own.
        for o in objs.values():
            o.select_set(False)
        x = obj.location.x
        obj.location.x = 0
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        path = os.path.join(OUT_DIR, f'{name}.glb')
        bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, export_apply=True, use_selection=True)
        obj.location.x = x
        print('wrote', path, len(obj.data.polygons), 'faces')
    bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND, compress=True)


main()
