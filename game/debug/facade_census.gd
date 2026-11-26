## (P2-434) The facade part of the board census: debug hook city('boards', {facade: true, at, radiusM}) (board_census.gd).
## Reads the live modules and pieces of the streamed tiles (the instances as drawn) and counts what the look judge of
## PD-01 caught, by the rules of game/world/kits/facade_logic.gd:
## - stairs: every outside stair flight and its gap to the doors, gates, shop openings and awnings of the ground floor
##   bays under and beside it (a gap under STAIR_CLEAR_M counts, by kind), and stairs standing over no ground bay;
## - boards: every front board, blade and vertical board with the cell the kit shader draws (its pick, else the shader's
##   bay hash done here in 32 bit floats), its text, and the twins (one text twice within TWIN_M on fronts facing the
##   same way); boards above TOP_SIGN_FLOOR (over a shop and anywhere), upper boards and walls of boards with no shop
##   or stair door under or beside them;
## - mirrored: module boards drawn with a mirrored basis, and the far shells' walls whose facade UV runs against the
##   wall (their boards are drawn turned back by surface_b.gdshaderinc), with the shell bays above the sign floors.
## Reads only.
extends RefCounted

const Facade := preload("res://world/kits/facade_logic.gd")
const Rooms := preload("res://world/kits/interior_rooms.gd")
const BoardTrades := preload("res://world/kits/board_trades.gd")
const PARTS := ["gf_shop", "gf_door", "gf_plain", "gf_colonnade", "gf_arcade", "gf_gate", "up_window", "up_balcony", "up_jharokha", "up_blank", "up_strip", "up_glass", "roof_parapet"]


static func run(b: RefCounted, at: Variant, radius: float, city: Node = null) -> Dictionary:
	var lib: RefCounted = b.lib
	var bt: BoardTrades = lib.boards
	var r2 := radius * radius
	var bays := []
	var pieces := []
	var n := 0
	for node: Node in (b.root as Node).get_children():
		var mmi := node as MultiMeshInstance3D
		if mmi == null or not mmi.has_meta("module") or mmi.multimesh == null:
			continue
		var mid := str(mmi.get_meta("module"))
		var part := mid.get_slice(".", 1)
		var kit := str(lib.kit_of.get(mid, mid.get_slice(".", 0)))
		var mm := mmi.multimesh
		for i in mm.instance_count:
			var xf := mmi.global_transform * mm.get_instance_transform(i)
			var o := xf.origin
			if at is Array and r2 > 0.0 and Vector2(o.x - float(at[0]), o.z - float(at[1])).length_squared() > (radius + 12.0) * (radius + 12.0):
				continue
			n += 1
			var d := {"key": n, "kit": kit, "part": part, "o": o, "n": Vector2(xf.basis.z.x, xf.basis.z.z).normalized(), "ax": xf.basis.x,
				"sy": xf.basis.y.length(), "det": xf.basis.determinant(), "a": mm.get_instance_custom_data(i).a,
				"inside": not (at is Array and r2 > 0.0) or Vector2(o.x - float(at[0]), o.z - float(at[1])).length_squared() <= r2}
			if part in PARTS:
				bays.append(d)
			else:
				pieces.append(d)
	var cols := Facade._columns(bays)
	var rep := {"stairs": {"flights": 0, "near": 0, "door": 0, "opening": 0, "awning": 0, "noGround": 0, "pastWindow": 0, "columns": 0,
		"blankBays": 0, "perHundredBlank": 0.0, "groundBays": 0, "perHundredGround": 0.0, "floating": 0, "sunk": 0, "footChecked": 0, "footUnknown": 0, "bad": []},
		"boards": {"signs": 0, "twins": 0, "twinBoards": 0, "aboveFloor2": 0, "aboveFloor2OverShop": 0, "noShop": 0, "wrongTrade": 0, "picked": 0,
			"shopNamesNoShop": 0, "noShopFaces": 0, "bad": [], "twinList": []},
		"mirrored": {"modules": 0}}
	var signs := []
	# (round 2) how many stairs a facade carries: flights and stair columns over the blank upper bays and the ground
	# floor bays in the circle (emptiness as a number)
	var stair_cols := {}
	var flights := []
	for bb: Dictionary in bays:
		if bb.inside:
			if str(bb.part) == "up_blank":
				rep.stairs.blankBays += 1
			elif str(bb.part).begins_with("gf_"):
				rep.stairs.groundBays += 1
	for p: Dictionary in pieces:
		if not p.inside:
			continue
		var piece := str(p.part)
		var col := _col_at(cols, p)
		var bay: Dictionary = _bay_in(col, p)
		var rank := int(bay.get("rank", -1))
		var gpart: String = str(col.ground.part) if not col.is_empty() and not (col.ground as Dictionary).is_empty() else ""
		if piece == "stair" or piece == "stair_foot":
			p["foot"] = piece == "stair_foot"
			p["yard"] = col.is_empty() or (col.ground as Dictionary).is_empty()
			_stair(rep.stairs, p, col, bay, cols)
			stair_cols[Vector2i(roundi(float(p.o.x) * 2.0), roundi(float(p.o.z) * 2.0))] = true
			flights.append(p)
			continue
		if piece in Facade.UPPER_SIGNS or piece == "wallboards":
			var bd: Dictionary = rep.boards
			if piece != "wallboards" and rank > Facade.TOP_SIGN_FLOOR:
				bd.aboveFloor2 += 1
				if gpart == "gf_shop":
					bd.aboveFloor2OverShop += 1
			# (round 2) the boards of a plain wall stand on it, naming the businesses up the stair (shopNamesNoShop counts
			# one that names a shop trade)
			var shop := Facade.upper_ok(piece, gpart) if piece != "wallboards" else (not col.is_empty() and gpart == "gf_plain")
			if not shop:
				bd.noShop += 1
				if (bd.bad as Array).size() < 12:
					(bd.bad as Array).append({"why": "no shop", "piece": piece, "x": snappedf(p.o.x, 0.1), "z": snappedf(p.o.z, 0.1), "rank": rank, "ground": gpart})
			elif piece != "wallboards" and rank > Facade.TOP_SIGN_FLOOR and (bd.bad as Array).size() < 12:
				(bd.bad as Array).append({"why": "floor", "piece": piece, "x": snappedf(p.o.x, 0.1), "z": snappedf(p.o.z, 0.1), "rank": rank, "ground": gpart})
		if piece in Facade.NO_SHOP_PIECES and (not piece in Facade.UPPER_SIGNS or not gpart in ["gf_shop", "gf_colonnade", "gf_arcade"]):
			# a board of a wall or a stair door with no shop behind it: its faces name no shop trade
			for f: Array in _faces(bt, p, piece):
				rep.boards.noShopFaces += 1
				# (each face is a board of its own for the twin rule)
				signs.append({"o": p.o, "n": p.n, "piece": piece, "kit": str(p.kit), "part": "", "text": str(f[0]), "cell": -1, "trade": "", "room": "",
					"picked": Rooms.pick_of(float(p.a)) >= 0})
				if str(f[1]) != "":
					rep.boards.shopNamesNoShop += 1
					if (rep.boards.bad as Array).size() < 12:
						(rep.boards.bad as Array).append({"why": "shop name, no shop", "piece": piece, "x": snappedf(p.o.x, 0.1), "y": snappedf(p.o.y, 0.1), "z": snappedf(p.o.z, 0.1), "names": f[1], "text": f[0],
							"pick": Rooms.pick_of(float(p.a)), "ground": gpart, "rank": rank, "a": snappedf(float(p.a), 0.001)})
		if piece in Facade.FRONT or piece == "blade" or piece == "vboard":
			var s := _sign(bt, p, piece, str(bay.get("part", gpart)))
			if not s.is_empty():
				signs.append(s)
		if float(p.det) < 0.0 and (piece in Facade.FRONT or piece in Facade.UPPER_SIGNS or piece in ["blade", "wallboards", "overboard", "small", "enamel", "notice", "wallsign"]):
			rep.mirrored.modules += 1
	_twins(rep.boards, signs)
	if city != null:
		_feet(rep.stairs, flights, city)
	var sd: Dictionary = rep.stairs
	sd.columns = stair_cols.size()
	sd.perHundredBlank = snappedf(100.0 * float(sd.flights) / maxf(1.0, float(sd.blankBays)), 0.1)
	sd.perHundredGround = snappedf(100.0 * float(sd.columns) / maxf(1.0, float(sd.groundBays)), 0.1)
	return rep


static func _col_at(cols: Dictionary, p: Dictionary) -> Dictionary:
	var o: Vector3 = p.o
	var nn: Vector2 = p.n
	var key := Vector4i(roundi(o.x * 4.0), roundi(o.z * 4.0), roundi(nn.x * 8.0), roundi(nn.y * 8.0))
	if cols.by.has(key):
		var col: Dictionary = cols.by[key]
		if not (col.ground as Dictionary).is_empty():
			return col
		# a column split by the placement layers' millimetre steps across a rounding edge: join the one with the ground
		var c0 := Vector2i(floori(o.x / 2.0), floori(o.z / 2.0))
		for dx in range(-1, 2):
			for dz in range(-1, 2):
				for other: Dictionary in cols.grid.get(c0 + Vector2i(dx, dz), []):
					var b0: Dictionary = other.bays[0]
					if is_same(other, col) or (other.ground as Dictionary).is_empty() or (b0.n as Vector2).dot(nn) < 0.95:
						continue
					if Vector2(float(b0.o.x) - o.x, float(b0.o.z) - o.z).length() < 0.2:
						return _join(other, col)
		return col
	# a piece stepped a few millimetres off its bay by the placement layers
	var best: Dictionary = {}
	var bd := 0.2
	var c := Vector2i(floori(o.x / 2.0), floori(o.z / 2.0))
	for dx in range(-1, 2):
		for dz in range(-1, 2):
			for col: Dictionary in cols.grid.get(c + Vector2i(dx, dz), []):
				var b0: Dictionary = col.bays[0]
				var d := Vector2(float(b0.o.x) - o.x, float(b0.o.z) - o.z).length()
				if d < bd and (b0.n as Vector2).dot(nn) > 0.95:
					bd = d
					best = col
	return best


## Two columns as one: the bays of both, lowest first, ranked again from the ground bay of `a`.
static func _join(a: Dictionary, b: Dictionary) -> Dictionary:
	var bays: Array = (a.bays as Array) + (b.bays as Array)
	bays.sort_custom(func(x: Dictionary, y: Dictionary) -> bool: return float(x.o.y) < float(y.o.y))
	var out := []
	var f := 0
	var last := float(bays[0].o.y)
	for bb: Dictionary in bays:
		if float(bb.o.y) - last > 0.5:
			f += 1
			last = float(bb.o.y)
		var c := bb.duplicate()
		c["rank"] = f
		out.append(c)
	return {"bays": out, "ground": a.ground, "key": a.key}


static func _bay_in(col: Dictionary, p: Dictionary) -> Dictionary:
	if col.is_empty():
		return {}
	for b: Dictionary in col.bays:
		if absf(float(b.o.y) - float(p.o.y)) < 0.3:
			return b
	return {}


static func _stair(st: Dictionary, p: Dictionary, col: Dictionary, bay: Dictionary, cols: Dictionary) -> void:
	st.flights += 1
	var rank := int(bay.get("rank", -1))
	var row := {"x": snappedf(p.o.x, 0.1), "y": snappedf(p.o.y, 0.1), "z": snappedf(p.o.z, 0.1), "rank": rank, "n": [snappedf(p.n.x, 0.01), snappedf(p.n.y, 0.01)]}
	if col.is_empty() or (col.ground as Dictionary).is_empty() or rank < 1:
		st.noGround += 1
		if (st.bad as Array).size() < 4:
			row["why"] = "no ground bay"
			(st.bad as Array).append(row)
		return
	if rank > 1:
		# a flight over the first climbs in front of the bay under it: a blank bay of its own column (else past a window)
		for b: Dictionary in col.bays:
			if int(b.rank) == rank - 1 and str(b.part) != "up_blank":
				st.pastWindow += 1
		return
	var grounds := [col.ground]
	for other: Dictionary in Facade.beside(col, cols):
		if not (other.ground as Dictionary).is_empty():
			grounds.append(other.ground)
	var g := Facade.Stairs.stair_gap(p, grounds)
	if str(col.ground.part) == "gf_plain":
		st.pastWindow += 1
	if float(g[0]) < Facade.Stairs.STAIR_CLEAR_M:
		st.near += 1
		st[str(g[1])] = int(st.get(str(g[1]), 0)) + 1
		if (st.bad as Array).size() < 12:
			row["why"] = "%s of %s at %.2f m" % [g[1], g[2], float(g[0])]
			(st.bad as Array).append(row)


## (round 2) Where each flight's foot stands (the bottom of its first riser, kit_fittings.gd _stair x -1.35, 0.55 m out
## from the wall): on the landing of the flight under it, or on the ground (a ray down from just over it, the world's
## colliders): `floating` counts a foot more than 0.1 m over both, `sunk` one more than 0.6 m under the ground.
static func _feet(st: Dictionary, flights: Array, city: Node) -> void:
	var tops := {}
	for p: Dictionary in flights:
		var c := Vector2i(roundi(float(p.o.x) * 2.0), roundi(float(p.o.z) * 2.0))
		if not tops.has(c):
			tops[c] = []
		(tops[c] as Array).append(float(p.o.y))
	for p: Dictionary in flights:
		# the floor under the flight; a first flight runs on FOOT_EXTRA_M below it, into the street
		var foot := float(p.o.y) - Facade.Stairs.MODULE_H * float(p.sy)
		var extra := Facade.Stairs.Fittings.FOOT_EXTRA_M * float(p.sy) if p.get("foot", false) else 0.0
		var c := Vector2i(roundi(float(p.o.x) * 2.0), roundi(float(p.o.z) * 2.0))
		var landed := false
		for y: float in tops[c]:
			if absf(y - foot) < 0.3:
				landed = true
		if landed:
			continue
		var ax: Vector3 = p.ax
		var at := Vector3(p.o.x, foot, p.o.z) + ax * -1.35 + Vector3(p.n.x, 0.0, p.n.y) * 0.55
		var ray: Dictionary = city.ground_at(at.x, at.z, foot + 2.0, true)
		if not ray.hit:
			# no collider under it (a tile at the ring's edge): not judged
			st.footUnknown += 1
			continue
		st.footChecked += 1
		# over 0: the ground lies under the floor; a first flight reaches down `extra` further
		var over := foot - extra - float(ray.y)
		var row := {"x": snappedf(at.x, 0.1), "y": snappedf(foot, 0.01), "z": snappedf(at.z, 0.1), "ground": snappedf(float(ray.y), 0.01),
			"yard": p.get("yard", false), "first": p.get("foot", false)}
		if over > 0.1:
			st.floating += 1
			if (st.bad as Array).size() < 16:
				(st.bad as Array).append(row.merged({"why": "foot %.2f m over the ground" % over}))
		elif over < -(extra + 0.6):
			# the floor under the flight more than 0.6 m under the street: steps buried
			st.sunk += 1
			if (st.bad as Array).size() < 16:
				(st.bad as Array).append(row.merged({"why": "floor %.2f m under the ground" % -(over + extra)}))


## A board as the kit shader draws it: {o, n, piece, kit, text, trade (of its cell), room (its bay's), picked}, or {}.
static func _sign(bt: BoardTrades, p: Dictionary, piece: String, part: String) -> Dictionary:
	var kit := str(p.kit)
	var a := float(p.a)
	var room := int(Rooms.decode(a)[1])
	var pick := Rooms.pick_of(a)
	var o: Vector3 = p.o
	var v1 := _hash12(_f(floorf(o.x * 4.0) * 0.37 + 0.5), _f(floorf(o.z * 4.0) * 0.37 + 0.5))
	var v2 := _hash12(_f(floorf(o.x * 4.0) * 0.23 + floorf(o.y * 2.0) * 1.7), _f(floorf(o.z * 4.0) * 0.23 + 3.1))
	var g := Facade.G_VERT if piece == "vboard" else (Facade.G_SMALL if piece == "blade" else int(BoardTrades.FRONT[piece]))
	var slot := 3 if piece == "blade" else 0
	var cell := -1
	var tg := g
	if room >= 0 and room < BoardTrades.ROOM_SLOTS and (piece in Facade.FRONT or piece == "blade"):
		var res := bt.cells_for(kit, BoardTrades.BLADE if piece == "blade" else g, room)
		var cells: Array = res[1]
		if not cells.is_empty():
			var k := pick if pick >= 0 else int(v2 * cells.size() * 0.9999)
			cell = int(cells[clampi(k, 0, cells.size() - 1)])
			tg = Facade.G_SMALL if piece == "blade" else int(res[0])
	if cell < 0:
		var gn: int = Facade.GROUP_CELLS[g]
		cell = pick % gn if pick >= 0 else (int(v2 * gn * 0.9999) + int(v1 * 7.0) * slot + slot * 3) % gn
	var gname: String = ["fascia", "flex", "glow", "wall", "vertical", "enamel", "small", "notice"][tg]
	var trades: Array = (bt.cells.get(kit, {}) as Dictionary).get(gname, []) if tg in [0, 1, 2, 6] else []
	return {"o": o, "n": p.n, "piece": piece, "kit": kit, "part": part, "text": bt.text(kit, tg, cell), "cell": cell,
		"trade": str(trades[cell]) if cell < trades.size() else "", "room": Rooms.ROOMS[room] if room >= 0 and room < Rooms.ROOMS.size() else "",
		"picked": pick >= 0}


## The faces of a board piece with no shop behind it as the kit shader draws them: [[text, trade of its cell]] (with a
## seed: the NO_SHOP cells; else the bay hash of every board).
static func _faces(bt: BoardTrades, p: Dictionary, piece: String) -> Array:
	var kit := str(p.kit)
	var pick := Rooms.pick_of(float(p.a))
	var o: Vector3 = p.o
	var v1 := _hash12(_f(floorf(o.x * 4.0) * 0.37 + 0.5), _f(floorf(o.z * 4.0) * 0.37 + 0.5))
	var v2 := _hash12(_f(floorf(o.x * 4.0) * 0.23 + floorf(o.y * 2.0) * 1.7), _f(floorf(o.z * 4.0) * 0.23 + 3.1))
	var out := []
	for gs: Array in Facade.SLOTS.get(piece, []):
		var g := int(gs[0])
		var slot := int(gs[1])
		var tg := 3 if g == 6 else g
		var cell := -1
		if pick >= 0:
			var ns := bt.no_shop(kit, tg)
			if ns.is_empty() and tg <= 2:
				# a flex or glow group that names only shops: the painted boards that name none (the shader's fall back)
				ns = bt.no_shop(kit, 0)
				g = 0
				tg = 0
			if not ns.is_empty():
				cell = int(ns[Facade.face_index(pick, slot, ns.size())])
		if cell < 0:
			var gn: int = Facade.GROUP_CELLS[g]
			cell = (int(v2 * gn * 0.9999) + int(v1 * 7.0) * slot + slot * 3) % gn
		var trades: Array = (bt.cells.get(kit, {}) as Dictionary).get(BoardTrades.GROUPS[tg], [])
		out.append([bt.text(kit, g, cell), str(trades[cell]) if cell < trades.size() else ""])
	return out


static func _twins(bd: Dictionary, signs: Array) -> void:
	var grid := {}
	var twin := {}
	for i in signs.size():
		var s: Dictionary = signs[i]
		bd.signs += 1
		if s.picked:
			bd.picked += 1
		# the trade rule: a front board and a blade over a shop name its trade; a blade over a door names no shop
		var wrong := false
		if s.piece in Facade.FRONT and s.room != "" and s.room != "home":
			wrong = s.trade != s.room
		elif s.piece == "blade":
			wrong = (s.trade != s.room) if str(s.part) != "gf_door" and s.room != "" else s.trade != ""
		if wrong:
			bd.wrongTrade += 1
			if (bd.bad as Array).size() < 12:
				(bd.bad as Array).append({"why": "trade", "piece": s.piece, "x": snappedf(s.o.x, 0.1), "z": snappedf(s.o.z, 0.1), "room": s.room, "cellTrade": s.trade, "text": s.text})
		var c := Vector2i(floori(float(s.o.x) / Facade.TWIN_M), floori(float(s.o.z) / Facade.TWIN_M))
		for dx in range(-1, 2):
			for dz in range(-1, 2):
				for j: int in grid.get(c + Vector2i(dx, dz), []):
					var t: Dictionary = signs[j]
					# (a shop's blade may repeat its own front board: one shop, one name)
					var same_bay: bool = (t.o as Vector3).distance_to(s.o) < 0.3 and (t.piece == "blade") != (s.piece == "blade")
					if t.text == s.text and not same_bay and (t.n as Vector2).dot(s.n) > Facade.TWIN_FACING and Vector2(float(t.o.x) - s.o.x, float(t.o.z) - s.o.z).length() < Facade.TWIN_M:
						bd.twins += 1
						twin[i] = true
						twin[j] = true
						if (bd.twinList as Array).size() < 10:
							(bd.twinList as Array).append({"why": "twin", "text": s.text, "a": [snappedf(s.o.x, 0.1), snappedf(s.o.y, 0.1), snappedf(s.o.z, 0.1), s.piece],
								"b": [snappedf(t.o.x, 0.1), snappedf(t.o.y, 0.1), snappedf(t.o.z, 0.1), t.piece]})
		if not grid.has(c):
			grid[c] = []
		(grid[c] as Array).append(i)
	bd.twinBoards = twin.size()


## The far shells of the live tiles: their sign bays (bay by floor, from the facade UV area) whose UV runs against the
## wall (drawn turned back since P2-434) and above the sign floors (`floors`, the shell material's shell_sign_floors;
## null before P2-434: no limit).
static func shells(b: RefCounted, at: Variant, radius: float) -> Dictionary:
	var lib: RefCounted = b.lib
	var mats := {}
	for m: Variant in (lib.shell_materials as Dictionary).values():
		mats[m] = true
	var floors: Variant = null
	var flip: Variant = null
	for m: ShaderMaterial in mats:
		floors = m.get_shader_parameter("shell_sign_floors")
		flip = m.get_shader_parameter("shell_sign_flip")
	var top := 99 if floors == null else int(floors)
	var out := {"signFloors": floors, "flip": flip, "bays": 0.0, "backBays": 0.0, "upperBays": 0.0, "upperSignBays": 0.0, "mirroredBays": 0.0}
	for node: Node in (b.root as Node).get_children():
		var mi := node as MeshInstance3D
		if mi == null or mi.mesh == null:
			continue
		for s in mi.mesh.get_surface_count():
			var mat: Material = mi.get_surface_override_material(s)
			if mat == null:
				mat = mi.mesh.surface_get_material(s)
			if not mats.has(mat) and mat != lib.shell_material:
				continue
			_shell_surface(mi, s, at, radius, top, out)
	# a far board on a wall whose UV runs back is drawn mirrored unless the shader turns it (shell_sign_flip, P2-434)
	out.mirroredBays = 0.0 if flip == null or bool(flip) else float(out.backBays)
	for k: String in ["bays", "backBays", "upperBays", "upperSignBays", "mirroredBays"]:
		out[k] = snappedf(float(out[k]), 0.1)
	return out


static func _shell_surface(mi: MeshInstance3D, s: int, at: Variant, radius: float, top: int, out: Dictionary) -> void:
	var arr := mi.mesh.surface_get_arrays(s)
	var vs: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
	var uvs: PackedVector2Array = arr[Mesh.ARRAY_TEX_UV] if arr[Mesh.ARRAY_TEX_UV] != null else PackedVector2Array()
	if uvs.is_empty():
		return
	var idx: PackedInt32Array = arr[Mesh.ARRAY_INDEX] if arr[Mesh.ARRAY_INDEX] != null else PackedInt32Array()
	var tri := idx.size() / 3 if not idx.is_empty() else vs.size() / 3
	var xf := mi.global_transform
	for t in tri:
		var ia := idx[t * 3] if not idx.is_empty() else t * 3
		var ib := idx[t * 3 + 1] if not idx.is_empty() else t * 3 + 1
		var ic := idx[t * 3 + 2] if not idx.is_empty() else t * 3 + 2
		var pa := xf * vs[ia]
		var pb := xf * vs[ib]
		var pc := xf * vs[ic]
		var nrm := (pb - pa).cross(pc - pa)
		if nrm.length() < 1e-6:
			continue
		nrm = nrm.normalized()
		if absf(nrm.y) > 0.7:
			continue
		var ua: Vector2 = uvs[ia]
		var ub: Vector2 = uvs[ib]
		var uc: Vector2 = uvs[ic]
		if minf(ua.y, minf(ub.y, uc.y)) < 0.0 or (maxf(ua.x, maxf(ub.x, uc.x)) <= 0.0 and maxf(ua.y, maxf(ub.y, uc.y)) <= 0.0):
			continue
		var cen := (pa + pb + pc) / 3.0
		if at is Array and radius > 0.0 and Vector2(cen.x - float(at[0]), cen.z - float(at[1])).length() > radius:
			continue
		# the facade UV's gradient along the wall (its tangent as the shader takes it: up cross the outward normal)
		var tng := Vector3.UP.cross(nrm).normalized()
		var e1 := Vector2((pb - pa).dot(tng), pb.y - pa.y)
		var e2 := Vector2((pc - pa).dot(tng), pc.y - pa.y)
		var du1 := ub.x - ua.x
		var du2 := uc.x - ua.x
		var det := e1.x * e2.y - e2.x * e1.y
		if absf(det) < 1e-9:
			continue
		var du_dalong := (du1 * e2.y - du2 * e1.y) / det
		var area := absf((ub - ua).x * (uc - ua).y - (uc - ua).x * (ub - ua).y) * 0.5
		var upper := _area_above(ua, ub, uc, float(top) + 1.0)
		var above3 := _area_above(ua, ub, uc, 3.0)
		out.bays = float(out.bays) + area
		out.upperBays = float(out.upperBays) + above3
		# the bays above floor 2 that may draw a board: up to the material's sign floors (all of them before P2-434)
		out.upperSignBays = float(out.upperSignBays) + maxf(above3 - upper, 0.0)
		if du_dalong < 0.0:
			out.backBays = float(out.backBays) + area - upper
	return


## The UV area of a triangle above v = y0 (its part clipped to the half plane).
static func _area_above(a: Vector2, b: Vector2, c: Vector2, y0: float) -> float:
	var poly := [a, b, c]
	var clip := []
	for i in 3:
		var p: Vector2 = poly[i]
		var q: Vector2 = poly[(i + 1) % 3]
		var pin := p.y >= y0
		var qin := q.y >= y0
		if pin:
			clip.append(p)
		if pin != qin:
			var t := (y0 - p.y) / (q.y - p.y)
			clip.append(p.lerp(q, t))
	var area := 0.0
	for i in clip.size():
		var p: Vector2 = clip[i]
		var q: Vector2 = clip[(i + 1) % clip.size()]
		area += p.x * q.y - q.x * p.y
	return absf(area) * 0.5


## The kit shader's hash12 in 32 bit floats (surface_b.gdshaderinc), so the census draws the cell the GPU draws.
static func _hash12(px: float, py: float) -> float:
	var x := _f(_fract(_f(px * 0.1031)))
	var y := _f(_fract(_f(py * 0.1031)))
	var z := x
	var d := _f(_f(_f(x * _f(y + 33.33)) + _f(y * _f(z + 33.33))) + _f(z * _f(x + 33.33)))
	x = _f(x + d)
	y = _f(y + d)
	z = _f(z + d)
	return _fract(_f(_f(x + y) * z))


static func _fract(v: float) -> float:
	return _f(v - floorf(v))


static func _f(v: float) -> float:
	return PackedFloat32Array([v])[0]
