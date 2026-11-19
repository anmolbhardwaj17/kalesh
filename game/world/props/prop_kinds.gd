## The street prop kinds of the asset library (P2-155, docs/ARCHITECTURE.md "Props"): one script per kind in
## game/world/props/kinds/ is the kind's only definition. A code kind (`SOURCE` code_model or code_parametric) builds
## its mesh there (`build(lod)`; a parametric kind builds one bay, `BAY_M` long); an imported kind (cc0_library)
## names its source only. Every kind script also holds what the game needs to draw the intake's model:
##   LOD_M      the far end of each level in metres (level i draws from LOD_M[i - 1] to LOD_M[i])
##   SHADOW     the levels that cast sun shadows (thin far levels cast none, FIDELITY_BAR row 2)
##   OPTS       per library material id, the options of material_library.gd surface() (tones, piece size, wear)
##   COLLISION  {shape: capsule, radius, height} | {shape: box, size: [x, y, z], centre: [x, y, z]} | {shape: convex}
##              (the exporter writes it into the model; the intake checks it against the kind's spec)
## The game draws the model the intake wrote (game/assets/library/<kind>/<kind>.glb, prop_library.gd); the build
## that made it is checked against it in test_props.gd, so a change here without a new intake fails the tests.
extends RefCounted

const DIR := "res://world/props/kinds/"
## The library folder the intake (tools/assets/intake.mjs) writes.
const LIBRARY := "res://assets/library/"
## The kinds in the order of the golden street list (asset_library.mjs plans PD-01).
const IDS := [
	"cc_bollard_octagonal", "cc_jaali_screen", "cc_planter_terracotta", "veg_planter_sapling", "cc_median_fence",
	"veg_median_shrub", "cc_lamp_heritage", "cc_kiosk_sandstone", "bollard_striped", "road_bollard",
	"plot_barricade", "barricade_water_red", "lamp_street_pole", "wall_railing", "road_sign",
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
	}


## The model file the intake wrote for a kind.
static func model_path(id: String) -> String:
	return "%s%s/%s.glb" % [LIBRARY, id, id]


static func has_build(s: GDScript) -> bool:
	for m: Dictionary in s.get_script_method_list():
		if str(m.get("name", "")) == "build":
			return true
	return false
