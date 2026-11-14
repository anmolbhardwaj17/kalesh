## Where the street lamps of the streamed city stand (P2-052, P2-075; game/render/street_lamps.gd draws and lights
## them): poles on the kerb side of the outermost lane of every car road at grade, one every SPACING metres, and
## bracket lamps on the walls of galis and car-free streets, from the lane graph of the loaded tiles. A stand-in until
## the street furniture kit (P2-036) places lamps from the bake. Static: no state.
extends RefCounted

const Meshes := preload("res://render/street_lamp_meshes.gd")
## Old Delhi (Shahjahanabad, from Kashmere Gate to Delhi Gate, Chandni Chowk, Jama Masjid, Daryaganj) and Paharganj:
## [lat min, lat max, lon min, lon max].
const OLD_CITY := [[28.6455, 28.668, 77.2155, 77.2455], [28.639, 28.648, 77.205, 77.2175]]
const SPACING := 30.0
## Old city poles are sparse and uneven (owner photo gb_road/07: one lamp, a long dark stretch, the next): only the
## stations in every other OLD_CELL metre square of a checkerboard keep their pole, so pools stand apart with dark
## between them (P2-075 round 3: a pole every 30 m on both kerbs lit a narrow street end to end).
const OLD_CELL := 45.0
const RADIUS := 220.0
## Wall bracket lamps in galis and car-free streets (WORLD_LOGIC.md: deep galis are lit by their own lamps).
const WALL_SPACING := 9.0
## The car roads that get lamps (OSM classes; service roads, galis and paths get theirs from the area kits).
const CLASSES := ["motorway", "trunk", "primary", "secondary", "tertiary", "unclassified", "residential", "living_street",
	"motorway_link", "trunk_link", "primary_link", "secondary_link", "tertiary_link"]


## The lamp positions round `c`: {feet: [[foot (on the ground), out (unit, from the pole toward the road)]], walls:
## [[bracket foot on the wall, out (unit, from the wall toward the lane)]]}. `boxes` are old_boxes(); `stats` takes
## the count of lamps placed and of candidates left out, by reason.
static func place(stream: Node, space: PhysicsDirectSpaceState3D, c: Vector3, boxes: Array, stats: Dictionary) -> Dictionary:
	var lanes: RefCounted = stream.lanes
	var feet: Array = []
	var taken := {}
	for k in ["lamps", "wall", "inLane", "junction", "ground", "blocked", "near", "street", "sparse"]:
		stats[k] = 0
	var walls: Array = []
	for id: String in lanes.near(c.x, c.z, RADIUS):
		var p: Dictionary = lanes.pieces[id]
		if p.kind != "lane" or int(p.layer) != 0:
			continue
		if not ("car" in (p.get("modes", ["car"]) as Array)):
			_wall_lamps(stream, p, c, space, taken, walls, stats)
			continue
		if not (str(p.cls) in CLASSES):
			continue
		for s: Array in Meshes.kerb_points(p.pts, float(p.width), SPACING):
			var q: Vector3 = s[0]
			if Vector2(q.x - c.x, q.z - c.z).length() > RADIUS:
				continue
			var cell := Vector2i(floori(q.x / 12.0), floori(q.z / 12.0))
			if taken.has(cell):
				stats.near += 1
				continue
			if old_at(boxes, q) and posmod(floori(q.x / OLD_CELL) + floori(q.z / OLD_CELL), 2) == 1:
				stats.sparse += 1
				continue
			# the kerb side of the outermost lane only: no other lane within 2.2 m of the pole (no pole in a lane), and
			# none of the junction paths within 7 m (no pole in a junction)
			var other: Dictionary = lanes.closest(q.x, q.y, q.z, 2.2, func(o: Dictionary) -> bool: return int(o.layer) == 0, 3.0)
			if not other.is_empty():
				stats.inLane += 1
				continue
			var jn: Dictionary = lanes.closest(q.x, q.y, q.z, 7.0, func(o: Dictionary) -> bool: return o.kind == "path", 3.0)
			if not jn.is_empty():
				stats.junction += 1
				continue
			# on the ground at the kerb: not on a roof or a wall top, and nothing solid between the lane and the pole
			# (a building or a wall right at the lane edge)
			var g: Dictionary = stream.ground_at(q.x, q.z, q.y + 6.0, true)
			if not g.hit or absf(float(g.y) - q.y) > 0.6:
				stats.ground += 1
				continue
			var lane_at: Vector3 = q + (s[1] as Vector3) * (float(p.width) * 0.5 + 1.3)
			var ray := PhysicsRayQueryParameters3D.create(lane_at + Vector3.UP * 1.5, q - (s[1] as Vector3) * 0.4 + Vector3.UP * 1.5, 1)
			if not space.intersect_ray(ray).is_empty():
				stats.blocked += 1
				continue
			taken[cell] = true
			feet.append([Vector3(q.x, float(g.y), q.z), s[1]])
	stats.lamps = feet.size()
	stats.wall = walls.size()
	return {"feet": feet, "walls": walls}


## Galis and car-free streets (no pole fits): a bulb on a bracket on the nearest wall every WALL_SPACING metres,
## sides taken in turn, 4.2 m up. A sideways ray from the lane centre finds the wall (the building shells collide).
## [bracket foot on the wall, out (unit, from the wall toward the lane)] into `walls`.
static func _wall_lamps(stream: Node, p: Dictionary, c: Vector3, space: PhysicsDirectSpaceState3D, taken: Dictionary, walls: Array, stats: Dictionary) -> void:
	var k := 0
	for s: Array in Meshes.kerb_points(p.pts, 0.0, WALL_SPACING):
		k += 1
		if k % 2 == 0:
			continue
		var side: Vector3 = -(s[1] as Vector3) if (k / 2) % 2 == 0 else (s[1] as Vector3)
		# from the lane's centre line (the kerb point less its offset)
		var at: Vector3 = (s[0] as Vector3) + (s[1] as Vector3) * (2.5 * 0.5 + 1.3)
		if Vector2(at.x - c.x, at.z - c.z).length() > RADIUS:
			continue
		var cell := Vector2i(floori(at.x / 8.0), floori(at.z / 8.0))
		if taken.has(cell):
			stats.near += 1
			continue
		# only where no car road runs within 9 m: a footway beside a street is lit by that street's poles (P2-075: wall
		# bulbs on both footways of a lit street washed the whole street flat orange)
		var car: Dictionary = stream.lanes.closest(at.x, at.y, at.z, 9.0, func(o: Dictionary) -> bool: return int(o.layer) == 0 and o.kind == "lane" and "car" in (o.get("modes", ["car"]) as Array), 3.0)
		if not car.is_empty():
			stats.street += 1
			continue
		# at grade only (a footway on a skywalk or a deck would hang its bulb half way up a facade)
		var g: Dictionary = stream.ground_at(at.x, at.z, at.y + 6.0, true)
		if not g.hit or absf(float(g.y) - at.y) > 0.6:
			stats.ground += 1
			continue
		var from := at + Vector3.UP * 4.2
		var hit := space.intersect_ray(PhysicsRayQueryParameters3D.create(from, from + side * 7.0, 1))
		if hit.is_empty() or absf((hit.normal as Vector3).y) > 0.3:
			stats.blocked += 1
			continue
		var n := Vector3((hit.normal as Vector3).x, 0.0, (hit.normal as Vector3).z).normalized()
		taken[cell] = true
		walls.append([hit.position as Vector3, n])


## The old city boxes in world metres (empty until the stream has its frame).
static func old_boxes(stream: Node) -> Array:
	var out: Array = []
	if stream != null and stream.get("frame") != null:
		for bx: Array in OLD_CITY:
			var p0: Dictionary = stream.frame.geo_to_world(bx[0], bx[2])
			var p1: Dictionary = stream.frame.geo_to_world(bx[1], bx[3])
			out.append(Rect2(Vector2(minf(p0.x, p1.x), minf(p0.z, p1.z)), Vector2(absf(p1.x - p0.x), absf(p1.z - p0.z))))
	return out


static func old_at(boxes: Array, p: Vector3) -> bool:
	for r: Rect2 in boxes:
		if r.has_point(Vector2(p.x, p.z)):
			return true
	return false
