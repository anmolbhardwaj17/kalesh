## (P2-1085) The separation guard of the live traffic ring: the last word of a traffic step. After every behaviour
## rule has spoken (the footprint scan, the joins, the bus sweep, the lane change, the chord of a long body), a body
## never ends its step deeper inside another body's box than it began it, and never sweeps through one on the way:
## the step is taken back and the body stops (it yields; it moves on once the way is clear). Any lane, any junction
## path, any body length, the player's own bodies and the vehicles nobody drives among them.
## Why: four rounds (P2-958, 1013, 1015, 1016) each closed one rule gap at one junction and the next rerun showed the
## next pair; no rule list can name every case, so the invariant is kept here, below them all.
## Boxes are the drawn footprints (traffic_geo.gd box_overlap with no inset). A brush up to TOUCH_M is let through, so
## two bodies whose lane lines run a few centimetres too close still pass; deeper than that only a move that takes
## them apart is. A body held SQUEEZE_S steers away inside its lane and edges sideways there while it stands (two bodies
## on paths that run too close would else hold each other for good). Counts in audit.guard {holds, maxS, at, squeezes,
## edges, jxMaxS and jxAt: the longest hold on a junction path}; a.gh is how long a body has been
## held, a.gb the id of what held it. Above the step, room() and unlock() break a mutual stand (two bodies each held by
## the other): one goes, the other backs off; counts unlocks and backs in audit.guard.
## Static: the traffic node holds the agents.
extends RefCounted

const TG := preload("res://ai/traffic_geo.gd")
const Solid := preload("res://ai/traffic_solid.gd")
const Habits := preload("res://ai/traffic_habits.gd")
const Live := preload("res://ai/traffic_live.gd")
const Sweep := preload("res://ai/traffic_sweep.gd")
const Way := preload("res://ai/traffic_way.gd")

## Two boxes may brush this deep, metres (the soak counts a pair over 0.05 m; the audit's boxes shrink 0.1 m a side).
const TOUCH_M := 0.02
## A step longer than this is also checked at its middle (a far body's long step through a short one), metres.
const SWEEP_M := 0.8
## The extra reach looked at round a body for what its step could touch, metres.
const MARGIN_M := 0.6
## A body held this long edges away from what holds it, inside its lane (two bodies on paths that run too close, or
## coming the other way side by side, would else hold each other for good), seconds...
const SQUEEZE_S := 0.4
## ...moving its place across the lane this far away, on a curve leaving at this slope (the nose turns first)...
const SQUEEZE_M := 0.35
const SQUEEZE_SLOPE := 0.2
## ...and keeping this much of its lane's half width free of its side, metres.
const SQUEEZE_EDGE_M := 0.05
## ...and while it stands held it edges toward that place this fast with no step forward, a move the guard keeps only
## when it takes it no deeper into anything (two bodies on merging junction paths side by side: every step forward of
## either went deeper, so both held for good, frame Ring Road jf4963.7, 95 s), metres a second.
const EDGE_V := 0.5
## A body that edged away goes back to its own place once it has driven this far unheld, or on the next piece, metres.
const SQUEEZE_BACK_M := 12.0
## Two bodies standing this long, each the other's body ahead, are a mutual stand (unlock), seconds.
const MUTUAL_S := 2.0
## ...the other body crawling no faster than this, metres a second.
const STAND_V := 0.3
## A held body is free again once it has driven this far since the hold began, metres.
const FREE_M := 0.5
## The one that gives way backs off along its lane this fast once the guard has held the other against it this long
## (two bodies already touching where each step forward of either goes deeper: a bus turning off f:jf4962.0 and a car
## nosed into its side from f:jf4963.6), metres a second and seconds.
const BACK_V := 0.6
const BACK_AFTER_S := 0.3


## The live ring's room for agent a (index i) on piece p after its footprint scan (fr) and the gap on its lane chain
## (free): also the joins of two paths and the band a bus beside will sweep (P2-1016), the bus's own band, and a mutual
## stand broken (unlock). Notes in a.lim which rule set the room (scan, gap, merge, sweep, own).
static func room(t: Node, a: Dictionary, i: int, p: Dictionary, fr: Vector2, free: float, dt: float) -> float:
	var mr: float = Way.room(t, a, i, p)
	var sr: float = Sweep.room(t, a, i)
	a["lim"] = "scan" if fr.x <= free else "gap"
	if mr < minf(free, sr):
		a.lim = "merge"
	elif sr < free:
		a.lim = "sweep"
	free = minf(free, minf(mr, sr))
	var so: float = Sweep.own(t, a, i, free)
	if so < free:
		a.lim = "own"
	return unlock(t, a, i, fr, minf(free, so), dt)


## After agent a (index i) looked (fr: the footprint scan's room and the index of the body ahead; free: its room from
## every rule, traffic.gd _think): a mutual stand is broken. Two bodies each held by the other (by the footprint scan,
## the join rule, a bus's sweep: a junction path and the lane it joins on the frame Ring Road, f:jf4963.x into
## f:s1578.3/4, stood 20 s each with the other in its way) wait for good; the one whose other body lies less ahead of
## it (more beside it; equal, the lower id) looks again past that body and goes on, and the guard below still keeps
## the two boxes apart. Records a.ld, the id of the body that holds it (-1 none, -2 the player's or a vehicle nobody
## drives), by the rule that set its room (a.lim). Returns the room.
static func unlock(t: Node, a: Dictionary, i: int, fr: Vector2, free: float, dt: float) -> float:
	var bodies: Array = t.bodies
	var lim := str(a.get("lim", "scan"))
	var ld := -1
	if lim == "merge":
		ld = int(a.get("mb", -1))
	elif lim == "sweep":
		ld = int(a.get("sb", -1))
	elif lim == "own":
		ld = int(a.get("ob", -1))
	elif int(fr.y) >= 0 and int(fr.y) < bodies.size():
		var L: Dictionary = bodies[int(fr.y)]
		ld = int(L.id) if L.has("k") else -2
	# held by the guard: what holds it is the body it was held against, whatever the rules saw
	if a.has("gh"):
		ld = int(a.get("gb", -1)) if int(a.get("gb", -1)) >= 0 else -2
	a.ld = ld
	if ld < 0 or float(a.speed) > STAND_V:
		return free
	var j := -1
	var agents: Array = t.agents
	for k in agents.size():
		if int(agents[k].id) == ld:
			j = k
			break
	if j < 0:
		return free
	var B: Dictionary = agents[j]
	if int(B.get("ld", -1)) != int(a.id) or float(B.get("speed", 0.0)) > STAND_V or maxf(float(a.wait), float(B.get("wait", 0.0))) < MUTUAL_S:
		return free
	if not _goes_first(a, B):
		# the one that goes is held by the guard against a: a backs off along its lane to let it by
		if B.has("gh") and int(B.get("gb", -1)) == int(a.id) and float(B.gh) >= BACK_AFTER_S:
			if _back(t, a, i, dt):
				a.erase("nb")
			else:
				a["nb"] = true
			return minf(free, 0.0)
		return free
	# a goes, but the guard holds it against B and B cannot back off: a backs off instead, and B goes next
	if a.has("gh") and int(a.get("gb", -1)) == int(B.id) and bool(B.get("nb", false)) and float(a.gh) >= BACK_AFTER_S * 3.0:
		if _back(t, a, i, dt):
			return minf(free, 0.0)
	_count(t, "unlocks")
	return TG.free_ahead(i, bodies, t.grid, t.CELL_M, 0.0, Habits.live(t), j).x


## Agent a backs off BACK_V for dt along its piece (past its start onto the piece it came from), kept only when it
## goes no deeper into anything. False when it could not.
static func _back(t: Node, a: Dictionary, i: int, dt: float) -> bool:
	var p: Dictionary = t.lanes.piece(a.piece)
	var step := BACK_V * dt
	if p.is_empty():
		return false
	var g: Variant = before(t, a, i, step)
	a.s = float(a.s) - step
	a.dist = float(a.dist) - step
	# past its piece's start: back onto the piece it came from, when that one runs into this one
	if float(a.s) < 0.0:
		var q: Dictionary = t.lanes.piece(str(a.get("pv", "")))
		if q.is_empty() or not TG.joins(q, p) or float(q.length) + float(a.s) < 0.0:
			a.s = float(a.s) + step
			a.dist = float(a.dist) + step
			return false
		a.s = float(q.length) + float(a.s)
		a.piece = str(q.id)
		a.nxt = str(p.id)
		p = q
	t.place(a, p)
	if g != null and _hit(a, g) != null:
		var was: Dictionary = g.was
		for key: Variant in was:
			a[key] = was[key]
		if is_instance_valid(a.node):
			(a.node as Node3D).global_transform = g.xf
			Solid.put(a.node, bool(a.far))
		return false
	_count(t, "backs")
	return true


## One more in audit.guard[what].
static func _count(t: Node, what: String) -> void:
	if not t.audit.has("guard"):
		t.audit["guard"] = {"holds": 0, "maxS": 0.0, "at": [], "squeezes": 0, "edges": 0}
	t.audit.guard[what] = int(t.audit.guard.get(what, 0)) + 1


## Of two bodies in a mutual stand, true when a goes first: not when the guard just held a's step against b (b is in
## its way for real), yes when it just held b's against a; else (neither or both held) the one whose other body lies
## less ahead of it, else the lower id. (Not the one that stood longer: the two took turns a few centimetres each and stood 72 s.)
static func _goes_first(a: Dictionary, b: Dictionary) -> bool:
	var a_held := a.has("gh") and int(a.get("gb", -1)) == int(b.id)
	var b_held := b.has("gh") and int(b.get("gb", -1)) == int(a.id)
	if a_held != b_held:
		return b_held
	# (P2-1094) then the right of way order (traffic_way.gd): the one it lets go goes. After the guard: a step the guard
	# took back is a body in the way for real, and the order then yields to it too (Way._held_by)
	if str(a.get("lim", "")) == "merge" and int(a.get("mb", -1)) == int(b.id):
		return false
	if str(b.get("lim", "")) == "merge" and int(b.get("mb", -1)) == int(a.id):
		return true
	var ap: Vector3 = a.get("dp", a.p)
	var bp: Vector3 = b.get("dp", b.p)
	var a_sees := (bp - ap).dot(a.get("hd", a.f))
	var b_sees := (ap - bp).dot(b.get("hd", b.f))
	if absf(a_sees - b_sees) > 0.01:
		return a_sees < b_sees
	return int(a.id) < int(b.id)


## Before agent a (index i) steps `dt`: the bodies its step could touch and how deep it is in each now, with a copy
## of its state to put back. null when nothing is within reach (nothing to guard: no copy is made).
static func before(t: Node, a: Dictionary, i: int, dt: float) -> Variant:
	if str(a.piece) == "" or not bool(a.vis):
		a.erase("gh")
		return null
	if a.has("gbias") and not a.has("gh") and (str(a.piece) != str(a.gp) or float(a.dist) - float(a.gdist) > SQUEEZE_BACK_M):
		a.bias = a.gbias
		a.erase("gbias")
	var bodies: Array = t.bodies
	var at: Vector3 = a.get("dp", a.p)
	var reach := float(a.hl) + float(a.hw) + maxf(float(a.speed), float(a.get("cruise", 0.0))) * dt + MARGIN_M
	var cell := float(t.CELL_M)
	var k := Vector2i(floori(at.x / cell), floori(at.z / cell))
	var near := []
	var depth := []
	for dx in [-1, 0, 1]:
		for dz in [-1, 0, 1]:
			var bucket: Variant = t.grid.get(k + Vector2i(dx, dz))
			if bucket == null:
				continue
			for j: int in bucket:
				if j == i or j >= bodies.size():
					continue
				var B: Dictionary = bodies[j]
				if not bool(B.vis) or B.has("dead"):
					continue
				var bp: Vector3 = B.get("dp", B.p)
				var r := reach + float(B.hl) + float(B.hw)
				if absf(bp.x - at.x) > r or absf(bp.z - at.z) > r or absf(bp.y - at.y) > 3.0:
					continue
				near.append(B)
				depth.append(TG.box_overlap(a, B, 0.0))
	if near.is_empty():
		_clean(a, dt)
		return null
	var node: Node3D = a.node if is_instance_valid(a.node) else null
	return {"near": near, "depth": depth, "was": a.duplicate(), "xf": node.global_transform if node != null else Transform3D(), "from": at, "hd": a.get("hd", a.f)}


## A step the guard let through: a held body counts as held (a.gh grows) until it has driven FREE_M since the hold
## began (a.g0), so a body that creeps a few millimetres between holds is still seen as held (a car and a bus held
## against each other on the frame took turns of a tick each, a.gh never passed 0.4 s while both stood 20 s).
static func _clean(a: Dictionary, dt: float) -> void:
	if not a.has("gh"):
		return
	if float(a.dist) - float(a.get("g0", a.dist)) >= FREE_M:
		a.erase("gh")
		a.erase("g0")
	else:
		a.gh = float(a.gh) + dt


## After the step: the first body a is now (or was half way) deeper inside than before, beyond TOUCH_M; else null.
static func _hit(a: Dictionary, g: Dictionary) -> Variant:
	var to: Vector3 = a.get("dp", a.p)
	var mid := {}
	var from: Vector3 = g.from
	if from.distance_to(to) > SWEEP_M:
		var h: Vector3 = (g.hd as Vector3) + (a.get("hd", a.f) as Vector3)
		mid = {"p": (from + to) * 0.5, "f": h.normalized() if h.length_squared() > 1e-6 else a.f, "hl": a.hl, "hw": a.hw}
	var near: Array = g.near
	for j in near.size():
		var B: Dictionary = near[j]
		# (no slack past a depth already over TOUCH_M: 1e-4 a step let a creeping car ratchet 0.06 m into a bus)
		var d0 := float(g.depth[j])
		var allowed := TOUCH_M + 1e-4 if d0 <= TOUCH_M else d0 + 1e-6
		if TG.box_overlap(a, B, 0.0) > allowed or (not mid.is_empty() and TG.box_overlap(mid, B, 0.0) > allowed):
			return B
	return null


## After agent a stepped: when the step took it into a body (_hit), its state before the step is put back and it
## stops; it is counted as held. `dt` is the time the step stood for.
static func after(t: Node, a: Dictionary, g: Variant, dt: float) -> void:
	if g == null:
		return
	if a.has("dead") or str(a.piece) == "":
		a.erase("gh")
		return
	var B: Variant = _hit(a, g)
	if B == null:
		_clean(a, dt)
		return
	var was: Dictionary = g.was
	for key: Variant in a.keys():
		if not was.has(key):
			a.erase(key)
	for key: Variant in was:
		a[key] = was[key]
	a.speed = 0.0
	if not a.has("gh"):
		a.g0 = float(a.dist)
	a.gh = float(a.get("gh", 0.0)) + dt
	a.gb = (B as Dictionary).get("id", -1)
	# a body held counts as waiting (the live ring takes one stuck out of sight out at stuck_s)
	a.wait = float(a.get("wait", 0.0)) + dt
	if is_instance_valid(a.node):
		(a.node as Node3D).global_transform = g.xf
		Solid.put(a.node, bool(a.far))
	var audit: Dictionary = t.audit
	if not audit.has("guard"):
		audit["guard"] = {"holds": 0, "maxS": 0.0, "at": [], "squeezes": 0, "edges": 0}
	if float(a.gh) >= SQUEEZE_S:
		_squeeze(t, a, B)
		_edge(t, a, g, dt)
	var gd: Dictionary = audit.guard
	gd.holds = int(gd.holds) + 1
	if float(a.gh) > float(gd.maxS):
		gd.maxS = snappedf(float(a.gh), 0.01)
		var b: Dictionary = B
		gd.at = [a.kind, b.get("kind", "still" if b.has("still") else "player"), str(a.piece), str(b.get("piece", "")), snappedf(TG.box_overlap(a, b, 0.0), 0.01),
			snappedf(float(b.get("gh", 0.0)), 0.1), b.get("gb", -1) == a.id, snappedf(float(b.get("speed", 0.0)), 0.1), _xz(a.get("dp", a.p)), _xz(b.get("dp", b.p)),
			_xz(a.get("hd", a.f)), _xz(b.get("hd", b.f))]
	# (P2-1094) the longest hold on a junction path (the held body or the one holding it on one), judged apart from the
	# lane holds (the frame's side by side lane holds are P2-1096's)
	if float(a.gh) > float(gd.get("jxMaxS", 0.0)) and (_on_path(t, a) or _on_path(t, B)):
		gd["jxMaxS"] = snappedf(float(a.gh), 0.01)
		gd["jxAt"] = [a.kind, str(a.piece), str((B as Dictionary).get("piece", ""))]


static func _on_path(t: Node, b: Dictionary) -> bool:
	return str((t.lanes.piece(str(b.get("piece", ""))) as Dictionary).get("kind", "")) == "path"


static func _xz(v: Variant) -> Array:
	var p: Vector3 = v
	return [snappedf(p.x, 0.01), snappedf(p.z, 0.01)]


## A held body steers away from the body that holds it, inside its lane: its place across the lane (a.bias) moves
## SQUEEZE_M away (as far as the lane allows) on a curve that leaves at SQUEEZE_SLOPE, so its next creep turns its nose
## away about its rear axle (traffic_habits.gd slide) instead of going straight on into the other body. Its own place
## is kept in a.gbias until it goes back.
static func _squeeze(t: Node, a: Dictionary, b: Dictionary) -> void:
	if a.has("gbias") and float(a.get("cu", 1.0)) < 1.0 and absf(float(a.get("cb", INF)) - float(a.bias)) < 0.01:
		return
	var p: Dictionary = t.lanes.piece(a.piece)
	if p.is_empty():
		return
	var room := maxf(0.0, float(p.width) * 0.5 - float(a.hw) - SQUEEZE_EDGE_M)
	var side := ((b.get("dp", b.p) as Vector3) - (a.get("dp", a.p) as Vector3)).dot(a.l)
	var away := -signf(side) if absf(side) > 0.01 else 1.0
	var want := clampf(float(a.lat) + away * SQUEEZE_M, -room, room)
	if absf(want - float(a.lat)) < 0.05:
		return
	if not a.has("gbias"):
		a.gbias = float(a.get("bias", 0.0))
	a.gp = str(a.piece)
	a.gdist = float(a.dist)
	a.bias = want
	Habits._curve(a, signf(want - float(a.lat)) * SQUEEZE_SLOPE)
	t.audit.guard.squeezes = int(t.audit.guard.squeezes) + 1


## A held body edges sideways toward its place across the lane (a.bias, set away by _squeeze), EDGE_V, no step forward;
## kept only when _hit finds it no deeper in anything than before the step, else put back. Its curve starts again from
## where it stands.
static func _edge(t: Node, a: Dictionary, g: Dictionary, dt: float) -> void:
	var off := float(a.bias) - float(a.lat)
	if absf(off) < 0.01:
		return
	var p: Dictionary = t.lanes.piece(a.piece)
	if p.is_empty():
		return
	var lat0 := float(a.lat)
	var was := {"p": a.p, "f": a.f, "l": a.l, "dp": a.get("dp", a.p), "hd": a.get("hd", a.f)}
	a.lat = lat0 + clampf(off, -EDGE_V * dt, EDGE_V * dt)
	t.place(a, p)
	if _hit(a, g) != null:
		a.lat = lat0
		for key: String in was:
			a[key] = was[key]
		if is_instance_valid(a.node):
			(a.node as Node3D).global_transform = g.xf
			Solid.put(a.node, bool(a.far))
		return
	Habits._curve(a, 0.0)
	t.audit.guard["edges"] = int(t.audit.guard.get("edges", 0)) + 1
