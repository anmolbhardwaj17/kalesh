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


func test_the_golden_street_facades_keep_the_rules() -> void:
	var lib: RefCounted = Buildings.library()
	var bt: BoardTrades = lib.boards
	var stats := {}
	var kept_stairs := 0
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
					if spec.piece in Facade.UPPER_SIGNS and (int(b.rank) > Facade.TOP_SIGN_FLOOR or not gpart in Facade.SHOP_GROUND):
						upper_bad += 1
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
						var wc := Vector2i(floori(float(b0.o.x) / Facade.TWIN_M), floori(float(b0.o.z) / Facade.TWIN_M))
						if not grid.has(wc):
							grid[wc] = []
						(grid[wc] as Array).append({"text": ft, "o": b0.o, "n": b0.n, "key": -5})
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
				var gc := Vector2i(floori(float(b.o.x) / Facade.TWIN_M), floori(float(b.o.z) / Facade.TWIN_M))
				if not grid.has(gc):
					grid[gc] = []
				(grid[gc] as Array).append({"text": text, "o": b.o, "n": b.n, "key": key})
				picked += 1
	print("    facade plan (slowest tile %.0f ms on a worker) on %d tiles: %s; stairs kept %d, by a door or awning %d; upper boards off the rule %d; boards picked %d, twins %d, blades off their trade %d" % [plan_ms, TILES.size() + 1, stats, kept_stairs, bad_stairs, upper_bad, picked, twins, blade_bad])
	t.ok(int(stats.get("stairCols", 0)) > 0 and kept_stairs > 0, "the tiles keep outside stairs (%d of %d stair columns)" % [stats.get("stairKept", 0), stats.get("stairCols", 0)])
	t.ok(bad_stairs == 0, "no kept stair stands by a door, opening or awning (%d)" % bad_stairs)
	t.ok(upper_bad == 0, "no upper board above floor %d or over no shop (%d)" % [Facade.TOP_SIGN_FLOOR, upper_bad])
	t.ok(picked > 100 and blade_bad == 0, "every picked board draws a cell of its own, blades over shops their trade (%d of %d off)" % [blade_bad, picked])
	t.ok(twins == 0, "no board text twice within %d m on one front in a tile (%d)" % [Facade.TWIN_M, twins])
