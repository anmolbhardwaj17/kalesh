## (P2-1111, harness/design/TRAFFIC_FOUNDATION.md 5) The live traffic ring on the space ledger, behind the game arg
## --traffic-space=on (or ring.json "space": true): traffic.gd _think, _go and place come here when the ring started on
## the ledger (t.sring). A body moves every tick by Space.move inside what it owns (never a scan); when it looks it
## gives back what its rear passed, extends its route by the ring's next_of and its claim ahead by its stopping run
## and gap (traffic_junction.gd reach: never onto a junction path without the reservation), passes a foreign body
## inside its lane (Space.pass_lat) or cuts its claim back behind one, and asks for the lane beside (traffic_shift.gd
## decide) when a stood blocker holds it. Each tick the foreign bodies (the player, vehicles nobody drives) are
## projected afresh and the junction requests served; each ring step the wait-for graph (traffic_waits.gd) classes the
## stopped bodies and breaks loops. The conflict table (traffic_conflicts.gd) is built for the pieces round the player
## in time slices (BUILD_MS a tick, nearest first); a body is put down and routed only on built pieces. The pose bound:
## the keep left of a narrow lane and the passing lat are clamped to Space.lat_room. Replaces, for this ring only,
## free_ahead, _gap_ahead, the guard, the right of way order, the bus band and the slide's band stop. Zones untouched.
## A hold behind a stood blocker lasts while that blocker stands where the hold found it; a body with no way on (a
## road's end, the table's edge, a junction path with no exit) is held there and left out of the wait graph.
extends RefCounted

const Space := preload("res://ai/traffic_space.gd")
const Conf := preload("res://ai/traffic_conflicts.gd")
const Junction := preload("res://ai/traffic_junction.gd")
const Shift := preload("res://ai/traffic_shift.gd")
const Waits := preload("res://ai/traffic_waits.gd")
const Live := preload("res://ai/traffic_live.gd")
const TG := preload("res://ai/traffic_geo.gd")
const Habits := preload("res://ai/traffic_habits.gd")
const LaneRouter := preload("res://ai/lane_router.gd")
const Solid := preload("res://ai/traffic_solid.gd")

## The conflict table is built this long a tick at most (one piece may run past it), milliseconds; for the pieces
## within BUILD_R of the player, the queue made again every REQUEUE_S.
const BUILD_MS := 4.0
const BUILD_R := 300.0
const REQUEUE_S := 2.0
## The bumper gap kept when stopped and the time gap at speed (traffic.gd GAP_M, HEADWAY_S).
const GAP_M := 1.6
const HEADWAY_S := 1.1
## (P2-1112) Room past the bumper gap this small or less is none: the body stops (go) and the wait graph counts it
## stopped (after). Without it a body eased into its last centimetres (the speed falls with the room) crept for ever,
## never quite stopped, so the graph never named its blocker: CP seed 13 jn249782337.0:1 stood 22.7 s on a junction
## path with 0.0001 m of room, 0.00006 m/s.
const STOP_M := 0.05
## A passing body moves across its lane at most this fast, m/s; it may enter a foreign body's stretch only within
## PASS_TOL of the lat that passes it.
const PASS_V := 1.2
const PASS_TOL := 0.15
## A body held by a stood blocker looks for the lane beside at most every DECIDE_S, and is held back at most HOLD_MAX
## behind it (the wait graph looks Waits.NEAR_M ahead for its blocker).
const DECIDE_S := 0.5
## (P2-1112) The route looks this far past the exit room of a lane after a path, so Junction.last_path sees the next
## path's safe line (a lane whose usable part is too short is reserved through with the path after it), metres.
const LOOK_M := 30.0
const HOLD_MAX := 4.5
## A hold is given up at once when the start of its blocker's span moved this far (or the blocker went), metres.
const HOLD_MOVED_M := 0.5
## (P2-1137) Invariant A (watch): a body whose speed reads over STAND_V (m/s, traffic_live.gd) for STALL_S seconds
## while it advanced under STALL_M metres is a stall; STALL_LIST rows of them are kept.
const STAND_V := 0.3
const STALL_S := 3.0
const STALL_M := 0.05
const STALL_LIST := 8


## True when the ring should run on the ledger: ring.json "space" (false until the flip task P2-1132), --traffic-space=on turns it on
## and --traffic-space=off keeps the old ring (until the cleanup task P2-1113 deletes it).
static func wanted(args: PackedStringArray) -> bool:
	return pick(args, bool(Live.cfg().get("space", false)))


## The switch as a pure rule: the game arg wins, else the data's default.
static func pick(args: PackedStringArray, default_on: bool) -> bool:
	if "--traffic-space=off" in args:
		return false
	return "--traffic-space=on" in args or default_on


## Makes the ledger ring's state in ls (Live.begin, before its first step). `now_build`: the conflict table round
## `focus` is built at once (the headless soak), else in time slices.
static func begin(t: Node, ls: Dictionary, focus: Vector3, now_build: bool) -> void:
	var sp := Space.new(t.lanes)
	var jn := Junction.new(sp)
	# (P2-1135) the serve order by road class: ring.json junction {cap_s, rank}
	var jc: Dictionary = Live.cfg().get("junction", {})
	jn.cap_s = float(jc.get("cap_s", Junction.CAP_S))
	jn.rank_by = jc.get("rank", {})
	var wt := Waits.new(sp, jn)
	var ag := {}
	wt.may_use = func(o: Variant, P: Dictionary) -> bool: return ag.has(o) and P.has("cfb") and LaneRouter.usable(P, str(ag[o].mode))
	ls.merge({"space": sp, "jn": jn, "sh": Shift.new(sp), "wt": wt, "ag": ag, "queue": PackedStringArray(), "qi": 0, "qat": -INF, "wacc": 0.0, "wlast": -INF,
		"build": {"pieces": 0, "ms": 0.0, "tickMaxMs": 0.0, "ticks": 0, "left": 0}}, true)
	t.sring = true
	t.audit["space"] = Waits.fresh()
	ls.merge({"stw": {}, "stall": 0, "stallList": []}, true)
	_stall_into(t, ls)
	_queue(t, ls, focus)
	if now_build:
		_build(t, ls, INF)


## A body put down on the ledger (traffic_spawn.gd): known to the ring by id.
static func joined(ls: Dictionary, a: Dictionary) -> void:
	(ls.ag as Dictionary)[a.id] = a
	ls.sh.speed(a.id, float(a.speed), float((a.k as Dictionary).get("brake", 5.0)))


## A body leaving the ring (traffic_live.gd drop): its request, reservation, change and every span.
static func left(ls: Dictionary, id: Variant) -> void:
	ls.jn.leave(id)
	ls.sh.changes.erase(id)
	(ls.ag as Dictionary).erase(id)
	(ls.get("stw", {}) as Dictionary).erase(id)


## (P2-1137) Invariant A, a body that reads moving advances, kept every tick: per body the sim time and a.dist when its
## speed last read STAND_V or under (or it last advanced STALL_M); a body whose speed read over STAND_V for STALL_S while
## a.dist moved under STALL_M counts audit.space.stall, with a row in stallList (id, kind, piece, u, speed, front,
## rear, moved, s), once a window. Go sets the speed from what Space.move moved, so it counts 0 by construction; it
## guards that construction (P2-1136 found no such body; the wait graph, stuck_s, junctionMaxS, the view's stand and
## rolling, the soak and the junctions hook read the speed or the wait and would all miss one).
static func watch(t: Node, ls: Dictionary) -> void:
	if not ls.has("stw"):
		ls.merge({"stw": {}, "stall": 0, "stallList": []})
	var w: Dictionary = ls.stw
	var now := float(t.now)
	for a: Dictionary in t.agents:
		if a.has("dead") or not (ls.ag as Dictionary).has(a.id):
			continue
		var d := float(a.get("dist", 0.0))
		var s: Array = w.get(a.id, [])
		if float(a.speed) <= STAND_V or s.is_empty() or d - float(s[1]) >= STALL_M:
			w[a.id] = [now, d]
		elif now - float(s[0]) >= STALL_S - 1e-6:
			ls.stall = int(ls.stall) + 1
			if (ls.stallList as Array).size() < STALL_LIST:
				var b: Dictionary = (ls.space as RefCounted).bodies.get(a.id, {})
				(ls.stallList as Array).append({"id": a.id, "kind": a.get("kind", ""), "piece": a.get("piece", ""), "u": snappedf(float(b.get("u", -1.0)), 0.01),
					"speed": snappedf(float(a.speed), 0.01), "front": snappedf(float(b.get("front", -1.0)), 0.01), "rear": snappedf(float(b.get("rear", -1.0)), 0.01),
					"moved": snappedf(d - float(s[1]), 0.001), "s": snappedf(now - float(s[0]), 0.01), "t": snappedf(now, 0.1)})
			w[a.id] = [now, d]
			_stall_into(t, ls)


## Invariant A's count and list into audit.space (Waits.into makes that dictionary afresh each ring step).
static func _stall_into(t: Node, ls: Dictionary) -> void:
	var sa: Dictionary = (t.audit as Dictionary).get("space", {})
	sa["stall"] = int(ls.get("stall", 0))
	sa["stallList"] = (ls.get("stallList", []) as Array).duplicate()
	t.audit["space"] = sa


# ---- each tick ----------------------------------------------------------------------------------------------------


## Before the agents: a slice of the conflict table, the foreign bodies projected again.
static func pre(t: Node, _dt: float) -> void:
	var ls: Dictionary = t.opts.ls
	if t.now - float(ls.qat) >= REQUEUE_S:
		_queue(t, ls, t._focus())
	_build(t, ls, BUILD_MS)
	var sp: RefCounted = ls.space
	sp.clear_foreign()
	var n: int = t.agents.size()
	for j in range(n, (t.bodies as Array).size()):
		var b: Dictionary = t.bodies[j]
		sp.foreign("f%d" % (j - n), b.p, b.f, float(b.hl), float(b.hw), float(b.get("speed", 0.0)))


## After the agents and the ring step: the junction requests served, invariant A watched; each ring step the wait-for
## graph.
static func after(t: Node, dt: float) -> void:
	var ls: Dictionary = t.opts.ls
	ls.jn.serve(t.now)
	watch(t, ls)
	ls.wacc = float(ls.wacc) + dt
	if float(ls.wacc) < float(Live.cfg().step_s):
		return
	ls.wacc = 0.0
	var stopped := []
	var sight := {}
	var sight_m := float(Live.cfg().sight_m)
	# (the headless soak has no camera: opts.sight_at stands for it, every body within sight_m of that point is seen)
	var eye: Variant = t.opts.get("sight_at")
	for a: Dictionary in t.agents:
		# a stopped body counts once it has looked since the last graph (a far one looks every 16 ticks: its claim
		# still ends where a body taken out stood)
		if a.has("dead") or not (ls.ag as Dictionary).has(a.id) or float(a.wait) <= 0.0 or a.has("endheld") or float(a.get("tk", -INF)) < float(ls.wlast):
			continue
		# not waiting on anything: granted its junction path this tick by serve() above (room to go, it moves on its
		# next step), or held behind a stood blocker that went or moved since it looked (it claims on at its next look)
		var b: Dictionary = (ls.space as RefCounted).bodies.get(a.id, {})
		if b.is_empty() or _room(b) > STOP_M:
			continue
		if a.has("hold_u") and not _hold_stands(ls.space, a, b):
			a.erase("hold_u")
			continue
		# (P2-1112) nor one with no request whose way on is free now: what held its claim (a leader it follows, a body
		# abreast on a two-way road) went since it looked, it claims on at its next look (ITO seed 9: a follower)
		if not (ls.jn.reqs as Dictionary).has(a.id) and _free_on(ls.space, a.id, b):
			continue
		stopped.append(a.id)
		if t._in_sight(a.p, sight_m) or (eye is Vector3 and Vector2((a.p as Vector3).x - (eye as Vector3).x, (a.p as Vector3).z - (eye as Vector3).z).length() < sight_m):
			sight[a.id] = true
	ls.wlast = t.now
	var r: Dictionary = ls.wt.step(t.now, stopped, sight)
	var gone := false
	for o: Variant in r.taken:
		var a: Dictionary = (ls.ag as Dictionary).get(o, {})
		if not a.is_empty():
			Live.drop(t, a, "stuck" if str(ls.wt.classes.get(o, "")) == Waits.FOREIGN else "loop")
			gone = true
	if gone:
		Live._sweep(t)
	ls.wt.into(t.audit)
	_stall_into(t, ls)
	t.audit.space["build"] = ls.build
	t.audit.space["junction"] = ls.jn.stats
	t.audit.space["shift"] = ls.sh.stats
	# (P2-1154) the sideways offsets the ledger keeps: clamps, the largest offset and bound
	t.audit.space["lat"] = (ls.space.lat_stats as Dictionary).duplicate()


## The agent looks (traffic.gd _think): its claim and route ahead, a pass or a cut behind a foreign body, the lane
## beside when a stood blocker holds it. False when it has no piece to move on.
static func think(t: Node, a: Dictionary, _i: int, dt: float, focus: Vector3) -> bool:
	var ls: Dictionary = t.opts.ls
	var sp: RefCounted = ls.space
	var o: Variant = a.id
	var b: Dictionary = sp.bodies.get(o, {})
	var p: Dictionary = t.lanes.piece(a.piece)
	if p.is_empty() or b.is_empty():
		t.lost(a, "unloaded")
		return false
	var k: Dictionary = a.k
	var cruise: float = float(k.speed) * float(a.v0) * (0.5 if float(p.width) < TG.NARROW_M - 0.8 else 1.0) * (0.8 if float(a.hl) > 3.0 else 1.0)
	a["cruise"] = cruise
	if not Live.looked(t, a, focus):
		return false
	a["tk"] = t.now
	sp.release(o)
	var v := float(a.speed)
	var brake := float(k.get("brake", 5.0))
	ls.sh.speed(o, v, brake)
	if a.has("hold_u") and not _hold_stands(sp, a, b):
		a.erase("hold_u")
	var fr := float(b.u) + float(b.hl) + Space.E_M
	var want_u := fr + GAP_M + maxf(2.0, cruise * HEADWAY_S + 2.0) + v * v / (2.0 * brake) + v * dt + 1.0
	var to_u := minf(want_u, maxf(fr, float(a.hold_u))) if a.has("hold_u") else want_u
	var goes := _extend(t, a, sp, b, to_u + 2.0 * (float(b.hl) + Space.E_M) + Junction.GAP_M)
	var r: Dictionary = ls.jn.reach(o, to_u, t.now)
	if not bool(r.ok):
		var kk := (b.route as PackedStringArray).find(str(r.get("wait", "")))
		sp.reach_most(o, float(r.get("line", (b.off as PackedFloat32Array)[kk])) if kk >= 0 else to_u)
	_foreign(t, sp, a, b)
	var short := float(b.front) < want_u - 0.5
	a.erase("endheld")
	# no way on: a road's end, the edge of the built table, or a junction path with no exit after it (the body waits at
	# its line). Held there (the wait graph leaves it out: nothing blocks it), stopped: out of sight taken out.
	var rt: PackedStringArray = b.route
	var end_u: float = (b.off as PackedFloat32Array)[rt.size() - 1 if Junction.is_path(t.lanes.piece(rt[rt.size() - 1])) else rt.size()]
	if not goes and float(b.u) + float(b.hl) + Waits.NEAR_M >= end_u:
		a["endheld"] = true
		if float(a.speed) < 0.05:
			t.lost(a, "end")
		return not a.has("dead")
	if not short:
		a.erase("hold_u")
	elif float(a.speed) < 1.0 and str(r.get("wait", "")) == "" and not ls.sh.changing(o) and t.now - float(a.get("dec_t", -INF)) >= DECIDE_S:
		_decide(t, ls, a, b)
	return true


## The hold of a body stands while its stood blocker does (the start of what is in its way where the hold found it):
## gone or moved, the body claims on at its next look.
static func _hold_stands(sp: RefCounted, a: Dictionary, b: Dictionary) -> bool:
	var rm: Dictionary = sp.room(a.id)
	return rm.get("by") != null and absf(float(b.u) + float(b.hl) + float(rm.m) - float(a.get("hold_at", INF))) <= HOLD_MOVED_M


## A body held short of its claim by a stood blocker (a foreign body, or one of ours standing): the lane beside when
## the ledger grants the change, else held back behind it far enough to pull out later.
static func _decide(t: Node, ls: Dictionary, a: Dictionary, b: Dictionary) -> void:
	var sp: RefCounted = ls.space
	a["dec_t"] = t.now
	# a hold stands only while the latest look finds its stood blocker (else it outlives it: a stop with no blocker)
	a.erase("hold_u")
	if Junction.is_path(t.lanes.piece(a.piece)):
		return
	b["lat"] = float(a.lat)
	var d: Dictionary = ls.sh.decide(a.id)
	if str(d.act) == "change":
		a.from = a.piece
		a.bias = 0.0
		a.erase("plat")
		t.audit.laneChanges = int(t.audit.get("laneChanges", 0)) + 1
	elif str(d.act) == "queue" and float(d.hold) > 0.0:
		# (P2-1140) never under a platoon head's room for its followers (Junction.keeps)
		var stop_at := maxf(float(b.u) + float(b.hl) + float(d.m) - minf(float(d.hold), HOLD_MAX) + Space.E_M, Junction.Platoon.keep_u(ls.jn, a.id))
		a["hold_u"] = stop_at
		a["hold_at"] = float(b.u) + float(b.hl) + float(d.m)
		sp.cut(a.id, stop_at)


## Extends the body's route by the ring's choice of the next piece (built pieces only) until it reaches route metres
## `need` and does not end on a junction path. False when there is no way on.
static func _extend(t: Node, a: Dictionary, sp: RefCounted, b: Dictionary, need: float) -> bool:
	for _n in 8:
		var route: PackedStringArray = b.route
		var last: Dictionary = t.lanes.piece(route[route.size() - 1])
		# (a junction path is never the route's last piece: its reservation needs the exit after it; P2-1112, P2-1131 nor
		# are lanes after a path that may be too short to hold the body before the next path's safe line: the reservation
		# runs on through the path after them, Junction.last_path, so the route looks LOOK_M past their exit room)
		var short := Junction.tail_short(t.lanes, b, LOOK_M)
		if (b.off as PackedFloat32Array)[route.size()] >= need and not Junction.is_path(last) and not short:
			return true
		if last.is_empty():
			return false
		# (P2-1133) never into a road's end within the route horizon while another way leads on; with none, the way that
		# leads on farthest, the body doomed (taken out once out of sight), never held at this piece's end
		var nx: String = Live.choose(t, a, last)
		if nx == "" or route.has(nx):
			return false
		sp.extend_route(a.id, PackedStringArray([nx]))
	return true


## The foreign bodies on the body's route from its rear to its claim's front: passed inside the lane at Space.pass_lat
## (a.plat) when the lane has room and the body is at that lat, else its claim is cut back behind the first one.
static func _foreign(t: Node, sp: RefCounted, a: Dictionary, b: Dictionary) -> void:
	var route: PackedStringArray = b.route
	var off: PackedFloat32Array = b.off
	var fr := float(b.u) + float(b.hl) + Space.E_M
	var hold := NAN
	for r: Array in sp.route_spans(b, float(b.u) - float(b.hl) - Space.E_M, float(b.front)):
		var fo := []
		for s_: Array in sp.on(str(r[0])):
			if float(s_[0]) >= float(r[2]):
				break
			if int(s_[3]) == Space.FOREIGN and float(s_[1]) > float(r[1]):
				fo.append(s_)
		if fo.is_empty():
			continue
		var at := off[route.find(str(r[0]))] + maxf(float(r[1]), float(fo[0][0]))
		var lat := Space.pass_lat(t.lanes.piece(str(r[0])), float(b.hw), fo)
		if is_nan(lat) or (at > fr and absf(lat - float(a.lat)) > PASS_TOL):
			if at > fr:
				sp.cut(a.id, at - 1e-3)
			if not is_nan(lat):
				hold = lat
			break
		hold = lat
	if is_nan(hold):
		a.erase("plat")
	else:
		a["plat"] = hold


## The agent moves (traffic.gd _go): toward the speed its claim allows, never past it (Space.move), its route piece
## and place kept from the ledger, sideways toward its pass lat or along its lane change.
static func go(t: Node, a: Dictionary, _i: int, dt: float) -> void:
	var ls: Dictionary = t.opts.ls
	var sp: RefCounted = ls.space
	var o: Variant = a.id
	var b: Dictionary = sp.bodies.get(o, {})
	if b.is_empty():
		t.lost(a, "unloaded")
		return
	var k: Dictionary = a.k
	var room_c := float(b.front) - (float(b.u) + float(b.hl) + Space.E_M)
	var free := room_c + 2.0 * Space.E_M
	var want := float(a.get("cruise", k.get("speed", 8.0)))
	var room := _room(b)
	var ease := maxf(2.0, want * HEADWAY_S + 2.0)
	if room <= STOP_M:
		want = 0.0
	elif room < ease:
		want *= room / ease
	if room <= STOP_M:
		a.speed = 0.0 if free < GAP_M * 0.5 else move_toward(float(a.speed), 0.0, 8.0 * dt)
	else:
		a.speed = move_toward(float(a.speed), want, (float(k.get("brake", 5.0)) if want < float(a.speed) else float(k.get("accel", 2.0))) * dt)
	a.speed = minf(float(a.speed), maxf(0.0, room_c) / maxf(dt, 1e-3))
	a.wait = stood(float(a.wait), float(a.speed), want, dt)
	# (P2-1137) the speed is what Space.move moved, never a wish: 0 on a refusal or a skip, so a body that reads moving
	# and does not advance cannot exist (six readers of the speed would miss it: harness/reports/rootcause/P2-1112_queues.md)
	var step := float(a.speed) * dt
	var moved := step if step > 1e-6 and sp.move(o, step) else 0.0
	a.speed = float(a.speed) if moved == step and moved > 0.0 else moved / maxf(dt, 1e-6)
	a.dist = float(a.dist) + moved
	if ls.sh.changing(o):
		var prog: float = ls.sh.step(o)
		a.lat = float(b.get("lat", 0.0))
		a.yaw = float(b.get("yaw", 0.0))
		if prog >= 1.0 or prog < 0.0:
			a.from = ""
			a.bias = 0.0
	else:
		a.lat = move_toward(float(a.lat), float(a.get("plat", a.bias)), PASS_V * dt)
		a.yaw = 0.0
	_sync(t, a, b)
	place(t, a, t.lanes.piece(a.piece))


## A body's stand (a.wait, s) after a step of dt: it grows while the body stands and wants to stand (speed and wish
## under 0.05 m/s) and goes back to 0 at any creep (P2-1139: the junction request age, Junction.req_age, does not).
static func stood(wait: float, speed: float, want: float, dt: float) -> float:
	return wait + dt if speed < 0.05 and want < 0.05 else 0.0


## (P2-1112) The room a body has past the bumper gap: its claim's front less its own front, a pad and GAP_M, metres.
## True when the ledger would grant the body's claim Waits.NEAR_M on from its front now (its route reaching that far).
static func _free_on(sp: RefCounted, o: Variant, b: Dictionary) -> bool:
	var end: float = (b.off as PackedFloat32Array)[(b.route as PackedStringArray).size()]
	var fr := float(b.front)
	return fr + Waits.NEAR_M <= end and not sp.blocker(o, sp.route_spans(b, fr, fr + Waits.NEAR_M), float(b.hw)).has("by")


static func _room(b: Dictionary) -> float:
	return float(b.front) - float(b.u) - float(b.hl) + Space.E_M - GAP_M


## The agent's piece, s and next piece from its ledger record (its middle at route metres u).
static func _sync(t: Node, a: Dictionary, b: Dictionary) -> void:
	var route: PackedStringArray = b.route
	var off: PackedFloat32Array = b.off
	var k := 0
	while k < route.size() - 1 and float(b.u) >= off[k + 1]:
		k += 1
	if route[k] != str(a.piece):
		var was := str(a.piece)
		a.pv = route[k - 1] if k > 0 else (was if route[k] in (t.lanes.piece(was).get("next", []) as Array) else "")
		a.piece = route[k]
		a.erase("red")
		a.erase("go")
		t.count_entry(a, t.lanes.piece(route[k]))
	a.s = float(b.u) - off[k]
	a.nxt = route[k + 1] if k + 1 < route.size() else ""


## traffic.gd place on the ledger: the body stood as there, its offset from the piece's line (the narrow lane's keep
## left, its lat) clamped to Space.lat_room, so its drawn box stays inside the corridor it owns (not while it changes
## lane: the change owns both lanes and its curve). (P2-1154) The ledger clamps it (Space.slide: its bound, the band of
## both lanes while it changes) and keeps it on the body's record every tick, so the width checks read where it stands.
static func place(t: Node, a: Dictionary, p: Dictionary) -> void:
	var fr: Array = t.frame_of(a, p)
	var dir: Vector3 = fr[1]
	var flat := Vector3(dir.x, 0.0, dir.z)
	if flat.length_squared() < 1e-6:
		return
	flat = flat.normalized()
	var left := Vector3(flat.z, 0.0, -flat.x)
	var pos: Vector3 = (fr[0] as Vector3) + left * float(a.lat)
	var sp: RefCounted = t.opts.ls.space
	var line: Vector3 = TG.frame(p, float(a.s), float(a.hw), false)[0]
	var off := (pos - line).dot(left)
	if sp.bodies.has(a.id):
		pos += left * (float(sp.slide(a.id, off)) - off)
	elif not (t.opts.ls.sh as RefCounted).changing(a.id):
		var lim := maxf(0.0, Space.lat_room(p, float(a.hl), float(a.hw), float(a.get("yaw", 0.0))))
		pos += left * (clampf(off, -lim, lim) - off)
	a.p = pos
	a.f = flat
	a.l = left
	a.vis = true
	a["jx"] = str(p.kind) == "path"
	(a.node as Node3D).global_transform = Habits.pose(a, dir, pos)
	Solid.put(a.node, bool(a.far))


# ---- the conflict table in time slices ----------------------------------------------------------------------------


## The pieces within BUILD_R of the player with no table yet, nearest first.
static func _queue(t: Node, ls: Dictionary, focus: Vector3) -> void:
	ls.qat = t.now
	var rows := []
	for id: String in t.lanes.near(focus.x, focus.z, BUILD_R):
		var P: Dictionary = t.lanes.piece(id)
		var pts: PackedVector3Array = P.get("pts", PackedVector3Array())
		if P.has("cfb") or pts.size() < 2:
			continue
		var mid: Vector3 = pts[pts.size() / 2]
		rows.append([Vector2(mid.x - focus.x, mid.z - focus.z).length_squared(), id])
	rows.sort_custom(func(x: Array, y: Array) -> bool: return float(x[0]) < float(y[0]))
	var q := PackedStringArray()
	for r: Array in rows:
		q.append(str(r[1]))
	ls.queue = q
	ls.qi = 0
	ls.build.left = q.size()


## Builds the table for queued pieces until `budget_ms` is spent (a piece at a time: Conf.build drops its old entries
## first, so a piece next to one built earlier is never doubled). The cost a tick is kept in ls.build.
static func _build(t: Node, ls: Dictionary, budget_ms: float) -> void:
	var q: PackedStringArray = ls.queue
	if int(ls.qi) >= q.size():
		return
	var t0 := Time.get_ticks_usec()
	var n := 0
	while int(ls.qi) < q.size():
		var P: Dictionary = t.lanes.piece(q[int(ls.qi)])
		ls.qi = int(ls.qi) + 1
		if P.is_empty() or P.has("cfb"):
			continue
		Conf.build(t.lanes, PackedStringArray([str(P.id)]))
		P["cfb"] = true
		n += 1
		if (Time.get_ticks_usec() - t0) / 1000.0 >= budget_ms:
			break
	var ms := (Time.get_ticks_usec() - t0) / 1000.0
	var st: Dictionary = ls.build
	st.pieces = int(st.pieces) + n
	st.ms = snappedf(float(st.ms) + ms, 0.01)
	st.tickMaxMs = snappedf(maxf(float(st.tickMaxMs), ms), 0.01) if budget_ms < INF else float(st.tickMaxMs)
	st.ticks = int(st.ticks) + 1
	st.left = q.size() - int(ls.qi)
	if n > 0:
		ls.jn.forget()
