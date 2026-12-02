## The traffic's own checks (game/ai/traffic.gd `audit`; P2-045, P2-096, P2-161): counted as the traffic runs, apart
## from the code that drives the agents, so a scenario can prove the rules. Every agent's piece is one its mode may
## use; no two bodies are inside each other; every body is inside its lane (while it moves over to the lane beside
## it, anywhere between the two). Static: the traffic node holds the counts.
extends RefCounted

const LaneRouter := preload("res://ai/lane_router.gd")
const TG := preload("res://ai/traffic_geo.gd")
const Habits := preload("res://ai/traffic_habits.gd")
## A body off its lane is looked for every this many checks of an agent in the ring, every OFF_LOOKS looks in a zone.
const OFF_EVERY := 8
const OFF_LOOKS := 5
## (P2-769) A body slides when its rear axle moves sideways to the way the body faces: more than SLIDE_M between two
## checks and at more than SLIDE_DEG to its heading. A car's rear axle never moves sideways (the steered curve of
## traffic_habits.gd turns the body about it), so any such move is a body pushed across the road or a snapped pose.
const SLIDE_M := 0.05
const SLIDE_DEG := 12.0
## A move longer than this between two checks is a put down, not a step (never a slide).
const SLIDE_JUMP_M := 3.0


## A new audit: {ticks, checks, bad, badList, entries: {mode: n}, closedToCars: {kind or mode: n}, spawned: {mode: n},
## putDown, overlapTicks, overlapMax, overlapList, offLane, offList, laneChanges, despawned: {why: n}, popIn, popOut,
## stuck, stuckList (P2-788: who stood and what held it), horns: {why: n}, kinds: {kind: n}, maxSpeed: {kind: m/s},
## turns: {"path kind": n}, slides, slideMaxM, slideList}.
static func fresh() -> Dictionary:
	return {"ticks": 0, "checks": 0, "bad": 0, "badList": [], "entries": {}, "closedToCars": {}, "spawned": {}, "putDown": 0,
		"overlapTicks": 0, "overlapMax": 0.0, "overlapList": [], "offLane": 0, "offList": [], "laneChanges": 0,
		"despawned": {}, "popIn": 0, "popOut": 0, "stuck": 0, "stuckList": [], "horns": {}, "kinds": {}, "maxSpeed": {}, "turns": {},
		"slides": 0, "slideMaxM": 0.0, "slideList": []}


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
				"move": [str(A.get("from", "")) != "", str(B.get("from", "")) != ""], "v": [snappedf(float(A.get("speed", 0.0)), 0.1), snappedf(float(B.get("speed", 0.0)), 0.1)],
				# (P2-769) what a cause needs: both pieces, where each stands across its lane and its half width
				"pieces": [A.get("piece", ""), B.get("piece", "")], "lat": [snappedf(float(A.get("lat", 0.0)), 0.01), snappedf(float(B.get("lat", 0.0)), 0.01)],
				"hw": [snappedf(float(A.get("hw", 0.0)), 0.01), snappedf(float(B.get("hw", 0.0)), 0.01)], "gapM": snappedf(((B.get("dp", B.p) as Vector3) - (A.get("dp", A.p) as Vector3)).length(), 0.01),
				"at": [_xz(A.get("dp", A.p)), _xz(B.get("dp", B.p))], "head": [_xz(A.get("hd", A.f)), _xz(B.get("hd", B.f))], "hl": [snappedf(float(A.hl), 0.01), snappedf(float(B.hl), 0.01)],
				"s": [snappedf(float(A.get("s", 0.0)), 0.1), snappedf(float(B.get("s", 0.0)), 0.1)]})


static func _xz(v: Variant) -> Array:
	var p: Vector3 = v
	return [snappedf(p.x, 0.01), snappedf(p.z, 0.01)]


## (P2-769) Counts the bodies among the first n agents that slid sideways since the last check (SLIDE_M, SLIDE_DEG):
## both its drawn middle (dp) and its drawn rear axle (dp less PIVOT_K of the half length along hd) moved across the
## heading (the mean of the two checks'). A body that rolls moves one of them along its heading: the middle on a bend of
## its lane (the body faces the lane's way there), the rear axle on its steered curve across the lane (it turns about
## it); a body pushed across the road or a snapped pose moves both. Each agent keeps its last middle, axle and heading
## (smd, sax, sah); a hidden one forgets them. The worst is kept in slideWorst.
static func slides(t: Node, n: int) -> void:
	var audit: Dictionary = t.audit
	for i in n:
		var a: Dictionary = t.bodies[i]
		if not bool(a.get("vis", false)) or not a.has("dp") or not a.has("hd"):
			a.erase("sax")
			continue
		var h: Vector3 = a.hd
		var md: Vector3 = a.dp
		var ax: Vector3 = md - h * (float(a.hl) * Habits.PIVOT_K)
		if a.has("sax"):
			var hm := h + (a.sah as Vector3)
			hm.y = 0.0
			if hm.length_squared() > 1e-6:
				hm = hm.normalized()
				var s1 := _across(md - (a.smd as Vector3), hm)
				var s2 := _across(ax - (a.sax as Vector3), hm)
				var side := minf(s1.x, s2.x)
				if side > 0.0:
					audit.slides = int(audit.get("slides", 0)) + 1
					var row := {"kind": a.get("kind", ""), "piece": a.get("piece", ""), "sideM": snappedf(side, 0.01),
						"moveM": snappedf(s1.y, 0.01), "deg": snappedf(minf(s1.z, s2.z), 0.1), "yaw": snappedf(rad_to_deg(float(a.get("yaw", 0.0))), 0.1),
						"v": snappedf(float(a.get("speed", 0.0)), 0.1), "t": snappedf(float(t.now), 0.1),
						"from": a.get("from", ""), "cu": snappedf(float(a.get("cu", 1.0)), 0.01), "lat": snappedf(float(a.get("lat", 0.0)), 0.01), "bias": snappedf(float(a.get("bias", 0.0)), 0.01)}
					if side > float(audit.get("slideMaxM", 0.0)):
						audit.slideMaxM = snappedf(side, 0.01)
						audit["slideWorst"] = row
					if (audit.slideList as Array).size() < 10:
						audit.slideList.append(row)
		a["smd"] = md
		a["sax"] = ax
		a["sah"] = h


## A point's move `mv` against the heading `hm` (flat, unit): Vector3(metres across when it is a slide (over SLIDE_M
## across and over SLIDE_DEG off the heading, under SLIDE_JUMP_M long), else 0; the move's length; its angle, degrees).
static func _across(mv: Vector3, hm: Vector3) -> Vector3:
	mv.y = 0.0
	var m := mv.length()
	if m <= SLIDE_M or m >= SLIDE_JUMP_M:
		return Vector3(0.0, m, 0.0)
	var side := absf(mv.dot(Vector3(hm.z, 0.0, -hm.x)))
	var deg := rad_to_deg(acos(clampf(absf(mv.dot(hm)) / m, 0.0, 1.0)))
	return Vector3(side if side > SLIDE_M and deg > SLIDE_DEG else 0.0, m, deg)
