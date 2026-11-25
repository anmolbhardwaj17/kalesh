## The buildings inside the Red Fort (P2-364, owner 2026-11-25: "you have just made red blocks"): on the baked landmark
## file, the fort's kit lists the footprints inside its walls and the marker structures there (the Diwan-i-Aam, the
## Naubat Khana, the palaces); every one is named and built from a kind's recipe, none a plain box (each draws far more
## than a box's 12 triangles and more than one material); the interior is a landmark of its own beside the fort and
## keeps the hero rule (8 parts of at most 25,000 triangles, a far level under 2,000); the palaces and barracks are
## washed at night and their floods are drawn.
extends RefCounted

const KitBuild := preload("res://world/landmarks/kit_build.gd")
const KitMesh := preload("res://world/landmarks/kit_mesh.gd")
const Interior := preload("res://world/landmarks/recipes/red_fort_interior.gd")

var t
var tree: SceneTree


func _fort() -> Dictionary:
	var doc: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://world/tiles/landmarks.json"))
	if doc is Dictionary:
		for lm: Dictionary in (doc as Dictionary).get("landmarks", []):
			if str(lm.get("id", "")) == "red_fort" and lm.get("kit") is Dictionary:
				return lm
	return {}


func test_every_building_inside_is_named_and_built_from_its_kind() -> void:
	var lm := _fort()
	if lm.is_empty():
		t.ok(true, "no baked tiles in this checkout (skipped)")
		return
	var inside := KitBuild.interior_of(lm)
	t.ok(not inside.is_empty(), "the fort's kit lists the buildings inside its walls (%d)" % (lm.kit.get("interior", []) as Array).size())
	if inside.is_empty():
		return
	var list := Interior.classify(inside.kit)
	var names := {}
	var kinds := {}
	for row: Dictionary in list:
		names[row.name] = true
		kinds[row.kind] = int(kinds.get(row.kind, 0)) + 1
		t.ok(str(row.photo).begins_with("lm_fort_") and str(row.recipe).begins_with("fort_"), "%s (%s) has its recipe and photos (%s, %s)" % [row.name, row.kind, row.recipe, row.photo])
	t.ok(names.size() == list.size(), "every building has a name of its own (%d names, %d buildings)" % [names.size(), list.size()])
	for k: String in ["victorian", "diwan_i_aam", "naubat_khana", "marble", "workshop"]:
		t.ok(int(kinds.get(k, 0)) > 0, "the interior has %s buildings (%d)" % [k, int(kinds.get(k, 0))])
	# each building alone at level 0: more than a box and more than one material
	for row: Dictionary in list:
		var m := KitMesh.new()
		var one := {"recipe": "red_fort_interior", "interior": [row.b]}
		Interior.build(m, one, inside, 0)
		var mats := {}
		for p: String in m.parts:
			for k: String in m.parts[p]:
				mats[k] = true
		t.ok(m.triangles >= 60 and mats.size() >= 2, "%s is built, not a box (%d triangles, %d materials)" % [row.name, m.triangles, mats.size()])


func test_the_interior_keeps_the_hero_rule_and_is_lit_at_night() -> void:
	var lm := _fort()
	if lm.is_empty():
		t.ok(true, "no baked tiles in this checkout (skipped)")
		return
	var all := KitBuild.interiors_of(lm)
	# (round 2) three landmarks: the palaces with the bazaar, the barracks, the works
	t.ok(all.size() == 3, "the inside is three landmarks (%d)" % all.size())
	var flood := {}
	var lens := 0
	for inside: Dictionary in all:
		var r := KitBuild.build(inside)
		var levels: Array = r.levels
		t.ok(levels.size() == 4, "%s: four levels" % inside.id)
		var l0: Dictionary = levels[0]
		t.ok((l0.parts as Dictionary).size() <= 8, "%s: at most 8 parts (%d)" % [inside.id, (l0.parts as Dictionary).size()])
		var most := 0
		for n: String in l0.partTriangles:
			most = maxi(most, int(l0.partTriangles[n]))
		t.ok(most <= 25000, "%s: no part over 25,000 triangles at level 0 (%d; all %d)" % [inside.id, most, int(l0.triangles)])
		t.ok(int(levels[3].triangles) < 2000, "%s: the far level under 2,000 triangles (%d)" % [inside.id, int(levels[3].triangles)])
		t.ok(not (r.colliders as Array).is_empty(), "%s: the buildings collide (%d shapes)" % [inside.id, (r.colliders as Array).size()])
		flood.merge(r.get("flood", {}))
		# the floods' lenses and the lamps are drawn (the glow material) in the lit parts
		for n: String in l0.parts:
			if (l0.parts[n] as Dictionary).has("glow"):
				lens += 1
	var lit := 0
	for n: String in flood:
		if n.begins_with("palace") or n.begins_with("barrack"):
			lit += 1
	t.ok(lit >= 2, "the palaces and the barracks are washed at night (%s)" % [flood])
	# (round 2, the critic: "night faces blown cream with no source") the marble and the lime take a fraction of the
	# sandstone's wash
	for n: String in flood:
		var fl: Dictionary = flood[n]
		t.ok(float(fl.get("marble", 0.0)) <= 0.5 and float(fl.get("plaster", 0.0)) <= 0.3, "%s: the marble and lime washed softly (%s)" % [n, fl])
	t.ok(lens >= 2, "the lit parts carry their floods' lenses and lamps (%d parts)" % lens)
