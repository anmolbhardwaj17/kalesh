## The landmark parts kit (P2-007, game/world/landmarks/): every recipe builds its four levels on synthetic inputs of
## the landmark file's shape, the built height is within 5 percent of the registry height, the hero rule holds (at
## most 8 parts, 25,000 triangles a part at level 0, the far silhouette under 2,000), every triangle is wound the way
## its normal faces (Godot front faces), level 0 has colliders, and a delivered model's node names map to levels.
extends RefCounted

const Check := preload("res://tests/check.gd")
const KitBuild := preload("res://world/landmarks/kit_build.gd")
const KitMesh := preload("res://world/landmarks/kit_mesh.gd")
const Parts := preload("res://world/landmarks/parts.gd")
const LandmarkModel := preload("res://world/landmarks/landmark_model.gd")
const PrincelyHouse := preload("res://world/landmarks/recipes/princely_house.gd")
const TempleRoof := preload("res://world/landmarks/recipes/jain_temple_roof.gd")
const TempleWear := preload("res://world/landmarks/recipes/jain_temple_roof_wear.gd")
const FloodLight := preload("res://world/landmarks/flood_light.gd")
const Landmarks := preload("res://world/systems/landmarks.gd")

var t
var tree: SceneTree


static func _square_walls(half: float, h: float) -> Array:
	var pts := []
	var hs := []
	for c in [[-half, -half], [half, -half], [half, half], [-half, half], [-half, -half]]:
		pts.append([c[0], 0.0, c[1]])
		hs.append(h)
	return [{"pts": pts, "h": hs}]


static func cases() -> Array:
	return [
		{"id": "india_gate", "tier": "hero", "height": 42.0, "yaw": 272.3, "kit": {"recipe": "india_gate", "axis": {"deg": 2.3, "lengthM": 27.3, "widthM": 17.7, "c": [0, 0]}}},
		{"id": "canopy", "tier": "marker", "height": 22.3, "yaw": 270.0, "kit": {"recipe": "canopy", "axis": {"deg": 99.9, "lengthM": 12.0, "widthM": 11.1, "c": [0, 0]}}},
		{"id": "national_war_memorial", "tier": "marker", "height": 15.5, "yaw": 0.0, "kit": {"recipe": "war_memorial", "axis": {"deg": 0.0, "lengthM": 14.0, "widthM": 13.5, "c": [0, 0]}}},
		{"id": "jama_masjid", "tier": "signature", "height": 41.0, "yaw": 86.3, "worship": true, "kit": {"recipe": "jama_masjid", "axis": {"deg": 86.3, "lengthM": 123.1, "widthM": 121.5, "c": [0, 0]}}},
		{"id": "red_fort", "tier": "hero", "height": 33.0, "yaw": 270.8, "kit": {"recipe": "red_fort", "walls": _square_walls(150.0, 33.0),
			"gates": [{"id": "g", "ring": [[-152, -10], [-146, -10], [-146, 10], [-152, 10]], "base": 0.0, "top": 0.0, "name": "Lahori Gate"}],
			# P2-275: a lodge on the open ground before the fort (the metro entry) in the fort's stone
			"blocks": [{"id": "metro", "ring": [[-260, -5], [-250, -5], [-250, 5], [-260, 5]], "base": 0.0, "top": 0.0, "height": 6.4, "kind": "lodge"}]}},
		# P2-275: the Lal Mandir, its north side on the Chowk 3 m away, the road 26 m east, party walls elsewhere
		{"id": "lal_mandir", "tier": "marker", "height": 26.0, "yaw": 92.8, "worship": true, "kit": {"recipe": "jain_temple",
			"body": [[[-15, -20], [15, -20], [15, 20], [-15, 20]]], "temple": {"sides": [{"a": [-15, -20], "b": [15, -20], "streetM": 3},
			{"a": [15, -20], "b": [15, 20], "streetM": 26}, {"a": [15, 20], "b": [-15, 20], "streetM": -1}, {"a": [-15, 20], "b": [-15, -20], "streetM": -1}]}}},
		# P2-371: Gurdwara Sis Ganj Sahib, its front on the Chowk to the north (bearing 4), the fountain chowk before it
		{"id": "sis_ganj", "tier": "signature", "height": 28.5, "yaw": 3.6, "worship": true, "kit": {"recipe": "gurudwara",
			"body": [[[-40, -18.5], [40, -18.5], [40, 18.5], [-40, 18.5]]], "gurudwara": {"frontDeg": 4.0, "fountain": [-37.0, 0.0, -30.0], "alongDeg": 93.1}}},
		# P2-624: the Sunehri Masjid beside it, a marker with no registry height: the shops, the hall and its three gilded
		# domes to about 16 m (the finial over the middle dome)
		{"id": "sunehri_masjid", "tier": "marker", "height": 15.9, "yaw": 92.5, "worship": true, "kit": {"recipe": "sunehri_masjid",
			"body": [[[-6.6, -8.2], [6.6, -8.6], [6.0, 7.6], [-7.0, 8.1]]], "masjid": {"frontDeg": 3.1}}},
		{"id": "cp_circle", "tier": "hero", "height": 11.5, "yaw": 0.0, "kit": {"recipe": "cp_circle", "sectors": [
			{"r0": 140.0, "r1": 215.0, "a0": 10.0, "a1": 55.0, "base": 1.0, "band": "inner"},
			{"r0": 250.0, "r1": 300.0, "a0": 200.0, "a1": 240.0, "base": 2.0, "band": "outer"}]}},
		# P2-121: a princely house on a butterfly plan (two wings that meet at a hall), front to the south
		{"id": "baroda_house", "tier": "signature", "height": 15.0, "yaw": 180.0, "kit": {"recipe": "princely_house",
			"body": [[[-10, -12], [10, -12], [12, 0], [34, 14], [28, 24], [8, 12], [0, 16], [-8, 12], [-28, 24], [-34, 14], [-12, 0]]],
			"house": {"hall": [0, -2], "hallR": 10.0, "frontDeg": 180.0, "frontM": 18.0}}},
		{"id": "bikaner_house", "tier": "signature", "height": 12.0, "yaw": 0.0, "kit": {"recipe": "princely_house",
			"body": [[[-20, -10], [20, -10], [20, 10], [-20, 10]]], "house": {"hall": [0, 0], "hallR": 10.0, "frontDeg": 0.0, "frontM": 10.0}}},
	]


func test_every_recipe_builds_to_its_registry_height_within_the_hero_rule() -> void:
	for lm: Dictionary in cases():
		var r := KitBuild.build(lm)
		t.ok(r.levels.size() == 4, "%s: four levels" % lm.id)
		var err := absf(float(r.heightM) - float(lm.height)) / float(lm.height) * 100.0
		t.ok(err <= 5.0, "%s: built %.2f m against %.1f m in the registry (%.1f percent, %s)" % [lm.id, r.heightM, lm.height, err, r.heightPart])
		var l0: Dictionary = r.levels[0]
		t.ok((l0.parts as Dictionary).size() <= 8, "%s: %d parts, 8 at most" % [lm.id, (l0.parts as Dictionary).size()])
		for part: String in l0.partTriangles:
			t.ok(int(l0.partTriangles[part]) <= 25000, "%s part %s: %d triangles at level 0, 25,000 at most" % [lm.id, part, l0.partTriangles[part]])
		t.ok(int(r.levels[3].triangles) < 2000, "%s: far silhouette %d triangles, under 2,000" % [lm.id, r.levels[3].triangles])
		t.ok(int(r.levels[1].triangles) < int(l0.triangles) and int(r.levels[2].triangles) <= int(r.levels[1].triangles), "%s: each level has fewer triangles (%d, %d, %d, %d)" % [lm.id, l0.triangles, r.levels[1].triangles, r.levels[2].triangles, r.levels[3].triangles])
		t.ok((r.colliders as Array).size() > 0, "%s: level 0 has %d colliders" % [lm.id, (r.colliders as Array).size()])
		t.ok(_wound_right(l0.parts) >= 0.999, "%s: every triangle faces where its normal points (%.4f)" % [lm.id, _wound_right(l0.parts)])


## Share of triangles whose Godot front face (clockwise as written) agrees with the stored normal.
static func _wound_right(parts: Dictionary) -> float:
	var good := 0
	var all := 0
	for part: String in parts:
		for k: String in parts[part]:
			var a: Array = parts[part][k]
			var v: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
			var n: PackedVector3Array = a[Mesh.ARRAY_NORMAL]
			var idx: PackedInt32Array = a[Mesh.ARRAY_INDEX]
			for i in range(0, idx.size(), 3):
				var p0 := v[idx[i]]
				var p1 := v[idx[i + 1]]
				var p2 := v[idx[i + 2]]
				var geo := (p2 - p0).cross(p1 - p0)
				if geo.length_squared() < 1e-10:
					continue
				all += 1
				if geo.dot(n[idx[i]] + n[idx[i + 1]] + n[idx[i + 2]]) > 0.0:
					good += 1
	return float(good) / maxf(1.0, all)


## P2-121 rounds 1 and 2: Baroda House's portico stood off its narrow, slanted front bay (a beam on two free columns,
## a plank into the sky) and its dome's drum hung over the parapet; a test of the portico's frame alone passed while
## the built beam floated. The stand-in now has no porch, and this test reads the built mesh of every level of the five
## baked houses (and the fixtures): every vertex stands within 0.15 m of the house body's plan (wall panes are proud by
## less), none below its foot, and over the parapet only the dome stack, within its lip, inside the walls by 0.5 m.
func test_every_princely_part_stands_on_the_house_body() -> void:
	var houses: Array = []
	for lm: Dictionary in cases():
		if str(lm.kit.recipe) == "princely_house":
			houses.append(lm)
	var baked := {}
	for dir in ["res://world/tiles_frame/", "res://world/tiles/"]:
		var txt := FileAccess.get_file_as_string(dir + "landmarks.json")
		if txt == "":
			continue
		var doc: Variant = JSON.parse_string(txt)
		if not doc is Dictionary:
			continue
		for lm: Dictionary in (doc as Dictionary).get("landmarks", []):
			if lm.get("kit") is Dictionary and str(lm.kit.get("recipe", "")) == "princely_house" and not baked.has(lm.id):
				baked[lm.id] = true
				houses.append(lm)
	t.ok(baked.size() == 5, "the five princely houses are in the baked landmark file (%s)" % ", ".join(baked.keys()))
	for lm: Dictionary in houses:
		var ring := PrincelyHouse._ring(lm.kit)
		var house: Dictionary = lm.kit.get("house", {})
		var hall_a: Array = house.get("hall", [0.0, 0.0])
		var hall := Vector2(float(hall_a[0]), float(hall_a[1]))
		var a := deg_to_rad(float(house.get("frontDeg", 180.0)))
		var f := Vector2(sin(a), -cos(a))
		var dome := PrincelyHouse.dome_spot(ring, hall, f, float(house.get("hallR", 6.0)), float(house.get("frontM", 6.0)))
		var st: Dictionary = PrincelyHouse.STYLES.get(str(lm.id), PrincelyHouse.PLAIN)
		var r := KitBuild.build(lm)
		var wall_h := float(r.heightM)
		var lip := float(dome.r) * 1.06
		t.ok(PrincelyHouse._clearance(ring, dome.c) >= lip + 0.49, "%s: the dome's lip (%.1f m) is 0.5 m or more inside the walls" % [lm.id, lip])
		for lod in (r.levels as Array).size():
			var off_plan := 0.0
			var low := 0.0
			var over := 0.0
			var n := 0
			for part: String in r.levels[lod].parts:
				for k: String in r.levels[lod].parts[part]:
					for v: Vector3 in (r.levels[lod].parts[part][k][Mesh.ARRAY_VERTEX] as PackedVector3Array):
						n += 1
						var q := Vector2(v.x, v.z)
						off_plan = maxf(off_plan, -PrincelyHouse._clearance(ring, q))
						low = minf(low, v.y)
						if v.y > wall_h + 0.01:
							over = maxf(over, q.distance_to(dome.c) - lip if st.dome else 99.0)
			t.ok(n > 0 and off_plan <= 0.15, "%s level %d: every part on the house body (farthest %.2f m out of the plan, 0.15 at most)" % [lm.id, lod, off_plan])
			t.ok(low >= -0.01, "%s level %d: nothing under the foot (%.2f m)" % [lm.id, lod, low])
			t.ok(over <= 0.05, "%s level %d: over the parapet only the dome stack (%.2f m past its lip)" % [lm.id, lod, over])


func test_parts_keep_their_outline_and_wind_right() -> void:
	var m := KitMesh.new()
	m.box(Vector3(0, 1, 0), Vector3(2, 2, 2), Color.WHITE)
	Parts.onion_dome(m, Vector3(5, 0, 0), 3.0, 5.0, 0, Parts.MARBLE)
	Parts.chhatri(m, Vector3(-6, 0, 0), 2.0, 5.0, 0, Parts.RED, Parts.MARBLE)
	Parts.minaret(m, Vector3(0, 0, 10), 2.0, 30.0, 0, Parts.RED, Parts.MARBLE, Parts.MARBLE)
	Parts.shikhara(m, Vector3(10, 0, 10), 6.0, 18.0, 0, Parts.BUFF)
	m.prism(PackedVector2Array([Vector2(20, 0), Vector2(30, 0), Vector2(30, 8), Vector2(20, 8)]), 0.0, 6.0, Parts.PLASTER)
	m.extrude(Parts.wall_with_opening(8.0, 6.0, Parts.pointed_arch(3.0, 2.5, 1.6)), 1.0, Parts.RED)
	var parts := {"main": m.arrays_of("main")}
	t.ok(_wound_right(parts) >= 0.999, "boxes, domes, chhatris, minarets, shikharas, prisms and arched walls face out (%.4f)" % _wound_right(parts))
	t.ok(absf(m.top - 30.0) < 3.0, "the minaret reaches about its height (%.2f)" % m.top)
	var arch := Parts.pointed_arch(4.0, 3.0, 2.0)
	var apex := 0.0
	for p in arch:
		apex = maxf(apex, p.y)
	t.ok(absf(apex - 5.0) < 0.01 and arch[0] == Vector2(-2, 0) and arch[arch.size() - 1] == Vector2(2, 0), "a pointed arch springs at 3 m and peaks at 5 m (%.3f)" % apex)
	var tops := []
	for lod in 4:
		var a := KitMesh.new()
		Parts.onion_dome(a, Vector3.ZERO, 3.0, 5.0, lod, Parts.MARBLE)
		tops.append(a.top)
	t.ok(absf(tops[1] - tops[0]) < 0.3 and absf(tops[2] - tops[0]) < 0.6, "a dome keeps its outline height from level to level (%s)" % [tops])


func test_a_delivered_model_maps_node_names_to_levels() -> void:
	t.ok(LandmarkModel.level_of_name("arch_LOD0") == 0 and LandmarkModel.level_of_name("Attic_lod2") == 2, "<part>_LOD0 to _LOD2 are the levels")
	t.ok(LandmarkModel.level_of_name("far") == 3 and LandmarkModel.level_of_name("india_gate_far") == 3, "the far silhouette is level 3")
	t.ok(LandmarkModel.level_of_name("Camera") == -1, "other nodes have no level")
	t.ok(LandmarkModel.find("no_such_landmark") == "", "no manifest entry: the stand-in stays")


func test_the_kit_reads_the_landmark_file() -> void:
	t.ok(KitBuild.has_recipe({"kit": {"recipe": "india_gate"}}) and not KitBuild.has_recipe({"kit": null}) and not KitBuild.has_recipe({}), "a landmark has a recipe only when the file gives one")
	var r := KitBuild.build({"id": "x", "kit": {"recipe": "nope"}})
	t.ok(r.has("error") and (r.levels as Array).is_empty(), "an unknown recipe builds nothing")


func test_a_delivered_model_replaces_the_stand_in_by_id() -> void:
	# a model written the way the hero rule wants it: <part>_LOD0 to _LOD2 and a far silhouette
	var root := Node3D.new()
	for n in ["arch_LOD0", "arch_LOD1", "arch_LOD2", "far"]:
		var mi := MeshInstance3D.new()
		mi.name = n
		var box := BoxMesh.new()
		box.size = Vector3(20, 42 if n == "arch_LOD0" else 40, 10)
		mi.mesh = box
		mi.position = Vector3(0, 21, 0)
		root.add_child(mi)
		mi.owner = root
	var dir := ProjectSettings.globalize_path(Check.tmp_dir("landmark_model_test")).trim_suffix("/")
	DirAccess.make_dir_recursive_absolute(dir.path_join("public/assets/models"))
	var doc := GLTFDocument.new()
	var state := GLTFState.new()
	doc.append_from_scene(root, state)
	var file := dir.path_join("public/assets/models/model_lm_test_gate.glb")
	t.ok(doc.write_to_filesystem(state, file) == OK, "the test model is written")
	root.free()
	var man := FileAccess.open(dir.path_join("public/assets/manifest.json"), FileAccess.WRITE)
	man.store_string(JSON.stringify({"images": {}, "audio": {}, "models": {"model_lm_test_gate": {"path": "assets/models/model_lm_test_gate.glb", "kind": "model"}}}))
	man.close()
	var found := LandmarkModel.find("test_gate", dir)
	t.ok(found == file, "the manifest entry model_lm_<id> names the file (%s)" % found)
	t.ok(LandmarkModel.find("india_gate", dir) == "", "a landmark with no model keeps its stand-in")
	var ranges := [[0.0, 350.0], [350.0, 900.0], [900.0, 1800.0], [1800.0, 6000.0]]
	var node := LandmarkModel.load_model(found, ranges, 0.1)
	t.ok(node != null, "the model loads")
	if node == null:
		return
	var levels := LandmarkModel.levels_of(node)
	t.ok(levels[0].size() == 1 and levels[1].size() == 1 and levels[2].size() == 1 and levels[3].size() == 1, "each level and the far silhouette found by name")
	var far: GeometryInstance3D = levels[3][0]
	var l0: GeometryInstance3D = levels[0][0]
	t.ok(is_equal_approx(l0.visibility_range_end, 350.0) and is_equal_approx(far.visibility_range_begin, 1800.0) and far.visibility_range_fade_mode == GeometryInstance3D.VISIBILITY_RANGE_FADE_SELF, "the levels get the stand-in's visibility ranges")
	t.ok(absf(LandmarkModel.height_of(node) - 42.0) < 0.5, "the built height is read off level 0 (%.2f)" % LandmarkModel.height_of(node))
	node.free()


## Every level of a landmark meets the next one with no distance where a part draws no level (P2-358): the reaches of
## the Red Fort's levels (589, 606, 518 and 489 m), whose level 0 ended 17 m before its level 1 began while each level
## took the reach of its own longest part.
func test_every_level_meets_the_next_with_one_reach() -> void:
	var Landmarks: GDScript = load("res://world/systems/landmarks.gd")
	var ranges := [[0.0, 350.0], [350.0, 900.0], [900.0, 1800.0], [1800.0, 6000.0]]
	var rows := []
	for widest: float in [588.8, 605.7, 518.4, 489.1]:
		var row := []
		for reach: float in [widest, 0.0]:
			var mi := MeshInstance3D.new()
			mi.set_meta("reach", reach)
			row.append(mi)
		rows.append(row)
	var reach: float = Landmarks.set_ranges(rows, ranges)
	t.ok(is_equal_approx(reach, 605.7), "one reach, the longest part's of any level (%.0f)" % reach)
	for lod in 3:
		for a: GeometryInstance3D in rows[lod]:
			for b: GeometryInstance3D in rows[lod + 1]:
				var ends := a.visibility_range_end - a.visibility_range_end_margin
				var starts := b.visibility_range_begin + b.visibility_range_begin_margin
				t.ok(ends >= starts - 0.01, "level %d draws to %.0f m and level %d from %.0f m: no gap" % [lod, ends, lod + 1, starts])
	for row: Array in rows:
		for mi: Node in row:
			mi.free()


## P2-433 (look-judge PD-01 2026-11-25, v25 to v27: from the top view "a plain red box ... no parapet, tanks or roof
## detail"): the Lal Mandir's roof is a terrace inside a parapet, never a slab at the parapet's top; it carries its
## fittings (the black tanks); and nothing above the terrace that faces the sky is a board, a plaque, a door or a jali
## (the part "screens"): no lettered or board surface on a roof face, at every near level.
func test_the_lal_mandir_roof_is_a_terrace_with_a_parapet_and_fittings() -> void:
	var lm: Dictionary = {}
	for c: Dictionary in cases():
		if c.id == "lal_mandir":
			lm = c
	var r := KitBuild.build(lm)
	var plan := 30.0 * 40.0
	for lod in 3:
		var terrace := 0.0
		var at_top := 0.0
		var dark := 0
		var sky_boards := 0
		var parts: Dictionary = r.levels[lod].parts
		for part: String in parts:
			for k: String in parts[part]:
				var a: Array = parts[part][k]
				var v: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
				var cols: PackedColorArray = a[Mesh.ARRAY_COLOR]
				var idx: PackedInt32Array = a[Mesh.ARRAY_INDEX]
				for i in range(0, idx.size(), 3):
					var p0 := v[idx[i]]
					var p1 := v[idx[i + 1]]
					var p2 := v[idx[i + 2]]
					var n := (p1 - p0).cross(p2 - p0)
					var area := n.length() * 0.5
					if area < 1e-6:
						continue
					var up := absf(n.normalized().y) > 0.9
					var y := (p0.y + p1.y + p2.y) / 3.0
					var col := cols[idx[i]]
					if y > 5.3 and col.is_equal_approx(TempleRoof.TANK):
						dark += 1
					if not up:
						continue
					# (P2-773) the temple's terrace at 9.95 m and its one storey wing's at 5.35 m
					if absf(y - 9.95) < 0.02 or absf(y - 5.35) < 0.02:
						terrace += area
					if absf(y - 10.6) < 0.02 or absf(y - 6.2) < 0.02:
						at_top += area
					if y > 9.9 and part == "screens":
						sky_boards += 1
		t.ok(terrace >= plan * 0.6, "lal_mandir level %d: the terraces at 9.95 m and 5.35 m cover %.0f m2 of the 1,200 m2 plan (60 percent at least)" % [lod, terrace])
		t.ok(at_top <= plan * 0.15, "lal_mandir level %d: at the parapet's top only the coping and the pedestals (%.0f m2, 15 percent at most), no slab" % [lod, at_top])
		t.ok(dark > 0, "lal_mandir level %d: the black roof tanks stand on the terrace (%d dark triangles over it)" % [lod, dark])
		t.ok(sky_boards == 0, "lal_mandir level %d: no board, plaque, door or jali faces the sky over the terrace (%d triangles)" % [lod, sky_boards])


## P2-433 round 2 (the critic on round 1, lm_jain_temple 6.31: light 5, "a dark maroon square at night, nothing on it
## lit"; wear 5.5, "one clean orange"; detail 6, "the parapet only aliased white dashes, no railing, dishes or tank
## stand"): the roof's lamps are lit by the look (part "roof_lamp", two lamps or more, a lit lens each), the spires are
## washed from floods on the terrace (part "shikhara") and every washed face has a fitting within 3 m, every fitting
## has its glare; the terrace carries marks darker and lighter than its wash at the near and middle levels (the damp
## band, the spouts, relaid bays, the sun's bleaching), and the coping is one band at least 0.4 m wide all round.
func test_the_lal_mandir_roof_is_lit_and_worn() -> void:
	var lm: Dictionary = {}
	for c: Dictionary in cases():
		if c.id == "lal_mandir":
			lm = c
	var r := KitBuild.build(lm)
	var lamps: Array = (r.get("lamps", {}) as Dictionary).get("roof_lamp", [])
	t.ok(lamps.size() >= 2, "lal_mandir: %d roof lamps for the look to light (2 at least)" % lamps.size())
	var l0: Dictionary = r.levels[0].parts
	t.ok(l0.has("roof_lamp") and (l0.roof_lamp as Dictionary).has("glow"), "lal_mandir: the roof lamps are drawn with a lit lens (part roof_lamp, glow)")
	t.ok((r.get("flood", {}) as Dictionary).has("shikhara") and l0.has("shikhara"), "lal_mandir: the spires are a part of their own, washed at night")
	var fittings: Array = r.get("fittings", [])
	t.ok(fittings.size() >= 5, "lal_mandir: %d lit fittings with glare (the floods and the lamps, 5 at least)" % fittings.size())
	var faces := FloodLight.faces(r)
	var far := 0.0
	for f: Array in faces:
		far = maxf(far, float(f[2]))
	t.ok(faces.size() >= 3 and far <= 3.0, "lal_mandir: %d washed faces, each with a fitting within %.1f m (3 at most)" % [faces.size(), far])
	var terrace := Color(TempleWear.TERRACE)
	for lod in 2:
		var darker := 0.0
		var lighter := 0.0
		var coping := 0.0
		for part: String in r.levels[lod].parts:
			for k: String in r.levels[lod].parts[part]:
				var a: Array = r.levels[lod].parts[part][k]
				var v: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
				var cols: PackedColorArray = a[Mesh.ARRAY_COLOR]
				var idx: PackedInt32Array = a[Mesh.ARRAY_INDEX]
				for i in range(0, idx.size(), 3):
					var p0 := v[idx[i]]
					var p1 := v[idx[i + 1]]
					var p2 := v[idx[i + 2]]
					var n := (p1 - p0).cross(p2 - p0)
					if n.length() < 1e-6 or absf(n.normalized().y) < 0.9:
						continue
					var area := n.length() * 0.5
					var y := (p0.y + p1.y + p2.y) / 3.0
					var col := (cols[idx[i]] + cols[idx[i + 1]] + cols[idx[i + 2]]) / 3.0
					if (y > 9.951 and y < 9.975) or (y > 5.351 and y < 5.375):
						if col.get_luminance() < terrace.get_luminance() * 0.85:
							darker += area
						elif col.get_luminance() > terrace.get_luminance() * 1.1:
							lighter += area
					if (absf(y - 10.6) < 0.01 or absf(y - 6.2) < 0.01) and col.is_equal_approx(TempleRoof.COPING):
						coping += area
		t.ok(darker >= 60.0, "lal_mandir level %d: %.0f m2 of the terrace marked darker than its wash (damp, spouts, bays; 60 at least)" % [lod, darker])
		# (the pale cores and mid rings of the sun's patches: their rims fade into the terrace and are not counted; P2-773:
		# the temple's terrace is now mostly the spires' plinths and floods, the open roof is the wing's, so 6 at least)
		t.ok(lighter >= 6.0, "lal_mandir level %d: %.0f m2 bleached lighter by the sun (6 at least)" % [lod, lighter])
		# the coping all round: 140 m of parapet at 0.45 m (P2-773: the temple's and its wing's together)
		t.ok(coping >= 140.0 * 0.4, "lal_mandir level %d: the coping is a band %.0f m2 (0.4 m all round at least)" % [lod, coping])


## P2-371: Gurdwara Sis Ganj Sahib (a signature) under its tier's triangle budget: level 0 at most 12,000 (the bake's
## lodSlots for a signature), the far levels each fewer than the one before; the counts printed for the task report.
func test_the_sis_ganj_levels_fit_the_signature_budget() -> void:
	var lm: Dictionary = {}
	for c: Dictionary in cases():
		if c.id == "sis_ganj":
			lm = c
	var r := KitBuild.build(lm)
	var tris := []
	for lv: Dictionary in r.levels:
		tris.append(int(lv.triangles))
	print("  sis_ganj triangles by level: %s, parts at level 0: %s" % [str(tris), str((r.levels[0].partTriangles as Dictionary))])
	t.ok(int(tris[0]) <= 12000, "level 0: %d triangles, 12,000 at most for a signature" % tris[0])
	t.ok(int(tris[1]) <= 1500, "level 1 (180 to 700 m): %d triangles, 1,500 at most for a signature" % tris[1])
	t.ok((r.get("colliders", []) as Array).size() >= 4, "level 0 has the body, the steps and the fountain's plinth as colliders")


## P2-374: the gurudwara is lit at night from its own fittings only (respect rule; night_p1 2024-03-12): two uplights by
## each of the three big domes on the terrace and two inside the memorial's enclosure, each drawn (the part "lamp" at
## level 0, the one the look lights, landmarks.gd LIT), each aimed up at what it lights and within its reach.
func test_the_sis_ganj_lamps_are_its_own_fittings() -> void:
	var lm: Dictionary = {}
	for c: Dictionary in cases():
		if c.id == "sis_ganj":
			lm = c
	var r := KitBuild.build(lm)
	var lamps: Array = (r.get("lamps", {}) as Dictionary).get("lamp", [])
	t.ok(lamps.size() == 8, "8 lamps: 6 by the domes and 2 in the memorial (%d)" % lamps.size())
	t.ok((r.levels[0].parts as Dictionary).has("lamp"), "level 0 draws the fittings in the part the look lights")
	t.ok(not (r.levels[1].parts as Dictionary).has("lamp"), "no fitting past level 0")
	t.ok(Landmarks.LIT.has("lamp"), "the part \"lamp\" is one the look lights (landmarks.gd LIT)")
	var up := 0
	for l: Dictionary in lamps:
		var p: Vector3 = l.p
		var at: Vector3 = l.at
		if at.y > p.y + 1.5 and p.distance_to(at) < float(l.range) * 0.8:
			up += 1
	t.ok(up == lamps.size(), "every lamp aims up at what it lights, within its reach (%d of %d)" % [up, lamps.size()])


## P2-773 (punch rows 11, 17, 20, 27: "a long red arcaded block, the spires behind it"): the baked Lal Mandir builds on
## its own footprint (north up: its entrance on the Chowk to the north, -Z), the temple proper two storeys behind that
## entrance and a one storey wing behind it toward the south, three spires over the temple that the road front sees
## apart (their spread across the road's line of sight over 8 m), and its level 0 plan within 2 m of the footprint (the
## gate's steps); the triangles of each level printed for the report.
func test_the_lal_mandir_stands_on_its_footprint_with_spires_over_a_low_wing() -> void:
	var lm: Dictionary = {}
	var txt := FileAccess.get_file_as_string("res://world/tiles/landmarks.json")
	var doc: Variant = JSON.parse_string(txt)
	if doc is Dictionary:
		for l: Dictionary in doc.landmarks:
			if str(l.id) == "sri_digambar_lal_jain_temple_way_265824666":
				lm = l
	t.ok(not lm.is_empty(), "the Lal Mandir is in the baked landmark file")
	if lm.is_empty():
		return
	t.ok(absf(float(lm.pos[0]) - 1274.1) < 1.0 and absf(float(lm.pos[2]) + 4280.8) < 1.0, "the Lal Mandir stands at its baked place (%.1f, %.1f)" % [lm.pos[0], lm.pos[2]])
	var fp: Array = lm.kit.footprint
	var lo := Vector2(INF, INF)
	var hi := Vector2(-INF, -INF)
	for p: Array in fp:
		lo = Vector2(minf(lo.x, float(p[0])), minf(lo.y, float(p[1])))
		hi = Vector2(maxf(hi.x, float(p[0])), maxf(hi.y, float(p[1])))
	var r := KitBuild.build(lm)
	var blo := Vector2(INF, INF)
	var bhi := Vector2(-INF, -INF)
	var wing_top := 0.0
	var south_top := -INF
	for part: String in r.levels[0].parts:
		for k: String in r.levels[0].parts[part]:
			for v: Vector3 in (r.levels[0].parts[part][k] as Array)[Mesh.ARRAY_VERTEX]:
				if v.y < 1.0:
					blo = Vector2(minf(blo.x, v.x), minf(blo.y, v.z))
					bhi = Vector2(maxf(bhi.x, v.x), maxf(bhi.y, v.z))
				if v.z > hi.y - 1.5 and part == "temple":
					south_top = maxf(south_top, v.y)
	t.ok(blo.x > lo.x - 2.0 and blo.y > lo.y - 2.0 and bhi.x < hi.x + 2.0 and bhi.y < hi.y + 2.0, "level 0 plan (%.1f, %.1f) to (%.1f, %.1f) within 2 m of the footprint (%.1f, %.1f) to (%.1f, %.1f)" % [blo.x, blo.y, bhi.x, bhi.y, lo.x, lo.y, hi.x, hi.y])
	t.ok(south_top < 7.0, "the south wing is one storey: its south wall's top %.2f m (under 7)" % south_top)
	t.ok(float(r.heightM) > 24.0, "the spires rise to %.1f m" % r.heightM)
	var tris := []
	for lv: Dictionary in r.levels:
		tris.append(int(lv.triangles))
	print("  lal_mandir triangles by level: %s" % [tris])
	# the spires: three, all over the north (entrance) half, spread across the road's view (east to west sight lines)
	var spots: Array = []
	for part: String in r.levels[0].parts:
		if part != "shikhara":
			continue
		for k: String in r.levels[0].parts[part]:
			for v: Vector3 in (r.levels[0].parts[part][k] as Array)[Mesh.ARRAY_VERTEX]:
				if v.y > 18.0:
					spots.append(v)
	var zlo := INF
	var zhi := -INF
	for v: Vector3 in spots:
		zlo = minf(zlo, v.z)
		zhi = maxf(zhi, v.z)
	t.ok(not spots.is_empty() and zhi - zlo > 8.0 and zhi < (lo.y + hi.y) * 0.5 + 2.0, "the tall spires stand apart along the road front (%.1f m of spread over 18 m) over the temple's north half (to z %.1f)" % [zhi - zlo, zhi])
	wing_top = south_top
