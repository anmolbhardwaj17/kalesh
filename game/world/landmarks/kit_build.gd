## Builds one landmark from the parts kit (P2-007): its recipe at every level (0, 1, 2 and the far silhouette, 3)
## into packed arrays per part and material, the collision shapes of level 0, the built height and the counts.
## Runs on a worker thread (game/world/systems/landmarks.gd): no nodes, no resources, no shared state.
extends RefCounted

const KitMesh := preload("res://world/landmarks/kit_mesh.gd")
const Baked := preload("res://world/baked/baked_libs.gd")
const RECIPES := {
	"india_gate": preload("res://world/landmarks/recipes/india_gate.gd"),
	"canopy": preload("res://world/landmarks/recipes/canopy.gd"),
	"red_fort": preload("res://world/landmarks/recipes/red_fort.gd"),
	"cp_circle": preload("res://world/landmarks/recipes/cp_circle.gd"),
	"jama_masjid": preload("res://world/landmarks/recipes/jama_masjid.gd"),
	"war_memorial": preload("res://world/landmarks/recipes/war_memorial.gd"),
	"princely_house": preload("res://world/landmarks/recipes/princely_house.gd"),
	"jain_temple": preload("res://world/landmarks/recipes/jain_temple.gd"),
	# (P2-371) Gurdwara Sis Ganj Sahib's front on the Chowk and the fountain chowk before it
	"gurudwara": preload("res://world/landmarks/recipes/gurudwara.gd"),
	# (P2-624) the Sunehri Masjid beside it on the Chowk: shops, the hall's arches and its three gilded domes
	"sunehri_masjid": preload("res://world/landmarks/recipes/sunehri_masjid.gd"),
	# (P2-364) the buildings inside the Red Fort's walls, a landmark of their own beside the fort (interior_of)
	"red_fort_interior": preload("res://world/landmarks/recipes/red_fort_interior.gd"),
}
## (P2-364) A landmark whose kit lists buildings inside it (`interior`) gets them built as landmarks of their own
## beside it, with their own parts and levels (the Red Fort's 8 parts are full with its wall): per landmark its id
## suffix, the recipe that builds it and the groups of buildings it takes (red_fort_interior.gd GROUPS). (Round 2: the
## barracks and the works landmarks of their own, apart from the palaces and the bazaar: with their verandahs, windows
## and rails the inside came to about 230,000 triangles at level 0, over the hero rule's 8 parts of 25,000, and each
## part must hold only the buildings round one middle, or its width sets a long reach for all, landmarks.gd.)
const INTERIOR := {"red_fort": [["interior", "red_fort_interior", ["palace"]], ["barracks", "red_fort_interior", ["barrack"]], ["works", "red_fort_interior", ["works"]]]}
## Levels built per landmark: 0 to 2 near, 3 the far silhouette.
const LEVELS := 4
## A far silhouette stays under this many triangles (perf_budgets.json world.landmarks.farSilhouetteTriangles).
const FAR_TRIANGLES := 2000


## The landmarks of the buildings inside `lm` (INTERIOR), or [] when it has none: each its own id, the same place,
## yaw and levels, no registry height, its kit the interior list and the groups it builds.
static func interiors_of(lm: Dictionary) -> Array:
	if not has_recipe(lm) or not INTERIOR.has(str(lm.kit.recipe)):
		return []
	var list = lm.kit.get("interior")
	if not (list is Array) or (list as Array).is_empty():
		return []
	var out := []
	for row: Array in INTERIOR[str(lm.kit.recipe)]:
		var one := {}
		for k: String in ["pos", "yaw", "tier", "mode", "tile", "worship"]:
			if lm.has(k):
				one[k] = lm[k]
		one["id"] = "%s_%s" % [str(lm.id), str(row[0])]
		one["name"] = "%s, inside the walls (%s)" % [str(lm.get("name", lm.id)), ", ".join(row[2])]
		one["height"] = null
		# (round 1, the cost check) its own levels: full detail near a part's middle (the fort's 350 m kept the whole
		# inside at level 0 from the forecourt, behind the wall); round 2: to 130 m (a part up to 290 m wide adds its
		# half width, landmarks.gd set_ranges: level 0 drew unhazed barracks 330 m off in the owner's view), level 1 to
		# 450 m (the two heroes pose, 530 m off, draws the plain level 2 behind the wall)
		one["lod"] = {"slots": [{"level": 0, "fromM": 0, "toM": 130}, {"level": 1, "fromM": 130, "toM": 450}, {"level": 2, "fromM": 450, "toM": 1500}], "far": {"fromM": 1500, "toM": 3200}}
		one["kit"] = {"recipe": str(row[1]), "interior": list, "groups": (row[2] as Array).duplicate()}
		out.append(one)
	return out


## Every building inside `lm` as one landmark (all its groups), or {}: for the list tool and the tests that read
## every building at once.
static func interior_of(lm: Dictionary) -> Dictionary:
	var all := interiors_of(lm)
	if all.is_empty():
		return {}
	var one: Dictionary = (all[0] as Dictionary).duplicate(true)
	one["id"] = "%s_interior" % str(lm.id)
	one.kit.erase("groups")
	return one


## Every landmark of the list, each followed by the landmarks of the buildings inside it when it has them.
static func with_interiors(list: Array) -> Array:
	var out := []
	for lm: Dictionary in list:
		out.append(lm)
		out.append_array(interiors_of(lm))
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
			parts[name] = m.arrays_of(name) if lod == 0 else one_surface(m.arrays_of(name))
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
			# (P2-441) its floods' fittings [lens, aim, kind] and the washed faces [a, b] (landmark frame, flood_light.gd)
			out["fittings"] = m.get_meta("fittings", [])
			out["litFaces"] = m.get_meta("lit_faces", [])
			# (P2-661) the piers that hold a fit wash's light back (flood_light.gd note_occluder)
			out["occluders"] = m.get_meta("occluders", [])
			# (P2-675) its string lights' bulbs (string_lights.gd note_run)
			out["bulbs"] = m.get_meta("bulbs", PackedVector3Array())
			out.topM = m.top
	out["ms"] = (Time.get_ticks_usec() - t0) / 1000.0
	return out


## (P2-509) `build(lm)` through the baked store (baked_libs.gd): read from res://world/baked/lib/landmarks/ while the
## record, this file and the files its recipe names are unchanged; else built here and written back. The key follows
## the recipe's own sources, so a change to one recipe rebuilds that landmark only.
## `folder` the tile folder the record comes from (its own library, Baked.lib_for); "" a test's.
static func cached(lm: Dictionary, folder := "") -> Dictionary:
	if not has_recipe(lm):
		return build(lm)
	return Baked.cached(Baked.lib_for("landmarks", folder), str(lm.get("id", "")), cache_key(lm), func() -> Dictionary: return build(lm))


## The baked store's key of a landmark with a recipe: its recipe's sources, this file and its record.
static func cache_key(lm: Dictionary) -> String:
	var code := Baked.code_key([(RECIPES[str(lm.kit.recipe)] as Script).resource_path], ["res://world/landmarks/kit_build.gd"])
	return Baked.key_of(code, lm)


## (P2-364 round 2, the cost check) A part's surfaces past level 0 as one: every key draws in the same haze material
## there (landmarks.gd `_attach`, which reads only the vertex colour), so each was a draw call for nothing (the fort's
## inside in 24 parts of up to 10 surfaces took the two heroes pose to 1.26 ms). The glow keeps its own (unshaded).
static func one_surface(surfs: Dictionary) -> Dictionary:
	var out := {}
	var v := PackedVector3Array()
	var n := PackedVector3Array()
	var c := PackedColorArray()
	var idx := PackedInt32Array()
	var keys := surfs.keys()
	keys.sort()
	for k: String in keys:
		var a: Array = surfs[k]
		# (the lamp-lit niches keep theirs too: lit at night at every level, P2-430)
		# (P2-058: a flag's cloth too, its UV flies it in flag_cloth.gdshader)
		if k == "glow" or k == "niche" or k == "flag":
			out[k] = a
			continue
		var base := v.size()
		v.append_array(a[Mesh.ARRAY_VERTEX])
		n.append_array(a[Mesh.ARRAY_NORMAL])
		c.append_array(a[Mesh.ARRAY_COLOR])
		for i: int in (a[Mesh.ARRAY_INDEX] as PackedInt32Array):
			idx.append(base + i)
	if not idx.is_empty():
		var m := []
		m.resize(Mesh.ARRAY_MAX)
		m[Mesh.ARRAY_VERTEX] = v
		m[Mesh.ARRAY_NORMAL] = n
		m[Mesh.ARRAY_COLOR] = c
		m[Mesh.ARRAY_INDEX] = idx
		out["matte"] = m
	return out
