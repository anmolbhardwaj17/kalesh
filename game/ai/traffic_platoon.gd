## (P2-1140, harness/design/TRAFFIC_FOUNDATION.md 3.5) The platoon follow of a junction on the space ledger
## (traffic_junction.gd serve): a request whose leader is granted on the same path or run with the same exit piece,
## drives ahead of it on its own way and is moving (over STAND_V), is granted as a follower behind it (the follow mode:
## its claim runs on behind the leader as it frees its way), so an approach lane drains as a platoon at headway instead
## of one body at a time from a standstill (the frame f:jf4962/63: about 4 grants a minute a movement).
## The safety rule: the grant is given only while the exit room past the platoon's reservation can hold the follower's
## body too (its length plus E_M and GAP_M, its band the widest its offset bound allows, never the bare half width).
## That room is claimed by the platoon's head (the first body of the chain of leaders): its claim reaches on over it
## (`keep`, a based route metre the ring's queue hold never cuts under), so a leader that stops at the end of its claim
## in the exit always leaves the room for its followers behind it and never leaves one on a crossing path. A stop of
## the leader takes back no grant, but a follower whose body has not reached its line yet waits there (its claim is cut
## back to the line while the leader stands). Every route metre kept here is based (Space.release, knowledge P2-1155):
## an absolute metre is the route metre plus the record's `based`. Pure: J is the junction, its state stays there
## (J.keeps, J._mv).
extends RefCounted

const Space := preload("res://ai/traffic_space.gd")

## A leader reads moving above this speed (traffic_live.gd STAND_V), m/s.
const STAND_V := 0.3
## A platoon follower goes before an earlier request of its junction refused only by its platoon while that request
## has waited under this (then the platoon stops at it), s.
const PASS_S := 8.0
## A follower whose body front is this little past its line when its leader stands still waits there (the leader's
## speed reads at the next serve), metres.
const LINE_TOL := 0.25
## A body reads standing once it has not moved for this long: a far body of the ring moves in one long step every 8th
## tick (0.13 s), so a read between two serves would read it standing between its steps, s.
const STILL_S := 0.2


## Route metre u of body record b as an absolute metre (it stays true across Space.release).
static func abs_u(b: Dictionary, u: float) -> float:
	return u + float(b.get("based", 0.0))


## The room a body of record b keeps on its exit: its body span and GAP_M (Junction._end_u), metres.
static func room_of(b: Dictionary, gap: float) -> float:
	return 2.0 * (float(b.hl) + Space.E_M) + gap


## Reads the speed of every held body and every platoon leader at serve time (J._mv owner -> [absolute middle, t of its
## last move, v]: the last move over the time since the move before, 0 once it has not moved for STILL_S), and drops the
## keeps that are done (the head's body front is past its keep, or it left the ledger).
static func speeds(J: RefCounted) -> void:
	var want := {}
	for h: Variant in J.held:
		want[h] = true
		var l: Variant = (J.held[h] as Dictionary).get("lead")
		if l != null:
			want[l] = true
	for o: Variant in J._mv.keys():
		if not want.has(o) or not J.sp.bodies.has(o):
			J._mv.erase(o)
	for o: Variant in want:
		var b: Dictionary = J.sp.bodies.get(o, {})
		if b.is_empty():
			continue
		var x := abs_u(b, float(b.u))
		var m: Array = J._mv.get(o, [])
		if m.is_empty():
			J._mv[o] = [x, float(J.now), 0.0]
		elif absf(x - float(m[0])) > 1e-4 and float(J.now) > float(m[1]) + 1e-6:
			J._mv[o] = [x, float(J.now), (x - float(m[0])) / (float(J.now) - float(m[1]))]
		elif float(J.now) - float(m[1]) > STILL_S:
			m[2] = 0.0
	for h: Variant in J.keeps.keys():
		var hb: Dictionary = J.sp.bodies.get(h, {})
		if hb.is_empty() or abs_u(hb, float(hb.u) + float(hb.hl) + Space.E_M) >= float(J.keeps[h]):
			J.keeps.erase(h)


## True when body o read moving (over STAND_V) at the last serve.
static func moving(J: RefCounted, o: Variant) -> bool:
	var m: Array = J._mv.get(o, [])
	return not m.is_empty() and float(m[2]) > STAND_V


## The route metre body o's claim must keep reaching (its platoon's room), -INF when none.
static func keep_u(J: RefCounted, o: Variant) -> float:
	var b: Dictionary = J.sp.bodies.get(o, {})
	if b.is_empty() or not J.keeps.has(o):
		return -INF
	return float(J.keeps[o]) - float(b.get("based", 0.0))


## The route index of the piece holding route metre u of record b (the last when u is past its end).
static func _at(b: Dictionary, u: float) -> int:
	var off: PackedFloat32Array = b.off
	var n := (b.route as PackedStringArray).size()
	var m := 0
	while m < n - 1 and off[m + 1] <= u:
		m += 1
	return m


## The platoon grant of request o (record b, its paths route indices k to j, its reservation to route metre end_u):
## {lead, chain, head, keep (the head's new keep, absolute), line (o's line, absolute), hu (the head's claim to reach,
## its route metre)} when it may follow, else {}. Changes nothing: grant() takes it.
static func find(J: RefCounted, o: Variant, b: Dictionary, k: int, j: int, end_u: float, gap: float) -> Dictionary:
	var sp: RefCounted = J.sp
	var route: PackedStringArray = b.route
	var off: PackedFloat32Array = b.off
	if j + 1 >= route.size():
		return {}
	var ex := route[j + 1]
	var paths := route.slice(k, j + 1)
	var c := str(J.reqs[o].cluster)
	# the nearest body ahead of it on its own way, granted on its paths (what is left of them) with the same exit
	var lead: Variant = null
	var lead_at := INF
	var fr := float(b.u) + float(b.hl) + Space.E_M
	for h: Variant in J.held:
		var hh: Dictionary = J.held[h]
		if Space.same(h, o) or str(hh.cluster) != c:
			continue
		var hp: PackedStringArray = hh.get("paths", PackedStringArray([hh.path]))
		if hp.is_empty() or not paths.has(hp[hp.size() - 1]):
			continue
		var hb: Dictionary = sp.bodies.get(h, {})
		var hr: PackedStringArray = hb.get("route", PackedStringArray())
		var ho: PackedFloat32Array = hb.get("off", PackedFloat32Array())
		var ie := hr.find(hp[hp.size() - 1])
		if ie < 0 or ie + 1 >= hr.size() or hr[ie + 1] != ex:
			continue
		var hrear := float(hb.u) - float(hb.hl) - Space.E_M
		var ir := _at(hb, hrear)
		var jf := route.find(hr[ir])
		if jf < 0 or ir > ie + 1 or route.size() - jf < ie + 2 - ir:
			continue
		var same := true
		for d in range(ie + 2 - ir):
			if hr[ir + d] != route[jf + d]:
				same = false
				break
		var at := off[jf] + hrear - ho[ir]
		if same and at >= fr - 1e-3 and at < lead_at:
			lead = h
			lead_at = at
	if lead == null or not moving(J, lead):
		return {}
	var chain: Array = [lead]
	for x: Variant in (J.held[lead] as Dictionary).get("chain", []):
		if sp.bodies.has(x) and not chain.has(x):
			chain.append(x)
	var head: Variant = chain[chain.size() - 1]
	var hb: Dictionary = sp.bodies[head]
	var hr: PackedStringArray = hb.route
	var ho: PackedFloat32Array = hb.off
	# where the platoon's reservation ends now (the head's keep, else its own reservation's end, else its body's front)
	var r_h := float(hb.u) + float(hb.hl) + Space.E_M
	if J.held.has(head):
		var hp: PackedStringArray = J.held[head].get("paths", PackedStringArray([J.held[head].path]))
		var ie := hr.find(hp[hp.size() - 1])
		if ie >= 0:
			r_h = maxf(r_h, J._end_u(hb, ie))
	r_h = maxf(r_h, keep_u(J, head))
	var h_to := r_h + room_of(b, gap)
	if h_to > ho[hr.size()] - 1e-3:
		return {}
	# the head's way from the exit piece (or its rear, once it has left it) to the room's end: no junction path in it
	# (a claim never reaches a path unreserved)
	var x0 := ho[hr.find(ex)] if hr.has(ex) else float(hb.u) - float(hb.hl) - Space.E_M
	for m in range(_at(hb, x0), _at(hb, h_to - 1e-4) + 1):
		if J.is_path(J.lanes.piece(hr[m])):
			return {}
	var skip := {}
	for x: Variant in chain:
		skip[x] = true
	# free but for its platoon ahead: its way in and its paths with its own band; its exit room and the platoon's way
	# on to the room's end with the widest band its offset bound allows (it stands there later, whatever offset then)
	var u_line: float = off[j + 1]
	if sp.blocker(o, sp.route_spans(b, float(b.front), u_line), float(b.hw), {}, skip).has("by"):
		return {}
	if _wide_blocked(sp, o, b, sp.route_spans(b, maxf(float(b.front), u_line), end_u) + sp.route_spans(hb, x0, h_to), skip):
		return {}
	return {"lead": lead, "chain": chain, "head": head, "hu": h_to, "keep": abs_u(hb, h_to), "line": abs_u(b, float(b.front))}


## True when anything but `skip` is in the way of body o (record b) over `list`, its band the widest its offset bound
## allows: its half width plus the larger side of Space.bound, centred (both sides at once).
static func _wide_blocked(sp: RefCounted, o: Variant, b: Dictionary, list: Array, skip: Dictionary) -> bool:
	var bd: Vector2 = sp.bound(o)
	var hw0 := float(b.hw)
	var ofs0: float = float(b.get("ofs", 0.0))
	var wide := hw0 + maxf(maxf(bd.y, -bd.x), absf(ofs0))
	b["hw"] = wide
	b["ofs"] = 0.0
	var hit: Dictionary = sp.blocker(o, list, wide, {}, skip)
	b["hw"] = hw0
	b["ofs"] = ofs0
	return hit.has("by")


## Takes platoon grant pl (find) for o: the head's claim reaches over the room, all or nothing. False when the ledger
## refuses it (nothing changes).
static func take(J: RefCounted, pl: Dictionary) -> bool:
	var head: Variant = pl.head
	var hb: Dictionary = J.sp.bodies[head]
	if float(pl.hu) > float(hb.front) + 1e-4 and not bool(J.sp.reach(head, float(pl.hu)).ok):
		return false
	J.keeps[head] = maxf(float(J.keeps.get(head, -INF)), float(pl.keep))
	return true


## The route metre a held platoon follower o (record b) is kept to while its leader stands and its body has not
## reached its line: the line (its claim is cut back to it); INF when it goes on.
static func line_cap(J: RefCounted, o: Variant, b: Dictionary) -> float:
	var h: Dictionary = J.held.get(o, {})
	if not h.has("lead") or not bool(h.get("follow", false)):
		return INF
	var line := float(h.line) - float(b.get("based", 0.0))
	h.erase("capped")
	if float(b.u) + float(b.hl) + Space.E_M > line + LINE_TOL:
		return INF
	var l: Variant = h.lead
	if not J.sp.bodies.has(l) or moving(J, l):
		return INF
	# (Junction.waits names the leader: the wait graph sees what holds it)
	h["capped"] = true
	return line



## The platoon grant of request o (find) when the order of its junction lets it go ({} else): every earlier request it
## would share space with (held behind by order in `waiting`, Junction.serve [owner, need, lead], or any request served
## before it this time, `left` [t, owner, need, eff]; need and own its need and body) is a request still waiting, refused
## (by L or C) by a body of its platoon or another granted body of the junction (it could not go now either way), and
## waiting under PASS_S. So a platoon goes before a crossing request only for PASS_S, never past a held follower's need,
## and stops at a request that is held by order or refused by a body standing at its line (that one goes first).
## (P2-1156) `pass_s` the bound (INF inside a signal phase's green); a request held by its phase is passed.
static func grant_of(J: RefCounted, o: Variant, b: Dictionary, k: int, j: int, end_u: float, gap: float, need: Array, own: Array, waiting: Array, left: Array, pass_s := PASS_S) -> Dictionary:
	var pl := find(J, o, b, k, j, end_u, gap)
	if pl.is_empty():
		return {}
	for w: Array in waiting:
		if J._clash(need, w[1], w[2], o, w[0]) and not J._clash(own, w[1], false, o, w[0]) and not J.reqs.has(w[0]):
			return {}
	for w: Array in left:
		if Space.same(w[1], o) or not J.reqs.has(w[1]) or str(J.reqs[w[1]].why) == "phase" or not J._clash(need, w[2], false, o, w[1]) or J._clash(own, w[2], false, o, w[1]):
			continue
		var q: Dictionary = J.reqs[w[1]]
		if float(J.now) - float(q.t) >= pass_s or not (str(q.why) in ["L", "C"]) or not ((pl.chain as Array).has(q.by) or J.held.has(q.by)):
			return {}
	return pl
