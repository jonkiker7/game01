"""
Shared helpers for the weapon effects scripts (gun_fx.py, scatter_fx.py, rail_fx.py, ...): the
sheet render setup, flat toon band materials, and the 2D shape builders. Every effects sheet is
1024 x 1024 px at 64 px per Blender unit, rendered flat from above with an orthographic camera.
"""

import math

import addon_utils
import bmesh  # noqa: F401  (kept for scripts that build meshes by hand)
import bpy

SHEET = 1024  # pixels
PPU = 64  # pixels per Blender unit, so the sheet is 16 x 16 units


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
