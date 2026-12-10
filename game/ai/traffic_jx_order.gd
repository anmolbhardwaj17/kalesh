## (P2-1135, harness/design/TRAFFIC_FOUNDATION.md 3.5) The serve order of a junction on the space ledger by road class
## (traffic_junction.gd serve): the rank of an approach lane from its road class and the lanes the same way beside it,
## a request's place in the order (the top rank once it has waited the junction's cap_s), the sort, and the per
## approach counts (debug traffic('junctions')). Pure: J is the junction (traffic_junction.gd), its state stays there.
extends RefCounted

## The rank of a road class (OSM highway; a `_link` ranks as its road less half a class). An unknown class: 0.
const RANK := {"motorway": 8, "trunk": 7, "primary": 6, "secondary": 5, "tertiary": 4, "unclassified": 3, "residential": 2,
	"living_street": 1, "service": 1}
## Lanes the same way beside an approach's end: within this of it across, heading within LANE_DEG.
const LANE_M := 12.0
const LANE_DEG := 30.0


## (P2-1135) The rank of approach lane `approach` (cached; forget() clears it): its road class's (RANK, or rank_by)
## times ten plus the lanes the same way beside its end (1 to 9, ties by lane count); a `_link` five under its road's.
## 0 for no approach (a body put down on its path).
static func rank_of(J: RefCounted, approach: String) -> int:
	if approach == "":
		return 0
	if J._rk.has(approach):
		return int(J._rk[approach].rank)
	var X: Dictionary = J.lanes.piece(approach)
	var cls := str(X.get("cls", ""))
	var base := cls.trim_suffix("_link")
	var r := int(J.rank_by.get(base, RANK.get(base, 0))) * 10 - (5 if base != cls else 0)
	var n := lanes_beside(J.lanes, approach)
	J._rk[approach] = {"rank": r + n, "cls": cls, "lanes": n}
	return r + n


## (P2-1135) The lanes going piece pid's way on its road, itself included, 1 to 9: on a baked strip ("f:s1842.1:0")
## the lanes of the same strip and part ("f:s1842.<k>:0") heading within LANE_DEG of pid at a point 2 m short of its
## end (its middle when shorter than 4 m); on a piece of another name the lane pieces (not paths, not linked to pid) of
## its road class abreast of that point (within LANE_M across, under 2 m along) heading so.
static func lanes_beside(lanes: RefCounted, pid: String) -> int:
	var X: Dictionary = lanes.piece(pid)
	var pts: PackedVector3Array = X.get("pts", PackedVector3Array())
	if pts.size() < 2:
		return 1
	var len_m := float(X.get("length", 0.0))
	var c := _point_at(pts, maxf(len_m - 2.0, 0.5 * len_m))
	var at: Dictionary = lanes.closest_on(pid, c.x, c.y, c.z)
	if at.is_empty():
		return 1
	var dir := Vector2(sin(float(at.heading)), -cos(float(at.heading)))
	var n := 1
	var colon := pid.rfind(":")
	var dot := pid.rfind(".", colon)
	if colon > 0 and dot > 0 and pid.substr(dot + 1, colon - dot - 1).is_valid_int():
		for k in range(1, 10):
			var q := "%s.%d%s" % [pid.substr(0, dot), k, pid.substr(colon)]
			var m: Dictionary = {} if q == pid else lanes.closest_on(q, c.x, c.y, c.z)
			if not m.is_empty() and absf(wrapf(float(m.heading) - float(at.heading), -PI, PI)) <= deg_to_rad(LANE_DEG):
				n += 1
		return clampi(n, 1, 9)
	for q: String in lanes.near(c.x, c.z, LANE_M):
		var Q: Dictionary = lanes.piece(q)
		if q == pid or str(Q.get("kind", "")) == "path" or str(Q.get("cls", "")) != str(X.get("cls", "")) \
				or q in (X.get("next", []) as Array) or q in (X.get("back", []) as Array):
			continue
		var m: Dictionary = lanes.closest_on(q, c.x, c.y, c.z, 4.0)
		if m.is_empty() or float(m.d) > LANE_M or absf(Vector2(m.pos.x - c.x, m.pos.z - c.z).dot(dir)) > 2.0:
			continue
		if absf(wrapf(float(m.heading) - float(at.heading), -PI, PI)) <= deg_to_rad(LANE_DEG):
			n += 1
	return clampi(n, 1, 9)


static func _point_at(pts: PackedVector3Array, s: float) -> Vector3:
	var run := 0.0
	for i in pts.size() - 1:
		var seg := pts[i].distance_to(pts[i + 1])
		if run + seg >= s and seg > 1e-6:
			return pts[i].lerp(pts[i + 1], (s - run) / seg)
		run += seg
	return pts[pts.size() - 1]


## (P2-1135) A request's place in the serve order of junction c: its approach's rank, the top rank waiting there (at
## the last serve) once it has waited cap_s since `t`.
static func eff_of(J: RefCounted, c: String, approach: String, t: float) -> int:
	var r := rank_of(J, approach)
	if float(J.now) - t >= float(J.cap_s):
		return maxi(r, int(J._top.get(c, r)))
	return r


## (P2-1135) Counts a request's ask or grant on its approach (summary()).
static func count(J: RefCounted, q: Dictionary, what: String) -> void:
	var a := str(q.approach)
	var ap: Dictionary = J.ap
	if not ap.has(a):
		ap[a] = {"cluster": str(q.cluster), "rank": rank_of(J, a), "asks": 0, "grants": 0, "maxWait": 0.0, "waitSum": 0.0, "paths": {}}
	var e: Dictionary = ap[a]
	e[what] = int(e[what]) + 1
	(e.paths as Dictionary)[str(q.path)] = true
	if what == "grants":
		var w := float(J.now) - float(q.t)
		e.maxWait = maxf(float(e.maxWait), w)
		e.waitSum = float(e.waitSum) + w


## (P2-1135) Per approach that asked: {approach, cluster, rank, cls, lanes, asks, grants, maxWait (granted, s), waiting
## (its requests waiting now), longestNow (the oldest of them, s), paths}. With `prefixes` only the approaches whose
## cluster or a path starts with one of them.
static func summary(J: RefCounted, prefixes: Array = []) -> Array:
	var waiting := {}
	for o: Variant in J.reqs:
		var a := str(J.reqs[o].approach)
		var w: Array = waiting.get(a, [0, 0.0])
		waiting[a] = [int(w[0]) + 1, maxf(float(w[1]), float(J.now) - float(J.reqs[o].t))]
	var out := []
	for a: String in J.ap:
		var e: Dictionary = J.ap[a]
		var ps: Array = (e.paths as Dictionary).keys()
		if not prefixes.is_empty():
			var hit := false
			for p: String in prefixes:
				hit = hit or str(e.cluster).begins_with(p) or ps.any(func(x: String) -> bool: return x.begins_with(p))
			if not hit:
				continue
		var rk: Dictionary = J._rk.get(a, {})
		var w: Array = waiting.get(a, [0, 0.0])
		out.append({"approach": a, "cluster": e.cluster, "rank": e.rank, "cls": rk.get("cls", ""), "lanes": rk.get("lanes", 0),
			"asks": e.asks, "grants": e.grants, "maxWait": snappedf(float(e.maxWait), 0.1), "waiting": w[0],
			"longestNow": snappedf(float(w[1]), 0.1), "paths": ps})
	return out


## serve()'s sort of junction J's requests: the higher place (eff) first, then the earlier ask, then the lower id.
static func before(a: Variant, b: Variant, J: RefCounted) -> bool:
	var ea := int(J._eff.get(a, 0))
	var eb := int(J._eff.get(b, 0))
	if ea != eb:
		return ea > eb
	var ta := float(J.reqs[a].t)
	var tb := float(J.reqs[b].t)
	if ta != tb:
		return ta < tb
	if typeof(a) == TYPE_INT and typeof(b) == TYPE_INT:
		return int(a) < int(b)
	return str(a) < str(b)
