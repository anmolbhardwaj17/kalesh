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


## (P2-1063) attach shows a group on a node, dispose hides the node in the pool and hands its MultiMesh to a worker,
## the next groups reuse the pooled nodes: no node is made or freed once the pool holds one; release frees the pool
func test_pool_reuses_nodes() -> void:
	var lib := Library.new(false)
	var laid := Recipe.lay([_rec(1), _rec(2)], ["K1", "K2", "K3"], {"K2": _row(), "K3": _row()}, Recipe.kit_types(), {}, 1)
	var root := Node3D.new()
	tree.root.add_child(root)
	var sys := MassPieces.new(root, null)
	var tile := {"key": Vector2i(3, 4), "origin": Vector3(750.0, 0.0, 1000.0)}
	var groups := MassPieces.build(laid.groups, lib, {})
	var part := {"groups": groups, "nodes": [], "at": 0, "kits": [], "stats": {}, "n": 0, "ensured": true}
	while not sys.attach(tile, part):
		pass
	var made: int = sys.made_nodes
	t.ok(made == groups.size() and root.get_child_count() == made, "one node a group (%d)" % made)
	var first := root.get_child(0) as MultiMeshInstance3D
	t.ok(first.multimesh != null and first.multimesh.instance_count > 0 and first.visible and first.position == tile.origin, "a node draws its group at the tile")
	while not sys.dispose(tile, part):
		pass
	t.ok(sys._pool.size() == made and root.get_child_count() == made and not first.visible and first.multimesh == null and not first.has_meta("module"), "dispose hides every node in the pool, none freed")
	var again := {"groups": MassPieces.build(laid.groups, lib, {}), "nodes": [], "at": 0, "kits": [], "stats": {}, "n": 0, "ensured": true}
	while not sys.attach(tile, again):
		pass
	t.ok(int(sys.made_nodes) == made and int(sys.reused) == made and sys._pool.is_empty() and root.get_child_count() == made, "the next groups reuse every pooled node (%d reused)" % int(sys.reused))
	t.ok((sys.steps.dispose as Array)[0] == made, "one dispose step a node (%d)" % int((sys.steps.dispose as Array)[0]))
	while not sys.dispose(tile, again):
		pass
	sys.release()
	t.ok(root.get_children().all(func(n: Node) -> bool: return n.is_queued_for_deletion()) and sys._pool.is_empty() and sys._dead_count() == 0, "release frees the pool and drops the dead MultiMeshes")
	root.free()


func test_game_rows_follow_families_json() -> void:
	var rows := Recipe.load_rows()
	t.ok(rows.size() == 9, "nine family rows in game/data/kit_families.json (got %d)" % rows.size())
	var types := Recipe.kit_types()
	for fam: String in rows:
		var row: Dictionary = rows[fam]
		t.ok((row.stand_in as Array).all(func(k: String) -> bool: return types.has(k)), "%s: every stand-in kit is an area kit" % fam)
		t.ok((row.pieces as Dictionary).size() == 8, "%s: eight piece slots" % fam)
	t.ok(Recipe.load_rows("res://data/no_such_rows.json").is_empty(), "no rows file: no rows")


## Two 10 by 8 m masses: A at x 0 to 10, B beside it from x `gap` + 10, both from z 0 to 8, B's roof at `b_top`.
func _pair(gap: float, b_top: float) -> Array:
	var a := [1, 0.0, 14.9, 0.45, 0.0, 8.0, 10.0, 8.0, 10.0, 0.0, 0.0, 0.0]
	var x0 := 10.0 + gap
	var b := [1, 0.0, b_top, 0.45, x0, 8.0, x0 + 10.0, 8.0, x0 + 10.0, 0.0, x0, 0.0]
	return [a, b]


func _side_bays(list: Array, own: int) -> Array:
	var r2 := _row()
	r2["back"] = true
	var blk := Recipe.blocks(list)
	var count := {}
	var b := Recipe.bays(list[own], "K2", r2, 1, blk, own, count)
	# A's east face is edge 1 (corners 1 to 2, at x 10)
	return [b.filter(func(x: Dictionary) -> bool: return absf(float((x.o as Vector3).x) - 10.0) < 0.01), int(count.get("blocked", 0))]


func test_a_party_wall_lays_no_pieces() -> void:
	var touching := _side_bays(_pair(0.0, 14.9), 0)
	t.ok((touching[0] as Array).is_empty() and int(touching[1]) > 0, "a wall against a neighbour as tall lays nothing (%d bays, %d blocked)" % [(touching[0] as Array).size(), touching[1]])
	var overlap := _side_bays(_pair(-2.0, 14.9), 0)
	t.ok((overlap[0] as Array).is_empty(), "a wall standing 2 m inside a neighbour lays nothing")
	var tight := _side_bays(_pair(0.8, 14.9), 0)
	t.ok((tight[0] as Array).is_empty(), "a wall 0.8 m from a neighbour (pieces would poke into it) lays nothing")
	var lane := _side_bays(_pair(5.0, 14.9), 0)
	t.ok((lane[0] as Array).size() == 3 * 5 and int(lane[1]) == 0, "a wall across a 5 m lane lays every bay (%d)" % (lane[0] as Array).size())
	var low := _side_bays(_pair(0.0, 4.2), 0)
	var floors := {}
	for x: Dictionary in low[0]:
		floors[int(x.floor)] = true
	t.ok(not floors.has(0) and floors.has(1) and floors.has(4), "over a lower neighbour's roof (4.2 m, the first upper floor at 4.3) the upper floors lay, the ground floor not: %s" % [floors.keys()])


func test_neighbour_tile_rings_block_too() -> void:
	# B in the next tile east, its ring moved into this tile's metres by mass_pieces.gd neighbours(): height unknown
	var a: Array = _pair(0.0, 14.9)[0]
	var count := {}
	var blk := Recipe.blocks([a], [[10.0, 8.0, 20.0, 8.0, 20.0, 0.0, 10.0, 0.0]])
	var r2 := _row()
	var b := Recipe.bays(a, "K2", r2, 1, blk, 0, count)
	var east := b.filter(func(x: Dictionary) -> bool: return absf(float((x.o as Vector3).x) - 10.0) < 0.01)
	t.ok(east.is_empty() and int(count.blocked) == 15, "a neighbour tile's mass blocks every floor (%d blocked)" % int(count.blocked))
	var border := MassPieces.border_rings([[0, 0.0, 9.0, 0.4, 248.0, 10.0, 249.5, 10.0, 249.5, 2.0, 248.0, 2.0], [0, 0.0, 9.0, 0.4, 100.0, 100.0, 110.0, 100.0, 110.0, 90.0, 100.0, 90.0]])
	t.ok(border.size() == 1, "only masses within 3 m of the tile's edges are border rings")


## Over the baked frame masses (game/world/tiles_frame/masses/, gitignored: skipped without them): every bay laid stands
## clear of every other mass (its wall and REACH_M in front, under that mass's roof; the neighbour tiles' border rings at
## any height). Every 6th tile, or all 942 with KIT_RECIPE_ALL=1. Prints the counts; the target is 0 laid bays inside.
func test_no_laid_bay_stands_in_another_mass() -> void:
	var dir := "res://world/tiles_frame/masses/"
	if not FileAccess.file_exists(dir + "index.json"):
		t.ok(true, "no frame masses here: skipped")
		return
	var idx: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(dir + "index.json"))
	var rows := Recipe.load_rows()
	var ids: Array = (idx.tiles as Dictionary).keys()
	ids.sort()
	var stride := 1 if OS.get_environment("KIT_RECIPE_ALL") == "1" else 6
	var st := {"tiles": 0, "masses": 0, "laid": 0, "blocked": 0, "inside": 0, "unchecked": 0}
	for ti in range(0, ids.size(), stride):
		var tid: String = ids[ti]
		var key := Vector2i(int(tid.get_slice("_", 0)), int(tid.get_slice("_", 1)))
		var rec: Variant = JSON.parse_string(FileAccess.get_file_as_string(dir + tid + ".json"))
		var list: Array = (rec as Dictionary).get("m", [])
		var extra := MassPieces.neighbours(key, idx.tiles)
		var blk := Recipe.blocks(list, extra)
		st.tiles += 1
		for mi in list.size():
			var m: Array = list[mi]
			var fam := str(idx.families[int(m[0])])
			var count := {}
			var bl := Recipe.bays(m, fam, rows.get(fam, {}), mi, blk, mi, count)
			st.masses += 1
			st.blocked += int(count.get("blocked", 0))
			for b: Dictionary in bl:
				st.laid += 1
				var o: Vector3 = b.o
				var x3: Vector3 = b.x
				var z3: Vector3 = b.z
				var w := x3.length() * Recipe.MODULE_W
				var along := Vector2(x3.x, x3.z).normalized()
				# the check: every ring the grid lists near each sample point, by its own inside test and roof
				for p: Vector2 in Recipe.samples(Vector2(o.x, o.z), along, Vector2(z3.x, z3.z), w):
					var hit := false
					for i: int in (blk.cells as Dictionary).get(Vector2i(floori(p.x / Recipe.GRID_M), floori(p.y / Recipe.GRID_M)), []):
						if i != mi and o.y < float(blk.y1[i]) - 0.05 and Recipe.inside(blk.rings[i], p):
							hit = true
					if hit:
						st.inside += 1
						break
	print("kit recipe clearance over %d frame tiles (stride %d): %d masses, %d bays laid, %d left out in another mass, %d laid bays inside another mass" % [st.tiles, stride, st.masses, st.laid, st.blocked, st.inside])
	t.ok(st.tiles > 100 and st.laid > 0, "a large sample of the frame tiles was laid (%d tiles)" % st.tiles)
	t.ok(st.inside == 0, "no laid bay stands in another mass (%d)" % st.inside)
