## Quiet ground (P2-371; respect rule, GAME.md "Places of worship": never a combat arena, no mission arena, no mocking
## sign or prop). The ground of every place of worship of the landmark list: its plot (the kit's footprint, else a disc
## round its position) and a margin beyond it for its forecourt and steps; a memorial its kit builds beside it (the
## fountain chowk before Gurdwara Sis Ganj Sahib) is quiet too. Missions, fights, chases and set pieces ask `at` before
## they put an arena, a spawn or a fight on the ground; the dressing keeps stalls and carts off it.
## Pure: the zones from a parsed landmarks.json list (tile_index.gd `landmarks`), world metres (x east, z south).
extends RefCounted

## The forecourt and the steps beyond a plot's outline (m): a gurudwara's steps reach about 2 m from its front, its
## counters and urns a few metres more.
const MARGIN_M := 6.0
## A place of worship with no footprint in the file: a disc this wide round its position (m).
const POINT_R := 20.0
## A memorial its kit builds (the fountain chowk): a disc this wide round it (m), its enclosure and the walk round it.
const MEMORIAL_R := 6.5


## [{id, ring: PackedVector2Array (world x, z; empty for a disc), c: Vector2, r: float (disc radius, or the margin)}]
static func zones(landmarks: Array) -> Array:
	var out := []
	for lm: Variant in landmarks:
		if not (lm is Dictionary) or not bool(lm.get("worship", false)) or not (lm.get("pos") is Array):
			continue
		var p: Array = lm.pos
		var c := Vector2(float(p[0]), float(p[2]))
		var id := str(lm.get("id", ""))
		var ring := PackedVector2Array()
		var kit: Variant = lm.get("kit")
		if kit is Dictionary:
			var src: Variant = kit.get("footprint")
			if not (src is Array) or (src as Array).size() < 3:
				src = (kit.body[0] if kit.get("body") is Array and not (kit.body as Array).is_empty() else null)
			if src is Array:
				for q: Variant in src:
					ring.append(c + Vector2(float(q[0]), float(q[1])))
			var g: Variant = kit.get("gurudwara")
			if g is Dictionary and g.get("fountain") is Array:
				var f: Array = g.fountain
				out.append({"id": id + ":memorial", "ring": PackedVector2Array(), "c": c + Vector2(float(f[0]), float(f[2])), "r": MEMORIAL_R})
		if ring.size() >= 3:
			out.append({"id": id, "ring": ring, "c": c, "r": MARGIN_M})
		else:
			out.append({"id": id, "ring": ring, "c": c, "r": POINT_R})
	return out


## The id of the quiet zone that holds the world point (x, z), or "" when it is open ground.
static func at(zone_list: Array, x: float, z: float) -> String:
	var q := Vector2(x, z)
	for zn: Dictionary in zone_list:
		var ring: PackedVector2Array = zn.ring
		if ring.is_empty():
			if q.distance_to(zn.c) <= float(zn.r):
				return str(zn.id)
			continue
		if Geometry2D.is_point_in_polygon(q, ring) or _edge_distance(ring, q) <= float(zn.r):
			return str(zn.id)
	return ""


static func _edge_distance(ring: PackedVector2Array, q: Vector2) -> float:
	var best := INF
	for k in ring.size():
		var a := ring[k]
		var b := ring[(k + 1) % ring.size()]
		best = minf(best, q.distance_to(Geometry2D.get_closest_point_to_segment(q, a, b)))
	return best
