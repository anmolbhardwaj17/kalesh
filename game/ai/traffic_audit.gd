## The traffic's own checks (game/ai/traffic.gd `audit`; P2-045, P2-096, P2-161): counted as the traffic runs, apart
## from the code that drives the agents, so a scenario can prove the rules. Every agent's piece is one its mode may
## use; no two bodies are inside each other; every body is inside its lane (while it moves over to the lane beside
## it, anywhere between the two). Static: the traffic node holds the counts.
extends RefCounted

const LaneRouter := preload("res://ai/lane_router.gd")
const TG := preload("res://ai/traffic_geo.gd")
## A body off its lane is looked for every this many checks of an agent in the ring, every OFF_LOOKS looks in a zone.
const OFF_EVERY := 8
const OFF_LOOKS := 5


## A new audit: {ticks, checks, bad, badList, entries: {mode: n}, closedToCars: {kind or mode: n}, spawned: {mode: n},
## putDown, overlapTicks, overlapMax, overlapList, offLane, offList, laneChanges, despawned: {why: n}, popIn, popOut,
## stuck, horns: {why: n}, kinds: {kind: n}, maxSpeed: {kind: m/s}, turns: {"path kind": n}}.
static func fresh() -> Dictionary:
	return {"ticks": 0, "checks": 0, "bad": 0, "badList": [], "entries": {}, "closedToCars": {}, "spawned": {}, "putDown": 0,
		"overlapTicks": 0, "overlapMax": 0.0, "overlapList": [], "offLane": 0, "offList": [], "laneChanges": 0,
		"despawned": {}, "popIn": 0, "popOut": 0, "stuck": 0, "horns": {}, "kinds": {}, "maxSpeed": {}, "turns": {}}


## The checks of an agent on its piece: the piece is one its mode may use (apart from the chooser), now and then that
## its body is inside its lane, and the fastest of its kind. Every tick in the ring, every look in a zone.
static func agent(t: Node, a: Dictionary, p: Dictionary) -> void:
	var audit: Dictionary = t.audit
	audit.checks += 1
	if not LaneRouter.usable(p, a.mode):
		audit.bad += 1
		if (audit.badList as Array).size() < 10:
			audit.badList.append({"agent": a.id, "mode": a.mode, "piece": a.piece, "modes": p.get("modes", null)})
	a["looks"] = int(a.get("looks", 0)) + 1
	if int(a.looks) % (OFF_EVERY if t.zone == null else OFF_LOOKS) == 0 and bool(a.vis) and not p.is_empty():
		_off_lane(t, a, p)
	if float(a.speed) > float(audit.maxSpeed.get(a.kind, 0.0)):
		audit.maxSpeed[a.kind] = snappedf(float(a.speed), 0.01)


## Counts a body that is not inside its lane: its middle farther from the lane's middle than the lane's half width
## less its own (0.2 m to spare); while it moves over to the lane beside it, anywhere between the two.
static func _off_lane(t: Node, a: Dictionary, p: Dictionary) -> void:
	var at: Vector3 = a.p
	# the body's distance from the lane's line, measured on the points round where the agent says it is (a body
	# elsewhere than its agent says is far from them and counts)
	var pts: PackedVector3Array = p.pts
	var d := INF
	if p.has("acc") and pts.size() > 1:
		var acc: PackedFloat32Array = p.acc
		var i := clampi(acc.bsearch(float(a.s), false) - 1, 0, pts.size() - 2)
		for k in range(maxi(0, i - 1), mini(pts.size() - 1, i + 2)):
			var a2 := Vector2(pts[k].x, pts[k].z)
			var ab := Vector2(pts[k + 1].x, pts[k + 1].z) - a2
			var l2 := ab.length_squared()
			var f := clampf((Vector2(at.x, at.z) - a2).dot(ab) / l2, 0.0, 1.0) if l2 > 1e-6 else 0.0
			d = minf(d, Vector2(at.x, at.z).distance_to(a2 + ab * f))
	else:
		var c: Dictionary = t.lanes.closest_on(str(a.piece), at.x, at.y, at.z)
		if c.is_empty():
			return
		d = float(c.d)
	var over := d + float(a.hw) - float(p.width) * 0.5
	if over > (0.2 if str(a.from) == "" else float(p.width) + 0.2):
		t.audit.offLane += 1
		if (t.audit.offList as Array).size() < 10:
			t.audit.offList.append({"agent": a.id, "kind": a.kind, "piece": a.piece, "overM": snappedf(over, 0.01), "t": snappedf(float(t.now), 0.1)})


## Counts the pairs among the first n bodies whose footprints overlap now (boxes shrunk by 0.1 m a side).
static func overlaps(t: Node, n: int) -> void:
	var hits := TG.overlaps(t.bodies, n, t.grid, t.CELL_M, 0.1)
	if hits.is_empty():
		return
	var audit: Dictionary = t.audit
	audit.overlapTicks += 1
	for h: Array in hits:
		audit.overlapMax = maxf(float(audit.overlapMax), float(h[2]))
		if (audit.overlapList as Array).size() < 10:
			var A: Dictionary = t.bodies[int(h[0])]
			var B: Dictionary = t.bodies[int(h[1])]
			audit.overlapList.append({"a": A.get("kind", ""), "b": B.get("kind", ""), "m": h[2], "piece": A.get("piece", ""), "t": snappedf(float(t.now), 0.1),
				"yaw": [snappedf(rad_to_deg(float(A.get("yaw", 0.0))), 0.1), snappedf(rad_to_deg(float(B.get("yaw", 0.0))), 0.1)],
				"move": [str(A.get("from", "")) != "", str(B.get("from", "")) != ""], "v": [snappedf(float(A.get("speed", 0.0)), 0.1), snappedf(float(B.get("speed", 0.0)), 0.1)]})
