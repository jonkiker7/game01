"""
Star Rotor: the missile model (also used for Swarm Rockets and Siege Bombs, scaled up).

A chunky, faceted comic rocket: a hexagonal cream body, a hot-pink nose cone, four swept fins
in an X (so all four read from the top-down camera), a yellow band and a dark nozzle. Low-poly,
flat faces; the game shades it with the same toon material and ink outline as the ships.

Run it (Blender 4.0 or newer):
    blender -b --factory-startup --python art/models/missile.py
It writes public/models/missile.glb (what the game loads) and art/models/missile.blend (to edit by
hand: after editing, File > Export > glTF 2.0 (.glb) over public/models/missile.glb, with
+Y Up on).

Conventions the game relies on (src/game/Missiles.ts):
  - The nose points along Blender -Y (glTF / three.js +Z); the origin is the missile's centre.
  - Overall length about 2.3 units; the nozzle's back end is at Blender y = +1.05 (the exhaust
    flame starts there).
  - Material names don't matter; each material's Base Color becomes a toon colour in the game.
"""

import math
import os

import bmesh
import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
OUT_GLB = os.path.join(ROOT, 'public', 'models', 'missile.glb')
OUT_BLEND = os.path.join(HERE, 'missile.blend')

COLOURS = {
    'Body': '#efe2c4',  # cream, like the ship's hull highlights
    'Nose': '#ff2f8e',  # hot pink, the trail's tertiary colour
    'Band': '#ffc21f',  # yellow-orange, the trail's main colour
    'Dark': '#2b2433',  # nozzle and fin tips
}

SIDES = 6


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


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mats = {n: material(n) for n in COLOURS}
    order = list(COLOURS)
    mesh = bpy.data.meshes.new('Missile')
    obj = bpy.data.objects.new('Missile', mesh)
    bpy.context.scene.collection.objects.link(obj)
    for n in order:
        mesh.materials.append(mats[n])
    bm = bmesh.new()

    # Body of revolution, as rings along the axis. `a` runs from the tail (-) to the nose (+);
    # Blender y = -a so the nose points down -Y. Each ring: (a, radius, material of the faces
    # from this ring to the next).
    rings = [
        (-1.05, 0.13, 'Dark'),  # nozzle mouth
        (-0.92, 0.17, 'Dark'),
        (-0.86, 0.23, 'Body'),  # tail shoulder
        (0.18, 0.25, 'Band'),
        (0.36, 0.25, 'Body'),
        (0.52, 0.245, 'Nose'),  # nose cone base
        (0.95, 0.13, 'Nose'),
        (1.25, 0.0, None),  # tip
    ]
    # Half a step of twist so a flat face, not an edge, is on top (reads better from above).
    twist = math.pi / SIDES
    loops = []
    for a, r, _ in rings:
        if r == 0:
            loops.append([bm.verts.new((0, -a, 0))])
            continue
        loop = []
        for k in range(SIDES):
            t = twist + k / SIDES * 2 * math.pi
            loop.append(bm.verts.new((math.cos(t) * r, -a, math.sin(t) * r)))
        loops.append(loop)
    for i in range(len(rings) - 1):
        mi = order.index(rings[i][2])
        A, B = loops[i], loops[i + 1]
        for k in range(SIDES):
            k2 = (k + 1) % SIDES
            vs = [A[k], A[k2], B[0]] if len(B) == 1 else [A[k], A[k2], B[k2], B[k]]
            f = bm.faces.new(vs)
            f.material_index = mi
    # Cap the nozzle mouth (dark, recessed look from behind).
    cap = bm.faces.new(list(reversed(loops[0])))
    cap.material_index = order.index('Dark')

    # Four swept fins in an X. A fin is a thin wedge: root along the body, swept-back tip.
    def fin(angle, root0, root1, tip0, tip1, span, thick, mat):
        ca, sa = math.cos(angle), math.sin(angle)
        out = lambda a, r: (ca * r, -a, sa * r)  # noqa: E731
        side = (-sa * thick, 0, ca * thick)
        outline = [out(root0, 0.2), out(root1, 0.2), out(tip1, span), out(tip0, span)]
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

    for q in range(4):
        ang = math.pi / 4 + q * math.pi / 2
        # Main tail fins: long root, swept back past the nozzle.
        fin(ang, -0.86, -0.2, -1.08, -0.78, 0.62, 0.035, 'Nose')
        # Small canards behind the nose band.
        fin(ang, 0.22, 0.46, 0.14, 0.26, 0.38, 0.025, 'Dark')

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = False
    return obj


def main():
    obj = build()
    os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format='GLB', export_yup=True, export_apply=True)
    bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND, compress=True)
    print('wrote', OUT_GLB, OUT_BLEND, len(obj.data.polygons), 'faces')


main()
