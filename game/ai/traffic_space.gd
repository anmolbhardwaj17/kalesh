## (P2-1106, harness/design/TRAFFIC_FOUNDATION.md 3.2, 3.4 and 3.6) The space ledger of the traffic: who owns which
## stretch of road. Per (piece, file) an ordered array of spans [s0, s1, owner, kind, l0, l1, v] (kind BODY, CLAIM or
## FOREIGN; l0, l1 the side extent and v the speed of a foreign body, 0 for ours). A body owns its body span
## [s - hl - E_M, s + hl + E_M] on every piece of its route that span reaches (behind, on, ahead) plus a claim ahead.
## claim() is all or nothing: granted only when invariant L (on one piece no two owners' spans intersect) and invariant
## C (no two owners in the two stretches of one conflict pair of traffic_conflicts.gd) hold; a refusal names the owner
## in the way. move() shifts a body inside what it owns (so it never needs a check), release() gives back what its rear
## has passed, room() is the way ahead to the first span it does not own and who owns it. Foreign bodies (the player,
## vehicles nobody drives, the chaser) are projected each step as foreign spans with their side extent and speed; an
## agent may claim over one only when the lane leaves room for its width and PASS_M beside it (the claim then names the
## lat to hold). The pose bound: lat_room and yaw_room keep a drawn box inside the corridors of the spans it owns.
## One file per lane now; the key is (piece, file) so a wide lane can hold two later. Pure: the traffic does not call it
## yet. Reads the lane system (piece, near) and the conflict table kept on the pieces; changes neither.
## (P2-1107) The same-way follow: on a shallow pair (two lines that meet the same way under about 30 degrees, Conf.SIDE_C:
## a shallow cut, a merge, a diverge) invariant C compares spans by position along the pair (both mapped onto the axis
## between their headings): two owners may both be in its stretches when their mapped spans keep the pair's margin
## apart, so a body follows a same-way leader through a shallow cut as along one lane. Steeper pairs stay whole-stretch.
## (P2-1111) The margin is kept one way: a claim stops short of a span ahead by it, a span wholly behind the claim's
## start never holds it; invariant C on a shallow pair is then that mapped spans never overlap by more than a pad.
## (P2-1112) An opposite-way side pair (a two-way road) compares the two owners' real widths (traffic_follow.gd opp):
## two cars pass on a 3.2 m two-way road; two that do not fit beside each other stay whole-stretch.
## (P2-1154) The sideways offset: every body's record keeps `ofs` (its middle's offset from the line of the piece it is
## on, left +), set by slide() wherever the ring moves it sideways (traffic_space_ring.gd place, every tick), and a bound
## (bound(): the lane half width less its half width, Space.lat_room; while a lane change runs the band of both lanes,
## `cband` from traffic_shift.gd). A slide past the bound is clamped (lat_stats counts it). Every width comparison reads
## Follow.band (half width plus the offset toward a side): the opposite pair fit of claims, invariant C, the safe line.
## Invariant B: every body's offset inside its bound.
## (P2-1155, from P2-1138) So does any pair whose lines never meet over its stretches (Follow.apart: lanes side by side
## whose corridors overlap only by the longest body's overhang): two bodies whose bands (half width plus offset toward
## the other line) fit in the gap never hold each other; a body slid toward the other line is compared that wide.
extends RefCounted

const Conf := preload("res://ai/traffic_conflicts.gd")
const Habits := preload("res://ai/traffic_habits.gd")
const Follow := preload("res://ai/traffic_follow.gd")

## A body span is widened by this a side for its pose, metres.
const E_M := 0.3
const BODY := 0
const CLAIM := 1
const FOREIGN := 2
const KINDS := ["body", "claim", "foreign"]
## Room an agent keeps beside a foreign body it passes inside its lane, metres (traffic_geo.gd SIDE_M).
const PASS_M := 0.3
## A moving foreign span runs on along the piece by this many seconds of its speed.
const FOREIGN_S := 1.0
## The pose bound keeps this much spare inside the corridor, metres.
const SPARE_M := 0.02
## The steepest steered curve a body takes: atan of traffic_habits.gd CURVE_MAX_SLOPE (0.75), radians.
const YAW_MAX := 0.6435011

var lanes: RefCounted
## The conflict check (invariant C). Only the property test turns it off, to show it is what holds C.
var check_c := true
## key "piece#file" -> Array of spans, ordered by s0.
var spans := {}
## piece id -> {file: true}: the files that hold spans.
var files := {}
## owner -> {key: true}: where it has spans.
var _of := {}
## owner -> {route, off, u, hl, hw, rear, front}: a body on its route (route metres u from route[0]'s start).
var bodies := {}
## "piece|q|s0" -> the shallow pair of a conflict entry ({} when it is not one): see follow_of().
var _fw := {}
## (P2-1154) The sideways offsets: clamps (slides that went past a bound, once per body until it is back inside),
## clampTicks (slide steps clamped), ofsMax and boundMax (the largest offset and bound seen, metres).
var lat_stats := {"clamps": 0, "clampTicks": 0, "ofsMax": 0.0, "boundMax": 0.0}


func _init(lanes_system: RefCounted = null) -> void:
	lanes = lanes_system


## True when two owners are one (owners are ints, strings or any id: never compared across types).
static func same(a: Variant, b: Variant) -> bool:
	return typeof(a) == typeof(b) and a == b


static func key(piece: String, file := 0) -> String:
	return piece + "#" + str(file)


## The spans of a piece's file (ordered by s0; read only).
func on(piece: String, file := 0) -> Array:
	return spans.get(key(piece, file), [])


## The first thing in the way of `owner` taking every span of `list` ([[piece, s0, s1], ...], a fourth entry the file):
## {} when free, else {by, piece, s, why: "L", "C" or "foreign"}, by the order of the list and then along the piece.
## Also {} with `pass` {piece: lat} when the only spans in the way are foreign bodies it may pass beside (half width hw).
## (P2-1107) An owner of `follow` ahead of the list (on its piece, or along a shallow pair) is not in the way.
## (P2-1108) Nor is an owner of `skip` on the pieces of the list (a lane change's swept pass of a foreign body, a body
## behind that can stop short: traffic_shift.gd); conflict stretches still count it.
## (P2-1191) `strict` (claim()): along a shallow pair the pad is read from the owner's body front, not from the list's
## start (Follow.hit front_s); room() and the other readers read it from the list's start.
func blocker(owner: Variant, list: Array, hw := -1.0, follow := {}, skip := {}, strict := false) -> Dictionary:
	if hw < 0.0:
		hw = float((bodies.get(owner, {}) as Dictionary).get("hw", 0.9))
	var passes := {}
	# (P2-1155) beside a pair whose lines never meet a body is its own record's band (the widest centred with none), as
	# the invariant reads it; hw may be narrower (a pass beside a foreign body)
	var me: Dictionary = bodies.get(owner, {})
	var al := Follow.hl_of(self, owner)
	for r: Array in list:
		var pid := str(r[0])
		var s0 := float(r[1])
		var s1 := float(r[2])
		var front_s := NAN
		if strict and me.has("route"):
			var k := (me.route as PackedStringArray).find(pid)
			if k >= 0:
				front_s = float(me.u) + float(me.hl) + E_M - (me.off as PackedFloat32Array)[k]
		var hit := {}
		var hit_s := INF
		var fo: Array = []
		for sp: Array in spans.get(key(pid, int(r[3]) if r.size() > 3 else 0), []):
			if sp[0] >= s1:
				break
			if same(sp[2], owner) or sp[1] <= s0 or skip.has(sp[2]) or (follow.has(sp[2]) and float(sp[0]) > s0 + 1e-4):
				continue
			if int(sp[3]) == FOREIGN:
				fo.append(sp)
			elif maxf(s0, sp[0]) < hit_s:
				hit_s = maxf(s0, sp[0])
				hit = {"by": sp[2], "piece": pid, "s": hit_s, "why": "L"}
		if check_c:
			for c: Dictionary in Conf.of(lanes.piece(pid)):
				if float(c.s0) >= s1 or float(c.s1) <= s0 or maxf(s0, float(c.s0)) >= hit_s:
					continue
				var fw := follow_of(pid, c)
				# (P2-1155) a pair whose lines never meet: an owner whose body fits beside this one is not in the way
				var ap := Follow.apart(self, pid, c)
				var ar := Follow.band(me, float(ap.side)) if not ap.is_empty() else 0.0
				if not fw.is_empty():
					var fh := Follow.hit(self, owner, pid, c, fw, s0, s1, follow, Follow.BEHIND_M, ap, ar, al, float(me.get("hw", Conf.BODY_HW)), front_s)
					if not fh.is_empty() and float(fh[1]) < hit_s:
						hit_s = fh[1]
						hit = {"by": fh[0], "piece": pid, "s": hit_s, "why": "C", "q": str(c.q)}
					continue
				var op := Follow.opp(self, pid, c)
				if not op.is_empty():
					var oh := Follow.opp_hit(self, owner, pid, c, op, s0, s1, Follow.band(bodies.get(owner, {}), float(op.side), hw), Follow.hl_of(self, owner))
					if not oh.is_empty() and float(oh[1]) < hit_s:
						hit_s = oh[1]
						hit = {"by": oh[0], "piece": pid, "s": hit_s, "why": "C", "q": str(c.q)}
					continue
				var by: Variant = _in_stretch(owner, str(c.q), float(c.q0), float(c.q1), ap, lanes.piece(pid), ar, Follow.ends_of(lanes.piece(pid), s0, s1))
				if by != null:
					hit_s = maxf(s0, float(c.s0))
					hit = {"by": by, "piece": pid, "s": hit_s, "why": "C", "q": str(c.q)}
		if not fo.is_empty():
			var lat := pass_lat(lanes.piece(pid), hw, fo)
			if is_nan(lat):
				for sp: Array in fo:
					if maxf(s0, sp[0]) < hit_s:
						hit_s = maxf(s0, sp[0])
						hit = {"by": sp[2], "piece": pid, "s": hit_s, "why": "foreign"}
			else:
				passes[pid] = lat
		if not hit.is_empty():
			return hit
	return {"pass": passes} if not passes.is_empty() else {}


## (P2-1107) The shallow pair of conflict entry c of piece pid ({} when it is not one): traffic_follow.gd.
func follow_of(pid: String, c: Dictionary) -> Dictionary:
	return Follow.pair(self, pid, c)


## The first other owner (not foreign) with a span in [q0, q1] on any file of piece q, else null. (P2-1155) With `ap`
## (Follow.apart: the pair's lines never meet; X the owner's piece, ra its band toward q's line) an owner whose body
## fits beside the owner's is passed over.
func _in_stretch(owner: Variant, q: String, q0: float, q1: float, ap := {}, X := {}, ra := 0.0, xb := 3) -> Variant:
	for f: int in files.get(q, {}):
		for sp: Array in spans.get(key(q, f), []):
			if sp[0] >= q1:
				break
			if sp[1] > q0 and not same(sp[2], owner) and int(sp[3]) != FOREIGN:
				if not ap.is_empty() and Follow.fits_by(self, ap, X, ra, Follow.hl_of(self, owner), lanes.piece(q), sp[2], float((bodies.get(owner, {}) as Dictionary).get("hw", Conf.BODY_HW)), xb):
					continue
				return sp[2]
	return null


## Takes every span of `list` for `owner` as `kind`, or none: {ok: true[, pass]} or {ok: false, by, piece, s, why}.
func claim(owner: Variant, list: Array, kind := CLAIM, hw := -1.0) -> Dictionary:
	var b := blocker(owner, list, hw, {}, {}, true)
	if b.has("by"):
		b["ok"] = false
		return b
	for r: Array in list:
		_add(owner, key(str(r[0]), int(r[3]) if r.size() > 3 else 0), float(r[1]), float(r[2]), kind)
	b["ok"] = true
	return b


## Adds a span, merged with the owner's spans of that kind it meets or touches; the array stays ordered by s0.
func _add(owner: Variant, k: String, s0: float, s1: float, kind: int, l0 := 0.0, l1 := 0.0, v := 0.0) -> void:
	if s1 <= s0:
		return
	if not spans.has(k):
		spans[k] = []
		var cut := k.rfind("#")
		var pf: Dictionary = files.get(k.substr(0, cut), {})
		pf[int(k.substr(cut + 1))] = true
		files[k.substr(0, cut)] = pf
	var list: Array = spans[k]
	if kind != FOREIGN:
		var i := 0
		while i < list.size():
			var sp: Array = list[i]
			if same(sp[2], owner) and int(sp[3]) == kind and sp[0] <= s1 and sp[1] >= s0:
				s0 = minf(s0, sp[0])
				s1 = maxf(s1, sp[1])
				list.remove_at(i)
			else:
				i += 1
	var at := 0
	while at < list.size() and float(list[at][0]) <= s0:
		at += 1
	list.insert(at, [s0, s1, owner, kind, l0, l1, v])
	var mine: Dictionary = _of.get(owner, {})
	mine[k] = true
	_of[owner] = mine


## Takes the owner's spans of `kinds` off key k.
func _remove(owner: Variant, k: String, kinds := [BODY, CLAIM, FOREIGN]) -> void:
	var list: Array = spans.get(k, [])
	for i in range(list.size() - 1, -1, -1):
		if same(list[i][2], owner) and int(list[i][3]) in kinds:
			list.remove_at(i)


## Gives back everything the owner holds (a body leaving the ring, a foreign body's old projection).
func drop(owner: Variant) -> void:
	for k: String in _of.get(owner, {}):
		_remove(owner, k)
	_of.erase(owner)
	bodies.erase(owner)


# ---- a body on its route ------------------------------------------------------------------------------------------


## Puts body `owner` (half length hl, half width hw) on `route` (piece ids in driving order, from the piece its rear
## may reach) with its middle u metres from route[0]'s start, claiming its body span. {ok, ...} as claim().
func enter(owner: Variant, route: PackedStringArray, u: float, hl: float, hw: float) -> Dictionary:
	drop(owner)
	var b := {"route": PackedStringArray(), "off": PackedFloat32Array([0.0]), "u": u, "hl": hl, "hw": hw, "rear": u - hl - E_M, "front": u + hl + E_M, "ofs": 0.0}
	_more(b, route)
	bodies[owner] = b
	var r := claim(owner, route_spans(b, b.rear, b.front), BODY, hw)
	if not bool(r.ok):
		bodies.erase(owner)
		_of.erase(owner)
	return r


## Adds pieces to the end of a body's route (the next pieces it chose).
func extend_route(owner: Variant, more: PackedStringArray) -> void:
	if bodies.has(owner):
		_more(bodies[owner], more)


func _more(b: Dictionary, more: PackedStringArray) -> void:
	var off: PackedFloat32Array = b.off
	var route: PackedStringArray = b.route
	for pid in more:
		route.append(pid)
		off.append(off[off.size() - 1] + float(lanes.piece(pid).get("length", 0.0)))
	b.route = route
	b.off = off


## The spans [piece, s0, s1, file] of route metres [a, b] of body record `b`.
func route_spans(b: Dictionary, a: float, z: float) -> Array:
	var out := []
	var off: PackedFloat32Array = b.off
	var route: PackedStringArray = b.route
	for k in route.size():
		if z > off[k] and a < off[k + 1]:
			out.append([route[k], maxf(a, off[k]) - off[k], minf(z, off[k + 1]) - off[k], 0])
	return out


## Extends the body's claim to route metres `to_u` (its route's end at most): all or nothing, as claim().
func reach(owner: Variant, to_u: float) -> Dictionary:
	var b: Dictionary = bodies.get(owner, {})
	if b.is_empty():
		return {"ok": false, "why": "unknown"}
	to_u = minf(to_u, (b.off as PackedFloat32Array)[b.route.size()])
	if to_u <= float(b.front):
		return {"ok": true}
	var r := claim(owner, route_spans(b, b.front, to_u), CLAIM, float(b.hw))
	if bool(r.ok):
		b.front = to_u
	return r


## (P2-1107) Extends the body's claim toward route metres `to_u` as far as the ledger grants: all of it, else up to
## the first thing in the way (behind a leader on its lane or along a shallow pair). The result of reach for to_u.
func reach_most(owner: Variant, to_u: float) -> Dictionary:
	var r := reach(owner, to_u)
	var b: Dictionary = bodies.get(owner, {})
	if bool(r.ok) or not r.has("piece") or b.is_empty():
		return r
	var k := (b.route as PackedStringArray).find(str(r.piece))
	if k >= 0:
		var at: float = (b.off as PackedFloat32Array)[k] + float(r.s) - 1e-4
		if at > float(b.front) + 1e-4:
			reach(owner, at)
	return r


## Takes back the body's claim beyond route metres `to_u` (never into its body span). (P2-1107) A reservation taken back
## at a closing gate.
func cut(owner: Variant, to_u: float) -> void:
	var b: Dictionary = bodies.get(owner, {})
	if b.is_empty():
		return
	to_u = maxf(to_u, float(b.u) + float(b.hl) + E_M)
	if to_u < float(b.front):
		b.front = to_u
		_rebuild(owner, b)


## (P2-1109) Another way on: the body's route from index k on becomes `more` (traffic_waits.gd, a loop's last arrival).
## Only when its claim does not reach route[k]; false (nothing changes) else.
func reroute(owner: Variant, k: int, more: PackedStringArray) -> bool:
	var b: Dictionary = bodies.get(owner, {})
	if b.is_empty() or k < 1 or k > (b.route as PackedStringArray).size() or float(b.front) > (b.off as PackedFloat32Array)[k] + 1e-4:
		return false
	for pid in (b.route as PackedStringArray).slice(k):
		_remove(owner, key(pid), [BODY, CLAIM])
	b.route = (b.route as PackedStringArray).slice(0, k)
	b.off = (b.off as PackedFloat32Array).slice(0, k + 1)
	_more(b, more)
	_rebuild(owner, b)
	return true


## Moves the body du metres along its route inside what it owns; false (nothing changes) when its body span would
## leave that: past the end of its claim ahead, or back past its rear.
func move(owner: Variant, du: float) -> bool:
	var b: Dictionary = bodies.get(owner, {})
	if b.is_empty():
		return false
	var u := float(b.u) + du
	if u + float(b.hl) + E_M > float(b.front) + 1e-5 or u - float(b.hl) - E_M < float(b.rear) - 1e-5:
		return false
	b.u = u
	_rebuild(owner, b)
	return true


## Gives back the route behind route metres `upto` (its rear less E_M at most), and the pieces it has left. The route
## metres then start at its new first piece: `based` on the record sums what was taken off, so a metre kept elsewhere
## (u0 of a lane change) reads the same place as b.u + based.
func release(owner: Variant, upto := INF) -> void:
	var b: Dictionary = bodies.get(owner, {})
	if b.is_empty():
		return
	var r := minf(upto, float(b.u) - float(b.hl) - E_M)
	if r <= float(b.rear):
		return
	b.rear = r
	var off: PackedFloat32Array = b.off
	var n := 0
	while n < b.route.size() - 1 and off[n + 1] <= r:
		_remove(owner, key(b.route[n]), [BODY, CLAIM])
		n += 1
	if n > 0:
		var base := off[n]
		b.route = (b.route as PackedStringArray).slice(n)
		var o2 := PackedFloat32Array()
		for k in range(n, off.size()):
			o2.append(off[k] - base)
		b.off = o2
		for f: String in ["u", "rear", "front"]:
			b[f] = float(b[f]) - base
		# (P2-1155) every route metre kept off the record (a lane change's start, traffic_shift.gd) reads this
		b["based"] = float(b.get("based", 0.0)) + base
	_rebuild(owner, b)


## The body's spans again from its record: body [rear, front of its body], claim on to its claim's front.
func _rebuild(owner: Variant, b: Dictionary) -> void:
	for pid in b.route:
		_remove(owner, key(pid), [BODY, CLAIM])
	var f := float(b.u) + float(b.hl) + E_M
	for r: Array in route_spans(b, b.rear, f):
		_add(owner, key(str(r[0])), r[1], r[2], BODY)
	for r: Array in route_spans(b, f, b.front):
		_add(owner, key(str(r[0])), r[1], r[2], CLAIM)


## The way ahead of the body's front (its middle plus hl) on its route to the first span it does not own, or the
## first conflict stretch another owner holds the other side of: {m, by (null at the route's end), piece, s, why}.
## A foreign body it may pass beside is not in the way.
func room(owner: Variant) -> Dictionary:
	var b: Dictionary = bodies.get(owner, {})
	if b.is_empty():
		return {"m": 0.0, "by": null, "why": "unknown"}
	var off: PackedFloat32Array = b.off
	var fr := float(b.u) + float(b.hl)
	for k in b.route.size():
		if off[k + 1] <= fr:
			continue
		var pid: String = b.route[k]
		var lo := maxf(0.0, fr - off[k])
		var hit := blocker(owner, [[pid, lo, off[k + 1] - off[k]]], float(b.hw))
		if hit.has("by"):
			return {"m": off[k] + float(hit.s) - fr, "by": hit.by, "piece": pid, "s": hit.s, "why": hit.why, "q": hit.get("q", "")}
	return {"m": off[b.route.size()] - fr, "by": null}


# ---- (P2-1154) the sideways offset ---------------------------------------------------------------------------------

## A slide step clamped by less than this is none (counted neither way), metres.
const CLAMP_TOL := 1e-3


## The band of offsets (left +, from the line of the piece its middle is on) body `owner` may stand at: Vector2(lo, hi).
## On a lane change the band of both lanes (`cband`, traffic_shift.gd); else the lane half width less its half width
## (lat_room at yaw 0, never under 0) both ways. Vector2.ZERO for an unknown owner.
func bound(owner: Variant) -> Vector2:
	var b: Dictionary = bodies.get(owner, {})
	if b.is_empty():
		return Vector2.ZERO
	if b.has("cband"):
		return b.cband
	var r := maxf(0.0, lat_room(piece_at(b), float(b.hl), float(b.hw), 0.0))
	return Vector2(-r, r)


## The piece record body record b's middle is on.
func piece_at(b: Dictionary) -> Dictionary:
	var off: PackedFloat32Array = b.off
	var route: PackedStringArray = b.route
	var k := 0
	while k < route.size() - 1 and float(b.u) >= off[k + 1]:
		k += 1
	return lanes.piece(route[k]) if route.size() > 0 else {}


## Body `owner` moves sideways to offset `want` (left +, from its piece's line): clamped to its bound, kept on its
## record (`ofs`), counted (lat_stats). The offset it stands at (`want` itself for an unknown owner).
## (P2-1191) `hold` (the ledger ring's place, off a lane change): also held where an owner beside still fits (_apart_cap).
func slide(owner: Variant, want: float, hold := false) -> float:
	var b: Dictionary = bodies.get(owner, {})
	if b.is_empty():
		return want
	var bd := bound(owner)
	var got := clampf(want, bd.x, bd.y)
	if hold and not b.has("cband"):
		got = _apart_cap(owner, b, got)
	var clamped := absf(got - want) > CLAMP_TOL
	if clamped:
		lat_stats.clampTicks = int(lat_stats.clampTicks) + 1
		if not bool(b.get("clamped", false)):
			lat_stats.clamps = int(lat_stats.clamps) + 1
	b["clamped"] = clamped
	b["ofs"] = got
	lat_stats.ofsMax = maxf(float(lat_stats.ofsMax), absf(got))
	lat_stats.boundMax = maxf(float(lat_stats.boundMax), maxf(bd.y, -bd.x))
	return got


## (P2-1191) Offset `got` held where every other owner beside the body across a pair whose lines never meet still fits
## (Follow.opp_fits with both bands): a slide toward it (a narrow lane's keep left) made two bodies granted abreast stop
## fitting, and each held the other for good (frame soak seed 8: two-wheelers on f:s1841.5:2 and f:s1841.4:1, 193 s).
## Never moves the offset back past where it stands.
func _apart_cap(owner: Variant, b: Dictionary, got: float) -> float:
	var cur := float(b.get("ofs", 0.0))
	if absf(got - cur) < CLAMP_TOL:
		return got
	var hl := float(b.hl)
	var hw := float(b.hw)
	for r: Array in route_spans(b, float(b.u) - hl - E_M, float(b.u) + hl + E_M):
		var pid := str(r[0])
		var X: Dictionary = lanes.piece(pid)
		for c: Dictionary in Conf.of(X):
			if float(c.s0) >= float(r[2]) or float(c.s1) <= float(r[1]):
				continue
			var ap := Follow.apart(self, pid, c)
			if ap.is_empty():
				continue
			var side := float(ap.side)
			if side * (got - cur) <= 0.0:
				continue
			var Q: Dictionary = lanes.piece(str(c.q))
			for o: Variant in _owners_in(str(c.q), float(c.q0), float(c.q1)):
				if same(o, owner):
					continue
				var ob: Dictionary = bodies.get(o, {})
				var ohl := float(ob.get("hl", 0.5 * Conf.BODY_L))
				var room := Follow.gap_of(ap, X, hl, Q, ohl, Follow.ends_of(X, float(r[1]), float(r[2])), Follow.reach_of(self, o, str(c.q))) - Follow.band(ob, float(ap.qside)) - Follow.OPP_PASS_M - Follow.cov_of(X, hl) - Follow.cov_of(Q, ohl) - hw
				got = cur + side * clampf(room - side * cur, 0.0, side * (got - cur))
	return got


# ---- foreign bodies -----------------------------------------------------------------------------------------------


## Projects foreign body `id` (its box: middle p, flat heading f, half length hl, half width hw, speed v along f) onto
## every piece whose corridor the box touches, as a foreign span with its side extent (its old spans first dropped).
## The number of pieces it lies on.
func foreign(id: Variant, p: Vector3, f: Vector3, hl: float, hw: float, v := 0.0) -> int:
	drop(id)
	f = Vector3(f.x, 0.0, f.z).normalized()
	var l := Vector3(f.z, 0.0, -f.x)
	var pts := [p, p + f * hl + l * hw, p + f * hl - l * hw, p - f * hl + l * hw, p - f * hl - l * hw, p + f * hl, p - f * hl, p + l * hw, p - l * hw]
	var n := 0
	for pid in lanes.near(p.x, p.z, hl + hw + Conf.MAX_C):
		var P: Dictionary = lanes.piece(pid)
		var line: PackedVector3Array = P.get("pts", PackedVector3Array())
		if line.size() < 2:
			continue
		var cor := Conf.corridor(P)
		var s0 := INF
		var s1 := -INF
		var l0 := INF
		var l1 := -INF
		var near_d := INF
		var level := true
		for q: Vector3 in pts:
			var c := project(P, q)
			if absf(float(c.y) - q.y) >= Conf.LEVEL_M:
				level = false
				break
			s0 = minf(s0, c.s)
			s1 = maxf(s1, c.s)
			l0 = minf(l0, c.lat)
			l1 = maxf(l1, c.lat)
			near_d = minf(near_d, absf(float(c.lat)) if c.inside else float(c.d))
		# a box straddling the line touches it though no corner is near
		if not level or (near_d >= cor and not (l0 < 0.0 and l1 > 0.0)):
			continue
		var along := v * f.dot(project(P, p).dir) * FOREIGN_S
		_add(id, key(pid), s0 + minf(0.0, along), s1 + maxf(0.0, along), FOREIGN, l0, l1, v)
		n += 1
	return n


## Drops every foreign span (before the step projects them again).
func clear_foreign() -> void:
	for k: String in spans:
		var list: Array = spans[k]
		for i in range(list.size() - 1, -1, -1):
			if int(list[i][3]) == FOREIGN:
				list.remove_at(i)


## Where q lies on piece P: {s (clamped to the piece), lat (left of the line, +), d (plan distance), y (the line's
## height there), dir (the line's flat direction there), inside (its foot falls on the piece, not past an end)}.
static func project(P: Dictionary, q: Vector3) -> Dictionary:
	var pts: PackedVector3Array = P.pts
	var acc := Conf._acc(P)
	var at := Vector2(q.x, q.z)
	var best := {"d": INF}
	for i in pts.size() - 1:
		var a := Vector2(pts[i].x, pts[i].z)
		var b := Vector2(pts[i + 1].x, pts[i + 1].z)
		var l2 := a.distance_squared_to(b)
		if l2 < 1e-8:
			continue
		var raw := (at - a).dot(b - a) / l2
		var t := clampf(raw, 0.0, 1.0)
		var foot := a.lerp(b, t)
		var d := at.distance_to(foot)
		if d < float(best.d):
			var dir := (b - a).normalized()
			# left of a heading (x, z) is (z, -x), as traffic.gd place stands a body
			var lat := (at - foot).dot(Vector2(dir.y, -dir.x))
			best = {"s": acc[i] + t * (acc[i + 1] - acc[i]), "lat": lat, "d": d, "y": lerpf(pts[i].y, pts[i + 1].y, t),
				"dir": Vector3(dir.x, 0.0, dir.y), "inside": (raw >= 0.0 or i > 0) and (raw <= 1.0 or i < pts.size() - 2)}
	return best


## The lat (left of the line) at which a body of half width hw passes every foreign span of `fo` on piece P inside its
## lane, PASS_M beside each and inside the lane's edges; the one nearest the middle, or NAN when the lane has no room.
static func pass_lat(P: Dictionary, hw: float, fo: Array) -> float:
	var w := float(P.get("width", 0.0))
	var half := 0.5 * (w if w > 0.0 else Conf.WIDTH_M)
	var ok: Array = [Vector2(-half + hw, half - hw)]
	for sp: Array in fo:
		var right := Vector2(-INF, float(sp[4]) - PASS_M - hw)
		var left := Vector2(float(sp[5]) + PASS_M + hw, INF)
		var next: Array = []
		for r: Vector2 in ok:
			for side: Vector2 in [right, left]:
				var c := Vector2(maxf(r.x, side.x), minf(r.y, side.y))
				if c.x <= c.y:
					next.append(c)
		ok = next
	var best := NAN
	for r: Vector2 in ok:
		var lat := clampf(0.0, r.x, r.y)
		if is_nan(best) or absf(lat) < absf(best):
			best = lat
	return best


# ---- the pose bound -----------------------------------------------------------------------------------------------


## How far a body of half length hl and half width hw, turned `yaw` off its line on its steered curve (about its rear
## axle, Habits PIVOT_K), may stand from piece P's line (the keep left shift of a narrow lane included) and keep its
## drawn box inside P's corridor: the corridor less its bend overhang, its half width and the turned body's swing.
## Under 0: no lat keeps it inside at that yaw.
static func lat_room(P: Dictionary, hl: float, hw: float, yaw: float) -> float:
	var cor := Conf.corridor(P)
	var y := absf(yaw)
	return cor - float(P.get("cov", 0.0)) - hw * cos(y) - (1.0 + Habits.PIVOT_K) * hl * sin(y) - SPARE_M


## The steepest yaw (radians, YAW_MAX at most) at which the body still fits on its line in piece P's corridor.
static func yaw_room(P: Dictionary, hl: float, hw: float) -> float:
	if lat_room(P, hl, hw, YAW_MAX) >= 0.0:
		return YAW_MAX
	if lat_room(P, hl, hw, 0.0) < 0.0:
		return 0.0
	var lo := 0.0
	var hi := YAW_MAX
	for _i in 24:
		var m := 0.5 * (lo + hi)
		if lat_room(P, hl, hw, m) >= 0.0:
			lo = m
		else:
			hi = m
	return lo


## How far inside the corridor of the span [s0, s1] of piece P the plan point q lies, metres (under 0: outside). The
## corridor is every point within Conf.corridor(P) of the span's line; where the span reaches the piece's end (or its
## start) the line runs straight on past it by a long body's reach, as traffic_conflicts.gd overhang measures a nose
## past the end: a bus leaving a 15 m turn has its nose 2.7 m off the lane after it, inside the turn's corridor there.
static func gap(P: Dictionary, s0: float, s1: float, q: Vector2) -> float:
	var pts: PackedVector3Array = P.pts
	var acc := Conf._acc(P)
	var total := acc[acc.size() - 1]
	var run := 0.5 * Conf.BODY_L + E_M
	var best := INF
	for i in pts.size() - 1:
		var seg := acc[i + 1] - acc[i]
		if acc[i + 1] < s0 or acc[i] > s1 or seg < 1e-6:
			continue
		var a := Vector2(pts[i].x, pts[i].z)
		var b := Vector2(pts[i + 1].x, pts[i + 1].z)
		var d := (b - a) / seg
		var a2 := a + d * (maxf(s0, acc[i]) - acc[i])
		var b2 := a + d * (minf(s1, acc[i + 1]) - acc[i])
		if s0 <= 1e-3 and acc[i] <= 1e-3:
			a2 -= d * run
		if s1 >= total - 1e-3 and acc[i + 1] >= total - 1e-3:
			b2 += d * run
		best = minf(best, q.distance_to(Geometry2D.get_closest_point_to_segment(q, a2, b2)))
	return Conf.corridor(P) - best


# ---- the invariants (the property test reads them; never called in a step) -------------------------------------


## Every break of invariant L, C and B now: ["L piece a b", "C piece q a b", "B owner ofs lo hi", ...] (empty when
## they hold). (P2-1154) C on an opposite pair widens each body by its offset toward the other (Follow.band); B: every
## body's offset inside its bound.
func violations() -> Array:
	var out := []
	for o: Variant in bodies:
		var bd := bound(o)
		var x := float((bodies[o] as Dictionary).get("ofs", 0.0))
		if x < bd.x - CLAMP_TOL or x > bd.y + CLAMP_TOL:
			out.append("B %s %.3f %.3f %.3f" % [o, x, bd.x, bd.y])
	for k: String in spans:
		var list: Array = spans[k]
		for i in list.size():
			if int(list[i][3]) == FOREIGN:
				continue
			for j in range(i + 1, list.size()):
				if list[j][0] >= list[i][1]:
					break
				if int(list[j][3]) != FOREIGN and not same(list[j][2], list[i][2]) and list[j][1] > list[i][0]:
					out.append("L %s %s %s" % [k, list[i][2], list[j][2]])
	for pid: String in files:
		for c: Dictionary in Conf.of(lanes.piece(pid)):
			var fw := follow_of(pid, c)
			# (P2-1155) a pair whose lines never meet: two owners whose bands fit beside each other break nothing
			var ap := Follow.apart(self, pid, c)
			if not fw.is_empty():
				for sp: Array in _spans_in(pid, float(c.s0), float(c.s1)):
					# (P2-1111) one way: a span may stand within the margin behind another (it keeps it when it claims
					# on), never overlap it along the pair's axis by more than a pad (two bodies abreast at a line)
					var ar := Follow.band(bodies.get(sp[2], {}), float(ap.side)) if not ap.is_empty() else 0.0
					var fh := Follow.hit(self, sp[2], pid, c, {"u": fw.u, "m": -Follow.TOUCH_M}, sp[0], sp[1], {}, Follow.TOUCH_M,
						ap, ar, Follow.hl_of(self, sp[2]))
					if not fh.is_empty():
						out.append("C %s %s %s %s" % [pid, c.q, sp[2], fh[0]])
				continue
			var op := Follow.opp(self, pid, c)
			if not op.is_empty():
				# (P2-1112) an opposite pair: no two owners abreast where the gap does not fit both their widths
				out.append_array(Follow.opp_breaks(self, pid, c, op, _spans_in(pid, float(c.s0), float(c.s1))))
				continue
			var mine := _owners_in(pid, float(c.s0), float(c.s1))
			var theirs := _owners_in(str(c.q), float(c.q0), float(c.q1))
			for a: Variant in mine:
				for b: Variant in theirs:
					if same(a, b):
						continue
					if not ap.is_empty() and Follow.fits_by(self, ap, lanes.piece(pid), Follow.band(bodies.get(a, {}), float(ap.side)),
							Follow.hl_of(self, a), lanes.piece(str(c.q)), b, -1.0, Follow.reach_of(self, a, pid)):
						continue
					out.append("C %s %s %s %s" % [pid, c.q, a, b])
	return out


func _spans_in(pid: String, s0: float, s1: float) -> Array:
	var out := []
	for f: int in files.get(pid, {}):
		for sp: Array in spans.get(key(pid, f), []):
			if int(sp[3]) != FOREIGN and sp[0] < s1 and sp[1] > s0:
				out.append(sp)
	return out


func _owners_in(pid: String, s0: float, s1: float) -> Array:
	var out := []
	for f: int in files.get(pid, {}):
		for sp: Array in spans.get(key(pid, f), []):
			if int(sp[3]) != FOREIGN and sp[0] < s1 and sp[1] > s0 and not (sp[2] in out):
				out.append(sp[2])
	return out
