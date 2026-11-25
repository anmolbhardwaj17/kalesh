## Builds one landmark from the parts kit (P2-007): its recipe at every level (0, 1, 2 and the far silhouette, 3)
## into packed arrays per part and material, the collision shapes of level 0, the built height and the counts.
## Runs on a worker thread (game/world/systems/landmarks.gd): no nodes, no resources, no shared state.
extends RefCounted

const KitMesh := preload("res://world/landmarks/kit_mesh.gd")
const RECIPES := {
	"india_gate": preload("res://world/landmarks/recipes/india_gate.gd"),
	"canopy": preload("res://world/landmarks/recipes/canopy.gd"),
	"red_fort": preload("res://world/landmarks/recipes/red_fort.gd"),
	"cp_circle": preload("res://world/landmarks/recipes/cp_circle.gd"),
	"jama_masjid": preload("res://world/landmarks/recipes/jama_masjid.gd"),
	"war_memorial": preload("res://world/landmarks/recipes/war_memorial.gd"),
	"princely_house": preload("res://world/landmarks/recipes/princely_house.gd"),
	"jain_temple": preload("res://world/landmarks/recipes/jain_temple.gd"),
	# (P2-364) the buildings inside the Red Fort's walls, a landmark of their own beside the fort (interior_of)
	"red_fort_interior": preload("res://world/landmarks/recipes/red_fort_interior.gd"),
}
## (P2-364) A landmark whose kit lists buildings inside it (`interior`) gets them built as a second landmark beside it,
## with its own parts and levels (the Red Fort's 8 parts are full with its wall): its id, and the recipe that builds it.
const INTERIOR := {"red_fort": "red_fort_interior"}
## Levels built per landmark: 0 to 2 near, 3 the far silhouette.
const LEVELS := 4
## A far silhouette stays under this many triangles (perf_budgets.json world.landmarks.farSilhouetteTriangles).
const FAR_TRIANGLES := 2000


## The landmark of the buildings inside `lm` (INTERIOR), or {} when it has none: its own id, the same place, yaw and
## levels, no registry height, its kit the interior list.
static func interior_of(lm: Dictionary) -> Dictionary:
	if not has_recipe(lm) or not INTERIOR.has(str(lm.kit.recipe)):
		return {}
	var list = lm.kit.get("interior")
	if not (list is Array) or (list as Array).is_empty():
		return {}
	var out := {}
	for k: String in ["pos", "yaw", "tier", "mode", "tile", "worship"]:
		if lm.has(k):
			out[k] = lm[k]
	out["id"] = "%s_interior" % str(lm.id)
	out["name"] = "%s, inside the walls" % str(lm.get("name", lm.id))
	out["height"] = null
	# (round 1, the cost check) its own levels: full detail within 200 m of a part's middle (the fort's 350 m kept the
	# whole inside at level 0 from the forecourt, behind the wall), the plain blocks from 700 m
	out["lod"] = {"slots": [{"level": 0, "fromM": 0, "toM": 200}, {"level": 1, "fromM": 200, "toM": 700}, {"level": 2, "fromM": 700, "toM": 1500}], "far": {"fromM": 1500, "toM": 3200}}
	out["kit"] = {"recipe": INTERIOR[str(lm.kit.recipe)], "interior": list}
	return out


## Every landmark of the list, each followed by the landmark of the buildings inside it when it has one.
static func with_interiors(list: Array) -> Array:
	var out := []
	for lm: Dictionary in list:
		out.append(lm)
		var inside := interior_of(lm)
		if not inside.is_empty():
			out.append(inside)
	return out


static func has_recipe(lm: Dictionary) -> bool:
	return lm.get("kit") is Dictionary and RECIPES.has(str(lm.kit.get("recipe", "")))


## {id, recipe, levels: [{parts: {name: {material: arrays}}, triangles, partTriangles: {name: n}}], colliders,
##  heightM, heightPart, topM, ms}. Empty `levels` and an `error` when the landmark has no recipe.
static func build(lm: Dictionary) -> Dictionary:
	var t0 := Time.get_ticks_usec()
	var out := {"id": str(lm.get("id", "")), "recipe": "", "levels": [], "colliders": [], "heightM": 0.0, "heightPart": "", "topM": 0.0}
	if not has_recipe(lm):
		out["error"] = "no kit recipe"
		return out
	var recipe: String = str(lm.kit.recipe)
	out.recipe = recipe
	var script: Script = RECIPES[recipe]
	for lod in LEVELS:
		var m := KitMesh.new()
		m.collide = lod == 0
		# the level the player walks up to carries each piece's foot for the contact grime (P2-083 step 2). Its boxes
		# stay square: chamfers took a part of the Connaught Place circle to 32,408 triangles and one of the Red Fort to
		# 25,369, over the 25,000 a hero part may have (landmark_heroes); the registry lists Landmark under edge_debt
		m.seams = lod == 0
		var r: Dictionary = script.call("build", m, lm.kit, lm, lod)
		# each part finished across its surfaces (kit_mesh.gd arrays_of, P2-076 round 4); across parts (arrays_of_parts)
		# cost a fifth more build time and took boot and stream_teleport over budget, so it is not used while streaming
		var parts := {}
		var per := {}
		for name: String in m.part_names():
			parts[name] = m.arrays_of(name)
			var n := 0
			for k: String in parts[name]:
				n += (parts[name][k][Mesh.ARRAY_INDEX] as PackedInt32Array).size() / 3
			per[name] = n
		out.levels.append({"parts": parts, "triangles": m.triangles, "partTriangles": per})
		if lod == 0:
			out.colliders = m.colliders
			out.heightM = float(r.get("heightM", m.top))
			out.heightPart = str(r.get("heightPart", ""))
			# the lamps a recipe draws for a floodlit part (P2-316): {part: [{p, at, range, angle, energy}]}, landmark frame
			out["lamps"] = r.get("lamps", {})
			# the parts a recipe floodlights by a wash from the ground (P2-164): {part: strength}
			out["flood"] = r.get("flood", {})
			out.topM = m.top
	out["ms"] = (Time.get_ticks_usec() - t0) / 1000.0
	return out
