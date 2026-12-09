"""
Colour palettes for the weapon effects: one per element. Every effects script draws with the
role names below (HALO, ORANGE, PINK, SMOKE, ...); a palette swaps what colour each role is, so
the same shapes come out in fire orange, cryo blue, plasma red or arc cyan.

The game picks the sheet from the weapon's element (see src/game/FxPalette.ts). Render one with:
    FX_PALETTE=cryo blender -b --factory-startup --python art/vfx/gun_fx.py
which writes public/vfx/gun_fx_cryo.png (the default palette, 'fire', writes gun_fx.png).
Each entry is ((r, g, b) in sRGB 0..1, opacity).
"""

PALETTES = {
    # The default: yellow/orange, cooling into neon pink and black smoke. (For reference: the
    # scripts keep their own, slightly tuned copies of these, so 'fire' doesn't override them.)
    'fire': {
        'CREAM': ((1.0, 0.98, 0.88), 1.0),
        'YELLOW': ((1.0, 0.82, 0.25), 1.0),
        'ORANGE': ((1.0, 0.50, 0.10), 1.0),
        'HALO': ((1.0, 0.27, 0.02), 0.55),
        'PINK': ((1.0, 0.17, 0.62), 1.0),
        'HOT_PINK': ((1.0, 0.42, 0.78), 1.0),
        'PINK_HALO': ((0.78, 0.06, 0.42), 0.55),
        'SMOKE': ((0.09, 0.06, 0.11), 1.0),
        'SMOKE_LIT': ((0.30, 0.13, 0.30), 1.0),
        'SMOKE_HALO': ((0.09, 0.06, 0.11), 0.45),
    },
    # Cryo: icy white core, bright baby blue, cooling into violet and a deep indigo tail.
    'cryo': {
        'CREAM': ((0.94, 0.99, 1.0), 1.0),
        'YELLOW': ((0.66, 0.93, 1.0), 1.0),
        'ORANGE': ((0.36, 0.78, 1.0), 1.0),
        'HALO': ((0.22, 0.50, 1.0), 0.55),
        'PINK': ((0.62, 0.36, 1.0), 1.0),
        'HOT_PINK': ((0.80, 0.62, 1.0), 1.0),
        'PINK_HALO': ((0.44, 0.22, 0.88), 0.55),
        'SMOKE': ((0.13, 0.10, 0.32), 1.0),
        'SMOKE_LIT': ((0.30, 0.27, 0.62), 1.0),
        'SMOKE_HALO': ((0.13, 0.10, 0.32), 0.45),
    },
    # Plasma: white-yellow core, red-orange body, crimson tail, black smoke.
    'plasma': {
        'CREAM': ((1.0, 1.0, 0.84), 1.0),
        'YELLOW': ((1.0, 0.84, 0.18), 1.0),
        'ORANGE': ((1.0, 0.33, 0.06), 1.0),
        'HALO': ((0.92, 0.10, 0.03), 0.55),
        'PINK': ((0.86, 0.04, 0.16), 1.0),
        'HOT_PINK': ((1.0, 0.30, 0.24), 1.0),
        'PINK_HALO': ((0.58, 0.02, 0.08), 0.55),
        'SMOKE': ((0.08, 0.04, 0.04), 1.0),
        'SMOKE_LIT': ((0.32, 0.09, 0.06), 1.0),
        'SMOKE_HALO': ((0.08, 0.04, 0.04), 0.45),
    },
    # Arc: white core, electric yellow and cyan, cooling into purple.
    'arc': {
        'CREAM': ((1.0, 1.0, 1.0), 1.0),
        'YELLOW': ((1.0, 0.97, 0.45), 1.0),
        'ORANGE': ((0.28, 0.93, 1.0), 1.0),
        'HALO': ((0.14, 0.58, 1.0), 0.55),
        'PINK': ((0.60, 0.22, 1.0), 1.0),
        'HOT_PINK': ((0.82, 0.50, 1.0), 1.0),
        'PINK_HALO': ((0.40, 0.10, 0.80), 0.55),
        'SMOKE': ((0.12, 0.06, 0.20), 1.0),
        'SMOKE_LIT': ((0.36, 0.16, 0.52), 1.0),
        'SMOKE_HALO': ((0.12, 0.06, 0.20), 0.45),
    },
}


def apply(namespace, base_png, base_blend):
    """
    Sets the script's colour constants from $FX_PALETTE and returns (png path, blend path or
    None). Only the default palette saves the .blend (the variants are the same shapes).
    """
    import os

    name = os.environ.get('FX_PALETTE', 'fire')
    if name == 'fire':
        # The scripts' own colours are the fire palette (each tuned slightly to its weapon).
        return base_png, base_blend
    for role, band in PALETTES[name].items():
        if role in namespace:
            namespace[role] = band
    root, ext = os.path.splitext(base_png)
    return f'{root}_{name}{ext}', None
