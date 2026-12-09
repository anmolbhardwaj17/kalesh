## No two traffic bodies inside each other (P2-1085, the class fix of P2-958, 1013, 1015 and 1016): a headless soak of
## the live traffic ring on the real lane graphs of its three sites (the CP arc, the Ring Road south of ITO, the frame
## Ring Road by the ISBT), with the player's vehicle standing at the pin: 300 s of sim on 10 seeds each with
## KALESH_SOAK=full, 3 seeds x 60 s in the suite. Every second tick every pair of drawn boxes is measured with no inset:
## a pair over 0.05 m inside each other is an overlap. The separation guard (traffic_guard.gd) may hold a body still;
## one held 20 s is a dead lock. Counts are printed per site. Fails on main before the guard (1434, 127 and 3892
## overlap checks, worst 1.43 m): the rule list alone left cut-ins, bus sweeps and crossing paths at these sites.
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
## Tiles whose middle lies within this of the site are read (the ring's drop_m, 240 m, plus a tile).
const READ_M := 520.0

var t: RefCounted
var tree: SceneTree

static var _index: RefCounted = null


## (while tuning: KALESH_SOAK_S and KALESH_SOAK_SEEDS shorten the soak, KALESH_SOAK_SITE picks a site; the test's own numbers are SOAK_S and SEEDS)
static func _soak_s() -> float:
	var e := OS.get_environment("KALESH_SOAK_S")
	return float(e) if e != "" else (SOAK_S if OS.get_environment("KALESH_SOAK") == "full" else QUICK_S)


static func _seeds() -> int:
	var e := OS.get_environment("KALESH_SOAK_SEEDS")
	return int(e) if e != "" else (SEEDS if OS.get_environment("KALESH_SOAK") == "full" else QUICK_SEEDS)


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
			lanes.attach(tile, lanes.prepare(tile))
	return lanes


## One seed at one site: the live ring round `at` for SOAK_S of sim. {over, worst, overList, heldMaxS, agents, guard}.
func _soak(lanes: RefCounted, at: Vector2, stand: Dictionary, seed: int) -> Dictionary:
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
	traffic.start({"live": true, "seed": seed, "at": [at.x, at.y]})
	traffic.opts["at"] = Vector3(at.x, 0.0, at.y)
	var out := {"over": 0, "worst": 0.0, "overList": [], "heldMaxS": 0.0, "agents": 0}
	var ticks := int(_soak_s() / DT)
	var tick_us := 0
	var look_us := 0
	for k in ticks:
		if clock != null:
			clock.t = float(clock.t) + DT
		var u0 := Time.get_ticks_usec()
		traffic._tick(DT)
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
			if (out.overList as Array).size() < 3:
				out.overList.append("%s/%s %.2f m t %.1f on %s, %s" % [A.kind, B.kind, float(hit[2]), k * DT, A.piece, B.piece])
		for a: Dictionary in traffic.agents:
			out.heldMaxS = maxf(float(out.heldMaxS), float(a.get("gh", 0.0)))
		look_us += Time.get_ticks_usec() - u0
	out["tickMs"] = tick_us / 1000.0 / maxf(1.0, ticks)
	out["lookMs"] = look_us / 1000.0 / maxf(1.0, ticks)
	out["guard"] = (traffic.audit as Dictionary).get("guard", {})
	out["putDown"] = int(traffic.audit.putDown)
	var ls: Dictionary = traffic.opts.get("ls", {})
	out["jxS"] = float(ls.get("junctionMaxS", 0.0))
	out["jxWhy"] = "%s %s" % [ls.get("junctionAt", ""), ls.get("junctionWhy", {})]
	traffic.stop()
	traffic.free()
	car.free()
	if clock != null:
		clock.t = t_was
	return out


func _site(pin_id: String) -> void:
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
	for seed in _seeds():
		var r := _soak(lanes, at, stand, 7 + seed)
		over += int(r.over)
		worst = maxf(worst, float(r.worst))
		held = maxf(held, float(r.heldMaxS))
		holds += int((r.guard as Dictionary).get("holds", 0))
		if float(r.heldMaxS) >= held and float(r.heldMaxS) > 2.0:
			worst_hold = "seed %d %s" % [7 + seed, (r.guard as Dictionary).get("at", [])]
		if float(r.jxS) > jx:
			jx = float(r.jxS)
			jx_why = "seed %d %s" % [7 + seed, r.jxWhy]
		most = maxi(most, int(r.agents))
		put += int(r.putDown)
		tick_ms += float(r.tickMs) / _seeds()
		look_ms += float(r.lookMs) / _seeds()
		for s: String in r.overList:
			if list.size() < 4:
				list.append("seed %d %s" % [7 + seed, s])
	print("    %s: %d seeds x %d s: overlaps over %.2f m %d (worst %.2f m), guard holds %d, longest hold %.1f s, agents up to %d, put down %d, tick %.3f ms (the soak's own look %.3f ms), %s, %.1f s wall" % [
		pin_id, _seeds(), int(_soak_s()), OVER_M, over, worst, holds, held, most, put, tick_ms, look_ms, str(Check.machine_load().line), (Time.get_ticks_msec() - t0) / 1000.0])
	for s: String in list:
		print("      " + s)
	if worst_hold != "":
		print("      longest hold: " + worst_hold)
	print("      longest stand on a junction path %.1f s: %s" % [jx, jx_why])
	t.ok(most >= 10 and put > most, "%s: the ring ran (up to %d agents, %d put down)" % [pin_id, most, put])
	t.ok(over == 0, "%s: no two bodies over %.2f m inside each other (%d checks did, worst %.2f m: %s)" % [pin_id, OVER_M, over, worst, list])
	t.ok(held < HELD_S, "%s: no body held still by the guard for %d s (longest %.1f s)" % [pin_id, int(HELD_S), held])


func test_no_overlap_at_the_cp_arc() -> void:
	_site("cp_inner_circle")


func test_no_overlap_on_the_ring_road_at_ito() -> void:
	_site("ito_flyover_south")


func test_no_overlap_on_the_frame_ring_road() -> void:
	_site("frame_ring_road_isbt")
