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
## (P2-1135) Served by the rank of the approach's road class (traffic_jx_order.gd), then by time: a main road's platoon
## goes together, a side road noses in when free; a request waiting cap_s ranks top (no starving; cap_s 0 is FCFS).
## (P2-1155, from P2-1138) Movements on lanes side by side (a pair whose lines never meet, traffic_follow.gd apart) run
## together when their bodies fit beside each other, each widened by its sideways offset toward the other (band): in
## the reservation, the order between requests and the safe line alike.
## (P2-1140) A request whose leader is granted on its path or run with the same exit, drives ahead of it and is moving,
## follows it as a platoon (traffic_platoon.gd): the platoon's head claims the follower's room past its reservation.
## (P2-1156) At a cluster ring.json junction.phases lists, signal phases (traffic_jx_phase.gd) narrow which requests may
## be granted: only the green phase's (a request of another movement waits, why 'phase'), and inside a green the
## platoon follow runs with no pass bound. A phase never grants what the ledger refuses.
## Played by the ring on the ledger (traffic_space_ring.gd).
extends RefCounted

const Space := preload("res://ai/traffic_space.gd")
const Conf := preload("res://ai/traffic_conflicts.gd")
const Follow := preload("res://ai/traffic_follow.gd")
const Order := preload("res://ai/traffic_jx_order.gd")
const Platoon := preload("res://ai/traffic_platoon.gd")
const Phase := preload("res://ai/traffic_jx_phase.gd")

## Room a body keeps behind the one ahead on its exit lane (traffic_geo.gd GAP_M), metres.
const GAP_M := 1.6
## (P2-1112) A junction's footprint on a piece after one of its paths: the exit room of the longest body, metres.
const ROOM_M := Conf.BODY_L + 2.0 * Space.E_M + GAP_M
## (P2-1112) The widest body as drawn (a DTC bus, 3.03 m across its mirrors; Conf.BODY_HW is the table's 1.4), metres.
const WIDE_HW := 1.55
## (P2-1155) The safe line keeps a body's sideways offset to this step (safe_s is kept per step), metres.
const OFS_STEP := 0.05
## (P2-1112) The safe line looks back over at most this many pieces before a path.
const BACK_N := 6
## Two needs that start this near level along a shallow pair are a follow of the one granted first, metres.
const FOLLOW_TOL := 2.0
## (P2-1131) The lead mode of _clash for a follower behind a clearing leader: followed on its own pieces only.
const ONE_PIECE := "one_piece"
## (P2-1135) A request waiting this long is served with the top rank, in plain time order (s); ring.json junction.cap_s.
const CAP_S := 12.0
## (P2-1140) A request refused by the queue on its own exit for this long holds later requests that need its exit room
## by order (a merge stream into the same exit refilled it for good: on the made frame site a bus on f:s2067.1:3
## beside the saturated f:jf4963.5 stream waited 49.5 s).
const EXIT_HOLD_S := 8.0

var sp: RefCounted
var lanes: RefCounted
## approach lane id -> false: a closed gate (an approach not listed is open).
var gates := {}
## owner -> {path, approach, cluster, t, by, why}: a body waiting at the line of a junction path. `by` names what it
## waits on: an earlier request (why "order"), an owner in the ledger ("L", "C", "foreign"), its gate ("gate") or
## nothing ("exit": its route has no piece after the path yet).
var reqs := {}
## owner -> {path, paths, approach, cluster, ask, grant, follow, clear}: a body's reservation until its rear leaves the
## path; `ask` and `grant` its two times (P2-1137); `follow` while it follows bodies granted before it, not claimed all.
## (P2-1140) A platoon follower also keeps lead (the body it follows), chain (its leaders to the head) and line (the
## absolute route metre it waited at).
var held := {}
## Counts: asks, grants, early (ahead of an earlier waiting request), follow (as a follower), platoon (a follower behind
## a moving leader, P2-1140; platoonPass: of them before an earlier request), revoked, serves, serve_us.
var stats := {"asks": 0, "grants": 0, "early": 0, "follow": 0, "platoon": 0, "platoonPass": 0, "revoked": 0, "serves": 0, "serve_us": 0}
## (P2-1140) owner -> the absolute route metre its claim must keep reaching: a platoon head's room for its followers.
var keeps := {}
## (P2-1140) owner -> [absolute middle, t, v]: the speeds of held bodies and platoon leaders at the last serve.
var _mv := {}
## path id -> the junction it is in (the lowest path id of its cluster).
var _cl := {}
## "piece|cluster|hw|hl" -> safe_s.
var _safe := {}
## (P2-1131) cluster -> [[t, owner, need, eff]]: the requests left waiting at the last serve, with what each needs and
## its rank in the order (eff, P2-1135).
var _wn := {}
## (P2-1135) cap_s (CAP_S; 0 is plain time order), rank_by (class -> rank over Order.RANK), now (the latest ask or
## serve time), _rk approach -> {rank, cls, lanes}, _top cluster -> top rank waiting, _eff owner -> place, ap the
## per approach counts (Order.summary).
var cap_s := CAP_S
var rank_by := {}
var now := 0.0
var _rk := {}
var _top := {}
var _eff := {}
var ap := {}
## (P2-1156) The signal phases of the clusters ring.json junction.phases lists (traffic_jx_phase.gd); null: none.
var phases: RefCounted = null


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
	_rk.clear()


## Extends the body's claim to route metres `to_u` as Space.reach does, but never onto a junction path it holds no
## reservation for: the claim stops at the path's safe line (line_u) and the body asks for it (its place in the queue
## is `now` the first time it asks for that path). The ledger's result, with `wait` (the path) and `line` (the route
## metre its claim stops at) while it waits at a line.
func reach(owner: Variant, to_u: float, now: float) -> Dictionary:
	var b: Dictionary = sp.bodies.get(owner, {})
	if b.is_empty():
		return {"ok": false, "why": "unknown"}
	_tidy(owner, b)
	self.now = maxf(self.now, now)
	var route: PackedStringArray = b.route
	var off: PackedFloat32Array = b.off
	for k in route.size():
		# a path whose start is already behind its front is its own (held, or it was put down on it)
		if not is_path(lanes.piece(route[k])) or off[k] < float(b.front) - 1e-4 or str(held.get(owner, {}).get("path", "")) == route[k] \
				or route[k] in (held.get(owner, {}).get("paths", PackedStringArray()) as PackedStringArray):
			continue
		var line := line_u(b, k)
		var q0: Dictionary = reqs.get(owner, {})
		line = _cap(owner, b, k, line, float(q0.t) if not q0.is_empty() and str(q0.path) == route[k] else now)
		if line >= to_u:
			break
		line = maxf(line, float(b.front))
		var r: Dictionary = sp.reach(owner, line)
		var q: Dictionary = reqs.get(owner, {})
		if q.is_empty() or str(q.path) != route[k]:
			reqs[owner] = {"path": route[k], "approach": route[k - 1] if k > 0 else "", "cluster": cluster(route[k]), "t": now, "by": null, "why": ""}
			stats.asks += 1
			Order.count(self, reqs[owner], "asks")
		r["wait"] = route[k]
		r["line"] = line
		return r
	# (P2-1140) a platoon follower whose body has not reached its line waits there while its leader stands
	var cap := Platoon.line_cap(self, owner, b)
	if cap < INF:
		sp.cut(owner, cap)
		to_u = minf(to_u, cap)
	return sp.reach_most(owner, to_u) if bool(held.get(owner, {}).get("follow", false)) else sp.reach(owner, to_u)


## (P2-1131) The safe line of body record b (owner o) for the path at route index k, held short of what the earlier
## requests of its junction still waiting need on its way in (`line` at most): an approach lane that meets another
## approach of the junction before both safe lines (the frame f:s1842.1:0 and f:s2067.2:3) is not taken by a body that
## asked later (at time t_me), so a stream from one approach cannot stand in the way of an earlier request from the
## other for good (the frame: a two-wheeler at f:jf4962.0:0 refused 50 s by C, by the bodies of later requests each
## standing at its own line in its approach stretch). The ledger's own pair compare (safe_s): a shallow same-way pair
## from where the body would come level with the need, an opposite pair not when the body fits beside the widest one.
func _cap(o: Variant, b: Dictionary, k: int, line: float, t_me: float) -> float:
	var list: Array = _wn.get(cluster((b.route as PackedStringArray)[k]), [])
	if list.is_empty():
		return line
	var route: PackedStringArray = b.route
	var off: PackedFloat32Array = b.off
	var hl := float(b.hl)
	# (P2-1135) earlier in the serve order: a higher rank, or the same rank and asked before
	var e_me := Order.eff_of(self, cluster((b.route as PackedStringArray)[k]), route[k - 1] if k > 0 else "", t_me)
	for w: Array in list:
		var e_w := int(w[3])
		if e_w < e_me or (e_w == e_me and float(w[0]) >= t_me) or Space.same(w[1], o):
			continue
		for i in range(k - 1, -1, -1):
			if off[i + 1] <= float(b.front):
				break
			var lo := maxf(float(b.front), off[i]) - off[i]
			var hi := minf(line, off[i + 1]) - off[i]
			if hi <= lo:
				continue
			var X: Dictionary = lanes.piece(route[i])
			for c: Dictionary in Conf.of(X):
				if float(c.s1) <= lo or float(c.s0) >= hi:
					continue
				for r: Array in w[2]:
					if str(r[0]) != str(c.q):
						continue
					var g0 := maxf(float(c.q0), float(r[1]))
					var g1 := minf(float(c.q1), float(r[2]))
					if g1 <= g0:
						continue
					var at := maxf(float(c.s0), lo)
					var Q: Dictionary = lanes.piece(str(c.q))
					# (P2-1155) a pair whose lines never meet: not when the body's band fits beside the widest body
					var ap: Dictionary = Follow.apart(sp, route[i], c)
					if not ap.is_empty() and Follow.opp_fits(ap, X, Follow.band(b, float(ap.side)), hl, Q, WIDE_HW, 0.5 * Conf.BODY_L):
						continue
					var fw: Dictionary = sp.follow_of(route[i], c)
					if fw.is_empty():
						var op: Dictionary = Follow.opp(sp, route[i], c)
						if not op.is_empty() and Follow.opp_fits(op, X, Follow.band(b, float(op.side)), hl, Q, WIDE_HW, 0.5 * Conf.BODY_L):
							continue
					else:
						var lv := minf(Follow.along(Q, g0, fw.u), Follow.along(Q, g1, fw.u))
						if Follow.along(X, float(c.s1), fw.u) <= lv:
							continue
						if Follow.along(X, at, fw.u) < lv:
							at = maxf(at, Follow.first_at(X, float(c.s0), float(c.s1), fw.u, lv))
					line = minf(line, off[i] + at)
	return line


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
		u = minf(u, off[i] + safe_s(route[i], cl, float(b.hw), float(b.hl), float(b.get("ofs", 0.0))))
		i -= 1
	if i >= 0 and not raw and is_path(lanes.piece(route[i])):
		u = maxf(u, minf(off[k], off[i + 1] + 2.0 * (float(b.hl) + Space.E_M) + GAP_M))
	return u


## The first metre of piece pid a body (half width hw, half length hl) may not reach while it waits for a path of
## junction cl (its length when none): where a conflict stretch of pid meets the footprint (the paths of cl whole, the
## first ROOM_M of a piece after one) by the ledger's compare: a shallow same-way pair from where the body would come
## level with the footprint's start along it, an opposite pair (a two-way road) not at all when the body fits beside
## the widest body (else at the stretch's start), any other pair at the stretch's start. (P2-1155) A pair whose lines
## never meet (Follow.apart) not at all when the body's band fits beside the widest body: its half width plus its
## sideways offset `ofs` (left +) toward the other line, the offset kept to OFS_STEP and a half step more counted. Kept
## per (pid, cl, hw, hl, ofs step).
func safe_s(pid: String, cl: String, hw: float, hl: float, ofs := 0.0) -> float:
	var oq := snappedf(ofs, OFS_STEP)
	var key := "%s|%s|%.2f|%.2f|%.2f" % [pid, cl, hw, hl, oq]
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
		# (P2-1155) a pair whose lines never meet (lanes side by side): not when the body's band fits beside the widest
		var ap: Dictionary = Follow.apart(sp, pid, c)
		if not ap.is_empty() and Follow.opp_fits(ap, X, Follow.band({"ofs": oq}, float(ap.side), hw) + 0.5 * OFS_STEP, hl, Q, WIDE_HW, 0.5 * Conf.BODY_L):
			continue
		var fw: Dictionary = sp.follow_of(pid, c)
		if fw.is_empty():
			var op: Dictionary = Follow.opp(sp, pid, c)
			# (P2-1154) the safe line is a place per body size: the body centred (its claim through it reads its offset)
			if not op.is_empty() and Follow.opp_fits(op, X, Follow.band({}, float(op.side), hw), hl, Q, WIDE_HW, 0.5 * Conf.BODY_L):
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


## Serves the waiting requests once (call it each step after the bodies have asked; `at` the time, else the latest a
## body asked): per junction in order of (rank, t, id) (P2-1135: the rank of its approach, the top rank once it has
## waited cap_s), a request at an open gate is granted when it needs nothing an earlier waiting request needs and the
## ledger grants its claim through the path and its exit room (all or nothing). The owners granted, in order.
func serve(at := -1.0) -> Array:
	var t0 := Time.get_ticks_usec()
	if at >= 0.0:
		now = maxf(now, at)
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
	Platoon.speeds(self)
	# (P2-1156) the phase plans step first: cluster -> plan in force
	var ph_of: Dictionary = phases.step(self, now, by_cl) if phases != null else {}
	_wn.clear()
	_top.clear()
	_eff.clear()
	for c: String in by_cl:
		var list: Array = by_cl[c]
		var plan: Dictionary = ph_of.get(c, {})
		# (P2-1156) inside a green the platoon follow has no pass bound
		var pass_s := INF if not plan.is_empty() else Platoon.PASS_S
		# (P2-1135) the top rank waiting, then each request's place: its rank, the top once it has waited cap_s
		var top := -1
		for o: Variant in list:
			top = maxi(top, Order.rank_of(self, str(reqs[o].approach)))
		_top[c] = top
		for o: Variant in list:
			_eff[o] = Order.eff_of(self, c, str(reqs[o].approach), float(reqs[o].t))
		list.sort_custom(Order.before.bind(self))
		var left: Array = []
		_wn[c] = left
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
						# (P2-1131) a follower behind a clearing leader is followed on its own pieces only: a later request
						# from another approach that would cut in along a shallow pair waits for it (the merge test: a bus cut
						# in ahead of a car granted first, which stood on its path 7 s)
						waiting.append([h, need, ONE_PIECE if bool(held[h].get("clear", false)) else true])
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
			left.append([float(q.t), o, need, int(_eff[o])])
			# (P2-1156) a request of a movement whose phase is not green waits for it and holds nothing by order
			if not plan.is_empty() and not Phase.allows(self, plan, c, q):
				q.by = Phase.label(plan)
				q.why = "phase"
				continue
			# (P2-1156 attempt 2) a carried request outside its own green holds nothing by order when refused
			var loose := not plan.is_empty() and Phase.loose(self, plan, c, q)
			var first: Variant = null
			for w: Array in waiting:
				# an earlier request whose need this body stands in cannot go before it: not held behind it by order (the
				# frame scenario: a bus waiting at its line stood in a car's approach to its safe line, each on the other)
				if _clash(need, w[1], w[2], o, w[0]) and not _clash(own, w[1], false, o, w[0]):
					first = w[0]
					break
			# (P2-1140) a follower behind a moving leader goes before earlier requests refused only by its platoon while
			# they have waited under Platoon.PASS_S (only as a platoon follower)
			var pl := Platoon.grant_of(self, o, b, k, j, end_u, GAP_M, need, own, waiting, left, pass_s) if first != null else {}
			if first != null and pl.is_empty():
				q.by = first
				q.why = "order"
				if not loose:
					waiting.append([o, need, false])
				continue
			var r: Dictionary = sp.reach(o, end_u) if pl.is_empty() else {"ok": false}
			var fol := false
			var clr := false
			# (the same-way follow through a shallow pair is for one path piece)
			if not bool(r.ok) and j == k and pl.is_empty():
				# free but for leaders granted before it, ahead on its way in and path; its exit room free outright
				var hw := float(b.hw)
				var u_line: float = (b.off as PackedFloat32Array)[k + 1]
				fol = not lead.is_empty() and not sp.blocker(o, sp.route_spans(b, float(b.front), u_line), hw, lead).has("by") \
					and not sp.blocker(o, sp.route_spans(b, maxf(float(b.front), u_line), end_u), hw).has("by")
			# (P2-1131) or, a run too, free but for bodies ahead on its own way that already own the room to leave its
			# whole reservation, exit room included (the frame f:jf4962/63 ran one whole run at a time, about 8 s each,
			# and a crossing request four deep stood 25.6 s)
			if not bool(r.ok) and not fol and pl.is_empty():
				var clear := _clearing(o, b, end_u)
				fol = not clear.is_empty() and not sp.blocker(o, need, float(b.hw), {}, clear).has("by")
				clr = fol
			# (P2-1140) or behind a moving leader on its own paths and exit, the platoon's head claiming its room
			if not bool(r.ok) and not fol:
				pl = Platoon.grant_of(self, o, b, k, j, end_u, GAP_M, need, own, waiting, left, pass_s) if pl.is_empty() else pl
				if not pl.is_empty() and Platoon.take(self, pl):
					fol = true
					clr = true
				else:
					pl = {}
			if first != null and not fol:
				# (a platoon grant before an earlier request the ledger refused: held by order as before)
				q.by = first
				q.why = "order"
				if not loose:
					waiting.append([o, need, false])
				continue
			if not bool(r.ok) and not fol:
				q.by = r.get("by")
				q.why = str(r.get("why", ""))
				# (P2-1155) where it was refused, for the chain probe (game/debug/space_chain.gd)
				q["at"] = [str(r.get("piece", "")), str(r.get("q", ""))]
				# (P2-1111) refused by the body of a later request of this junction standing at its own line (its
				# approach lane's end is in a conflict stretch of this path): that request is not held behind this
				# one by order, or the two wait on each other for good (a loop of the CP soak, s2605.2 and .3). (P2-1153)
				# Nor when refused only by the queue on its own exit (exit_q): a queue backing up from the next junction
				# never stops the movements crossing its path; a later refusal by C puts it back among those held.
				# (P2-1140) Once refused so EXIT_HOLD_S, it holds by order the later requests that need its exit room (a
				# merge into the same exit): the crossing movements still go, the merge stream no longer refills the room.
				if loose:
					continue
				if exit_q(b, j, r):
					# (P2-1156 attempt 2) refused by its own exit queue in its green: it keeps its turn
					if not plan.is_empty():
						Phase.carry(plan, q)
					if now - float(q.t) >= EXIT_HOLD_S:
						waiting.append([o, sp.route_spans(b, (b.off as PackedFloat32Array)[j + 1], end_u), false])
				elif not (reqs.has(q.by) and str(reqs[q.by].cluster) == c):
					waiting.append([o, need, false])
				continue
			if fol:
				sp.reach_most(o, end_u)
				stats.follow += 1
			held[o] = {"path": q.path, "paths": _paths(b, k, j), "approach": q.approach, "cluster": q.cluster, "ask": q.t, "grant": now, "follow": fol, "clear": clr}
			if not pl.is_empty():
				(held[o] as Dictionary).merge({"lead": pl.lead, "chain": pl.chain, "line": pl.line})
				stats.platoon += 1
				stats.platoonPass += 1 if first != null else 0
				Order.count(self, q, "platoon")
			lead[o] = true
			if fol:
				waiting.append([o, _rest(o), ONE_PIECE if clr else true])
			Order.count(self, q, "grants")
			if not plan.is_empty():
				Phase.granted(plan, o, str(q.path))
			reqs.erase(o)
			out.append(o)
			stats.grants += 1
			if not waiting.is_empty():
				stats.early += 1
		_wn[c] = left.filter(func(w: Array) -> bool: return reqs.has(w[1]))
	stats.serves += 1
	stats.serve_us += Time.get_ticks_usec() - t0
	return out


## (P2-1153) True when ledger refusal r of body record b (last path at route index j) is by L on a piece after its last
## path: the queue on its own exit, the pieces before free (don't block the box).
func exit_q(b: Dictionary, j: int, r: Dictionary) -> bool:
	return str(r.get("why", "")) == "L" and (b.route as PackedStringArray).find(str(r.get("piece", ""))) > j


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


## (P2-1131) The bodies a body record b (owner o) may follow into its whole reservation (to route metre end_u): each
## drives ahead of it on its own way (from the piece its rear is on to the piece end_u lies on, the same pieces) and its
## claim reaches on so far that its body can move wholly past end_u inside what it owns, so the follower's need comes
## free as the leader drives and it never waits inside the junction behind a leader that stands in its exit room. A
## set {owner: true}.
func _clearing(o: Variant, b: Dictionary, end_u: float) -> Dictionary:
	var route: PackedStringArray = b.route
	var off: PackedFloat32Array = b.off
	var m := route.size() - 1
	while m > 0 and off[m] >= end_u - 1e-4:
		m -= 1
	var pid := route[m]
	var s_end := end_u - off[m]
	var out := {}
	for f: int in sp.files.get(pid, {}):
		for x: Array in sp.on(pid, f):
			var h: Variant = x[2]
			if Space.same(h, o) or out.has(h) or int(x[3]) == Space.FOREIGN:
				continue
			var hb: Dictionary = sp.bodies.get(h, {})
			var hr: PackedStringArray = hb.get("route", PackedStringArray())
			var ho: PackedFloat32Array = hb.get("off", PackedFloat32Array())
			var i := hr.find(pid)
			if i < 0 or float(hb.front) - 2.0 * (float(hb.hl) + Space.E_M) < ho[i] + s_end - 1e-3:
				continue
			# ahead of it on its own way: the leader's rear piece is on its route and the pieces from there match
			var ir := 0
			while ir < i and ho[ir + 1] <= float(hb.rear):
				ir += 1
			var jf := route.find(hr[ir])
			if jf < 0 or jf > m or m - jf != i - ir or off[jf] + float(hb.rear) - ho[ir] <= float(b.front) + 1e-3:
				continue
			var same_way := true
			for d in range(1, i - ir + 1):
				if hr[ir + d] != route[jf + d]:
					same_way = false
					break
			if same_way:
				out[h] = true
	return out


## What a held follower still needs: its route from its claim's front to its reservation's end ([] when claimed).
## (P2-1131) A run's end: the exit room after its last path.
func _rest(o: Variant) -> Array:
	var b: Dictionary = sp.bodies.get(o, {})
	var ps: PackedStringArray = held[o].get("paths", PackedStringArray())
	var k := (b.get("route", PackedStringArray()) as PackedStringArray).find(ps[ps.size() - 1] if not ps.is_empty() else str(held[o].path))
	var end_u := _end_u(b, k) if k >= 0 and k < (b.route as PackedStringArray).size() - 1 else -INF
	return sp.route_spans(b, float(b.front), end_u) if end_u > float(b.front) + 1e-3 else []


## True when two needs ([[piece, s0, s1, file]]) share a stretch: the same piece where they meet, or two stretches of
## one conflict pair. With `lead` (nb is what a follower granted earlier still needs) a share where nb starts ahead of
## na (on one piece, or along a shallow pair, FOLLOW_TOL to spare) is a follow, not a clash; with lead ONE_PIECE
## (P2-1131, a follower behind a clearing leader) only on one piece. (P2-1155) With owners oa and ob (whose needs na
## and nb are) a pair whose lines never meet is no share where their bands fit beside each other.
func _clash(na: Array, nb: Array, lead: Variant = false, oa: Variant = null, ob: Variant = null) -> bool:
	var on_piece := typeof(lead) == TYPE_STRING or bool(lead)
	var on_pair := typeof(lead) == TYPE_BOOL and bool(lead)
	var ba: Dictionary = sp.bodies.get(oa, {}) if oa != null else {}
	for ra: Array in na:
		var pa := str(ra[0])
		var cf: Array = Conf.of(lanes.piece(pa))
		for rb: Array in nb:
			var pb := str(rb[0])
			if pa == pb:
				if float(ra[1]) < float(rb[2]) and float(rb[1]) < float(ra[2]) and not (on_piece and float(rb[1]) >= float(ra[1]) - FOLLOW_TOL):
					return true
				continue
			for x: Dictionary in cf:
				if str(x.q) == pb and float(x.s0) < float(ra[2]) and float(x.s1) > float(ra[1]) and float(x.q0) < float(rb[2]) and float(x.q1) > float(rb[1]):
					# (P2-1155) a pair whose lines never meet, two bodies whose bands fit beside each other: no share
					if not ba.is_empty() and ob != null:
						var ap: Dictionary = Follow.apart(sp, pa, x)
						if not ap.is_empty() and Follow.fits_by(sp, ap, lanes.piece(pa), Follow.band(ba, float(ap.side)), float(ba.hl), lanes.piece(pb), ob):
							continue
					var fw: Dictionary = sp.follow_of(pa, x) if on_pair else {}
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
		reqs[o] = {"path": h.path, "approach": h.approach, "cluster": h.cluster, "t": h.ask, "by": approach, "why": "gate"}
		held.erase(o)
		out.append(o)
		stats.revoked += 1
	return out


## What a waiting body waits on: {by, why} of its request, {} when it waits at no line.
func waits(owner: Variant) -> Dictionary:
	# (P2-1140) a platoon follower held at its line while its leader stands waits on its leader
	var h: Dictionary = held.get(owner, {})
	if h.has("capped"):
		return {"by": h.lead, "why": "platoon", "path": h.path}
	var q: Dictionary = reqs.get(owner, {})
	return {} if q.is_empty() else {"by": q.by, "why": q.why, "path": q.path}


## A body leaving the ring: its request, its reservation and everything it holds in the ledger.
func leave(owner: Variant) -> void:
	reqs.erase(owner)
	held.erase(owner)
	keeps.erase(owner)
	_mv.erase(owner)
	sp.drop(owner)
