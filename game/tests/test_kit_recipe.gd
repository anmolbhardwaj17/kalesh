## The map scale kit recipe (P2-959, game/world/kits/kit_recipe.gd): a mass's bays by its zone family, the stand-in
## code kits for a blockout family, the Blender piece for a made family's slot once its model is in, the one row swap,
## the module frame (x along the wall, y up, z out, right handed, the foot on the wall), the shares of the front's
## ground floor and the game's kit rows (game/data/kit_families.json) in step with families.json.
extends RefCounted

const Recipe := preload("res://world/kits/kit_recipe.gd")
const MassPieces := preload("res://world/systems/mass_pieces.gd")
const Library := preload("res://world/kits/module_library.gd")

var t
var tree: SceneTree


func _row(state := "blockout") -> Dictionary:
	return {"state": state, "asset_set": "k2_test" if state == "made" else null, "stand_in": ["bazaar", "office"],
		"storey_m": 3.2, "ground_storey_m": 4.0, "parapet_m": 1.0,
		"pieces": {"gf_shop": "k2_shop_front", "gf_plain": "k2_ground_plain", "up_window": "k2_window_bay",
			"up_balcony": "k2_balcony_bay", "corner": "k2_corner", "parapet": "k2_parapet", "roof_room": "k2_roof_room",
			"entry": "k2_stair_door"},
		"walls": [["#e8dcc0", 0.6], ["#8a4a3a", 0.4]]}


## A 12 by 8 m mass turned 30 degrees, foot at 0 (ground 0.3), three upper floors: 0.3 + 4 + 3 x 3.2 + 1 = 14.9.
func _rec(fam := 1) -> Array:
	var a := deg_to_rad(30.0)
	var u := Vector2(cos(a), sin(a))
	var w := Vector2(-sin(a), cos(a))
	var o := Vector2(20.0, 30.0)
	var c: Array[Vector2] = [o, o + u * 12.0, o + u * 12.0 + w * 8.0, o + w * 8.0]
	return [fam, 0.0, 14.9, 0.45, c[0].x, c[0].y, c[1].x, c[1].y, c[2].x, c[2].y, c[3].x, c[3].y]


func test_bays_cover_every_edge_floor_and_parapet() -> void:
	var b := Recipe.bays(_rec(), "K2", _row(), 5)
	# edges 12, 8, (12 back, left plain), 8 m: round(L / 3.2) bays = 4, 3 (2.5 rounds up), 3 = 10 bays a floor; 5 rows
	t.ok(b.size() == 10 * 5, "10 bays on each of 5 rows (got %d)" % b.size())
	var r2 := _row()
	r2["back"] = true
	t.ok(Recipe.bays(_rec(), "K2", r2, 5).size() == 14 * 5, "a row with back: true lays the back's 4 bays too")
	var by_edge := {}
	var floors := {}
	for x: Dictionary in b:
		by_edge[x.edge] = int(by_edge.get(x.edge, 0)) + 1
		floors[x.floor] = true
	t.ok(by_edge.size() == 3 and not by_edge.has(2), "the front and both sides take bays, the back keeps its plain wall: %s" % [by_edge])
	t.ok(floors.size() == 5, "ground, three upper floors and the parapet: %s" % [floors.keys()])
	var par := b.filter(func(x: Dictionary) -> bool: return x.slot == "parapet")
	t.ok(par.size() == 10 and absf(float((par[0].o as Vector3).y) - 13.9) < 0.01, "the parapet row stands on the roof's wall top 13.9")
	var up := b.filter(func(x: Dictionary) -> bool: return int(x.floor) == 1)
	t.ok(absf(float((up[0].o as Vector3).y) - 4.3) < 0.01 and absf(float((up[0].y as Vector3).y) - 1.0) < 0.01, "the first upper storey starts over the 4 m ground storey at 3.2 m (scale 1)")


func test_module_frame_is_right_handed_and_faces_out() -> void:
	var m := _rec()
	var c := Vector3(0, 0, 0)
	for k in 4:
		c += Vector3(float(m[4 + 2 * k]), 0.0, float(m[5 + 2 * k])) * 0.25
	for x: Dictionary in Recipe.bays(m, "K2", _row(), 5):
		var xa: Vector3 = x.x
		var ya: Vector3 = x.y
		var za: Vector3 = x.z
		var o: Vector3 = x.o
		if xa.normalized().cross(ya.normalized()).dot(za) < 0.99:
			t.ok(false, "x cross y is z (right handed, never mirrored) at edge %d" % int(x.edge))
			return
		if za.dot(Vector3(o.x - c.x, 0.0, o.z - c.z)) <= 0.0:
			t.ok(false, "z points out of the mass at edge %d" % int(x.edge))
			return
	t.ok(true, "every bay's frame is right handed, z out of the wall")
	# the bays of an edge tile it: their widths add up to the edge
	var front := Recipe.bays(m, "K2", _row(), 5).filter(func(x: Dictionary) -> bool: return int(x.edge) == 0 and int(x.floor) == 0)
	var sum := 0.0
	for x: Dictionary in front:
		sum += (x.x as Vector3).length() * Recipe.MODULE_W
	t.ok(absf(sum - 12.0) < 0.01, "the front's bays span its 12 m (got %.2f)" % sum)


func test_front_ground_floor_takes_shops_and_a_door() -> void:
	var shops := 0
	var doors := 0
	var plain := 0
	for seed in 40:
		for x: Dictionary in Recipe.bays(_rec(), "K1", _row(), seed):
			if int(x.floor) != 0:
				continue
			if int(x.edge) != 0:
				t.ok(x.slot == "gf_plain", "a side or back ground bay is plain")
				continue
			match str(x.slot):
				"gf_shop": shops += 1
				"entry": doors += 1
				"gf_plain": plain += 1
	t.ok(doors == 40, "one stair door on each front of 3 or more bays (%d)" % doors)
	t.ok(shops > 4 * plain, "K1 fronts are shops (%d shops, %d plain)" % [shops, plain])
	var k5 := Recipe.bays(_rec(5), "K5", _row(), 3).filter(func(x: Dictionary) -> bool: return x.slot == "gf_shop")
	t.ok(k5.is_empty(), "a K5 compound has no shop bay")


func test_blockout_family_lays_stand_in_modules() -> void:
	var types := Recipe.kit_types()
	t.ok(types.get("bazaar") == "bazaar_block" and types.get("office") == "office_slab", "stand-in kits map to their first building type: %s" % [types])
	var src := Recipe.source(_row(), "up_window", "bazaar", types, {})
	t.ok(src == "module:bazaar_block.up_window", "a blockout window is the stand-in kit's module (got %s)" % src)
	t.ok(Recipe.source(_row(), "entry", "office", types, {}) == "module:office_slab.gf_door", "the entry is the kit's door module")
	t.ok(Recipe.source(_row(), "corner", "office", types, {}) == "", "a slot the stand-in has no part for lays nothing")
	# a made row still lays the stand-in for a piece whose model is not in yet
	t.ok(Recipe.source(_row("made"), "gf_shop", "bazaar", types, {"k2_window_bay": true}) == "module:bazaar_block.gf_shop", "a made kit's missing piece keeps the stand-in")
	# one stand-in kit per mass, from the row's list, stable by the seed
	var kits := {}
	for seed in 50:
		kits[Recipe.stand_kit(_row(), seed)] = true
		t.ok(Recipe.stand_kit(_row(), seed) == Recipe.stand_kit(_row(), seed), "the pick is stable")
	t.ok(kits.size() == 2, "both stand-in kits are used over 50 masses: %s" % [kits.keys()])


func test_swapping_one_row_lays_the_blender_piece() -> void:
	var types := Recipe.kit_types()
	var fams := ["K1", "K2", "K3", "K4", "K5", "K6", "K7", "K8", "K9"]
	var list := [_rec(1), _rec(0)]
	var rows := {"K1": _row(), "K2": _row()}
	var before := Recipe.lay(list, fams, rows, types, {"k2_window_bay": true}, 3)
	t.ok(not (before.groups as Dictionary).has("piece:k2_window_bay"), "blockout K2: no Blender piece even with its model in")
	rows["K2"] = _row("made")
	var after := Recipe.lay(list, fams, rows, types, {"k2_window_bay": true}, 3)
	var n := int((after.stats.bySource as Dictionary).get("piece:k2_window_bay", 0))
	t.ok(n > 0, "made K2: its windows are the Blender piece (%d bays)" % n)
	# only the K2 mass changed: the K1 mass's bays are the same in both
	var k1_before := 0
	var k1_after := 0
	for s: String in before.stats.bySource:
		if s.begins_with("module:"):
			k1_before += int(before.stats.bySource[s])
	for s: String in after.stats.bySource:
		if s.begins_with("module:"):
			k1_after += int(after.stats.bySource[s])
	t.ok(k1_before - k1_after == n, "the swap moved exactly the K2 window bays (%d) to the piece" % n)
	t.ok(int(after.stats.byFamily.get("K1", 0)) == 1 and int(after.stats.byFamily.get("K2", 0)) == 1, "one mass per family laid")


func test_lay_groups_build_multimeshes_by_source_and_cell() -> void:
	var lib := Library.new(false)
	var laid := Recipe.lay([_rec(1), _rec(2)], ["K1", "K2", "K3"], {"K2": _row(), "K3": _row()}, Recipe.kit_types(), {}, 1)
	var groups := MassPieces.build(laid.groups, lib, {})
	t.ok(not groups.is_empty(), "the laid bays build MultiMeshes")
	var count := 0
	for g: Dictionary in groups:
		count += int(g.count)
		var mm: MultiMesh = g.mm
		t.ok(mm.instance_count == int(g.count) and mm.use_custom_data, "a group's MultiMesh holds its bays with custom data")
	t.ok(count == int(laid.stats.bays), "every laid bay is an instance (%d of %d)" % [count, int(laid.stats.bays)])
	t.ok(int(laid.stats.unlaid) == 0, "a blockout family leaves no bay without a source")


func test_game_rows_follow_families_json() -> void:
	var rows := Recipe.load_rows()
	t.ok(rows.size() == 9, "nine family rows in game/data/kit_families.json (got %d)" % rows.size())
	var types := Recipe.kit_types()
	for fam: String in rows:
		var row: Dictionary = rows[fam]
		t.ok((row.stand_in as Array).all(func(k: String) -> bool: return types.has(k)), "%s: every stand-in kit is an area kit" % fam)
		t.ok((row.pieces as Dictionary).size() == 8, "%s: eight piece slots" % fam)
	t.ok(Recipe.load_rows("res://data/no_such_rows.json").is_empty(), "no rows file: no rows")
