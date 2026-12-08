## (P2-960) The people ring's data and pure parts (game/ai/people_ring.gd, game/data/people/ring.json and the area class
## grid game/data/people/area_class.json): the config is whole and a broken one is caught, a bazaar asks for more walkers
## than offices and offices more than bungalows, the class grid answers the classes where the two acceptance streets
## are (the CP arc, the Laxmi Nagar market), the footpath line moves to the left or right of its lane, the strip is cut
## where a lane is under it, and the walkers of the paths add up to the cap. The run itself (walkers in view by day and
## at 22:00, none on a carriageway or in a building) is the scenarios people_ring_cp and people_ring_laxmi.
extends RefCounted

const Ring := preload("res://ai/people_ring.gd")

var t
var tree: SceneTree


func test_the_ring_config_is_whole() -> void:
	var c := Ring.cfg()
	t.ok(not c.is_empty(), "ring.json reads")
	var bad := Ring.problems(c)
	t.ok(bad.is_empty(), "ring.json has no problems (%s)" % ", ".join(bad))


func test_a_broken_config_is_caught() -> void:
	var c := Ring.cfg().duplicate(true)
	c.sleep_m = float(c.radius_m) + 10.0
	c.half = 0.2
	c.classes.erase("default")
	c.classes["old_city_bazaar"].night = 1.4
	c.classes["commercial_midrise"].view = [30, 10]
	var bad := " | ".join(Ring.problems(c))
	for want: String in ["sleep_m < radius_m", "half must be", "no default", "old_city_bazaar: night", "commercial_midrise: view"]:
		t.ok(bad.contains(want), "a broken config names: %s (%s)" % [want, bad])


func test_density_follows_the_area_class() -> void:
	var c := Ring.cfg()
	var per := func(k: String) -> float: return float(Ring.class_def(c, k).per_km)
	t.ok(per.call("old_city_bazaar") > per.call("commercial_midrise") and per.call("commercial_midrise") > per.call("institutional_offices")
		and per.call("institutional_offices") > per.call("lutyens_bungalow"), "a bazaar asks for more walkers than CP, CP more than offices, offices more than bungalows")
	t.ok(Ring.class_def(c, "no_such_class") == Ring.class_def(c, "default"), "an unknown class takes the default")
	for k: String in c.classes:
		var d: Dictionary = c.classes[k]
		t.ok(float(d.night) < 0.5, "class %s keeps under half its walkers at night (%s)" % [k, d.night])


func test_the_class_grid_knows_the_two_streets() -> void:
	var g := Ring.grid()
	t.ok(not g.is_empty(), "area_class.json and its binary load")
	# world = bake frame + the tile offset; the CP arc (pin cp_inner_circle) and Vikas Marg by the Laxmi Nagar market
	var off := Vector2(float(g.x0) - float(JSON.parse_string(FileAccess.get_file_as_string(Ring.GRID)).x0), float(g.z0) - float(JSON.parse_string(FileAccess.get_file_as_string(Ring.GRID)).z0))
	t.ok(Ring.class_in(g, -1100.0 + off.x, -2150.0 + off.y) == "commercial_midrise", "the CP circle is commercial_midrise (%s)" % Ring.class_in(g, -1100.0 + off.x, -2150.0 + off.y))
	# the pin laxmi_nagar_market: the lane s731.2:0 at world (4264, -1344), bake (3642.4, -1811.2) in zone JP-01
	t.ok(Ring.class_in(g, 3642.4 + off.x, -1811.2 + off.y) == "mixed_midrise", "Vikas Marg by the Laxmi Nagar market is mixed_midrise (%s)" % Ring.class_in(g, 3642.4 + off.x, -1811.2 + off.y))
	t.ok(Ring.class_in(g, -1.0e6, 0.0) == "", "outside the grid is no class")
	var fake := {"w": 2, "h": 1, "cell_m": 10.0, "x0": 0.0, "z0": 0.0, "bytes": PackedByteArray([1, 255]), "classes": ["a", "b"]}
	t.ok(Ring.class_in(fake, 5.0, 5.0) == "b" and Ring.class_in(fake, 15.0, 5.0) == "", "a cell gives its class by index, 255 none")


func test_the_footpath_line_sits_beside_its_lane() -> void:
	# a lane going north (-z): its left is west (-x), as the traffic's
	var north := PackedVector3Array([Vector3(0, 0, 0), Vector3(0, 0, -10), Vector3(0, 0, -20)])
	var left := Ring.offset_line(north, 3.0)
	t.ok(left[1].is_equal_approx(Vector3(-3, 0, -10)), "3 m to the left of a lane going north is 3 m west (%s)" % left[1])
	var right := Ring.offset_line(north, -3.0)
	t.ok(right[2].is_equal_approx(Vector3(3, 0, -20)), "3 m to the right is east (%s)" % right[2])
	var east := PackedVector3Array([Vector3(0, 1, 0), Vector3(10, 1, 0)])
	t.ok(Ring.offset_line(east, 2.0)[0].is_equal_approx(Vector3(0, 1, -2)), "the left of a lane going east is north (-z), the height kept")


func test_a_strip_is_resampled_and_cut_where_it_may_not_go() -> void:
	var line := Ring.resample(PackedVector3Array([Vector3(0, 0, 0), Vector3(10, 0, 0), Vector3(10, 0, 5)]), 2.0)
	t.ok(line.size() == 9 and line[5].is_equal_approx(Vector3(10, 0, 0)) and line[8].is_equal_approx(Vector3(10, 0, 5)),
		"points every 2 m round the corner, the end kept (%d points)" % line.size())
	var pts := PackedVector3Array()
	var ok := PackedByteArray()
	for i in 20:
		pts.append(Vector3(i * 2.0, 0, 0))
		# a lane under points 6 to 8 (a side road's mouth), and point 18 alone
		ok.append(0 if (i >= 6 and i <= 8) or i == 18 else 1)
	var runs := Ring.keep_runs(pts, ok, 8.0)
	t.ok(runs.size() == 2, "two runs either side of the mouth; the 2 m stub after point 18 is too short (%d)" % runs.size())
	t.ok(runs[0].size() == 6 and runs[1].size() == 9, "the runs hold points 0 to 5 and 9 to 17 (%d, %d)" % [runs[0].size(), runs[1].size()])


func test_walkers_are_dealt_by_length_and_class_up_to_the_cap() -> void:
	var paths := [{"len": 100.0, "per_km": 55.0}, {"len": 250.0, "per_km": 55.0}, {"len": 60.0, "per_km": 6.0}, {"len": 400.0, "per_km": 110.0}]
	var n := Ring.shares(paths, 500)
	var total := 0
	for k in n:
		total += k
	# 5.5 + 13.75 + 0.36 + 44 = 63.61
	t.ok(total == 63, "the sum is the total rounded down by the carry (%d)" % total)
	t.ok(n[3] > n[1] and n[1] > n[0], "a longer and busier footpath gets more walkers (%s)" % n)
	var capped := Ring.shares(paths, 20)
	var sum := 0
	for k in capped:
		sum += k
	t.ok(sum <= 20 and sum >= 19, "the cap scales every path down (%d)" % sum)
	t.ok(Ring.shares([], 10).is_empty(), "no path, no walkers")


func test_a_footpath_takes_the_busiest_class_round_it() -> void:
	var c := Ring.cfg()
	# three cells in a row: a park, the street's market, nothing
	var g := {"w": 3, "h": 1, "cell_m": 50.0, "x0": 0.0, "z0": 0.0, "bytes": PackedByteArray([0, 1, 255]), "classes": ["ridge_and_parks", "commercial_midrise"]}
	t.ok(Ring.busiest(c, g, 25.0, 25.0) == "commercial_midrise", "a path in the park's cell beside the market takes the market's class")
	t.ok(Ring.busiest(c, {"w": 1, "h": 1, "cell_m": 50.0, "x0": 0.0, "z0": 0.0, "bytes": PackedByteArray([0]), "classes": ["ridge_and_parks"]}, 25.0, 25.0) == "ridge_and_parks",
		"a path among parks alone stays a park's")
	t.ok(Ring.busiest(c, g, 500.0, 25.0) == "", "no class round it, none")
