## (P2-1135, harness/design/TRAFFIC_FOUNDATION.md 3.5) The ring's density near a saturated junction: a junction cluster
## of the space ring that is asked more than it grants (its asks a minute over its grants a minute times `ratio`, over
## the last win_s), or whose oldest waiting request has waited wait_s, is saturated; while it is (and hold_s after), the
## ring puts no new body (but `keep` of them) on the lanes within up_m upstream of its approaches. The bodies already on
## the road go on: what the player sees is a slightly thinner stream near a saturated junction, never an empty road.
## Why: the frame pair f:jf4962/63 grants about 9 a minute in any order against 13.5 asks (P2-1135 attempt 1), so any
## serve order stands a queue over 20 s; only fewer arrivals shorten it. Pure but for update() and holds(), which keep
## their state in the ring's ls.dense. Numbers: ring.json junction.density.
extends RefCounted

## The defaults of ring.json junction.density.
const DEF := {"win_s": 60.0, "ratio": 1.1, "min_asks": 4, "wait_s": 12.0, "hold_s": 20.0, "up_m": 160.0, "keep": 0.0}
## The upstream walk stops after this many pieces a cluster.
const MAX_PIECES := 600


## ring.json junction.density over DEF.
static func conf(c: Dictionary) -> Dictionary:
	var d: Dictionary = DEF.duplicate()
	var jc: Variant = c.get("junction", {})
	if jc is Dictionary and (jc as Dictionary).get("density") is Dictionary:
		d.merge(jc.density, true)
	return d


## The problems of a ring.json junction.density (empty when it is fine or absent).
static func problems(c: Dictionary) -> Array[String]:
	var out: Array[String] = []
	var jc: Variant = c.get("junction", {})
	if not (jc is Dictionary) or not (jc as Dictionary).has("density"):
		return out
	var d: Variant = jc.density
	if not (d is Dictionary):
		out.append("junction.density is not an object")
		return out
	for k: String in DEF:
		var v: Variant = (d as Dictionary).get(k, DEF[k])
		if not (v is float or v is int) or float(v) < 0.0:
			out.append("junction.density.%s is not a number 0 or more" % k)
	if float((d as Dictionary).get("keep", 0.0)) > 1.0:
		out.append("junction.density.keep is over 1")
	return out


## The times in `ts` at or after `from` (they are in order).
static func since(ts: PackedFloat32Array, from: float) -> PackedFloat32Array:
	var i := 0
	while i < ts.size() and ts[i] < from:
		i += 1
	return ts.slice(i)


## True when a cluster with `asks` and `grants` in the window and its oldest waiting request `oldest` s old is
## saturated: asks over grants times ratio (at least min_asks of them), or the oldest has waited wait_s.
static func saturated(asks: int, grants: int, oldest: float, d: Dictionary) -> bool:
	if oldest >= float(d.wait_s):
		return true
	return asks >= int(d.min_asks) and float(asks) > float(grants) * float(d.ratio)


## The lane pieces within up_m upstream of `approaches` (the lanes before a cluster's paths), through the pieces before
## them (`back`), paths of other junctions included: piece id -> metres from the junction line to the piece's end.
static func upstream(lanes: RefCounted, approaches: Array, up_m: float) -> Dictionary:
	var out := {}
	var open: Array = []
	for a: String in approaches:
		if a != "" and not lanes.piece(a).is_empty():
			out[a] = 0.0
			open.append(a)
	while not open.is_empty() and out.size() < MAX_PIECES:
		var p: String = open.pop_front()
		var P: Dictionary = lanes.piece(p)
		var at := float(out[p]) + float(P.get("length", 0.0))
		if at >= up_m:
			continue
		for q: Variant in P.get("back", []):
			var Q: Dictionary = lanes.piece(str(q))
			if Q.is_empty() or (out.has(str(q)) and float(out[str(q)]) <= at):
				continue
			out[str(q)] = at
			open.append(str(q))
	return out


## Each ring refresh (traffic_space_ring.gd after): the window's asks and grants of every cluster of junction J, which
## are saturated, and the pieces upstream of those held back (ls.dense: {pieces: id -> cluster, clusters: c -> {asks,
## grants, asksPerMin, grantsPerMin, oldest, until, held, pieces}, held, refused}).
static func update(J: RefCounted, lanes: RefCounted, ls: Dictionary, now: float, d: Dictionary) -> void:
	if not ls.has("dense"):
		ls["dense"] = {"pieces": {}, "clusters": {}, "held": 0, "up": {}}
	var D: Dictionary = ls.dense
	var win := float(d.win_s)
	var span := maxf(1.0, minf(win, now))
	var oldest := {}
	for o: Variant in J.reqs:
		var q: Dictionary = J.reqs[o]
		var c := str(q.cluster)
		oldest[c] = maxf(float(oldest.get(c, 0.0)), now - float(q.t))
	var aps := {}
	for a: String in J.ap:
		var c := str(J.ap[a].cluster)
		if not aps.has(c):
			aps[c] = []
		(aps[c] as Array).append(a)
	var cl: Dictionary = D.clusters
	var pieces := {}
	for c: String in J.times:
		var T: Dictionary = J.times[c]
		T.asks = since(T.asks, now - win)
		T.grants = since(T.grants, now - win)
		var na := (T.asks as PackedFloat32Array).size()
		var ng := (T.grants as PackedFloat32Array).size()
		var e: Dictionary = cl.get(c, {"until": -INF, "held": 0, "pieces": 0})
		e.asks = na
		e.grants = ng
		e.asksPerMin = snappedf(na * 60.0 / span, 0.1)
		e.grantsPerMin = snappedf(ng * 60.0 / span, 0.1)
		e.oldest = snappedf(float(oldest.get(c, 0.0)), 0.1)
		if saturated(na, ng, float(oldest.get(c, 0.0)), d):
			e.until = now + float(d.hold_s)
		cl[c] = e
		if float(e.until) < now:
			e.pieces = 0
			continue
		var ap: Array = aps.get(c, [])
		ap.sort()
		var key := ",".join(PackedStringArray(ap))
		var up: Dictionary = D.up.get(c, {})
		if str(up.get("key", "")) != key:
			up = {"key": key, "ids": upstream(lanes, ap, float(d.up_m))}
			D.up[c] = up
		e.pieces = (up.ids as Dictionary).size()
		for id: String in up.ids:
			pieces[id] = c
	D.pieces = pieces


## The spawn's check (traffic_spawn.gd): true when the ring holds back a new body on piece `pid` (upstream of a saturated
## cluster), but `keep` of the draws `r` (in [0, 1)) pass; counted on the cluster and in all.
static func holds(ls: Dictionary, pid: String, r: float, keep: float) -> bool:
	var D: Dictionary = ls.get("dense", {})
	if D.is_empty() or not (D.pieces as Dictionary).has(pid):
		return false
	if fposmod(r * 9973.0, 1.0) < keep:
		return false
	var c := str(D.pieces[pid])
	D.held = int(D.held) + 1
	var e: Dictionary = (D.clusters as Dictionary).get(c, {})
	if not e.is_empty():
		e.held = int(e.held) + 1
	return true


## The clusters saturated now and those that ever held a body back: [{cluster, asks, grants, asksPerMin, grantsPerMin,
## oldest, on, held, pieces}]; with `prefixes` only clusters starting with one of them.
static func summary(ls: Dictionary, now: float, prefixes: Array = []) -> Array:
	var D: Dictionary = ls.get("dense", {})
	var out := []
	for c: String in D.get("clusters", {}):
		var e: Dictionary = D.clusters[c]
		var on := float(e.until) >= now
		if not on and int(e.held) == 0:
			continue
		if not prefixes.is_empty() and not prefixes.any(func(p: String) -> bool: return c.begins_with(p)):
			continue
		out.append({"cluster": c, "asks": e.asks, "grants": e.grants, "asksPerMin": e.asksPerMin, "grantsPerMin": e.grantsPerMin,
			"oldest": e.oldest, "on": on, "held": e.held, "pieces": e.pieces})
	return out
