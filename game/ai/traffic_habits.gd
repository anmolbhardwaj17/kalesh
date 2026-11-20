## Delhi habits of the zone traffic (P2-161, game/ai/traffic.gd): what an agent does besides following its lane.
## Horns: when a signal turns green, the drivers behind the first of a queue that has not moved sound theirs (each by
## its kind's `horn` share, a moment after the change, later the further back); a driver stopped behind a body that
## stands in its lane (not a red) does too, every few seconds. Moving over: an agent held up by a body that stands, or
## that crawls well under the agent's own speed, moves to the lane beside it when no body is in that lane's way,
## sideways no faster than a vehicle steers; it keeps its place across the lane (`bias`: two-wheelers ride side by
## side). An agent that stands very long far from the player with no red ahead is taken out (counted: `stuck`).
## Static: the traffic node holds the state. Every draw comes from the traffic's seeded rng.
extends RefCounted

const LaneRouter := preload("res://ai/lane_router.gd")
const TG := preload("res://ai/traffic_geo.gd")

## Seconds an agent stands behind a body before it looks at the lane beside it, and between two tries.
const BLOCKED_S := 2.5
const CHANGE_REST_S := 6.0
## No moving over this near the end of a piece (the junction mouth), metres.
const END_KEEP_M := 30.0
## Sideways speed while moving over: this share of the forward speed, inside these limits, m/s.
const SIDE_K := 0.35
const SIDE_MIN := 0.5
const SIDE_MAX := 1.3
## Seconds between two horns of one driver.
const HORN_REST_S := 6.0


## One tick of an agent's habits. `lead` is the body that limits its room (-1 none), `cruise` the speed it would
## like, `near` true when that body is inside its easing distance.
static func step(t: Node, a: Dictionary, i: int, p: Dictionary, dt: float, lead: int, cruise: float, near: bool) -> void:
	var k: Dictionary = a.k
	var now: float = t.now
	# a horn that was due at the green
	if float(a.horn_at) > 0.0 and now >= float(a.horn_at):
		a.horn_at = 0.0
		if float(a.speed) < 1.5:
			t.sound_horn(a, "green")
	elif float(a.wait) > 3.0 and not bool(a.held) and lead >= 0 and now - float(a.horn_t) > HORN_REST_S:
		a.horn_t = now
		if t.rng.randf() < float(k.get("horn", 0.0)):
			t.sound_horn(a, "blocked")
	# the lane beside: held up by a body that stands, or that crawls
	a.lc = maxf(0.0, float(a.lc) - dt)
	if float(a.lc) <= 0.0 and lead >= 0 and not bool(a.held) and str(a.from) == "" and bool(k.get("lane_change", true)) and str(p.kind) == "lane":
		var lead_v := float((t.bodies[lead] as Dictionary).get("speed", 0.0))
		var blocked := float(a.wait) > BLOCKED_S
		var slow := near and float(a.speed) < cruise * 0.8 and lead_v < cruise * 0.7
		if (blocked or slow) and float(p.length) - float(a.s) > END_KEEP_M and float(a.s) > 4.0:
			_move_over(t, a, i)
	# a jam that never clears, out of the player's sight
	if float(a.wait) > float(t.ZONE_STUCK_S) and not bool(a.held):
		var focus: Vector3 = t._focus()
		if Vector2((a.p as Vector3).x - focus.x, (a.p as Vector3).z - focus.z).length() > 60.0:
			t.audit.stuck += 1
			t.lost(a, "stuck")


## Across the lane: toward its own place, sideways only as fast as a vehicle steers, and while it moves over to the
## lane beside it only while no body is in the band it still has to cross (it waits there otherwise).
static func slide(t: Node, a: Dictionary, i: int, dt: float) -> void:
	var off := float(a.lat) - float(a.bias)
	if absf(off) <= 0.02:
		a.from = ""
		return
	var moving := str(a.from) != ""
	if moving and not TG.side_free(i, t.bodies, t.grid, t.CELL_M, -off, 1.0, 1.5):
		return
	var rate := clampf(float(a.speed) * SIDE_K, SIDE_MIN if moving else 0.0, SIDE_MAX)
	a.lat = move_toward(float(a.lat), float(a.bias), rate * dt)


## Moves the agent to the lane beside its own when one is there, open to its mode and free; else it waits a little
## before it looks again.
static func _move_over(t: Node, a: Dictionary, i: int) -> void:
	var lanes: RefCounted = t.lanes
	var at: Vector3 = a.p
	for sib: String in siblings(str(a.piece)):
		var q: Dictionary = lanes.piece(sib)
		if q.is_empty() or str(q.kind) != "lane" or not LaneRouter.usable(q, str(a.mode)):
			continue
		var c: Dictionary = lanes.closest_on(sib, at.x, at.y, at.z, 3.0)
		if c.is_empty():
			continue
		var shift := ((c.pos as Vector3) - at).dot(a.l)
		if absf(shift) < 1.5 or absf(shift) > 5.0 or float(q.length) - float(c.t) < END_KEEP_M * 0.5:
			continue
		var back := 6.0 + maxf(0.0, 10.0 - float(a.speed))
		if not TG.side_free(i, t.bodies, t.grid, t.CELL_M, shift, back, 4.0):
			continue
		a.from = a.piece
		a.piece = sib
		a.s = float(c.t)
		a.nxt = ""
		a.erase("red")
		a.erase("go")
		# where it stands now, measured from the new lane's middle
		a.lat = -shift
		var room := maxf(0.0, float(q.width) * 0.5 - float(a.hw) - 0.12)
		a.bias = clampf(float(a.bias), -room, room)
		a.lc = CHANGE_REST_S
		a.wait = 0.0
		t.audit.laneChanges += 1
		return
	a.lc = 1.0


## The lane pieces beside a piece: the same strip and part, one lane to either side ("s3815.2:1" -> s3815.3:1 and
## s3815.1:1); the caller checks they are lanes of the loaded tiles.
static func siblings(piece_id: String) -> PackedStringArray:
	var out := PackedStringArray()
	var colon := piece_id.rfind(":")
	var dot := piece_id.rfind(".", colon)
	if colon < 0 or dot < 0:
		return out
	var lane := piece_id.substr(dot + 1, colon - dot - 1)
	if not lane.is_valid_int():
		return out
	for step_by: int in [1, -1]:
		out.append("%s.%d%s" % [piece_id.substr(0, dot), int(lane) + step_by, piece_id.substr(colon)])
	return out


## A signal group changed: on green, the drivers queued behind the first one sound their horns.
static func on_aspect(t: Node, id: String, group: String, aspect: int) -> void:
	if t.zone == null or aspect != 2:
		return
	for pid: String in t.signals.approaches_of(id, group):
		var queue: Array = []
		for j: int in t.by_piece.get(pid, []):
			if j < t.agents.size() and float(t.agents[j].speed) < 0.5 and bool(t.agents[j].held):
				queue.append(t.agents[j])
		queue.sort_custom(func(x: Dictionary, y: Dictionary) -> bool: return float(x.s) > float(y.s))
		for rank in range(1, queue.size()):
			var a: Dictionary = queue[rank]
			if t.rng.randf() < float((a.k as Dictionary).get("horn", 0.0)) * (0.5 if rank == 1 else 1.0):
				a.horn_at = float(t.now) + t.rng.randf_range(0.3, 1.1) + 0.3 * rank
