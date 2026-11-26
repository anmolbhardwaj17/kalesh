## (P2-434) Facade logic of the building kit: which kit pieces a bay may carry given what stands round it, decided per
## tile from the placements before the modules are grouped (buildings.gd cells_of). Look judge PD-01 2026-11-25:
## - an outside stair (kit_fittings.gd _stair, a column piece of up_blank) climbs in front of the bay under it, so it
##   goes only on a column whose ground floor bay is a wall it clears: no door, gate, shop opening or awning of that bay
##   or of the bays beside it within facade_stairs.gd STAIR_CLEAR_M of its flight or landing (v07, v08, v10, b01_out_day);
## - boards on the upper floors (UPPER_SIGNS) only on floors 1 to TOP_SIGN_FLOOR of a column with a shop or a stair door
##   under it (v03, v09, v15: blades to the ninth floor), and a wall of boards on a plain ground bay only beside the stair
##   door of the businesses it names (v10);
## - a blade over a shop names that shop's trade (board_trades.gd: a clinic board over a sari shop, b01_out_day), and a
##   blade over a door names no shop trade, as do the boards of a wall with no shop (wallboards, overboard, the upper
##   boards over a stair door: NO_SHOP_PIECES, a seed for the shader's NO_SHOP entry; v10: shop names on a bare wall);
## - no board text twice within TWIN_M of a front facing the same way (v07 AJMERI twice, b02_in_day Kesar Elaichi
##   twice): the front boards, blades and vertical boards get their cell here (the pick, carried in the custom data:
##   interior_rooms.gd with_pick); a shop with no cell left in its own front board kind takes a painted board, then
##   another trade, and a blade or vertical board with no cell left goes. Tiles are planned apart, so near a tile line a
##   text may stand on one side of it only (`_side_ok`).
## Pure: reads the tile and the library only (the tests call it on the test tiles).
extends RefCounted

const TileReader := preload("res://world/streaming/tile_reader.gd")
const Modules := preload("res://world/kits/kit_modules.gd")
const Rooms := preload("res://world/kits/interior_rooms.gd")
const BoardTrades := preload("res://world/kits/board_trades.gd")
const Stairs := preload("res://world/kits/facade_stairs.gd")
const Seams := preload("res://world/kits/facade_seams.gd")
const Ground := preload("res://world/kits/facade_ground.gd")

## pieces that are boards on the upper floors (kit_modules.gd PIECES from up_window, up_blank)
const UPPER_SIGNS := ["vboard", "band", "upflex", "upboards", "stack"]
## the highest floor (ground 0) an upper board may hang on
const TOP_SIGN_FLOOR := 2
## ground floor parts with a business behind them: shops, and the stair door of the floors above
const SHOP_GROUND := ["gf_shop", "gf_door", "gf_colonnade", "gf_arcade"]
## two boards with one text closer than this (m) on fronts facing within TWIN_FACING (cos) of each other are twins
const TWIN_M := 30.0
const TWIN_FACING := 0.7
## how far past its tile's square a building's facade may stand (m; tile/cutter.ts shellTile: a market block of tile
## 4_-18 fronts the street 46 m into 5_-18) when the tiles' own reach is not known (facade_seams.gd measures it)
const SEAM_OVER_M := 50.0
## cells per sign group of a kit's sign atlas (surface_b.gdshaderinc SIGN_GRID .y), G_FASCIA .. G_NOTICE
const GROUP_CELLS := [20, 8, 8, 4, 8, 4, 8, 8]
const G_VERT := 4
const G_SMALL := 6
## (round 2) ground floor parts with no shop whose upper floors 1 and 2 may carry the boards that name no shop (the
## businesses up the stair: a corridor wall over a gate or a plain wall was left bare, w05)
const WALL_GROUND := ["gf_door", "gf_plain", "gf_gate"]
## the boards whose cell this plan picks
const FRONT := ["board", "board_tilt", "board_lamp", "flex", "glow"]
## the boards of a bay with no shop that name no shop trade (each board of the piece a cell of the NO_SHOP entry from
## the seed and its slot, surface_b.gdshaderinc); the upper ones only over a stair door
const NO_SHOP_PIECES := ["wallboards", "overboard", "band", "upflex", "upboards", "stack"]
## the seeds a board piece of a bay with no shop may take (face_index: 8 shifts by 3 slot spreads)
const SEEDS := 24
## the sign faces of the pieces (kit_pieces.gd _sign): [group, slot] each, for the census
const SLOTS := {"wallboards": [[0, 4], [6, 4], [6, 5], [1, 3]], "overboard": [[0, 5]], "band": [[0, 1]], "upflex": [[1, 1]],
	"upboards": [[6, 1], [6, 2], [2, 1], [0, 3]], "stack": [[1, 2], [0, 2]]}


## The pieces a module part of a kit can carry, as cells_of decides them: [{piece, lo, hi, column, salt, spill}] (a
## piece of a slot takes the slot's hash range [lo, hi), the rest [0, hi)). Only pieces the kit has a share and a mesh for.
static func specs(library: RefCounted, kit: String, part: String) -> Array:
	var out := []
	var slot_at := {}
	for piece: String in Modules.PIECES:
		var spec: Dictionary = Modules.PIECES[piece]
		if not part in spec.from:
			continue
		var rec: Array = Modules.RECIPES.get(kit, {}).get(part, Modules.DEFAULT.get(part, ["", {}]))
		if not Modules.clears(piece, str(rec[0]), rec[1]):
			continue
		var s: float = library.share(kit, piece)
		if s <= 0.0 or library.mesh_of("%s.%s" % [kit, piece]) == null:
			continue
		var slot: String = spec.get("slot", "")
		var lo := 0.0
		var salt := piece.hash()
		if slot != "":
			lo = float(slot_at.get(slot, 0.0))
			slot_at[slot] = lo + s
			salt = slot.hash()
		out.append({"piece": piece, "lo": lo, "hi": lo + s, "column": bool(spec.column), "salt": salt,
			"spill": piece.trim_prefix("goods_") if slot == "spill" else ""})
	return out


## True when a (non spill) piece of `spec` is on the bay at (x, z) whose origin is at height y (buildings.gd bay_hash).
static func on(spec: Dictionary, x: float, z: float, y: float) -> bool:
	var hy := 0 if spec.column else roundi(y * 2.0)
	var h := bay_hash(x, z, hy, int(spec.salt))
	return h < float(spec.hi) and h >= float(spec.lo)


static func bay_hash(x: float, z: float, hy: int, salt: int) -> float:
	var h := hash(Vector4i(roundi(x * 4.0), roundi(z * 4.0), hy, salt))
	return float(h & 0xffff) / 65536.0


## The plan of a tile: {drop: {piece id: {key: true}}, pick: {piece id: {key: pick}}, add: {piece id: {key: true}} (pieces
## the bay hash did not put there: a stair moved to a clear bay, an AC or cables where a board went), swap: {key: true}
## (a first floor window bay drawn as its type's blank bay, for a stair moved there: facade_stairs.gd), stretch: {key: y
## scale} (an outside stair's first flight, drawn to reach the ground), stats}. `rooms` (key -> room code, buildings.gd
## room_codes) may change: a shop whose trade has no board cell left takes another trade. `back` (x, z of a colonnade
## or arcade bay, tile metres -> the part it is drawn as on a back face, or ""; buildings.gd cells_of) swaps those bays
## as cells_of draws them: no pieces on them, and the ground the census sees. `gone` (group id -> {key: true}, the
## placement layers' drops: a group is named by the first module id of its mesh, so any module drop's key counts) are
## bays left out: a column with its shop left out has none.
static func plan(tile: Dictionary, library: RefCounted, rooms: Dictionary, back := Callable(), gone: Dictionary = {}) -> Dictionary:
	# the module keys the placement layers leave out: no piece hangs on them either (goods of a shop that is not there)
	var left_out := {}
	var bays := _bays(tile, library, back, gone, left_out)
	var lines := _lines(tile)
	var cols := _columns(bays)
	var drop := {}
	var add := {}
	var stats := {"upperDropped": 0, "wallboardsDropped": 0, "bladesDropped": 0, "vboardsDropped": 0, "picked": 0, "retraded": 0,
		"frontsDropped": 0, "acFill": 0, "cableFill": 0}
	var spec_of := {}
	# the outside stairs first (facade_stairs.gd): kept where they clear, else moved along the wall to a clear bay
	var gone_gf: Dictionary = left_out.get("gf", {})
	left_out.erase("gf")
	var stair_spec := func(col: Dictionary) -> int:
		var first := Stairs.first_bay(col)
		if first.is_empty() or ((col.ground as Dictionary).is_empty() and gone_gf.has(Vector2i(roundi(float(first.o.x) * 4.0), roundi(float(first.o.z) * 4.0)))):
			return -1
		var sp := _spec(spec_of, library, str(first.kit), "up_blank", "stair")
		if sp.is_empty():
			return -1
		if str(first.part) == "up_blank":
			return 1 if on(sp, first.o.x, first.o.z, first.o.y) else 0
		# a window bay may become its type's blank bay for a stair moved there
		return 0 if str(first.part) in Stairs.SWAP_PARTS and library.mesh_of("%s.up_blank" % first.type) != null else -1
	# the open ground of the tile, read once a tile and only when a yard wall asks (facade_ground.gd)
	var open_ground := [null]
	var terrain := func(x: float, z: float) -> float:
		if open_ground[0] == null:
			open_ground[0] = Ground.new(tile)
		return (open_ground[0] as Ground).height(x, z)
	var st := Stairs.plan(cols, stair_spec, stats, terrain if tile.has("bytes") else Callable())
	var at: Dictionary = st.at
	var swap: Dictionary = st.swap
	for col: Dictionary in cols.list:
		if not at.has(col.key):
			continue
		for b: Dictionary in col.bays:
			if (st.add as Dictionary).has(b.key):
				_add(add, "%s.stair" % b.kit, b.key, true)
	var signs := []
	var walls := []
	for col: Dictionary in cols.list:
		var ground: Dictionary = col.ground
		var gpart: String = ground.part if not ground.is_empty() else ""
		var stair := at.has(col.key)
		for b: Dictionary in col.bays:
			var sk := "%s.%s" % [b.kit, b.part]
			if not spec_of.has(sk):
				spec_of[sk] = specs(library, b.kit, b.part)
			if b.get("back", false) or swap.has(b.key):
				continue
			for spec: Dictionary in spec_of[sk]:
				var piece: String = spec.piece
				if spec.spill != "" or not on(spec, b.o.x, b.o.z, b.o.y):
					continue
				var pid := "%s.%s" % [b.kit, piece]
				var keep := true
				if piece == "stair":
					keep = stair
				elif piece in UPPER_SIGNS:
					# (a board on a blank bay of a stair's column stands in its flight)
					keep = int(b.rank) >= 1 and int(b.rank) <= TOP_SIGN_FLOOR and upper_ok(piece, gpart) and not stair
					if not keep:
						stats.upperDropped += 1
				elif stair and int(b.rank) == 0 and piece in ["wallboards", "cables"]:
					# boards and cables behind or through the flight of a stair over a plain bay
					keep = false
					stats.wallboardsDropped += 1 if piece == "wallboards" else 0
				if not keep:
					_add(drop, pid, b.key, true)
				elif piece in FRONT or piece == "blade" or piece == "vboard":
					signs.append({"pid": pid, "piece": piece, "bay": b, "col": col})
				elif piece in NO_SHOP_PIECES and (not piece in UPPER_SIGNS or gpart in WALL_GROUND):
					# the boards of a plain wall, over a door or over a stair door name the businesses up the stair
					walls.append({"pid": pid, "piece": piece, "bay": b, "col": col})
	var front := {}
	var pick := _picks(signs + walls, cols, library, rooms, drop, stats, lines, front, spec_of)
	_fill(cols, library, spec_of, drop, add, at, stats)
	return {"drop": drop, "pick": pick, "add": add, "swap": swap, "stretch": st.stretch, "under": st.under, "front": front, "gone": left_out, "stats": stats}


## True when an upper board `piece` may hang over a column whose ground floor bay is `gpart` (on floors 1 and 2): over a
## shop or a stair door, or a board that names no shop over a plain wall, a door or a gate.
static func upper_ok(piece: String, gpart: String) -> bool:
	return gpart in SHOP_GROUND or (piece in NO_SHOP_PIECES and gpart in WALL_GROUND)


## The spec of `piece` on a part of a kit (specs), or {}.
static func _spec(spec_of: Dictionary, library: RefCounted, kit: String, part: String, piece: String) -> Dictionary:
	var sk := "%s.%s" % [kit, part]
	if not spec_of.has(sk):
		spec_of[sk] = specs(library, kit, part)
	for spec: Dictionary in spec_of[sk]:
		if spec.piece == piece:
			return spec
	return {}


## Detail where a board went, so a wall is not left bare (round 2 of P2-434: a corridor wall read blank): a sill board
## of an upper window (band, upflex) that went gives the sill an AC unit now and then (the sill slot's own piece), a
## wall of boards on a plain bay with no text left free gives the bay its cables. Not on a stair's column.
static func _fill(cols: Dictionary, library: RefCounted, spec_of: Dictionary, drop: Dictionary, add: Dictionary, at: Dictionary, stats: Dictionary) -> void:
	for col: Dictionary in cols.list:
		if at.has(col.key):
			continue
		for b: Dictionary in col.bays:
			var kit := str(b.kit)
			var part := str(b.part)
			if part == "up_window" or part == "up_strip":
				var gone_sill := false
				for piece: String in ["band", "upflex"]:
					if (drop.get("%s.%s" % [kit, piece], {}) as Dictionary).has(b.key):
						gone_sill = true
				if gone_sill and bay_hash(b.o.x, b.o.z, roundi(float(b.o.y) * 2.0), 9311) < 0.5 and not _spec(spec_of, library, kit, part, "ac").is_empty():
					_add(add, "%s.ac" % kit, b.key, true)
					stats.acFill += 1
			elif part == "gf_plain" and (drop.get("%s.wallboards" % kit, {}) as Dictionary).has(b.key):
				var cs := _spec(spec_of, library, kit, part, "cables")
				if not cs.is_empty() and not on(cs, b.o.x, b.o.z, b.o.y):
					_add(add, "%s.cables" % kit, b.key, true)
					stats.cableFill += 1


## Every module instance of the tile: {key (placement << 20 | instance), kit, part, o (origin), n (outward normal,
## xz), ax (the bay's x axis, its length the bay's x scale), sy (its y scale)}.
static func _bays(tile: Dictionary, library: RefCounted, back := Callable(), gone: Dictionary = {}, left_out: Dictionary = {}) -> Array:
	var out := []
	for id: String in gone:
		var gp := id.get_slice(".", 1)
		if gp.begins_with("gf_") or gp.begins_with("up_") or gp == "roof_parapet":
			left_out.merge(gone[id])
	var placements: Array = tile.header.get("placements", [])
	for pi in placements.size():
		var p: Dictionary = placements[pi]
		var mid := str(p.module)
		var cnt := int(p.count)
		if not library.kit_of.has(mid) or cnt <= 0:
			continue
		var kit: String = library.kit_of[mid]
		var part := mid.get_slice(".", 1)
		var xf := TileReader.floats(tile, int(p.xforms), cnt * 12)
		var data := TileReader.ints(tile, int(p.data), cnt) if p.has("data") else PackedInt32Array()
		var swap := back.is_valid() and (part == "gf_colonnade" or part == "gf_arcade")
		for i in cnt:
			if left_out.has((pi << 20) | i):
				if part.begins_with("gf_"):
					# (a ground bay the layers leave out: its column is no yard wall, facade_stairs.gd plan)
					left_out["gf"] = (left_out.get("gf", {}) as Dictionary).merged({Vector2i(roundi(xf[i * 12 + 3] * 4.0), roundi(xf[i * 12 + 11] * 4.0)): true})
				continue
			var b := bay(xf, i, (pi << 20) | i, kit, part)
			b["type"] = mid.get_slice(".", 0)
			# the building's wall colour (facade.ts packData: 0xRRGGBBWW): the bays of one building share it
			b["c"] = (data[i] >> 8) & 0xffffff if i < data.size() else -1
			if swap:
				var alt: String = back.call(xf[i * 12 + 3], xf[i * 12 + 11])
				if alt != "":
					b.part = alt
					b["back"] = true
			out.append(b)
	return out


## One bay from a buffer of 12 floats an instance (MultiMesh order: basis rows with the origin's part).
static func bay(xf: PackedFloat32Array, i: int, key: int, kit: String, part: String) -> Dictionary:
	var b := i * 12
	var ax := Vector3(xf[b], xf[b + 4], xf[b + 8])
	var n := Vector2(xf[b + 2], xf[b + 10]).normalized()
	return {"key": key, "kit": kit, "part": part, "o": Vector3(xf[b + 3], xf[b + 7], xf[b + 11]), "n": n, "ax": ax,
		"sy": Vector3(xf[b + 1], xf[b + 5], xf[b + 9]).length()}


## The columns of bays (same place along the wall within 0.25 m, same facing), each {bays (lowest first, each with its
## floor `rank`: 0 the ground floor, -1 all when the column has no ground floor bay), ground (the ground bay or {}),
## key}; {list, by: key -> column, grid: 2 m cell -> columns} for the neighbour search.
static func _columns(bays: Array) -> Dictionary:
	var by := {}
	for b: Dictionary in bays:
		var o: Vector3 = b.o
		var n: Vector2 = b.n
		var key := Vector4i(roundi(o.x * 4.0), roundi(o.z * 4.0), roundi(n.x * 8.0), roundi(n.y * 8.0))
		if not by.has(key):
			by[key] = {"bays": [], "ground": {}, "key": key}
		(by[key].bays as Array).append(b)
	var list := []
	var grid := {}
	for key: Vector4i in by:
		var col: Dictionary = by[key]
		var cb: Array = col.bays
		cb.sort_custom(func(a: Dictionary, c: Dictionary) -> bool: return float(a.o.y) < float(c.o.y))
		var g: bool = str(cb[0].part).begins_with("gf_")
		col.ground = cb[0] if g else {}
		var f := 0
		var last := float(cb[0].o.y)
		for b: Dictionary in cb:
			if float(b.o.y) - last > 0.5:
				f += 1
				last = float(b.o.y)
			b["rank"] = f if g else -1
		list.append(col)
		var c := Vector2i(floori(float(cb[0].o.x) / 2.0), floori(float(cb[0].o.z) / 2.0))
		if not grid.has(c):
			grid[c] = []
		(grid[c] as Array).append(col)
	return {"list": list, "by": by, "grid": grid}


## The columns beside `col` on its wall (facade_stairs.gd beside).
static func beside(col: Dictionary, cols: Dictionary) -> Array:
	return Stairs.beside(col, cols)


static func _beside(col: Dictionary, cols: Dictionary, part: String) -> bool:
	for other: Dictionary in beside(col, cols):
		if not (other.ground as Dictionary).is_empty() and str(other.ground.part) == part:
			return true
	return false


## True when an outside stair on this column clears every door, gate, shop opening and awning of the ground floor bays
## under and beside it by STAIR_CLEAR_M, its first flight reaching the ground (facade_stairs.gd foot_scale, clear).
static func stair_clear(col: Dictionary, cols: Dictionary) -> bool:
	var foot := Stairs.foot_scale(col, cols)
	return foot > 0.0 and Stairs.clear(col, cols, foot)


static func _add(d: Dictionary, pid: String, key: int, v: Variant) -> void:
	if not d.has(pid):
		d[pid] = {}
	d[pid][key] = v


## The board cells of a sign the plan picks: [[pick, text]] (the pick: an index into the shader's trade cells for a
## board over a shop, else the cell itself), or [] when it can draw none (a blade over a shop whose trade has no blade).
static func candidates(bt: BoardTrades, kit: String, piece: String, part: String, room: int) -> Array:
	var out := []
	if piece in FRONT or (piece == "blade" and part != "gf_door"):
		var grp: int = BoardTrades.BLADE if piece == "blade" else int(BoardTrades.FRONT[piece])
		if room < 0 or room >= BoardTrades.ROOM_SLOTS:
			return out
		var res := bt.cells_for(kit, grp, room)
		var cells: Array = res[1]
		# (the table's group 3 is the atlas's small boards, G_SMALL)
		var ag := G_SMALL if grp == BoardTrades.BLADE else int(res[0])
		for k in cells.size():
			out.append([k, bt.text(kit, ag, int(cells[k]))])
		return out
	if piece == "blade":
		# a blade over a door names the business up the stair: a cell of no shop trade
		var trades: Array = (bt.cells.get(kit, {}) as Dictionary).get("small", [])
		for c in mini(trades.size(), GROUP_CELLS[G_SMALL]):
			if str(trades[c]) == "":
				out.append([c, bt.text(kit, G_SMALL, c)])
		return out
	for c in GROUP_CELLS[G_VERT]:
		out.append([c, bt.text(kit, G_VERT, c)])
	return out


## The picks: every board of `signs` takes a cell whose text no board within TWIN_M facing its way already shows (rows
## first, along the wall); a shop with none left takes another trade of its kit that has one (and no shop beside it
## shows), a blade or vertical board with none left goes. Writes the drops and `rooms`.
static func _picks(signs: Array, cols: Dictionary, library: RefCounted, rooms: Dictionary, drop: Dictionary, stats: Dictionary,
		lines: Array, front: Dictionary, spec_of: Dictionary) -> Dictionary:
	var bt: BoardTrades = library.boards
	var pick := {}
	if bt == null or bt.masks.is_empty():
		return pick
	# the front boards first (a shop may change trade, and its blade then names the new one), each kind by rows
	# (the sort keys once a sign: worked out in the compare they cost the plan a third of its time)
	for sg: Dictionary in signs:
		sg["ord"] = _order(sg.piece)
		sg["rk"] = _row_key(sg.bay)
	signs.sort_custom(func(a: Dictionary, b: Dictionary) -> bool:
		if int(a.ord) != int(b.ord):
			return int(a.ord) < int(b.ord)
		var ka: Vector3 = a.rk
		var kb: Vector3 = b.rk
		return ka < kb if ka != kb else str(a.pid) < str(b.pid))
	var grid := {}
	var seed_faces := {}
	# bay key -> the text its front board took (its blade may repeat it: one shop, one name)
	var fronts := {}
	for s: Dictionary in signs:
		var b: Dictionary = s.bay
		var kit: String = b.kit
		if s.piece in NO_SHOP_PIECES:
			_wall_seed(s, bt, grid, lines, pick, drop, stats, seed_faces)
			continue
		var room := int(rooms.get(b.key, -1))
		var cand := candidates(bt, kit, s.piece, b.part, room)
		var got := []
		if s.piece == "blade" and fronts.has(b.key):
			# a shop's blade names the shop: the text of its own front board when its trade's blades have it
			for c: Array in cand:
				if str(c[1]) == str(fronts[b.key]):
					got = c
		if got.is_empty():
			got = _free(cand, b, grid, lines)
		if got.is_empty() and s.piece in FRONT and s.piece != "board" and not cand.is_empty():
			# a flex sheet or glow box with its trade's few cells taken near: the painted board of the bay instead (the
			# kit's 20 fascia cells), when the kit hangs those on this part
			var bk := "%s.%s" % [b.kit, b.part]
			for spec: Dictionary in spec_of.get(bk, []):
				if spec.piece == "board":
					got = _free(candidates(bt, kit, "board", b.part, room), b, grid, lines)
			if not got.is_empty():
				front[b.key] = "board"
				s.pid = "%s.board" % b.kit
				stats["swapped"] = int(stats.get("swapped", 0)) + 1
		if got.is_empty() and s.piece in FRONT and not cand.is_empty():
			got = _retrade(s, cols, bt, rooms, grid, lines)
			if not got.is_empty():
				stats.retraded += 1
		if got.is_empty():
			if s.piece in FRONT:
				if cand.is_empty():
					# no board table for this room (a home behind a colonnade): the shader's bay hash, as before
					continue
				# every text of its trade, of the painted boards and of the other trades is taken near: the shop hangs
				# no front board (a twin would be copy and paste; a shop now and then shows only its goods)
				_add(drop, s.pid, b.key, true)
				stats.frontsDropped = int(stats.get("frontsDropped", 0)) + 1
				continue
			else:
				# a blade over a shop whose trade has no blade, or a blade or vertical board with every text taken near
				_add(drop, s.pid, b.key, true)
				stats[("bladesDropped" if s.piece == "blade" else "vboardsDropped")] += 1
				continue
		_add(pick, s.pid, b.key, int(got[0]))
		stats.picked += 1
		if s.piece in FRONT:
			fronts[b.key] = str(got[1])
		twin_add(grid, str(got[1]), b.o, b.n, int(b.key))
	return pick


## The texts a board piece of a bay with no shop shows from a seed: each face the seed's cell of its group's NO_SHOP
## cells (a flex or glow group with none: the painted ones), as surface_b.gdshaderinc draws it; "" for a face with no
## such cell (it keeps the bay hash).
static func wall_faces(bt: BoardTrades, kit: String, piece: String, seed: int) -> Array:
	var out := []
	for gs: Array in SLOTS.get(piece, []):
		var g := int(gs[0])
		var tg := 3 if g == G_SMALL else g
		var ns := bt.no_shop(kit, tg)
		if ns.is_empty() and tg <= 2:
			ns = bt.no_shop(kit, 0)
			g = 0
		out.append("" if ns.is_empty() else bt.text(kit, g, int(ns[face_index(seed, int(gs[1]), ns.size())])))
	return out


## The cell (of `n` that name no shop) a board in `slot` of a piece with this seed shows, as surface_b.gdshaderinc does:
## the seed's low 3 bits shift every board, its high bits set each slot apart (round 2: with the slots tied, a wall of
## four boards had only as many looks as one of its groups has cells, and most walls of boards found none free).
static func face_index(seed: int, slot: int, n: int) -> int:
	return ((seed & 7) + slot * (3 + (seed >> 3))) % n


## The order the boards take their cells in: the front boards (a shop may change trade, and its blade then names the
## new one), the blades and vertical boards, then the walls of boards on plain walls (four boards a piece: given the
## few texts that name no shop first, so a plain wall is not left bare; round 2), then the other boards with no shop.
static func _order(piece: String) -> int:
	if piece in FRONT:
		return 0
	if piece == "wallboards":
		return 2
	return 3 if piece in NO_SHOP_PIECES else 1


## A seed for a board piece of a bay with no shop: its faces differ from each other and from every text near (the
## twin rule, the tile edges); none: the piece goes.
static func _wall_seed(s: Dictionary, bt: BoardTrades, grid: Dictionary, lines: Array, pick: Dictionary, drop: Dictionary, stats: Dictionary, memo: Dictionary = {}) -> void:
	var b: Dictionary = s.bay
	var start := int(bay_hash(b.o.x, b.o.z, roundi(float(b.o.y) * 2.0), 7717) * float(SEEDS))
	# the faces of every seed of this kit's piece, worked out once a plan (they cost the plan half its time)
	var mk := "%s.%s" % [b.kit, s.piece]
	if not memo.has(mk):
		var all := []
		for sd in SEEDS:
			all.append(wall_faces(bt, b.kit, s.piece, sd))
		memo[mk] = all
	# a text that stands near already, or belongs across a tile edge, fails every seed that shows it
	var bad := {}
	for j in SEEDS:
		var seed := (start + j) % SEEDS
		var texts: Array = memo[mk][seed]
		var ok := true
		var seen := {}
		for t: String in texts:
			if t == "":
				continue
			if seen.has(t):
				ok = false
				break
			if not bad.has(t):
				bad[t] = not _side_ok(t, b.o, lines) or twin_near(t, b.o, b.n, grid)
			if bad[t]:
				ok = false
				break
			seen[t] = true
		if not ok:
			continue
		_add(pick, s.pid, b.key, seed)
		stats.noShopSeeded = int(stats.get("noShopSeeded", 0)) + 1
		for t: String in seen:
			twin_add(grid, t, b.o, b.n, int(b.key))
		return
	_add(drop, s.pid, b.key, true)
	stats.wallsDropped = int(stats.get("wallsDropped", 0)) + 1


## A board's row: its facing, its wall line (0.5 m) and its place along it.
static func _row_key(b: Dictionary) -> Vector3:
	var n: Vector2 = b.n
	var o: Vector3 = b.o
	return Vector3(roundi(atan2(n.x, n.y) * 8.0), roundi((o.x * n.x + o.z * n.y) * 2.0), o.x * n.y - o.z * n.x + o.y * 0.001)


## The first free candidate from the bay's own start (so neighbours differ), or [].
static func _free(cand: Array, b: Dictionary, grid: Dictionary, lines := []) -> Array:
	if cand.is_empty():
		return []
	var start := int(bay_hash(b.o.x, b.o.z, roundi(float(b.o.y) * 2.0), 4099) * cand.size()) % cand.size()
	for j in cand.size():
		var c: Array = cand[(start + j) % cand.size()]
		if _side_ok(str(c[1]), b.o, lines) and not twin_near(str(c[1]), b.o, b.n, grid, int(b.key)):
			return c
	return []


## The tile's square with the twin band of each edge (facade_seams.gd lines).
static func _lines(tile: Dictionary) -> Array:
	return Seams.lines(tile, TWIN_M, SEAM_OVER_M)


static func _side_ok(text: String, o: Vector3, lines: Array) -> bool:
	return Seams.side_ok(text, o, lines)


## True when a board of this text stands within TWIN_M of `o` on a front facing its way (facade_seams.gd twin_near).
static func twin_near(text: String, o: Vector3, n: Vector2, grid: Dictionary, key := -1) -> bool:
	return Seams.twin_near(text, o, n, grid, TWIN_M, TWIN_FACING, key)


static func twin_add(grid: Dictionary, text: String, o: Vector3, n: Vector2, key: int) -> void:
	Seams.twin_add(grid, text, o, n, key, TWIN_M)


## Another trade for a shop whose own has no free board: the next of its kit's order that boards allow, no shop on its
## wall within 4 m shows, and that has a free cell. Writes `rooms`. Returns the cell [pick, text] or [].
static func _retrade(s: Dictionary, cols: Dictionary, bt: BoardTrades, rooms: Dictionary, grid: Dictionary, lines := []) -> Array:
	var b: Dictionary = s.bay
	var kit: String = b.kit
	var ok: Dictionary = bt.allowed.get(kit, {})
	var near := {int(rooms.get(b.key, -1)): true}
	for other: Dictionary in beside(s.col, cols):
		if not (other.ground as Dictionary).is_empty():
			near[int(rooms.get(other.ground.key, -1))] = true
	for room: String in Rooms._order(Rooms.TRADES.get(kit, Rooms.TRADES["bazaar"]), b.o.x, b.o.z, 0):
		var code := Rooms.index_of(room)
		if code < 0 or (not ok.is_empty() and not ok.has(code)) or near.has(code):
			continue
		var got := _free(candidates(bt, kit, str(s.pid).get_slice(".", 1), b.part, code), b, grid, lines)
		if not got.is_empty():
			rooms[b.key] = code
			return got
	return []
