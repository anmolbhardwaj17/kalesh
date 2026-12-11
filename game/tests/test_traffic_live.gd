## (P2-958) The live traffic ring's data and pure parts (game/ai/traffic_live.gd, game/data/traffic/ring.json): the
## config is whole, a main road asks for more vehicles than a lane, the target is capped, a mix is dealt in its shares,
## the weighted piece pick, and the zones' circles keep the ring off the golden streets. The run itself (counts in view,
## out of sight arrivals and departures, the junction watch) is the scenarios traffic_ring_cp and traffic_ring_frame.
## (P2-1013) Two paths meeting at a shallow angle give way by the crossing rule in the live ring (free_ahead merge).
## (P2-1085) A wrong-way `next` link (the next lane ends, not starts, where the path ends) is never taken.
## (P2-1104, the P2-1095 repro) A long body is put down with its model's real size, where it will be drawn.
## (P2-1112, P2-1132) ring.json space is true since the flip task P2-1132: the ledger ring is the default; --traffic-space=off
## keeps the old ring until the cleanup task P2-1113, =on the ledger one.
extends RefCounted

const Live := preload("res://ai/traffic_live.gd")
const Bodies := preload("res://ai/traffic_bodies.gd")
const Zone := preload("res://ai/traffic_zone.gd")
const TG := preload("res://ai/traffic_geo.gd")
const Sweep := preload("res://ai/traffic_sweep.gd")
const Traffic := preload("res://ai/traffic.gd")
const LanesSys := preload("res://world/systems/lanes.gd")
const VehicleSet := preload("res://vehicles/vehicle_set.gd")
const Buildings := preload("res://world/systems/buildings.gd")
const SpaceRing := preload("res://ai/traffic_space_ring.gd")

var t
var tree: SceneTree


func test_the_ring_config_is_whole() -> void:
	var c := Live.cfg()
	t.ok(not c.is_empty(), "ring.json reads")
	var bad := Live.problems(c, Bodies.kinds())
	t.ok(bad.is_empty(), "ring.json has no problems (%s)" % ", ".join(bad))


func test_the_space_ledger_is_the_ring_default_after_the_flip() -> void:
	t.ok(Live.cfg().get("space") is bool and bool(Live.cfg().space), "ring.json space is true since the flip task P2-1132")
	t.ok(SpaceRing.wanted(PackedStringArray([])), "no game arg: the space ledger ring runs")
	t.ok(SpaceRing.wanted(PackedStringArray(["--traffic-ring=on"])), "--traffic-ring=on alone: the space ledger ring runs")
	t.ok(SpaceRing.wanted(PackedStringArray(["--traffic-ring=on", "--traffic-space=on"])), "--traffic-space=on runs the space ledger ring")
	t.ok(not SpaceRing.wanted(PackedStringArray(["--traffic-ring=on", "--traffic-space=off"])), "--traffic-space=off keeps the old ring")
	t.ok(SpaceRing.pick(PackedStringArray(["--traffic-space=on"]), false), "--traffic-space=on turns it on over a false default")
	t.ok(not SpaceRing.pick(PackedStringArray([]), false) and SpaceRing.pick(PackedStringArray([]), true), "no arg: the data's default")
	t.ok(not SpaceRing.pick(PackedStringArray(["--traffic-space=on", "--traffic-space=off"]), true), "off wins over on")


func test_a_broken_config_is_caught() -> void:
	var c := Live.cfg().duplicate(true)
	c.sight_m = float(c.radius_m) + 10.0
	c.mix = {"main": {"car_any": 0.5, "tanker": 0.2}}
	c.per_km = {"primary": -1, "default": 2}
	var bad := " | ".join(Live.problems(c, Bodies.kinds()))
	for want: String in ["sight_m is past radius_m", "tanker", "adds up to 0.70", "per_km primary", "group local has no mix"]:
		t.ok(bad.contains(want), "a broken config names: %s (%s)" % [want, bad])


func test_density_follows_the_road_class() -> void:
	var c := Live.cfg()
	t.ok(Live.per_km(c, "primary") > Live.per_km(c, "tertiary") and Live.per_km(c, "tertiary") > Live.per_km(c, "residential"),
		"a primary road asks for more than a tertiary, a tertiary more than a residential lane")
	t.ok(Live.per_km(c, "no_such_class") == float(c.per_km.default), "an unknown class takes the default")
	t.ok(Live.group_of(c, "trunk") == "main" and Live.group_of(c, "residential") == "local" and Live.group_of(c, "") == "local",
		"trunk is a main road, residential and a blank class local")
	var main := Live.target_of(c, [{"length": 1000.0, "cls": "primary"}])
	var lane := Live.target_of(c, [{"length": 1000.0, "cls": "residential"}])
	t.ok(main == int(round(float(c.per_km.primary))) and lane == int(round(float(c.per_km.residential))), "1 km of each: %d and %d" % [main, lane])
	var many := []
	for i in 40:
		many.append({"length": 400.0, "cls": "trunk"})
	t.ok(Live.target_of(c, many) == int(c.max_agents), "16 km of trunk is capped at max_agents (%d)" % Live.target_of(c, many))
	t.ok(Live.target_of(c, []) == 0, "no road, no traffic")


func test_a_mix_is_dealt_in_its_shares() -> void:
	var mix := {"car_any": 0.5, "auto": 0.25, "two_wheeler": 0.25}
	var n := {}
	for i in 1000:
		var k := Live.kind_of(mix, (float(i) + 0.5) / 1000.0)
		n[k] = int(n.get(k, 0)) + 1
	t.ok(absi(int(n.get("car_any", 0)) - 500) <= 2 and absi(int(n.get("auto", 0)) - 250) <= 2 and absi(int(n.get("two_wheeler", 0)) - 250) <= 2,
		"1000 even draws: %s" % n)
	t.ok(Live.kind_of({}, 0.3) == "" and Live.kind_of({"bus": 1.0}, 0.999) == "bus", "an empty mix gives none, a one kind mix always that kind")


func test_the_weighted_pick() -> void:
	var cum := PackedFloat32Array([10.0, 12.0, 30.0])
	t.ok(Live.pick_index(cum, 0.0) == 0 and Live.pick_index(cum, 9.9) == 0, "under the first sum: the first piece")
	t.ok(Live.pick_index(cum, 10.5) == 1 and Live.pick_index(cum, 12.5) == 2 and Live.pick_index(cum, 29.99) == 2, "between sums: the next piece")
	t.ok(Live.pick_index(PackedFloat32Array(), 1.0) == -1, "no pieces: -1")


func test_the_golden_zones_are_kept_out() -> void:
	var off := Vector2(621.6, 467.2)
	var zs := []
	for id: String in Zone.zones():
		var z: Dictionary = Zone.zones()[id]
		var w := Zone.km_world(z.centre_km, off)
		zs.append([w.x, w.z, float(z.get("radius", 400.0))])
	t.ok(zs.size() >= 2, "both golden zones (pd01, pd02) are circles the ring keeps out of")
	# the golden corridor's middle (km 0.700, 4.710) and the CP arc (km -0.952, 2.207)
	var gold := Zone.km_world([0.700, 4.710], off)
	var cp := Zone.km_world([-0.952, 2.207], off)
	t.ok(Live.in_zones(gold.x, gold.z, zs), "the golden corridor lies inside a zone")
	t.ok(not Live.in_zones(cp.x, cp.z, zs), "the CP arc lies outside every zone")


## A footprint heading `deg` degrees west of north (2 m half length, 0.9 m half width); `jx` on a junction path.
func _going(x: float, z: float, deg: float, jx: bool) -> Dictionary:
	var f := Vector3(-sin(deg_to_rad(deg)), 0.0, -cos(deg_to_rad(deg)))
	return {"p": Vector3(x, 0.0, z), "f": f, "l": Vector3(f.z, 0.0, -f.x), "hl": 2.0, "hw": 0.9, "vis": true, "jx": jx}


func test_paths_meeting_at_a_shallow_angle_give_way() -> void:
	# A goes north on a junction path; B, 4 m to its right and 4 m ahead, goes 30 degrees west of north: their lines meet
	# 10.9 m ahead of A and 8 m ahead of B, so B (nearer) goes first and A holds back short of B's path
	var pair := [_going(0, 0, 0, true), _going(4, -4, 30, false)]
	var g := TG.grid(pair, 24.0)
	var fa := TG.free_ahead(0, pair, g, 24.0, 0.0, true)
	t.ok(int(fa.y) == 1 and fa.x < 8.0, "the farther body gives way to the nearer one where two paths meet at 30 degrees (room %.2f)" % fa.x)
	t.ok(is_inf(TG.free_ahead(1, pair, g, 24.0, 0.0, true).x), "the nearer one goes on")
	t.ok(is_inf(TG.free_ahead(0, pair, g, 24.0).x), "the zones (no merge) keep the old rule: a shallow meeting is not a crossing")
	var lanes := [_going(0, 0, 0, false), _going(4, -4, 30, false)]
	t.ok(is_inf(TG.free_ahead(0, lanes, TG.grid(lanes, 24.0), 24.0, 0.0, true).x), "nor is it between two lanes, off the junctions")
	var side := [_going(0, 0, 0, true), _going(3.4, -4, 0, true)]
	t.ok(is_inf(TG.free_ahead(0, side, TG.grid(side, 24.0), 24.0, 0.0, true).x), "two paths side by side going one way never meet")


## (P2-1015) A ring body keeps left only in a narrow lane with no lane of its way beside it (a gali); on a road of
## several 3.5 m lanes it rides its lane's middle (a body moving over was kept left in both lanes and jumped 1 m
## sideways into a bus), and a junction path keeps left as the piece it leads into.
func test_only_a_lane_alone_keeps_left() -> void:
	var lanes := _Lanes.new()
	for n in [1, 2, 3]:
		lanes.add("f:s9.%d:0" % n, "lane", 3.5, ["f:j9.%d:0" % n])
		lanes.add("f:j9.%d:0" % n, "path", 3.5, ["f:s8.%d:0" % n])
		lanes.add("f:s8.%d:0" % n, "lane", 3.5, [])
	lanes.add("f:s7.1:0", "lane", 3.0, ["f:j7.0:0"])
	lanes.add("f:j7.0:0", "path", 3.0, ["f:s6.1:0"])
	lanes.add("f:j7.1:0", "path", 3.0, ["f:s6.1:0"])
	lanes.add("f:s6.1:0", "lane", 3.0, [])
	lanes.add("f:s5.1:0", "lane", 4.5, [])
	for n in [1, 2, 3]:
		t.ok(not TG.keeps_left(lanes, lanes.piece("f:s9.%d:0" % n)), "lane %d of three rides its middle" % n)
		t.ok(not TG.keeps_left(lanes, lanes.piece("f:j9.%d:0" % n)), "and so does the junction path out of it")
	t.ok(TG.keeps_left(lanes, lanes.piece("f:s7.1:0")), "a narrow lane alone keeps left (a gali)")
	t.ok(TG.keeps_left(lanes, lanes.piece("f:j7.0:0")) and TG.keeps_left(lanes, lanes.piece("f:j7.1:0")), "a junction path into a gali keeps left, whatever paths share its junction")
	t.ok(not TG.keeps_left(lanes, lanes.piece("f:s5.1:0")), "a lane 4 m wide or more never keeps left")
	var p: Dictionary = lanes.piece("f:s9.2:0")
	var mid: Vector3 = TG.frame(p, 5.0, 0.88, TG.keeps_left(lanes, p))[0]
	t.ok(mid.distance_to(Vector3(0.0, 0.0, -5.0)) < 1e-3, "a car on the middle lane stands on the lane's line (%s)" % mid)


## (P2-1015 merge_room, the nearer front goes at a join) moved to the right of way order: test_traffic_way.gd (P2-1094).


## (P2-1015) A long body on a turn stands with both axles on its line: its middle cuts a little inside the turn and its
## tail swings out less than by its middle on the tangent.
func test_a_long_body_stands_on_its_line_by_both_bumpers() -> void:
	var host := _Host.new()
	host.lanes.add("turn", "path", 5.0, [])
	var p: Dictionary = host.lanes.piece("turn")
	p.pts = PackedVector3Array([Vector3.ZERO, Vector3(0, 0, -10), Vector3(-10, 0, -10)])
	p.length = 20.0
	var bus := _agent("turn", 10.0, Vector3.ZERO)
	bus.hl = 6.0
	bus.hw = 1.47
	var fr := Live.chord(host, bus, p)
	t.ok((fr[0] as Vector3).distance_to(Vector3(-1.5, 0, -8.5)) < 1e-3, "at the corner its middle is half way between its axles on the line (%s)" % fr[0])
	var d: Vector3 = fr[1]
	t.ok(d.distance_to(Vector3(-1, 0, -1).normalized()) < 1e-3, "it faces from its rear axle on the line to its front one (%s)" % d)
	host.free()


## (P2-1016) A body giving way beside a bus stops outside the band the bus will sweep, not only outside where the bus
## stands: the bus's lane jogs 2 m right, an e-rickshaw stands 0.4 m clear of the bus's right side where the jog will
## take it. One the band already covers (ahead of the bus in its way) is the bus's own to stop for.
func test_a_body_stops_outside_the_band_a_bus_will_sweep() -> void:
	var host := _Host.new()
	host.lanes.add("jog", "lane", 3.5, [])
	var p: Dictionary = host.lanes.piece("jog")
	p.pts = PackedVector3Array([Vector3.ZERO, Vector3(0, 0, -12), Vector3(2, 0, -16), Vector3(2, 0, -40)])
	p.length = 12.0 + sqrt(20.0) + 24.0
	var bus := _agent("jog", 6.0, Vector3.ZERO)
	bus.hl = 6.0
	bus.hw = 1.47
	bus.hd = Vector3(0, 0, -1)
	bus.f = Vector3(0, 0, -1)
	bus.free = INF
	bus.id = 1
	var fr := Live.chord(host, bus, p)
	bus.p = fr[0]
	# beside the bus's front half, 0.4 m clear of its right side, heading the bus's way
	var er := _agent("", 0.0, Vector3(1.47 + 0.4 + 0.6, 0, -8.0))
	er.hl = 1.4
	er.hw = 0.6
	er.hd = Vector3(0, 0, -1)
	er.f = Vector3(0, 0, -1)
	er.speed = 3.0
	er.id = 2
	host.agents = [bus, er]
	var room := Sweep.room(host, er, 1)
	t.ok(room < 4.0, "the e-rickshaw has little room before the bus's jog sweeps over its way (%.2f)" % room)
	t.ok(not is_inf(room) and Sweep._hits(Sweep._box(er, (er.p as Vector3) + Vector3(0, 0, -(room - Live.GAP_M)), Vector3(0, 0, -1), 0.0), Sweep._band(host, bus, INF)) == false,
		"where that room ends it is still outside the band")
	var band := Sweep._band(host, bus, INF)
	var hit := false
	for b: Dictionary in band:
		hit = hit or TG.box_overlap({"p": er.p, "f": er.f, "hl": er.hl, "hw": er.hw}, b, 0.0) > 0.0
	t.ok(not hit, "where it stands now the band does not reach it")
	var ahead := _agent("jog", 20.0, Vector3(1.0, 0, -20.0))
	ahead.hd = Vector3(0, 0, -1)
	ahead.f = Vector3(0, 0, -1)
	ahead.speed = 3.0
	ahead.id = 3
	host.agents = [bus, er, ahead]
	t.ok(is_inf(Sweep.room(host, ahead, 2)), "a body ahead of the bus in its way is not held by its band")
	var far := _agent("", 0.0, Vector3(-6.0, 0, -8.0))
	far.hd = Vector3(0, 0, -1)
	far.f = Vector3(0, 0, -1)
	far.speed = 3.0
	far.id = 4
	host.agents = [bus, far]
	t.ok(is_inf(Sweep.room(host, far, 1)), "a body in the lane on the bus's other side is not held")
	# the second guard: a body standing where the jog takes the bus holds the bus short of it
	var st := _agent("", 0.0, Vector3(1.47 + 0.4 + 0.6, 0, -16.0))
	st.hl = 1.4
	st.hw = 0.6
	st.hd = Vector3(0, 0, -1)
	st.f = Vector3(0, 0, -1)
	st.id = 5
	host.agents = [bus, st]
	var own := Sweep.own(host, bus, 0, INF)
	t.ok(own > Live.GAP_M and own < 10.0, "the bus stops short of a body standing in its jog (room %.2f)" % own)
	host.agents = [bus, far]
	t.ok(is_inf(Sweep.own(host, bus, 0, INF)), "a body clear of its band does not hold the bus")
	host.free()


## (P2-1085) A wrong-way link is never taken: the baked lane graph has junction `next` links into a lane whose END,
## not start, meets the path (319 of 3467 round CP); a live ring body that took one jumped up to 87 m in one tick. On a
## made graph (a lane into a junction path whose `next` names a wrong-way lane W, 70 m long, and a lane G that starts
## where the path ends) the real traffic node runs one car for 12 s per seed: with G there it takes G, with W alone it
## stops at the path's end; never on W and never a step of 1 m or more in a tick. Fails with traffic_geo.gd joins()
## left out of traffic_live.gd next_of and _goes_on.
func test_a_wrong_way_link_is_never_taken() -> void:
	for with_g: bool in [true, false]:
		for seed in [3, 7, 11, 19]:
			var r := _wrong_way_run(with_g, seed)
			var label := "%s, seed %d" % ["W and G after the path" if with_g else "W alone after the path", seed]
			print("    wrong-way link: %s: pieces %s, largest step %.3f m, %s" % [label, r.pieces, float(r.maxStep), "taken out" if bool(r.gone) else "stood at %.2f m from the path's end" % (r.last as Vector3).distance_to(WW_O + Vector3(0, 0, -50))])
			t.ok(not bool(r.onW), "%s: the car never stood on the wrong-way lane (pieces %s)" % [label, r.pieces])
			t.ok(float(r.maxStep) < 1.0, "%s: its largest step in a tick is %.2f m (under 1 m)" % [label, float(r.maxStep)])
			if with_g:
				t.ok("G" in (r.pieces as Array), "%s: it took the lane that joins (pieces %s)" % [label, r.pieces])
			else:
				t.ok(not bool(r.gone) and (r.last as Vector3).distance_to(WW_O + Vector3(0, 0, -50)) < 2.5,
					"%s: in sight, it stopped at the path's end (%.2f m from it)" % [label, (r.last as Vector3).distance_to(WW_O + Vector3(0, 0, -50))])


## The made site, far from every zone: L0 (40 m) north into the junction path J (10 m); W runs 70 m south and ends where
## J ends (a wrong-way link of J); G runs 50 m on north from J's end. W and G lead into pieces not loaded (a way on).
## The camera looks at J's end, so a body with no way on waits there in sight; past G's end, out of view, it goes.
const WW_O := Vector3(-20000.0, 0.0, 20000.0)


func _wrong_way_run(with_g: bool, seed: int) -> Dictionary:
	var lanes: RefCounted = LanesSys.new()
	var made: Array[Dictionary] = []
	var add := func(id: String, kind: String, a: Vector3, b: Vector3, next: Array) -> void:
		var pts := PackedVector3Array([WW_O + a, WW_O + b])
		made.append({"id": id, "of": "", "kind": kind, "cls": "service", "layer": 0, "width": 3.5, "next": next, "back": [],
			"modes": LanesSys.ALL_MODES, "private": false, "tile": Vector2i.ZERO, "pts": pts, "length": a.distance_to(b), "cells": LanesSys._cells_of(pts)})
	add.call("L0", "lane", Vector3.ZERO, Vector3(0, 0, -40), ["J"])
	add.call("J", "path", Vector3(0, 0, -40), Vector3(0, 0, -50), ["W", "G"] if with_g else ["W"])
	add.call("W", "lane", Vector3(0, 0, -120), Vector3(0, 0, -50), ["Wx"])
	add.call("G", "lane", Vector3(0, 0, -50), Vector3(0, 0, -100), ["Gx"])
	lanes.attach({}, {"pieces": made, "on": false})
	# (P2-1097) the lane reader drops the wrong-way link; put it back so this proves the traffic's own net (TG.joins)
	lanes.pieces["J"]["next"] = (lanes.pieces["J"].nx0 as Array).duplicate()
	var clock: Node = tree.root.get_node_or_null("SimClock")
	var t_was := float(clock.t) if clock != null else 0.0
	# a camera on the site: the body is in sight, so at a road's end it waits there (Live.lost) instead of being taken out
	var cam := Camera3D.new()
	tree.root.add_child(cam)
	cam.global_position = WW_O + Vector3(40, 30, -50)
	cam.look_at(WW_O + Vector3(0, 0, -50))
	cam.current = true
	var traffic: Node3D = Traffic.new()
	traffic.setup(lanes, null)
	tree.root.add_child(traffic)
	if clock != null and clock.sim_tick.is_connected(traffic._tick):
		clock.sim_tick.disconnect(traffic._tick)
	# (P2-1112) the old ring's net (traffic_live.gd next_of, _goes_on), with a body put down by hand: the space ring
	# reads links through the lane reader, which drops the wrong-way ones (P2-1097); the old ring goes in P2-1113
	traffic.start({"live": true, "seed": seed, "at": [WW_O.x, WW_O.z - 50.0], "space": false})
	var a: Dictionary = traffic.new_agent("car_any")
	var start := "L0" if with_g else "J"
	a.v0 = 1.0
	a.piece = start
	a.s = 2.5
	a.speed = float((a.k as Dictionary).get("speed", 8.0)) * 0.6
	traffic.body(a, "")
	traffic.place(a, lanes.piece(start))
	(a.node as Node3D).visible = true
	traffic.agents.append(a)
	traffic._dirty = true
	var out := {"onW": false, "maxStep": 0.0, "pieces": [start], "last": a.p, "gone": false}
	var was: Vector3 = a.get("dp", a.p)
	for k in int(12.0 * 60.0):
		if clock != null:
			clock.t = float(clock.t) + 1.0 / 60.0
		traffic._tick(1.0 / 60.0)
		if a.has("dead"):
			out.gone = true
			break
		var now: Vector3 = a.get("dp", a.p)
		out.maxStep = maxf(float(out.maxStep), now.distance_to(was))
		was = now
		out.last = now
		if str(a.piece) == "W":
			out.onW = true
		if not str(a.piece) in (out.pieces as Array):
			(out.pieces as Array).append(str(a.piece))
	traffic.stop()
	traffic.free()
	cam.free()
	if clock != null:
		clock.t = t_was
	return out


## (P2-1104, from P2-1095 and the P2-1093 repro: ITO seed 10, t 227.2, a 12 m car_any put down 0.25 m inside a car)
## A long body is put down with its real size where it will be drawn. On a made site three lanes run north: A lined
## with standing cars (4 m apart), B 2.1 m east of A (room for a car beside them, not for a 2.94 m wide body), C 3.0 m
## west of A (room for it); B and C take the new agents. Forty puts of the live ring, each first agent an id whose
## car_any pick is a model 11 m or
## longer (the bus, the truck; the same seeded draw the body is made from): no long body goes on B, some on C, and no
## put body is inside another as drawn. Fails on main (the spot judged with the kind's half, 0.87 + 0.15 fits B; the
## drawn 1.47 is 0.24 m inside the cars).
func test_a_long_body_is_put_down_with_its_real_size() -> void:
	var lanes: RefCounted = LanesSys.new()
	var made: Array[Dictionary] = []
	for row: Array in [["A", 0.0], ["B", 2.1], ["C", -3.0]]:
		var pts := PackedVector3Array([LB_O + Vector3(float(row[1]), 0, 0), LB_O + Vector3(float(row[1]), 0, -200)])
		made.append({"id": str(row[0]), "of": "", "kind": "lane", "cls": "service", "layer": 0, "width": 3.0, "kl": false,
			"next": [str(row[0]) + "x"], "back": [], "modes": LanesSys.ALL_MODES, "private": false, "tile": Vector2i.ZERO,
			"pts": pts, "length": 200.0, "cells": LanesSys._cells_of(pts)})
	lanes.attach({}, {"pieces": made, "on": false})
	var traffic: Node3D = Traffic.new()
	traffic.setup(lanes, null)
	tree.root.add_child(traffic)
	var clock: Node = tree.root.get_node_or_null("SimClock")
	if clock != null and clock.sim_tick.is_connected(traffic._tick):
		clock.sim_tick.disconnect(traffic._tick)
	traffic.start({"live": true, "seed": 10, "at": [LB_O.x, LB_O.z - 100.0]})
	# the ids whose car_any model is long (the pick of traffic_bodies.gd: hash of seed, id and "vehicle", the tile's kit)
	var kit := Buildings.kit_of_tile(Vector2i.ZERO)
	var body: Dictionary = Bodies.kind("car_any").body
	var long_ids: Array[int] = []
	var id := 1000
	while long_ids.size() < 40 and id < 20000:
		var r := RandomNumberGenerator.new()
		r.seed = hash([10, id, "vehicle"])
		var pk := VehicleSet.pick("traffic", str(body.set), kit, r, body.get("skip", []))
		var dims: Array = ((pk.get("model", {}) as Dictionary).get("meta", {}) as Dictionary).get("dims", []) if not pk.is_empty() else []
		if dims.size() >= 3 and float(dims[2]) >= 11.0:
			long_ids.append(id)
		id += 1
	var cars := []
	for i in 50:
		cars.append({"id": -1 - i, "node": null, "p": LB_O + Vector3(0, 0, -2.0 - 4.0 * i), "f": Vector3(0, 0, -1), "l": Vector3(-1, 0, 0),
			"hl": 1.95, "hw": 0.87, "vis": true, "speed": 0.0})
	traffic.agents.append_array(cars)
	var c := {"groups": {"local": ["default"]}, "mix": {"local": {"car_any": 1.0}}, "clear_m": 0.0, "radius_m": 1000.0, "sight_m": 0.0}
	var ls := {"cands": PackedStringArray(["B", "C"]), "cum": PackedFloat32Array([200.0, 400.0]), "total": 400.0,
		"zones": [], "byClass": {}, "frame": 0}
	for k in mini(40, long_ids.size()):
		traffic._next_id = long_ids[k]
		Live.put(traffic, ls, c, LB_O + Vector3(0, 0, -100))
	var on := {}
	var worst := 0.0
	var pair := ""
	for a: Dictionary in traffic.agents:
		if not a.has("k"):
			continue
		var key := "%s%s" % [str(a.piece), " long" if float(a.hl) >= 5.5 else ""]
		on[key] = int(on.get(key, 0)) + 1
		for b: Dictionary in traffic.agents:
			if is_same(a, b):
				continue
			var d := TG.box_overlap(a, b, 0.0)
			if d > worst:
				worst = d
				pair = "%s %d (%s, hl %.2f hw %.2f) and %s" % [a.kind, int(a.id), str(a.model), float(a.hl), float(a.hw), str(b.get("kind", "car %d" % int(b.id)))]
	print("    long body put down (%d long ids): on %s, worst drawn overlap %.3f m %s" % [long_ids.size(), on, worst, pair])
	t.ok(long_ids.size() >= 20, "the pick gives long car_any bodies (%d ids)" % long_ids.size())
	t.ok(int(on.get("C long", 0)) >= 1, "a long body is put down where it has room (on C: %d)" % int(on.get("C long", 0)))
	t.ok(int(on.get("B long", 0)) == 0, "none is put down beside the cars where only its kind's size fits (on B: %d)" % int(on.get("B long", 0)))
	t.ok(worst <= 0.0, "no put body is inside another as drawn (worst %.3f m %s)" % [worst, pair])
	traffic.stop()
	traffic.free()


const LB_O := Vector3(-21000.0, 0.0, 21000.0)


func _agent(piece: String, s: float, at: Vector3) -> Dictionary:
	return {"piece": piece, "s": s, "p": at, "hl": 1.0, "hw": 0.5, "vis": true, "nxt": ""}


class _Host extends Node:
	var agents: Array = []
	var lanes := _Lanes.new()


class _Lanes extends RefCounted:
	var by := {}

	func add(id: String, kind: String, width: float, next: Array) -> void:
		by[id] = {"id": id, "kind": kind, "width": width, "next": next, "length": 20.0, "pts": PackedVector3Array([Vector3.ZERO, Vector3(0.0, 0.0, -20.0)])}

	func piece(id: String) -> Dictionary:
		return by.get(id, {})


## (P2-1155) On the space ledger the ring takes a junction path only when next_of would leave it: a made lane L0 into
## path J into lane G, then G1, G2, G3. (a) G3 leads on (its next not loaded) but G's conflict table is not built (no
## `cfb`): next_of after L0 is "" (the route ends on L0, the body drives on and extends once G is built), never J. (b)
## all built: J. (c) G3 ends (next []): from L0 the look (_goes_on, DEPTH 4 from J) reaches G3 at its last level and
## passes J, but next_of after J (DEPTH 4 from G) finds the dead end and returns "": the route would end on J, its
## request "exit", a stop with no blocker (the frame f:jf4853.13:0, t 39.4); so after L0 it is "". Pure: a stand-in
## traffic node with the fields next_of reads.
func test_a_path_is_taken_only_with_its_way_on_built() -> void:
	var out := []
	for dead: bool in [false, true]:
		var lanes: RefCounted = LanesSys.new()
		var made: Array[Dictionary] = []
		var o := WW_O + Vector3(400 + (200 if dead else 0), 0, 0)
		var rows := [["L0", "lane", 0.0, 40.0, ["J"]], ["J", "path", 40.0, 50.0, ["G"]], ["G", "lane", 50.0, 70.0, ["G1"]],
			["G1", "lane", 70.0, 90.0, ["G2"]], ["G2", "lane", 90.0, 110.0, ["G3"]], ["G3", "lane", 110.0, 130.0, [] if dead else ["Gx"]]]
		for w: Array in rows:
			var pts := PackedVector3Array([o + Vector3(0, 0, -float(w[2])), o + Vector3(0, 0, -float(w[3]))])
			made.append({"id": w[0], "of": "", "kind": w[1], "cls": "service", "layer": 0, "width": 3.5, "next": w[4], "back": [],
				"modes": LanesSys.ALL_MODES, "private": false, "tile": Vector2i.ZERO, "pts": pts, "length": float(w[3]) - float(w[2]), "cells": LanesSys._cells_of(pts)})
		lanes.attach({}, {"pieces": made, "on": false})
		var gs := GDScript.new()
		gs.source_code = "extends Node\nvar lanes: RefCounted\nvar sring := true\nvar bodies := []\nvar rng := RandomNumberGenerator.new()\n"
		gs.reload()
		var fake: Node = Node.new()
		fake.set_script(gs)
		fake.set("lanes", lanes)
		var a := {"mode": "car"}
		for id: String in ["L0", "J", "G1", "G2", "G3"]:
			(lanes.piece(id) as Dictionary)["cfb"] = true
		var unbuilt := Live.next_of(fake, a, lanes.piece("L0"))
		(lanes.piece("G") as Dictionary)["cfb"] = true
		var built := Live.next_of(fake, a, lanes.piece("L0"))
		var after_j := Live.next_of(fake, a, lanes.piece("J"))
		fake.free()
		out.append([unbuilt, built, after_j])
		print("    %s: next_of after L0 with G not built '%s', built '%s'; after J '%s'" % ["G3 a dead end" if dead else "G3 leads on", unbuilt, built, after_j])
	t.ok(out[0][0] == "", "(a) with G's table not built the ring does not take the path J (next '%s')" % out[0][0])
	t.ok(out[0][1] == "J" and out[0][2] == "G", "(b) with G built it takes J, and G after it ('%s', '%s')" % [out[0][1], out[0][2]])
	t.ok(out[1][2] == "" and out[1][1] == "", "(c) G3 a dead end: nothing after J ('%s'), so the ring does not take J after L0 ('%s')" % [out[1][2], out[1][1]])


## (P2-1133, harness/reports/rootcause/P2-1112_queues.md finding 2) The ring never takes a way whose chain ends within
## its route horizon (traffic_live.gd HORIZON_M): at ITO car 106 took s1863.1:0, whose chain ends five pieces on at
## s4595.1:0 (no next inside the pilot); next_of looked 4 pieces ahead, so it was let on and stood 50 s at the piece's
## end in sight, its body blocking the lane beside. A made fork: L0 (40 m) north into A, straight on, a dead end five
## pieces deep (A1 to A5, 20 m each, A5's next []), or B, a turn whose next is not loaded (a way on). Old ring and space
## ring, 60 picks each with a seeded rng: never A (today A is the straight way, three times as likely as B).
func test_a_dead_end_five_pieces_deep_is_never_picked() -> void:
	var lanes := _dead_end_site(Vector3(-20000.0, 0.0, 20600.0))
	for sring: bool in [false, true]:
		var fake := _fake_traffic(lanes, sring)
		var a := {"mode": "car"}
		var picks := {}
		for n in 60:
			var nx := Live.next_of(fake, a, lanes.piece("L0"))
			picks[nx] = int(picks.get(nx, 0)) + 1
		fake.free()
		print("    dead end five deep (%s): next_of after L0 picked %s" % ["space ring" if sring else "old ring", picks])
		t.ok(not picks.has("A1") and int(picks.get("B", 0)) == 60, "%s: the way into the dead end (A1) is never picked, B every time (%s)" % ["space ring" if sring else "old ring", picks])
		# L1's one way on is the dead end: next_of has none, choose takes it (the body drives on to the road's real end,
		# never stands at L1's end) and marks it doomed; C1 to C11 (220 m) end past the horizon: taken
		fake = _fake_traffic(lanes, sring)
		var b := {"mode": "car"}
		var none := Live.next_of(fake, b, lanes.piece("L1"))
		var out := Live.choose(fake, b, lanes.piece("L1"))
		var c := {"mode": "car"}
		var long := Live.choose(fake, c, lanes.piece("L2"))
		fake.free()
		print("    %s: after L1 next_of '%s', choose '%s' doomed %s; after L2 (a dead end 220 m on) '%s' doomed %s" % ["space ring" if sring else "old ring", none, out, b.has("doom"), long, c.has("doom")])
		t.ok(none == "" and out == "A1" and b.has("doom"), "%s: with only the dead end after L1, next_of is '' and choose drives on into it, doomed ('%s', '%s')" % ["space ring" if sring else "old ring", none, out])
		t.ok(long == "C1" and not c.has("doom"), "%s: a dead end past the %d m horizon is taken, not doomed ('%s')" % ["space ring" if sring else "old ring", int(Live.Horizon.HORIZON_M), long])


## (P2-1133) The stuck rule: a doomed body (every way on ends within the route horizon) is taken out by looked() once
## out of sight, counted as a road's end; in sight it stays; one not doomed and not stuck stays out of sight too.
func test_a_doomed_body_is_taken_out_once_out_of_sight() -> void:
	var gs := GDScript.new()
	gs.source_code = "extends Node\nvar seen := false\nvar opts := {}\nvar audit := {\"despawned\": {}, \"popOut\": 0}\nfunc _in_sight(_p, _r) -> bool:\n\treturn seen\nfunc _shelve(_a) -> void:\n\tpass\n"
	gs.reload()
	var fake: Node = Node.new()
	fake.set_script(gs)
	var rows := []
	for w: Array in [[true, true], [true, false], [false, false]]:
		fake.set("seen", w[1])
		var a := {"p": Vector3.ZERO, "wait": 0.0, "vis": true}
		if bool(w[0]):
			a["doom"] = true
		rows.append([w[0], w[1], Live.looked(fake, a, Vector3.ZERO), a.has("dead")])
	var ends := int((fake.get("audit") as Dictionary).despawned.get("end", 0))
	fake.free()
	print("    looked: [doomed, in sight, kept, taken out] %s, taken out at a road's end %d" % [rows, ends])
	t.ok(bool(rows[0][2]) and not bool(rows[0][3]), "a doomed body in sight is kept")
	t.ok(not bool(rows[1][2]) and bool(rows[1][3]) and ends == 1, "a doomed body out of sight is taken out (end %d)" % ends)
	t.ok(bool(rows[2][2]) and not bool(rows[2][3]), "a body not doomed nor stuck is kept out of sight")


## (P2-1134) The soak's sight point (opts.sight_at, no camera headless): a body stuck past stuck_s out of the camera's
## sight but within sight_m of it is kept; at sight_m or past it, or with no sight point (play), it is taken out stuck; a
## sight point that is not a Vector3 counts as none; a doomed body out of the camera's sight still goes at a road's end.
func test_a_stuck_body_near_the_sight_point_is_kept() -> void:
	var gs := GDScript.new()
	gs.source_code = "extends Node\nvar opts := {}\nvar audit := {\"despawned\": {}, \"popOut\": 0}\nfunc _in_sight(_p, _r) -> bool:\n\treturn false\nfunc _shelve(_a) -> void:\n\tpass\n"
	gs.reload()
	var fake: Node = Node.new()
	fake.set_script(gs)
	var sight := float(Live.cfg().sight_m)
	var stuck := float(Live.cfg().stuck_s) + 1.0
	var rows := []
	# [sight point, body at, doomed, kept]
	for w: Array in [[Vector3(100, 0, 100), Vector3(100 + sight - 1.0, 5, 100), false, true], [Vector3(100, 0, 100), Vector3(100, 0, 100 + sight), false, false],
			[Vector3(100, 0, 100), Vector3(100 + sight + 30.0, 0, 100), false, false], [null, Vector3(100, 0, 100), false, false],
			[[100.0, 100.0], Vector3(100, 0, 100), false, false], [Vector3(100, 0, 100), Vector3(100, 0, 100), true, false]]:
		var o: Dictionary = fake.get("opts")
		o.clear()
		if w[0] != null:
			o["sight_at"] = w[0]
		var a := {"p": w[1], "wait": stuck, "vis": false}
		if bool(w[2]):
			a["doom"] = true
		var kept := Live.looked(fake, a, Vector3.ZERO)
		rows.append([w[0], w[1], w[2], kept, a.has("dead")])
		t.ok(kept == bool(w[3]) and a.has("dead") != bool(w[3]), "sight point %s, body at %s%s: %s (got kept %s)" % [w[0], w[1], " doomed" if bool(w[2]) else "", "kept" if bool(w[3]) else "taken out", kept])
	var dz: Dictionary = (fake.get("audit") as Dictionary).despawned
	fake.free()
	print("    looked with a sight point: [eye, at, doomed, kept, taken out] %s, despawned %s" % [rows, dz])
	t.ok(int(dz.get("stuck", 0)) == 4 and int(dz.get("end", 0)) == 1, "four taken out stuck, the doomed one at a road's end (%s)" % [dz])
	t.ok(not Live.near_eye(null, Vector3.ZERO, sight) and Live.near_eye(Vector3(0, 50, 0), Vector3(0, -50, 1), 2.0), "near_eye: no point is never near; height does not count")


## The made dead end site at o: L0 north 40 m; A1 to A5 on north, 20 m each, A5 ends (next []); B turns east from L0's
## end, its next not loaded; L1 into A1 alone; L2 into C1 to C11 (20 m each, C11 ends). All built (cfb) for the space ring.
func _dead_end_site(o: Vector3) -> RefCounted:
	var lanes: RefCounted = LanesSys.new()
	var made: Array[Dictionary] = []
	var rows := [["L0", Vector3.ZERO, Vector3(0, 0, -40), ["A1", "B"]], ["B", Vector3(0, 0, -40), Vector3(14, 0, -54), ["Bx"]],
		["A1", Vector3(0, 0, -40), Vector3(0, 0, -60), ["A2"]], ["A2", Vector3(0, 0, -60), Vector3(0, 0, -80), ["A3"]],
		["A3", Vector3(0, 0, -80), Vector3(0, 0, -100), ["A4"]], ["A4", Vector3(0, 0, -100), Vector3(0, 0, -120), ["A5"]],
		["A5", Vector3(0, 0, -120), Vector3(0, 0, -140), []], ["L1", Vector3(-10, 0, -30), Vector3(0, 0, -40), ["A1"]],
		["L2", Vector3(60, 0, 0), Vector3(60, 0, -40), ["C1"]]]
	for k in 11:
		rows.append(["C%d" % (k + 1), Vector3(60, 0, -40 - 20 * k), Vector3(60, 0, -60 - 20 * k), [] if k == 10 else ["C%d" % (k + 2)]])
	for w: Array in rows:
		var pts := PackedVector3Array([o + (w[1] as Vector3), o + (w[2] as Vector3)])
		made.append({"id": w[0], "of": "", "kind": "lane", "cls": "service", "layer": 0, "width": 3.5, "next": w[3], "back": [],
			"modes": LanesSys.ALL_MODES, "private": false, "tile": Vector2i.ZERO, "pts": pts, "length": (w[1] as Vector3).distance_to(w[2]), "cells": LanesSys._cells_of(pts)})
	lanes.attach({}, {"pieces": made, "on": false})
	for w: Array in rows:
		(lanes.piece(str(w[0])) as Dictionary)["cfb"] = true
	return lanes


## A stand-in traffic node with the fields next_of reads (lanes, sring, bodies, a seeded rng).
func _fake_traffic(lanes: RefCounted, sring: bool) -> Node:
	var gs := GDScript.new()
	gs.source_code = "extends Node\nvar lanes: RefCounted\nvar sring := false\nvar bodies := []\nvar rng := RandomNumberGenerator.new()\n"
	gs.reload()
	var fake: Node = Node.new()
	fake.set_script(gs)
	fake.set("lanes", lanes)
	fake.set("sring", sring)
	(fake.get("rng") as RandomNumberGenerator).seed = 1133
	return fake
