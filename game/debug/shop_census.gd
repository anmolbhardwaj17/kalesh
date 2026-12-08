## (P2-435) The shop census by hour of the live city: debug hook city('shops', {at: [x, z], radiusM, box, hours, list}).
## Every shop front (a kit module of design "shop") of the streamed tiles within radiusM of `at`, open or shut at each
## hour by the shop hours the kit shader draws (game/world/kits/shop_hours.gd, the copy of shop_hours.gdshaderinc): the
## hour's light from the day curve (game/render/day_cycle.gd), its kit_shut, and each shop's shutter from its bay's
## place and its trade. A shop counts open when its shutter is less than half down. Reads only.
extends RefCounted

const ShopHours := preload("res://world/kits/shop_hours.gd")
const DayCycle := preload("res://render/day_cycle.gd")
const Rooms := preload("res://world/kits/interior_rooms.gd")
const DoorGoods := preload("res://world/kits/door_goods.gd")
const HOURS := [7.0, 8.0, 10.0, 12.0, 15.0, 18.0, 19.0, 20.0, 21.0, 22.0, 0.0]


## {shops, byKit: {kit: n}, byTrade: {trade: n}, hours: [{hour, kitShut, open, share, openByKit, lampsKept (P2-781: shut
## shops whose board lamps, if their board has any, stay on)}], list (with `list`: per shop {x, z, kit, trade, shut: [per
## hour], lampKept: [per hour]})}
static func run(city: Node, o: Dictionary) -> Dictionary:
	var b: RefCounted = city.get("buildings")
	if b == null or b.get("root") == null:
		return {"ok": false, "error": "city(shops): no buildings system in this city"}
	var lib: RefCounted = b.lib
	# (A/B) {pool: true|false} turns the open shops' pools on the walk on or off first (module_library.gd set_shop_pool)
	if o.has("pool"):
		lib.set_shop_pool(bool(o.pool))
	var at: Variant = o.get("at", null)
	var r2 := float(o.get("radiusM", 0.0))
	r2 *= r2
	# (or a box [x0, x1, z0, z1] in world metres: the golden corridor, harness/data/zone_views.json box_km)
	var box: Variant = o.get("box", null)
	var hours: Array = o.get("hours", HOURS)
	var shuts := []
	for h: Variant in hours:
		shuts.append(ShopHours.kit_shut(DayCycle.at(float(h))))
	var opened := []
	opened.resize(hours.size())
	opened.fill(0)
	# per hour, kit -> open fronts
	var kit_open := []
	# (P2-781) per hour, shut shops whose board lamps stay on (shop_hours.gd lamp_kept)
	var kept := []
	for k in hours.size():
		kit_open.append({})
		kept.append(0)
	var rep := {"shops": 0, "byKit": {}, "byTrade": {}, "hours": [], "list": []}
	# (P2-767) the goods out at each shop's door: the kit's spill pieces (kit_goods.gd) share the shop bay's transform, the
	# library goods (door_goods.gd) stand at it; both keyed by the bay's place to the decimetre
	var goods := {}
	for n: Node in (b.root as Node).get_children():
		var gm := n as MultiMeshInstance3D
		if gm == null or not gm.has_meta("module") or gm.multimesh == null or not str(gm.get_meta("module")).contains(".goods_"):
			continue
		var gk := str(gm.get_meta("module")).get_slice(".goods_", 1)
		for i in gm.multimesh.instance_count:
			var q := gm.global_transform * gm.multimesh.get_instance_transform(i).origin
			goods[Vector2i(roundi(q.x * 10.0), roundi(q.z * 10.0))] = gk
	for key: Vector2i in DoorGoods.placed:
		goods[key] = DoorGoods.placed[key]
	# (P2-562) {modules: true} with at and radiusM: every ground floor module near the point by id and design (what
	# draws a shutter that the census does not count as a shop)
	if o.get("modules", false) and at is Array and r2 > 0.0:
		rep["modules"] = _modules(b.root as Node, lib, Vector2(float(at[0]), float(at[1])), r2)
	for n: Node in (b.root as Node).get_children():
		var mmi := n as MultiMeshInstance3D
		if mmi == null or not mmi.has_meta("module") or mmi.multimesh == null:
			continue
		var mid := str(mmi.get_meta("module"))
		if str(lib.design_of.get(mid, "")) != "shop":
			continue
		var kit := str(lib.kit_of.get(mid, mid.get_slice(".", 0)))
		var mm := mmi.multimesh
		for i in (mm.visible_instance_count if mm.visible_instance_count >= 0 else mm.instance_count):
			var p := mmi.global_transform * mm.get_instance_transform(i).origin
			if at is Array and r2 > 0.0 and Vector2(p.x - float(at[0]), p.z - float(at[1])).length_squared() > r2:
				continue
			if box is Array and (p.x < float(box[0]) or p.x > float(box[1]) or p.z < float(box[2]) or p.z > float(box[3])):
				continue
			var ca := mm.get_instance_custom_data(i).a
			var room := ShopHours.shop_room(ca)
			var trade: String = Rooms.ROOMS[room] if room >= 0 and room < Rooms.ROOMS.size() else ""
			rep.shops = int(rep.shops) + 1
			rep.byKit[kit] = int(rep.byKit.get(kit, 0)) + 1
			rep.byTrade[trade] = int(rep.byTrade.get(trade, 0)) + 1
			var row := []
			var lamps := []
			for k in hours.size():
				var s := ShopHours.shut(p, ca, float(shuts[k]), ShopHours.late_of(kit))
				row.append(snappedf(s, 0.01))
				var lit := s >= 0.5 and ShopHours.lamp_kept(p, ShopHours.board_late_of(kit), ShopHours.signs_late(float(hours[k])))
				lamps.append(lit)
				if lit:
					kept[k] = int(kept[k]) + 1
				if s < 0.5:
					opened[k] = int(opened[k]) + 1
					kit_open[k][kit] = int(kit_open[k].get(kit, 0)) + 1
			if o.get("list", false):
				var ib := mmi.global_transform.basis * mm.get_instance_transform(i).basis
				var nv := ib.z.normalized()
				var gk: String = goods.get(Vector2i(roundi(p.x * 10.0), roundi(p.z * 10.0)), "")
				(rep.list as Array).append({"x": snappedf(p.x, 0.01), "y": snappedf(p.y, 0.01), "z": snappedf(p.z, 0.01), "kit": kit, "trade": trade, "shut": row, "lampKept": lamps,
					"goods": gk, "goodsTrade": DoorGoods.trade_fits(gk, trade) if gk != "" else false,
					"out": [snappedf(nv.x, 0.01), snappedf(nv.z, 0.01)], "det": snappedf(ib.determinant(), 0.01)})
	for k in hours.size():
		var n_shops := maxi(int(rep.shops), 1)
		(rep.hours as Array).append({"hour": hours[k], "kitShut": snappedf(float(shuts[k]), 0.001), "open": opened[k],
			"share": snappedf(float(opened[k]) / float(n_shops), 0.001), "openByKit": kit_open[k], "lampsKept": kept[k]})
	rep["pool"] = bool(lib.shop_pool)
	return {"ok": true, "result": rep}


## (P2-562) The module counts near a point: {"<module id> <design>": n} for the instances under 6 m up from the lowest one
## (the ground floor bays and what hangs on them).
static func _modules(root: Node, lib: RefCounted, at: Vector2, r2: float) -> Dictionary:
	var out := {}
	for n: Node in root.get_children():
		var mmi := n as MultiMeshInstance3D
		if mmi == null or mmi.multimesh == null:
			continue
		var mid := str(mmi.get_meta("module", mmi.name))
		var mm := mmi.multimesh
		for i in mm.instance_count:
			var p := mmi.global_transform * mm.get_instance_transform(i).origin
			if Vector2(p.x - at.x, p.z - at.y).length_squared() > r2:
				continue
			var k := "%s %s" % [mid, str(lib.design_of.get(mid, "?"))]
			out[k] = int(out.get(k, 0)) + 1
	return out
