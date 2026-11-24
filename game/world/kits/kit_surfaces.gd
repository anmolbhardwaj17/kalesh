## The owner's close range surface images of the area kits (P2-082): doors, shutters, gates, threshold steps and the
## plain wall faces, one Texture2DArray for the kit shader (part code M.SURF). The images won the A/B against the
## procedural stand-ins at 2, 15 and 60 m (decisions.md 2026-11-15, P2-082): the old atlas door cell was a flat brown
## panel with yellow dots, the shutters one ribbed tile. A layer is picked per quad (vertex colour r) with a second
## choice per bay (g), so a street of doors is not one picture repeated; the wall images are a close range detail
## layer over the kit's wall colour (kit_wall_close), at a fixed texel density, faded out past about 30 m.
## Loaded on the worker pool like the room images (interior_images.gd); until they arrive the shader draws the
## procedural stand-in (kit_surf_on 0), and `--style-off=surfaces` keeps it for the A/B.
extends RefCounted

## layers, in IDS order
const HAVELI := 0
const WOOD_DOOR := 1
const STEEL_DOOR := 2
const GLASS_DOOR := 3
const SHUTTER_SHUT := 4
const SHUTTER_HALF := 5
const GATE := 6
const STEP_STONE := 7
const STEP_CEMENT := 8
const WALL_OLD := 9
const WALL_CEMENT := 10
const WALL_WHITE := 11
const WALL_BRICK := 12
const GRILLE := 13
const IDS := [
	"tex_door_haveli_pair", "tex_door_wood_plain", "tex_door_steel_stairwell", "tex_door_cp_aluminium_glass",
	"tex_shutter_closed_ribbed", "tex_shutter_half_open", "tex_gate_compound_iron", "tex_step_stone_worn",
	"tex_step_cement_worn", "tex_wall_oldcity_close", "tex_wall_cement_patched", "tex_wall_cp_whitewash_close",
	"tex_wall_brick_mortar_patches", "decal_gate_folding_grille",
]
## the side of a layer in pixels (a 2.3 m door seen from 1.5 m fills about 900 px of a 1080p view)
const SIZE := 1024
## No layer (vertex colour g 255: no second choice).
const NONE := 255

## The leaf each kit's doors show: [first layer, second layer, share of the second] (the P2-078 layout studies and
## dated photos: carved haveli doors and plain plank doors in the old city, steel doors on stairwells of markets and
## flats, aluminium and glass in Connaught Place, offices and hotels, painted panel doors on the Lutyens bungalows).
const DOORS := {
	"gali": [HAVELI, WOOD_DOOR, 0.4], "bazaar": [WOOD_DOOR, HAVELI, 0.3], "hardware": [WOOD_DOOR, STEEL_DOOR, 0.45],
	"market": [STEEL_DOOR, WOOD_DOOR, 0.25], "hotel": [GLASS_DOOR, STEEL_DOOR, 0.0], "office": [GLASS_DOOR, STEEL_DOOR, 0.0],
	"colonnade": [GLASS_DOOR, GLASS_DOOR, 0.0], "lutyens": [WOOD_DOOR, WOOD_DOOR, 0.0],
}
## The close range wall image of each kit (kit_b kit_wall_close): lime plaster with paint layers in the old city,
## patched cement render in the markets and offices, whitewash in Connaught Place and Lutyens Delhi.
const WALLS := {
	"gali": WALL_OLD, "bazaar": WALL_OLD, "hardware": WALL_CEMENT, "hotel": WALL_CEMENT, "market": WALL_CEMENT,
	"office": WALL_CEMENT, "colonnade": WALL_WHITE, "lutyens": WALL_WHITE,
}
## The step each kit's thresholds are made of.
const STEPS := {
	"gali": STEP_STONE, "bazaar": STEP_STONE, "hardware": STEP_CEMENT, "hotel": STEP_CEMENT, "market": STEP_CEMENT,
	"office": STEP_CEMENT, "colonnade": STEP_STONE, "lutyens": STEP_STONE,
}


## The vertex colour of a surface quad: r the layer, g the second layer (NONE for none), b the share of the second.
## Flags ride in alpha: 1 tiling (UV in image repeats, the step and wall images), 2 lit by a bulkhead lamp at night,
## 4 (P2-313) a shop's rolling shutter, the part let down under its drum: the kit shader's vertex() moves its foot and
## its image with the shop's hours (surface_b.gdshaderinc shop_shut: up by day, down at night by trade).
static func paint(first: int, second := NONE, share := 0.0, tiling := false, lamp := false, shutter := false) -> Color:
	var flags := (1 if tiling else 0) + (2 if lamp else 0) + (4 if shutter else 0)
	return Color8(first, second, roundi(clampf(share, 0.0, 1.0) * 255.0), flags)


static func door_of(kit: String) -> Array:
	return DOORS.get(kit, DOORS["gali"])
