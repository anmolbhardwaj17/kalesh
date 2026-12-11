## (P2-1155) The debug hook traffic('chain', {id, depth}) of docs/GAME_HOOKS.md: on the live ring on the space ledger
## (traffic_space_ring.gd), what a standing body waits on, link by link: each body's piece, speed, wait and sideways
## offset (ofs, band), its junction request (path, why, by, asked and granted times) and the first thing in its claim's
## way (Space.room), and the rule that refuses it: "apart" (a pair whose lines never meet, traffic_follow.gd apart: the
## two bands do not fit in the gap), "opposite" (a two-way side pair), "shallow" (a same-way follow pair), "cross" (any
## other conflict pair), "lane" (one lane, L), "exit queue" (L on a piece after its last path, traffic_junction.gd
## exit_q), "order" (held behind an earlier request), "foreign" (a body the ring does not own: the player's car). Read
## only.
extends RefCounted

const Conf := preload("res://ai/traffic_conflicts.gd")
const Follow := preload("res://ai/traffic_follow.gd")
const JxOrder := preload("res://ai/traffic_jx_order.gd")


## The chain from body `id` (an agent id of the ring), at most `depth` links, stopping at a body seen before (a loop) or
## at nothing in the way. {on, chain: [link, ...], loop}.
static func chain(traffic: Node, id: Variant, depth := 8) -> Dictionary:
	var ls: Dictionary = traffic.opts.get("ls", {})
	if not ls.has("space"):
		return {"on": false, "chain": []}
	var sp: RefCounted = ls.space
	var jn: RefCounted = ls.jn
	var out := []
	var seen := {}
	var o: Variant = id
	var loop := false
	for _i in depth:
		if o == null:
			break
		if seen.has(str(o)):
			loop = true
			break
		seen[str(o)] = true
		var e := link(traffic, sp, jn, o)
		out.append(e)
		o = e.get("next")
	return {"on": true, "chain": out, "loop": loop}


## One link: body o's state, its request, its room, the refusing rule and the next body (`next`, null when none).
static func link(traffic: Node, sp: RefCounted, jn: RefCounted, o: Variant) -> Dictionary:
	var ag: Dictionary = (traffic.opts.ls.ag as Dictionary).get(o, {})
	var b: Dictionary = sp.bodies.get(o, {})
	var e := {"id": str(o), "kind": ag.get("kind", "foreign" if b.is_empty() else ""), "piece": ag.get("piece", ""),
		"speed": snappedf(float(ag.get("speed", 0.0)), 0.01), "wait": snappedf(float(ag.get("wait", 0.0)), 0.1),
		"ofs": snappedf(float(b.get("ofs", 0.0)), 0.01), "hw": float(b.get("hw", 0.0)), "u": snappedf(float(b.get("u", 0.0)), 0.1)}
	if b.is_empty():
		e["next"] = null
		return e
	# (P2-1140) the piece its rear stands on (a long body's tail left on a junction path)
	var rs: Array = sp.route_spans(b, float(b.rear), float(b.rear) + 0.01)
	e["rear"] = str(rs[0][0]) if not rs.is_empty() else ""
	var q: Dictionary = (jn.reqs as Dictionary).get(o, {})
	var next: Variant = null
	if not q.is_empty():
		e["req"] = {"path": str(q.get("path", "")), "why": str(q.get("why", "")), "by": str(q.get("by", ""))}
		(e.req as Dictionary).merge(JxOrder.times(jn, o))
		next = q.get("by")
		e["rule"] = _req_rule(sp, jn, b, q)
		# (P2-1156) held by its signal phase: the chain ends at the red light (by names the plan and the green phase)
		if str(q.get("why", "")) == "phase":
			next = null
			e["rule"] = "phase (%s)" % str(q.get("by", ""))
	elif (jn.held as Dictionary).has(o):
		e["held"] = JxOrder.times(jn, o)
		var h: Dictionary = jn.held[o]
		(e.held as Dictionary).merge({"path": str(h.path), "follow": bool(h.follow), "clear": bool(h.get("clear", false)), "lead": str(h.get("lead", ""))})
	# (P2-1140) how far its claim reaches past its body front, metres
	e["claim"] = snappedf(float(b.front) - float(b.u) - float(b.hl), 0.01)
	var rm: Dictionary = sp.room(o)
	e["room"] = {"m": snappedf(float(rm.get("m", 0.0)), 0.01), "by": str(rm.get("by", "")), "why": str(rm.get("why", "")), "piece": str(rm.get("piece", "")), "q": str(rm.get("q", ""))}
	if next == null:
		next = rm.get("by")
		if next != null:
			e["rule"] = _room_rule(sp, o, rm)
	e["next"] = next
	return e


## The rule of a junction request's refusal (serve keeps where: q.at [piece, other piece of a C pair]).
static func _req_rule(sp: RefCounted, jn: RefCounted, b: Dictionary, q: Dictionary) -> String:
	var why := str(q.get("why", ""))
	var at: Array = q.get("at", ["", ""])
	if why == "L":
		var k := (b.route as PackedStringArray).find(str(q.get("path", "")))
		if k >= 0 and jn.exit_q(b, jn.last_path(b, k), {"why": "L", "piece": str(at[0])}):
			return "exit queue (L on %s, after its last path)" % at[0]
		return "lane (L on %s)" % at[0]
	if why == "C":
		return _pair_rule(sp, b, str(at[0]), str(at[1]), q.get("by"))
	return why


## The rule that stops a body's claim (Space.room's hit).
static func _room_rule(sp: RefCounted, o: Variant, rm: Dictionary) -> String:
	var why := str(rm.get("why", ""))
	if why != "C":
		return str({"L": "lane", "foreign": "foreign"}.get(why, why))
	return _pair_rule(sp, sp.bodies.get(o, {}), str(rm.get("piece", "")), str(rm.get("q", "")), rm.get("by"))


## The kind of conflict pair (pid, q) that refused body record me, held by owner `by_o`.
static func _pair_rule(sp: RefCounted, me: Dictionary, pid: String, q: String, by_o: Variant) -> String:
	for c: Dictionary in Conf.of(sp.lanes.piece(pid)):
		if str(c.q) != q:
			continue
		var ap: Dictionary = Follow.apart(sp, pid, c)
		if not ap.is_empty():
			var by: Dictionary = sp.bodies.get(by_o, {})
			return "apart (gap %.2f m, bands %.2f + %.2f m)" % [float(ap.gap), Follow.band(me, float(ap.side)), Follow.band(by, float(ap.qside))]
		if not Follow.pair(sp, pid, c).is_empty():
			return "shallow (%s, %s)" % [pid, q]
		if not Follow.opp(sp, pid, c).is_empty():
			return "opposite (%s, %s)" % [pid, q]
		return "cross (%s, %s)" % [pid, q]
	return "C (%s, %s)" % [pid, q]
