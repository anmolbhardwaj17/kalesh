## (P2-1107, harness/design/TRAFFIC_FOUNDATION.md 3.4 and 3.5) The same-way follow of the space ledger
## (traffic_space.gd): on a shallow pair of the conflict table (two lines that meet the same way under about 30 degrees:
## a shallow cut, a merge, a diverge) invariant C compares spans by position along the pair, both mapped onto the axis
## between their headings. Two owners whose mapped spans keep the pair's margin apart may both be in its stretches; the
## margin is twice the widest half width times the sine of the largest heading off the axis (a turned body's corner),
## so two boxes apart on the axis never meet (a separating axis). Pairs at 30 degrees or more stay whole-stretch.
## (P2-1111) The margin is one way (hit): a claim keeps it short of a span ahead, never from one wholly behind it; so
## invariant C on a shallow pair is that two owners' mapped spans never overlap by more than a body span's pad.
## (P2-1155, from P2-1138) A pair whose two lines never meet over its stretches (apart: two lanes side by side whose
## corridors overlap only because the table sizes them for the widest and longest body) compares the two owners' real
## reaches toward each other (band: half width plus the sideways offset that way, P2-1154), as an opposite pair does:
## two bodies that fit in the gap share no space there and never hold each other; one slid toward the other does not.
## (P2-1191) Both compares read the bodies as drawn: a claim's pad is read from its body's front (it was read from the
## start of each step a claim grows by: two cars abreast leapfrogged each other a pad a tick into a narrowing pair,
## frame f:s1841.5:2 beside f:s1841.4:1), and a width compare measures the gap with each line run on
## straight past a piece end its stretch reaches by its body's half length (gap_of: a car at the end of f:jf4962.0:0
## reaches 2 m on past a 42 degree kink, 0.45 m from f:s1578.3:0's line where the lines' gap is 2.6 m).
## Static; reads the ledger's spans and the lane system.
extends RefCounted

const Conf := preload("res://ai/traffic_conflicts.gd")
## The ledger's foreign span kind (traffic_space.gd FOREIGN; not preloaded: the ledger preloads this file).
const FOREIGN := 2
## (P2-1191) A drawn body runs on past a piece end by its half length and this pad, metres (none: the pair's pass room
## OPP_PASS_M already keeps the boxes apart).
const RUN_PAD := 0.0
## (P2-1191) traffic_live.gd LONG_HL (not preloaded: it preloads the ledger): a body this long is drawn on its chord.
const LONG_HL := 3.0
## Spare added to a shallow pair's margin, metres.
const FOLLOW_M := 0.1
## (P2-1111) A span counts as wholly behind a claim's start when its mapped end reaches no further than this past it:
## one body span's pad (traffic_space.gd E_M), so two bodies abreast at a stop line (adjacent lane ends a few
## centimetres apart along the pair: CP s2605.2 and .3) never hold each other; the one that asks first goes and the
## other then follows it. The padded ends of two spans may meet, the bodies never. Metres.
const BEHIND_M := 0.3
## Invariant C on a shallow pair: two owners' mapped spans may overlap by this at most (BEHIND_M and a touch), metres.
const TOUCH_M := BEHIND_M + 1e-3


## The shallow pair of conflict entry c of piece pid: {u (the axis: the sum of the two headings), m (the
## margin two mapped spans keep apart)} when the two lines run the same way under about 30 degrees all along their
## stretches (headings at both ends and the middle), else {}. Kept per entry.
static func pair(sp: RefCounted, pid: String, c: Dictionary) -> Dictionary:
	var k := "%s|%s|%.2f" % [pid, c.q, c.s0]
	if sp._fw.has(k):
		return sp._fw[k]
	var X: Dictionary = sp.lanes.piece(pid)
	var Q: Dictionary = sp.lanes.piece(str(c.q))
	var dirs := []
	var u := Vector2.ZERO
	var out := {}
	for f: float in [0.0, 0.5, 1.0]:
		var dx := _dir(X, lerpf(float(c.s0), float(c.s1), f))
		var dq := _dir(Q, lerpf(float(c.q0), float(c.q1), f))
		dirs.append_array([dx, dq])
		u += dx + dq
		if dx.dot(dq) <= Conf.SIDE_C:
			u = Vector2.ZERO
			break
	if u.length() > 1e-6:
		u = u.normalized()
		var off := 0.0
		for d: Vector2 in dirs:
			off = maxf(off, absf(d.cross(u)))
		out = {"u": u, "m": 2.0 * Conf.BODY_HW * off + FOLLOW_M}
	sp._fw[k] = out
	return out


static func _dir(P: Dictionary, s: float) -> Vector2:
	var acc := Conf._acc(P)
	var a := Conf._at(P.pts, acc, maxf(0.0, s - 0.5))
	var b := Conf._at(P.pts, acc, minf(acc[acc.size() - 1], s + 0.5))
	return Vector2(b.x - a.x, b.z - a.z).normalized()


## Where route metre s of piece P lies along axis u.
static func along(P: Dictionary, s: float, u: Vector2) -> float:
	var p := Conf._at(P.pts, Conf._acc(P), s)
	return Vector2(p.x, p.z).dot(u)


## The first span of another owner on the other side of shallow pair c (on piece pid; fw its follow_of) that the span
## [s0, s1] comes within the margin of, along the axis: [by, s (on pid, where the span must stop)], else []. An owner
## of `follow` whose mapped span is ahead (its middle past the span's start) is not in the way.
## (P2-1111) One way: the margin is kept ahead only. A span wholly behind the claim's start (its mapped end no more
## than `behind` past it) never holds the claim: the body behind keeps the margin when it claims on (it follows), so two
## bodies near abreast at a stop line (CP: lane ends along a side pair with the path beside) never hold each other; the
## one that asks first goes. Invariant C reads it with no margin and `behind` TOUCH_M (traffic_space.gd violations()).
## (P2-1155) With `ap` (apart(): the pair's lines never meet) an owner whose body fits beside the claimer's (reaching ra
## toward it, band; half length hl) is not in the way.
## (P2-1191) `front_s` (a claim, traffic_space.gd claim: the claimer's body front as metres along pid, NAN for none):
## the pad is read from the body's front, not from the claim's start. A claim grows a few centimetres a tick, each step
## asked from the last one's end, so the pad read from that end let a body behind claim on beside the front of
## another's body or claim a pad a step: two moving cars abreast at the wide end of a narrowing pair leapfrogged into a
## gap too narrow for both (frame soak seed 11: 0.26 m deep). A claim from the body's front keeps the pad (abreast at a
## line, the one that asks first goes); one further on has the pad less what it leads the body by.
static func hit(sp: RefCounted, owner: Variant, pid: String, c: Dictionary, fw: Dictionary, s0: float, s1: float, follow: Dictionary, behind := BEHIND_M,
		ap := {}, ra := 0.0, hl := 0.0, rc := -1.0, front_s := NAN) -> Array:
	var a0 := maxf(s0, float(c.s0))
	var a1 := minf(s1, float(c.s1))
	var X: Dictionary = sp.lanes.piece(pid)
	var Q: Dictionary = sp.lanes.piece(str(c.q))
	var u: Vector2 = fw.u
	var m := float(fw.m)
	var ma := Vector2(along(X, a0, u), along(X, a1, u))
	var bh := behind if is_nan(front_s) else behind - maxf(0.0, a0 - front_s)
	var best := []
	for f: int in sp.files.get(str(c.q), {}):
		for x: Array in sp.spans.get(str(c.q) + "#" + str(f), []):
			if x[0] >= float(c.q1):
				break
			if x[1] <= float(c.q0) or (typeof(x[2]) == typeof(owner) and x[2] == owner) or int(x[3]) == FOREIGN:
				continue
			if not ap.is_empty() and fits_by(sp, ap, X, ra, hl, Q, x[2], rc, ends_of(X, s0, s1)):
				continue
			var mb := Vector2(along(Q, maxf(x[0], float(c.q0)), u), along(Q, minf(x[1], float(c.q1)), u))
			if mb.x >= ma.y + m or mb.y <= ma.x + bh or (follow.has(x[2]) and mb.x + mb.y > 2.0 * ma.x):
				continue
			var s := a0
			if mb.x - m > ma.x:
				# the last s whose mapped place keeps the margin short of it (the mapping rises along a shallow pair)
				var lo := a0
				var hi := a1
				for _i in 20:
					var mid := 0.5 * (lo + hi)
					if along(X, mid, u) <= mb.x - m:
						lo = mid
					else:
						hi = mid
				s = lo
			if best.is_empty() or s < float(best[1]):
				best = [x[2], s]
	return best


# ---- (P2-1112, P2-1126) opposite-way side pairs --------------------------------------------------------------------

## Room kept between two bodies passing each other on an opposite-way side pair (traffic_space.gd PASS_M), metres.
const OPP_PASS_M := 0.3


## (P2-1154) The one width helper: how far body record b reaches from its line toward `side` (+1 left, -1 right), its
## half width plus its sideways offset that way (`ofs`, traffic_space.gd slide), metres. hw at 0 or over stands for the
## record's half width (a claim asked with another width); a record with no body is the widest body, centred.
static func band(b: Dictionary, side: float, hw := -1.0) -> float:
	return (hw if hw >= 0.0 else float(b.get("hw", Conf.BODY_HW))) + side * float(b.get("ofs", 0.0))


## The opposite-way side pair of conflict entry c of piece pid: {gap (the nearest the two lines come over the
## stretches), side (+1 when Q's line lies left of X's, -1 right), qside (X's from Q's)} when the two lines run opposite ways under about 30 degrees all along their stretches (a two-way road
## whose lanes' corridors overlap, CP s2469.3 and .2: lines 3.2 m apart, corridors 3.77 m wide summed), else {}. Kept
## per entry. Such a pair compares the two owners' real widths (opp_hit): two bodies that fit beside each other never
## hold each other there (two cars pass, the road does not run single file); two that do not fit can never pass each
## other in the stretch, so between them it stays whole-stretch (one waits outside it; compared only where abreast,
## two buses met head-on in the middle and stood for good: the frame scenario, f:s2067.2).
static func opp(sp: RefCounted, pid: String, c: Dictionary) -> Dictionary:
	var k := "o|%s|%s|%.2f" % [pid, c.q, c.s0]
	if sp._fw.has(k):
		return sp._fw[k]
	var X: Dictionary = sp.lanes.piece(pid)
	var Q: Dictionary = sp.lanes.piece(str(c.q))
	var out := {"gap": 0.0}
	for f: float in [0.0, 0.5, 1.0]:
		if _dir(X, lerpf(float(c.s0), float(c.s1), f)).dot(_dir(Q, lerpf(float(c.q0), float(c.q1), f))) >= -Conf.SIDE_C:
			out = {}
			break
	if not out.is_empty():
		out.gap = _gap(X, float(c.s0), float(c.s1), Q, float(c.q0), float(c.q1))
		out.merge({"s0": float(c.s0), "s1": float(c.s1), "q0": float(c.q0), "q1": float(c.q1)})
		out["side"] = _side(X, 0.5 * (float(c.s0) + float(c.s1)), Q, 0.5 * (float(c.q0) + float(c.q1)))
		out["qside"] = _side(Q, 0.5 * (float(c.q0) + float(c.q1)), X, 0.5 * (float(c.s0) + float(c.s1)))
	sp._fw[k] = out
	return out


## (P2-1154) +1 when route metre q of piece Q lies left of piece X's heading at route metre s, else -1.
static func _side(X: Dictionary, s: float, Q: Dictionary, q: float) -> float:
	var px := Conf._at(X.pts, Conf._acc(X), s)
	var pq := Conf._at(Q.pts, Conf._acc(Q), q)
	var d := _dir(X, s)
	# left of a heading (x, z) is (z, -x), as traffic.gd place stands a body
	return 1.0 if Vector2(pq.x - px.x, pq.z - px.z).dot(Vector2(d.y, -d.x)) >= 0.0 else -1.0


## The nearest two stretches' lines come, in plan, metres (each sampled every metre against the other's segments).
static func _gap(X: Dictionary, s0: float, s1: float, Q: Dictionary, q0: float, q1: float) -> float:
	var ax := Conf._acc(X)
	var aq := Conf._acc(Q)
	var qs: Array = []
	var s := q0
	while true:
		var p := Conf._at(Q.pts, aq, minf(s, q1))
		qs.append(Vector2(p.x, p.z))
		if s >= q1:
			break
		s += 1.0
	var best := INF
	s = s0
	while true:
		var p := Conf._at(X.pts, ax, minf(s, s1))
		var at := Vector2(p.x, p.z)
		for i in range(qs.size() - 1):
			best = minf(best, at.distance_to(Geometry2D.get_closest_point_to_segment(at, qs[i], qs[i + 1])))
		if qs.size() == 1:
			best = minf(best, at.distance_to(qs[0]))
		if s >= s1:
			break
		s += 1.0
	return best


## The overhang of a body of half length hl on piece P: the table's (for the longest body) scaled down by its length (a
## bend's chord cut and a steered end's swing grow faster than the length, so this stays on the safe side), metres.
static func cov_of(P: Dictionary, hl: float) -> float:
	Conf.corridor(P)
	return float(P.get("cov", 0.0)) * minf(1.0, 2.0 * hl / Conf.BODY_L)


## True when bodies reaching ra and rb toward each other (band: half width plus offset that way) and of half lengths hl,
## hl2 on pieces X and Q of opposite pair op pass each other abreast: the lines' gap holds both reaches, both overhangs
## and OPP_PASS_M. (P2-1155) The same for a pair apart (apart()).
## (P2-1191) The gap is the drawn one (gap_of): each line run on past a piece end by its body's half length.
static func opp_fits(op: Dictionary, X: Dictionary, ra: float, hl: float, Q: Dictionary, rb: float, hl2: float, xb := 3, qb := 3) -> bool:
	return gap_of(op, X, hl, Q, hl2, xb, qb) >= ra + rb + OPP_PASS_M + cov_of(X, hl) + cov_of(Q, hl2)


## (P2-1191) The gap of pair op (opp() or apart(), its stretches kept on it) between a body of half length hl on X (the
## pair's own piece) and one of half length hl2 on Q, as they are drawn: traffic_geo.gd frame stands a body's middle on
## its piece's line facing along it, so near the piece's end its box runs straight on past the end (and near the start
## straight back past it) by up to its half length, wherever the next piece turns or jogs. The nearest the two lines
## come with each run on so past every piece end (or start) its stretch reaches, by its body's half length and RUN_PAD;
## never more than op.gap. Kept on op per pair of runs (a quarter metre up). An op without stretches: op.gap.
## xb, qb (ends_of, reach_of): the ends each body's spans reach (1 X's end, 2 its start); a line runs on only there.
static func gap_of(op: Dictionary, X: Dictionary, hl: float, Q: Dictionary, hl2: float, xb := 3, qb := 3) -> float:
	if not op.has("s1"):
		return float(op.gap)
	var rx := run_of(hl)
	var rq := run_of(hl2)
	var key := (int(rx * 4.0) * 1000 + int(rq * 4.0)) * 16 + xb * 4 + qb
	var runs: Dictionary = op.get("runs", {})
	if runs.has(key):
		return float(runs[key])
	var a := run_line(X, float(op.s0), float(op.s1), rx, xb)
	var b := run_line(Q, float(op.q0), float(op.q1), rq, qb)
	var g := float(op.gap)
	for i in maxi(1, a.size() - 1):
		for j in maxi(1, b.size() - 1):
			var a1: Vector2 = a[mini(i + 1, a.size() - 1)]
			var b1: Vector2 = b[mini(j + 1, b.size() - 1)]
			var cp := Geometry2D.get_closest_points_between_segments(a[i], a1, b[j], b1)
			g = minf(g, cp[0].distance_to(cp[1]))
	runs[key] = g
	op["runs"] = runs
	return g


## (P2-1191) The ends of piece P a span [s0, s1] on it reaches: 1 its end, 2 its start (a body there is drawn past it).
static func ends_of(P: Dictionary, s0: float, s1: float) -> int:
	var n := float(P.get("length", 0.0))
	return (1 if s1 >= n - 1e-3 else 0) | (2 if s0 <= 1e-3 else 0)


## (P2-1191) The ends of piece pid owner o's spans (body or claim) reach (ends_of); 3 for an owner with none on it.
static func reach_of(sp: RefCounted, o: Variant, pid: String) -> int:
	var P: Dictionary = sp.lanes.piece(pid)
	var bits := 0
	var any := false
	for f: int in sp.files.get(pid, {}):
		for x: Array in sp.spans.get(pid + "#" + str(f), []):
			if int(x[3]) != FOREIGN and typeof(x[2]) == typeof(o) and x[2] == o:
				any = true
				bits |= ends_of(P, float(x[0]), float(x[1]))
	return bits if any else 3


## (P2-1191) How far a body of half length hl drawn on a piece runs on past its end: hl and RUN_PAD, a quarter metre up.
## A long body (LONG_HL or more) is drawn on its chord between two route points (traffic_live.gd chord), never straight
## past a piece end: 0 (its corner cut is the piece's overhang, cov_of).
static func run_of(hl: float) -> float:
	return 0.0 if hl >= LONG_HL else ceilf((hl + RUN_PAD) * 4.0) / 4.0


## (P2-1191) The plan line of P from s0 to s1 (_sub), run on straight r metres past P's end when s1 reaches it and back
## past its start when s0 does: where a body drawn on P can reach along its line. `bits` (ends_of): the ends it may run
## past (1 the end, 2 the start).
static func run_line(P: Dictionary, s0: float, s1: float, r: float, bits := 3) -> PackedVector2Array:
	var line := _sub(P, s0, s1)
	var acc := Conf._acc(P)
	var total := acc[acc.size() - 1]
	if bits & 1 and s1 >= total - 1e-3 and line.size() > 0 and r > 0.0:
		line.append(line[line.size() - 1] + _dir(P, total) * r)
	if bits & 2 and s0 <= 1e-3 and line.size() > 0 and r > 0.0:
		line.insert(0, line[0] - _dir(P, 0.0) * r)
	return line


## The first owner on the other side of opposite pair c (on piece pid; op its opp) whose body does not fit beside a
## body reaching ra toward it (band) of half length hl: [by, s (where the span [s0, s1] must stop: the stretch's start)],
## else []. A span of an owner with no body on record counts as the widest and longest body, centred.
static func opp_hit(sp: RefCounted, owner: Variant, pid: String, c: Dictionary, op: Dictionary, s0: float, _s1: float, ra: float, hl: float) -> Array:
	var X: Dictionary = sp.lanes.piece(pid)
	var Q: Dictionary = sp.lanes.piece(str(c.q))
	for f: int in sp.files.get(str(c.q), {}):
		for x: Array in sp.spans.get(str(c.q) + "#" + str(f), []):
			if x[0] >= float(c.q1):
				break
			if x[1] <= float(c.q0) or (typeof(x[2]) == typeof(owner) and x[2] == owner) or int(x[3]) == FOREIGN:
				continue
			var ob: Dictionary = sp.bodies.get(x[2], {})
			if not opp_fits(op, X, ra, hl, Q, band(ob, float(op.qside)), float(ob.get("hl", 0.5 * Conf.BODY_L))):
				return [x[2], maxf(s0, float(c.s0))]
	return []


## The last s in [a0, a1] of piece X whose place along axis u is at most `at` (the mapping rises along u).
static func first_at(X: Dictionary, a0: float, a1: float, u: Vector2, at: float) -> float:
	var lo := a0
	var hi := a1
	for _i in 20:
		var mid := 0.5 * (lo + hi)
		if along(X, mid, u) <= at:
			lo = mid
		else:
			hi = mid
	return lo


## The half length of an owner's body in ledger sp (the longest body's when it has none on record).
static func hl_of(sp: RefCounted, owner: Variant) -> float:
	return float((sp.bodies.get(owner, {}) as Dictionary).get("hl", 0.5 * Conf.BODY_L))


## Invariant C on opposite pair c of piece pid (op its opp) for the spans `on` of pid in its stretch: no two owners in
## its stretches that do not fit beside each other, each widened by its offset toward the other (band, P2-1154).
## ["C piece q a b", ...].
static func opp_breaks(sp: RefCounted, pid: String, c: Dictionary, op: Dictionary, on: Array) -> Array:
	var out := []
	for x: Array in on:
		var b: Dictionary = sp.bodies.get(x[2], {})
		var oh := opp_hit(sp, x[2], pid, c, op, x[0], x[1], band(b, float(op.side)), hl_of(sp, x[2]))
		if not oh.is_empty():
			out.append("C %s %s %s %s" % [pid, c.q, x[2], oh[0]])
	return out


# ---- (P2-1155, from P2-1138) pairs whose lines stay apart ---------------------------------------------------------

## A pair whose lines come nearer than this is never compared by width (two two-wheelers, 0.3 m half widths, and
## OPP_PASS_M need more), metres.
const APART_MIN_M := 1.0


## The pair of conflict entry c of piece pid whose two lines never meet over its stretches: {gap (the nearest they come
## in plan, exactly: segment to segment), side (+1 when Q's line lies left of X's where they come nearest, -1 right),
## qside (X's from Q's)}, else {} (they cross, merge or diverge, or come nearer than APART_MIN_M). The corridors of such
## a pair meet only because the table sizes them for the widest and longest body: the frame's Ring Road lanes
## f:jf4963.4 to .7 run side by side 3.5 m apart over 41 m, so whole-stretch or along-the-axis compares made the four
## lanes one file and the cluster f:jf4962/63 granted one movement at a time. Kept on the entry (`ap`: the gap is the
## same from either side, and the entry goes with its table). Every compare across it reads band (P2-1154): a body
## slid toward the other line reaches that much further.
static func apart(sp: RefCounted, pid: String, c: Dictionary) -> Dictionary:
	var v: Variant = c.get("ap")
	if v != null:
		return v
	var g := nearest(sp.lanes.piece(pid), float(c.s0), float(c.s1), sp.lanes.piece(str(c.q)), float(c.q0), float(c.q1))
	var out := {"gap": g[0], "side": g[1], "qside": g[2], "s0": float(c.s0), "s1": float(c.s1), "q0": float(c.q0), "q1": float(c.q1)} if float(g[0]) >= APART_MIN_M else {}
	c["ap"] = out
	return out


## The nearest the line of X over [s0, s1] comes to the line of Q over [q0, q1], in plan: [gap (metres), side (+1 when
## Q's nearest point lies left of X's segment there, else -1), qside (X's from Q's the same way)].
static func nearest(X: Dictionary, s0: float, s1: float, Q: Dictionary, q0: float, q1: float) -> Array:
	var a := _sub(X, s0, s1)
	var b := _sub(Q, q0, q1)
	var best := [INF, 1.0, 1.0]
	for i in a.size() - 1:
		for j in b.size() - 1:
			var cp := Geometry2D.get_closest_points_between_segments(a[i], a[i + 1], b[j], b[j + 1])
			var d: float = cp[0].distance_to(cp[1])
			if d < float(best[0]):
				best = [d, _left(a[i + 1] - a[i], cp[1] - cp[0]), _left(b[j + 1] - b[j], cp[0] - cp[1])]
	if a.size() == 1 or b.size() == 1:
		for p: Vector2 in a:
			for q: Vector2 in b:
				if p.distance_to(q) < float(best[0]):
					best = [p.distance_to(q), 1.0, 1.0]
	return best


## +1 when offset `to` lies left of heading `d` (plan x, z; left of (x, z) is (z, -x), as traffic.gd place), else -1.
static func _left(d: Vector2, to: Vector2) -> float:
	return 1.0 if to.dot(Vector2(d.y, -d.x)) >= 0.0 else -1.0


## The line of P from s0 to s1 in plan: its ends and the corners between.
static func _sub(P: Dictionary, s0: float, s1: float) -> PackedVector2Array:
	var acc := Conf._acc(P)
	var pts: PackedVector3Array = P.pts
	var out := PackedVector2Array()
	var p0 := Conf._at(pts, acc, s0)
	out.append(Vector2(p0.x, p0.z))
	for i in acc.size():
		if acc[i] > s0 + 1e-4 and acc[i] < s1 - 1e-4:
			out.append(Vector2(pts[i].x, pts[i].z))
	if s1 > s0 + 1e-4:
		var p1 := Conf._at(pts, acc, s1)
		out.append(Vector2(p1.x, p1.z))
	return out


## True when owner o's body (band toward X's line: its half width plus its offset that way; the widest and longest
## centred when it has none on record) fits beside a body reaching ra toward Q's line, of half length hl, across pair
## ap (X the claimer's piece, Q the other's).
## (P2-1155) With rc (the claimer's half width, centred) a refusal is counted on the ledger's lat_stats: apartNo, and
## apartByOfs when the two would fit centred (the offsets alone refuse it).
static func fits_by(sp: RefCounted, ap: Dictionary, X: Dictionary, ra: float, hl: float, Q: Dictionary, o: Variant, rc := -1.0, xb := 3) -> bool:
	var ob: Dictionary = sp.bodies.get(o, {})
	var ohl := float(ob.get("hl", 0.5 * Conf.BODY_L))
	var qb := reach_of(sp, o, str(Q.get("id", "")))
	var ok := opp_fits(ap, X, ra, hl, Q, band(ob, float(ap.qside)), ohl, xb, qb)
	if not ok and rc >= 0.0:
		var st: Dictionary = sp.lat_stats
		st["apartNo"] = int(st.get("apartNo", 0)) + 1
		if opp_fits(ap, X, rc, hl, Q, float(ob.get("hw", Conf.BODY_HW)), ohl, xb, qb):
			st["apartByOfs"] = int(st.get("apartByOfs", 0)) + 1
	return ok
