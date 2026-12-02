## (P2-362) The trade each shop sign names. The front board groups of every kit's sign atlas (fascia, flex and glow:
## kit_pieces.gd G_FASCIA, G_FLEX, G_GLOW) hold cells by the shop trade they name (interior_rooms.gd ROOMS), allotted by
## tools/kits/make_signs.mjs from the kit's trades and written to textures/board_trades.json. A shop's front board
## (kit_modules.gd PIECES slot front) draws one of its room's trade cells of its own group (the kit shader's sign_trade
## table, surface_b.gdshaderinc), else the trade's painted board cells (a glow box or a flex sheet of a kit with more
## trades than the group has cells); a trade with no cell at all is never given to a kit's shop (interior_rooms.gd
## assign, `allowed`). The small board standing out over a shop (the blade, G_SMALL slot 3) names the shop's trade or a
## business that is no shop room (a clinic, a repairer, a coaching class upstairs), never another shop's trade.
## Urban logic: a shop faces the street with the sign of its trade. Built on the main thread with the module library;
## only read after that.
extends RefCounted

const Rooms := preload("res://world/kits/interior_rooms.gd")
const PATH := "res://world/kits/textures/board_trades.json"
## the groups in the order of the shader's sign_trade table: the front groups (sign group ids G_FASCIA 0, G_FLEX 1,
## G_GLOW 2), then the blade's small boards
const GROUPS := ["fascia", "flex", "glow", "small"]
## the front board pieces and their table group
const FRONT := {"board": 0, "board_goose": 0, "board_tilt": 0, "board_lamp": 0, "flex": 1, "glow": 2}
## the blade: its table group
const BLADE := 3
## room slots of the table (the shader's room arrays are 16 long)
const ROOM_SLOTS := 16
## the most cells of one entry the shader table holds (three ints of six)
const MAX_CELLS := 18

## kit -> PackedInt32Array(16 * 4): per [room * 4 + group] the bit mask of the cells a sign of that group over a shop of
## that room may draw: for the front groups the cells that name the room's trade, for the blade those and the cells
## that name no shop trade
var masks := {}
## kit -> {trade: weight}: the trades the cells were allotted for (the copy of interior_rooms.gd TRADES)
var trades := {}
## kit -> group id -> [trade or "" per cell]
var cells := {}
## kit -> {room code: true}: the shop rooms whose trade has a board (interior_rooms.gd assign gives a shop no other)
var allowed := {}


func _init(path := PATH) -> void:
	var f := FileAccess.open(path, FileAccess.READ)
	if f == null:
		# the boards then draw the bay's hash cell, as before P2-362
		push_warning("board_trades: no %s (run node tools/kits/make_textures.mjs --signs-only)" % path)
		return
	var d: Variant = JSON.parse_string(f.get_as_text())
	if not d is Dictionary or not (d as Dictionary).get("kits") is Dictionary:
		push_warning("board_trades: %s is not a board trade table" % path)
		return
	for kit: String in d.kits:
		var k: Dictionary = d.kits[kit]
		trades[kit] = k.get("trades", {})
		var m := PackedInt32Array()
		m.resize(ROOM_SLOTS * GROUPS.size())
		var by := {}
		for gi in GROUPS.size():
			var list: Array = (k.get("cells", {}) as Dictionary).get(GROUPS[gi], [])
			var names := []
			for c in mini(list.size(), 31):
				var t: String = list[c] if list[c] is String else ""
				names.append(t)
				for r in mini(Rooms.ROOMS.size(), ROOM_SLOTS):
					if t == Rooms.ROOMS[r] or (gi == BLADE and t == ""):
						m[r * GROUPS.size() + gi] |= 1 << c
			by[GROUPS[gi]] = names
		cells[kit] = by
		masks[kit] = m
		var ok := {}
		for r in mini(Rooms.ROOMS.size(), ROOM_SLOTS):
			if m[r * GROUPS.size()] != 0:
				ok[r] = true
		allowed[kit] = ok


## The table of a kit for the shader's `sign_trade` uniform (surface_b.gdshaderinc sign_pick): per [room * 4 + group]
## four ints, the count of cells and their numbers, six of 5 bits an int, lowest first (at most MAX_CELLS); all 0 for a
## kit with no table (its boards draw the bay's hash cell).
func table(kit: String) -> PackedInt32Array:
	var out := PackedInt32Array()
	out.resize(ROOM_SLOTS * GROUPS.size() * 4)
	var m: PackedInt32Array = masks.get(kit, PackedInt32Array())
	for e in m.size():
		var cs := bits(m[e])
		out[e * 4] = cs.size()
		for k in cs.size():
			out[e * 4 + 1 + k / 6] |= int(cs[k]) << (5 * (k % 6))
	return out


## What a sign of table group `grp` (0 fascia, 1 flex, 2 glow front boards, 3 the blade) over a bay of room code `room` in
## `kit` can draw, as the shader picks it: [group, [cells]]; a front board with no cell of the trade in its own group
## draws the trade's painted board cells (group 0); [grp, []] when there are none (the shader keeps the bay's hash cell).
func cells_for(kit: String, grp: int, room: int) -> Array:
	var m: PackedInt32Array = masks.get(kit, PackedInt32Array())
	if m.is_empty() or room < 0 or room >= ROOM_SLOTS or grp < 0 or grp >= GROUPS.size():
		return [grp, []]
	var n := GROUPS.size()
	var g := grp
	var mask := m[room * n + grp]
	if mask == 0 and grp != BLADE:
		mask = m[room * n]
		if mask != 0:
			g = 0
	return [g, bits(mask)]


## The set bits of a mask, lowest first, at most MAX_CELLS (the shader's sign_pick takes the k-th of them).
static func bits(mask: int) -> Array:
	var out := []
	for b in 31:
		if (mask >> b) & 1 and out.size() < MAX_CELLS:
			out.append(b)
	return out


## (P2-756) A bay's place along its wall, as the kit shader computes it (surface_b.gdshaderinc vertex, k_ord): the bay
## origin over the bay width (a module is a 3 m bay in its frame, scaled by its transform) on the wall's direction,
## plus 0 to 59 by the wall line. The front board of a shop takes the cell `pick_ord(ord, n)` of its trade's n cells,
## so the next bay along a wall takes the next cell: two neighbouring shops of one trade never hang the same board.
static func bay_ordinal(xf: Transform3D) -> float:
	var ax := Vector2(xf.basis.x.x, xf.basis.x.z)
	var aw := maxf(ax.length(), 1e-4)
	var al := ax / aw
	var o := Vector2(xf.origin.x, xf.origin.z)
	var wall := floorf(o.dot(Vector2(-al.y, al.x)) * 0.5)
	return floorf(o.dot(al) / (3.0 * aw) + 0.5) + floorf(_hash12(Vector2(wall, floorf(atan2(al.y, al.x) * 8.0))) * 60.0)


## (P2-756) The index into a trade's n cells of a board at bay ordinal `ord` (the shader's sign_pick_ord).
static func pick_ord(ord: float, n: int) -> int:
	return int(fposmod(ord, float(n))) if n > 0 else -1


## The shader's hash12 (surface_b.gdshaderinc), for bay_ordinal.
static func _hash12(p: Vector2) -> float:
	var p3 := Vector3(p.x, p.y, p.x) * 0.1031
	p3 = Vector3(p3.x - floorf(p3.x), p3.y - floorf(p3.y), p3.z - floorf(p3.z))
	var d := p3.dot(Vector3(p3.y, p3.z, p3.x) + Vector3(33.33, 33.33, 33.33))
	p3 += Vector3(d, d, d)
	var v := (p3.x + p3.y) * p3.z
	return v - floorf(v)
