## (P2-1108, harness/design/TRAFFIC_FOUNDATION.md 3.7 and 3.6) A lane change is a claim on the space ledger
## (traffic_space.gd). A body asks for the lane beside its own at the same place (mapped by lanes.gd closest_on): the
## target lane from its rear less BACK_M to its front plus the run of its steered curve and GAP_M, and on its own lane
## the stretch its drawn box still sweeps there (until the curve takes the box out of that lane's corridor). All or
## nothing, with invariants L and C of the ledger. Granted, it owns both lanes; it drives the target lane at once (as
## traffic_habits.gd _move_over: lat measured from the new lane, the curve maths of traffic_habits.gd curve_at and
## curve_length kept) and gives the old lane back as its box leaves it, all of it when the curve ends. Refused, it does
## not start and names what is in the way. A change once begun is never stopped half way: what it crosses was granted
## before it began, so no band check runs on it (the slide stop of P2-1093). Two exceptions to plain L, both as the old
## habits had them: a body coming up behind in the target lane keeps the P2-629 rule of traffic_habits.gd behind_clear
## (its claim is cut back when it can stop short: its reaction and braking distance), and a foreign body (the player's
## parked car) is passed when the swept drawn box of the whole curve keeps PASS_M clear of it. Passing a foreign body
## inside the lane (the old edge_over, P2-790) is the ledger's foreign pass (Space.pass_lat in claim). decide() is the
## habit on the ledger for a body that cannot go on: change lane when a stood blocker is ahead and the lane beside
## grants it, else queue naming its blocker, held back far enough to pull out later. Pure: nothing in play calls it yet.
extends RefCounted

const Space := preload("res://ai/traffic_space.gd")
const Conf := preload("res://ai/traffic_conflicts.gd")
const Habits := preload("res://ai/traffic_habits.gd")
const TG := preload("res://ai/traffic_geo.gd")

## Room kept ahead of the curve's end on the target lane (traffic_geo.gd GAP_M), metres.
const GAP_M := 1.6
## Room kept behind the body's rear on the target lane (traffic_habits.gd PULL_ROOM_M), metres.
const BACK_M := 1.0
## The swept box of a change is looked at every STEP_M metres driven.
const STEP_M := 0.5
## A lane beside is this far from the body's line at least and at most (traffic_habits.gd _move_over), metres.
const SHIFT_MIN := 1.5
const SHIFT_MAX := 5.0
## Under this speed (m/s) a blocker stands (traffic_habits.gd STOOD_V).
const STOOD_V := 0.3
## A blocker further ahead than this is not yet a reason to change lane, metres (traffic_geo.gd LOOK_M).
const LOOK_M := 40.0
## Spare past the gap a body needs to pull out, when it queues behind a stood blocker, metres.
const PULL_SPARE_M := 0.5

var sp: RefCounted
var lanes: RefCounted
## owner -> {old (its route before), d (old route metres less new), u0, cv (curve: c0, cb, cl, cm), leave (new route
## metres where its box is out of the old lane's corridor), tf, tr (front and rear of what it holds of the old lane),
## based0 (the record's `based` when it began: Space.release takes the pieces behind off the route and its metres
## start again, so x_of reads the curve's metres as b.u plus what was taken off since)}.
var changes := {}
## Counts: asks, grants, refused, done (curves ended), cut (claims of bodies behind cut back), and the time asks took.
var stats := {"asks": 0, "grants": 0, "refused": 0, "done": 0, "cut": 0, "ask_us": 0}


func _init(space: RefCounted) -> void:
	sp = space
	lanes = space.lanes


## The speed (m/s) and brake (m/s2) of a body, kept on its ledger record for the rule of the body behind and decide().
func speed(owner: Variant, v: float, brake := 5.0) -> void:
	var b: Dictionary = sp.bodies.get(owner, {})
	if not b.is_empty():
		b["v"] = v
		b["brake"] = brake


## True while the body is on a granted change.
func changing(owner: Variant) -> bool:
	return changes.has(owner)


## A body leaves the ledger: its change and everything it holds.
func leave(owner: Variant) -> void:
	changes.erase(owner)
	sp.drop(owner)


## Asks for the lane `to_pid` beside the body's own, its place there `bias` metres left of the line. {ok: true, piece,
## shift, cl, leave, cut} or {ok: false, by, piece, s, why} ("L", "C", "foreign") or {ok: false, why} when it cannot
## ask (unknown, changing, lane, far, way, start, end, shared).
func ask(owner: Variant, to_pid: String, bias := 0.0) -> Dictionary:
	var t0 := Time.get_ticks_usec()
	stats.asks += 1
	var r := _ask(owner, to_pid, bias)
	stats[("grants" if bool(r.ok) else "refused")] += 1
	stats.ask_us += Time.get_ticks_usec() - t0
	return r


func _ask(owner: Variant, to_pid: String, bias: float) -> Dictionary:
	if changes.has(owner):
		return {"ok": false, "why": "changing"}
	var pl := plan(owner, to_pid, bias, -1.0)
	if pl.has("why"):
		pl["ok"] = false
		return pl
	var b: Dictionary = sp.bodies[owner]
	var hw := float(b.hw)
	var lists: Array = (pl.trail as Array) + (pl.list as Array)
	# first the cheap part: L and C on both lanes, foreign bodies left to the sweep; a body behind on the target lane
	# that can stop short has its claim cut back (P2-629)
	var skip := {}
	for r: Array in lists:
		for s_: Array in sp.on(str(r[0])):
			if int(s_[3]) == Space.FOREIGN and s_[0] < r[2] and s_[1] > r[1]:
				var seen: Array = skip.get(s_[2], [])
				seen.append([r[0], s_])
				skip[s_[2]] = seen
	var cuts := {}
	var hit := {}
	for _i in 8:
		hit = sp.blocker(owner, lists, hw, {}, skip)
		if not hit.has("by") or str(hit.why) != "L":
			break
		var cu := _yields(hit.by, pl.list)
		if is_nan(cu):
			break
		skip[hit.by] = true
		cuts[hit.by] = cu
	if hit.has("by"):
		hit["ok"] = false
		return hit
	# the swept drawn box of the whole curve: a foreign body is passed when it keeps PASS_M clear of it, else it is in
	# the way; every other piece its box reaches (the far lane a bus's nose swings over) is claimed too, until the end
	var sweep := _sweep(pl, float(b.hl), hw)
	for id: Variant in skip:
		if not (skip[id] is Array):
			continue
		for w: Array in skip[id]:
			if not _clears(sweep, _box_of(lanes.piece(str(w[0])), w[1])):
				return {"ok": false, "by": id, "piece": w[0], "s": float(w[1][0]), "why": "foreign"}
	var wide := _wide(b, pl, sweep)
	if not wide.is_empty():
		hit = sp.blocker(owner, wide, hw, {}, skip)
		if hit.has("by"):
			hit["ok"] = false
			return hit
	for by: Variant in cuts:
		sp.cut(by, float(cuts[by]))
		stats.cut += 1
	var old := {"route": b.route, "off": b.off}
	var old_rear := float(b.rear)
	# (P2-1154) the sideways bound while the change runs: the band of both lanes, from the new lane's line (the old
	# lane's line lies `shift` right of it)
	var r_old: float = (sp.bound(owner) as Vector2).y
	var r_new := maxf(0.0, Space.lat_room(lanes.piece(to_pid), float(b.hl), hw, 0.0))
	var sh := float(pl.shift)
	for pid in b.route:
		sp._remove(owner, Space.key(pid), [Space.BODY, Space.CLAIM])
	var nb: Dictionary = pl.nb
	var u := float(b.u)
	b.route = nb.route
	b.off = nb.off
	b.u = float(pl.u)
	b.rear = float(pl.lo)
	b.front = float(pl.hi)
	sp._rebuild(owner, b)
	for r: Array in (pl.trail as Array) + wide:
		sp._add(owner, Space.key(str(r[0])), r[1], r[2], Space.BODY)
	var cv: Dictionary = pl.cv
	changes[owner] = {"old": old, "d": u - float(pl.u), "u0": float(pl.u), "cv": cv, "leave": float(pl.x_leave),
		"tf": u + float(pl.x_leave) + float(b.hl) + Space.E_M, "tr": old_rear, "wide": wide, "based0": float(b.get("based", 0.0))}
	b["lat"] = float(cv.c0)
	b["yaw"] = 0.0
	b["cband"] = Vector2(minf(-r_new, -sh - r_old), maxf(r_new, -sh + r_old))
	return {"ok": true, "piece": to_pid, "shift": pl.shift, "cl": cv.cl, "leave": pl.x_leave, "cut": cuts.keys(), "wide": wide.map(func(r: Array) -> String: return str(r[0]))}


## Where a change of the body to lane `to_pid` would run, at speed v (its own when under 0): {nb (its route on the new
## lane), u (its middle there), shift (the new line left of the old), cv, x_leave (metres driven until its box is out of
## the old lane's corridor), lo, hi (the new lane's claim), trail (what it keeps of the old lane), list (the new lane's
## spans)}, or {why} when there is no change to ask for there.
func plan(owner: Variant, to_pid: String, bias := 0.0, v := -1.0) -> Dictionary:
	var b: Dictionary = sp.bodies.get(owner, {})
	if b.is_empty():
		return {"why": "unknown"}
	var Q: Dictionary = lanes.piece(to_pid)
	if Q.is_empty() or str(Q.get("kind", "")) != "lane":
		return {"why": "lane"}
	var hl := float(b.hl)
	var hw := float(b.hw)
	var u := float(b.u)
	var fa := _frame(b, u)
	var at: Vector3 = fa[0]
	var da: Vector3 = fa[1]
	var c: Dictionary = lanes.closest_on(to_pid, at.x, at.y, at.z, Conf.LEVEL_M)
	if c.is_empty():
		return {"why": "far"}
	var shift := ((c.pos as Vector3) - at).dot(Vector3(da.z, 0.0, -da.x))
	if absf(shift) < SHIFT_MIN or absf(shift) > SHIFT_MAX or float(c.d) > SHIFT_MAX:
		return {"why": "far"}
	var dq: Vector3 = (TG.frame(Q, float(c.t), 0.0, false) as Array)[1]
	if Vector3(dq.x, 0.0, dq.z).normalized().dot(da) < Conf.SIDE_C:
		return {"why": "way"}
	var nb := {"route": PackedStringArray([to_pid]), "off": PackedFloat32Array([0.0, float(Q.length)])}
	var un := float(c.t)
	var lo := un - hl - Space.E_M - BACK_M
	if lo < 0.0:
		var back: Array = Q.get("back", [])
		if back.is_empty() or lanes.piece(str(back[0])).is_empty():
			return {"why": "start"}
		var bl := float(lanes.piece(str(back[0])).length)
		nb = {"route": PackedStringArray([str(back[0]), to_pid]), "off": PackedFloat32Array([0.0, bl, bl + float(Q.length)])}
		un += bl
		lo += bl
	var cv := {"c0": float(b.get("lat", 0.0)) - shift, "cb": bias, "cm": 0.0}
	cv["cl"] = Habits.curve_length({"hl": hl, "speed": float(b.get("v", 0.0)) if v < 0.0 else v}, absf(float(cv.cb) - float(cv.c0)))
	var hi := un + float(cv.cl) + hl + Space.E_M + GAP_M
	# the new lane on past its piece's end along its next pieces, as far as the claim reaches
	var off: PackedFloat32Array = nb.off
	var route: PackedStringArray = nb.route
	while hi > off[off.size() - 1]:
		var nx: Array = lanes.piece(route[route.size() - 1]).get("next", [])
		if nx.is_empty() or lanes.piece(str(nx[0])).is_empty() or route.has(str(nx[0])):
			return {"why": "end"}
		route.append(str(nx[0]))
		off.append(off[off.size() - 1] + float(lanes.piece(str(nx[0])).length))
	nb.route = route
	nb.off = off
	var pl := {"nb": nb, "u": un, "shift": shift, "cv": cv, "lo": lo, "hi": hi}
	pl["x_leave"] = _leave(b, pl, hl, hw)
	pl["trail"] = sp.route_spans(b, float(b.rear), u + float(pl.x_leave) + hl + Space.E_M)
	for r: Array in pl.trail:
		if route.has(str(r[0])):
			return {"why": "shared"}
	pl["list"] = sp.route_spans(nb, lo, hi)
	return pl


## A body behind on the new lane whose claim reaches into `list` (the new lane's spans): the route metres of its own to
## cut its claim back to when it can stop short of the list's start (its reaction and braking distance, as
## traffic_habits.gd behind_clear), else NAN. A body on a change of its own is never cut.
func _yields(by: Variant, list: Array) -> float:
	if not sp.bodies.has(by) or changes.has(by) or list.is_empty():
		return NAN
	var fb: Dictionary = sp.bodies[by]
	var k := (fb.route as PackedStringArray).find(str(list[0][0]))
	if k < 0:
		return NAN
	var lo: float = (fb.off as PackedFloat32Array)[k] + float(list[0][1])
	var v := maxf(0.0, float(fb.get("v", 0.0)))
	var stop := v * Habits.PULL_REACT_S + v * v / (2.0 * maxf(1.0, float(fb.get("brake", 4.0))))
	if float(fb.u) + float(fb.hl) + Space.E_M + stop > lo - 1e-4:
		return NAN
	return lo


## After the body moved: its lat and yaw on the curve (kept on its ledger record), what it holds of the old lane cut to
## what its box still sweeps there (none once its box is out of that lane's corridor), and the change ended at the
## curve's end. The curve's progress 0..1, or -1 when the body is not changing.
func step(owner: Variant) -> float:
	var ch: Dictionary = changes.get(owner, {})
	var b: Dictionary = sp.bodies.get(owner, {})
	if ch.is_empty() or b.is_empty():
		changes.erase(owner)
		b.erase("cband")
		return -1.0
	var cv: Dictionary = ch.cv
	# (P2-1155) the metres since the curve began, across a release that took pieces off the route (CP: a two-wheeler's
	# change never ended, its lat stood 3.24 m off its line and it held the old lane's junction path 30 s, 200 m behind)
	var x := x_of(owner)
	var ly := lat_yaw(cv, x)
	b["lat"] = ly.x
	b["yaw"] = ly.y
	var old: Dictionary = ch.old
	for pid in old.route:
		if not (b.route as PackedStringArray).has(pid):
			sp._remove(owner, Space.key(pid), [Space.BODY, Space.CLAIM])
	if x < float(ch.leave) - 1e-6:
		var rear := maxf(float(ch.tr), float(ch.u0) + x + float(ch.d) - float(b.hl) - Space.E_M)
		ch.tr = rear
		for r: Array in sp.route_spans(old, rear, float(ch.tf)):
			sp._add(owner, Space.key(str(r[0])), r[1], r[2], Space.BODY)
	if x >= float(cv.cl) - 1e-6:
		for r: Array in ch.get("wide", []):
			if not (b.route as PackedStringArray).has(str(r[0])):
				sp._remove(owner, Space.key(str(r[0])), [Space.BODY, Space.CLAIM])
		changes.erase(owner)
		b["lat"] = float(cv.cb)
		b["yaw"] = 0.0
		b.erase("cband")
		stats.done += 1
		return 1.0
	return clampf(x / float(cv.cl), 0.0, 1.0)


## (P2-1155) The metres body `owner` has driven since its change began (its curve's x), whatever the ledger took off
## the front of its route since (Space.release, `based`). 0 when it is not changing.
func x_of(owner: Variant) -> float:
	var ch: Dictionary = changes.get(owner, {})
	var b: Dictionary = sp.bodies.get(owner, {})
	if ch.is_empty() or b.is_empty():
		return 0.0
	return float(b.u) + float(b.get("based", 0.0)) - float(ch.get("based0", 0.0)) - float(ch.u0)


## The lat (left of the new line) and yaw (radians, left) of a curve cv after x metres driven: Vector2(lat, yaw).
static func lat_yaw(cv: Dictionary, x: float) -> Vector2:
	if x <= 0.0:
		return Vector2(float(cv.c0), atan(float(cv.get("cm", 0.0))))
	if x >= float(cv.cl):
		return Vector2(float(cv.cb), 0.0)
	var c := Habits.curve_at(cv, x / float(cv.cl))
	return Vector2(c.x, atan(c.y))


## What a body that cannot go on does, on the ledger: {act: "go" (nothing stood within LOOK_M), "follow" (a moving body
## ahead), "change" (granted to `piece`; also while a change runs), "queue" (a stood blocker and no lane beside grants
## it: it stands behind `by`, `hold` metres short of it so it can still pull out)}, with by and m (its room).
func decide(owner: Variant) -> Dictionary:
	var rm: Dictionary = sp.room(owner)
	var by: Variant = rm.get("by")
	var out := {"act": "go", "by": by, "m": float(rm.get("m", 0.0)), "hold": 0.0}
	if changes.has(owner):
		out.act = "change"
		return out
	if by == null or float(out.m) > LOOK_M:
		return out
	if sp.bodies.has(by) and float((sp.bodies[by] as Dictionary).get("v", 0.0)) >= STOOD_V:
		out.act = "follow"
		return out
	var sibs := beside(owner)
	for sib: String in sibs:
		var r := ask(owner, sib)
		if bool(r.ok):
			out.act = "change"
			out["piece"] = sib
			return out
		out["refused"] = r
	out.act = "queue"
	# held back by what the curve from a standing start still sweeps of its own lane, so it can pull out once free
	for sib: String in sibs:
		var pl := plan(owner, sib, 0.0, 0.0)
		if not pl.has("why"):
			out.hold = maxf(float(out.hold), float(pl.x_leave) + Space.E_M + PULL_SPARE_M)
	return out


## The lanes beside the one under the body's middle (traffic_habits.gd siblings) that the lane system has.
func beside(owner: Variant) -> PackedStringArray:
	var out := PackedStringArray()
	var b: Dictionary = sp.bodies.get(owner, {})
	if b.is_empty():
		return out
	var k := _index(b, float(b.u))
	for sib: String in Habits.siblings(str(b.route[k])):
		var Q: Dictionary = lanes.piece(sib)
		if not Q.is_empty() and str(Q.get("kind", "")) == "lane":
			out.append(sib)
	return out


# ---- geometry -----------------------------------------------------------------------------------------------------


static func _index(r: Dictionary, u: float) -> int:
	var off: PackedFloat32Array = r.off
	var k := 0
	while k < (r.route as PackedStringArray).size() - 1 and u >= off[k + 1]:
		k += 1
	return k


## [point, flat direction] of the line of route record r at route metres u.
func _frame(r: Dictionary, u: float) -> Array:
	var k := _index(r, u)
	var P: Dictionary = lanes.piece(str(r.route[k]))
	var f: Array = TG.frame(P, clampf(u - (r.off as PackedFloat32Array)[k], 0.0, float(P.length)), 0.0, false)
	var d: Vector3 = f[1]
	return [f[0], Vector3(d.x, 0.0, d.z).normalized()]


## The drawn box (plan corners, Vector2 x, z) of a body of half length hl and half width hw whose path point is at route
## metres u of route record r, lat left of its line and turned yaw: traffic_habits.gd pose (about its rear axle).
func corners(r: Dictionary, u: float, lat: float, yaw: float, hl: float, hw: float) -> PackedVector2Array:
	var f := _frame(r, u)
	var dir: Vector3 = f[1]
	var left := Vector3(dir.z, 0.0, -dir.x)
	var pos: Vector3 = (f[0] as Vector3) + left * lat
	var look := dir if absf(yaw) < 1e-5 else dir.rotated(Vector3.UP, yaw)
	var dp := pos + (look - dir) * hl * Habits.PIVOT_K
	var hv := Vector3(look.z, 0.0, -look.x)
	var out := PackedVector2Array()
	for c: Vector3 in [dp + look * hl + hv * hw, dp + look * hl - hv * hw, dp - look * hl - hv * hw, dp - look * hl + hv * hw]:
		out.append(Vector2(c.x, c.z))
	return out


## The metres driven until the drawn box on the curve of plan pl is out of the corridor of every piece of the body's old
## route (b), and stays out: the first sample after the last one inside, the curve's length at most.
func _leave(b: Dictionary, pl: Dictionary, hl: float, hw: float) -> float:
	var cv: Dictionary = pl.cv
	var cl := float(cv.cl)
	var x := cl
	while x >= 0.0:
		var ly := lat_yaw(cv, x)
		var inside := false
		for q: Vector2 in corners(pl.nb, float(pl.u) + x, ly.x, ly.y, hl, hw):
			for pid in b.route:
				var P: Dictionary = lanes.piece(pid)
				if Space.gap(P, 0.0, float(P.length), q) >= 0.0:
					inside = true
					break
			if inside:
				break
		if inside:
			return minf(cl, x + STEP_M)
		x -= STEP_M
	return 0.0


## The drawn boxes of the body along the whole change of plan pl: every STEP_M from where it is to the new lane's claim.
func _sweep(pl: Dictionary, hl: float, hw: float) -> Array:
	var out := []
	var cv: Dictionary = pl.cv
	var end := float(cv.cl) + Space.E_M + GAP_M
	var x := 0.0
	while true:
		var ly := lat_yaw(cv, x)
		out.append(corners(pl.nb, float(pl.u) + x, ly.x, ly.y, hl, hw))
		if x >= end:
			break
		x = minf(end, x + STEP_M)
	return out


## The stretches [piece, s0, s1, 0] of pieces other than the body's old route (b) and its new one whose corridor the
## swept box of the curve (the sweep's boxes up to the curve's end) reaches, at one level with the body, each widened
## by E_M and STEP_M: the far lane a long body's nose swings over (a bus on a 14 m curve reaches 2 m past the new lane's corridor).
func _wide(b: Dictionary, pl: Dictionary, sweep: Array) -> Array:
	var own := PackedStringArray(b.route) + PackedStringArray((pl.nb as Dictionary).route)
	var y := float((_frame(pl.nb, float(pl.u))[0] as Vector3).y)
	var reach := float(b.hl) + float(b.hw) + Conf.MAX_C
	var found := {}
	var n := mini(sweep.size(), int(ceil(float((pl.cv as Dictionary).cl) / STEP_M)) + 1)
	for i in n:
		var box: PackedVector2Array = sweep[i]
		var mid := 0.25 * (box[0] + box[1] + box[2] + box[3])
		for pid in lanes.near(mid.x, mid.y, reach):
			if own.has(pid):
				continue
			var P: Dictionary = lanes.piece(pid)
			for q: Vector2 in box:
				if Space.gap(P, 0.0, float(P.length), q) < 0.0:
					continue
				var c := Space.project(P, Vector3(q.x, y, q.y))
				if absf(float(c.y) - y) >= Conf.LEVEL_M:
					continue
				var w: Vector2 = found.get(pid, Vector2(INF, -INF))
				found[pid] = Vector2(minf(w.x, float(c.s)), maxf(w.y, float(c.s)))
	var out := []
	for pid: String in found:
		var w: Vector2 = found[pid]
		# a corner moves up to STEP_M between two samples of the sweep
		var g := Space.E_M + STEP_M
		out.append([pid, maxf(0.0, w.x - g), minf(float(lanes.piece(pid).length), w.y + g), 0])
	return out


## The plan box of foreign span s_ ([s0, s1, owner, kind, l0, l1, v]) on piece P grown by PASS_M on every side.
static func _box_of(P: Dictionary, s_: Array) -> PackedVector2Array:
	var g := Space.PASS_M
	var out := PackedVector2Array()
	for w: Vector2 in [Vector2(s_[0] - g, s_[4] - g), Vector2(s_[1] + g, s_[4] - g), Vector2(s_[1] + g, s_[5] + g), Vector2(s_[0] - g, s_[5] + g)]:
		var f: Array = TG.frame(P, clampf(w.x, 0.0, float(P.length)), 0.0, false)
		var d: Vector3 = f[1]
		d = Vector3(d.x, 0.0, d.z).normalized()
		var at: Vector3 = (f[0] as Vector3) + d * (w.x - clampf(w.x, 0.0, float(P.length))) + Vector3(d.z, 0.0, -d.x) * w.y
		out.append(Vector2(at.x, at.z))
	return out


## True when no box of the sweep meets the grown foreign box.
static func _clears(sweep: Array, box: PackedVector2Array) -> bool:
	for poly: PackedVector2Array in sweep:
		if not Geometry2D.intersect_polygons(poly, box).is_empty():
			return false
	return true
