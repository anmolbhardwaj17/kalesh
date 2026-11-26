## Shop and window interiors by trade (P2-056): which room each shop opening and upper window of the area kits shows,
## drawn by interior mapping in the kit shader (surface_b.gdshaderinc, part code ROOM) from the owner's one-point
## perspective room images (public/assets/textures/tex_interior_<room>[_night].webp, loaded by interior_images.gd).
## A shop takes its trade from its area (the kit's TRADES, from the P2-078 layout studies) so that no two neighbouring
## shops in a row show the same room; an upper window takes a home, an office or stays dark. The choice is made per
## tile on the placements (buildings.gd cells_of) and rides in the MultiMesh custom data with the wear (`encode`), so
## a rebake that keeps a bay keeps its room: the draw reads its place and floor index, never its height (P2-190), so a
## ground-only rebake changes no room. The goods a shop puts out on the pavement follow its trade (`spill`).
## Pure data and maths: safe on any thread; the tests call it on the test tiles.
extends RefCounted

const Modules := preload("res://world/kits/kit_modules.gd")

## the room images, in the order of the texture array layers (day layers 0..N-1, night layers N..2N-1)
const ROOMS := ["bookshop", "chemist", "cloth", "dryfruit", "hardware", "home", "hotel_reception", "jeweller", "office",
	"phones", "sweet", "tailor", "tea_stall", "utensils"]
## a window with no room: dark glass by day, unlit at night
const DARK := 30
## the back wall of each room image as (x0, y0, x1, y1) in image fractions (v down), measured on the day images; the
## image's frame is the room's open front. The shader maps a ray's hit in the room box onto the image by perspective.
## (P2-320: cloth, jeweller, sweet, phones and tea_stall re-measured to the floor line under the back wall; the shader's one
## pinhole camera needs the back wall's real foot, the top of a back counter set the floor too high)
const BACK := {
	"bookshop": [0.25, 0.29, 0.76, 0.73], "chemist": [0.22, 0.23, 0.78, 0.81], "cloth": [0.26, 0.25, 0.75, 0.685],
	"dryfruit": [0.26, 0.26, 0.73, 0.7], "hardware": [0.26, 0.27, 0.72, 0.78], "home": [0.2, 0.14, 0.82, 0.74],
	"hotel_reception": [0.2, 0.21, 0.75, 0.69], "jeweller": [0.25, 0.25, 0.75, 0.7], "office": [0.22, 0.15, 0.75, 0.72],
	"phones": [0.256, 0.2625, 0.75, 0.694], "sweet": [0.2, 0.24, 0.8, 0.7], "tailor": [0.24, 0.21, 0.76, 0.68],
	"tea_stall": [0.25, 0.24, 0.76, 0.79], "utensils": [0.26, 0.21, 0.74, 0.75],
}
## (P2-320) The solid things standing on each shop room's floor, up to three a room, as boxes in the room's own frame
## (x 0 left to 1 right, y 0 ceiling to 1 floor, z 0 the open front to 1 the back wall): [x0, x1, z0, z1, top y]; each
## stands on the floor. The shader meets the view ray with them before the room's walls and colours the hit through
## the same pinhole as the walls, so a gaddi, a counter or a table keeps its height from any angle instead of lying
## flat on the floor as a ramp (the owner's "the inside is going down", 2026-11-24). Measured on the day images through
## that pinhole (front faces, floor lines and top edges; harness/design/reference/owner/2026-11-24_shops).
const PROPS := {
	"cloth": [[0.0, 1.0, 0.13, 0.83, 0.95], [0.27, 0.71, 0.89, 1.0, 0.805]],
	"jeweller": [[0.03, 0.97, 0.17, 0.79, 0.955], [0.02, 0.45, 0.95, 1.0, 0.775]],
	"sweet": [[0.0, 0.3, 0.0, 0.94, 0.626], [0.66, 0.99, 0.59, 1.0, 0.69]],
	"phones": [[0.0, 0.13, 0.0, 1.0, 0.64], [0.87, 1.0, 0.0, 1.0, 0.64]],
	"utensils": [[0.0, 0.13, 0.0, 0.91, 0.72]],
	"bookshop": [[0.32, 0.67, 0.12, 0.26, 0.73]],
	"tailor": [[0.81, 1.0, 0.0, 1.0, 0.725], [0.0, 0.25, 0.02, 0.86, 0.67]],
	"dryfruit": [[0.0, 0.2, 0.0, 0.5, 0.7], [0.8, 1.0, 0.0, 0.5, 0.7]],
	"tea_stall": [[0.0, 0.2, 0.0, 0.35, 0.78], [0.75, 1.0, 0.0, 0.35, 0.78]],
}
## images with lettering in them (shop names): never mirrored
const LETTERED := ["cloth", "jeweller", "sweet"]
## the trades of each kit's shops and how common they are (harness/design/areas/<area>_layout.md "Ground floor"):
## Chandni Chowk main road saris, sweets, electronics, jewellers; the galis dry fruit and spice (Khari Baoli), books (Nai
## Sarak), silver (Dariba), trims (Kinari); Paharganj clothes, chemists, tailors, cafes, travel and money change, hotel
## desks; GB Road hardware and machinery; Janpath clothes, brass, jewellery; Connaught Place clothes, phones, banks,
## booksellers, chemists, sweets; ITO offices with a chemist, phone shop or tea counter at the foot.
const TRADES := {
	"bazaar": {"cloth": 4.0, "sweet": 2.0, "phones": 2.0, "jeweller": 2.0, "chemist": 1.0, "utensils": 1.0, "tailor": 1.0, "dryfruit": 1.0, "bookshop": 0.5},
	"gali": {"dryfruit": 3.0, "bookshop": 2.0, "jeweller": 2.0, "cloth": 2.0, "utensils": 1.5, "tea_stall": 1.0, "tailor": 1.0, "sweet": 1.0, "hardware": 1.0},
	"hotel": {"cloth": 3.0, "chemist": 2.0, "hotel_reception": 2.0, "tailor": 1.5, "tea_stall": 1.5, "phones": 1.5, "office": 1.0, "bookshop": 0.5, "jeweller": 0.5},
	"hardware": {"hardware": 6.0, "utensils": 1.5, "tea_stall": 1.0, "chemist": 0.7, "office": 0.7, "dryfruit": 0.5},
	"market": {"cloth": 3.0, "jeweller": 2.0, "utensils": 1.5, "tailor": 1.0, "bookshop": 1.0, "phones": 1.0, "tea_stall": 0.7},
	"colonnade": {"cloth": 3.0, "phones": 2.0, "jeweller": 1.5, "bookshop": 1.5, "chemist": 1.5, "sweet": 1.5, "office": 1.5, "tailor": 1.0, "hotel_reception": 0.5},
	"office": {"office": 3.0, "chemist": 1.5, "phones": 1.5, "tea_stall": 1.5, "bookshop": 1.0, "sweet": 1.0},
	"lutyens": {"office": 1.0, "home": 1.0, "bookshop": 1.0},
}
## what the upper windows of each kit look into ("dark": no room, an empty godown or a store room). The owner expects
## lived-in windows (P2-056 attempt 2): about one in ten to one in seven stays dark; the curtains (shader) and the night
## lit share vary the rest.
const UPPER := {
	"bazaar": {"home": 3.0, "office": 1.5, "dark": 0.6},
	"gali": {"home": 5.0, "office": 0.5, "dark": 0.6},
	"hotel": {"home": 4.0, "office": 0.5, "dark": 0.5},
	"hardware": {"home": 3.0, "office": 1.5, "dark": 0.8},
	"market": {"office": 2.0, "home": 1.5, "dark": 0.5},
	"colonnade": {"office": 4.0, "home": 0.5, "dark": 0.6},
	"office": {"office": 5.0, "dark": 0.8},
	"lutyens": {"home": 4.0, "office": 1.0, "dark": 0.5},
}
## the goods a shop of each trade stacks on its step and the pavement (kit_goods.gd kinds; kit pieces goods_<kind>)
## (P2-313: a cloth or tailor's shop of a kit with the garment rail shows its suits and saris at the step, two in three)
const SPILL := {
	"hardware": ["drums", "pipes", "cartons"], "dryfruit": ["sacks"], "utensils": ["cartons"], "phones": ["cartons"],
	"cloth": ["rack", "rack", "cartons"], "chemist": ["cartons"], "bookshop": ["cartons"], "tailor": ["rack"],
}
## room classes (the vertex colour green of a ROOM quad, kit_modules.gd)
const SHOP := 0
const WINDOW := 1
## (P2-350) The shops drawn as real folded rooms (folded_rooms.gd: a recess cut in the shell and a box room of five
## panels from the trade's unfolded box net image, room_nets.gd): kit -> the parts that fold. Their room code rides in
## the custom data plus FOLD (`encode(wear, code + FOLD)`), which tells the kit shader to drop the module's interior
## mapped room quad; every reader of the code takes FOLD off (`decode`, shop_hours.gdshaderinc shop_room). The other
## kits' shops and every upper window keep the shader rooms of P2-320.
const FOLDED := {"bazaar": ["gf_shop"]}
const FOLD := 32
## (P2-434) the room bits of a code, the room a sign piece with a pick and no room carries, and the pick's unit
const ROOM_BITS := 31
const NO_ROOM := 31
const PICK := 64


static func index_of(room: String) -> int:
	return ROOMS.find(room)


## The class of room a module part of a kit draws: SHOP, WINDOW or -1 (no room part).
static func class_of(kit: String, part: String) -> int:
	var r: Array = Modules.RECIPES.get(kit, {}).get(part, Modules.DEFAULT.get(part, ["", {}]))
	var design: String = r[0]
	var o: Dictionary = r[1]
	match design:
		"shop", "arcade":
			return SHOP
		"colonnade":
			return SHOP if o.get("shop", true) else WINDOW
		"window", "strip", "glass", "plain", "balcony", "jharokha":
			return WINDOW
	return -1


## A number in [0, 1) from a bay's place on the map (x, z, metres) and its floor index (P2-190: not its height, so a
## rebake that only moves the ground keeps every room).
static func _hash(x: float, z: float, floor_i: int, salt: int) -> float:
	var h := hash(Vector4i(roundi(x * 4.0), roundi(z * 4.0), floor_i, salt))
	return (float(h & 0xffff) + 0.5) / 65536.0


## The floor index of each bay (P2-190): its rank, lowest first, among the bays of its column (the same place along
## the wall, within 0.25 m, and the same facing); bays less than 0.5 m apart in height share a floor. A ground change
## lifts or drops a whole building, so the ranks stay. Pure.
static func floors(items: Array) -> PackedInt32Array:
	var out := PackedInt32Array()
	out.resize(items.size())
	var cols := {}
	for i in items.size():
		var it: Dictionary = items[i]
		var key := Vector4i(roundi(float(it.x) * 4.0), roundi(float(it.z) * 4.0), roundi(float(it.nx) * 8.0), roundi(float(it.nz) * 8.0))
		if not cols.has(key):
			cols[key] = []
		(cols[key] as Array).append(i)
	for key: Vector4i in cols:
		var col: Array = cols[key]
		col.sort_custom(func(a: int, b: int) -> bool: return float(items[a].y) < float(items[b].y))
		var f := 0
		var last := float(items[col[0]].y)
		for j: int in col:
			var y := float(items[j].y)
			if y - last > 0.5:
				f += 1
				last = y
			out[j] = f
	return out


## The rooms of a weight table in a weighted random order for one bay (an exponential race: each room's draw is
## -log(u) / weight, smallest first), so the first is the bay's own pick and the rest its fallbacks.
static func _order(table: Dictionary, x: float, z: float, floor_i: int) -> Array:
	var keyed := []
	var i := 0
	for room: String in table:
		var w := float(table[room])
		if w > 0.0:
			var u := _hash(x, z, floor_i, 7919 + i * 104729)
			keyed.append([-log(u) / w, room])
		i += 1
	keyed.sort_custom(func(a: Array, b: Array) -> bool: return float(a[0]) < float(b[0]))
	var out := []
	for k: Array in keyed:
		out.append(k[1])
	return out


static func _code(room: String) -> int:
	return DARK if room == "dark" else index_of(room)


## Rooms for a list of bays: each item {x, y, z (the bay origin, metres), nx, nz (the wall's outward normal), w (bay
## width, metres), kit, cls (SHOP or WINDOW)}. Answers one room code per item (index into ROOMS, DARK, or -1 when the
## class is -1). Shops: the bay's weighted pick from its kit's TRADES, unless a neighbouring shop in the same row (same
## facing, same floor, side by side) already shows it; then the next of its order. Windows: the weighted pick of UPPER.
## The draw reads the bay's place and floor index (`floors`), never its height (P2-190). (P2-362) `allowed`: kit ->
## {room code: true}, the shop rooms whose trade has a front board in the kit's sign atlas (board_trades.gd); a shop of a
## kit listed there takes only those, so its board can always name its trade. Left out, every trade of TRADES.
static func assign(items: Array, allowed: Dictionary = {}) -> PackedInt32Array:
	var out := PackedInt32Array()
	out.resize(items.size())
	out.fill(-1)
	var fl := floors(items)
	# a grid of 6 m cells for the neighbour search
	var grid := {}
	for i in items.size():
		var it: Dictionary = items[i]
		if int(it.cls) != SHOP:
			continue
		var key := Vector2i(floori(float(it.x) / 6.0), floori(float(it.z) / 6.0))
		if not grid.has(key):
			grid[key] = []
		(grid[key] as Array).append(i)
	for i in items.size():
		var it: Dictionary = items[i]
		var cls := int(it.cls)
		var x := float(it.x)
		var z := float(it.z)
		if cls == WINDOW:
			var up: Dictionary = UPPER.get(str(it.kit), UPPER["gali"])
			out[i] = _code(str(_order(up, x, z, fl[i])[0]))
			continue
		if cls != SHOP:
			continue
		var trades: Dictionary = TRADES.get(str(it.kit), TRADES["bazaar"])
		var taken := {}
		for j: int in neighbours(items, grid, i, fl):
			if out[j] >= 0:
				taken[out[j]] = true
		var order := _order(trades, x, z, fl[i])
		var ok: Dictionary = allowed.get(str(it.kit), {})
		if not ok.is_empty():
			var kept := []
			for room: String in order:
				if ok.has(_code(room)):
					kept.append(room)
			if not kept.is_empty():
				order = kept
		var pick := _code(str(order[0]))
		for room: String in order:
			if not taken.has(_code(room)):
				pick = _code(room)
				break
		out[i] = pick
	return out


## The shops side by side with shop i in its row: same facing (normals within about 18 degrees), same floor index
## (`fl`, from `floors`; not the height, which a ground change moves), on the same wall line (within 0.6 m of it) and
## touching or nearly (centres within 0.75 of the two widths along the wall).
static func neighbours(items: Array, grid: Dictionary, i: int, fl: PackedInt32Array) -> Array:
	var it: Dictionary = items[i]
	var x := float(it.x)
	var z := float(it.z)
	var nx := float(it.nx)
	var nz := float(it.nz)
	var out := []
	var c := Vector2i(floori(x / 6.0), floori(z / 6.0))
	for dx in range(-1, 2):
		for dz in range(-1, 2):
			for j: int in grid.get(c + Vector2i(dx, dz), []):
				if j == i:
					continue
				var o: Dictionary = items[j]
				if float(o.nx) * nx + float(o.nz) * nz < 0.95 or fl[j] != fl[i]:
					continue
				var ddx := float(o.x) - x
				var ddz := float(o.z) - z
				var across := absf(ddx * nx + ddz * nz)
				var along := absf(ddx * nz - ddz * nx)
				if across < 0.6 and along < 0.75 * (float(it.w) + float(o.w)) and along > 0.05:
					out.append(j)
	return out


## The goods kind a shop of room `code` stacks out front, from the kinds its kit has meshes for, or "" for none; `h` in
## 0..1 picks among several.
static func spill(code: int, available: Array, h: float) -> String:
	if code < 0 or code >= ROOMS.size():
		return ""
	var kinds := []
	for k: String in SPILL.get(ROOMS[code], []):
		if k in available:
			kinds.append(k)
	if kinds.is_empty():
		return ""
	return kinds[mini(int(h * kinds.size()), kinds.size() - 1)]


## The fourth custom data float of a module instance: the wear (0..1) plus twice the room code plus one (0: no room).
## The code is bits: the room (0..30, ROOM_BITS), FOLD (32) for a folded shop, and from PICK (64) up the board cell a sign
## piece was given plus one (P2-434 facade_logic.gd, `with_pick`); every reader takes the room from the low bits.
static func encode(wear: float, code: int) -> float:
	return wear if code < 0 else wear + 2.0 * float(code + 1)


## [wear, room code or -1] back from the custom data float (the shader does the same; FOLD and the pick are taken off).
static func decode(a: float) -> Array:
	var r := floori(a * 0.5)
	if a >= 2.0 and absf(a - 2.0 * r) <= 1.0001:
		var room := (r - 1) & ROOM_BITS
		return [a - 2.0 * r, -1 if room == NO_ROOM else room]
	return [a, -1]


## (P2-434) A room code with a sign's board pick on it (a bay with no room keeps NO_ROOM in the room bits).
static func with_pick(code: int, pick: int) -> int:
	var c := code if code >= 0 else NO_ROOM
	return (c & (ROOM_BITS | FOLD)) + PICK * (pick + 1)


## (P2-434) The board pick of a custom data float, or -1 for none (the shader's bay hash then picks the cell).
static func pick_of(a: float) -> int:
	if a < 2.0:
		return -1
	return ((floori(a * 0.5) - 1) / PICK) - 1


## (P2-350) True when the custom data float is a folded shop's (its code carries FOLD).
static func is_folded(a: float) -> bool:
	return a >= 2.0 and ((floori(a * 0.5) - 1) & FOLD) != 0


## (P2-350) True when the part of the kit is drawn as a folded room.
static func folds(kit: String, part: String) -> bool:
	return part in FOLDED.get(kit, [])


## (P2-350) The rooms a folded shop can show (the trades of the folded kits), in ROOMS order: the trades the room nets
## load (room_nets.gd), one block of layers each.
static func net_rooms() -> Array:
	var out := []
	for r: String in ROOMS:
		for kit: String in FOLDED:
			if TRADES.get(kit, {}).has(r) and not r in out:
				out.append(r)
	return out


## (P2-350) The pinhole of a room image (the shader's room_uv, one camera for both axes): the image point of `h`, a point
## of the room box over its size (x 0 left to 1 right, y 0 ceiling to 1 floor, z 0 the open front to 1 the back wall),
## from the back wall rect `b` (x0, y0, x1, y1). The stand-in nets unfold the photo through it, and the props of a
## stand-in room sample it.
static func photo_uv(h: Vector3, b: Array) -> Vector2:
	var bs := Vector2(maxf(float(b[2]) - float(b[0]), 0.05), maxf(float(b[3]) - float(b[1]), 0.05))
	var bxy := Vector2(float(b[0]), float(b[1]))
	var den := bxy + Vector2.ONE - Vector2(float(b[2]), float(b[3]))
	var c := Vector2(bxy.x / maxf(den.x, 1e-3), bxy.y / maxf(den.y, 1e-3))
	var r := maxf(bs.x, bs.y)
	var p := bxy + Vector2(h.x, h.y) * bs
	return c + (p - c) / (r + (1.0 - r) * h.z)


## The back wall rects of every room in ROOMS order (the shader's room_back uniform), padded to 16.
static func back_rects() -> PackedVector4Array:
	var out := PackedVector4Array()
	for r: String in ROOMS:
		var b: Array = BACK[r]
		out.append(Vector4(b[0], b[1], b[2], b[3]))
	while out.size() < 16:
		out.append(Vector4(0.25, 0.25, 0.75, 0.75))
	return out


## (P2-320) The prop boxes of every room for the shader, three a room in ROOMS order padded to 16 rooms: `room_prop`
## (x0, x1, z0, z1 each box; an empty slot has x0 = x1 = 0) and `room_prop_top` (the three boxes' top y a room).
static func prop_boxes() -> PackedVector4Array:
	var out := PackedVector4Array()
	for i in 16:
		var boxes: Array = PROPS.get(ROOMS[i], []) if i < ROOMS.size() else []
		for j in 3:
			if j < boxes.size():
				var b: Array = boxes[j]
				out.append(Vector4(b[0], b[1], b[2], b[3]))
			else:
				out.append(Vector4.ZERO)
	return out


static func prop_tops() -> PackedVector4Array:
	var out := PackedVector4Array()
	for i in 16:
		var boxes: Array = PROPS.get(ROOMS[i], []) if i < ROOMS.size() else []
		var t := Vector4(1, 1, 1, 1)
		for j in mini(boxes.size(), 3):
			t[j] = float(boxes[j][4])
		out.append(t)
	return out


## The room ids whose images the shader reads by layer: day ids then night ids.
static func image_ids() -> Array:
	var out := []
	for r: String in ROOMS:
		out.append("tex_interior_%s" % r)
	for r: String in ROOMS:
		out.append("tex_interior_%s_night" % r)
	return out


## Bit flags per room for the shader (room_flags uniform): 1 lettered (never mirrored).
static func flags() -> PackedInt32Array:
	var out := PackedInt32Array()
	for r: String in ROOMS:
		out.append(1 if r in LETTERED else 0)
	while out.size() < 16:
		out.append(0)
	return out
