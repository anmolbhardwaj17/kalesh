## The no-combat zones' part of the hook combat(cmd, opts) (P2-1165, docs/GAME_HOOKS.md "No-combat zones"): reading
## the zones of game/data/no_combat_zones.json in play (combat/combat_protect.gd, combat/zone_quiet.gd). Read only:
## nothing here moves a body or presses a key.
##   zone {id, from: [x, z], mark}   the zone `id` (default the one the player stands in) in world metres: {id, name,
##                    kind, centre [x, z], outline [[x, z], ...], box [x0, z0, x1, z1]}; with from (world metres) the
##                    nearest point of its edge to from, the outward normal there (compass degrees) and the points 2 m
##                    inside and 2 m outside it (`edge`). Always: player {zone, entries, refused, shown, lowered} (the
##                    player's quiet ground), counts {id: {moves, refused}} (combat:move and combat:refused events per
##                    fighter since the last mark; mark true starts the count again), lines (the caption line player's
##                    current line id and text).
##   zonelanes {id: 'raj_ghat_q1210083', ids}   the lane pieces of the tiles under the zone, read straight from the tile
##                    files (any streamed ring), that touch its outline (a point inside or a segment crossing it):
##                    {zone, tiles, pieces (read), inside (the ids), byCls {cls: n}, roads (each piece inside of a
##                    traffic class: {id, of (its lane in the bake's lanes.json), kind, cls, tile}), ringRoad (the pieces inside of class trunk or
##                    trunk_link, or whose lane or path id (`of`) is in ids: the tiles carry no road names, so the
##                    caller names the Ring Road's ids, harness/data/fixtures/ring_road_<zone>.json from
##                    tools/combat/ring_road_fixture.mjs; near Raj Ghat the bake classes it secondary), named (pieces
##                    read whose id is in ids), bakeHash (the tiles' bake), ringNearestM (the nearest point of such a
##                    piece to the outline, metres; 0 inside)}
extends Node

const TileReader := preload("res://world/streaming/tile_reader.gd")
const Lanes := preload("res://world/systems/lanes.gd")
const CityIndex := preload("res://world/streaming/city_index.gd")
const TRUNK := ["trunk", "trunk_link"]
## Classes that are no road for traffic (the `roads` list leaves them out).
const WALK := ["pedestrian", "footway", "path", "service", "steps", ""]

## The core event index the counts start from.
var _mark := 0


func hook(cmd: String, host: Node, fighter: Node, o: Dictionary) -> Dictionary:
	var frame: Variant = _frame(host)
	match cmd:
		"zone":
			if bool(o.get("mark", false)):
				_mark = host.core.events.size()
			var zid := str(o.get("id", fighter.quiet.zone))
			var out := {"player": fighter.quiet.info(), "counts": _counts(host), "lines": _lines()}
			if zid != "":
				var z := _zone(host, zid)
				if z.is_empty():
					return {"ok": false, "error": "combat(zone): no zone %s" % zid}
				out.merge(_world_zone(z, frame, o.get("from")))
			return {"ok": true, "result": out}
		"zonelanes":
			var z := _zone(host, str(o.get("id", "raj_ghat_q1210083")))
			if z.is_empty():
				return {"ok": false, "error": "combat(zonelanes): no zone %s" % o.get("id", "")}
			var ids := {}
			for v: Variant in o.get("ids", []):
				ids[str(v)] = true
			return {"ok": true, "result": lanes_in(z, frame, ids)}
	return {"ok": false, "error": "combat(%s)" % cmd}


func _frame(host: Node) -> Variant:
	if host.frame != null:
		return host.frame
	var ws: Node = get_tree().get_first_node_in_group("world_stream")
	return ws.get("frame") if ws != null else null


static func _zone(host: Node, zid: String) -> Dictionary:
	for z: Dictionary in host.core.protect.zones:
		if str(z.id) == zid:
			return z
	return {}


## A block point of the zone in world metres.
static func _w(frame: Variant, block: String, p: Vector2) -> Vector2:
	if frame == null:
		return p
	var w: Dictionary = frame.block_to_world(block, p.x, p.y)
	return Vector2(float(w.x), float(w.z))


static func _world_zone(z: Dictionary, frame: Variant, from: Variant) -> Dictionary:
	var pts := PackedVector2Array()
	for p: Vector2 in z.outline:
		pts.append(_w(frame, str(z.block), p))
	var c := Vector2.ZERO
	var box := Rect2(pts[0], Vector2.ZERO)
	for p in pts:
		c += p
		box = box.expand(p)
	c /= float(pts.size())
	var out := {"id": z.id, "name": z.name, "centre": [snappedf(c.x, 0.01), snappedf(c.y, 0.01)],
		"outline": Array(pts).map(func(p: Vector2) -> Array: return [snappedf(p.x, 0.01), snappedf(p.y, 0.01)]),
		"box": [box.position.x, box.position.y, box.end.x, box.end.y]}
	if from is Array and (from as Array).size() >= 2:
		var f := Vector2(float(from[0]), float(from[1]))
		var best := Vector2.ZERO
		var best_d := INF
		var tan := Vector2.RIGHT
		for i in pts.size():
			var a := pts[i - 1]
			var b := pts[i]
			var q := Geometry2D.get_closest_point_to_segment(f, a, b)
			if q.distance_to(f) < best_d:
				best_d = q.distance_to(f)
				best = q
				tan = (b - a).normalized()
		var n := Vector2(-tan.y, tan.x)
		if Geometry2D.is_point_in_polygon(best + n * 0.5, pts):
			n = -n
		out["edge"] = {"point": [best.x, best.y], "normalDeg": snappedf(rad_to_deg(atan2(n.x, -n.y)), 0.1),
			"inside": [best.x - n.x * 2.0, best.y - n.y * 2.0], "outside": [best.x + n.x * 2.0, best.y + n.y * 2.0],
			"fromM": snappedf(best_d, 0.01)}
	return out


func _counts(host: Node) -> Dictionary:
	var out := {}
	var ev: Array = host.core.events
	for i in range(mini(_mark, ev.size()), ev.size()):
		var e: Dictionary = ev[i]
		var t := str(e.type)
		if t != "combat:move" and t != "combat:refused":
			continue
		var id := str(e.data.get("id", ""))
		if not out.has(id):
			out[id] = {"moves": 0, "refused": 0}
		out[id]["moves" if t == "combat:move" else "refused"] += 1
	return out


func _lines() -> Dictionary:
	var l := get_node_or_null("/root/Lines")
	if l == null or l.get("model") == null:
		return {}
	var cur: Dictionary = l.model.current
	return {"id": str(cur.get("id", "")), "text": str(cur.get("hinglish", "")), "seq": int(l.model.seq)}


## The lane pieces of the tiles under zone z that touch its outline (R-244).
func lanes_in(z: Dictionary, frame: Variant, ids: Dictionary = {}) -> Dictionary:
	var ws: Node = get_tree().get_first_node_in_group("world_stream")
	var index: RefCounted = ws.get("index") if ws != null else null
	if index == null:
		return {"error": "no tile index (the city scene)"}
	var pts := PackedVector2Array()
	for p: Vector2 in z.outline:
		pts.append(_w(frame, str(z.block), p))
	var box := Rect2(pts[0], Vector2.ZERO)
	for p in pts:
		box = box.expand(p)
	var lanes: RefCounted = Lanes.new()
	var keys: Array[Vector2i] = []
	for key: Vector2i in index.tiles:
		var tr := Rect2(Vector2(key.x, key.y) * float(index.size), Vector2.ONE * float(index.size))
		if tr.intersects(box.grow(1.0)):
			keys.append(key)
			lanes.prefix[key] = CityIndex.lane_prefix(index, key)
	var n := 0
	var inside: Array = []
	var ring: Array = []
	var by_cls := {}
	var trunk_near := INF
	var roads: Array = []
	var found := 0
	for key in keys:
		var tile: Dictionary = TileReader.read(index.path(key))
		if not bool(tile.get("ok", false)):
			continue
		var part: Dictionary = lanes.prepare(tile)
		for pc: Dictionary in part.pieces:
			n += 1
			var lp := PackedVector2Array()
			for v: Vector3 in pc.pts:
				lp.append(Vector2(v.x, v.z))
			var cls := str(pc.cls)
			var named := ids.has(str(pc.of))
			if named:
				found += 1
			if cls in TRUNK or named:
				for q in lp:
					trunk_near = minf(trunk_near, 0.0 if Geometry2D.is_point_in_polygon(q, pts) else _edge_d(q, pts))
			if not _touches(lp, pts):
				continue
			inside.append(str(pc.id))
			by_cls[cls] = int(by_cls.get(cls, 0)) + 1
			if not cls in WALK:
				roads.append({"id": str(pc.id), "of": str(pc.of), "kind": str(pc.kind), "cls": cls, "tile": str(pc.tile)})
			if cls in TRUNK or named:
				ring.append(str(pc.id))
	return {"zone": z.id, "tiles": keys.map(func(k: Vector2i) -> String: return "%d_%d" % [k.x, k.y]), "pieces": n,
		"inside": inside, "byCls": by_cls, "roads": roads, "ringRoad": ring,
		"named": found, "bakeHash": str(index.bake_hash),
		"ringNearestM": snappedf(trunk_near, 0.01) if trunk_near < INF else -1.0}


static func _touches(lp: PackedVector2Array, poly: PackedVector2Array) -> bool:
	for i in lp.size():
		if Geometry2D.is_point_in_polygon(lp[i], poly):
			return true
		if i > 0:
			for j in poly.size():
				if Geometry2D.segment_intersects_segment(lp[i - 1], lp[i], poly[j - 1], poly[j]) != null:
					return true
	return false


static func _edge_d(q: Vector2, poly: PackedVector2Array) -> float:
	var d := INF
	for j in poly.size():
		d = minf(d, q.distance_to(Geometry2D.get_closest_point_to_segment(q, poly[j - 1], poly[j])))
	return d
