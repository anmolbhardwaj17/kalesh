## Goods at the open shop doors of the golden street, by the shop's trade (P2-767, harness/design/GOLDEN_FINISH_PLAN.md
## row 13; owner 2026-12-02: the street needs "shop, peopl and all", shops with goods). One placement rule: inside the
## golden corridor every shop with a trade puts its trade's goods out on its step (by day out at the door; the kit
## shader takes them in with the shutter, so at night they stand behind it); outside the corridor the kits' own spill
## shares stay (buildings.gd cells_of). The kinds are the kit's spill pieces (kit_goods.gd: rack, cartons, sacks, drums,
## pipes) and the goods a trade needs that the kit had none of: library kinds (game/world/props/kinds/goods_*.gd through
## the intake) stood on the step by the shop bay's transform (`items`, `place`); the kit shader cannot take those in, so
## `tick` hides a library item (and switches off its body) while its shop's shutter is down, by the same shop hours
## (shop_hours.gd) the shader draws. A library kind under the critic bar stays off the street (PENDING) unless the run
## names it in DRESS_PREVIEW (a builder's look, as the plot pass's P2-353 preview). Data and maths safe on any thread;
## `place` and `tick` on the main thread.
extends RefCounted

const ShopHours := preload("res://world/kits/shop_hours.gd")
const Rooms := preload("res://world/kits/interior_rooms.gd")
const Placer := preload("res://world/props/prop_placer.gd")

## the golden corridor with the Chowk mouth in world metres [x0, x1, z0, z1] (harness/data/zone_views.json PD-01 box_km
## [0.6, 0.74, 4.62, 4.88]: x = km x * 1000 + 621.6, z = -(km y * 1000) + 467.2)
const BOX := [1221.6, 1361.6, -4412.8, -4152.8]
## the goods of each trade (interior_rooms.gd ROOMS), first the kinds it prefers; read from the owner photos 03 and 04
## and the dated area board: a cloth or tailor's shop hangs a rail of suits and saris at the door, a dry fruit and spice
## shop sets out its open jute sacks, a phone or electronics shop and a chemist stack their boxed stock, a bookshop its
## bundles, a utensils shop its steel, a hardware shop its drums and pipes
const TRADE_GOODS := {
	"cloth": ["rack"], "tailor": ["rack"], "dryfruit": ["sacks"], "phones": ["cartons"], "chemist": ["cartons"],
	"bookshop": ["goods_books", "cartons"], "utensils": ["cartons"], "hardware": ["drums", "pipes", "cartons"],
	"jeweller": ["goods_showcase"],
}
## the library goods kinds (the rest are kit spill pieces)
const LIBRARY := ["goods_books", "goods_showcase"]
## library kinds still under the critic bar: off the street unless DRESS_PREVIEW names them
const PENDING := ["goods_books", "goods_showcase"]
## where a library kind stands in the shop module's frame (x along the wall, y up, z out of it): on the shop's step
## (y 0.18, z 0 to 0.55, kit_modules.gd _shop), its back 0.04 m off the shutter line
const STEP := Vector3(0.0, 0.18, 0.3)
## the cell of one placer group (metres, the tile's frame)
const CELL_M := 8.0

## the library goods the last placement stood at shop doors: Vector2i(world x, z in decimetres) -> kind (the census)
static var placed := {}
## the placed groups: [{node (a placer group), tile (its tile's holder), rows: {kind: [[world origin of the shop, custom
## a, kit late, xf]]}}]
static var _holders: Array = []
static var _shut_at := -1.0
static var _laid: Variant = null


## The library kinds this run lays: every kind out of PENDING, and the PENDING ones DRESS_PREVIEW names.
static func laid() -> Array:
	if _laid == null:
		var pv := OS.get_environment("DRESS_PREVIEW").split(",", false)
		var out := []
		for k: String in LIBRARY:
			if not k in PENDING or k in pv:
				out.append(k)
		_laid = out
	return _laid


## True inside the golden corridor (world metres).
static func in_corridor(wx: float, wz: float) -> bool:
	return wx >= BOX[0] and wx <= BOX[1] and wz >= BOX[2] and wz <= BOX[3]


## The goods kind a shop of trade `trade` puts out from the kinds `available` to its kit, `h` in 0..1 picking among
## several, or "" for none.
static func pick(trade: String, available: Array, h: float) -> String:
	var kinds := []
	for k: String in TRADE_GOODS.get(trade, []):
		if k in available:
			kinds.append(k)
	# a library kind the trade lists first is its own goods: the kit's stand-in only without it
	if not kinds.is_empty() and str(kinds[0]) in LIBRARY:
		return kinds[0]
	if kinds.is_empty():
		return ""
	return kinds[mini(int(h * kinds.size()), kinds.size() - 1)]


## True when goods kind `kind` belongs to trade `trade` (the census's match check).
static func trade_fits(kind: String, trade: String) -> bool:
	return kind in TRADE_GOODS.get(trade, [])


## The library goods item of a shop bay in the corridor, or {}: `xf` the bay's transform in the tile frame, `code` its
## room, `kit` its kit, `kit_kinds` the spill kinds the kit has (buildings.gd cells_of).
static func item(xf: Transform3D, code: int, kit: String, kit_kinds: Array) -> Dictionary:
	if code < 0 or code >= Rooms.ROOMS.size():
		return {}
	var avail := kit_kinds + laid()
	var k := pick(Rooms.ROOMS[code], avail, 0.0)
	if not k in LIBRARY:
		return {}
	var bx := xf.basis.x.normalized()
	var bz := xf.basis.z.normalized()
	# the kind's front (-Z) faces out of the shop: its +Z into the shop, its +X to the bay's left seen from outside
	var t := Transform3D(Basis(-bx, Vector3.UP, -bz), xf * STEP)
	return {"id": k, "xf": t, "shop": xf.origin, "ca": Rooms.encode(0.0, code), "late": ShopHours.late_of(kit)}


## Puts a tile's library goods under `root` (main thread); `origin` the tile's. Returns the holder or null. The items go
## in 8 m cells, one prop placer group a cell: a MultiMesh's visibility range measures to the middle of its instances'
## box, so one group a tile showed a shop's goods at their far level from 1.5 m (P2-767 round 2).
static func place(root: Node3D, tile_id: String, origin: Vector3, its: Array) -> Node3D:
	if its.is_empty():
		return null
	var holder := Node3D.new()
	holder.name = "door_goods_%s" % tile_id
	holder.position = origin
	root.add_child(holder)
	var cells := {}
	for it: Dictionary in its:
		var o: Vector3 = (it.xf as Transform3D).origin
		var key := Vector2i(floori(o.x / CELL_M), floori(o.z / CELL_M))
		if not cells.has(key):
			cells[key] = []
		(cells[key] as Array).append(it)
	for key: Vector2i in cells:
		var group: Node3D = Placer.place(holder, cells[key], "DoorGoods_%d_%d" % [key.x, key.y], "door_goods")
		var rows := {}
		for it: Dictionary in cells[key]:
			var w: Vector3 = origin + (it.shop as Vector3)
			if not rows.has(it.id):
				rows[it.id] = []
			(rows[it.id] as Array).append([w, float(it.ca), float(it.late), it.xf])
			placed[Vector2i(roundi(w.x * 10.0), roundi(w.z * 10.0))] = str(it.id)
		_holders.append({"node": group, "tile": holder, "rows": rows})
	_shut_at = -1.0
	return holder


## Shows a library item while its shop is open and hides it (and its body) while the shutter is down; runs when the
## hour's kit_shut changes (ShopHours.current, set by the style with the project global).
static func tick() -> void:
	var ks := ShopHours.current
	if absf(ks - _shut_at) < 0.0005 or _holders.is_empty():
		return
	_shut_at = ks
	var keep := []
	for h: Dictionary in _holders:
		var node: Node3D = h.node
		if not is_instance_valid(node):
			continue
		keep.append(h)
		var rows: Dictionary = h.rows
		var shut := {}
		for k: String in rows:
			var flags := []
			for r: Array in rows[k]:
				flags.append(ShopHours.shut(r[0], r[1], ks, r[2]) > 0.5)
			shut[k] = flags
		for n: Node in node.get_children():
			var mmi := n as MultiMeshInstance3D
			if mmi != null and mmi.has_meta("prop_kind"):
				var k := str(mmi.get_meta("prop_kind"))
				var fl: Array = shut.get(k, [])
				for i in mini(fl.size(), mmi.multimesh.instance_count):
					var x: Transform3D = rows[k][i][3]
					mmi.multimesh.set_instance_transform(i, Transform3D(Basis.from_scale(Vector3.ZERO), x.origin) if fl[i] else x)
			var body := n as StaticBody3D
			if body != null:
				var parts := body.name.rsplit("_", true, 1)
				var bk := parts[0].trim_prefix("body_")
				var fl2: Array = shut.get(bk, [])
				var bi := int(parts[1]) if parts.size() > 1 else -1
				if bi >= 0 and bi < fl2.size():
					body.collision_layer = 0 if fl2[bi] else 1
	_holders = keep


## Forgets a disposed tile's goods (the census keys of its shops).
static func forget(node: Node3D) -> void:
	for h: Dictionary in _holders:
		if h.tile == node:
			for k: String in h.rows:
				for r: Array in h.rows[k]:
					var w: Vector3 = r[0]
					placed.erase(Vector2i(roundi(w.x * 10.0), roundi(w.z * 10.0)))
	_holders = _holders.filter(func(h: Dictionary) -> bool: return h.tile != node)
