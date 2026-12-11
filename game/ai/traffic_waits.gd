## (P2-1109, harness/design/TRAFFIC_FOUNDATION.md 3.8) The wait-for graph of the traffic on the space ledger
## (traffic_space.gd) and the junction reservations (traffic_junction.gd). Each step every stopped body that wants to
## move names exactly one blocker, from the ledger's refusals: a body (its room ends at that owner's span, or a conflict
## stretch it holds), a foreign body, a closed gate or a junction queue head (an earlier request it must not pass); at
## most one edge out of each body. The chains are followed once each (linear time) and every stopped body gets one
## class: in a moving queue (its chain ends at a body that moves), queued behind a foreign body, at a gate, in a loop
## (on a cycle or queued into one) or none: a stop with no blocker is a fault, counted with its id. The breaking rule:
## in a loop the last arrival (the last to ask at a junction line, see _later) gives up its claim ahead and its junction
## request and takes another way on at its line when the ledger would grant it; a loop still standing after LOOP_S:
## its last arrival is taken out when out of sight, and counted a dead lock (once) when in sight. The 20 s stuck take
## out (STUCK_S) stays only for bodies out of sight queued behind a foreign body. Counts as audit.space (fresh()).
## Pure: nothing in play calls it yet; the zones keep their old step and the golden corridor is never touched.
extends RefCounted

const Space := preload("res://ai/traffic_space.gd")
const Junction := preload("res://ai/traffic_junction.gd")

## A loop standing this long has its last arrival taken out (out of sight) or counts as a dead lock (in sight), s.
const LOOP_S := 5.0
## A body out of sight queued behind a foreign body this long is taken out, s.
const STUCK_S := 20.0
## A stopped body's blocker lies within this ahead of its front; further on nothing holds it (a fault), metres.
const NEAR_M := 6.0
## A body this near its line may take another way on there, metres.
const LINE_M := 0.5
## Lists keep this many rows.
const LIST_MAX := 10

const MOVING := "moving"
const FOREIGN := "foreign"
const GATE := "gate"
const LOOP := "loop"
const NONE := "none"
const CLASSES := [MOVING, FOREIGN, GATE, LOOP, NONE]

var sp: RefCounted
## The junction reservations (null: no junction requests are read).
var jn: RefCounted
var lanes: RefCounted
## Optional (owner, piece) -> bool: may the body use that piece (its mode). Unset: every piece.
var may_use := Callable()
## owner -> [kind, by, why]: the one edge out of a stopped body (kind body, queue, foreign, gate or none).
var edges := {}
## owner -> class of CLASSES, this step.
var classes := {}
## owner -> the time it began to stand.
var since := {}
## The loops standing: key (lowest member and size) -> {since, members, last, yielded, dead}.
var loops := {}
## The counts (audit.space).
var counts := fresh()
## The number of stopped bodies in each class this step.
var now_classes := {}
## owner -> {class: true}: what was counted for it in this stand.
var _seen := {}


func _init(space: RefCounted, junction: RefCounted = null) -> void:
	sp = space
	jn = junction
	lanes = space.lanes


## A new audit.space: loops formed, broken (rerouted or takenOut), deadLocks (loops standing LOOP_S in sight), stands
## queued behind a foreign body, stands with no blocker (noBlockerList: id, why, t), stuck bodies taken out behind a
## foreign body (stuckOut), the steps and their time (us).
static func fresh() -> Dictionary:
	return {"loops": 0, "broken": 0, "rerouted": 0, "takenOut": 0, "deadLocks": 0, "queuedForeign": 0, "noBlocker": 0,
		"noBlockerList": [], "loopList": [], "stuckOut": 0, "steps": 0, "stepUs": 0, "stepMaxUs": 0}


## One step at time `now`: `stopped` lists the bodies that want to move and stood this step, `sight` the owners in
## sight (owner -> true). Builds the edges, classes every stopped body, breaks loops. {rerouted, taken}: the owners
## that took another way and those taken out (gone from the ledger; the caller takes their agents away).
func step(now: float, stopped: Array, sight := {}) -> Dictionary:
	var t0 := Time.get_ticks_usec()
	var st := {}
	for o: Variant in stopped:
		if sp.bodies.has(o):
			st[o] = true
	for o: Variant in since.keys():
		if not st.has(o):
			since.erase(o)
			_seen.erase(o)
	for o: Variant in st:
		if not since.has(o):
			since[o] = now
	edges.clear()
	for o: Variant in st:
		edges[o] = blocker(o)
	var cycles := _follow(st)
	_tally(now)
	var out := {"rerouted": [], "taken": []}
	_break(now, cycles, sight, out)
	for o: Variant in classes:
		if str(classes[o]) == FOREIGN and not bool(sight.get(o, false)) and now - float(since.get(o, now)) >= STUCK_S - 1e-6 and sp.bodies.has(o):
			_take(o)
			counts.stuckOut += 1
			(out.taken as Array).append(o)
	var us := Time.get_ticks_usec() - t0
	counts.steps += 1
	counts.stepUs += us
	counts.stepMaxUs = maxi(int(counts.stepMaxUs), us)
	return out


## The one blocker of a stopped body: [kind, by, why]. At its line with a junction request (its room free up to the
## line) the request names it: gate, an earlier request (queue), or what the ledger refused (body or foreign); else the
## first span in its way within NEAR_M (body or foreign). Nothing: [none, null, why] (end, far or exit).
func blocker(o: Variant) -> Array:
	var b: Dictionary = sp.bodies[o]
	var r := _ahead(o, b)
	var q: Dictionary = jn.waits(o) if jn != null else {}
	if not q.is_empty() and str(q.why) != "":
		var k := (b.route as PackedStringArray).find(str(q.path))
		var line := (b.off as PackedFloat32Array)[k] - float(b.u) - float(b.hl) if k >= 0 else INF
		if float(r.m) >= line - 1e-3:
			match str(q.why):
				"gate":
					return ["gate", q.by, "gate"]
				# (P2-1156) a signal phase not green for its movement: a red light, as a closed gate
				"phase":
					return ["gate", q.by, "phase"]
				"order":
					return ["queue", q.by, "order"]
				"foreign":
					return ["foreign", q.by, "foreign"]
				"exit":
					return ["none", null, "exit"]
				_:
					return ["body", q.by, str(q.why)]
	if r.by == null:
		return ["none", null, r.why]
	return ["foreign" if str(r.why) == "foreign" else "body", r.by, str(r.why)]


## The first span in the way within NEAR_M of the body's front (Space.room on a short window, so the cost does not grow
## with the bodies further on): {m, by, why}; by null (why end: its route ends within the window, else far) when none.
func _ahead(o: Variant, b: Dictionary) -> Dictionary:
	var off: PackedFloat32Array = b.off
	var route: PackedStringArray = b.route
	var fr := float(b.u) + float(b.hl)
	var last := off[route.size()]
	var hit: Dictionary = sp.blocker(o, sp.route_spans(b, fr, minf(fr + NEAR_M, last)), float(b.hw))
	if hit.has("by"):
		return {"m": off[route.find(str(hit.piece))] + float(hit.s) - fr, "by": hit.by, "why": str(hit.why)}
	return {"m": INF, "by": null, "why": "end" if fr + NEAR_M >= last else "far"}


## Follows every chain once (a body's class is fixed the first time a chain reaches it): the cycles found.
func _follow(st: Dictionary) -> Array:
	classes.clear()
	var cycles := []
	for o: Variant in st:
		if classes.has(o):
			continue
		var path := []
		var at := {}
		var x: Variant = o
		var end := NONE
		while true:
			if classes.has(x):
				end = classes[x]
				break
			if at.has(x):
				var cyc: Array = path.slice(int(at[x]))
				cycles.append(cyc)
				for m: Variant in cyc:
					classes[m] = LOOP
				end = LOOP
				break
			at[x] = path.size()
			path.append(x)
			var e: Array = edges[x]
			var kind := str(e[0])
			if kind == "foreign":
				end = FOREIGN
			elif kind == "gate":
				end = GATE
			elif kind == "none":
				end = NONE
			elif e[1] != null and st.has(e[1]) and edges.has(e[1]):
				x = e[1]
				continue
			else:
				end = MOVING
			break
		for m: Variant in path:
			if not classes.has(m):
				classes[m] = end
	return cycles


## The classes of this step, and the stands counted once: queued behind a foreign body, no blocker (with its id).
func _tally(now: float) -> void:
	now_classes = {}
	for c: String in CLASSES:
		now_classes[c] = 0
	for o: Variant in classes:
		var c: String = classes[o]
		now_classes[c] = int(now_classes[c]) + 1
		var none := str(edges[o][0]) == "none"
		if c != FOREIGN and not none:
			continue
		var seen: Dictionary = _seen.get(o, {})
		if c == FOREIGN and not seen.has(FOREIGN):
			seen[FOREIGN] = true
			counts.queuedForeign += 1
		if none and not seen.has(NONE):
			seen[NONE] = true
			counts.noBlocker += 1
			if (counts.noBlockerList as Array).size() < LIST_MAX:
				counts.noBlockerList.append(_why_none(o, edges[o][2], now))
		_seen[o] = seen


## The breaking rule on each loop standing; loops no longer standing are forgotten.
func _break(now: float, cycles: Array, sight: Dictionary, out: Dictionary) -> void:
	var live := {}
	for cyc: Array in cycles:
		# a loop is known by its lowest member and its size (no sort: the cost stays linear)
		var low := str(cyc[0])
		for m: Variant in cyc:
			if str(m) < low:
				low = str(m)
		var members := cyc
		var k := "%s:%d" % [low, cyc.size()]
		live[k] = true
		if not loops.has(k):
			loops[k] = {"since": now, "members": members, "last": null, "yielded": false, "dead": false}
			counts.loops += 1
			if (counts.loopList as Array).size() < LIST_MAX:
				counts.loopList.append({"members": members, "t": snappedf(now, 0.01)})
		var L: Dictionary = loops[k]
		var last: Variant = cyc[0]
		for m: Variant in cyc:
			if _later(m, last):
				last = m
		L.last = last
		if not bool(L.yielded):
			L.yielded = true
			_give_up(last)
		if other_way(last):
			counts.rerouted += 1
			counts.broken += 1
			(out.rerouted as Array).append(last)
			loops.erase(k)
			live.erase(k)
			continue
		if now - float(L.since) < LOOP_S - 1e-6:
			continue
		if not bool(sight.get(last, false)):
			_take(last)
			counts.takenOut += 1
			counts.broken += 1
			(out.taken as Array).append(last)
			loops.erase(k)
			live.erase(k)
		elif not bool(L.dead):
			L.dead = true
			counts.deadLocks += 1
	for k: String in loops.keys():
		if not live.has(k):
			loops.erase(k)


## True when a arrived after b. The arrival key: a body waiting at a junction line arrived when it asked there (its
## request's time); one that holds no request (in a queue on a lane) ranks before every one that does, by when it began
## to stand; then the higher id. So in a loop the last arrival is the last to come to a line, which may have another way.
func _later(a: Variant, b: Variant) -> bool:
	var ka := _key(a)
	var kb := _key(b)
	if ka.x != kb.x:
		return ka.x > kb.x
	if ka.y != kb.y:
		return ka.y > kb.y
	if typeof(a) == TYPE_INT and typeof(b) == TYPE_INT:
		return int(a) > int(b)
	return str(a) > str(b)


## (has a request: 1 or 0, its time).
func _key(o: Variant) -> Vector2:
	if jn != null and jn.reqs.has(o):
		return Vector2(1.0, float(jn.reqs[o].t))
	return Vector2(0.0, float(since.get(o, 0.0)))


## A loop's last arrival gives up its claim ahead and its junction request.
func _give_up(o: Variant) -> void:
	var b: Dictionary = sp.bodies.get(o, {})
	if b.is_empty():
		return
	sp.cut(o, float(b.u))
	if jn != null:
		jn.reqs.erase(o)


## Another way on at the body's line, when one is free: a `next` of the piece it stands at the end of (not the one it
## had chosen) whose whole length, and its exit room (the body's length plus Junction.GAP_M on the piece after a
## junction path), the ledger would grant now. Its route takes that way (its request was given up). True when taken.
func other_way(o: Variant) -> bool:
	var b: Dictionary = sp.bodies.get(o, {})
	if b.is_empty():
		return false
	var route: PackedStringArray = b.route
	var off: PackedFloat32Array = b.off
	var fr := float(b.u) + float(b.hl) + Space.E_M
	var k := 1
	while k < route.size() and off[k] < fr - 1e-3:
		k += 1
	if k >= route.size() or off[k] - fr > LINE_M:
		return false
	var hl := float(b.hl)
	var room := 2.0 * (hl + Space.E_M) + Junction.GAP_M
	for nx: String in lanes.piece(route[k - 1]).get("next", []):
		if nx == route[k]:
			continue
		var P: Dictionary = lanes.piece(nx)
		if P.is_empty() or (may_use.is_valid() and not bool(may_use.call(o, P))):
			continue
		var more := PackedStringArray([nx])
		var need := []
		if Junction.is_path(P):
			need.append([nx, 0.0, float(P.length)])
			var after: Array = P.get("next", [])
			if after.is_empty():
				continue
			var A: Dictionary = lanes.piece(str(after[0]))
			if A.is_empty() or (may_use.is_valid() and not bool(may_use.call(o, A))):
				continue
			more.append(str(after[0]))
			need.append([str(after[0]), 0.0, minf(room, float(A.length))])
		else:
			need.append([nx, 0.0, minf(room, float(P.length))])
		if sp.blocker(o, need, float(b.hw)).has("by"):
			continue
		return sp.reroute(o, k, more)
	return false


## Takes a body out of the ledger (its request and reservation too).
func _take(o: Variant) -> void:
	if jn != null:
		jn.leave(o)
	else:
		sp.drop(o)
	since.erase(o)
	_seen.erase(o)
	edges.erase(o)


## The counts written into a traffic audit as audit.space, with the classes of this step.
func into(audit: Dictionary) -> void:
	var s := counts.duplicate(true)
	s["now"] = now_classes.duplicate()
	audit["space"] = s


## (P2-1155) A row of noBlockerList: id, why, t, and where it stood: its route's first and last pieces, its middle and
## claim front (route metres), and its junction request's path and whether that path is on its route.
func _why_none(o: Variant, why: Variant, now: float) -> Dictionary:
	var row := {"id": o, "why": why, "t": snappedf(now, 0.01)}
	var b: Dictionary = sp.bodies.get(o, {})
	if b.is_empty():
		return row
	var route: PackedStringArray = b.route
	row["route"] = [route[0], route[route.size() - 1], route.size()]
	row["u"] = snappedf(float(b.u), 0.1)
	row["front"] = snappedf(float(b.front), 0.1)
	row["end"] = snappedf(float((b.off as PackedFloat32Array)[route.size()]), 0.1)
	var q: Dictionary = jn.waits(o) if jn != null else {}
	if not q.is_empty():
		row["path"] = q.path
		row["onRoute"] = route.find(str(q.path))
	return row
