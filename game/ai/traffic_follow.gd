## (P2-1107, harness/design/TRAFFIC_FOUNDATION.md 3.4 and 3.5) The same-way follow of the space ledger
## (traffic_space.gd): on a shallow pair of the conflict table (two lines that meet the same way under about 30 degrees:
## a shallow cut, a merge, a diverge) invariant C compares spans by position along the pair, both mapped onto the axis
## between their headings. Two owners whose mapped spans keep the pair's margin apart may both be in its stretches; the
## margin is twice the widest half width times the sine of the largest heading off the axis (a turned body's corner),
## so two boxes apart on the axis never meet (a separating axis). Pairs at 30 degrees or more stay whole-stretch.
## Static; reads the ledger's spans and the lane system.
extends RefCounted

const Conf := preload("res://ai/traffic_conflicts.gd")
## The ledger's foreign span kind (traffic_space.gd FOREIGN; not preloaded: the ledger preloads this file).
const FOREIGN := 2
## Spare added to a shallow pair's margin, metres.
const FOLLOW_M := 0.1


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
static func hit(sp: RefCounted, owner: Variant, pid: String, c: Dictionary, fw: Dictionary, s0: float, s1: float, follow: Dictionary) -> Array:
	var a0 := maxf(s0, float(c.s0))
	var a1 := minf(s1, float(c.s1))
	var X: Dictionary = sp.lanes.piece(pid)
	var Q: Dictionary = sp.lanes.piece(str(c.q))
	var u: Vector2 = fw.u
	var m := float(fw.m)
	var ma := Vector2(along(X, a0, u), along(X, a1, u))
	var best := []
	for f: int in sp.files.get(str(c.q), {}):
		for x: Array in sp.spans.get(str(c.q) + "#" + str(f), []):
			if x[0] >= float(c.q1):
				break
			if x[1] <= float(c.q0) or (typeof(x[2]) == typeof(owner) and x[2] == owner) or int(x[3]) == FOREIGN:
				continue
			var mb := Vector2(along(Q, maxf(x[0], float(c.q0)), u), along(Q, minf(x[1], float(c.q1)), u))
			if mb.x >= ma.y + m or mb.y <= ma.x - m or (follow.has(x[2]) and mb.x + mb.y > 2.0 * ma.x):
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
