## (P2-1016) The live ring's swept band of a long body: where a bus (half length Live.LONG_HL or more) will stand over
## the next metres of its route, by its chord (traffic_live.gd chord: on a kink of its lane its sides swing out), and
## the room another body has before its own footprint, driven on along its heading, comes into that band.
## Why: on the frame Ring Road (traffic_ring_frame) an e-rickshaw on junction path f:jf4963.7:0 gave way to a bus
## beside it and stood 0.3 m clear of the bus's side; the bus's lane then jogs 2 m sideways over three short pieces
## (jf4962.1, s1578.3, s1579.3) and its body swept 0.29 m into the standing e-rickshaw. The footprint scan sees only
## where the bus is; this sees where it goes, so a body giving way to a bus stops outside its sweep, not inside it.
## A body the band already covers where it stands is the bus's own to stop for (it is ahead of the bus in its way),
## so it is not held here. The band reaches only as far as the bus's own room (a.free), so a bus that waits claims no
## more road than it has.
extends RefCounted

const TG := preload("res://ai/traffic_geo.gd")
const Live := preload("res://ai/traffic_live.gd")

## The band reaches this far ahead of the bus's middle at most, metres (and never past its own room).
const AHEAD_M := 16.0
## The band is sampled every this many metres of the bus's route...
const STEP_M := 1.5
## ...and sampled again once the bus has gone this far since (each bus keeps its band in a.swb), metres.
const STALE_M := 0.75
## Another body's footprint is driven on in steps of this many metres...
const PROBE_STEP_M := 1.0
## ...up to this far (or its speed for 2 s plus 4 m, if less), metres.
const PROBE_M := 12.0
## Room kept between a body and the band, metres (each box grows by half).
const CLEAR_M := 0.2
## Only bodies heading within about 60 degrees of the bus's way are held (merging and side by side, not crossing:
## a crossing is the footprint scan's crossing rule).
const SAME_WAY := 0.5
## Only buses whose middle is this near (plus both half lengths and the probe) are looked at, metres.
const NEAR_M := 14.0

static var _stamp := -2
static var _longs: Array[int] = []


## The bumper room agent a (index i) has before its footprint comes into a long body's swept band, as the traffic's
## a.free counts it (the gap the move keeps, GAP_M, included). INF when no band is in its way.
static func room(t: Node, a: Dictionary, i: int) -> float:
	if bool(a.get("far", false)) or not bool(a.get("vis", false)):
		return INF
	var agents: Array = t.agents
	var ah: Vector3 = a.get("hd", a.f)
	var ap: Vector3 = a.get("dp", a.p)
	var reach := minf(PROBE_M, float(a.get("speed", 0.0)) * 2.0 + 4.0)
	var best := INF
	a["sb"] = -1
	for j: int in _long_ones(t):
		var b: Dictionary = agents[j]
		if j == i:
			continue
		var bp: Vector3 = b.get("dp", b.p)
		var near := NEAR_M + float(b.hl) + float(a.hl) + reach
		if absf(bp.y - ap.y) > 3.0 or Vector2(bp.x - ap.x, bp.z - ap.z).length_squared() > near * near:
			continue
		if ah.dot(b.get("hd", b.f)) < SAME_WAY:
			continue
		var band := _band(t, b, float(b.get("free", INF)))
		if band.is_empty() or _hits(_box(a, ap, ah, 0.0), band):
			continue
		var r := PROBE_STEP_M
		while r <= reach and r < best:
			if _hits(_box(a, ap, ah, r), band):
				best = r - PROBE_STEP_M
				a["sb"] = int(b.get("id", -1))
				break
			r += PROBE_STEP_M
	return INF if is_inf(best) else best + Live.GAP_M


## The bumper room long body a (index i, moving in its own lane) has before its swept band, out to `room_m` (its room
## from everything else, a.free's way), meets the footprint of another agent that does not touch it yet: the second
## guard, for a body that stood still where the bus's band later reached (one ahead of the bus by more than the band).
## Vehicles nobody drives and the player are left to the footprint scan and the moving over round them (P2-629). INF
## when a is not long, moves over or meets nothing.
static func own(t: Node, a: Dictionary, i: int, room_m: float) -> float:
	if float(a.hl) < Live.LONG_HL or bool(a.get("far", false)) or str(a.get("from", "")) != "" or a.has("edge"):
		return INF
	var ap: Vector3 = a.get("dp", a.p)
	var me := _box(a, ap, a.get("hd", a.f), 0.0)
	var others := []
	var agents: Array = t.agents
	var near := AHEAD_M + float(a.hl) * 2.0 + 4.0
	for j in agents.size():
		var b: Dictionary = agents[j]
		if j == i or b.has("dead") or not bool(b.get("vis", false)):
			continue
		var bp: Vector3 = b.get("dp", b.p)
		if absf(bp.y - ap.y) > 3.0 or Vector2(bp.x - ap.x, bp.z - ap.z).length_squared() > near * near:
			continue
		var box := {"p": bp, "f": b.get("hd", b.f), "hl": float(b.hl) - CLEAR_M * 0.5, "hw": float(b.hw) - CLEAR_M * 0.5, "id": int(b.get("id", -1))}
		if TG.box_overlap(me, box, 0.0) <= 0.0:
			others.append(box)
	if others.is_empty():
		return INF
	var band := _band(t, a, room_m)
	for k in band.size():
		for box: Dictionary in others:
			if TG.box_overlap(band[k], box, 0.0) > 0.0:
				a["ob"] = int(box.id)
				return STEP_M * float(k) + Live.GAP_M
	return INF


## The indices of the long agents (drawn, on a piece), found once a tick.
static func _long_ones(t: Node) -> Array[int]:
	var audit: Variant = t.get("audit")
	var stamp := int((audit as Dictionary).get("ticks", -1)) if audit is Dictionary else -1
	if stamp == _stamp and stamp >= 0:
		return _longs
	_stamp = stamp
	_longs = []
	var agents: Array = t.agents
	for j in agents.size():
		var b: Dictionary = agents[j]
		if float(b.hl) >= Live.LONG_HL and not b.has("dead") and bool(b.get("vis", false)) and str(b.piece) != "":
			_longs.append(j)
	return _longs


## The footprints of long body b over the next metres of its route, as far as `room_m` (a.free's way) allows: the
## first of its band (every STEP_M out to AHEAD_M, kept in b.swb until it moves STALE_M or changes piece or route).
static func _band(t: Node, b: Dictionary, room_m: float) -> Array:
	var c: Dictionary = b.get("swb", {})
	if c.is_empty() or str(c.piece) != str(b.piece) or str(c.nxt) != str(b.get("nxt", "")) or absf(float(c.s) - float(b.s)) > STALE_M:
		c = {"piece": str(b.piece), "nxt": str(b.get("nxt", "")), "s": float(b.s), "boxes": _boxes(t, b, AHEAD_M)}
		b["swb"] = c
	var n := int(floorf(clampf(room_m - Live.GAP_M, 0.0, AHEAD_M) / STEP_M + 1e-3))
	var boxes: Array = c.boxes
	return boxes if n >= boxes.size() else boxes.slice(0, n)


## Long body b's footprints every STEP_M from STEP_M to `ahead` metres on along its route, grown by CLEAR_M / 2.
static func _boxes(t: Node, b: Dictionary, ahead: float) -> Array:
	var out := []
	var d := STEP_M
	while d <= ahead + 1e-3:
		var fr := ahead_of(t, b, d)
		if not fr.is_empty():
			var f: Vector3 = fr[1]
			f.y = 0.0
			if f.length_squared() > 1e-6:
				f = f.normalized()
				out.append(_box(b, (fr[0] as Vector3) + Vector3(f.z, 0.0, -f.x) * float(b.get("lat", 0.0)), f, 0.0))
		d += STEP_M
	return out


## [middle, direction] of long body b d metres on along its route: its chord there (traffic_live.gd chord walks on
## through its chosen next piece, else the straightest). [] when its piece is not loaded.
static func ahead_of(t: Node, b: Dictionary, d: float) -> Array:
	var p: Dictionary = t.lanes.piece(str(b.piece))
	if p.is_empty():
		return []
	return Live.chord(t, {"s": float(b.s) + d, "hl": b.hl, "hw": b.hw, "pv": b.get("pv", ""), "nxt": b.get("nxt", "")}, p)


static func _box(a: Dictionary, at: Vector3, f: Vector3, r: float) -> Dictionary:
	var g := CLEAR_M * 0.5
	return {"p": at + f * r, "f": f, "hl": float(a.hl) + g, "hw": float(a.hw) + g}


static func _hits(box: Dictionary, band: Array) -> bool:
	for b: Dictionary in band:
		if TG.box_overlap(box, b, 0.0) > 0.0:
			return true
	return false
