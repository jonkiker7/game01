# The station in Blender

`station_from_game.glb` is the home base exactly as the game builds it, ready to open in Blender
and build on top of.

## Getting it into Blender

1. Download `station_from_game.glb` (on GitHub: open the file, then the download button).
2. In Blender: **File → Import → glTF 2.0 (.glb/.gltf)** and pick the file.
3. Everything sits under one empty, `StarRotor_Station`.

What you'll find:

| Name | What it is |
| --- | --- |
| `Station` | Floors, walls, stairs, railings and shafts |
| `Station › Decor_concourse`, `Decor_hangar`, … | Each room's furniture and props |
| `Station › Backdrop` | Planets, stars and the far-off outer hull |
| `Wall_###` | Wall pieces that fade see-through when they hide the pilot |
| `Door_##_L` / `Door_##_R` | The two halves of each sliding door (shown shut) |
| `Markers` | Empties: `Spot_wake` (where you start), `Spot_pad` (ship), `Spot_bot` / `rook` / `juno` / `pip` (crew), `Room_*` (room centres) |
| `Pilot_ScaleRef` | The pilot, for scale |

Materials are named after their colour (`toon_e8dfcc` is the cream panelling, `glow_…` are the
lit strips), so you can reuse the palette.

**Scale and axes:** 1 Blender unit = 1 metre, the same as the game. Blender turns the game's
"up" into its Z axis automatically; north (toward the hangar) is Blender's +Y, east is +X.

**What's missing on purpose:** the dark ink outlines (the game adds them to any model) and the
crew, ship and leaderboard (they're placed by the game).

## Keeping your Blender version game-ready

So it can be swapped in for the code-built station later:

- **Don't move the floor plan unless you mean to.** Where you can walk, the room heights and the
  collisions all come from `src/base/Layout.ts`, not from the model. Dress and reshape freely,
  but keep floors at the same heights and doorways in the same places, or tell Claude which
  ones moved so the layout gets changed to match.
- **Keep walls and doors as separate objects** with names that start `Wall_` and `Door_`, so
  they can still fade and slide.
- **Keep the `Markers` empties** where the gameplay spots should be.
- **Phone budget:** the whole station is about 63,000 triangles now; aim to stay under about
  150,000. Flat colours or a shared palette texture fit the toon look better than detailed
  texture sets.
- Export from Blender as **glTF Binary (.glb)** with "Apply Modifiers" on.

## Making a fresh copy

If the station changes in the game, regenerate the file with:

```
npm run export:station
```

(It needs Playwright: `npm i -g playwright` once.) Or run `npm run dev`, open
`/tools/export-station.html` and press the download button.
