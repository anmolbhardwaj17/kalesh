## Where the street lamps of the streamed city stand (P2-052, P2-075; game/render/street_lamps.gd draws and lights
## them): poles on the kerb side of the outermost lane of every car road at grade, one every SPACING metres, and
## bracket lamps on the walls of galis and car-free streets, from the lane graph of the loaded tiles. A stand-in until
## the street furniture kit (P2-036) places lamps from the bake. Static: no state.
extends RefCounted

const Meshes := preload("res://render/street_lamp_meshes.gd")
const WorldFrame := preload("res://geo/world_frame.gd")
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
## The library's twin-arm road lamp (P2-164): a zone's blueprint masts draw its model (street_lamps.gd) and are lit
## from its LIGHTS, the two lens centres in its own frame (arms along its X); each head tipped MAST_TIP out (aim DOWN +
## arm * MAST_TIP: the Netaji Subhash Marg median is up to 10 m wide, and a pole's 0.3 put the pool on its soil), its
## pool on the road MEDIAN_UP under the median top the mast stands on (0.45 to 0.6 m).
const MAST_KIND := "lamp_street_pole"
const MAST_LIGHTS := [Vector3(1.75, 9.27, 0.0), Vector3(-1.75, 9.27, 0.0)]
const MAST_TIP := 0.6
const MEDIAN_UP := 0.5
## (P2-430) A zone's lit heads keep this share of the rig's near decal (street_lamps.gd NEAR_DECAL): its lamps stand in
## pairs 35 m apart and their pools read as pools (the long decal filled the road between them, pool over mid-span 0.94).
const FIXED_NEAR := 0.3
## Lamps a zone's blueprint places (P2-164): game/data/street_lamps_fixed.json. Inside a zone's box the lattice places
## no pole on a car road; the zone's own masts and poles stand there instead (fixed()).
const FIXED_PATH := "res://data/street_lamps_fixed.json"
## A fixed lamp's place is free when a cylinder of this radius from FREE_FROM to FREE_TO metres over its foot meets no
## world collider (layer 1: props, walls, buildings); the ground and the kerb lie under it.
const FREE_R := 0.45
const FREE_FROM := 0.35
const FREE_TO := 3.2
## (P2-665, owner 2026-11-28: poles of the road below stood up through a flyover deck at the ITO bridge) A pole stands
## only where nothing solid lies over it: the rig's pole is POLE_H tall with an ARM out over the road (street_lamps.gd
## draws them from these); its column (the foot and four points COLUMN_R round it) is clear from CLEAR_FROM over the
## foot to CLEAR_TOP over its top, and its arm and head from ARM_BAND under its top to CLEAR_TOP over it. A ray down
## from CLEAR_RAY over the top finds a deck or a roof whatever way its collider faces (an upward ray misses a deck
## whose collider is only its top). A pole under a deck is left out (stats.deck): the deck's own kit carries its lamps.
## tools/infra/clearance.mjs counts the poles through a deck over the whole map with the same numbers.
const POLE_H := 8.5
const ARM := 1.8
const COLUMN_R := 0.3
const CLEAR_FROM := 0.4
const CLEAR_TOP := 0.6
const CLEAR_RAY := 2.5
const ARM_BAND := 1.5
## (P2-681, p2673_ito_ramp: a pole between the ITO decks lit a deck side as a bright sheet) The rig's lights cast no
## shadow and a deck side or ramp wall a few metres off a head takes its cone nearly square on: a pole is left out
## (stats.side) when a deck or ramp face (infra.gd deck_faces) stands within SIDE_M of its head or its column's top
## in plan and reaches from under the head to within SIDE_UNDER under it.
const SIDE_M := 4.5
const SIDE_UNDER := 4.0
## (P2-681) A deck kit head's light stops DECK_UNDER under its deck (street_lamps.gd: else it lights the ground under
## the deck), so its energy is raised by DECK_FILL times the falloff it loses at the deck to that short range, up to
## DECK_GAIN_MAX: its pool on the deck as bright as a ground pole's (P2-673: 0.4 of it, the near ramp read dark).
const DECK_UNDER := 4.5
const DECK_FILL := 1.0
const DECK_GAIN_MAX := 3.0
const POLE_RANGE := 22.0
## (P2-681) A lit deck head keeps DECK_NEAR times the rig's near decal (street_lamps.gd NEAR_DECAL): its short light
## leaves the deck between its lamps (36 m apart, 11 m up) dark, and the decal box (8 m tall, 2 m under the road) does
## not reach the ground under the deck;
const DECK_NEAR := 0.5
## (P2-681) and its pool decal runs DECK_ALONG times the rig's POOL_ALONG along the deck (P2-725: 24 m; the two sides'
## lamps stand staggered, a pool every 18 m along the deck, with darker gaps between them).
const DECK_ALONG := 1.0
## (P2-725, owner 2026-11-28: the Sultan on the ITO deck read washed-out beige, its rear near white) A deck head's pool
## decal box reaches DECK_DECAL_TOP over its road (else 6 m: the emission lit a car's paint flat and pale; a car under a
## deck lamp takes the real light only). With DECK_NEAR 0.5 (was 2.0) and DECK_ALONG 1.0 (was 1.5) the deck keeps
## darker gaps between its pools.
const DECK_DECAL_TOP := 0.6
## A zone's twin-arm mast (MAST_LIGHTS) is this tall, its arms this long.
const MAST_H := 9.3
const MAST_ARM := 1.75
## The car roads that get lamps (OSM classes; service roads, galis and paths get theirs from the area kits).
const CLASSES := ["motorway", "trunk", "primary", "secondary", "tertiary", "unclassified", "residential", "living_street",
	"motorway_link", "trunk_link", "primary_link", "secondary_link", "tertiary_link"]


## The lamp positions round `c`: {feet: [[foot (on the ground), out (unit, from the pole toward the road)]], walls:
## [[bracket foot on the wall, out (unit, from the wall toward the lane)]]}. `boxes` are old_boxes(); `stats` takes
## the count of lamps placed and of candidates left out, by reason.
## `masts`: [[foot, out toward one carriageway, out toward the other, tip, gain, reach]] of the zones' twin-arm masts (fixed()); a fixed
## zone's poles join `feet` from index `fixedFrom` on.
static func place(stream: Node, space: PhysicsDirectSpaceState3D, c: Vector3, boxes: Array, stats: Dictionary) -> Dictionary:
	var job := begin(stream, c, boxes, stats)
	advance(job, space, 0)
	return finish(job, space)


## P2-531: the same placement as a job in slices, so a rebuild while driving never lands in one frame (it cost 18 to
## 33 ms at 140 km/h, a frame over 33 ms each half second): begin() takes the lane pieces round `c`, advance() works
## through them until `budget_usec` is used (0: all) and answers true when every piece is done, finish() places the
## zones' fixed lamps and answers place()'s dictionary. `zones` may be passed in (fixed_zones() reads a file).
static func begin(stream: Node, c: Vector3, boxes: Array, stats: Dictionary, zones: Variant = null) -> Dictionary:
	for k in ["lamps", "wall", "inLane", "junction", "ground", "deck", "blocked", "near", "street", "sparse", "zone", "masts", "fixed", "decks", "side"]:
		stats[k] = 0
	return {"stream": stream, "c": c, "boxes": boxes, "stats": stats, "zones": zones if zones is Array else fixed_zones(stream),
		"ids": stream.lanes.near(c.x, c.z, RADIUS), "i": 0, "feet": [], "walls": [], "taken": {}}


static func advance(job: Dictionary, space: PhysicsDirectSpaceState3D, budget_usec: int) -> bool:
	var t0 := Time.get_ticks_usec()
	var stream: Node = job.stream
	var lanes: RefCounted = stream.lanes
	var c: Vector3 = job.c
	var ids: Array = job.ids
	var stats: Dictionary = job.stats
	var taken: Dictionary = job.taken
	var feet: Array = job.feet
	var zones: Array = job.zones
	var boxes: Array = job.boxes
	var first := true
	while int(job.i) < ids.size():
		# at least one piece a call, so a job always moves on
		if not first and budget_usec > 0 and Time.get_ticks_usec() - t0 >= budget_usec:
			return false
		first = false
		var id: String = ids[job.i]
		job.i = int(job.i) + 1
		if not (lanes.pieces as Dictionary).has(id):
			continue  # the tile of the piece left while the job ran
		var p: Dictionary = lanes.pieces[id]
		if p.kind != "lane" or int(p.layer) != 0:
			continue
		if not ("car" in (p.get("modes", ["car"]) as Array)):
			_wall_lamps(stream, p, c, space, taken, job.walls, stats)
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
			if in_zone(zones, q):
				stats.zone += 1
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
			# nothing over the pole, its arm or its head (a flyover deck, a ramp, a railing, a roof)
			if not overhead_free(space, Vector3(q.x, float(g.y), q.z), s[1] as Vector3, POLE_H, ARM):
				stats.deck += 1
				continue
			if not side_free(stream, Vector3(q.x, float(g.y), q.z), s[1] as Vector3):
				stats.side += 1
				continue
			var lane_at: Vector3 = q + (s[1] as Vector3) * (float(p.width) * 0.5 + 1.3)
			var ray := PhysicsRayQueryParameters3D.create(lane_at + Vector3.UP * 1.5, q - (s[1] as Vector3) * 0.4 + Vector3.UP * 1.5, 1)
			if not space.intersect_ray(ray).is_empty():
				stats.blocked += 1
				continue
			taken[cell] = true
			feet.append([Vector3(q.x, float(g.y), q.z), s[1]])
	return true


static func finish(job: Dictionary, space: PhysicsDirectSpaceState3D) -> Dictionary:
	var feet: Array = job.feet
	var stats: Dictionary = job.stats
	var masts: Array = []
	_decks(job.stream, job.c, feet, stats)
	var lattice := feet.size()
	fixed(job.stream, space, job.c, job.zones, feet, masts, stats)
	stats.lamps = feet.size()
	stats.wall = (job.walls as Array).size()
	return {"feet": feet, "walls": job.walls, "masts": masts, "fixedFrom": lattice}


## (P2-673) The deck kit's lamps on the live tiles round `c` (the stream's infra system, kit_road.gd lamps_of) join
## `feet` as [road, out, head, energy share, how far its light may reach under the road (P2-681)]: the kit draws
## their poles and soffit fittings, the rig lights their heads.
static func _decks(stream: Node, c: Vector3, feet: Array, stats: Dictionary) -> void:
	var inf: Variant = stream.get("infra")
	var core: Variant = stream.get("core")
	if inf == null or core == null or not (inf as Object).has_method("deck_lamps"):
		return
	var k0 := WorldFrame.tile_of(c.x - RADIUS, c.z - RADIUS)
	var k1 := WorldFrame.tile_of(c.x + RADIUS, c.z + RADIUS)
	for tx in range(k0.x, k1.x + 1):
		for tz in range(k0.y, k1.y + 1):
			if not core.is_live(Vector2i(tx, tz)):
				continue
			for l: Array in inf.deck_lamps(WorldFrame.tile_id(Vector2i(tx, tz))):
				var head: Vector3 = l[3]
				if Vector2(head.x - c.x, head.z - c.z).length() <= RADIUS:
					# (P2-681) a ramp on fill has nothing under its road: its light keeps a ground pole's range
					var fill := l.size() > 7 and bool(l[7])
					feet.append([l[0], l[2], head, float(l[4]) * (1.0 if fill else deck_gain(head.y - (l[0] as Vector3).y)), INF if fill else DECK_UNDER])
					stats.decks += 1


## (P2-681) The energy gain of a deck head `drop` metres over its road: Godot's window on a light's range,
## (1 - (d / range)^4)^2, at the deck for a ground pole's POLE_RANGE over the same at drop + DECK_UNDER. Pure.
static func deck_gain(drop: float) -> float:
	var w := func(d: float, r: float) -> float: return pow(maxf(1.0 - pow(d / r, 4.0), 0.0), 2.0)
	var short: float = w.call(drop, drop + DECK_UNDER)
	return clampf(pow(float(w.call(drop, POLE_RANGE)) / maxf(short, 1e-3), DECK_FILL), 1.0, DECK_GAIN_MAX)


## (P2-681) True when no deck side or ramp wall of the live tiles (infra.gd deck_faces) stands within SIDE_M in plan of
## the head or the column top of a rig pole at `foot` (arm toward `out`) and spans from under the head to within
## SIDE_UNDER under it: such a face takes the head's shadowless cone as a bright sheet.
static func side_free(stream: Node, foot: Vector3, out: Vector3) -> bool:
	var inf: Variant = stream.get("infra")
	if inf == null or not (inf as Object).has_method("deck_faces"):
		return true
	var hy := foot.y + POLE_H
	var cs: float = inf.FACE_CELL
	for p: Vector3 in [foot + out * ARM, foot]:
		var tiles := {}
		for k: Vector2 in [Vector2(-1, -1), Vector2(1, -1), Vector2(-1, 1), Vector2(1, 1)]:
			tiles[WorldFrame.tile_of(p.x + k.x * SIDE_M, p.z + k.y * SIDE_M)] = true
		for tk: Vector2i in tiles:
			var cells: Dictionary = (inf.deck_faces(WorldFrame.tile_id(tk)) as Dictionary).cells
			if cells.is_empty():
				continue
			for cx in range(floori((p.x - SIDE_M) / cs), floori((p.x + SIDE_M) / cs) + 1):
				for cz in range(floori((p.z - SIDE_M) / cs), floori((p.z + SIDE_M) / cs) + 1):
					if _near_face(cells.get(Vector2i(cx, cz), []), p, hy):
						return false
	return true


static func _near_face(faces: Array, p: Vector3, hy: float) -> bool:
	for f: Array in faces:
		if float(f[4]) >= hy or float(f[5]) < hy - SIDE_UNDER:
			continue
		var a := Vector2(float(f[0]), float(f[1]))
		var d := Vector2(float(f[2]), float(f[3])) - a
		var t := clampf((Vector2(p.x, p.z) - a).dot(d) / maxf(d.length_squared(), 1e-6), 0.0, 1.0)
		if (a + d * t).distance_to(Vector2(p.x, p.z)) < SIDE_M:
			return true
	return false


## The fixed lamp zones in world metres: [{rect: Rect2 (x, z), slide, lamps: [{kind, at: Vector3, side}]}]; empty
## until the stream has its tile index (the km frame's offset).
static func fixed_zones(stream: Node) -> Array:
	var out: Array = []
	if stream == null or stream.get("index") == null or not FileAccess.file_exists(FIXED_PATH):
		return out
	var off_a: Array = stream.index.raw.get("offset", [0.0, 0.0])
	var data: Variant = JSON.parse_string(FileAccess.get_file_as_string(FIXED_PATH))
	if not (data is Dictionary):
		return out
	return zones_from(data, Vector2(float(off_a[0]), float(off_a[1])))


## The zones of a street_lamps_fixed.json `data` in world metres (the km frame's `off`, the tile index offset). Pure.
static func zones_from(data: Dictionary, off: Vector2) -> Array:
	var out: Array = []
	for z: Dictionary in data.get("zones", []):
		var b: Array = z.box_km
		var p0 := _km(Vector2(float(b[0]), float(b[1])), off)
		var p1 := _km(Vector2(float(b[2]), float(b[3])), off)
		var lamps: Array = []
		for l: Dictionary in z.get("lamps", []):
			var a: Array = l.at_km
			var w := _km(Vector2(float(a[0]), float(a[1])), off)
			lamps.append({"kind": str(l.kind), "at": Vector3(w.x, 0.0, w.y), "side": str(l.get("side", "east")), "arms": float(l.get("arms_deg", NAN)), "tip": float(l.get("tip", MAST_TIP)), "gain": float(l.get("gain", 1.0)), "reach": float(l.get("reach_m", 0.0)), "kerb": l.has("side")})
		# (P2-565) a zone's `colour` (sRGB hex): the light of its own lamps (one white LED fitting along the street), not the
		# area's draw; transparent when the zone keeps the area's colours
		var col := Color.html(str(z.colour)) if z.has("colour") and Color.html_is_valid(str(z.colour)) else Color(0, 0, 0, 0)
		out.append({"id": str(z.id), "rect": Rect2(Vector2(minf(p0.x, p1.x), minf(p0.y, p1.y)), (p1 - p0).abs()), "slide": float(z.get("slide_m", 6.0)), "lamps": lamps, "colour": col})
	return out


## (P2-565) The colour of the zone lamps at `p`: the first zone holding it that names a `colour`, else transparent. Pure.
static func zone_colour(zones: Array, p: Vector3) -> Color:
	for z: Dictionary in zones:
		var c: Color = z.get("colour", Color(0, 0, 0, 0))
		if c.a > 0.0 and (z.rect as Rect2).has_point(Vector2(p.x, p.z)):
			return c
	return Color(0, 0, 0, 0)


static func _km(km: Vector2, off: Vector2) -> Vector2:
	return Vector2(km.x * 1000.0 + off.x, -(km.y * 1000.0) + off.y)


static func in_zone(zones: Array, p: Vector3) -> bool:
	for z: Dictionary in zones:
		if (z.rect as Rect2).has_point(Vector2(p.x, p.z)):
			return true
	return false


## The zones' fixed lamps within RADIUS of `c`: a mast in the middle of the median between the nearest car lane on each
## side (its arms toward both), or at its own point with its arms along `arms` (a crossing's corner mast, _stand), a pole
## on the kerb outside the outermost car lane on its side. A mast's entry: [foot, out, out2, tip, gain, reach (0: the
## rig's)]. A place that is taken
## (is_free()) slides along the road, 1 m steps either way up to the zone's slide; none free: left out (stats.blocked).
static func fixed(stream: Node, space: PhysicsDirectSpaceState3D, c: Vector3, zones: Array, feet: Array, masts: Array, stats: Dictionary) -> void:
	for z: Dictionary in zones:
		for l: Dictionary in z.lamps:
			var at: Vector3 = l.at
			if Vector2(at.x - c.x, at.z - c.z).length() > RADIUS:
				continue
			var done := false
			var k := 0
			while not done and k <= int(z.slide) * 2:
				var s := float(floori((k + 1) * 0.5)) * (1.0 if k % 2 == 1 else -1.0)
				k += 1
				# (P2-430) a mast with a `side` stands on that kerb as a pole does, one arm over the road and one over the
				# footpath behind it (owner Street View 01: the fort side's twin-arm masts)
				var kerb: bool = l.kind == "mast" and bool(l.get("kerb", false))
				var spot := _snap(stream, at, "pole" if kerb else str(l.kind), str(l.side), s) if is_nan(float(l.get("arms", NAN))) else _stand(stream, at, float(l.arms), s)
				if spot.is_empty() or not is_free(space, spot.foot):
					continue
				# (P2-665) nothing over the pole or the mast and its arms
				var tall := MAST_H if l.kind == "mast" else POLE_H
				var reach := MAST_ARM if l.kind == "mast" else ARM
				if not overhead_free(space, spot.foot, spot.out, tall, reach) or (l.kind == "mast" and not overhead_free(space, spot.foot, spot.out2, tall, reach)):
					stats.deck += 1
					continue
				if kerb:
					spot.out2 = -(spot.out as Vector3)
				done = true
				if l.kind == "mast":
					masts.append([spot.foot, spot.out, spot.out2, float(l.get("tip", MAST_TIP)), float(l.get("gain", 1.0)), float(l.get("reach", 0.0))])
					stats.masts += 1
				else:
					feet.append([spot.foot, spot.out])
				stats.fixed += 1
			if not done:
				stats.blocked += 1


## Where a fixed lamp of `kind` near `at` stands, slid `s` metres along the road: {foot (on the ground), out (unit,
## toward the road), out2 (a mast's other arm)}, or {} when no car lane is near or the ground is not there.
static func _snap(stream: Node, at: Vector3, kind: String, side: String, s: float) -> Dictionary:
	var lanes: RefCounted = stream.lanes
	var cands: Array = []
	for id: String in lanes.near(at.x, at.z, 18.0):
		var pc: Dictionary = lanes.pieces[id]
		if pc.kind != "lane" or int(pc.layer) != 0 or not ("car" in (pc.get("modes", ["car"]) as Array)):
			continue
		var q: Dictionary = lanes.closest_on(id, at.x, at.y, at.z)
		if q.is_empty() or float(q.d) > 18.0:
			continue
		cands.append([q, float(pc.width)])
	if cands.is_empty():
		return {}
	# the road's direction at the nearest lane (compass heading: east +X, north -Z) and the across unit
	cands.sort_custom(func(a: Array, b: Array) -> bool: return float(a[0].d) < float(b[0].d))
	var h: float = cands[0][0].heading
	var t := Vector3(sin(h), 0.0, -cos(h))
	var across := Vector3.UP.cross(t)
	var p := at + t * s
	var foot := Vector3.INF
	var out := Vector3.ZERO
	var out2 := Vector3.ZERO
	if kind == "mast":
		# the nearest lane edge on either side of the point: the median between them
		var best := [INF, INF]
		var edge := [Vector3.ZERO, Vector3.ZERO]
		for cw: Array in cands:
			var q: Vector3 = cw[0].pos
			var d := (q - p).dot(across)
			var sd := 0 if d < 0.0 else 1
			var gap := absf(d) - maxf(float(cw[1]), 2.5) * 0.5
			if gap < float(best[sd]):
				best[sd] = gap
				edge[sd] = p + across * (d - signf(d) * maxf(float(cw[1]), 2.5) * 0.5)
		if is_inf(float(best[0])) or is_inf(float(best[1])) or float(best[0]) < 0.8 or float(best[1]) < 0.8:
			return {}
		foot = ((edge[0] as Vector3) + (edge[1] as Vector3)) * 0.5
		out = -across
		out2 = across
	else:
		# the outermost car lane toward `side` (east +X, west -X): the pole stands 1.3 m off its edge
		var sv := across * signf(across.x if absf(across.x) > 0.05 else 1.0) * (1.0 if side == "east" else -1.0)
		var far := -INF
		for cw: Array in cands:
			var q: Vector3 = cw[0].pos
			var d := (q - p).dot(sv)
			if d > far:
				far = d
				foot = p + sv * (d + maxf(float(cw[1]), 2.5) * 0.5 + 1.3)
		out = -sv
	# from 4 m over the road there: the median top or the footpath, not a canopy or a deck
	var road_y: float = (cands[0][0].pos as Vector3).y
	var g: Dictionary = stream.ground_at(foot.x, foot.z, road_y + 4.0, true)
	if not g.hit or absf(float(g.y) - road_y) > 1.2:
		return {}
	return {"foot": Vector3(foot.x, float(g.y), foot.z), "out": out, "out2": out2}


## A mast that stands where its blueprint point is, off the carriageways (a crossing's corner, P2-164 round 2): its arms
## along the compass bearing `arms` (degrees; 0 and 180 north and south), slid `s` metres across them; {} when the
## ground is not there.
static func _stand(stream: Node, at: Vector3, arms: float, s: float) -> Dictionary:
	var a := deg_to_rad(arms)
	var out := Vector3(sin(a), 0.0, -cos(a))
	var p := at + Vector3.UP.cross(out) * s
	var g: Dictionary = stream.ground_at(p.x, p.z, NAN, false, true)
	if not g.hit:
		return {}
	return {"foot": Vector3(p.x, float(g.y), p.z), "out": out, "out2": -out}


## No world collider (a prop, a wall, a building, a vehicle's place) in the cylinder over `foot`.
static func is_free(space: PhysicsDirectSpaceState3D, foot: Vector3) -> bool:
	var cyl := CylinderShape3D.new()
	cyl.radius = FREE_R
	cyl.height = FREE_TO - FREE_FROM
	var q := PhysicsShapeQueryParameters3D.new()
	q.shape = cyl
	q.collision_mask = 1
	q.transform = Transform3D(Basis(), foot + Vector3.UP * (FREE_FROM + FREE_TO) * 0.5)
	return space.intersect_shape(q, 1).is_empty()


## (P2-665) True when no world collider (layer 1) meets a lamp of height `h` standing at `foot` with its arm `arm` metres
## out along `out`: its column from CLEAR_FROM to h + CLEAR_TOP, its arm and head from h - ARM_BAND to h + CLEAR_TOP.
static func overhead_free(space: PhysicsDirectSpaceState3D, foot: Vector3, out: Vector3, h: float, arm: float) -> bool:
	var side := Vector3.UP.cross(out)
	var probes: Array = []
	for d: Vector3 in [Vector3.ZERO, out * COLUMN_R, -out * COLUMN_R, side * COLUMN_R, -side * COLUMN_R]:
		probes.append([foot + d, CLEAR_FROM])
	for k: float in [0.5, 1.0, 1.15]:
		probes.append([foot + out * arm * k, h - ARM_BAND])
	for pr: Array in probes:
		var p: Vector3 = pr[0]
		var ray := PhysicsRayQueryParameters3D.create(Vector3(p.x, foot.y + h + CLEAR_TOP + CLEAR_RAY, p.z), Vector3(p.x, foot.y + float(pr[1]), p.z), 1)
		ray.hit_back_faces = true
		if not space.intersect_ray(ray).is_empty():
			return false
	return true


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


## (P2-430, the look judge: lamp heads buried in tree crowns, the leaves lit bright green) The trees keep their crowns
## clear of the heads a zone's blueprint placed (`heads` of the rig, `fixed` their indices; vegetation.gd set_clear: cut
## back or kept lower).
static func clear_crowns(stream: Node, heads: Array[Vector3], fixed: Array[int]) -> void:
	var veg: Variant = stream.get("vegetation") if stream != null else null
	if veg == null or not (veg as Object).has_method("set_clear"):
		return
	var pts := PackedVector3Array()
	for i in fixed:
		if i < heads.size():
			pts.append(heads[i])
	veg.set_clear(pts)
