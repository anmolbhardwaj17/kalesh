## The running part of the people ring (P2-960; the rules and the pure parts are game/ai/people_ring.gd): on the people
## node `pp` (game/ai/people.gd) it is switched on by the game arg --people-ring=on, builds the ring round the player in
## slices of BUILD_US a tick (the lane pieces within radius_m binned, then the footpath strips piece by piece: in one
## tick the build took 27 to 87 ms), wakes it as the zone `ring`, says when it should sleep to wake again round the
## player, and gives its numbers to people('info').
extends RefCounted

const Ring := preload("res://ai/people_ring.gd")

## Microseconds a tick the ring's build may take.
const BUILD_US := 2500
## A footpath strip's ground lies within this of its lane's height (m): a kerb, a ramp, never a drop off a deck.
const GROUND_DY := 0.9


## With --people-ring=on (people.gd setup): the ring is on, its config sound. False (people.gd's error set) when not.
static func setup(pp: Node) -> bool:
	pp.ring.on = "--people-ring=on" in OS.get_cmdline_user_args()
	var bad := Ring.problems(Ring.cfg()) if bool(pp.ring.on) else ([] as Array[String])
	if bool(pp.ring.on):
		Ring.grid()  # the class grid and the tile index it reads its offset from, at boot: 13 ms in the first ring's last slice
	if not bad.is_empty():
		pp.error = "people ring: " + "; ".join(bad)
		print("people: %s" % pp.error)
	return bad.is_empty()


## True while a build is under way (people.gd asks for a slice every tick then, not every 10th).
static func busy(pp: Node) -> bool:
	return not (pp.ring.get("job", {}) as Dictionary).is_empty()


## The rects of the zones of zones.json (world x, z): the ring keeps out of them.
static func zone_rects(pp: Node) -> Array:
	var out := []
	for zid: String in pp.data.get("zones", {}):
		var z: Dictionary = pp.data.zones[zid]
		var lo: Vector2 = pp.km(z.bounds_km[0])
		var hi: Vector2 = pp.km(z.bounds_km[1])
		out.append(Rect2(lo.min(hi), (hi - lo).abs()))
	return out


## World metres to game km [x, y] (people.gd km() the other way).
static func to_km(pp: Node, p: Vector3) -> Array:
	var off: Vector2 = pp._offset
	return [snappedf((p.x - off.x) / 1000.0, 0.00001), snappedf(-(p.z - off.y) / 1000.0, 0.00001)]


## Asleep with no zone near (people.gd _try_wake): once the world round the player is in, a build starts there; each
## call then runs a slice of it, and the ring wakes when it is done.
static func try_wake(pp: Node, focus: Vector3) -> void:
	if not bool(pp.ring.on):
		return
	if not busy(pp):
		var q: Dictionary = pp.city.core.info().get("queue", {})
		if int(q.get("attach", 0)) + int(q.get("reading", 0)) + int(q.get("waiting", 0)) > 0 or pp.city.lanes == null:
			return
		var ga := pp.get_node_or_null("/root/GameArgs")
		if ga != null and not bool(ga.get("world_ready")):
			return
		var r := float(Ring.cfg().radius_m) + 30.0
		pp.ring.job = {"focus": focus, "ids": pp.city.lanes.near(focus.x, focus.z, r), "i": 0, "phase": 0, "bins": {}, "strips": [], "why": {},
			"rects": zone_rects(pp), "us": 0, "worstUs": 0, "ticks": 0}
	var job: Dictionary = pp.ring.job
	var t0 := Time.get_ticks_usec()
	var city: Node3D = pp.city
	# ground at the strip's height (within GROUND_DY), never a street prop: none past a deck's or an embankment's edge
	var ground_ok := func(q: Vector3) -> bool:
		var g: Dictionary = city.ground_at(q.x, q.z, q.y + 1.5, false, true)
		return bool(g.hit) and absf(float(g.y) - q.y) < GROUND_DY
	var done := step(pp.city.lanes, job, t0 + BUILD_US, ground_ok)
	var spent := int(Time.get_ticks_usec() - t0)
	job.us = int(job.us) + spent
	job.worstUs = maxi(int(job.worstUs), spent)
	job.ticks = int(job.ticks) + 1
	if not done:
		return
	pp.ring.job = {}
	var again := int(pp.ring.wakes) > 0
	var t1 := Time.get_ticks_usec()
	var list := Ring.nearest(job.strips, job.focus, Ring.cfg())
	if list.is_empty():
		pp.ring.empty = int(pp.ring.empty) + 1
		return
	var z := Ring.make_zone(list, job.focus, func(p: Vector3) -> Array: return to_km(pp, p), again, {"samples": job.why})
	var last_us := int(Time.get_ticks_usec() - t1)
	z.ring["build"] = {"ms": snappedf(float(int(job.us) + last_us) / 1000.0, 0.01), "ticks": int(job.ticks), "worstTickMs": snappedf(float(maxi(int(job.worstUs), last_us)) / 1000.0, 0.01),
		"endMs": snappedf(float(last_us) / 1000.0, 0.01), "worstPiece": job.get("worstPiece", [])}
	pp.ring.wakes = int(pp.ring.wakes) + 1
	pp.ring.last = z.ring
	pp._wake("ring", z)


## A slice of a build until `until` (usec): phase 0 bins the lane pieces round the player, phase 1 makes the strips
## piece by piece. True when done.
static func step(lanes: RefCounted, job: Dictionary, until: int, ground_ok := Callable()) -> bool:
	var ids: PackedStringArray = job.ids
	var c := Ring.cfg()
	var cls_of := func(id: String) -> String: return str(lanes.piece(id).get("cls", ""))
	while int(job.i) < ids.size():
		var p: Dictionary = lanes.piece(ids[int(job.i)])
		job.i = int(job.i) + 1
		if p.is_empty():
			continue
		var t0 := Time.get_ticks_usec()
		if int(job.phase) == 0:
			Ring.add_bins(job.bins, p)
		else:
			(job.strips as Array).append_array(Ring.piece_strips(p, job.bins, cls_of, job.focus, job.rects, c, job.why, ground_ok))
		var us := int(Time.get_ticks_usec() - t0)
		if us > int((job.get("worstPiece", [0, 0]) as Array)[1]) if job.has("worstPiece") else true:
			job.worstPiece = [str(p.id), us, int(job.phase), (p.pts as PackedVector3Array).size(), snappedf(float(p.get("length", 0.0)), 0.1)]
		if Time.get_ticks_usec() >= until:
			return false
	if int(job.phase) == 0:
		job.phase = 1
		job.i = 0
		return false
	return true


## Awake as the ring (people.gd _tick): true when it should sleep now (to wake again round the player, or for a zone of
## zones.json that the player came near): past recentre_m with no ring person in sight, past sleep_m in any case.
static func should_sleep(pp: Node, focus: Vector3) -> bool:
	var c: Vector2 = pp.km(pp.zone.centre_km)
	var d := Vector2(focus.x - c.x, focus.z - c.y).length()
	for zid: String in pp.data.get("zones", {}):
		var z: Dictionary = pp.data.zones[zid]
		var zc: Vector2 = pp.km(z.centre_km)
		if Vector2(focus.x - zc.x, focus.z - zc.y).length() < float(z.get("activate_m", 300.0)):
			pp.ring.why = "zone %s" % zid
			return true
	if d > float(pp.zone.get("sleep_m", 120.0)):
		pp.ring.why = "sleep_m"
		return true
	if d < float(pp.zone.get("recentre_m", 70.0)):
		return false
	for id: int in pp.people:
		if pp._visible(pp.people[id].pos, focus):
			return false
	pp.ring.why = "recentre"
	return true


## The ring's numbers for people('info'): {on, wakes, empty (builds that found no strip), why (the last sleep), last:
## {byClass: {class: {paths, m, walkers (by day)}}, main, view (the main class's day range in view), samples, build:
## {ms, ticks, worstTickMs}, again}, centre (world x, z), fromCentre (m), near: [[path, class, length, m from the
## player, walkers by day, share of free cells]] (the 10 nearest)}.
static func numbers(pp: Node) -> Dictionary:
	var out: Dictionary = (pp.ring as Dictionary).duplicate()
	out.erase("job")
	out["building"] = busy(pp)
	if str(pp.zone_id) != "ring":
		return out
	var c: Vector2 = pp.km(pp.zone.centre_km)
	var f: Vector3 = pp._focus()
	out["centre"] = [snappedf(c.x, 0.1), snappedf(c.y, 0.1)]
	out["fromCentre"] = snappedf(Vector2(f.x - c.x, f.z - c.y).length(), 0.1)
	var rows := []
	for pi in (pp.path_defs as Array).size():
		var wp: Dictionary = pp.walk.paths[pi]
		var free: PackedByteArray = wp.free
		var n := 0
		for b in free:
			n += 1 if b != 0 else 0
		var mid: Vector3 = (wp.pts as PackedVector3Array)[(wp.pts as PackedVector3Array).size() / 2]
		var d: Dictionary = pp.path_defs[pi].def
		rows.append([str(d.id), str(d.get("cls", "")), snappedf(float(wp.len), 0.1), snappedf(Vector2(mid.x - f.x, mid.z - f.z).length(), 0.1), int(d.n),
			snappedf(float(n) / maxf(1.0, float(free.size())), 0.01)])
	rows.sort_custom(func(a: Array, b: Array) -> bool: return float(a[3]) < float(b[3]))
	out["near"] = rows.slice(0, 10)
	return out
