## (P2-362) The trade each shop sign names. The front board groups of every kit's sign atlas (fascia, flex and glow:
## kit_pieces.gd G_FASCIA, G_FLEX, G_GLOW) hold cells by the shop trade they name (interior_rooms.gd ROOMS), allotted by
## tools/kits/make_signs.mjs from the kit's trades and written to textures/board_trades.json. A shop's front board
## (kit_modules.gd PIECES slot front) draws one of its room's trade cells of its own group (the kit shader's sign_trade
## table, surface_b.gdshaderinc), else the trade's painted board cells (a glow box or a flex sheet of a kit with more
## trades than the group has cells); a trade with no cell at all is never given to a kit's shop (interior_rooms.gd
## assign, `allowed`). The small board standing out over a shop (the blade, G_SMALL slot 3) names the shop's trade
## (P2-434, look judge PD-01: a clinic blade over a sari shop read as the shop's board; a business with no shop room, a
## clinic or a coaching class upstairs, hangs its blade over the stair door: facade_logic.gd candidates).
## Urban logic: a shop faces the street with the sign of its trade. Built on the main thread with the module library;
## only read after that.
extends RefCounted

const Rooms := preload("res://world/kits/interior_rooms.gd")
const PATH := "res://world/kits/textures/board_trades.json"
## the groups in the order of the shader's sign_trade table: the front groups (sign group ids G_FASCIA 0, G_FLEX 1,
## G_GLOW 2), then the blade's small boards
const GROUPS := ["fascia", "flex", "glow", "small"]
## the front board pieces and their table group
const FRONT := {"board": 0, "board_tilt": 0, "board_lamp": 0, "flex": 1, "glow": 2}
## the blade: its table group
const BLADE := 3
## room slots of the table (the shader's room arrays are 16 long)
const ROOM_SLOTS := 16
## (P2-434) the table's room slot (no room uses it) of the cells that name no shop trade: the boards of a wall with no
## shop behind it (kit_modules.gd wallboards, overboard; the boards over a stair door) name the businesses up the
## stair, a clinic, a repairer, a coaching class (look judge PD-01 v10: shop names on a wall with no shop)
const NO_SHOP := 15
## the most cells of one entry the shader table holds (three ints of six)
const MAX_CELLS := 18

## kit -> PackedInt32Array(16 * 4): per [room * 4 + group] the bit mask of the cells a sign of that group over a shop of
## that room may draw: the cells that name the room's trade (for the blade too, P2-434)
var masks := {}
## kit -> {trade: weight}: the trades the cells were allotted for (the copy of interior_rooms.gd TRADES)
var trades := {}
## kit -> group id -> [trade or "" per cell]
var cells := {}
## kit -> {room code: true}: the shop rooms whose trade has a board (interior_rooms.gd assign gives a shop no other)
var allowed := {}
## (P2-434) kit -> group id -> [the Latin text of each cell] (boards.json), for the twin rule (facade_logic.gd)
var texts := {}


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
					if t == Rooms.ROOMS[r]:
						m[r * GROUPS.size() + gi] |= 1 << c
				if t == "":
					m[NO_SHOP * GROUPS.size() + gi] |= 1 << c
			by[GROUPS[gi]] = names
		cells[kit] = by
		masks[kit] = m
		var ok := {}
		for r in mini(Rooms.ROOMS.size(), ROOM_SLOTS):
			if m[r * GROUPS.size()] != 0:
				ok[r] = true
		allowed[kit] = ok
	_texts(path.get_base_dir().path_join("boards.json"))


## The Latin text of every cell of the kits' sign atlases (boards.json, written with the atlases by make_signs.mjs).
func _texts(path: String) -> void:
	var f := FileAccess.open(path, FileAccess.READ)
	if f == null:
		return
	var d: Variant = JSON.parse_string(f.get_as_text())
	if not d is Dictionary or not (d as Dictionary).get("kits") is Dictionary:
		return
	var groups := ["fascia", "flex", "glow", "wall", "vertical", "enamel", "small", "notice"]
	for kit: String in d.kits:
		var by := {}
		for c: Dictionary in (d.kits[kit] as Dictionary).get("cells", []):
			var gi := groups.find(str(c.get("group", "")))
			if gi < 0:
				continue
			if not by.has(gi):
				by[gi] = {}
			by[gi][int(c.get("cell", 0))] = str((c.get("text", {}) as Dictionary).get("latn", "")).to_lower()
		texts[kit] = by


## The Latin text (lower case) of a cell of sign group `g` (kit_pieces.gd G_FASCIA .. G_NOTICE) in a kit's atlas, or
## "kit:g:cell" when it has none (a cell is then only its own twin).
func text(kit: String, g: int, cell: int) -> String:
	var t := str(((texts.get(kit, {}) as Dictionary).get(g, {}) as Dictionary).get(cell, ""))
	return t if t != "" else "%s:%d:%d" % [kit, g, cell]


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


## (P2-434) The cells of table group `grp` that name no shop trade, lowest first (the NO_SHOP entry the shader picks
## the boards of a wall with no shop from).
func no_shop(kit: String, grp: int) -> Array:
	var m: PackedInt32Array = masks.get(kit, PackedInt32Array())
	if m.is_empty() or grp < 0 or grp >= GROUPS.size():
		return []
	return bits(m[NO_SHOP * GROUPS.size() + grp])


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
