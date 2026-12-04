## (P2-958) The live traffic ring's data and pure parts (game/ai/traffic_live.gd, game/data/traffic/ring.json): the
## config is whole, a main road asks for more vehicles than a lane, the target is capped, a mix is dealt in its shares,
## the weighted piece pick, and the zones' circles keep the ring off the golden streets. The run itself (counts in view,
## out of sight arrivals and departures, the junction watch) is the scenarios traffic_ring_cp and traffic_ring_frame.
## (P2-1013) Two paths meeting at a shallow angle give way by the crossing rule in the live ring (free_ahead merge).
extends RefCounted

const Live := preload("res://ai/traffic_live.gd")
const Bodies := preload("res://ai/traffic_bodies.gd")
const Zone := preload("res://ai/traffic_zone.gd")
const TG := preload("res://ai/traffic_geo.gd")

var t
var tree: SceneTree


func test_the_ring_config_is_whole() -> void:
	var c := Live.cfg()
	t.ok(not c.is_empty(), "ring.json reads")
	var bad := Live.problems(c, Bodies.kinds())
	t.ok(bad.is_empty(), "ring.json has no problems (%s)" % ", ".join(bad))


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
