## (P2-1135, harness/design/TRAFFIC_FOUNDATION.md 3.5) The serve order of a junction on the space ledger by road class
## (traffic_junction.gd serve): the rank of an approach lane from its road class (class only),
## a request's place in the order (the top rank once it has waited the junction's cap_s), the sort, and the per
## approach counts (debug traffic('junctions')). Pure: J is the junction (traffic_junction.gd), its state stays there.
extends RefCounted

## The rank of a road class (OSM highway; a `_link` ranks as its road less half a class). An unknown class: 0.
const RANK := {"motorway": 8, "trunk": 7, "primary": 6, "secondary": 5, "tertiary": 4, "unclassified": 3, "residential": 2,
	"living_street": 1, "service": 1}


## (P2-1135) The rank of approach lane `approach` (cached; forget() clears it): its road class's (RANK, or rank_by)
## times ten, a `_link` five under its road's. Class only: approaches of one class rank equal and stay in plain time
## order (attempt 1 broke ties by lane count, and at the frame f:jf4962/63, all trunk, that stood a body 44.5 s against
## 23.7 s first come first served). 0 for no approach (a body put down on its path).
static func rank_of(J: RefCounted, approach: String) -> int:
	if approach == "":
		return 0
	if J._rk.has(approach):
		return int(J._rk[approach].rank)
	var X: Dictionary = J.lanes.piece(approach)
	var cls := str(X.get("cls", ""))
	var base := cls.trim_suffix("_link")
	var r := int(J.rank_by.get(base, RANK.get(base, 0))) * 10 - (5 if base != cls else 0)
	J._rk[approach] = {"rank": r, "cls": cls}
	return r


## (P2-1135) A request's place in the serve order of junction c: its approach's rank, the top rank waiting there (at
## the last serve) once it has waited cap_s since `t`.
static func eff_of(J: RefCounted, c: String, approach: String, t: float) -> int:
	var r := rank_of(J, approach)
	if float(J.now) - t >= float(J.cap_s):
		return maxi(r, int(J._top.get(c, r)))
	return r


## (P2-1135) Counts a request's ask or grant on its approach (summary()); t0 is the approach's first ask. (P2-1140) Also
## `platoon` (a grant behind a moving leader), and each count per path (byPath: the first path of the request).
static func count(J: RefCounted, q: Dictionary, what: String) -> void:
	var a := str(q.approach)
	var ap: Dictionary = J.ap
	if not ap.has(a):
		ap[a] = {"cluster": str(q.cluster), "rank": rank_of(J, a), "asks": 0, "grants": 0, "platoon": 0, "maxWait": 0.0, "waitSum": 0.0, "paths": {}, "t0": float(J.now)}
	var e: Dictionary = ap[a]
	e[what] = int(e[what]) + 1
	var pc: Dictionary = (e.paths as Dictionary).get(str(q.path), {"asks": 0, "grants": 0, "platoon": 0, "maxWait": 0.0})
	pc[what] = int(pc[what]) + 1
	(e.paths as Dictionary)[str(q.path)] = pc
	if what == "grants":
		var w := float(J.now) - float(q.t)
		e.maxWait = maxf(float(e.maxWait), w)
		e.waitSum = float(e.waitSum) + w
		pc.maxWait = maxf(float(pc.maxWait), w)


## (P2-1135) Per approach that asked: {approach, cluster, rank, cls, asks, grants, asksPerMin and grantsPerMin (since
## its first ask, at least a minute), platoon and platoonPerMin (P2-1140: grants behind a moving leader), byPath (path ->
## {asks, grants, platoon, maxWait}, P2-1140), maxWait (granted, s), waiting
## (its requests waiting now), longestNow (the oldest of them, s), oldestWhy and oldestBy (what refused it at the last
## serve: order, exit, gate or the ledger's L, C, foreign, and the owner in its way), paths}. With `prefixes` only the
## approaches whose
## cluster or a path starts with one of them.
static func summary(J: RefCounted, prefixes: Array = []) -> Array:
	var waiting := {}
	for o: Variant in J.reqs:
		var a := str(J.reqs[o].approach)
		var w: Array = waiting.get(a, [0, -1.0, "", ""])
		var age := float(J.now) - float(J.reqs[o].t)
		var q: Dictionary = J.reqs[o]
		waiting[a] = [int(w[0]) + 1, maxf(float(w[1]), age), str(q.why) if age > float(w[1]) else w[2], str(q.by) if age > float(w[1]) else w[3]]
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
		var w: Array = waiting.get(a, [0, 0.0, "", ""])
		var span := maxf(60.0, float(J.now) - float(e.get("t0", J.now)))
		out.append({"approach": a, "cluster": e.cluster, "rank": e.rank, "cls": rk.get("cls", ""),
			"asks": e.asks, "grants": e.grants, "asksPerMin": snappedf(float(e.asks) * 60.0 / span, 0.1),
			"grantsPerMin": snappedf(float(e.grants) * 60.0 / span, 0.1), "platoon": e.get("platoon", 0),
			"platoonPerMin": snappedf(float(e.get("platoon", 0)) * 60.0 / span, 0.1), "byPath": (e.paths as Dictionary).duplicate(true),
			"span": snappedf(span, 0.1), "maxWait": snappedf(float(e.maxWait), 0.1), "waiting": w[0],
			"longestNow": snappedf(maxf(0.0, float(w[1])), 0.1), "oldestWhy": w[2], "oldestBy": w[3], "paths": ps})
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


## (P2-1137) When body `owner` asked for its junction path and when it was granted, s of sim: {askedAt, grantedAt}.
## A body holding a reservation reads both (the hold record's ask and grant); one still waiting reads its request's ask
## and grantedAt -1; one with neither reads -1 and -1. The debug traffic('junctions') byInfo prints these two, never
## a single time a reader could take for the other (P2-1136: heldAt was the ask time, read as the grant).
static func times(J: RefCounted, owner: Variant) -> Dictionary:
	var h: Dictionary = (J.held as Dictionary).get(owner, {})
	if not h.is_empty():
		return {"askedAt": snappedf(float(h.ask), 0.01), "grantedAt": snappedf(float(h.grant), 0.01)}
	var q: Dictionary = (J.reqs as Dictionary).get(owner, {})
	return {"askedAt": snappedf(float(q.t), 0.01) if not q.is_empty() else -1.0, "grantedAt": -1.0}


## (P2-1139) How long body `owner` has waited on its open junction request at time `at`, s: `at` less the request's ask
## time (J.reqs t: kept while the body creeps, and when a closed gate takes its reservation back it asks again in its
## old place), 0 when it has none (it waits at no line, or holds its reservation). The stand (a.wait) goes back to 0 at
## every creep, so it undercounts a queue (body 90 queued 58 s at f:jf4962/63 and its wait never read over 15.3 s);
## this does not.
static func req_age(J: RefCounted, owner: Variant, at: float) -> float:
	var q: Dictionary = (J.reqs as Dictionary).get(owner, {})
	return 0.0 if q.is_empty() else maxf(0.0, at - float(q.t))
