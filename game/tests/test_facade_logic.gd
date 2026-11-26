## P2-434: the facade logic of the building kit (game/world/kits/facade_logic.gd). Look judge PD-01 2026-11-25: an
## outside stair climbed across a door and through a shop's awning, boards hung to the ninth floor, a clinic blade over a
## sari shop, the same board twice in a row. The pick rides on the room code; a stair clears doors, openings and
## awnings; on the golden street's tiles no kept stair stands by one, no upper board is above the second floor or over
## no shop, every blade over a shop names its trade, and no board text stands twice within the twin range on one front.
extends RefCounted

const Facade := preload("res://world/kits/facade_logic.gd")
const Rooms := preload("res://world/kits/interior_rooms.gd")
const Buildings := preload("res://world/systems/buildings.gd")
const BoardTrades := preload("res://world/kits/board_trades.gd")
const TileReader := preload("res://world/streaming/tile_reader.gd")
## the golden street ring (PD-01, the Chowk) and the test tiles
const TILES := ["res://world/tiles/2_-19.ktl", "res://world/tiles/2_-20.ktl", "res://world/tiles/3_-19.ktl", "res://world/tiles/3_-20.ktl",
	"res://world/test_tiles/-3_-6.ktl", "res://world/test_tiles/8_-5.ktl"]

var t
var tree: SceneTree


func test_the_pick_rides_on_the_room_code() -> void:
	for code in [0, 2, 13, Rooms.DARK, -1]:
		for k in [0, 5, 17]:
			var c := Rooms.with_pick(code, k)
			var a := Rooms.encode(0.41, c)
			var d: Array = Rooms.decode(a)
			t.ok(int(d[1]) == code and Rooms.pick_of(a) == k and absf(float(d[0]) - 0.41) < 1e-3 and not Rooms.is_folded(a),
				"room %d with pick %d decodes to its room, pick and wear (%s, %d)" % [code, k, d, Rooms.pick_of(a)])
		var f := Rooms.encode(0.2, Rooms.with_pick(code + Rooms.FOLD, 3)) if code >= 0 else 0.0
		if code >= 0:
			t.ok(Rooms.is_folded(f) and int(Rooms.decode(f)[1]) == code and Rooms.pick_of(f) == 3, "a folded room %d keeps its fold under a pick" % code)
		t.ok(Rooms.pick_of(Rooms.encode(0.3, code)) == -1, "room %d with no pick reads no pick" % code)


func _bay(part: String, x: float, y: float, kit := "gali", sy := 1.0) -> Dictionary:
	return {"key": 0, "kit": kit, "part": part, "o": Vector3(x, y, 0.0), "n": Vector2(0, 1), "ax": Vector3(1, 0, 0), "sy": sy}


func test_a_stair_clears_doors_openings_and_awnings() -> void:
	# the stair of floor 1 (its origin on the first floor, 3.2 m up) over each ground floor bay (bays 3 m wide)
	var st := _bay("up_blank", 0.0, 3.2)
	var cases := {"gf_door": false, "gf_shop": false, "gf_gate": false, "gf_plain": true}
	for part: String in cases:
		var g := Facade.Stairs.stair_gap(st, [_bay(part, 0.0, 0.0)])
		t.ok((float(g[0]) >= Facade.Stairs.STAIR_CLEAR_M) == bool(cases[part]), "a stair over a gali %s: gap %.2f m to its %s (clear: %s)" % [part, g[0], g[1], cases[part]])
	# the hardware kit's shop has an awning: the stair beside it (a plain bay of its own) clears it
	var g2 := Facade.Stairs.stair_gap(st, [_bay("gf_plain", 0.0, 0.0, "hardware"), _bay("gf_shop", -3.0, 0.0, "hardware"), _bay("gf_door", 3.0, 0.0, "hardware")])
	t.ok(float(g2[0]) >= Facade.Stairs.STAIR_CLEAR_M, "a stair over a plain bay clears the awning and door of the bays beside it (%.2f m to %s)" % [g2[0], g2[1]])
	var g3 := Facade.Stairs.stair_gap(st, [_bay("gf_shop", 0.0, 0.0, "hardware")])
	t.ok(float(g3[0]) < Facade.Stairs.STAIR_CLEAR_M, "a stair over a hardware shop runs into its opening or awning (%.2f m to %s)" % [g3[0], g3[1]])


## A wall of bays: one column a bay (3 m apart along x), a ground floor bay of `parts[i]` and a blank first floor bay;
## the columns of facade_logic.gd _columns.
func _wall(parts: Array, kit := "gali") -> Dictionary:
	var bays := []
	for i in parts.size():
		var g := _bay(str(parts[i]), 3.0 * i, 0.0, kit, 3.4 / 3.2)
		g.key = i * 2
		g["c"] = 7
		var u := _bay("up_blank", 3.0 * i, 3.4, kit, 3.1 / 3.2)
		u.key = i * 2 + 1
		u["c"] = 7
		bays.append(g)
		bays.append(u)
	return Facade._columns(bays)


func test_a_stair_by_a_door_moves_to_a_clear_bay() -> void:
	# the hash puts a stair over the door (bay 2): it moves to the nearest bay whose stair clears (bay 4 or 0: the
	# plain bays beside the door and the shop are too close), not beside another stair
	var cols := _wall(["gf_plain", "gf_shop", "gf_door", "gf_plain", "gf_plain", "gf_plain", "gf_plain"])
	var at_x := {}
	for col: Dictionary in cols.list:
		at_x[roundi(float(col.bays[0].o.x))] = col
	var hashed := func(col: Dictionary) -> int: return 1 if roundi(float(col.bays[0].o.x)) == 6 else 0
	var stats := {}
	var st := Facade.Stairs.plan(cols, hashed, stats)
	var to := -1
	for k: Vector4i in st.at:
		to = roundi(float(cols.by[k].bays[0].o.x))
	t.ok(int(stats.stairMoved) == 1 and int(stats.stairDropped) == 0 and to == 9, "the stair over the door moved to the plain bay beside it at 9 m (%s, stats %s)" % [to, stats])
	t.ok(st.add.size() == 1 and st.add.has(7), "its blank bay takes the stair (%s)" % [st.add])
	# its first flight reaches the ground: the ground floor 3.4 m, the floor it climbs from 3.1 m
	t.ok(st.stretch.has(7) and absf(float(st.stretch[7]) - 3.4 / 3.2) < 0.01, "the first flight is drawn down to the ground (%s)" % [st.stretch])
	# a wall with no clear bay drops it and says so
	var stats2 := {}
	var cols2 := _wall(["gf_shop", "gf_door", "gf_shop"])
	var st2 := Facade.Stairs.plan(cols2, func(col: Dictionary) -> int: return 1 if roundi(float(col.bays[0].o.x)) == 3 else 0, stats2)
	t.ok(st2.at.is_empty() and int(stats2.stairDropped) == 1, "a wall of shops and a door drops the stair (%s)" % [stats2])
	# a stair already clear stays where the hash put it
	var stats3 := {}
	var st3 := Facade.Stairs.plan(cols, func(col: Dictionary) -> int: return 1 if roundi(float(col.bays[0].o.x)) == 15 else 0, stats3)
	t.ok(int(stats3.stairKept) == 1 and st3.add.is_empty(), "a clear stair stays (%s)" % [stats3])


func test_the_golden_street_facades_keep_the_rules() -> void:
	var lib: RefCounted = Buildings.library()
	var bt: BoardTrades = lib.boards
	var stats := {}
	var kept_stairs := 0
	var moved_stairs := 0
	var bad_stairs := 0
	var upper_bad := 0
	var blade_bad := 0
	var twins := 0
	var picked := 0
	var plan_ms := 0.0
	for path: String in TILES + ["res://world/tiles/4_-17.ktl"]:
		var tile := TileReader.read(path)
		if not tile.ok:
			continue
		var rooms := Buildings.room_codes(tile, lib)
		var t0 := Time.get_ticks_usec()
		var plan := Facade.plan(tile, lib, rooms)
		var ms := float(Time.get_ticks_usec() - t0) / 1000.0
		plan_ms = maxf(plan_ms, ms)
		for k: String in plan.stats:
			stats[k] = int(stats.get(k, 0)) + int(plan.stats[k])
		var bays := Facade._bays(tile, lib)
		var cols := Facade._columns(bays)
		var by_key := {}
		for b: Dictionary in bays:
			by_key[b.key] = b
		var col_of := {}
		for col: Dictionary in cols.list:
			for b: Dictionary in col.bays:
				col_of[b.key] = col
		var grid := {}
		for col: Dictionary in cols.list:
			var gpart: String = str(col.ground.part) if not (col.ground as Dictionary).is_empty() else ""
			for b: Dictionary in col.bays:
				for spec: Dictionary in Facade.specs(lib, b.kit, b.part):
					if spec.spill != "" or not Facade.on(spec, b.o.x, b.o.z, b.o.y):
						continue
					var pid := "%s.%s" % [b.kit, spec.piece]
					if (plan.drop.get(pid, {}) as Dictionary).has(b.key):
						continue
					if spec.piece == "stair" and int(b.rank) == 1:
						kept_stairs += 1
						if not Facade.stair_clear(col, cols):
							bad_stairs += 1
					if spec.piece in Facade.UPPER_SIGNS and not (plan.swap as Dictionary).has(b.key) and (int(b.rank) > Facade.TOP_SIGN_FLOOR or not Facade.upper_ok(spec.piece, gpart)):
						upper_bad += 1
			# (round 2) the stairs moved to this column
			for b: Dictionary in col.bays:
				if int(b.rank) == 1 and (plan.add.get("%s.stair" % b.kit, {}) as Dictionary).has(b.key):
					kept_stairs += 1
					moved_stairs += 1
					if not Facade.stair_clear(col, cols):
						bad_stairs += 1
		# every picked board: its text, the trade rule, and no twin near on a front facing its way
		for pid: String in plan.pick:
			var piece := pid.get_slice(".", 1)
			var kit := pid.get_slice(".", 0)
			if piece in Facade.NO_SHOP_PIECES:
				# a seed for the boards of a wall with no shop: each face a NO_SHOP cell, none twice near
				for wk: int in plan.pick[pid]:
					var b0: Dictionary = by_key[wk]
					for ft: String in Facade.wall_faces(bt, kit, piece, int(plan.pick[pid][wk])):
						if ft == "":
							continue
						if Facade.twin_near(ft, b0.o, b0.n, grid):
							twins += 1
						Facade.twin_add(grid, ft, b0.o, b0.n, -5)
				continue
			for key: int in plan.pick[pid]:
				var b: Dictionary = by_key[key]
				var room := int(rooms.get(key, -1))
				var cand := Facade.candidates(bt, kit, piece, b.part, room)
				var k := int(plan.pick[pid][key])
				var text := ""
				for c: Array in cand:
					if int(c[0]) == k:
						text = str(c[1])
				if text == "":
					blade_bad += 1
					continue
				if piece == "blade" and b.part != "gf_door":
					var res := bt.cells_for(kit, BoardTrades.BLADE, room)
					if str(bt.cells[kit]["small"][int(res[1][k])]) != Rooms.ROOMS[room]:
						blade_bad += 1
				if Facade.twin_near(text, b.o, b.n, grid, key):
					twins += 1
				Facade.twin_add(grid, text, b.o, b.n, key)
				picked += 1
	print("    facade plan (slowest tile %.0f ms on a worker) on %d tiles: %s; stairs kept %d, by a door or awning %d; upper boards off the rule %d; boards picked %d, twins %d, blades off their trade %d" % [plan_ms, TILES.size() + 1, stats, kept_stairs, bad_stairs, upper_bad, picked, twins, blade_bad])
	# (round 2) a stair by a door or awning moves to a clear bay of its wall: most stair columns keep a stair
	var cols_n := int(stats.get("stairCols", 0))
	var stood := int(stats.get("stairKept", 0)) + int(stats.get("stairMoved", 0))
	t.ok(cols_n > 0 and stood * 2 >= cols_n and moved_stairs > 0, "the tiles keep most outside stairs: %d kept and %d moved of %d stair columns, %d dropped (%d over a neighbour's roof)" % [stats.get("stairKept", 0), stats.get("stairMoved", 0), cols_n, stats.get("stairDropped", 0), stats.get("stairDroppedHigh", 0)])
	t.ok(bad_stairs == 0, "no kept stair stands by a door, opening or awning (%d)" % bad_stairs)
	t.ok(upper_bad == 0, "no upper board above floor %d or over no shop (%d)" % [Facade.TOP_SIGN_FLOOR, upper_bad])
	t.ok(picked > 100 and blade_bad == 0, "every picked board draws a cell of its own, blades over shops their trade (%d of %d off)" % [blade_bad, picked])
	t.ok(twins == 0, "no board text twice within %d m on one front in a tile (%d)" % [Facade.TWIN_M, twins])





func test_the_twin_band_follows_how_far_modules_stand_past_a_seam() -> void:
	# (round 2) a fixed 50 m band hid half the board texts over most of a tile and missed the far reaches (1_-20: a
	# building's modules about 150 m past its square); the band is the twin range plus the reach across each edge
	var far := TileReader.read("res://world/tiles/1_-20.ktl")
	if not far.ok:
		t.ok(true, "no tile 1_-20 in this bake")
		return
	var r := Facade.Seams.reach_of(far)
	var most := maxf(maxf(r[0], r[1]), maxf(r[2], r[3]))
	t.ok(most > 100.0, "the modules of 1_-20 stand %.0f m past its square at most (%s)" % [most, r])
	var tile := TileReader.read("res://world/tiles/2_-19.ktl")
	var bands := Facade.Seams.bands(tile, Facade.TWIN_M)
	t.ok(bands[0] >= Facade.TWIN_M + r[1] and bands[0] < 250.0, "2_-19's west band takes in 1_-20's reach east (%s)" % [bands])
	var lines := Facade._lines(tile)
	t.ok(lines.size() == 4 and float(lines[1][3]) >= Facade.TWIN_M, "every edge has a band of the twin range at least (%s)" % [lines])




