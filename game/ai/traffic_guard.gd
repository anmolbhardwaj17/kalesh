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
## edges}; a.gh is how long a body has been
## held, a.gb the id of what held it.
## Static: the traffic node holds the agents.
extends RefCounted

const TG := preload("res://ai/traffic_geo.gd")
const Solid := preload("res://ai/traffic_solid.gd")
const Habits := preload("res://ai/traffic_habits.gd")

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
		a.erase("gh")
		return null
	var node: Node3D = a.node if is_instance_valid(a.node) else null
	return {"near": near, "depth": depth, "was": a.duplicate(), "xf": node.global_transform if node != null else Transform3D(), "from": at, "hd": a.get("hd", a.f)}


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
		var allowed := maxf(float(g.depth[j]), TOUCH_M)
		if TG.box_overlap(a, B, 0.0) > allowed + 1e-4 or (not mid.is_empty() and TG.box_overlap(mid, B, 0.0) > allowed + 1e-4):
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
		a.erase("gh")
		return
	var was: Dictionary = g.was
	for key: Variant in a.keys():
		if not was.has(key):
			a.erase(key)
	for key: Variant in was:
		a[key] = was[key]
	a.speed = 0.0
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
