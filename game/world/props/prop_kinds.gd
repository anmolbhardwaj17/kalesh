## The street prop kinds of the asset library (P2-155, docs/ARCHITECTURE.md "Props"): one script per kind in
## game/world/props/kinds/ is the kind's only definition. A code kind (`SOURCE` code_model or code_parametric) builds
## its mesh there (`build(lod)`; a parametric kind builds one bay, `BAY_M` long); an imported kind (cc0_library)
## names its source only. Every kind script also holds what the game needs to draw the intake's model:
##   LOD_M      the far end of each level in metres (level i draws from LOD_M[i - 1] to LOD_M[i])
##   SHADOW     the levels that cast sun shadows (thin far levels cast none, FIDELITY_BAR row 2)
##   OPTS       per library material id, the options of material_library.gd surface() (tones, piece size, wear)
##   COLLISION  {shape: capsule, radius, height} | {shape: box, size: [x, y, z], centre: [x, y, z]} | {shape: convex}
##   BAKE       (P2-264, optional) {lods: [levels], texel: m, scale, cage: m, ao: m, height: m, crease: deg, ground}: those
##              levels carry an atlas (UV2) and maps baked from the kind's `high()` build (tools/assets/prop_bake.mjs),
##              <kind>_lod<n>_n.png and _m.png beside the model; the game draws them with the LIB_BAKE library surface
##              (`skip`: slots drawn plain, as a two sided tarp, P2-156)
##   CUT        (P2-264, optional) {slot, lods, rect: [x0, y0, x1, y1], t, pattern, px: [w, h], range, round}: that slot
##              of those levels is a pierced panel drawn from <kind>_cut.png (tools/assets/prop_cut.mjs) by LIB_CUT
##              (the exporter writes it into the model; the intake checks it against the kind's spec)
## The game draws the model the intake wrote (game/assets/library/<kind>/<kind>.glb, prop_library.gd); the build
## that made it is checked against it in test_props.gd, so a change here without a new intake fails the tests.
extends RefCounted

const DIR := "res://world/props/kinds/"
## The library folder the intake (tools/assets/intake.mjs) writes.
const LIBRARY := "res://assets/library/"
## The kinds in the order of the golden street list (asset_library.mjs plans PD-01).
## (P2-776) How a kind stands, the pivot rules of the intake (tools/assets/intake_lib.mjs): on the ground at its base
## centre (the default), or hung on a kit bay of an area kit at the bay's foot centre on the wall face (a facade piece:
## its back on the wall, z -0.06 to 0.35, parts at most 0.6 m below the foot). A kind declares the second with
## `const PIVOT := WALL_BAY_PIVOT`'s text; the asset library's spec.pivot of the kind says the same.
const GROUND_PIVOT := "base centre, on the ground"
const WALL_BAY_PIVOT := "bay foot centre, on the wall face"
## (P2-1011) a fitting under a ceiling (the CP colonnade lamp): the mount's centre on the ceiling face, the body below.
const CEILING_PIVOT := "mount centre, under the ceiling"

const IDS := [
	"cc_bollard_octagonal", "cc_jaali_screen", "cc_planter_terracotta", "veg_planter_sapling", "cc_median_fence",
	"veg_median_shrub", "cc_lamp_heritage", "cc_kiosk_sandstone", "bollard_striped", "road_bollard",
	"plot_barricade", "barricade_water_red", "lamp_street_pole", "wall_railing", "road_sign",
	# (P2-156) kinds 16 to 30
	"sign_post", "billboard_scaffold", "traffic_signal", "electric_pole", "electric_box", "kit_cables", "stall_tarp",
	"tea_stall", "handcart", "dustbin_street", "traffic_cone", "police_booth", "bus_stop", "plot_bench", "parked_moto",
	# (P2-310) the Red Fort direction board: road_sign's board with its own face
	"lal_qila_road_sign",
	# (P2-746, content pilot) the old city trim sheet's 3 m test bay
	"trim_test_bay",
	# (P2-747, the tracer front) the shop-house facade pieces: sign frame, window bay, balcony bay, parapet
	"facade_sign_frame", "facade_window_bay", "facade_balcony_bay", "facade_parapet",
	# (P2-772) the stall market on the sand strip: five variants of stall_tarp and each one shut for the night
	"stall_tarp_cloth", "stall_tarp_faded", "stall_tarp_orange", "stall_tarp_green", "stall_tarp_blue",
	"stall_tarp_cloth_shut", "stall_tarp_faded_shut", "stall_tarp_orange_shut", "stall_tarp_green_shut", "stall_tarp_blue_shut",
	# (P2-774) the auto stand: the TSR stand board (sign_post's board with its own face) and the subway entry shed
	"auto_stand_board", "subway_entry", "stand_lamp",
	# (P2-767) the goods at the open shop doors by trade: the jeweller's showcase and the bookseller's table
	"goods_showcase", "goods_books",
]


static func script_of(id: String) -> GDScript:
	var path := "%s%s.gd" % [DIR, id]
	return load(path) as GDScript if ResourceLoader.exists(path) else null


## The kind's constants as a dictionary ({} for an unknown kind): source, lod_m, shadow, opts, collision, bay_m.
static func info(id: String) -> Dictionary:
	var s := script_of(id)
	if s == null:
		return {}
	var c := s.get_script_constant_map()
	return {
		"id": id, "source": str(c.get("SOURCE", "code_model")), "lod_m": c.get("LOD_M", [15.0, 40.0, 110.0]),
		"shadow": c.get("SHADOW", [true, true, false]), "opts": c.get("OPTS", {}), "collision": c.get("COLLISION", {}),
		"bay_m": float(c.get("BAY_M", 0.0)), "code": has_build(s),
		# (P2-264) the levels baked from its high-detail build, and a pierced panel's cut map
		"bake": c.get("BAKE", {}), "cut": c.get("CUT", {}),
		# (P2-746) the slots drawn from a trim sheet (TRIM_SHEET; TRIM is a paint colour in some kinds): {"sheet": <folder under res://assets/trims/>, "slots": [ids]}
		"trim": c.get("TRIM_SHEET", {}),
		# (P2-776) how it stands: a kind's PIVOT, the ground's base centre unless it says it hangs on a wall bay
		"pivot": str(c.get("PIVOT", GROUND_PIVOT)),
		# (P2-968) per slot variation per instance of a repeated piece (prop_library.gd _vary, prop_baked.gdshader)
		"vary": c.get("VARY", {}),
	}


## The model file the intake wrote for a kind.
static func model_path(id: String) -> String:
	return "%s%s/%s.glb" % [LIBRARY, id, id]


## (P2-1004) The Blender-made model the intake took in beside the code model (a blender_bake or blender_model glb that
## draws its own baked material; prop_library.gd prefers it). The code model stays the bake's low and the tests' build.
static func baked_path(id: String) -> String:
	return "%s%s/%s_baked.glb" % [LIBRARY, id, id]


## (P2-1004) A wear state's map of a Blender-made model ("albedo" or "roughness"; state new, used or old), as the
## intake wrote it beside the baked model.
static func wear_path(id: String, part: String, state: String) -> String:
	return "%s%s/%s_%s_%s.webp" % [LIBRARY, id, id, part, state]


## A baked map of a kind's level ("n" or "m"), or its cut map (`lod` -1, part "cut").
static func map_path(id: String, lod: int, part: String) -> String:
	if lod < 0:
		return "%s%s/%s_%s.png" % [LIBRARY, id, id, part]
	return "%s%s/%s_lod%d_%s.png" % [LIBRARY, id, id, lod, part]


static func has_build(s: GDScript) -> bool:
	for m: Dictionary in s.get_script_method_list():
		if str(m.get("name", "")) == "build":
			return true
	return false
