## (P2-1107, harness/design/TRAFFIC_FOUNDATION.md 3.5) Junction paths are reserved before entry, on the space ledger
## (traffic_space.gd). A body whose claim would cross a lane end into a junction path (a piece of kind "path") stops its
## claim at that line and asks once for one reservation: the whole path (so every conflict stretch on it, by invariant C
## of the ledger) and room on the exit for its whole length plus GAP_M. All or nothing: it never rolls onto the path
## without it. Per junction (the paths linked by conflicts) the requests are served first come first served by when the
## body first asked (its front in its stop zone: its stopping distance short of the line), then by id; a later request is
## granted early only when it needs nothing an earlier waiting request needs (two movements that do not cross run
## together). A waiting body holds nothing in the junction and a body inside holds its exit room, so no loop of waits
## forms inside a junction. (P2-1112) The first holds by the safe line (line_u): a waiting body's claim stops before
## the first metre that meets the junction's footprint (its paths, and ROOM_M after each) by the ledger's compare,
## which may lie before the lane end (an approach lane end in a side stretch of another path; invariant W). The same-way follow (traffic_follow.gd): a request whose path is free but for bodies granted
## before it that are ahead on its lane or along a shallow pair (under about 30 degrees) is granted as their follower:
## its claim runs on behind them as they go (Space.reach_most), and what it still needs is kept from later requests as
## an earlier request's. Its exit room is never followed: it must be free. Steeper crossings stay whole-stretch. The path goes back as the body's rear leaves it (the ledger's release). A gate per approach
## lane, gate(approach, open), holds its requests while closed and takes back the reservations of bodies still short of
## the line; nothing sets it yet (P2-961 ring signals will). Replaces traffic_way.gd for the new ring; the old ring keeps
## it until the cleanup task. (P2-1127) A path baked as pieces with no lane between (jn249782337.0:0 then .0:1) is one
## path to the reservation: it runs on through every directly following path piece, all or nothing, its exit room on
## the first piece that is not a path (last_path), and stands while any piece of the run is on the route.
## Played by the ring on the ledger (traffic_space_ring.gd).
extends RefCounted

const Space := preload("res://ai/traffic_space.gd")
const Conf := preload("res://ai/traffic_conflicts.gd")
const Follow := preload("res://ai/traffic_follow.gd")

## Room a body keeps behind the one ahead on its exit lane (traffic_geo.gd GAP_M), metres.
const GAP_M := 1.6
## (P2-1112) A junction's footprint on a piece after one of its paths: the exit room of the longest body, metres.
const ROOM_M := Conf.BODY_L + 2.0 * Space.E_M + GAP_M
## (P2-1112) The widest body as drawn (a DTC bus, 3.03 m across its mirrors; Conf.BODY_HW is the table's 1.4), metres.
const WIDE_HW := 1.55
## (P2-1112) The safe line looks back over at most this many pieces before a path.
const BACK_N := 6
## Two needs that start this near level along a shallow pair are a follow of the one granted first, metres.
const FOLLOW_TOL := 2.0

var sp: RefCounted
var lanes: RefCounted
## approach lane id -> false: a closed gate (an approach not listed is open).
var gates := {}
## owner -> {path, approach, cluster, t, by, why}: a body waiting at the line of a junction path. `by` names what it
## waits on: an earlier request (why "order"), an owner in the ledger ("L", "C", "foreign"), its gate ("gate") or
## nothing ("exit": its route has no piece after the path yet).
var reqs := {}
## owner -> {path, approach, cluster, t, follow}: the reservation a body holds, until its rear leaves the path; `follow`
## while it follows bodies granted before it and has not claimed all of it yet.
var held := {}
## Counts: asks, grants, early (granted ahead of an earlier waiting request), follow (granted as a follower), revoked (at a closing gate), serves and
## the time they took (us).
var stats := {"asks": 0, "grants": 0, "early": 0, "follow": 0, "revoked": 0, "serves": 0, "serve_us": 0}
## path id -> the junction it is in (the lowest path id of its cluster).
var _cl := {}
## "piece|cluster|hw|hl" -> safe_s.
var _safe := {}


func _init(space: RefCounted) -> void:
	sp = space
	lanes = space.lanes


static func is_path(P: Dictionary) -> bool:
	return str(P.get("kind", "")) == "path"


## The junction of path `pid`: the cluster of paths linked to it by conflicts, named by its lowest id (cached; forget()
## after the conflict table of a tile is built again).
func cluster(pid: String) -> String:
	if _cl.has(pid):
		return _cl[pid]
	var seen := {pid: true}
	var todo: Array = [pid]
	var low := pid
	while not todo.is_empty():
		var x: String = todo.pop_back()
		if x < low:
			low = x
		for c: Dictionary in Conf.of(lanes.piece(x)):
			var q := str(c.q)
			if not seen.has(q) and is_path(lanes.piece(q)):
				seen[q] = true
				todo.append(q)
	for x: String in seen:
		_cl[x] = low
	return low


func forget() -> void:
	_cl.clear()
	_safe.clear()


## Extends the body's claim to route metres `to_u` as Space.reach does, but never onto a junction path it holds no
## reservation for: the claim stops at the path's safe line (line_u) and the body asks for it (its place in the queue
## is `now` the first time it asks for that path). The ledger's result, with `wait` (the path) and `line` (the route
## metre its claim stops at) while it waits at a line.
func reach(owner: Variant, to_u: float, now: float) -> Dictionary:
	var b: Dictionary = sp.bodies.get(owner, {})
	if b.is_empty():
		return {"ok": false, "why": "unknown"}
	_tidy(owner, b)
	var route: PackedStringArray = b.route
	var off: PackedFloat32Array = b.off
	for k in route.size():
		# a path whose start is already behind its front is its own (held, or it was put down on it)
		if not is_path(lanes.piece(route[k])) or off[k] < float(b.front) - 1e-4 or str(held.get(owner, {}).get("path", "")) == route[k] \
				or route[k] in (held.get(owner, {}).get("paths", PackedStringArray()) as PackedStringArray):
			continue
		var line := line_u(b, k)
		if line >= to_u:
			break
		line = maxf(line, float(b.front))
		var r: Dictionary = sp.reach(owner, line)
		var q: Dictionary = reqs.get(owner, {})
		if q.is_empty() or str(q.path) != route[k]:
			reqs[owner] = {"path": route[k], "approach": route[k - 1] if k > 0 else "", "cluster": cluster(route[k]), "t": now, "by": null, "why": ""}
			stats.asks += 1
		r["wait"] = route[k]
		r["line"] = line
		return r
	return sp.reach_most(owner, to_u) if bool(held.get(owner, {}).get("follow", false)) else sp.reach(owner, to_u)


## (P2-1112, P2-1126) The safe line of the junction path at route index k for body record b: the route metre its claim
## stops at while it waits. Not the path's start but the first route metre (on the pieces before the path, back to the
## junction before) whose span would meet the junction's footprint by the ledger's own pair compare (safe_s), so a
## waiting body holds nothing a reservation of its junction needs (invariant W) and no loop of waits forms there (CP
## jn10246421063, the frame f:jf4962). Never earlier than the exit room after the path before (`raw` leaves that out:
## last_path reads it). The path's start when nothing before it meets the footprint.
func line_u(b: Dictionary, k: int, raw := false) -> float:
	var route: PackedStringArray = b.route
	var off: PackedFloat32Array = b.off
	var cl := cluster(route[k])
	var u := off[k]
	var i := k - 1
	while i >= 0 and k - i <= BACK_N and not is_path(lanes.piece(route[i])):
		u = minf(u, off[i] + safe_s(route[i], cl, float(b.hw), float(b.hl)))
		i -= 1
	if i >= 0 and not raw and is_path(lanes.piece(route[i])):
		u = maxf(u, minf(off[k], off[i + 1] + 2.0 * (float(b.hl) + Space.E_M) + GAP_M))
	return u


## The first metre of piece pid a body (half width hw, half length hl) may not reach while it waits for a path of
## junction cl (its length when none): where a conflict stretch of pid meets the footprint (the paths of cl whole, the
## first ROOM_M of a piece after one) by the ledger's compare: a shallow same-way pair from where the body would come
## level with the footprint's start along it, an opposite pair (a two-way road) not at all when the body fits beside
## the widest body (else at the stretch's start), any other pair at the stretch's start. Kept per (pid, cl, hw, hl).
func safe_s(pid: String, cl: String, hw: float, hl: float) -> float:
	var key := "%s|%s|%.2f|%.2f" % [pid, cl, hw, hl]
	if _safe.has(key):
		return _safe[key]
	var X: Dictionary = lanes.piece(pid)
	var best := float(X.get("length", 0.0))
	for c: Dictionary in Conf.of(X):
		var q := str(c.q)
		var Q: Dictionary = lanes.piece(q)
		var f1 := -1.0
		if is_path(Q) and cluster(q) == cl:
			f1 = float(Q.length)
		else:
			for bk: String in Q.get("back", []):
				if is_path(lanes.piece(bk)) and cluster(bk) == cl:
					f1 = ROOM_M
		var g0 := maxf(float(c.q0), 0.0)
		var g1 := minf(float(c.q1), f1)
		if g1 <= g0 or float(c.s0) >= best:
			continue
		var s := float(c.s0)
		var fw: Dictionary = sp.follow_of(pid, c)
		if fw.is_empty():
			var op: Dictionary = Follow.opp(sp, pid, c)
			if not op.is_empty() and Follow.opp_fits(op, X, hw, hl, Q, WIDE_HW, 0.5 * Conf.BODY_L):
				continue
		else:
			var lo := minf(Follow.along(Q, g0, fw.u), Follow.along(Q, g1, fw.u))
			if Follow.along(X, float(c.s1), fw.u) <= lo:
				continue
			if Follow.along(X, float(c.s0), fw.u) < lo:
				s = Follow.first_at(X, float(c.s0), float(c.s1), fw.u, lo)
		best = minf(best, s)
	_safe[key] = best
	return best


## Drops a request or reservation whose path is no longer on the body's route (its rear has left it, or it chose again).
func _tidy(owner: Variant, b: Dictionary) -> void:
	for d: Dictionary in [held, reqs]:
		if d.has(owner) and not ((b.route as PackedStringArray).has(str(d[owner].path))):
			# (P2-1112, P2-1127) a reservation of a run of paths or path pieces stands while any of them is on the route
			var rest := PackedStringArray()
			for pid: String in (d[owner].get("paths", PackedStringArray()) as PackedStringArray):
				if (b.route as PackedStringArray).has(pid):
					rest.append(pid)
			if rest.is_empty():
				d.erase(owner)
			else:
				d[owner].path = rest[0]
				d[owner].paths = rest


## Serves the waiting requests once (call it each step after the bodies have asked): per junction in order of (t, id),
## a request at an open gate is granted when it needs nothing an earlier waiting request needs and the ledger grants
## its claim through the path and its exit room (all or nothing). The owners granted, in order.
func serve() -> Array:
	var t0 := Time.get_ticks_usec()
	var by_cl := {}
	for o: Variant in reqs.keys():
		var b: Dictionary = sp.bodies.get(o, {})
		if b.is_empty():
			reqs.erase(o)
			continue
		var c := str(reqs[o].cluster)
		if not by_cl.has(c):
			by_cl[c] = []
		(by_cl[c] as Array).append(o)
	var out := []
	for c: String in by_cl:
		var list: Array = by_cl[c]
		list.sort_custom(_before)
		# [owner, need, lead]: first what the followers granted before still need (a later request may follow them)
		var waiting: Array = []
		var lead := {}
		for h: Variant in held:
			if str(held[h].cluster) == c:
				lead[h] = true
				if bool(held[h].follow):
					var need := _rest(h)
					if need.is_empty():
						held[h].follow = false
					else:
						waiting.append([h, need, true])
		for o: Variant in list:
			var q: Dictionary = reqs[o]
			var b: Dictionary = sp.bodies[o]
			if gates.has(str(q.approach)):
				q.by = q.approach
				q.why = "gate"
				continue
			var k := (b.route as PackedStringArray).find(str(q.path))
			# (P2-1112, P2-1127) through every path of a run (last_path): a path piece straight on, or a path after a lane
			# too short to stand on; the exit room after the last
			var j := last_path(b, k)
			var end_u := _end_u(b, j)
			if k < 0 or j >= (b.route as PackedStringArray).size() - 1:
				q.by = null
				q.why = "exit"
				continue
			# (P2-1112) from its claim's front: the stretch between its safe line and the path's start is needed too
			var need: Array = sp.route_spans(b, float(b.front), end_u)
			var own: Array = sp.route_spans(b, float(b.rear), float(b.front))
			var first: Variant = null
			for w: Array in waiting:
				# an earlier request whose need this body stands in cannot go before it: not held behind it by order (the
				# frame scenario: a bus waiting at its line stood in a car's approach to its safe line, each on the other)
				if _clash(need, w[1], w[2]) and not _clash(own, w[1]):
					first = w[0]
					break
			if first != null:
				q.by = first
				q.why = "order"
				waiting.append([o, need, false])
				continue
			var r: Dictionary = sp.reach(o, end_u)
			var fol := false
			# (a follow is for one path piece: a run is reserved whole or waits)
			if not bool(r.ok) and j == k:
				# free but for leaders granted before it, ahead on its way in and path; its exit room free outright
				var hw := float(b.hw)
				var u_line: float = (b.off as PackedFloat32Array)[k + 1]
				fol = not lead.is_empty() and not sp.blocker(o, sp.route_spans(b, float(b.front), u_line), hw, lead).has("by") \
					and not sp.blocker(o, sp.route_spans(b, maxf(float(b.front), u_line), end_u), hw).has("by")
			if not bool(r.ok) and not fol:
				q.by = r.get("by")
				q.why = str(r.get("why", ""))
				# (P2-1111) refused by the body of a later request of this junction standing at its own line (its
				# approach lane's end is in a conflict stretch of this path): that request is not held behind this
				# one by order, or the two wait on each other for good (a loop of the CP soak, s2605.2 and .3)
				if not (reqs.has(q.by) and str(reqs[q.by].cluster) == c):
					waiting.append([o, need, false])
				continue
			if fol:
				sp.reach_most(o, end_u)
				stats.follow += 1
			held[o] = {"path": q.path, "paths": _paths(b, k, j), "approach": q.approach, "cluster": q.cluster, "t": q.t, "follow": fol}
			lead[o] = true
			if fol:
				waiting.append([o, _rest(o), true])
			reqs.erase(o)
			out.append(o)
			stats.grants += 1
			if not waiting.is_empty():
				stats.early += 1
	stats.serves += 1
	stats.serve_us += Time.get_ticks_usec() - t0
	return out


func _before(a: Variant, b: Variant) -> bool:
	var ta := float(reqs[a].t)
	var tb := float(reqs[b].t)
	if ta != tb:
		return ta < tb
	if typeof(a) == TYPE_INT and typeof(b) == TYPE_INT:
		return int(a) < int(b)
	return str(a) < str(b)


## The route metre a reservation of the path at route index k reaches: the path's end plus the body's whole length
## (its body span) and GAP_M on the pieces after it, the route's end at most.
func _end_u(b: Dictionary, k: int) -> float:
	var off: PackedFloat32Array = b.off
	if k < 0:
		return float(b.front)
	return minf(off[k + 1] + 2.0 * (float(b.hl) + Space.E_M) + GAP_M, off[(b.route as PackedStringArray).size()])


## (P2-1112, P2-1127) The route index of the last path a reservation from the path at index k takes, all or nothing,
## so the exit room lies on the first lane the body can stand on whole and a body never stands inside a junction
## holding nothing or waiting for its next path. The run goes on through
## - a path piece straight after it (a path baked as two pieces, no lane between; P2-1127, the CP soak seed 9: a
##   two-wheeler stood 22.4 s on jn249782337.0:1), and
## - a path after one lane, or after several (up to BACK_N; P2-1131) that together lie inside the footprint after the
##   path (ROOM_M), too short to hold the body with its gap before
##   that path's safe line (short_exit of the stretch from the path's end to line_u raw; P2-1112, the CP soak: a car on
##   jn10922054273.3 stood 22.7 s with its tail on that path, its front at the line of the next one across a 5 m lane;
##   P2-1130, the frame: two stub lanes of 5.24 and 1.68 m inside one junction box, in a crossing stretch of its paths,
##   so the safe line lies at their start and the body would wait inside the footprint).
## The ring's route never ends on a path and reaches past such a lane (traffic_space_ring.gd _extend, LOOK_M).
func last_path(b: Dictionary, k: int) -> int:
	var route: PackedStringArray = b.get("route", PackedStringArray())
	var off: PackedFloat32Array = b.get("off", PackedFloat32Array())
	var j := k
	while j >= 0:
		if j + 1 < route.size() and is_path(lanes.piece(route[j + 1])):
			j += 1
			continue
		# (P2-1131) the next path after any number of lane pieces (up to BACK_N, the safe line's reach): the frame run
		# f:jf4962.1:0 -> stubs f:s1578.3:0 + f:s1579.3:0 -> f:jf4963.1:0 stood 36.9 s granted only its first path
		var n := j + 1
		while n < route.size() and n - j <= BACK_N and not is_path(lanes.piece(route[n])):
			n += 1
		# (only onto a path the route goes on after: one with no way on after it would leave the whole run waiting for
		# an exit for good, the frame f:s1842.4:0 97.6 s; there the first path alone is granted as before. Several lanes
		# only when together they lie inside the footprint after the path, ROOM_M: a stretch past it is a road between
		# two junctions, f:s1887.4:0 + f:s1887.4:1 (24.9 m) to f:jf4853, and a run across it held 140 m all or nothing)
		if n > j + 1 and n < route.size() - 1 and is_path(lanes.piece(route[n])) and (n == j + 2 or off[n] - off[j + 1] < ROOM_M) \
				and short_exit(b, line_u(b, n, true) - off[j + 1]):
			j = n
		else:
			break
	return j


## (P2-1131) True when the route of body record b ends in lane pieces after a path (one, or several together shorter
## than ROOM_M) that, less `look_m`, cannot hold the body with its gap: the route must reach on to the next path so last_path can run the
## reservation through it (traffic_space_ring.gd _extend; the frame stubs f:s1578.3:0 + f:s1579.3:0 between the paths
## f:jf4962.1:0 and f:jf4963.1:0, where a route that looked one lane past a path ended on the second stub).
static func tail_short(lanes_: RefCounted, b: Dictionary, look_m: float) -> bool:
	var route: PackedStringArray = b.get("route", PackedStringArray())
	var m := 0.0
	var i := route.size() - 1
	while i >= 1 and route.size() - 1 - i < BACK_N and not is_path(lanes_.piece(route[i])):
		m += float(lanes_.piece(route[i]).get("length", 0.0))
		i -= 1
	# one lane as before (P2-1112), several only while they lie inside the footprint after the path (last_path)
	return i < route.size() - 1 and i >= 0 and is_path(lanes_.piece(route[i])) and short_exit(b, m - look_m) \
		and (i == route.size() - 2 or m < ROOM_M)


## True when a lane of this length cannot hold the body whole with the gap after it (the exit room of _end_u).
static func short_exit(b: Dictionary, lane_m: float) -> bool:
	return lane_m < 2.0 * (float(b.hl) + Space.E_M) + GAP_M


## The paths of route indices k to j.
func _paths(b: Dictionary, k: int, j: int) -> PackedStringArray:
	var out := PackedStringArray()
	for i in range(k, j + 1):
		if is_path(lanes.piece((b.route as PackedStringArray)[i])):
			out.append((b.route as PackedStringArray)[i])
	return out


## What a held follower still needs: its route from its claim's front to its reservation's end ([] when claimed).
func _rest(o: Variant) -> Array:
	var b: Dictionary = sp.bodies.get(o, {})
	var k := (b.get("route", PackedStringArray()) as PackedStringArray).find(str(held[o].path))
	var end_u := _end_u(b, k) if k >= 0 and k < (b.route as PackedStringArray).size() - 1 else -INF
	return sp.route_spans(b, float(b.front), end_u) if end_u > float(b.front) + 1e-3 else []


## True when two needs ([[piece, s0, s1, file]]) share a stretch: the same piece where they meet, or two stretches of
## one conflict pair. With `lead` (nb is what a follower granted earlier still needs) a share where nb starts ahead of
## na (on one piece, or along a shallow pair, FOLLOW_TOL to spare) is a follow, not a clash.
func _clash(na: Array, nb: Array, lead := false) -> bool:
	for ra: Array in na:
		var pa := str(ra[0])
		var cf: Array = Conf.of(lanes.piece(pa))
		for rb: Array in nb:
			var pb := str(rb[0])
			if pa == pb:
				if float(ra[1]) < float(rb[2]) and float(rb[1]) < float(ra[2]) and not (lead and float(rb[1]) >= float(ra[1]) - FOLLOW_TOL):
					return true
				continue
			for x: Dictionary in cf:
				if str(x.q) == pb and float(x.s0) < float(ra[2]) and float(x.s1) > float(ra[1]) and float(x.q0) < float(rb[2]) and float(x.q1) > float(rb[1]):
					var fw: Dictionary = sp.follow_of(pa, x) if lead else {}
					if fw.is_empty() or Follow.along(lanes.piece(pb), maxf(float(rb[1]), float(x.q0)), fw.u) < Follow.along(lanes.piece(pa), maxf(float(ra[1]), float(x.s0)), fw.u) - FOLLOW_TOL:
						return true
	return false


## Opens or closes the gate of approach lane `approach` (a red signal is a closed gate). Closing holds the requests
## from it and takes back the reservations from it of bodies whose body span is still `keep` metres or more short of
## the path's start (a body nearer than that, or on the path, goes on): their claim is cut back to the line and they
## ask again in their old place. The owners whose reservation was taken back.
func gate(approach: String, open: bool, keep := 0.0) -> Array:
	if open:
		gates.erase(approach)
		return []
	gates[approach] = false
	var out := []
	for o: Variant in held.keys():
		var h: Dictionary = held[o]
		var b: Dictionary = sp.bodies.get(o, {})
		if str(h.approach) != approach or b.is_empty():
			continue
		var k := (b.route as PackedStringArray).find(str(h.path))
		if k < 0:
			continue
		var line: float = (b.off as PackedFloat32Array)[k]
		if float(b.u) + float(b.hl) + Space.E_M > line - keep:
			continue
		sp.cut(o, line)
		reqs[o] = {"path": h.path, "approach": h.approach, "cluster": h.cluster, "t": h.t, "by": approach, "why": "gate"}
		held.erase(o)
		out.append(o)
		stats.revoked += 1
	return out


## What a waiting body waits on: {by, why} of its request, {} when it waits at no line.
func waits(owner: Variant) -> Dictionary:
	var q: Dictionary = reqs.get(owner, {})
	return {} if q.is_empty() else {"by": q.by, "why": q.why, "path": q.path}


## A body leaving the ring: its request, its reservation and everything it holds in the ledger.
func leave(owner: Variant) -> void:
	reqs.erase(owner)
	held.erase(owner)
	sp.drop(owner)
