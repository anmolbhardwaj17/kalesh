## P2-362: a shop's front board names the trade of the room behind it (a medical store board stood over a phone shop, a
## jeweller's over a cloth room). The board trade table (board_trades.gd, from the sign atlases) carries the kits' shop
## trades, every trade a kit's shop can take has painted board cells of its own, and on the test tiles every front
## board can only draw cells of its bay's room trade (the cells the kit shader's sign_trade table picks from) and every
## blade over a shop cells of that trade or of no shop trade (a clinic upstairs).
extends RefCounted

const Library := preload("res://world/kits/module_library.gd")
const Buildings := preload("res://world/systems/buildings.gd")
const TileReader := preload("res://world/streaming/tile_reader.gd")
const Rooms := preload("res://world/kits/interior_rooms.gd")
const BoardTrades := preload("res://world/kits/board_trades.gd")
const TEST_TILES := ["res://world/test_tiles/-3_-6.ktl", "res://world/test_tiles/8_-5.ktl", "res://world/test_tiles/9_-5.ktl"]
## Trades a kit lists that its area's names file has no board for (the Lutyens kit's shops are offices; no homes or
## bookshops are named there): its shops never take them (interior_rooms.gd assign, `allowed`).
const NO_BOARDS := {"lutyens": ["home", "bookshop"]}

var t
var tree: SceneTree


func test_board_trade_table_carries_every_kits_shop_trades() -> void:
	var bt := BoardTrades.new()
	t.ok(not bt.masks.is_empty(), "the board trade table loads (%d kits)" % bt.masks.size())
	for kit: String in Rooms.TRADES:
		t.ok(_same(bt.trades.get(kit, {}), Rooms.TRADES[kit]), "%s: the sign atlas was allotted for the kit's trades (interior_rooms.gd TRADES)" % kit)
		var missing := []
		for room: String in Rooms.TRADES[kit]:
			var r := Rooms.index_of(room)
			var painted: Array = bt.cells_for(kit, 0, r)[1]
			if painted.is_empty():
				missing.append(room)
				continue
			for c: int in painted:
				t.ok(str(bt.cells[kit]["fascia"][c]) == room, "%s: painted board %d names %s" % [kit, c, room])
			# a glow box and a flex sheet draw their own group's cells of the trade, else the painted ones
			for g in [1, 2]:
				var res := bt.cells_for(kit, g, r)
				t.ok(not (res[1] as Array).is_empty(), "%s %s over a %s shop has cells" % [kit, BoardTrades.GROUPS[g], room])
				for c: int in res[1]:
					t.ok(str(bt.cells[kit][BoardTrades.GROUPS[res[0]]][c]) == room, "%s %s cell %d names %s" % [kit, BoardTrades.GROUPS[res[0]], c, room])
		t.ok(missing == NO_BOARDS.get(kit, []), "%s: every shop trade has painted boards but %s (%s)" % [kit, NO_BOARDS.get(kit, []), missing])
		# the blade over a shop: cells of its trade or of no shop trade, and always some
		for room: String in Rooms.TRADES[kit]:
			var res := bt.cells_for(kit, BoardTrades.BLADE, Rooms.index_of(room))
			t.ok(not (res[1] as Array).is_empty(), "%s: a blade over a %s shop has cells" % [kit, room])
			for c: int in res[1]:
				var ct := str(bt.cells[kit]["small"][c])
				t.ok(ct == room or ct == "", "%s: a blade over a %s shop may show small cell %d (%s)" % [kit, room, c, ct])
		for room: String in missing:
			t.ok(not (bt.allowed[kit] as Dictionary).has(Rooms.index_of(room)), "%s shops never take %s (no board names it)" % [kit, room])


func test_front_boards_on_the_test_tiles_name_their_rooms_trade() -> void:
	var lib: Library = Buildings.library()
	var bt: BoardTrades = lib.boards
	var shops := 0
	var bad := 0
	var blades := 0
	var blades_bad := 0
	var first := ""
	var trades := {}
	for path: String in TEST_TILES:
		var tile := TileReader.read(path)
		if not tile.ok:
			continue
		var out := Buildings.cells_of(tile, lib)
		for g: Dictionary in out.groups:
			var id := str(g.id)
			var piece := id.get_slice(".", 1)
			var blade := piece == "blade"
			if not BoardTrades.FRONT.has(piece) and not blade:
				continue
			var kit: String = lib.kit_of.get(id, id.get_slice(".", 0))
			var buf: PackedFloat32Array = g.buffer
			for i in int(g.count):
				var room := int(Rooms.decode(buf[i * 16 + 15])[1])
				if room < 0 or room >= Rooms.ROOMS.size() or Rooms.ROOMS[room] == "home":
					continue
				var trade: String = Rooms.ROOMS[room]
				var res := bt.cells_for(kit, BoardTrades.BLADE if blade else int(BoardTrades.FRONT[piece]), room)
				var ok := not (res[1] as Array).is_empty()
				for c: int in res[1]:
					var ct := str(bt.cells.get(kit, {}).get(BoardTrades.GROUPS[res[0]], [])[c])
					if ct != trade and not (blade and ct == ""):
						ok = false
				if blade:
					blades += 1
					if not ok:
						blades_bad += 1
					continue
				shops += 1
				trades[trade] = true
				if not ok:
					bad += 1
					if first == "":
						first = "%s %s over a %s room at %.1f, %.1f in %s" % [kit, piece, trade, buf[i * 16 + 3], buf[i * 16 + 11], path.get_file()]
	print("    front boards: %d over shops of %d trades on the test tiles, %d name another trade%s" % [shops, trades.size(), bad, (" (first: %s)" % first) if first != "" else ""])
	t.ok(shops > 30 and trades.size() >= 5, "the test tiles have shop boards of several trades (%d boards, %d trades)" % [shops, trades.size()])
	t.ok(bad == 0, "every front board names its room's trade (%d of %d do not)" % [bad, shops])
	print("    blades over shops: %d, %d may name another shop's trade" % [blades, blades_bad])
	t.ok(blades > 10 and blades_bad == 0, "every blade over a shop names its trade or no shop (%d of %d do not)" % [blades_bad, blades])


static func _same(a: Dictionary, b: Dictionary) -> bool:
	if a.size() != b.size():
		return false
	for k: String in b:
		if not a.has(k) or absf(float(a[k]) - float(b[k])) > 1e-6:
			return false
	return true


## P2-756: two neighbouring shops of one trade never hang the same front board. The board's cell is the bay's place along
## its wall (board_trades.gd bay_ordinal, the kit shader's k_ord) taken round the trade's cells, so the next bay along a
## wall takes the next cell: walls at any angle, bays of 3 m and stretched ones, a trade of 2 to 6 cells.
func test_neighbouring_shops_of_a_trade_hang_different_boards() -> void:
	var same := 0
	var steps := 0
	var bad_step := 0
	for deg: float in [0.0, 17.0, 30.0, 45.0, 90.0, 137.0, 200.0, 271.0]:
		for sx: float in [1.0, 0.92, 1.13]:
			var dir := Vector3(cos(deg_to_rad(deg)), 0.0, sin(deg_to_rad(deg)))
			var basis := Basis(dir * sx, Vector3.UP, dir.cross(Vector3.UP).normalized() * -1.0)
			var start := Vector3(1287.3, 216.5, -4231.8) + Vector3(deg * 0.37, 0.0, sx * 11.0)
			var prev := NAN
			for i in 12:
				var o := start + dir * (3.0 * sx) * float(i)
				var ord := BoardTrades.bay_ordinal(Transform3D(basis, o))
				if not is_nan(prev):
					steps += 1
					if absf(ord - prev - 1.0) > 0.001:
						bad_step += 1
					for n in range(2, 7):
						if BoardTrades.pick_ord(ord, n) == BoardTrades.pick_ord(prev, n):
							same += 1
				prev = ord
	t.ok(steps > 0 and bad_step == 0, "the next bay along a wall is the next place (%d of %d steps off)" % [bad_step, steps])
	t.ok(same == 0, "neighbouring bays never take the same cell of a trade of 2 to 6 cells (%d same)" % same)
	var src := FileAccess.get_file_as_string("res://render/shaders/surface_b.gdshaderinc")
	t.ok("cell = sign_pick_ord(te, k_ord);" in src and "sign_pick_ord(k_room * 4 + 3, k_ord)" in src, "the kit shader picks front boards and blades by the bay's place")
	# a flex or glow group with a single cell of the trade sends every other bay to the trade's painted cells
	t.ok("bool single = g8 > 0 && sign_trade[te * 4] == 1" in src and "(sign_trade[te * 4] == 0 || single)" in src, "a one-cell group alternates with the painted boards along the wall")
