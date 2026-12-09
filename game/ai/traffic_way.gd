## (P2-1094) Right of way at the shared parts of the live ring: where two junction paths, or a path and a lane, run
## into one piece (a merge) or cross. One order for every such part: the first body whose front comes within LOOK_M of
## a shared part claims it (a.rk, the time it came, kept while it is near any shared part); ties go by that time, then
## by id. So the order has no cycle: a body only ever waits on one that came before it. Only the front body of each
## way in counts (a body behind it waits on it by the footprint scan, and claims when it is the front one). Each pair of
## bodies is judged once over all the parts their ways share: one already inside a part goes on before one that is not.
## The others hold before the shared part until the claimer's tail has cleared it; at a merge they follow the claimer
## as if it were ahead in the lane both enter. The order yields to the world: a body never waits on one that stands
## held by it (its scan, gap or the guard), nor on one that already waits on it by this order.
## Why: two rules shared the job (P2-1015 merge_room by the nearer front, and the guard's stand breakers) and neither
## gave a total order: three bodies on crossing paths of the frame Ring Road (f:jf4853.8 and .12) each waited on the
## next for good (P2-1085 soak, 4 dead locks in 10 seeds x 300 s).
## The shared parts of a piece are found once from the lane graph and kept on the piece (`rw`). The footprint scan's
## crossing rule (traffic_geo.gd free_ahead) defers to this order for the bodies it lets go first (a.rwgo).
## Static: the traffic node holds the agents.
extends RefCounted

const TG := preload("res://ai/traffic_geo.gd")

## Centre lines nearer than this are looked at as a shared part, metres; for two bodies the part is where the lines are
## nearer than their half widths, SIDE_M and the longer one's half length times the sine of the crossing angle (a
## long body's corner reaches across a shallow cut).
const CONF_M := 5.0
## A body whose front comes this near a shared part claims it (P2-1015 MERGE_LOOK_M), metres.
const LOOK_M := 30.0
## The step along a piece at which its shared parts are found, metres.
const STEP_M := 1.0
## Two lines this far apart in height are on two levels (a deck over a road), metres.
const LEVEL_M := 3.0
## Two bodies meet at a shared part only when its lines come within their half widths and this, metres.
const SIDE_M := 0.3
## A body only looks at bodies this near, metres.
const NEAR_M := 140.0
## A body standing (slower than STAND_V) farther than WAIT_M from a shared part is held by something else (a queue):
## it does not hold the shared part for the others, metres a second and metres.
const STAND_V := 0.3
const WAIT_M := 5.0
## Two lines that cross nearer the same way than this (cosine, about 30 degrees) are a shallow cut: the one that
## waits keeps behind the claimer along the shared part, as at a merge, instead of waiting for its tail to clear it
## all (at 7.5 degrees a bus and a two-wheeler share 35 m of two paths).
const FOLLOW_C := 0.87
## Headings at their nearest more opposite than this are a lane coming the other way, not a shared part (cosine).
const ONCOMING_C := -0.8


## The room agent a (index i) on piece p has under the order: INF when it goes first everywhere, else the room to
## the shared part (a crossing) or behind the claimer (a merge). Notes a.mb (the id of the body it waits on, -1 none),
## a.rk (when it came) and a.rwgo (the ids of the bodies it goes before, for the footprint scan).
static func room(t: Node, a: Dictionary, i: int, p: Dictionary) -> float:
	var was_mb := int(a.get("mb", -1)) if str(a.get("lim", "")) == "merge" else -1
	a["mb"] = -1
	var go := {}
	a["rwgo"] = go
	if p.is_empty() or (p.pts as PackedVector3Array).size() < 2:
		a.erase("rk")
		return INF
	var left := float(p.length) - float(a.s)
	# a body near its piece's end picks its way on now: the shared parts of the next piece are its too
	if left < LOOK_M + float(a.hl) and str(a.get("nxt", "")) == "" and (p.next as Array).size() > 1 and t.has_method("choose_next"):
		a.nxt = t.choose_next(a, p)
	var want := {}
	for ap: Array in _approach(t, a, p):
		var X: Dictionary = ap[0]
		var mid := float(a.s) + float(ap[1])
		for c: Dictionary in parts(t, X):
			if str(c.into) != "" and _into(a, X, p) != str(c.into):
				continue
			var e := _entry(c, mid, float(a.hl), true)
			if e > LOOK_M or _cleared(c, mid, float(a.hl), true):
				continue
			if not want.has(c.q):
				want[c.q] = []
			(want[c.q] as Array).append({"c": c, "x": str(X.id), "xl": float(X.length), "mid": mid, "e": e, "lead": true, "b": {}, "bm": -INF})
	if want.is_empty():
		a.erase("rk")
		return INF
	var ap0: Vector3 = a.p
	var agents: Array = t.agents
	for j in agents.size():
		var b: Dictionary = agents[j]
		if j == i or str(b.piece) == "" or b.has("dead") or not bool(b.get("vis", false)):
			continue
		if ((b.p as Vector3) - ap0).length_squared() > NEAR_M * NEAR_M:
			continue
		var bp: Dictionary = t.lanes.piece(str(b.piece))
		if bp.is_empty():
			continue
		for yb: Array in _approach(t, b, bp):
			var Y: Dictionary = yb[0]
			var yid := str(Y.id)
			var midb := float(b.s) + float(yb[1])
			# my own way in: a body ahead of a on it that has not cleared the part makes a not the front one
			for list: Variant in want.values():
				for w: Dictionary in list:
					if str(w.x) == yid and midb > float(w.mid) and not _cleared(w.c, midb, float(b.hl), true):
						w.lead = false
			if not want.has(yid):
				continue
			# the other way in: its front body (the most ahead that has not cleared the part)
			for w: Dictionary in want[yid]:
				var c: Dictionary = w.c
				if str(c.into) != "" and _into(b, Y, bp) != str(c.into):
					continue
				if _cleared(c, midb, float(b.hl), false) or midb <= float(w.bm):
					continue
				w.bm = midb
				w.b = b
				w["byl"] = float(Y.length)
	var best := INF
	var lead_e := INF
	for list: Variant in want.values():
		for w: Dictionary in list:
			if bool(w.lead):
				lead_e = minf(lead_e, float(w.e))
	# when it came: the time its front crossed LOOK_M from the nearest shared part (bodies already inside the look
	# when they are first seen come in the order of their fronts)
	if not is_inf(lead_e) and not a.has("rk"):
		a.rk = float(t.now) - maxf(0.0, LOOK_M - lead_e) / maxf(1.0, float(a.speed))
	var ka := float(a.get("rk", t.now))
	# one decision per pair of bodies, over every shared part of their ways: who is inside one, and who is ahead where
	# both are inside a merge or a shallow cut. Judged part by part the two could each wait on the other at a different
	# part (frame seed 7: a car on f:jf4963.7 waited at its shallow cut with f:jf4962.1, where the other car was inside,
	# while that one waited by the key at the crossing of f:jf4963.7 with its next piece f:s1578.3, 19 s)
	var pairs := {}
	for list: Variant in want.values():
		for w: Dictionary in list:
			var b: Dictionary = w.b
			if b.is_empty():
				continue
			var c: Dictionary = w.c
			var sep := float(a.hw) + float(b.hw) + SIDE_M + 0.5 * maxf(float(a.hl), float(b.hl)) * float(c.sin)
			if float(c.d) > sep:
				continue
			var sx := _span(c.dx, sep)
			var sq := _span(c.dq, sep)
			var e := sx.x - (float(w.mid) + float(a.hl))
			var be := sq.x - (float(w.bm) + float(b.hl))
			if str(c.into) == "" and (float(w.mid) - float(a.hl) > sx.y or float(w.bm) - float(b.hl) > sq.y):
				continue
			if be > LOOK_M:
				continue
			w["sx"] = sx
			w["sq"] = sq
			w["ea"] = e
			var bid := int(b.get("id", -1))
			if not pairs.has(bid):
				pairs[bid] = {"b": b, "a_in": false, "b_in": false, "ahead": 0.0, "near": INF, "ws": []}
			var pr: Dictionary = pairs[bid]
			(pr.ws as Array).append(w)
			pr.near = minf(float(pr.near), be)
			pr.a_in = bool(pr.a_in) or e <= 0.0
			pr.b_in = bool(pr.b_in) or be <= 0.0
			if (str(c.into) != "" or float(c.cos) > FOLLOW_C) and e <= 0.0 and be <= 0.0:
				# both inside a merge or a shallow cut: the one ahead along it goes (the one behind cannot pass it; by the
				# key the front one waited on the one behind while that one's scan waited on it, frame jf4963.5 and .1)
				pr.ahead = float(pr.ahead) + ((float(w.mid) - sx.x) - (float(w.bm) - sq.x) if str(c.into) == "" else (float(w.byl) - float(w.bm)) - (float(w.xl) - float(w.mid)))
	for bid: int in pairs:
		var pr: Dictionary = pairs[bid]
		var b: Dictionary = pr.b
		# a body standing away from every part it shares with a is held by something else (a queue): no wait on it
		if float(b.get("speed", 0.0)) < STAND_V and float(pr.near) > WAIT_M:
			continue
		var a_in := bool(pr.a_in)
		var b_in := bool(pr.b_in)
		var kb := float(b.get("rk", t.now))
		var waits := (b_in and not a_in) or (a_in == b_in and (kb < ka or (kb == ka and bid < int(a.get("id", -1)))))
		if a_in and b_in and absf(float(pr.ahead)) > 0.01:
			waits = float(pr.ahead) < 0.0
		# b stands held by a for a reason of its own (its footprint scan or gap sees a in its way, or the guard held its
		# step against a): a is in b's way for real, so a goes whatever the key. Else a waits on b by the order while b
		# waits on a by the scan or the guard, for good (frame soak: a two-wheeler at the start of f:s1579.3 waited on
		# a car on f:s1578.3 the guard held against it, 203 s)
		if waits and float(b.get("speed", 0.0)) < STAND_V and _held_by(b, a):
			waits = false
		# b already waits on a by this order: a goes. The two judge their pair each over the parts its own side sees
		# (a body that is not the front one of its way in is not looked at), so both could wait (CP soak seed 7: a car
		# entering jn1869716889.6 and one on s2460.5, 19 s); when both waited on each other last look, the lower id goes
		if waits and int(b.get("mb", -1)) == int(a.get("id", -2)) and str(b.get("lim", "")) == "merge" and (was_mb != bid or int(a.get("id", -1)) < bid):
			waits = false
		if not waits:
			go[bid] = true
			continue
		for w: Dictionary in pr.ws:
			var c: Dictionary = w.c
			var r: float
			if str(c.into) != "":
				# a merge: behind the claimer as if it were ahead in the lane both enter
				r = (float(w.xl) - float(w.mid)) - (float(w.byl) - float(w.bm)) - float(a.hl) - float(b.hl)
			elif float(c.cos) > FOLLOW_C:
				# a shallow cut: behind the claimer along the shared part
				r = (float(w.bm) - (w.sq as Vector2).x) - (float(w.mid) - (w.sx as Vector2).x) - float(a.hl) - float(b.hl)
			else:
				r = float(w.ea)
			if r < best:
				best = r
				a.mb = bid
	return best


## True when body b was last held by body a through something other than this order: the guard held its step against a
## (b.gh, b.gb), or its footprint scan, gap, a sweep or its own band named a (b.ld from traffic_guard.gd unlock, its
## rule in b.lim).
static func _held_by(b: Dictionary, a: Dictionary) -> bool:
	var aid := int(a.get("id", -2))
	if b.has("gh") and int(b.get("gb", -1)) == aid:
		return true
	return int(b.get("ld", -1)) == aid and str(b.get("lim", "")) != "merge"


## The pieces agent b is on or about to enter, with the shift that puts its middle on each: [[piece, shift]] (its
## middle on that piece is b.s + shift): its own, and the piece it goes into when its front is near the end.
static func _approach(t: Node, b: Dictionary, p: Dictionary) -> Array:
	var out := [[p, 0.0]]
	if float(p.length) - float(b.s) < LOOK_M + float(b.hl):
		var n := _into(b, p, p)
		if n != "":
			var q: Dictionary = t.lanes.piece(n)
			if not q.is_empty() and (q.pts as PackedVector3Array).size() >= 2:
				out.append([q, -float(p.length)])
	return out


## The piece agent a goes into after X (`own`: the piece it is on): from its own piece its chosen next, else X's only
## next ("" when not known yet).
static func _into(a: Dictionary, X: Dictionary, own: Dictionary) -> String:
	if str(X.get("id", "")) == str(own.get("id", "")) and str(a.get("nxt", "")) != "":
		return str(a.nxt)
	var nx: Array = X.get("next", [])
	return str(nx[0]) if nx.size() == 1 else ""


## How far a body's front (its middle at `mid` on the piece, half length hl) is from the start of the shared part c
## (negative: inside it). `mine`: c is on the body's own piece (s0, s1), else on the other's (q0, q1).
static func _entry(c: Dictionary, mid: float, hl: float, mine: bool) -> float:
	return float(c.s0 if mine else c.q0) - (mid + hl)


## True when the body's tail has cleared the shared part (at a merge never while it is on the piece: it leaves it
## into the shared lane, where the bodies follow each other).
static func _cleared(c: Dictionary, mid: float, hl: float, mine: bool) -> bool:
	if str(c.into) != "":
		return false
	return mid - hl > float(c.s1 if mine else c.q1)


## The shared parts of piece X, found once and kept on it (X.rw): [{q (the other piece), s0, s1 (the part on X), q0,
## q1 (on q), d (the nearest the two lines come), into (at a merge the piece both enter, else "")}]. Two lanes never
## share a part (they meet only through junction paths); nor do a piece and the one it leads into, two pieces that
## start at one point (one way in that splits), or a lane coming the other way.
static func parts(t: Node, X: Dictionary) -> Array:
	if X.has("rw"):
		return X.rw
	var out := []
	X["rw"] = out
	var xpts: PackedVector3Array = X.get("pts", PackedVector3Array())
	if xpts.size() < 2 or float(X.get("length", 0.0)) <= 0.0:
		return out
	var xs := _samples(X)
	var cand := {}
	for k in range(0, xs.size(), 4):
		var at: Vector3 = xs[k][1]
		for id: String in t.lanes.near(at.x, at.z, CONF_M + 4.0):
			cand[id] = true
	var xid := str(X.id)
	for id: String in cand:
		if id == xid:
			continue
		var Q: Dictionary = t.lanes.piece(id)
		var qpts: PackedVector3Array = Q.get("pts", PackedVector3Array())
		if qpts.size() < 2 or float(Q.get("length", 0.0)) <= 0.0:
			continue
		if str(X.kind) != "path" and str(Q.kind) != "path":
			continue
		if id in (X.next as Array) or xid in (Q.next as Array):
			continue
		if xpts[0].distance_to(qpts[0]) < TG.JOIN_M:
			continue
		var into := ""
		if xpts[xpts.size() - 1].distance_to(qpts[qpts.size() - 1]) < TG.JOIN_M:
			for n: Variant in X.next:
				if n in (Q.next as Array):
					into = str(n)
					break
		var rx := _run(t, xs, id)
		if rx.is_empty() or (into == "" and float(rx[3]) < ONCOMING_C):
			continue
		var rq := _run(t, _samples(Q), xid)
		if rq.is_empty():
			continue
		var cs := clampf(absf(float(rx[3])), 0.0, 1.0)
		out.append({"q": id, "s0": rx[0], "s1": rx[1], "q0": rq[0], "q1": rq[1], "d": minf(float(rx[2]), float(rq[2])), "into": into,
			"dx": rx[4], "dq": rq[4], "cos": cs, "sin": 0.0 if into != "" else sqrt(1.0 - cs * cs)})
	return out


## Points along piece X every STEP_M (and its end): [[s, point, flat direction]].
static func _samples(X: Dictionary) -> Array:
	var out := []
	var pts: PackedVector3Array = X.pts
	var run := 0.0
	var next_s := 0.0
	for k in pts.size() - 1:
		var a: Vector3 = pts[k]
		var b: Vector3 = pts[k + 1]
		var seg := Vector2(b.x - a.x, b.z - a.z).length()
		if seg < 1e-4:
			continue
		var d := Vector2(b.x - a.x, b.z - a.z) / seg
		while next_s <= run + seg:
			out.append([next_s, a.lerp(b, (next_s - run) / seg), d])
			next_s += STEP_M
		run += seg
	if out.is_empty() or float(out[out.size() - 1][0]) < run - 1e-3:
		var e := TG.dir(pts, true)
		out.append([run, pts[pts.size() - 1], e])
	return out


## Where piece X's samples lie within CONF_M of piece qid's line on its level: [s0, s1, nearest, cosine of the two
## headings there, the distance at every sample (INF past CONF_M)], or [] when nowhere.
static func _run(t: Node, xs: Array, qid: String) -> Array:
	var s0 := INF
	var s1 := -INF
	var dmin := INF
	var dot := 1.0
	var ds := PackedFloat32Array()
	ds.resize(xs.size())
	ds.fill(INF)
	for k in xs.size():
		var smp: Array = xs[k]
		var at: Vector3 = smp[1]
		var c: Dictionary = t.lanes.closest_on(qid, at.x, at.y, at.z, LEVEL_M)
		if c.is_empty() or float(c.d) >= CONF_M:
			continue
		ds[k] = float(c.d)
		s0 = minf(s0, float(smp[0]))
		s1 = maxf(s1, float(smp[0]))
		if float(c.d) < dmin:
			dmin = float(c.d)
			var h := float(c.heading)
			dot = (smp[2] as Vector2).dot(Vector2(sin(h), -cos(h)))
	return [] if is_inf(dmin) else [s0, s1, dmin, dot, ds]


## The stretch of a piece (its samples every STEP_M, distances ds) whose line runs nearer than sep to the other's:
## Vector2(start, end) in metres along the piece, or Vector2(INF, -INF) when none.
static func _span(ds: PackedFloat32Array, sep: float) -> Vector2:
	var out := Vector2(INF, -INF)
	for k in ds.size():
		if ds[k] < sep:
			out.x = minf(out.x, k * STEP_M)
			out.y = maxf(out.y, k * STEP_M)
	return out
