# sat_to_street: DP requests for the builder

From the DP, 2026-12-12, plan round 2 (after the animatic). Two items. Item 1 blocks the final plates: without it the seam at timeline frame 44 fails the assemble check again. Item 2 is a check gap. The DP wrote no code.

## 1. The satellite drape on the game ground (blocks the final capture)

### Why
The animatic's seam at timeline frame 44 fails: grey step 0.101, limit 0.02 (`seamStep` in cutroom/src/conform_check.mjs, 36x64 grey; the limit is max(0.02, 3 x the local step), and the local step of the fall is 0.0035). The roads and the roundabout line up: a 50/50 blend of satellite frame 43 and game frame 12 shows them matched. The step is content: real roofs, trees and cars against flat ochre fields and blockout blocks.

Measured on the previs plates (sat.mp4 frame 43, fall.mp4 frame 12):
- no change: step 0.101 (means (115,107,81) against (136,114,86))
- a per-channel gain grade on the game side (gains 0.843, 0.939, 0.942): 0.093
- a per-channel mean and contrast match: 0.113 (the game top has about half the plate's contrast: grey std 0.141/0.099/0.081 against 0.076/0.038/0.040)

So no grade passes. A lower handover does not either: the plate is shown at native size (zoom 19, 0.262 m a pixel, 1080 px across = 283 m), which pins the game key at 691.6 m for fov 40. Lower means showing the satellite above native size, which the brief bans.

The fix that keeps one continuous fall: the game ground carries the same satellite plate at the handover, at full strength, and it thins out as the camera falls, so the city fills in under the camera. It is pinned to the ground, so it moves with the real perspective of the fall. It is not a frame dissolve: no frame of the game plate is mixed with a frame of the satellite plate.

### What the plan asks for
`plan.json`, shot `fall`, `capture.drape`:

```json
"drape": {
  "image": "harness/reports/film/satplate/sat_to_street/plate.png",
  "plate": "harness/reports/film/satplate/sat_to_street/plate.json",
  "box_world": [1165.845, 1477.355, -4519.698, -3965.902],
  "fade_h": [250, 690],
  "ease": "smoothstep",
  "match": "the plate's own colours at full strength (unlit), so the game's first frame equals the plate's last within the seam limit"
}
```

- `box_world` is [x0, x1, z0, z1] in world metres: plate.json `box_km` plus the tiles' `offset` [621.6, 467.2] (x = km x 1000 + 621.6, z = -(km y x 1000) + 467.2). 311.51 m by 553.80 m, centre (1321.6, -4242.8), the camera position of key k0. North up, no rotation. The image is 1188 x 2112 px.
- `fade_h`: strength = smoothstep(250, 690, h), h the camera's height over the ground under it. At the keys: 1.0 at k0 (691.6 m), 0.92 at 0.8 s (612 m), 0.40 at 1.5 s (440 m), 0 from about 2.1 s (under 250 m). It starts thinning on the first game frame, so the satellite look is not held past its two beats.

### What to change
1. `harness/film/adapter/shots.mjs`: `drape` is passed into the storyboard shot already (any capture key not in ADAPTER_KEYS is). Check it in `planStoryboard`: `image` and `plate` exist, `box_world` is four numbers with x0 < x1 and z0 < z1, `fade_h` is [low, high] with low < high; refuse with the shot id otherwise. A test in shots.test.mjs: a bad drape is refused, a good one reaches the storyboard unchanged.
2. `game/debug/reel_rig.gd` (a reel_* file of the film lane), in the shot staging beside the `matte` block (`shot.get("matte")`): when `shot.drape` is a Dictionary, add one `Decal` for the shot: size (x1 - x0, H, z1 - z0) with H tall enough to reach every roof and crown in the box (about 120 m), centred on the box at the ground height under k0, projecting straight down, the plate as its texture, no cull mask so it lands on the ground, the roofs, the tree crowns and the parked cars alike. Each frame, before the render, set its strength from the camera's ground-relative height (the same height the keys use with `ground_rel`). Free it when the shot ends.
3. Colour at full strength: the k0 game frame must equal the plate's last frame. A lit albedo decal takes the golden sun and the haze and comes out warmer and paler. Make it unlit at full strength: either the emission texture = the plate with the albedo forced dark under it, or a fade of the lit look in as the strength drops. Pick whichever passes the acceptance below. Haze 0.08 stays on the shot.
4. If a Decal cannot do it (for example it cannot be unlit enough), do the same in the adapter after the render instead: lay the plate over the first frames of the fall plate, warped with the ground plane's homography from each frame's camera (pos, look and fov from the keys, as clearance.mjs `pathPos` samples them), at the same strength curve. That route needs no game file. Say which route was taken in decisions.md.

### Acceptance (for the builder; the critic and the owner still judge the piece)
- `cutroom capture --piece sat_to_street --level previs --shape 1080x1920`, then the editor's animatic re-assembled with `cutroom assemble sat_to_street --draft`: the conform report's seam at frame 44 meets, step 0.02 or less (aim for 0.012 or less).
- No single frame from 44 to about 110 steps more than 0.02 from the frame before (the thinning adds about 0.002 to 0.004 a frame).
- The k0 game frame read beside satellite frame 43: same roofs, same roads, no visible change of tint.

### Also note
- The 1920x1080 shape has no satellite plate yet (the plate is made for 1080x1920). The landscape cut needs its own plate (satplate.mjs make --frame 1920x1080) and its own k0 and drape box. Not part of this request.
- While it is full strength the drape also hides the blockout in the top view. The brief bans blockout once the piece is in the game, so this helps.

## 2. The clearance check does not see trees (check gap, not blocking)

`harness/film/adapter/clearance.mjs` checks wire bays and electric poles only. The draft fall came down through a gulmohar crown at 5.0 to 5.4 s and filled frames 180 to 197 with dark leaves. The check passed it. Tree crowns have no collider for the rig's 0.2 m sphere either, so nothing in the pipeline catches a camera in a tree.

Yes, it should cover trees. Proposal:
- Read `game/data/vegetation/<tile>.json` `t` records (tile-local: [species, x, y, z, yaw, h, spread, form]; world = tile origin + x, y, z) with the species table in `game/data/vegetation/index.json` (`tall`).
- Crown as a vertical cylinder that holds the drawn crown: radius = spread x 1.15 + 0.045 x h + 0.3 (leaf cards past the planted spread, the per-form lean in foliage.gdshader, the wind sway); from y + 4.2 x s - 0.8 to y + (4.2 + 7.6 x tall) x s, with s = h / 12 (plant_meshes.gd CROWN_C, CROWN_R, TRUNK_TOP, HEIGHT; vegetation.gd `_cells_of`). Trees inside the river sheet are skipped in the game (RiverSheet.wet_near), so skip them here too.
- Refuse a game shot frame closer than 0.5 m to a crown (inside counts as 0). Report the frames within 1.5 m as a warning, so the DP sees close leaf passes before a capture.
- Tests in clearance.test.mjs: the draft keys of this piece are refused at 5.0 to 5.4 s (a fixture copy of the round 1 keys), the round 2 keys pass.

The DP used a scratch script with exactly this model for round 2: the old path came within 0.18 m of the south crown (in practice inside it); the new path keeps every crown 2.34 m or more clear through the descent (4.67 to 5.33 s) and 1.44 m or more over the whole shot (walking under the south crown at eye height after the landing).
