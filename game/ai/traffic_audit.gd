## The traffic's own checks (game/ai/traffic.gd `audit`; P2-045, P2-096, P2-161): counted as the traffic runs, apart
## from the code that drives the agents, so a scenario can prove the rules. Every agent's piece is one its mode may
## use; no two bodies are inside each other; every body is inside its lane (while it moves over to the lane beside
## it, anywhere between the two). Static: the traffic node holds the counts.
extends RefCounted

const LaneRouter := preload("res://ai/lane_router.gd")
const TG := preload("res://ai/traffic_geo.gd")
const Habits := preload("res://ai/traffic_habits.gd")
const Live := preload("res://ai/traffic_live.gd")
const Indicators := preload("res://ai/traffic_indicators.gd")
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
## turns: {"path kind": n}, slides, slideMaxM, slideList, jxSameWay, jxSameWayMax (P2-1013)}.
static func fresh() -> Dictionary:
	return {"ticks": 0, "checks": 0, "bad": 0, "badList": [], "entries": {}, "closedToCars": {}, "spawned": {}, "putDown": 0,
		"overlapTicks": 0, "overlapMax": 0.0, "overlapList": [], "offLane": 0, "offList": [], "laneChanges": 0,
		"despawned": {}, "popIn": 0, "popOut": 0, "stuck": 0, "stuckList": [], "horns": {}, "kinds": {}, "maxSpeed": {}, "turns": {},
		"slides": 0, "slideMaxM": 0.0, "slideList": [], "jxSameWay": 0, "jxSameWayMax": 0.0}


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
		# (P2-1013) two bodies going the same way (headings under 120 degrees apart) over 0.1 m inside each other (boxes
		# shrunk 0.1 m a side) with one of them on a junction path where there is no signal (the rings have none): by check
		var A0: Dictionary = t.bodies[int(h[0])]
		var B0: Dictionary = t.bodies[int(h[1])]
		if t.zone == null and float(h[2]) > 0.1 and (bool(A0.get("jx", false)) or bool(B0.get("jx", false))) and (A0.get("hd", A0.f) as Vector3).dot(B0.get("hd", B0.f)) > -0.5:
			audit.jxSameWay = int(audit.get("jxSameWay", 0)) + 1
			audit.jxSameWayMax = maxf(float(audit.get("jxSameWayMax", 0.0)), snappedf(float(h[2]), 0.01))
			var jl: Array = audit.get("jxList", [])
			if jl.size() < 6:
				jl.append({"a": A0.get("kind", "player"), "b": B0.get("kind", "player"), "m": snappedf(float(h[2]), 0.01), "pieces": [A0.get("piece", ""), B0.get("piece", "")],
					"v": [snappedf(float(A0.get("speed", 0.0)), 0.1), snappedf(float(B0.get("speed", 0.0)), 0.1)], "still": [A0.has("still"), B0.has("still")],
					"at": [_xz(A0.get("dp", A0.p)), _xz(B0.get("dp", B0.p))], "head": [_xz(A0.get("hd", A0.f)), _xz(B0.get("hd", B0.f))], "t": snappedf(float(t.now), 0.1)})
				audit["jxList"] = jl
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
				"s": [snappedf(float(A.get("s", 0.0)), 0.1), snappedf(float(B.get("s", 0.0)), 0.1)],
				"id": [A.get("id", -1), B.get("id", -1)], "from": [A.get("from", ""), B.get("from", "")], "bias": [snappedf(float(A.get("bias", 0.0)), 0.01), snappedf(float(B.get("bias", 0.0)), 0.01)],
				"edge": [A.has("edge"), B.has("edge")]})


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


## (P2-790) Why agent `id` does or does not move over to the lane beside it now, read only (the hook traffic('why')):
## its state, the body that limits its room, and for each lane beside it every test of Habits._move_over (usable, the
## shift, the room left on that lane, side_free at the full look and at the patient look, behind_clear) and, while it
## moves over, the slide's band test and whether its pull-out clears the body ahead. {} when no such agent.
static func why_over(t: Node, id: int) -> Dictionary:
	var i := -1
	for k in (t.agents as Array).size():
		if int(t.agents[k].id) == id:
			i = k
			break
	if i < 0 or i >= (t.bodies as Array).size():
		return {}
	var a: Dictionary = t.agents[i]
	var fr: Vector2 = TG.free_ahead(i, t.bodies, t.grid, t.CELL_M)
	var out := {"id": id, "kind": a.kind, "piece": a.piece, "from": a.from, "s": snappedf(float(a.s), 0.01), "lat": snappedf(float(a.lat), 0.01),
		"bias": snappedf(float(a.bias), 0.01), "yaw": snappedf(float(a.get("yaw", 0.0)), 0.001), "cu": snappedf(float(a.get("cu", 1.0)), 0.001),
		"cl": snappedf(float(a.get("cl", 0.0)), 0.01), "cm": snappedf(float(a.get("cm", 0.0)), 0.001), "speed": snappedf(float(a.speed), 0.01), "wait": snappedf(float(a.wait), 0.1),
		"lc": snappedf(float(a.lc), 0.01), "held": a.held, "indAt": a.get("ind_at", null), "ind": a.get("ind", 0),
		"stillAhead": TG.still_ahead(i, t.bodies, TG.LOOK_M), "room": snappedf(fr.x, 0.01) if not is_inf(fr.x) else -1.0, "lead": int(fr.y)}
	if int(fr.y) >= 0:
		var b: Dictionary = t.bodies[int(fr.y)]
		var r: Vector3 = (b.get("dp", b.p) as Vector3) - (a.p as Vector3)
		out["leadBody"] = {"still": b.has("still"), "id": b.get("id", -1), "fwd": snappedf(r.dot(a.f), 0.01), "side": snappedf(r.dot(a.l), 0.01), "hl": b.hl, "hw": b.hw}
	var rows := []
	for sib: String in Habits.siblings(str(a.piece) if str(a.from) == "" else str(a.from)):
		var q: Dictionary = t.lanes.piece(sib)
		var row := {"id": sib, "lane": not q.is_empty() and str(q.get("kind", "")) == "lane"}
		if not row.lane:
			rows.append(row)
			continue
		row["usable"] = LaneRouter.usable(q, str(a.mode))
		var at: Vector3 = a.p
		var c: Dictionary = t.lanes.closest_on(sib, at.x, at.y, at.z, 3.0)
		if c.is_empty():
			row["closest"] = null
			rows.append(row)
			continue
		var shift := ((c.pos as Vector3) - at).dot(a.l)
		row["shift"] = snappedf(shift, 0.01)
		row["left"] = snappedf(float(q.length) - float(c.t), 0.1)
		var back := 6.0 + maxf(0.0, 10.0 - float(a.speed))
		row["sideFree"] = TG.side_free(i, t.bodies, t.grid, t.CELL_M, shift, back, 4.0)
		row["sideFreePatient"] = TG.side_free(i, t.bodies, t.grid, t.CELL_M, shift, 0.0, 4.0)
		row["behindClear"] = Habits.behind_clear(t, i, shift)
		rows.append(row)
	out["beside"] = rows
	if str(a.from) != "":
		var off := float(a.lat) - float(a.bias)
		out["slideFree"] = TG.side_free(i, t.bodies, t.grid, t.CELL_M, -off, 1.0, 1.5, float(a.get("cu", 0.0)) > 0.0)
		var ra: Vector2 = Habits.room_ahead(t, a, i)
		out["roomOnCurve"] = snappedf(ra.x, 0.01) if not is_inf(ra.x) else -1.0
		out["leadOnCurve"] = _body_row(a, t.bodies, int(ra.y))
		out["band"] = _band(a, i, t.bodies, -off, 1.0, 1.5)
	return out


## (P2-790) Body j as agent a sees it: {id, kind, still, speed, wait, piece, fwd, side, yaw} (null when none).
static func _body_row(a: Dictionary, bodies: Array, j: int) -> Variant:
	if j < 0 or j >= bodies.size():
		return null
	var b: Dictionary = bodies[j]
	var r: Vector3 = (b.get("dp", b.p) as Vector3) - (a.p as Vector3)
	return {"id": b.get("id", -1), "kind": b.get("kind", "still" if b.has("still") else "player"), "speed": snappedf(float(b.get("speed", 0.0)), 0.01),
		"wait": snappedf(float(b.get("wait", 0.0)), 0.1), "piece": b.get("piece", ""), "from": b.get("from", ""), "fwd": snappedf(r.dot(a.f), 0.01),
		"side": snappedf(r.dot(a.l), 0.01), "yaw": snappedf(float(b.get("yaw", 0.0)), 0.01), "free": snappedf(float(b.get("free", -1.0)), 0.01) if not is_inf(float(b.get("free", -1.0))) else -1.0}


## (P2-790) The bodies in the band agent i still has to cross (TG.side_free's test, without its yield), as rows.
static func _band(a: Dictionary, i: int, bodies: Array, shift: float, back: float, front: float) -> Array:
	var rows := []
	for j in bodies.size():
		if j == i:
			continue
		var B: Dictionary = bodies[j]
		var r: Vector3 = (B.get("dp", B.p) as Vector3) - (a.p as Vector3)
		if absf(r.y) > 3.0:
			continue
		var fwd := r.dot(a.f)
		var reach := float(a.hl) + float(B.hl)
		if fwd < -back - reach or fwd > front + reach:
			continue
		var side := r.dot(a.l)
		var clear := float(a.hw) + TG.side_reach(a, B) + TG.SIDE_M
		if side > minf(0.0, shift) - clear and side < maxf(0.0, shift) + clear and absf(side) > clear - TG.SIDE_M * 0.5:
			rows.append(_body_row(a, bodies, j))
	return rows


## traffic.gd info(): {on, count, agents: [...], audit, models, overlaps: [[id, id, metres]], zone, live, signals, cost}.
static func info(t: Node, with_agents: bool, cost: Dictionary) -> Dictionary:
	var list := []
	if with_agents:
		for a: Dictionary in t.agents:
			var p: Dictionary = t.lanes.piece(a.piece)
			var pos: Vector3 = a.p if bool(a.vis) else Vector3.ZERO
			list.append({"id": a.id, "mode": a.mode, "kind": a.kind, "piece": a.piece, "modes": p.get("modes", []), "cls": p.get("cls", ""),
				"pos": [pos.x, pos.y, pos.z], "speed": a.speed, "dist": a.dist, "model": a.get("model", ""), "held": a.held, "lat": a.lat, "yaw": a.get("yaw", 0.0), "steer": a.get("steer", 0.0), "ind": a.get("ind", 0), "hz": a.get("hz", false), "indLit": Indicators.lit(a, t.now), "head": [(a.get("hd", a.f) as Vector3).x, (a.get("hd", a.f) as Vector3).z],
				"s": a.get("s", 0.0), "len": p.get("length", 0.0), "wait": a.get("wait", 0.0), "from": a.get("from", ""),
				"rider": is_instance_valid(a.node) and bool((a.node as Node).get_meta("rider", false))})
	return {"on": t.running, "auto": t.auto, "count": t.agents.size(), "agents": list, "audit": t.audit, "models": t.models_used, "overlaps": t.overlaps(),
		"zone": t.zone.info(t.now) if t.zone != null else null, "live": Live.info(t) if t.opts.has("live") else null, "signals": t.signals.info(), "indicators": Indicators.info(t), "riders": t.riders.info() if t.riders != null else {},
		"space": t.sring, "cost": {"tickMs": snappedf(float(cost.us) / maxf(1.0, float(cost.n)) / 1000.0, 0.001), "tickMsMax": snappedf(float(cost.max) / 1000.0, 0.001), "ticks": cost.n}}


## traffic.gd count_entry: an agent came onto piece p (entries by mode, onto a piece closed to cars, a zone's turns).
static func entry(t: Node, a: Dictionary, p: Dictionary) -> void:
	var audit: Dictionary = t.audit
	audit.entries[a.mode] = int(audit.entries.get(a.mode, 0)) + 1
	if not ("car" in (p.get("modes", []) as Array)):
		audit.closedToCars[a.kind] = int(audit.closedToCars.get(a.kind, 0)) + 1
		if a.kind != a.mode:
			audit.closedToCars[a.mode] = int(audit.closedToCars.get(a.mode, 0)) + 1
	# a junction path that turns (not the straightest way on) by kind: "no car turns at the crossing" reads this
	if str(p.kind) == "path" and t.zone != null and (t.zone.d.get("turns", {}) as Dictionary).has(str(p.id)):
		var key := "%s %s" % [str(p.id), a.kind]
		audit.turns[key] = int(audit.turns.get(key, 0)) + 1
