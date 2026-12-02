## What a people zone works out when it wakes (P2-162; split from game/ai/people.gd, which it works on: `pp`): the
## walk grid of its paths, row by row, and the layout of its stands and spots. Stands are laid out by people_spots.gd from the zone's seed, every slot asked of the world
## (people_scan.gd) and kept clear of the stands laid before it; an anchored spot is one slot, and a sitting spot
## measures its seat.
extends RefCounted

const Spots := preload("res://ai/people_spots.gd")
const Scan := preload("res://ai/people_scan.gd")
const Walk := preload("res://ai/people_walk.gd")
## A seat a sitting clip fits: its height over the ground in front of it (m).
const SEAT_MIN := 0.3
const SEAT_MAX := 0.62


## The ground height near (x, z) for a standing spot: the nearest path's grid there (a ray from above could land on a
## roof or an awning), else the collider under the open sky.
static func ground_hint(pp: Node, x: float, z: float) -> float:
	var best := INF
	var y: float = pp.city.ground_at(x, z, NAN, false, true).y
	for pi in pp.walk.paths.size():
		var at: Dictionary = pp.walk.project(pi, x, z)
		var d := maxf(0.0, absf(float(at.lat)) - float(pp.walk.paths[pi].half)) + float(at.d_end)
		if d < best:
			best = d
			y = pp.walk.point(pi, float(at.s), clampf(float(at.lat), -float(pp.walk.paths[pi].half), float(pp.walk.paths[pi].half))).y
	return y


static func stand_ok(pp: Node, p: Vector2, allow_lane: bool) -> Dictionary:
	var pr: Dictionary = pp.scan.probe(pp.get_world_3d().direct_space_state, null if allow_lane else pp.city.lanes, p.x, p.y, ground_hint(pp, p.x, p.y), 0.35)
	if not pr.ok:
		var why := str(pr.why).split(" ")[0]
		pp.skipped.why[why] = int(pp.skipped.why.get(why, 0)) + 1
	return pr


static func stands(pp: Node) -> void:
	var job := stands_begin(pp)
	while not stands_step(pp, job, 0):
		pass


## (P2-517) The stands and spots laid out a few at a time: stands_begin, then stands_step until it answers true. Laying
## out the PD-01 zone at once took 22 ms in one tick as a car came in at speed (every slot is asked of the world).
static func stands_begin(pp: Node) -> Dictionary:
	pp.stands.clear()
	var taken: Array[Vector2] = []
	var sellers: Array[Vector2] = []
	return {"i": 0, "j": 0, "s": 0, "stalls": stall_spots(pp), "sellers": sellers, "night": float(pp.zone.get("night_share", 0.1)), "taken": taken}


## (P2-772) The sellers of the street's stalls: one spot behind each stall of the street dressing inside the zone's
## bounds (dressing.gd vendor_spots: the stall kind's VENDOR point), facing its front. A stall shut at night has no
## seller then; one that stays open (lit by its bulb) keeps hers. [[world point, heading, open at night]].
static func stall_spots(pp: Node) -> Array:
	var dressing: Variant = pp.city.get("dressing") if pp.city != null else null
	if dressing == null or not dressing.has_method("vendor_spots"):
		return []
	var b: Array = pp.zone.get("bounds_km", [])
	if b.size() != 2:
		return []
	var lo: Vector2 = pp.km(b[0])
	var hi: Vector2 = pp.km(b[1])
	var out := []
	for v: Array in dressing.vendor_spots():
		var p: Vector3 = v[0]
		if p.x >= minf(lo.x, hi.x) and p.x <= maxf(lo.x, hi.x) and p.z >= minf(lo.y, hi.y) and p.z <= maxf(lo.y, hi.y):
			out.append(v)
	return out


## Lays out the stall sellers, then stands, then spots, at least one a call, until `budget_usec` is spent (0: all).
## True when all are laid out. (P2-779) The sellers come first: a stand with `yield_to_stalls` gives up one person by
## day and dusk for each seller standing inside its ring (the market took their ground), and no stand puts a body on a
## seller.
static func stands_step(pp: Node, job: Dictionary, budget_usec: int) -> bool:
	var t0 := Time.get_ticks_usec()
	var list: Array = pp.zone.get("stands", [])
	var spots: Array = pp.zone.get("spots", [])
	var first := true
	var stalls: Array = job.get("stalls", [])
	var sellers: Array[Vector2] = job.get("sellers", [] as Array[Vector2])
	while int(job.i) < list.size() or int(job.j) < spots.size() or int(job.get("s", 0)) < stalls.size():
		if not first and budget_usec > 0 and Time.get_ticks_usec() - t0 >= budget_usec:
			return false
		first = false
		if int(job.get("s", 0)) < stalls.size():
			var at := _stall(pp, stalls[job.s], int(job.s))
			if at.x != INF:
				sellers.append(at)
				job.taken.append(at)
			job.sellers = sellers
			job.s = int(job.s) + 1
		elif int(job.i) < list.size():
			var sd: Dictionary = list[job.i]
			var ring := PackedVector2Array()
			if bool(sd.get("yield_to_stalls", false)):
				for q: Variant in sd.get("ring_km", []):
					ring.append(pp.km(q))
			_stand(pp, yielded(sd, ring, sellers, float(pp.zone.get("night_share", 0.1))), float(job.night), job.taken)
			job.i = int(job.i) + 1
		else:
			_spot(pp, spots[job.j])
			job.j = int(job.j) + 1
	return true


## (P2-779) A stand's def with one person fewer by day and dusk for each stall seller inside `ring` (world x, z),
## when it says `yield_to_stalls` (the strip's people stood among the parked car row the stall market replaced,
## P2-772); else the def unchanged. Night is kept (the sellers of shut stalls go home). Pure (unit tested).
static func yielded(s: Dictionary, ring: PackedVector2Array, sellers: Array[Vector2], night_share: float) -> Dictionary:
	if not bool(s.get("yield_to_stalls", false)) or sellers.is_empty() or ring.size() < 3:
		return s
	var k := 0
	for p: Vector2 in sellers:
		if Spots.in_ring(ring, p):
			k += 1
	if k == 0:
		return s
	var c := Spots.counts(s, night_share)
	var out := s.duplicate()
	out["n"] = maxi(0, int(c.day) - k)
	out["dusk"] = maxi(0, int(c.dusk) - k)
	out["night"] = int(c.night)
	out["yielded"] = k
	return out


static func _stand(pp: Node, s: Dictionary, night: float, taken: Array[Vector2]) -> void:
	var def := s.duplicate()
	if s.get("face_km") is Array:
		def["face"] = pp.km(s.face_km)
	var ring := PackedVector2Array()
	for q: Variant in s.get("ring_km", []):
		ring.append(pp.km(q))
	var line := PackedVector2Array()
	for q: Variant in s.get("line_km", []):
		line.append(pp.km(q))
	var rng := RandomNumberGenerator.new()
	rng.seed = hash(str(s.id)) + int(pp.zone.get("seed", 1))
	var heights := {}
	var slots := Spots.layout(def, ring, line, Spots.most(s, night), rng, func(p: Vector2) -> bool:
		# clear of the world and of every stand laid out before this one (pp.stands may overlap)
		for t: Vector2 in taken:
			if t.distance_to(p) < Spots.BODY_GAP:
				return false
		var pr := stand_ok(pp, p, false)
		heights[p] = float(pr.y)
		return bool(pr.ok))
	for sl: Dictionary in slots:
		taken.append(sl.pos)
	for sl: Dictionary in slots:
		var p: Vector2 = sl.pos
		sl["pos"] = Vector3(p.x, float(heights[p]), p.y)
		sl["person"] = -1
	pp.stands.append({"def": s, "slots": slots, "night": night})


static func _spot(pp: Node, s: Dictionary) -> void:
	var at: Vector2 = pp.km(s.at_km)
	var heading := deg_to_rad(float(s.get("heading", 0.0)))
	if s.get("face_km") is Array:
		var d: Vector2 = pp.km(s.face_km) - at
		heading = atan2(d.x, -d.y)
	var slot := spot_slot(pp, s, at, heading)
	if slot.is_empty():
		pp.skipped.slots += 1
		return
	# a spot is a stand of one: n 1 in the lights of `when`
	var when: Array = s.get("when", Spots.LIGHTS)
	var def := {"id": s.id, "n": 1 if when.has("day") else 0, "dusk": 1 if when.has("dusk") else 0, "night": 1 if when.has("night") else 0,
		"tags": s.get("tags", []), "sex": s.get("sex", ""), "spot": true}
	pp.stands.append({"def": def, "slots": [slot], "night": 0.0})


## (P2-772) A stall's seller: a spot of one standing behind the bed, by day and dusk (and at night at a stall that stays
## open), stand id stall_<n> (people('info').byStand).
## Answers where the seller stands (x, z), or INF when the spot is refused.
static func _stall(pp: Node, v: Array, n: int) -> Vector2:
	var p: Vector3 = v[0]
	var slot := spot_slot(pp, {"pose": "idle"}, Vector2(p.x, p.z), float(v[1]))
	if slot.is_empty():
		pp.skipped.slots += 1
		return Vector2(INF, INF)
	var def := {"id": "stall_%d" % n, "n": 1, "dusk": 1, "night": 1 if bool(v[2]) else 0, "tags": ["vendor"], "sex": "", "spot": true}
	pp.stands.append({"def": def, "slots": [slot], "night": 0.0})
	return Vector2(p.x, p.z)


## The slot of an anchored spot. A sitting spot measures its seat: the top of what is there against the ground in
## front of it; a seat no sitting clip fits (or none at all) leaves the spot out.
static func spot_slot(pp: Node, s: Dictionary, at: Vector2, heading: float) -> Dictionary:
	var pose := str(s.get("pose", "idle"))
	var space: PhysicsDirectSpaceState3D = pp.get_world_3d().direct_space_state
	var hint := ground_hint(pp, at.x, at.y)
	if pose != "sit":
		var pr := stand_ok(pp, at, false)
		if not pr.ok:
			return {}
		return {"pos": Vector3(at.x, float(pr.y), at.y), "heading": heading, "pose": pose, "group": 0, "of": 1, "person": -1}
	var top: Dictionary = space.intersect_ray(PhysicsRayQueryParameters3D.create(Vector3(at.x, hint + 1.6, at.y), Vector3(at.x, hint - 1.0, at.y), 1))
	var f := Vector2(sin(heading), -cos(heading))
	var front := at + f * 0.55
	var gr: Dictionary = space.intersect_ray(PhysicsRayQueryParameters3D.create(Vector3(front.x, hint + 1.6, front.y), Vector3(front.x, hint - 1.0, front.y), 1))
	if top.is_empty() or gr.is_empty():
		pp.skipped.seats += 1
		return {}
	var seat_h := float(top.position.y) - float(gr.position.y)
	if seat_h < SEAT_MIN or seat_h > SEAT_MAX or pp.city.lanes == null or Scan.lane_at(pp.city.lanes, front.x, float(gr.position.y), front.y, 0.3) != "":
		pp.skipped.seats += 1
		return {}
	return {"pos": Vector3(at.x, float(gr.position.y), at.y), "heading": heading, "pose": "sit", "group": 0, "of": 1, "person": -1, "seat": seat_h}


## One row of a path's walk grid (every cell across the strip at one place along it), asked of the world: where a
## body fits and how high the ground is, then the edges between cells.
static func grid_row(pp: Node, space: PhysicsDirectSpaceState3D, pi: int, i: int) -> void:
	var p: Dictionary = pp.walk.paths[pi]
	var s := minf(float(i) * Walk.GRID_S, float(p.len))
	var hint: float = pp.walk.point(pi, s, 0.0).y
	var mid := (int(p.nl) - 1) / 2
	# the centre line first, then outwards on each side: a cell's height hint is its inner neighbour's ground
	for side: int in [0, 1, -1]:
		var y := hint
		var j := mid + side
		while j >= 0 and j < int(p.nl):
			var w: Vector3 = pp.walk.point(pi, s, pp.walk.lat_of(pi, j))
			var pr: Dictionary = pp.scan.probe(space, pp.city.lanes, w.x, w.z, y, 0.25, pp.GRID_ROOM)
			var found := str(pr.why) != "no ground" and str(pr.why) != "step"
			pp.walk.set_cell(pi, i, j, bool(pr.ok), float(pr.y) if found else y, 1 if found else 0)
			if found:
				y = float(pr.y)
			if side == 0:
				hint = y
				break
			j += side
	# a thin thing between two cells (a railing, a chain, a board on legs) can stand clear of both bodies: two rays
	# from each cell's middle to the next one across and the next one along find it
	for j in int(p.nl):
		if (p.free as PackedByteArray)[i * int(p.nl) + j] == 0:
			continue
		var a: Vector3 = pp.walk.point(pi, s, pp.walk.lat_of(pi, j))
		var ends := []
		if j + 1 < int(p.nl):
			ends.append([pp.walk.point(pi, s, pp.walk.lat_of(pi, j + 1)), i, j + 1])
		if i + 1 < int(p.ns):
			ends.append([pp.walk.point(pi, minf(float(i + 1) * Walk.GRID_S, float(p.len)), pp.walk.lat_of(pi, j)), i + 1, j])
		for e: Array in ends:
			var b: Vector3 = e[0]
			# a step a person does not take in a stride: a plinth's or a low wall's top beside the ground
			if absf(b.y - a.y) > Scan.STEP_M and (p.free as PackedByteArray)[int(e[1]) * int(p.nl) + int(e[2])] == 1 and int(e[1]) == i:
				pp._edges.append([pi, i, j])
				pp._edges.append([pi, int(e[1]), int(e[2])])
				continue
			for h: float in [0.5, 1.1]:
				if not space.intersect_ray(PhysicsRayQueryParameters3D.create(a + Vector3(0, h, 0), Vector3(b.x, a.y + h, b.z), 1)).is_empty() \
						or not space.intersect_ray(PhysicsRayQueryParameters3D.create(Vector3(b.x, a.y + h, b.z), a + Vector3(0, h, 0), 1)).is_empty():
					pp._edges.append([pi, i, j])
					pp._edges.append([pi, int(e[1]), int(e[2])])
					break


## (P2-659) The step edges of row `i` of a path's walk grid, once the row is filled: across the row, and along to each
## row next to it that is filled already (rows come in any order; a pair is looked at once, by the later of its rows).
static func grid_steps(pp: Node, space: PhysicsDirectSpaceState3D, pi: int, i: int) -> void:
	var p: Dictionary = pp.walk.paths[pi]
	var nl := int(p.nl)
	var ns := int(p.ns)
	var done: PackedByteArray = p.get("rows_done", PackedByteArray())
	if done.size() != ns:
		done.resize(ns)
		done.fill(0)
	done[i] = 1
	p["rows_done"] = done
	for j in nl:
		if j + 1 < nl:
			_step_edge(pp, space, pi, i, j, i, j + 1)
		for i2: int in [i - 1, i + 1]:
			if i2 >= 0 and i2 < ns and done[i2] == 1:
				_step_edge(pp, space, pi, mini(i, i2), j, mini(i, i2) + 1, j)


## The step between two cells next to each other (the ground of both known), found by people_paths.gd find_edge with
## ground rays between their middles: one step's edge, or ROUGH (two risers, a lip: walkers there ask the ray, P2-671).
static func _step_edge(pp: Node, space: PhysicsDirectSpaceState3D, pi: int, ia: int, ja: int, ib: int, jb: int) -> void:
	var walk: RefCounted = pp.walk
	var p: Dictionary = walk.paths[pi]
	var nl := int(p.nl)
	var ka := ia * nl + ja
	var kb := ib * nl + jb
	var known_a: bool = walk.ground_known(pi, ka)
	var known_b: bool = walk.ground_known(pi, kb)
	if not known_a and not known_b:
		return
	var ys: PackedFloat32Array = p.ys
	var ya := ys[ka]
	var yb := ys[kb]
	var a: Vector3 = walk.point(pi, minf(float(ia) * Walk.GRID_S, float(p.len)), walk.lat_of(pi, ja))
	var b: Vector3 = walk.point(pi, minf(float(ib) * Walk.GRID_S, float(p.len)), walk.lat_of(pi, jb))
	var top := maxf(ya, yb) + 0.6
	var bottom := minf(ya, yb) - 0.6
	var scan: RefCounted = pp.scan
	var ground := func(t: float) -> float: return scan.ground(space, lerpf(a.x, b.x, t), lerpf(a.z, b.z, t), top, bottom)
	if known_a != known_b:
		# (P2-671) beside a cell with no ground of its own (a blocked row between two levels), the known cell's half may
		# hold the other level's edge: a ledge 0.35 m up reached 17 cm into a free cell of fronts_n
		var y0 := ya if known_a else yb
		for t: float in ([0.3, 0.15] if known_a else [0.7, 0.85]):
			var y: float = ground.call(t)
			if not is_nan(y) and absf(y - y0) > Walk.STEP_TOL:
				walk.set_edge(pi, ka, ib != ia, Walk.ROUGH)
				return
		return
	var f := Walk.find_edge(ya, yb, Vector2(b.x - a.x, b.z - a.z).length(), ground)
	if f != -1.0:
		walk.set_edge(pi, ka, ib != ia, f)
