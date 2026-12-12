## No two traffic bodies inside each other (P2-1085, the class fix of P2-958, 1013, 1015 and 1016): a headless soak of
## the live traffic ring on the real lane graphs of its three sites (the CP arc, the Ring Road south of ITO, the frame
## Ring Road by the ISBT), with the player's vehicle standing at the pin: 300 s of sim on 10 seeds each with
## KALESH_SOAK=full, 3 seeds x 60 s in the suite. Every second tick every pair of drawn boxes is measured with no inset:
## a pair over 0.05 m inside each other is an overlap. The separation guard (traffic_guard.gd) may hold a body still;
## one held 20 s is a dead lock, and so is one that stood 19 s not queued behind the player's vehicle (the live ring's
## 20 s stuck take-out would else hide one out of sight; from P2-1134 those within sight_m of the pin are kept). Counts
## are printed per site. Fails on
## main before the guard (10 seeds x 300 s: 1434, 127 and 3892 overlap checks at CP, ITO and the frame, worst 1.43 m):
## the rule list alone left cut-ins, bus sweeps and crossing paths at these sites.
## Judged at the CP arc and (P2-1094) the frame: ITO prints its counts as a report naming the tasks that close it
## (P2-1095, P2-1096), until P2-1096 judges all three again. Dead locks and guard holds are split by place (P2-1094): on a
## junction path (a piece of kind path, an f:jf id at the frame) or on a lane. A hold is on a junction path when the held
## body or the one holding it stands on one; a dead lock when its root (the loop, or the body standing with nothing ahead)
## does. At the frame the junction paths are judged and the lane counts printed, not judged here (P2-1096, the slide stop).
## (P2-1112) With no KALESH_SOAK_SPACE the soak follows the ring's default (ring.json space, false until P2-1132).
## (P2-1111) KALESH_SOAK_SPACE=1: the ring runs on the space ledger (traffic_space_ring.gd, --traffic-space=on) with
## its conflict table built round the site first; all three sites are judged: overlaps as above, and dead locks by the
## wait-for graph's classes (traffic_waits.gd audit.space): a loop that stood its LOOP_S (taken out, or in sight) is a
## dead lock, and so is a stop with no blocker (noBlocker); (P2-1112) no body stands HELD_S on a junction path. Loops, reroutes and the classes are printed, and every 2 s
## the bodies within MOVE_R of the pin and those rolling (medians printed, the scenario's count: not judged here).
## (P2-1134) In sight stands: the soak's sight point (opts.sight_at, the pin) stands for the camera in the ring's stuck
## take-out too (traffic_live.gd looked: a body within sight_m of it is never taken out stuck), so a stand past the ring's
## stuck_s shows. The longest stand of a body within sight_m of the pin is printed with its blocker chain and, on the
## space ledger, the longest junction request age in sight (traffic_jx_order.gd req_age, P2-1139); a stand in sight over
## STAND_BAR fails: 20 s at the CP arc and ITO, 40 s at the frame Ring Road (its lock ceiling, the scenario
## traffic_ring_frame_space standS 40, until refine row R-253 brings it to 20 s). (P2-1191) At the frame a stand over
## 40 s is judged by its chain (QUEUE_CEIL, space_chain.gd verdict): a queue prints on an R-253 line and passes up to
## 90 s; a loop, a stall, a stop with no blocker or a chain ending at no granted body fails. Every overlap row prints
## with its seed and site. KALESH_SOAK_MAKE_STAND=<s> holds one
## body near the pin still that long (its speed factor v0 at 0) to prove the check fails on a made stand. A body queued
## behind the player's standing vehicle (old ring: its chain of bodies ahead ends there; ledger: the wait graph's class
## foreign) is a stand the player makes: printed on its own line, not judged (a camera behind the car does not see it).
## The lanes come from the composite city's tiles (game/world/tiles_city/, gitignored): a checkout without them skips.
extends RefCounted

const Traffic := preload("res://ai/traffic.gd")
const TG := preload("res://ai/traffic_geo.gd")
const Lanes := preload("res://world/systems/lanes.gd")
const TileIndex := preload("res://world/streaming/tile_index.gd")
const TileReader := preload("res://world/streaming/tile_reader.gd")
const CityIndex := preload("res://world/streaming/city_index.gd")
const WorldFrame := preload("res://geo/world_frame.gd")
const SpawnPins := preload("res://world/spawn_pins.gd")
const Check := preload("res://tests/check.gd")
const Habits := preload("res://ai/traffic_habits.gd")
const Waits := preload("res://ai/traffic_waits.gd")
const SpaceRing := preload("res://ai/traffic_space_ring.gd")
const Live := preload("res://ai/traffic_live.gd")
const JxOrder := preload("res://ai/traffic_jx_order.gd")
const SpaceChain := preload("res://debug/space_chain.gd")

const SITES := ["cp_inner_circle", "ito_flyover_south", "frame_ring_road_isbt"]
## Sim seconds a seed runs, and the seeds a site runs: the full soak (KALESH_SOAK=full, about 11 minutes on a loaded
## machine, past the suite's cap) and the form the suite runs by default.
const SOAK_S := 300.0
const SEEDS := 10
const QUICK_S := 60.0
const QUICK_SEEDS := 3
const DT := 1.0 / 60.0
## A pair deeper inside each other than this (boxes as drawn, no inset) is an overlap, metres.
const OVER_M := 0.05
## A body the guard holds still longer than this is a dead lock, seconds.
const HELD_S := 20.0
## A body that stands this long (a.wait) is a dead lock unless it queues behind the player's standing vehicle: just
## under the live ring's stuck take-out (ring.json stuck_s 20, which takes one out of sight and would else hide it).
const STAND_S := 19.0
## (P2-1134) A body within sight_m of the pin standing longer than this fails the soak, seconds by site; a site not
## listed takes STAND_BAR_S. The frame's 40 s is its lock ceiling (traffic_ring_frame_space standS 40) until R-253.
const STAND_BAR := {"cp_inner_circle": 20.0, "ito_flyover_south": 20.0, "frame_ring_road_isbt": 40.0}
const STAND_BAR_S := 20.0
## (P2-1191, R-253, decisions.md 2026-12-12) A site listed here judges a stand in sight over its bar by its chain
## (game/debug/space_chain.gd verdict): a queue (the chain ends at a granted, moving or foreign body) passes and prints
## an R-253 line; a lock (a loop, a stall, a stop with no blocker, a chain that ends at no granted body) fails; any stand
## over the ceiling fails. The frame's 90 s is its request age lock ceiling (reqAgeS 90, P2-1139). Seconds.
const QUEUE_CEIL := {"frame_ring_road_isbt": 90.0}
## (P2-1134) The longest stand in sight is printed with its chain once it reaches this, seconds (the scenario's 15 s).
const CHAIN_S := 15.0
## (P2-1191) Links a stand's chain is followed for its verdict (past it: "depth reached", not a queue).
const CHAIN_DEPTH := 30
## (P2-1134) A made stand (KALESH_SOAK_MAKE_STAND): from this sim time, the first body rolling within MAKE_R of the pin.
const MAKE_T := 10.0
const MAKE_R := 80.0
## (P2-1111) Bodies within this of the pin are counted every 2 s, and those rolling (over 0.5 m/s), metres.
const MOVE_R := 120.0
## Tiles whose middle lies within this of the site are read (the ring's drop_m, 240 m, plus a tile).
const READ_M := 520.0

var t: RefCounted
var tree: SceneTree

static var _index: RefCounted = null


## (while tuning: KALESH_SOAK_S and KALESH_SOAK_SEEDS shorten the soak, KALESH_SOAK_SITE picks a site; the test's own numbers are SOAK_S and SEEDS)
static func _soak_s() -> float:
	var e := OS.get_environment("KALESH_SOAK_S")
	return float(e) if e != "" else (SOAK_S if OS.get_environment("KALESH_SOAK") == "full" else QUICK_S)


## (P2-1111) The soak runs the ring on the space ledger: KALESH_SOAK_SPACE=1 or 0 picks, else the ring's default
## (ring.json space, false until the flip task P2-1132).
static func _space() -> bool:
	var e := OS.get_environment("KALESH_SOAK_SPACE")
	return e == "1" if e != "" else SpaceRing.wanted(PackedStringArray())


static func _seeds() -> int:
	var e := OS.get_environment("KALESH_SOAK_SEEDS")
	return int(e) if e != "" else (SEEDS if OS.get_environment("KALESH_SOAK") == "full" else QUICK_SEEDS)


## (P2-1134) The stand bar of a site, seconds.
static func stand_bar(pin_id: String) -> float:
	return float(STAND_BAR.get(pin_id, STAND_BAR_S))


## (P2-1134) The failure text of a stand in sight at a site ("" when it passes, pure): over the bar fails, the bar
## itself does not; a negative or missing stand (no body stood in sight) never fails. (P2-1191) At a site of QUEUE_CEIL
## a stand over the bar passes when its chain's verdict is a queue, up to the ceiling; over the ceiling it fails.
static func stand_fail(pin_id: String, stand_s: float, at := "", verdict := "") -> String:
	var bar := stand_bar(pin_id)
	if stand_s <= bar:
		return ""
	if QUEUE_CEIL.has(pin_id):
		var ceil_s := float(QUEUE_CEIL[pin_id])
		if stand_s > ceil_s:
			return "%s: a body within sight of the pin stood %.1f s, over the %.0f s ceiling (%s)" % [pin_id, stand_s, ceil_s, at]
		if verdict.begins_with("queue"):
			return ""
		return "%s: a body within sight of the pin stood %.1f s, over %.0f s, and its chain is not a queue: %s (%s)" % [pin_id, stand_s, bar, verdict if verdict != "" else "no chain read", at]
	return "%s: a body within sight of the pin stood %.1f s, over %.0f s (%s)" % [pin_id, stand_s, bar, at]


## (P2-1191) True when a stand over the bar at this site is an R-253 queue row (printed, not failed).
static func queue_row(pin_id: String, stand_s: float, verdict: String) -> bool:
	return QUEUE_CEIL.has(pin_id) and stand_s > stand_bar(pin_id) and stand_fail(pin_id, stand_s, "", verdict) == ""


## (P2-1192) The frame's known residue, the lane drop lock P2-1193 root-causes and P2-1194 fixes: a failed stand or dead
## lock row is marked "at the lane drop" when its own bodies stand on these pieces, "queued behind the lane drop" when
## only its chain reaches them, else "not at the lane drop". `own` is the row's own text, `chain` its chain.
const LANE_DROP := ["f:s1841.4:1", "f:s1841.5:2"]
static func lane_drop_mark(own: String, chain: String) -> String:
	for p: String in LANE_DROP:
		if p in own:
			return "at the lane drop"
	for p: String in LANE_DROP:
		if p in chain:
			return "queued behind the lane drop"
	return "not at the lane drop"


## (KALESH_SOAK_MAKE_STAND, seconds; 0 when unset) How long the made stand holds its body still.
static func _make_s() -> float:
	var e := OS.get_environment("KALESH_SOAK_MAKE_STAND")
	return maxf(0.0, float(e)) if e != "" else 0.0


## (P2-1134) The blocker chain of a body standing in sight: {line, behind}. line: on the space ledger the wait chain
## (game/debug/space_chain.gd, as traffic('chain')), on the old ring the chain of bodies ahead (a.ld, _stand_chain).
## behind: it queues behind the player's standing vehicle (space ledger: the wait graph's class foreign; old ring: its
## chain ends at the player's vehicle or one nobody drives), a stand the player makes, printed and not judged.
static func _chain_of(traffic: Node, lanes: RefCounted, a: Dictionary) -> Dictionary:
	var ls: Dictionary = traffic.opts.get("ls", {})
	if ls.has("jn"):
		var ch: Dictionary = SpaceChain.chain(traffic, a.id, CHAIN_DEPTH)
		var links: Array[String] = []
		for e: Dictionary in ch.get("chain", []):
			var req: Dictionary = e.get("req", {})
			var rm: Dictionary = e.get("room", {})
			links.append("%s %s on %s v %.2f wait %.1f%s room %s%s" % [e.id, e.kind, e.piece, float(e.speed), float(e.wait),
				" req %s/%s asked %s" % [req.get("why", ""), req.get("by", ""), req.get("askedAt", "")] if not req.is_empty() else "",
				"%s/%s" % [rm.get("why", ""), rm.get("by", "")] if not rm.is_empty() else "-", " [%s]" % e.rule if e.has("rule") else ""])
		var cls := str((ls.wt.classes as Dictionary).get(a.id, ""))
		# (P2-1191) the chain's verdict, invariant A's stalled bodies read as a lock
		var stalled := {}
		for row: Dictionary in ls.get("stallList", []):
			stalled[str(row.get("id", ""))] = true
		var vd := SpaceChain.verdict(ch, stalled)
		return {"line": " -> ".join(links) + (" (loop)" if bool(ch.get("loop", false)) else "") + " (class %s; %s)" % [cls, vd], "behind": cls == Waits.FOREIGN, "verdict": vd}
	var sc := _stand_chain(traffic, lanes, a)
	if str(sc.why) == "":
		return {"line": "%s %s on %s: queued behind the player's vehicle or one nobody drives" % [a.id, a.kind, a.piece], "behind": true, "verdict": ""}
	return {"line": str(sc.why), "behind": false, "verdict": ""}


## The lane graph round a world point, read straight from the tiles (no meshes, no colliders).
func _lanes_round(index: RefCounted, at: Vector2) -> RefCounted:
	var lanes: RefCounted = Lanes.new()
	var keys: Array[Vector2i] = []
	for key: Vector2i in index.tiles:
		if Vector2((key.x + 0.5) * index.size - at.x, (key.y + 0.5) * index.size - at.y).length() < READ_M:
			keys.append(key)
			lanes.prefix[key] = CityIndex.lane_prefix(index, key)
	lanes.add_bridges(index.bridges)
	for key in keys:
		var tile: Dictionary = TileReader.read(index.path(key))
		if tile.ok:
			var part: Variant = lanes.prepare(tile)
			lanes.attach(tile, part)
	return lanes


## One seed at one site: the live ring round `at` for SOAK_S of sim. {over, worst, overList, heldMaxS, agents, guard}.
func _soak(lanes: RefCounted, at: Vector2, stand: Dictionary, seed: int, pin_id := "") -> Dictionary:
	var clock: Node = tree.root.get_node_or_null("SimClock")
	var t_was := float(clock.t) if clock != null else 0.0
	var traffic: Node3D = Traffic.new()
	traffic.setup(lanes, null)
	tree.root.add_child(traffic)
	# the soak steps the traffic itself (the clock's tick would step it too on an engine frame)
	if clock != null and clock.sim_tick.is_connected(traffic._tick):
		clock.sim_tick.disconnect(traffic._tick)
	# the player's vehicle standing at the pin, as in the scenarios (the live ring reads a standing one as a vehicle
	# nobody drives: the traffic behind it moves over and edges round it)
	var car := Node3D.new()
	car.add_to_group("vehicles")
	tree.root.add_child(car)
	car.global_transform = Transform3D(Basis.looking_at(Vector3(sin(stand.heading), 0.0, -cos(stand.heading)), Vector3.UP), stand.pos)
	traffic.start({"live": true, "seed": seed, "at": [at.x, at.y], "space": _space(), "build": "now"})
	traffic.opts["at"] = Vector3(at.x, 0.0, at.y)
	# (P2-1111) on the ledger the bodies within the ring's sight_m of the pin count as seen (no camera headless): a loop
	# there standing the wait graph's LOOP_S is a dead lock, as in play
	traffic.opts["sight_at"] = Vector3(at.x, 0.0, at.y)
	var out := {"over": 0, "worst": 0.0, "overList": [], "heldMaxS": 0.0, "agents": 0, "dead": 0, "deadList": [],
		"held": {"jx": 0.0, "lane": 0.0}, "heldAt": {"jx": "", "lane": ""}, "deads": {"jx": 0, "lane": 0}, "deadLists": {"jx": [], "lane": []}, "near": [], "rolling": [],
		"sight": {"s": 0.0, "at": "", "chain": "", "over": 0}, "behind": {"s": 0.0, "at": "", "chain": ""}, "age": {"s": 0.0, "at": "", "on": false}, "made": {}, "pin": pin_id, "peaks": {}}
	# (P2-1134) the in sight stands: bodies within sight_m of the pin, each counted once over its site's bar
	var sight_m := float(Live.cfg().sight_m)
	var eye: Vector3 = traffic.opts.sight_at
	var make_s := _make_s()
	var made: Dictionary = {}
	var ticks := int(_soak_s() / DT)
	var tick_us := 0
	var look_us := 0
	var trace := OS.get_environment("KALESH_SOAK_TRACE") != ""
	var prev := {}
	var traced := 0
	for k in ticks:
		if clock != null:
			clock.t = float(clock.t) + DT
		var snap := {}
		if trace:
			for a: Dictionary in traffic.agents:
				snap[a.id] = {"dp": a.get("dp", a.p), "piece": a.piece, "s": a.s, "lat": a.lat}
		var u0 := Time.get_ticks_usec()
		traffic._tick(DT)
		if trace:
			traced = _trace(traffic, lanes, snap, prev, k, traced)
		tick_us += Time.get_ticks_usec() - u0
		if k % 2 != 0:
			continue
		u0 = Time.get_ticks_usec()
		var n := mini((traffic.agents as Array).size(), (traffic.bodies as Array).size())
		out.agents = maxi(int(out.agents), n)
		for hit: Array in TG.overlaps(traffic.bodies, n, traffic.grid, Traffic.CELL_M, 0.0):
			var A: Dictionary = traffic.bodies[int(hit[0])]
			var B: Dictionary = traffic.bodies[int(hit[1])]
			# (spawned this tick, not drawn yet: only drawn bodies count)
			if float(hit[2]) <= OVER_M or A.has("dead") or B.has("dead"):
				continue
			out.over = int(out.over) + 1
			out.worst = maxf(float(out.worst), float(hit[2]))
			# (P2-1191) every row, no cap: the soak's summary line keeps the count and the worst
			out.overList.append("%s/%s %.2f m t %.1f on %s, %s (ids %s, %s)" % [A.kind, B.kind, float(hit[2]), k * DT, A.piece, B.piece, A.get("id", "-"), B.get("id", "-")])
		_sight_look(traffic, lanes, out, eye, sight_m, k * DT)
		if _space():
			_dead_loops(traffic, out, k * DT)
		if make_s > 0.0:
			made = _make_stand(traffic, made, at, make_s, k * DT)
		for a: Dictionary in traffic.agents:
			var gh := float(a.get("gh", 0.0))
			out.heldMaxS = maxf(float(out.heldMaxS), gh)
			if gh > 1.0 and gh > minf(float(out.held.jx), float(out.held.lane)):
				var hb := _by_id(traffic, int(a.get("gb", -1)))
				var hp := "jx" if _on_path(lanes, a) or _on_path(lanes, hb) else "lane"
				if gh > float(out.held[hp]):
					out.held[hp] = gh
					out.heldAt[hp] = "%s %s on %s by %s %s on %s, t %.1f" % [a.id, a.kind, a.piece, hb.get("id", a.get("gb", -1)), hb.get("kind", "-"), hb.get("piece", "-"), k * DT]
			out.waitMax = maxf(float(out.get("waitMax", 0.0)), float(a.get("wait", 0.0)))
			if not _space() and float(a.get("wait", 0.0)) >= STAND_S and not a.has("dl"):
				a["dl"] = true
				var ch := _stand_chain(traffic, lanes, a)
				if str(ch.why) != "":
					var place := "jx" if bool(ch.jx) else "lane"
					out.dead = int(out.get("dead", 0)) + 1
					out.deads[place] = int(out.deads[place]) + 1
					if (out.deadList as Array).size() < 8:
						out.deadList.append("t %.1f %s" % [k * DT, ch.why])
					if (out.deadLists[place] as Array).size() < 8:
						out.deadLists[place].append("t %.1f %s" % [k * DT, ch.why])
		# (P2-1111) every 2 s: the bodies within MOVE_R of the pin and those of them rolling (the scenario's count)
		if k % 120 == 0 and k * DT >= 10.0:
			var near := 0
			var rolling := 0
			for a: Dictionary in traffic.agents:
				if not a.has("dead") and Vector2((a.p as Vector3).x - at.x, (a.p as Vector3).z - at.y).length() < MOVE_R:
					near += 1
					if float(a.speed) > 0.5:
						rolling += 1
			(out.near as Array).append(near)
			(out.rolling as Array).append(rolling)
		look_us += Time.get_ticks_usec() - u0
	# (P2-1134) each body's longest stand in sight into the judged one and the one behind the player's vehicle
	for pk: Dictionary in (out.peaks as Dictionary).values():
		var rec: Dictionary = out.behind if bool(pk.behind) else out.sight
		if float(pk.s) > float(rec.s):
			rec.s = float(pk.s)
			rec.at = pk.at
			rec.chain = pk.chain
			rec["verdict"] = str(pk.get("verdict", ""))
	_judge_peaks(out)
	if not made.is_empty():
		var ma: Dictionary = made.a
		out.made = {"id": ma.id, "kind": ma.kind, "heldS": snappedf(float(made.get("peak", 0.0)), 0.1), "goneByEnd": ma.has("dead"), "from": snappedf(float(made.t0), 0.1)}
	out["tickMs"] = tick_us / 1000.0 / maxf(1.0, ticks)
	out["lookMs"] = look_us / 1000.0 / maxf(1.0, ticks)
	out["guard"] = (traffic.audit as Dictionary).get("guard", {})
	out["space"] = (traffic.audit as Dictionary).get("space", {})
	out["putDown"] = int(traffic.audit.putDown)
	out["stuckOut"] = int((traffic.audit.despawned as Dictionary).get("stuck", 0))
	var ls: Dictionary = traffic.opts.get("ls", {})
	out["jxS"] = float(ls.get("junctionMaxS", 0.0))
	out["jxWhy"] = "%s %s" % [ls.get("junctionAt", ""), ls.get("junctionWhy", {})]
	traffic.stop()
	traffic.free()
	car.free()
	if clock != null:
		clock.t = t_was
	return out


## (P2-1191) Each body's longest stand in sight (out.peaks), not behind the player's vehicle, judged by its site's rule
## (stand_fail with its chain's verdict): sight.over counts the failed, sight.fails their texts, sight.queues the R-253
## rows (a queue over the bar, under the ceiling) as {s, at, chain}.
static func _judge_peaks(out: Dictionary) -> void:
	var sg: Dictionary = out.sight
	var pin := str(out.get("pin", ""))
	sg["fails"] = []
	sg["queues"] = []
	for pk: Dictionary in (out.peaks as Dictionary).values():
		if bool(pk.behind):
			continue
		var f := stand_fail(pin, float(pk.s), "%s; chain %s" % [pk.at, pk.chain], str(pk.get("verdict", "")))
		if f != "":
			sg.over = int(sg.over) + 1
			(sg.fails as Array).append(f)
		elif queue_row(pin, float(pk.s), str(pk.get("verdict", ""))):
			(sg.queues as Array).append({"s": float(pk.s), "at": pk.at, "chain": pk.chain})


## (P2-1134) One look at the bodies within sight_m of the soak's sight point: the longest stand (a.wait) with its chain
## and each body's longest stand (out.peaks, judged at the seed's end), marked when it queues behind the player's
## standing vehicle (out.behind, printed, not judged); on the space ledger the longest junction request age. A body standing
## CHAIN_S or more has its chain read at most once a second (_chain_of); the made stand's body is always judged.
func _sight_look(traffic: Node, lanes: RefCounted, out: Dictionary, eye: Vector3, sight_m: float, now: float) -> void:
	var ls: Dictionary = traffic.opts.get("ls", {})
	var jn: Variant = ls.get("jn")
	for a: Dictionary in traffic.agents:
		if a.has("dead") or not Live.near_eye(eye, a.p, sight_m):
			continue
		var w := float(a.get("wait", 0.0))
		if w >= CHAIN_S and now - float(a.get("sq", -INF)) >= 1.0:
			var ch := _chain_of(traffic, lanes, a)
			a["sq"] = now
			a["sqp"] = bool(ch.behind) and not a.has("made")
			a["sch"] = str(ch.line)
			a["scv"] = str(ch.get("verdict", ""))
		var behind := w >= CHAIN_S and bool(a.get("sqp", false))
		# each body's longest stand, with its class and chain verdict then (a body is classed once it has stood CHAIN_S);
		# (P2-1191) judged from these peaks at the end of the seed (_judge_peaks)
		var pk: Dictionary = (out.peaks as Dictionary).get(a.id, {})
		if w > float(pk.get("s", 0.0)):
			(out.peaks as Dictionary)[a.id] = {"s": w, "behind": behind, "at": "%s %s on %s, t %.1f" % [a.id, a.kind, a.piece, now],
				"chain": str(a.get("sch", "")) if w >= CHAIN_S else "", "verdict": str(a.get("scv", "")) if w >= CHAIN_S else ""}
		if jn != null:
			var ra := JxOrder.req_age(jn, a.id, float(traffic.now))
			if ra > float(out.age.s):
				out.age = {"s": ra, "at": "%s %s on %s asking %s, t %.1f" % [a.id, a.kind, a.piece, ((jn.reqs as Dictionary)[a.id] as Dictionary).get("path", ""), now], "on": true}
	if jn != null:
		out.age.on = true


## (P2-1192) Each wait graph loop the moment it counts as a dead lock (traffic_waits.gd L.dead, in sight), once, with
## its members' kinds and pieces and the first member's chain, into out.deadLoops (no cap).
func _dead_loops(traffic: Node, out: Dictionary, now: float) -> void:
	var wt: Variant = (traffic.opts.get("ls", {}) as Dictionary).get("wt")
	if wt == null:
		return
	var seen: Dictionary = out.get("deadSeen", {})
	out["deadSeen"] = seen
	for key: String in (wt.loops as Dictionary):
		var L: Dictionary = wt.loops[key]
		var tag := "%s@%.1f" % [key, float(L.since)]
		if not bool(L.dead) or seen.has(tag):
			continue
		seen[tag] = true
		var who: Array[String] = []
		var first := {}
		for m: Variant in L.members:
			var b := {}
			for a: Dictionary in traffic.agents:
				if str(a.id) == str(m):
					b = a
					break
			if first.is_empty() and not b.is_empty():
				first = b
			who.append("%s %s on %s" % [m, b.get("kind", "-"), b.get("piece", "-")])
		var chain := str(SpaceChain.chain(traffic, first.id, CHAIN_DEPTH).get("chain", [])) if not first.is_empty() else ""
		if not out.has("deadLoops"):
			out["deadLoops"] = []
		(out.deadLoops as Array).append({"own": ", ".join(who), "chain": chain, "line": "t %.1f loop since %.1f: %s; chain %s" % [now, float(L.since), ", ".join(who), chain]})


## (P2-1134, KALESH_SOAK_MAKE_STAND) The made stand: from MAKE_T the first body rolling within MAKE_R of the pin has its
## speed factor v0 set to 0, so it brakes to a stand by the ring's own rules, until it has stood `make_s`; then v0 is
## given back. {a, v0, t0, peak, done} once chosen.
static func _make_stand(traffic: Node, made: Dictionary, at: Vector2, make_s: float, now: float) -> Dictionary:
	if made.is_empty():
		if now < MAKE_T:
			return made
		for a: Dictionary in traffic.agents:
			if not a.has("dead") and float(a.speed) > 1.0 and Vector2((a.p as Vector3).x - at.x, (a.p as Vector3).z - at.y).length() < MAKE_R:
				made = {"a": a, "v0": float(a.v0), "t0": now, "peak": 0.0, "done": false}
				a.v0 = 0.0
				a["made"] = true
				break
		return made
	var ma: Dictionary = made.a
	made.peak = maxf(float(made.peak), float(ma.get("wait", 0.0)))
	if not bool(made.done) and (float(made.peak) >= make_s or ma.has("dead")):
		made.done = true
		ma.v0 = float(made.v0)
	return made


## (KALESH_SOAK_TRACE=1, while hunting a fault) After one tick: each pair that went deeper into each other (TRACE, both
## bodies' step) and each body that moved over 3 m in the tick (JUMP, the link it took). Fills `prev` with this tick's
## pairs; returns the lines printed so far (at most about 12 a seed).
static func _trace(traffic: Node, lanes: RefCounted, snap: Dictionary, prev: Dictionary, k: int, traced: int) -> int:
	var now_over := {}
	var nn := mini((traffic.agents as Array).size(), (traffic.bodies as Array).size())
	for hit: Array in TG.overlaps(traffic.bodies, nn, traffic.grid, Traffic.CELL_M, 0.0):
		var A: Dictionary = traffic.bodies[int(hit[0])]
		var B: Dictionary = traffic.bodies[int(hit[1])]
		if float(hit[2]) <= OVER_M or A.has("dead") or B.has("dead"):
			continue
		var key := "%s-%s" % [A.get("id", -1), B.get("id", -1)]
		now_over[key] = float(hit[2])
		if float(prev.get(key, 0.0)) + 0.01 < float(hit[2]) and traced < 6:
			traced += 1
			print("TRACE t %.3f tick %d depth %.3f (was %.3f)" % [k * DT, int(traffic.audit.ticks), float(hit[2]), float(prev.get(key, 0.0))])
			for X: Dictionary in [A, B]:
				var sn: Dictionary = snap.get(X.get("id", -2), {})
				var dpn: Vector3 = X.get("dp", X.p)
				print("   id %s %s far %s moved %.3f piece %s->%s s %s->%.2f lat %s->%.2f speed %.2f gh %.2f" % [X.get("id", -1), X.get("kind", "?"), X.get("far", "-"),
					dpn.distance_to(sn.get("dp", dpn)), sn.get("piece", "-"), X.get("piece", ""), sn.get("s", "-"), float(X.get("s", 0.0)), sn.get("lat", "-"), float(X.get("lat", 0.0)), float(X.get("speed", 0.0)), float(X.get("gh", 0.0))])
	for X: Dictionary in traffic.agents:
		var sn2: Dictionary = snap.get(X.id, {})
		if sn2.is_empty() or traced > 12:
			continue
		var mv := (X.get("dp", X.p) as Vector3).distance_to(sn2.dp)
		if mv > 3.0:
			traced += 1
			var p0: Dictionary = lanes.piece(str(sn2.piece))
			print("JUMP id %s %s %.1f m: %s (len %.1f, next %s) -> %s" % [X.id, X.kind, mv, sn2.piece, float(p0.get("length", 0)), p0.get("next", []), X.piece])
	prev.clear()
	prev.merge(now_over)
	return traced


## True when body `a` stands on a junction path (a lane piece of kind path).
static func _on_path(lanes: RefCounted, a: Dictionary) -> bool:
	return not a.is_empty() and str((lanes.piece(str(a.get("piece", ""))) as Dictionary).get("kind", "")) == "path"


static func _by_id(traffic: Node, id: int) -> Dictionary:
	for b: Dictionary in traffic.agents:
		if int(b.id) == id:
			return b
	return {}


## A body standing STAND_S: {why, jx}. why is "" when it queues behind the player's vehicle or one nobody drives (its
## chain of bodies ahead, a.ld from traffic_guard.gd unlock, ends there), else the chain that holds it (a dead lock: a
## loop of bodies each waiting on the next, or one standing with nothing ahead, held by a join or a sweep rule). jx: the
## root stands on a junction path (a loop with any body on one, or the last body of the chain on one).
static func _stand_chain(traffic: Node, lanes: RefCounted, a: Dictionary) -> Dictionary:
	var by_id := {}
	for b: Dictionary in traffic.agents:
		by_id[int(b.id)] = b
	var chain: Array[String] = []
	var seen := {}
	var at: Dictionary = a
	var loop: Array[Dictionary] = []
	var jx := false
	for n in 30:
		chain.append("%s %s %s s %.1f v %.2f wait %.1f gh %.1f free %.2f by %s" % [at.id, at.kind, at.piece, float(at.s), float(at.speed), float(at.wait), float(at.get("gh", 0.0)), float(at.get("free", 0.0)), at.get("lim", "-")])
		seen[int(at.id)] = true
		loop.append(at)
		var ld := int(at.get("ld", -1))
		if ld == -2:
			return {"why": "", "jx": false}
		jx = _on_path(lanes, at)
		if ld < 0 or not by_id.has(ld):
			chain.append("(ld %d)" % ld)
			break
		if float((by_id[ld] as Dictionary).get("speed", 0.0)) > 0.3:
			var m: Dictionary = by_id[ld]
			chain.append("moving %s %s %s s %.1f v %.2f" % [m.id, m.kind, m.piece, float(m.s), float(m.speed)])
			break
		if seen.has(ld):
			chain.append("(loop to %d)" % ld)
			# the loop's bodies: from the one it closes on to the end of the chain
			var from := loop.find(by_id[ld])
			for b: Dictionary in loop.slice(maxi(0, from)):
				jx = jx or _on_path(lanes, b)
			break
		at = by_id[ld]
	return {"why": " -> ".join(chain), "jx": jx}


## One site's soak. `open_by` "" judges it (CP); else its counts are printed as a report, still open, naming the tasks
## that close them (P2-1085 piece 1 proves the guard at CP; ITO and the frame come back with their own tasks).
## `lanes_by` (the frame, P2-1094): overlaps judged everywhere, dead locks, holds and stands on junction paths only; the
## lane counts printed as not judged here, naming the task that closes them.
func _site(pin_id: String, open_by := "", lanes_by := "") -> void:
	var only := OS.get_environment("KALESH_SOAK_SITE")
	if only != "" and not only in pin_id:
		t.skip("KALESH_SOAK_SITE=%s" % only)
		return
	if _index == null:
		_index = TileIndex.open(CityIndex.CITY_DIR)
	if _index.error != "" or str(_index.stage) != "city":
		t.skip("no composite city tiles here (%s): npm run rimtiles in the main checkout" % _index.error)
		return
	var pin: Dictionary = (SpawnPins.load_all().get("pins", {}) as Dictionary).get(pin_id, {})
	t.ok(not pin.is_empty(), "the pin %s is known" % pin_id)
	if pin.is_empty():
		return
	var w: Dictionary = WorldFrame.from_index(_index.raw).geo_to_world(float(pin.lat), float(pin.lon))
	var at := Vector2(float(w.x), float(w.z))
	var lanes := _lanes_round(_index, at)
	t.ok(not lanes.near(at.x, at.y, 30.0).is_empty(), "%s: lanes round the pin (%d pieces read)" % [pin_id, lanes.pieces.size()])
	var stand: Dictionary = lanes.snap(at.x, at.y, deg_to_rad(float(pin.get("headingDeg", 0.0))), 30.0)
	t.ok(not stand.is_empty(), "%s: a lane under the pin for the player's standing vehicle" % pin_id)
	if stand.is_empty():
		return
	var t0 := Time.get_ticks_msec()
	var over := 0
	var worst := 0.0
	var held := 0.0
	var list: Array = []
	var holds := 0
	var most := 0
	var put := 0
	var tick_ms := 0.0
	var worst_hold := ""
	var look_ms := 0.0
	var jx := 0.0
	var jx_why := ""
	var stuck_out := 0
	var unlocks := 0
	var backs := 0
	var dead := 0
	var dead_list: Array = []
	var wait_max := 0.0
	var by_place := {"jx": {"dead": 0, "held": 0.0, "at": "", "list": []}, "lane": {"dead": 0, "held": 0.0, "at": "", "list": []}}
	var seed0 := int(OS.get_environment("KALESH_SOAK_SEED0")) if OS.get_environment("KALESH_SOAK_SEED0") != "" else 7
	var sight := {"s": 0.0, "at": "", "chain": "", "over": 0, "verdict": "", "fails": [], "queues": []}
	var behind := {"s": 0.0, "at": "", "chain": ""}
	var age := {"s": 0.0, "at": "", "on": false}
	var mades: Array[String] = []
	var dead_loops: Array[String] = []
	var spc := {"near": [], "rolling": [], "loops": 0, "rerouted": 0, "takenOut": 0, "deadLocks": 0, "noBlocker": 0, "queuedForeign": 0, "stuckOut": 0, "stepUs": 0, "steps": 0, "lists": [], "build": [], "stall": 0, "stallList": []}
	for seed in _seeds():
		var r := _soak(lanes, at, stand, seed0 + seed, pin_id)
		var rs: Dictionary = r.space
		var rg: Dictionary = r.sight
		sight.over = int(sight.over) + int(rg.over)
		if float(rg.s) > float(sight.s):
			sight.s = float(rg.s)
			sight.at = "seed %d %s" % [seed0 + seed, rg.at]
			sight.chain = str(rg.chain)
			sight.verdict = str(rg.get("verdict", ""))
		for f: String in rg.get("fails", []):
			(sight.fails as Array).append("seed %d %s" % [seed0 + seed, f])
		for d: Dictionary in r.get("deadLoops", []):
			dead_loops.append("seed %d %s [%s]" % [seed0 + seed, d.line, lane_drop_mark(str(d.own), str(d.chain))])
		for q: Dictionary in rg.get("queues", []):
			(sight.queues as Array).append({"s": float(q.s), "line": "seed %d stand %.1f s %s; chain %s" % [seed0 + seed, float(q.s), q.at, q.chain]})
		if float(r.behind.s) > float(behind.s):
			behind.s = float(r.behind.s)
			behind.at = "seed %d %s" % [seed0 + seed, r.behind.at]
			behind.chain = str(r.behind.chain)
		age.on = bool(age.on) or bool(r.age.on)
		if float(r.age.s) > float(age.s):
			age.s = float(r.age.s)
			age.at = "seed %d %s" % [seed0 + seed, r.age.at]
		if not (r.made as Dictionary).is_empty():
			mades.append("seed %d %s" % [seed0 + seed, r.made])
		for key: String in ["loops", "rerouted", "takenOut", "deadLocks", "noBlocker", "queuedForeign", "stuckOut", "stepUs", "steps", "stall"]:
			spc[key] = int(spc[key]) + int(rs.get(key, 0))
		for row: Variant in rs.get("stallList", []):
			if (spc.stallList as Array).size() < 4:
				spc.stallList.append("seed %d %s" % [seed0 + seed, row])
		for row: Variant in (rs.get("noBlockerList", []) as Array) + (rs.get("loopList", []) as Array):
			if (spc.lists as Array).size() < 6:
				spc.lists.append("seed %d %s" % [seed0 + seed, row])
		if rs.has("build"):
			spc.build.append(rs.build.pieces)
		spc.near.append_array(r.near)
		spc.rolling.append_array(r.rolling)
		over += int(r.over)
		worst = maxf(worst, float(r.worst))
		held = maxf(held, float(r.heldMaxS))
		holds += int((r.guard as Dictionary).get("holds", 0))
		unlocks += int((r.guard as Dictionary).get("unlocks", 0))
		backs += int((r.guard as Dictionary).get("backs", 0))
		if float(r.heldMaxS) >= held and float(r.heldMaxS) > 2.0:
			worst_hold = "seed %d %s" % [seed0 + seed, (r.guard as Dictionary).get("at", [])]
		if float(r.jxS) > jx:
			jx = float(r.jxS)
			jx_why = "seed %d %s" % [seed0 + seed, r.jxWhy]
		most = maxi(most, int(r.agents))
		put += int(r.putDown)
		stuck_out += int(r.stuckOut)
		dead += int(r.dead)
		for s2: String in r.deadList:
			if dead_list.size() < 8:
				dead_list.append("seed %d %s" % [seed0 + seed, s2])
		wait_max = maxf(wait_max, float(r.get("waitMax", 0.0)))
		for place: String in ["jx", "lane"]:
			var bp: Dictionary = by_place[place]
			bp.dead = int(bp.dead) + int(r.deads[place])
			if float(r.held[place]) > float(bp.held):
				bp.held = float(r.held[place])
				bp.at = "seed %d %s" % [seed0 + seed, r.heldAt[place]]
			for s4: String in r.deadLists[place]:
				if (bp.list as Array).size() < 8:
					bp.list.append("seed %d %s" % [seed0 + seed, s4])
		tick_ms += float(r.tickMs) / _seeds()
		look_ms += float(r.lookMs) / _seeds()
		for s: String in r.overList:
			list.append("seed %d %s" % [seed0 + seed, s])
	print("    %s: %d seeds x %d s: overlaps over %.2f m %d (worst %.2f m), guard holds %d, longest hold %.1f s, agents up to %d, put down %d, tick %.3f ms (the soak's own look %.3f ms), %s, %.1f s wall" % [
		pin_id, _seeds(), int(_soak_s()), OVER_M, over, worst, holds, held, most, put, tick_ms, look_ms, str(Check.machine_load().line), (Time.get_ticks_msec() - t0) / 1000.0])
	# (P2-1191) every overlap row with its seed and site
	for s: String in list:
		print("      overlap at %s: %s" % [pin_id, s])
	if worst_hold != "":
		print("      longest hold: " + worst_hold)
	print("      longest stand on a junction path %.1f s: %s" % [jx, jx_why])
	print("      mutual stands unlocked %d (backs %d), longest stand %.1f s, taken out stuck %d, dead locks (stood %d s, not behind the player's vehicle) %d" % [unlocks, backs, wait_max, stuck_out, int(STAND_S), dead])
	for place: String in ["jx", "lane"]:
		var bq: Dictionary = by_place[place]
		var note := " (not judged here: %s)" % lanes_by if place == "lane" and lanes_by != "" else ""
		print("      by place, %s: dead locks %d, longest hold %.1f s%s%s" % ["junction paths" if place == "jx" else "lanes", int(bq.dead), float(bq.held),
			" (%s)" % bq.at if str(bq.at) != "" else "", note])
		for s3: String in bq.list:
			print("        dead lock on %s: %s" % ["a junction path" if place == "jx" else "a lane", s3])
	t.ok(most >= 10 and put > most, "%s: the ring ran (up to %d agents, %d put down)" % [pin_id, most, put])
	# (P2-1134) the in sight stands: the longest, its chain, the bodies over the bar, the longest junction request age
	var bar := stand_bar(pin_id)
	print("      in sight (within %d m of the pin, never taken out stuck): longest stand %.1f s%s, %d bodies stood over %.0f s; longest junction request age %s" % [
		int(Live.cfg().sight_m), float(sight.s), " (%s)" % sight.at if str(sight.at) != "" else "", int(sight.over), bar,
		"%.1f s (%s)" % [float(age.s), age.at] if bool(age.on) and str(age.at) != "" else ("0.0 s" if bool(age.on) else "none (the old ring keeps no junction requests)")])
	if float(sight.s) >= CHAIN_S and str(sight.chain) != "":
		print("        longest stand's chain: " + str(sight.chain))
	# (P2-1191) every queue stand over the bar at a site judged by its chain, on an R-253 line, the longest beside them
	if QUEUE_CEIL.has(pin_id):
		var qs: Array = sight.queues
		qs.sort_custom(func(x: Dictionary, y: Dictionary) -> bool: return float(x.s) > float(y.s))
		print("      R-253 queue stands over %.0f s (under the %.0f s ceiling, not failed): %d, longest %s" % [bar, float(QUEUE_CEIL[pin_id]), qs.size(), "%.1f s" % float(qs[0].s) if not qs.is_empty() else "none"])
		for q: Dictionary in qs:
			print("        R-253 %s" % q.line)
	print("      in sight, queued behind the player's standing vehicle (not judged): longest %.1f s%s" % [float(behind.s), " (%s; %s)" % [behind.at, behind.chain] if str(behind.at) != "" else ""])
	for m: String in mades:
		print("        made stand: " + m)
	# (P2-1191) every body's longest stand in sight judged (at a QUEUE_CEIL site by its chain), not only the longest
	var fails: Array = sight.fails
	t.ok(fails.is_empty(), "%s: %d stands in sight failed: %s" % [pin_id, fails.size(), fails.slice(0, 4)] if not fails.is_empty() else "%s: no body within sight of the pin stood over %.0f s%s (longest %.1f s, %s)" % [pin_id, bar,
		" unless a queue under %.0f s" % float(QUEUE_CEIL[pin_id]) if QUEUE_CEIL.has(pin_id) else "", float(sight.s), sight.verdict if str(sight.verdict) != "" else "no chain"])
	if _space():
		var dl := int(spc.deadLocks)
		print("      within %d m of the pin every 2 s: bodies median %d, rolling median %d (max %d)" % [int(MOVE_R), _median(spc.near), _median(spc.rolling), (spc.rolling as Array).max() if not (spc.rolling as Array).is_empty() else 0])
		print("      space ledger: loops %d (rerouted %d, stood %d s: taken out %d, in sight %d), stops with no blocker %d, queued behind a foreign body %d, taken out stuck %d, wait graph step %.3f ms, tables built %s" % [
			int(spc.loops), int(spc.rerouted), int(Waits.LOOP_S), int(spc.takenOut), int(spc.deadLocks), int(spc.noBlocker), int(spc.queuedForeign), int(spc.stuckOut), float(spc.stepUs) / 1000.0 / maxf(1.0, float(spc.steps)), spc.build])
		for s5: String in spc.lists:
			print("        " + s5)
		# (P2-1192) every dead lock and failed stand with its seed, pieces and chain, marked at the lane drop or not
		print("      dead locks by the wait graph, every one (%d): " % dead_loops.size())
		for s6: String in dead_loops:
			print("        dead lock: " + s6)
		print("      failed stands in sight, every one (%d):" % fails.size())
		for f6: String in fails:
			var cut := f6.find("; chain ")
			print("        failed stand: %s [%s]" % [f6, lane_drop_mark(f6.substr(0, cut) if cut >= 0 else f6, f6.substr(cut) if cut >= 0 else "")])
		# (P2-1137) invariant A: a body whose speed reads over STAND_V (0.3 m/s) for 3 s advances 0.05 m or more
		print("      invariant A (reads moving, advances): stalls %d%s" % [int(spc.stall), " %s" % [spc.stallList] if int(spc.stall) > 0 else ""])
		t.ok(int(spc.stall) == 0, "%s (space): no body reads over %.1f m/s for %.0f s and advances under %.2f m (%d did: %s)" % [pin_id, SpaceRing.STAND_V, SpaceRing.STALL_S, SpaceRing.STALL_M, int(spc.stall), spc.stallList])
		t.ok(over == 0, "%s (space): no two bodies over %.2f m inside each other (%d checks did, worst %.2f m: %s)" % [pin_id, OVER_M, over, worst, list.slice(0, 4)])
		t.ok(dl == 0, "%s (space): no dead lock by the wait graph (%d loops stood %d s within sight of the pin)" % [pin_id, dl, int(Waits.LOOP_S)])
		t.ok(int(spc.noBlocker) == 0, "%s (space): every stop names a blocker (%d did not: %s)" % [pin_id, int(spc.noBlocker), spc.lists])
		# (P2-1112) no body stands HELD_S on a junction path (the ring's junction watch, seen or not)
		t.ok(jx < HELD_S, "%s (space): no body standing %d s on a junction path (longest %.1f s: %s)" % [pin_id, int(HELD_S), jx, jx_why])
		return
	if open_by != "":
		var clean := over == 0 and held < HELD_S and dead == 0
		print("      %s: %s, not judged here: %s" % [pin_id, "clean in this run" if clean else "OPEN (%d overlap checks, worst %.2f m, longest hold %.1f s, %d dead locks)" % [over, worst, held, dead], open_by])
		return
	t.ok(over == 0, "%s: no two bodies over %.2f m inside each other (%d checks did, worst %.2f m: %s)" % [pin_id, OVER_M, over, worst, list.slice(0, 4)])
	if lanes_by != "":
		var jxp: Dictionary = by_place.jx
		t.ok(float(jxp.held) < HELD_S, "%s: on junction paths no body held still by the guard for %d s (longest %.1f s: %s)" % [pin_id, int(HELD_S), float(jxp.held), jxp.at])
		t.ok(jx < HELD_S, "%s: on junction paths no body standing %d s (longest %.1f s: %s)" % [pin_id, int(HELD_S), jx, jx_why])
		t.ok(int(jxp.dead) == 0, "%s: no dead lock on a junction path (%d: %s)" % [pin_id, int(jxp.dead), jxp.list])
		return
	t.ok(held < HELD_S, "%s: no body held still by the guard for %d s (longest %.1f s)" % [pin_id, int(HELD_S), held])
	t.ok(dead == 0, "%s: no dead lock (%d bodies stood %d s not queued behind the player's vehicle: %s)" % [pin_id, dead, int(STAND_S), dead_list])


func test_no_overlap_at_the_cp_arc() -> void:
	_site("cp_inner_circle")


## (report only) ITO: the long body overlap and the queue beside the player's parked car close in P2-1095 (after the
## P2-1093 root cause) and P2-1096 (pass or queue behind a standing vehicle).
func test_the_ring_road_at_ito_is_reported() -> void:
	_site("ito_flyover_south", "closed by P2-1095 (the ITO long body overlap, after the P2-1093 root cause) and P2-1096 (pass or queue behind a standing vehicle)")


## The frame Ring Road (judged again from P2-1094: one right of way order at every merge and crossing of junction
## paths, traffic_way.gd, against its three body loops on f:jf4853.8 and .12).
## Its lane stands (the slide stop in traffic_habits.gd slide(), side by side holds) are printed, closed by P2-1096.
func test_no_overlap_on_the_frame_ring_road() -> void:
	_site("frame_ring_road_isbt", "", "P2-1096, the lane change slide stop and side by side holds of the P2-1093 pattern")


## (P2-1134, pure: runs without the tiles) The stand bar by site: over the bar fails, the bar itself and under do not,
## the frame's ceiling is 40 s until R-253, a site not listed takes 20 s, and no stand (0 or less) never fails.
func test_the_in_sight_stand_bar_by_site() -> void:
	var rows := []
	for w: Array in [["cp_inner_circle", 20.0, false], ["cp_inner_circle", 20.1, true], ["ito_flyover_south", 25.0, true],
			["frame_ring_road_isbt", 39.9, false], ["frame_ring_road_isbt", 40.0, false], ["frame_ring_road_isbt", 40.5, true],
			["somewhere_else", 20.5, true], ["somewhere_else", 19.0, false], ["cp_inner_circle", 0.0, false], ["cp_inner_circle", -1.0, false]]:
		var f := stand_fail(str(w[0]), float(w[1]), "x")
		rows.append([w[0], w[1], f != ""])
		t.ok((f != "") == bool(w[2]), "%s stand %.1f s %s (bar %.0f s: '%s')" % [w[0], float(w[1]), "fails" if bool(w[2]) else "passes", stand_bar(str(w[0])), f])
	print("    stand bar [site, stand s, fails] %s" % [rows])
	t.ok("frame_ring_road_isbt" in stand_fail("frame_ring_road_isbt", 41.0, "chain") and "chain" in stand_fail("frame_ring_road_isbt", 41.0, "chain"), "the failure names the site and carries the chain")


## (P2-1191, pure: runs without the tiles) A frame stand over 40 s is judged by its chain (space_chain.gd verdict, as
## R-253 and decisions.md 2026-12-12 say): it fails as a loop, a stall, a stop with no blocker or a chain that ends at a
## standing body with no grant, passes as a queue (the chain ends at a moving, granted or foreign body) and prints an
## R-253 row, and fails over the 90 s ceiling whatever its chain; the CP arc and ITO keep their 20 s bar for a queue too.
func test_the_frame_stand_is_judged_by_its_chain() -> void:
	var stand := {"id": "9", "kind": "two_wheeler", "speed": 0.0, "wait": 52.6}
	var mid := {"id": "40", "kind": "car", "speed": 0.0, "wait": 50.0}
	var chains := {
		"queue moving": {"chain": [stand.merged({"next": "40"}), mid.merged({"next": "41"}), {"id": "41", "kind": "bus", "speed": 4.2, "next": null}], "loop": false},
		"queue granted": {"chain": [stand.merged({"next": "40"}), mid.merged({"next": "42"}), {"id": "42", "kind": "car", "speed": 0.0, "held": {"path": "f:jf4963.6:0"}, "next": null}], "loop": false},
		"queue foreign": {"chain": [stand.merged({"next": "f0"}), {"id": "f0", "kind": "foreign", "speed": 0.0, "next": null}], "loop": false},
		"loop": {"chain": [stand.merged({"next": "40"}), mid.merged({"next": "9"})], "loop": true},
		"stall": {"chain": [stand.merged({"next": "40"}), mid.merged({"next": "41"}), {"id": "41", "kind": "bus", "speed": 4.2, "next": null}], "loop": false},
		"no blocker": {"chain": [stand.merged({"next": null})], "loop": false},
		"no grant": {"chain": [stand.merged({"next": "40"}), mid.merged({"next": null})], "loop": false},
	}
	var rows := []
	for w: Array in [["queue moving", "frame_ring_road_isbt", 52.6, false], ["queue granted", "frame_ring_road_isbt", 52.6, false],
			["queue foreign", "frame_ring_road_isbt", 70.0, false], ["loop", "frame_ring_road_isbt", 52.6, true], ["stall", "frame_ring_road_isbt", 52.6, true],
			["no blocker", "frame_ring_road_isbt", 52.6, true], ["no grant", "frame_ring_road_isbt", 52.6, true], ["queue moving", "frame_ring_road_isbt", 90.0, false],
			["queue moving", "frame_ring_road_isbt", 90.5, true], ["queue granted", "frame_ring_road_isbt", 120.0, true], ["loop", "frame_ring_road_isbt", 39.0, false],
			["queue moving", "cp_inner_circle", 20.5, true], ["queue granted", "ito_flyover_south", 25.0, true], ["loop", "cp_inner_circle", 19.0, false]]:
		var vd := SpaceChain.verdict(chains[w[0]], {"40": true} if str(w[0]) == "stall" else {})
		var f := stand_fail(str(w[1]), float(w[2]), "x", vd)
		var q := queue_row(str(w[1]), float(w[2]), vd)
		rows.append([w[0], w[1], w[2], vd, f != "", q])
		t.ok((f != "") == bool(w[3]), "%s stand %.1f s, chain %s: %s ('%s')" % [w[1], float(w[2]), vd, "fails" if bool(w[3]) else "passes", f])
		t.ok(q == (not bool(w[3]) and float(w[2]) > stand_bar(str(w[1]))), "%s stand %.1f s (%s) is %san R-253 queue row" % [w[1], float(w[2]), vd, "" if q else "not "])
	print("    frame stand by chain [chain, site, stand s, verdict, fails, R-253 row] %s" % [rows])
	t.ok(SpaceChain.verdict({"chain": [stand.merged({"next": "40"})], "loop": false}) == "depth reached", "a chain cut at its depth is not read as a queue")
	# (P2-1192) the residue mark of a failed stand or dead lock row
	var marks := [lane_drop_mark("59 car on f:s1841.4:1, t 120.0", ""), lane_drop_mark("12 car on f:s1840.1:0", "12 car on f:s1840.1:0 -> 25 two_wheeler on f:s1841.5:2"), lane_drop_mark("12 car on f:s1578.3:0", "40 bus on f:jf4962.0:0")]
	t.ok(marks == ["at the lane drop", "queued behind the lane drop", "not at the lane drop"], "a row is marked at the lane drop, queued behind it or not (%s)" % [marks])

static func _median(xs: Array) -> int:
	if xs.is_empty():
		return 0
	var c := xs.duplicate()
	c.sort()
	return int(c[c.size() / 2])
