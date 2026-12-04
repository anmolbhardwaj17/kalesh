## People and ambient sound (P2-162): the pure parts. The looks and their draw (everyday dress, real heights, both
## sexes, the clone key), the lights of the day and the counts they give, the layout of a stand (inside its ring, nobody
## inside another, groups face each other), walking on a strip (two streams pass with nobody under MIN_GAP, nobody off
## the strip or in a blocked cell, joins and side joins), the obstacle shapes of people_scan.gd, the data files, the
## built crowd bodies and a model that is not the mannequin through the same bake, the sound beds' mix and rates, and
## the licences of every placeholder sound.
extends RefCounted

const CrowdFiles := preload("res://characters/crowd/crowd_files.gd")
const Looks := preload("res://characters/crowd/crowd_looks.gd")
const Bake := preload("res://characters/crowd/crowd_bake.gd")
const CrowdBodiesScript := preload("res://characters/crowd/crowd_bodies.gd")
const CrowdSkin := preload("res://characters/crowd/crowd_skin.gd")
const Spots := preload("res://ai/people_spots.gd")
const Walk := preload("res://ai/people_walk.gd")
const Scan := preload("res://ai/people_scan.gd")
const Ambience := preload("res://audio/ambience.gd")
const People := preload("res://ai/people.gd")

var t
var tree: SceneTree


static func _json(path: String) -> Dictionary:
	var d: Variant = JSON.parse_string(FileAccess.get_file_as_string(path))
	return d if d is Dictionary else {}


func test_looks_file_is_sound_and_draws_real_people() -> void:
	var d := Looks.data()
	t.ok(Looks.validate(d).is_empty(), "looks.json validates: %s" % str(Looks.validate(d)))
	var rng := RandomNumberGenerator.new()
	rng.seed = 3
	var keys := {}
	var sexes := {}
	var ages := {}
	for i in 400:
		var sex := "f" if i % 3 == 0 else "m"
		var rnd := PackedFloat32Array()
		for k in 16:
			rnd.append(rng.randf())
		var p := Looks.draw(d, Looks.weighted(Looks.choices(d, sex, []), rng.randf()), rnd)
		t.ok(float(p.height) >= 1.46 and float(p.height) <= 1.86, "a person is 1.5 to 1.85 m tall (%s %.2f)" % [p.look, p.height])
		t.ok(float(p.build) >= 0.88 and float(p.build) <= 1.16, "a build stays near the model's own (%.2f)" % p.build)
		t.ok((p.texels as PackedColorArray).size() == Looks.ROW_W, "a look row has %d texels" % Looks.ROW_W)
		keys[p.key] = true
		sexes[p.sex] = true
		ages[p.age] = true
	t.ok(keys.size() >= 60, "400 draws give many different people (%d look and colour keys)" % keys.size())
	t.ok(sexes.size() == 2 and ages.size() == 3, "both sexes and the three ages are drawn")
	# a role asks for its own look
	var drivers := Looks.choices(d, "m", ["driver"])
	var found := false
	for c: Array in drivers:
		if str(c[0].id) == "auto_driver":
			found = true
	t.ok(found, "the driver role can draw the auto driver's look, which the open draw never gives")
	for c: Array in Looks.choices(d, "m", []):
		t.ok(str(c[0].id) != "auto_driver" and str(c[0].id) != "guard", "role looks stay out of the open draw")


func test_people_are_on_in_play_and_asked_for_in_harness_runs() -> void:
	var People: GDScript = load("res://ai/people.gd")
	t.ok(People.wanted(PackedStringArray([])) and People.wanted(PackedStringArray(["--time=15"])), "a played game has its people")
	t.ok(not People.wanted(PackedStringArray(["--debug", "--verify"])), "a harness run has none unless it asks")
	t.ok(People.wanted(PackedStringArray(["--debug", "--verify", "--people=on"])), "--people=on brings them into a harness run")
	t.ok(not People.wanted(PackedStringArray(["--people=off"])) and not People.wanted(PackedStringArray(["--grey"])), "--people=off and the grey world have none")


func test_lights_and_counts() -> void:
	t.ok(Spots.light_name(15.0) == "day" and Spots.light_name(19.0) == "dusk" and Spots.light_name(22.0) == "night" and Spots.light_name(3.0) == "night", "15 h is day, 19 h dusk, 22 h and 3 h night")
	for h: float in [0.0, 5.4, 5.5, 5.6, 12.0, 16.9, 17.0, 17.2, 19.4, 19.5, 19.7, 23.9]:
		var w := Spots.light_weights(h)
		t.near(float(w.day) + float(w.dusk) + float(w.night), 1.0, 1e-6, "the light weights at %.1f h sum to 1" % h)
	t.near(float(Spots.light_weights(17.0).day), 0.5, 1e-6, "day and dusk are half and half at 17 h")
	var def := {"n": 10}
	t.ok(Spots.want(def, 0.1, 15.0) == 10 and Spots.want(def, 0.1, 19.0) == 12 and Spots.want(def, 0.1, 22.0) == 1, "10 by day is 12 at dusk (the evening peak) and 1 at night")
	t.ok(Spots.want({"n": 10, "night": 4, "dusk": 3}, 0.1, 22.0) == 4 and Spots.most({"n": 10, "night": 4, "dusk": 3}, 0.1) == 10, "a stand's own dusk and night numbers win")
	# no jump when the hour moves: 5 game minutes change a count of 20 by a few at most
	var last := Spots.want({"n": 20}, 0.1, 16.0)
	var h := 16.0
	while h < 21.0:
		h += 5.0 / 60.0
		var now := Spots.want({"n": 20}, 0.1, h)
		t.ok(absi(now - last) <= 5, "the count moves in steps through the evening (%d to %d at %.2f h)" % [last, now, h])
		last = now


func test_stand_layout() -> void:
	var ring := PackedVector2Array([Vector2(0, 0), Vector2(12, 0), Vector2(12, 8), Vector2(0, 8)])
	var rng := RandomNumberGenerator.new()
	rng.seed = 5
	# a pillar in the middle nobody may stand in
	var ok := func(p: Vector2) -> bool: return p.distance_to(Vector2(6, 4)) > 1.5
	var slots := Spots.layout({"groups": [1, 2, 3, 4], "poses": {"idle": 1, "phone": 1}, "face": Vector2(6, -50)}, ring, PackedVector2Array(), 24, rng, ok)
	t.ok(slots.size() == 24, "24 people fit a 12 by 8 m stand (%d)" % slots.size())
	var talkers := {}
	for i in slots.size():
		var a: Dictionary = slots[i]
		t.ok(Spots.in_ring(ring.duplicate(), a.pos) or int(a.of) > 1, "a person alone stands inside the ring")
		t.ok((a.pos as Vector2).distance_to(Vector2(6, 4)) > 1.5, "nobody stands where the world says no")
		if str(a.pose) == "talk":
			talkers[a.group] = int(talkers.get(a.group, 0)) + 1
		for j in range(i + 1, slots.size()):
			t.ok((a.pos as Vector2).distance_to(slots[j].pos) >= Spots.BODY_GAP - 0.01, "two people of a stand are a body apart (%.2f m)" % (a.pos as Vector2).distance_to(slots[j].pos))
		if int(a.of) == 1:
			# alone: looks toward the face point (north here), within its spread
			t.ok(absf(angle_difference(float(a.heading), 0.0)) < 0.7, "a person alone faces the stand's face point (%.2f rad)" % a.heading)
	for g: int in talkers:
		t.ok(int(talkers[g]) == 1, "one person of a group talks, the rest listen")
	var line := Spots.layout({"gap": 1.5, "face": Vector2(-20, 5)}, PackedVector2Array(), PackedVector2Array([Vector2(0, 0), Vector2(0, 12)]), 5, rng, func(_p: Vector2) -> bool: return true)
	t.ok(line.size() == 5, "5 people along a 12 m line (%d)" % line.size())
	for a: Dictionary in line:
		t.ok(absf((a.pos as Vector2).x) <= 0.26 and (a.pos as Vector2).y >= 0.0 and (a.pos as Vector2).y <= 12.0, "a line's people stand on it")

	# (P2-779) a stand on the stall market's ground gives up a place by day and dusk for each seller inside its ring
	var Layout := preload("res://ai/people_layout.gd")
	var strip := {"id": "strip", "n": 7, "night": 0, "yield_to_stalls": true}
	var sellers: Array[Vector2] = [Vector2(2, 2), Vector2(5, 3), Vector2(30, 3)]
	var y := Layout.yielded(strip, ring, sellers, 0.1)
	t.ok(int(y.n) == 5 and int(y.dusk) == 6 and int(y.night) == 0 and int(y.yielded) == 2, "a yielding stand loses one place a seller inside it by day and dusk (%s)" % str(y))
	t.ok(int(strip.n) == 7, "the zone's own stand def is left as it was")
	var keep := Layout.yielded({"id": "x", "n": 7}, ring, sellers, 0.1)
	t.ok(int(keep.n) == 7 and not keep.has("yielded"), "a stand that does not say yield_to_stalls keeps its count")
	var none: Array[Vector2] = [Vector2(30, 3)]
	t.ok(int(Layout.yielded(strip, ring, none, 0.1).n) == 7, "sellers outside the ring take nothing")

func _strip(length: float, half: float) -> Walk:
	var w := Walk.new()
	w.add_path("strip", PackedVector3Array([Vector3(0, 0, 0), Vector3(0, 0, -length)]), half)
	return w


func test_two_streams_pass_on_a_footpath() -> void:
	var w := _strip(60.0, 2.0)
	# a cart in the walkers' way: 1.2 m of the strip's left half is taken from 28 to 31 m
	var p: Dictionary = w.paths[0]
	for i in range(56, 63):
		for j in int(p.nl):
			if w.lat_of(0, j) < -0.7:
				w.set_cell(0, i, j, false, 0.0)
	var rng := RandomNumberGenerator.new()
	rng.seed = 11
	var made := 0
	for k in 60:
		var s := rng.randf_range(1.0, 59.0)
		if w.is_free(0, s, 0.0) and w.spawn(0, s, 1.0 if k % 2 == 0 else -1.0, rng.randf_range(1.1, 1.5), rng.randf_range(0.2, 0.9)) >= 0:
			made += 1
	t.ok(made >= 34, "a 4 m wide, 60 m long footpath takes two streams of walkers (%d)" % made)
	var closest := INF
	var off := 0
	var inside := 0
	var moved := 0.0
	var turn_max := 0.0
	var start := w.w_s.duplicate()
	var heads := w.w_head.duplicate()
	for tick in 60 * 90:
		w.step(1.0 / 60.0)
		for i in w.arrived:
			w.w_dir[i] = -w.w_dir[i]
		if tick % 6 == 0:
			closest = minf(closest, w.closest_pair())
			for i in w.w_alive.size():
				if w.w_alive[i] == 0:
					continue
				if absf(w.w_lat[i]) > 2.0 or w.w_s[i] < -0.01 or w.w_s[i] > 60.01:
					off += 1
				if not w.is_free(0, w.w_s[i], w.w_lat[i]):
					inside += 1
				turn_max = maxf(turn_max, absf(angle_difference(heads[i], w.w_head[i])) / 0.1)
				heads[i] = w.w_head[i]
		for i in w.w_alive.size():
			moved += w.w_v[i] / 60.0
	t.ok(closest >= 0.35, "no two walkers come within 0.35 m of each other in 90 s (closest %.2f m)" % closest)
	t.ok(off == 0, "nobody leaves the footpath (%d samples off it)" % off)
	t.ok(inside == 0, "nobody walks into the cart (%d samples in a blocked cell)" % inside)
	var mean := moved / float(made) / 90.0
	t.ok(mean > 0.8 and mean < 1.6, "the walkers keep walking: mean speed %.2f m/s" % mean)
	t.ok(turn_max <= Walk.TURN + 0.2, "a walker turns at most %.1f rad a second (%.2f)" % [Walk.TURN, turn_max])
	t.ok(start.size() == w.w_s.size(), "the arrays keep one row a walker")


func test_walkers_step_where_the_step_is() -> void:
	# P2-659: a 0.19 m step across a 20 m strip at s 10.2 (inside the 0.5 m between the cells at 10.0 and 10.5, as at
	# the Sis Ganj gate) and a 1 in 10 slope from s 14 on: every walker stands on the ground under it, every tick
	var w := _strip(20.0, 1.2)
	var p: Dictionary = w.paths[0]
	var nl := int(p.nl)
	var ground := func(s: float) -> float: return (0.0 if s < 10.2 else 0.19) + maxf(0.0, s - 14.0) * 0.1
	for i in int(p.ns):
		for j in nl:
			w.set_cell(0, i, j, true, ground.call(minf(float(i) * Walk.GRID_S, float(p.len))))
	for j in nl:
		w.set_edge(0, 20 * nl + j, true, 0.4)
	t.ok(absf(w.ground_y(0, 10.15, 0.0)) < 1e-4 and absf(w.ground_y(0, 10.25, 0.3) - 0.19) < 1e-4, "the step is where its edge is: %.3f m at s 10.15, %.3f m at 10.25" % [w.ground_y(0, 10.15, 0.0), w.ground_y(0, 10.25, 0.3)])
	t.ok(absf(w.ground_y(0, 15.2, -0.6) - 0.31) < 1e-4, "a slope is followed between the cells (%.3f m at s 15.2, want 0.31)" % w.ground_y(0, 15.2, -0.6))
	var made := 0
	for k in 8:
		if w.spawn(0, 2.0 + float(k) * 2.2, 1.0 if k % 2 == 0 else -1.0, 1.3, 0.5) >= 0:
			made += 1
	var worst := 0.0
	var crossed := 0
	var last := PackedFloat32Array()
	last.resize(w.w_alive.size())
	for i in w.w_alive.size():
		last[i] = w.w_pos[i].y
	for tick in 60 * 40:
		w.step(1.0 / 60.0)
		for i in w.arrived:
			w.w_dir[i] = -w.w_dir[i]
		for i in w.w_alive.size():
			if w.w_alive[i] == 0:
				continue
			worst = maxf(worst, absf(w.w_pos[i].y - float(ground.call(-w.w_pos[i].z))))
			if absf(w.w_pos[i].y - last[i]) > 0.15:
				crossed += 1
			last[i] = w.w_pos[i].y
	t.ok(made >= 6 and crossed >= 4, "the walkers cross the step (%d walkers, %d crossings)" % [made, crossed])
	t.ok(worst <= 0.01, "nobody is more than 1 cm off the ground in 40 s (worst %.3f m)" % worst)


## P2-671: the Sis Ganj gate stairs in small: risers of 0.163 m every 0.40 m from s 10.0 (a row of cells right on the
## first riser) to 11.6, the risers a little skewed across the strip (2 cm a metre), so some 0.5 m cell pairs hold two
## risers and some cells sit on one.
static func _stairs(x: float, s: float) -> float:
	var t := s - 10.0 + x * 0.02
	if t < 0.0:
		return 0.0
	return 0.163 * float(mini(5, floori(t / 0.4) + 1))


func _fill_stairs(w: Walk) -> void:
	var p: Dictionary = w.paths[0]
	var nl := int(p.nl)
	for i in int(p.ns):
		for j in nl:
			var at := w.point(0, minf(float(i) * Walk.GRID_S, float(p.len)), w.lat_of(0, j))
			w.set_cell(0, i, j, true, _stairs(at.x, -at.z), 1)
	# the wake's edge finder (people_layout.gd _step_edge) on every pair, with the stairs as its ground ray
	for i in int(p.ns):
		for j in nl:
			var a := w.point(0, minf(float(i) * Walk.GRID_S, float(p.len)), w.lat_of(0, j))
			var k := i * nl + j
			for along: bool in [true, false]:
				if (along and i + 1 >= int(p.ns)) or (not along and j + 1 >= nl):
					continue
				var b := w.point(0, minf(float(i + 1) * Walk.GRID_S, float(p.len)), w.lat_of(0, j)) if along else w.point(0, minf(float(i) * Walk.GRID_S, float(p.len)), w.lat_of(0, j + 1))
				var kb := k + nl if along else k + 1
				var ray := func(f: float) -> float: return _stairs(lerpf(a.x, b.x, f), -lerpf(a.z, b.z, f))
				var e := Walk.find_edge(float(p.ys[k]), float(p.ys[kb]), Vector2(b.x - a.x, b.z - a.z).length(), ray)
				if e != -1.0:
					w.set_edge(0, k, along, e)


func _stair_walk(w: Walk) -> Dictionary:
	var made := 0
	for k in 8:
		if w.spawn(0, 8.0 + float(k) * 0.6, 1.0 if k % 2 == 0 else -1.0, 1.2, float(k % 4) / 3.0) >= 0:
			made += 1
	var worst := 0.0
	for tick in 60 * 30:
		w.step(1.0 / 60.0)
		for i in w.arrived:
			w.w_dir[i] = -w.w_dir[i]
		for i in w.w_alive.size():
			if w.w_alive[i] == 1:
				worst = maxf(worst, absf(w.w_pos[i].y - _stairs(w.w_pos[i].x, -w.w_pos[i].z)))
	return {"made": made, "worst": worst}


func test_walkers_on_stairs_finer_than_the_grid() -> void:
	# the edge finder: one riser, two risers, a slope, a lip between cells of one height, level ground
	var one := Walk.find_edge(0.0, 0.163, 0.5, func(f: float) -> float: return 0.0 if f < 0.62 else 0.163)
	t.ok(absf(one - 0.62) < 0.03, "one riser between two cells is an edge where it is (%.3f, want 0.62)" % one)
	var two := Walk.find_edge(0.0, 0.326, 0.5, func(f: float) -> float: return 0.0 if f < 0.1 else (0.163 if f < 0.9 else 0.326))
	t.ok(two == Walk.ROUGH, "two risers between two cells are rough ground, not one edge (%.2f)" % two)
	var slope := Walk.find_edge(0.0, 0.05, 0.5, func(f: float) -> float: return f * 0.05)
	t.ok(slope == -1.0, "a slope is followed in a straight line (%.2f)" % slope)
	var lip := Walk.find_edge(0.0, 0.0, 0.5, func(f: float) -> float: return 0.12 if absf(f - 0.5) < 0.1 else 0.0)
	t.ok(lip == Walk.ROUGH, "a lip between two cells of one height is rough ground (%.2f)" % lip)
	var flat := Walk.find_edge(0.0, 0.01, 0.5, func(_f: float) -> float: return 0.0)
	t.ok(flat == -1.0, "level ground has no edge (%.2f)" % flat)
	# the grid alone (no ground ray: the walk before P2-671) misses risers finer than its cells
	var grid := _strip(20.0, 1.2)
	_fill_stairs(grid)
	var before := _stair_walk(grid)
	t.ok(float(before.worst) > 0.05, "the grid alone holds a walker %.3f m off the stairs (more than 5 cm: what P2-671 fixes)" % float(before.worst))
	# with the ground ray where the grid has a step or rough ground, every walker stands on the stairs, every tick
	var w := _strip(20.0, 1.2)
	_fill_stairs(w)
	var rays := [0]
	w.ground_ray = func(x: float, z: float, _y: float) -> float:
		rays[0] += 1
		return _stairs(x, -z)
	var after := _stair_walk(w)
	t.ok(int(after.made) >= 6, "the walkers are made (%d)" % int(after.made))
	t.ok(float(after.worst) <= 0.01, "nobody is more than 1 cm off the stairs in 30 s (worst %.3f m, %d rays)" % [float(after.worst), int(rays[0])])
	var before_rays := int(rays[0])
	t.ok(absf(w.height_at(0, 4.0, 0.3, 0.3, -4.0)) < 1e-4 and int(rays[0]) == before_rays and before_rays > 0, "level ground away from the stairs takes no ray (%d rays on the stairs)" % before_rays)


func test_paths_join_at_ends_and_on_a_line() -> void:
	var w := Walk.new()
	var a := w.add_path("a", PackedVector3Array([Vector3(0, 0, 0), Vector3(0, 0, -20)]), 1.2)
	var b := w.add_path("b", PackedVector3Array([Vector3(0.4, 0, -20.5), Vector3(15, 0, -21)]), 1.2)
	var c := w.add_path("c", PackedVector3Array([Vector3(8, 0, -30), Vector3(8, 0, -21.5)]), 1.0)
	w.link(1.5)
	t.ok(not bool(w.paths[a].open[1]) and bool(w.paths[a].open[0]), "path a joins b at its far end and is a portal at its start")
	t.ok(not bool(w.paths[c].open[1]) and int(w.paths[c].ends[1][0].end) == -1 and int(w.paths[c].ends[1][0].path) == b, "path c's end meets the line of b: a side join")
	t.ok(bool(w.paths[b].open[1]), "b's far end joins nothing: a portal")
	var i := w.spawn(a, 17.0, 1.0, 1.4, 0.5)
	var j := w.spawn(c, 6.0, 1.0, 1.4, 0.5)
	var jump := 0.0
	var prev := [w.w_pos[i], w.w_pos[j]]
	for tick in 60 * 5:
		w.step(1.0 / 60.0)
		jump = maxf(jump, maxf(prev[0].distance_to(w.w_pos[i]), prev[1].distance_to(w.w_pos[j])))
		prev = [w.w_pos[i], w.w_pos[j]]
	t.ok(w.w_path[i] == b and w.w_path[j] == b, "both walkers went on along b")
	t.ok(jump < 0.045, "a walker's drawn point never jumps at a join (%.3f m in a tick)" % jump)
	# a standing person is marked into the strips it stands on, and cleared again
	w.mark(0.0, -10.0, 0.45, true)
	t.ok(not w.is_free(a, 10.0, 0.0) and w.is_free(a, 12.0, 0.0), "a standing person takes its cells of the strip")
	w.mark(0.0, -10.0, 0.45, false)
	t.ok(w.is_free(a, 10.0, 0.0), "and frees them when it goes")
	# a walker never comes within MIN_GAP of a standing person, even one its lane choice did not see
	var w2 := _strip(20.0, 0.5)
	var st := w2.add_static(0.0, -10.0)
	var k := w2.spawn(0, 4.0, 1.0, 1.4, 0.0)
	var nearest := INF
	for tick in 60 * 12:
		w2.step(1.0 / 60.0)
		nearest = minf(nearest, Vector2(w2.w_pos[k].x, w2.w_pos[k].z + 10.0).length())
	t.ok(nearest >= Walk.MIN_GAP, "a walker stops short of a standing person in its way (%.2f m)" % nearest)
	w2.remove_static(st)
	for tick in 60 * 8:
		w2.step(1.0 / 60.0)
	t.ok(w2.w_s[k] > 12.0 or w2.w_dir[k] < 0.0, "and walks on when the person has gone")


func test_placed_things_block_a_body() -> void:
	var scan := Scan.new()
	# a car 1.74 by 4.2 m, turned a quarter (its length along x), a wall and a tree
	scan._add({"k": 0, "c": Vector2(10, 10), "f": Vector2(1, 0), "hw": 0.87, "hl": 2.1, "kind": "hatch"})
	scan._add({"k": 1, "a": Vector2(0, 20), "b": Vector2(10, 20), "kind": "compound"})
	scan._add({"k": 2, "c": Vector2(30, 30), "r": Scan.TRUNK_R, "kind": "tree"})
	t.ok(scan.thing_at(11.9, 10.0) == "hatch" and scan.thing_at(10.0, 11.0) == "hatch", "a body touching the car is in it")
	t.ok(scan.thing_at(12.5, 10.0) == "" and scan.thing_at(10.0, 11.3) == "", "a body beside the car is clear")
	t.ok(scan.thing_at(5.0, 20.3) == "compound" and scan.thing_at(5.0, 20.6) == "", "a wall is a line with a thickness")
	t.ok(scan.thing_at(30.5, 30.0) == "tree" and scan.thing_at(30.8, 30.0) == "", "a tree is its trunk")


func test_zone_and_sound_files_are_sound() -> void:
	var zones := _json("res://data/people/zones.json")
	t.ok(not zones.is_empty() and Spots.validate(zones).is_empty(), "zones.json validates: %s" % str(Spots.validate(zones)))
	var pd: Dictionary = zones.zones.pd01
	var day := 0
	var dusk := 0
	for d: Dictionary in (pd.paths as Array) + (pd.stands as Array):
		var c := Spots.counts(d, float(pd.night_share))
		day += int(c.day)
		dusk += int(c.dusk)
	var spots_dusk := 0
	for s: Dictionary in pd.get("spots", []):
		if "dusk" in (s.get("when", ["day", "dusk", "night"]) as Array):
			spots_dusk += 1
	# GOLDEN_STREET.md row 10 after P2-444 (owner 2026-11-26: "Chandni Chowk is supposed to be a dense place"): Chowk
	# views 40 to 90, the corridor 80 to 150 alive by day, dusk 1.2 times day; the zone reaches past the corridor on both
	# sides, so it asks for more than the corridor holds. Its dusk peak with the spots must fit the body pool, or the
	# last walkers are never drawn (P2-461: 260 alive of 263 wanted on a 260 pool). Measured cost at dusk: P2-461 report.
	# (P2-481) the day band and dusk at least day are design targets, a tripwire (crowd_counts): they warn. The pool check
	# stays hard: a crowd over the pool leaves walkers undrawn.
	t.trip("crowd_counts", day >= 150 and day <= 250, "the golden street asks for a dense crowd by day (%d, want 150 to 250)" % day)
	t.trip("crowd_counts", dusk >= day, "the golden street asks for at least the day crowd at dusk (%d by day, %d at dusk)" % [day, dusk])
	t.ok(dusk + spots_dusk <= People.CAPACITY, "the golden street asks for a crowd the bodies can hold (%d by day, %d at dusk with %d spots, pool %d)" % [day, dusk, spots_dusk, People.CAPACITY])
	# P2-649: every zone's dusk peak with its spots fits the pool (PD-02 with the near crowd of the fountain chowk asks
	# for about 340 at dusk; the 300 pool capped it)
	for zid: String in zones.zones:
		var zd: Dictionary = zones.zones[zid]
		var zdusk := 0
		for d: Dictionary in (zd.paths as Array) + (zd.stands as Array):
			zdusk += int(Spots.counts(d, float(zd.get("night_share", 0.1))).dusk)
		zdusk += (zd.get("spots", []) as Array).size()
		t.ok(zdusk <= People.CAPACITY, "zone %s asks for %d at dusk, the pool holds %d" % [zid, zdusk, People.CAPACITY])
	var amb := _json("res://data/audio/ambience.json")
	t.ok(not amb.is_empty() and Ambience.validate(amb).is_empty(), "ambience.json validates: %s" % str(Ambience.validate(amb)))
	# every placeholder file is in the repo, is free to use and has its credit line
	var credits := _json("res://data/credits.json")
	var sources := {}
	for l: Dictionary in credits.lines:
		sources[str(l.source)] = str(l.licence)
	var files := 0
	for id: String in amb.sounds:
		for f: Dictionary in amb.sounds[id].files:
			files += 1
			t.ok(FileAccess.file_exists(str(f.file)), "%s is in the repo" % f.file)
			t.ok(str(f.licence).begins_with("CC0") or str(f.licence).begins_with("CC BY "), "%s: a free licence (%s)" % [f.file, f.licence])
			t.ok(sources.has(str(f.source)), "%s: its source has a line in credits.json" % f.file)
	t.ok(files >= 15, "the ambience has its placeholder files (%d)" % files)
	for o: Dictionary in amb.zones.pd01.oneshots:
		if str(o.id) == "horn":
			t.ok(float(o.perMin.day) >= 6.0 / Ambience.WAIT_MIN * Ambience.WAIT_MIN and 60.0 / (60.0 / float(o.perMin.day) * Ambience.WAIT_MAX) >= 6.0 and 60.0 / (60.0 / float(o.perMin.day) * Ambience.WAIT_MIN) <= 15.0,
				"horns stay within 6 to 15 a minute by day whatever the draw")
			t.ok(60.0 / (60.0 / float(o.perMin.night) * Ambience.WAIT_MIN) <= 3.0, "and within 3 a minute at night")
		if str(o.id) == "vendor":
			t.ok(60.0 / (60.0 / float(o.perMin.day) * Ambience.WAIT_MAX) >= 1.0 and 60.0 / (60.0 / float(o.perMin.day) * Ambience.WAIT_MIN) <= 4.0, "vendor calls stay within 1 to 4 a minute by day")
			t.ok(float(o.perMin.night) == 0.0, "no vendor calls at night")


## (P2-779) The one-shot counts of a run: golden_pd01_people resets them (audio('events', {reset})) a while after the
## zone woke and reads them about 69 s later. A plain reset kept each kind's wait where it stood, so the window could
## start in a long wait's middle and hold one vendor call (0.87 a minute, want 1 to 4); restart_counting draws each
## kind's next sound afresh as a wake does, and every window then holds the rate. Simulated with the code's own draws
## (Ambience.first_at, next_after) over 400 seeds and a reset 0 to 60 s after the wake.
func test_a_counting_window_holds_each_one_shot_rate() -> void:
	var amb := _json("res://data/audio/ambience.json")
	var window := 69.0
	var want := {"vendor": [1.0, 4.0], "horn": [6.0, 15.0]}
	for o: Dictionary in amb.zones.pd01.oneshots:
		if not want.has(str(o.id)):
			continue
		var r: Array = want[str(o.id)]
		var mean := Ambience.mean_wait(o, {"day": 1.0, "dusk": 0.0, "night": 0.0})
		var old_out := 0
		var new_out := 0
		var worst := [INF, 0.0]
		for seed in 400:
			var rng := RandomNumberGenerator.new()
			rng.seed = 7919 * seed + 162
			var reset_at := rng.randf_range(0.0, 60.0)
			var at := Ambience.first_at(0.0, rng)
			while at < reset_at:
				at = Ambience.next_after(at, mean, rng)
			var rng2 := RandomNumberGenerator.new()
			rng2.seed = rng.seed
			rng2.state = rng.state
			# a plain reset: the kind's next sound stays where its wait put it
			var n_old := _shots_in(at, reset_at, window, mean, rng)
			# restart_counting: the next sound drawn afresh at the reset
			var n_new := _shots_in(Ambience.first_at(reset_at, rng2), reset_at, window, mean, rng2)
			var pm_old := n_old * 60.0 / window
			var pm_new := n_new * 60.0 / window
			if pm_old < float(r[0]) or pm_old > float(r[1]):
				old_out += 1
			if pm_new < float(r[0]) or pm_new > float(r[1]):
				new_out += 1
			worst = [minf(float(worst[0]), pm_new), maxf(float(worst[1]), pm_new)]
		print("P2-779 window %s: restart %.2f to %.2f a minute, %d of 400 out; plain reset %d of 400 out" % [o.id, worst[0], worst[1], new_out, old_out])
		t.ok(new_out == 0, "%s: every %d s window after a restart reads %.2f to %.2f a minute, within %s (%d of 400 out; a plain reset: %d of 400 out)" % [o.id, int(window), worst[0], worst[1], str(r), new_out, old_out])
		if str(o.id) == "vendor":
			t.ok(old_out > 0, "vendor: a plain reset can leave a window of one call (%d of 400): the restart is what holds the rate" % old_out)


func _shots_in(first: float, from: float, window: float, mean: float, rng: RandomNumberGenerator) -> int:
	var n := 0
	var at := first
	while at < from + window:
		if at >= from:
			n += 1
		at = Ambience.next_after(at, mean, rng)
	return n


func test_beds_cross_the_road_and_change_with_the_light() -> void:
	var amb := _json("res://data/audio/ambience.json")
	var z: Dictionary = amb.zones.pd01
	# km as metres east and north: world x = km x * 1000, z = -km y * 1000
	var to_world := func(p: Variant) -> Vector2: return Vector2(float(p[0]) * 1000.0, -float(p[1]) * 1000.0)
	var west := Ambience.bed_mix(z, Vector2(670.0, -4700.0), to_world)
	var east := Ambience.bed_mix(z, Vector2(760.0, -4770.0), to_world)
	var mid := Ambience.bed_mix(z, to_world.call([0.7085, 4.71]), to_world)
	t.ok(float(west.sfx_amb_old_city_avenue) == 1.0 and float(west.sfx_amb_fort_plaza) == 0.0, "the market side hears the old city avenue bed")
	t.ok(float(east.sfx_amb_fort_plaza) == 1.0 and float(east.sfx_amb_old_city_avenue) == 0.0, "the fort side hears the fort plaza bed")
	t.near(float(mid.sfx_amb_fort_plaza), 0.5, 0.01, "on the median the two beds are half and half")
	var last := -1.0
	for x in range(680, 740, 2):
		var m := Ambience.bed_mix(z, Vector2(float(x), -4710.0), to_world)
		t.ok(float(m.sfx_amb_fort_plaza) >= last - 1e-6 and float(m.sfx_amb_fort_plaza) - maxf(last, 0.0) < 0.1, "the crossfade across the road has no step (%.2f at x %d)" % [m.sfx_amb_fort_plaza, x])
		last = float(m.sfx_amb_fort_plaza)
	var day := Ambience.layer_levels(amb.beds, west, {"day": 1.0, "dusk": 0.0, "night": 0.0}, 1.0)
	var night := Ambience.layer_levels(amb.beds, west, {"day": 0.0, "dusk": 0.0, "night": 1.0}, 1.0)
	t.ok(float(day.sfx_amb_layer_crowd_market) > float(night.get("sfx_amb_layer_crowd_market", -99.0)) + 12.0, "the market crowd is far quieter at night")
	t.ok(night.has("sfx_amb_layer_night_city") and not day.has("sfx_amb_layer_night_city"), "the night layer plays only at night")
	t.ok(Ambience.layer_levels(amb.beds, west, {"day": 1.0, "dusk": 0.0, "night": 0.0}, 0.0).is_empty(), "outside the zone nothing plays")
	var own := Ambience.own_mix(amb.beds.sfx_amb_fort_plaza, "sfx_amb_fort_plaza")
	t.ok(float(own.day.sfx_amb_fort_plaza) > float(own.night.sfx_amb_fort_plaza) + 5.0, "a delivered bed has its own day and night levels")
	t.ok(Ambience.mean_wait({"perMin": {"day": 10, "night": 0}}, {"day": 1.0, "dusk": 0.0, "night": 0.0}) == 6.0 and Ambience.mean_wait({"perMin": {"day": 10, "night": 0}}, {"day": 0.0, "dusk": 0.0, "night": 1.0}) == INF, "a one-shot's wait follows its rate for the light")


func test_crowd_bodies_are_built_and_a_new_model_drops_in() -> void:
	var data := _json("res://data/people/bodies.json")
	t.ok((data.get("bodies", []) as Array).size() >= 2, "bodies.json lists the bodies")
	for b: Dictionary in data.bodies:
		var path := CrowdFiles.row_path(data, b)
		t.ok(ResourceLoader.exists(path), "%s is built (node tools/characters/crowd_build.mjs)" % path)
		if not ResourceLoader.exists(path):
			continue
		# P2-702: a MakeHuman row's clips live in its body's clip file
		var built: Dictionary = CrowdBodiesScript.with_clips((load(path) as Resource).get_meta("crowd", {}))
		t.ok(built.has("bones") and built.has("clips"), "%s: its clips are found (inline or in %s)" % [b.id, str(built.get("clips_file", "its own file"))])
		if not built.has("clips"):
			continue
		t.ok((built.get("meshes", []) as Array).size() == (data.lods as Array).size(), "%s has a mesh for each detail level" % b.id)
		var tris: PackedInt32Array = built.lod_tris
		# P2-701: a row with its own lods (a MakeHuman body) keeps under its own ceilings
		var near_max := int((b.lods[0] as Dictionary).tris) if b.has("lods") else 9000
		var far_max := int((b.lods[-1] as Dictionary).tris) if b.has("lods") else 1200
		t.ok(tris[0] <= near_max and tris[tris.size() - 1] <= far_max, "%s: the near level is under %d triangles and the far one under %d (%s)" % [b.id, near_max, far_max, str(tris)])
		# P2-702: a `mixamo` row has the shared Mixamo clips (and mhClips) only: owner 2026-11-29, one motion library
		var mixamo := bool(b.get("mixamo", false))
		for c: String in data.clips:
			var mx := str((data.clips[c] as Dictionary).src).begins_with("mx:")
			if mixamo and not mx:
				t.ok(not (built.clips as Dictionary).has(c), "%s (Mixamo only) leaves out %s of another library" % [b.id, c])
			else:
				t.ok((built.clips as Dictionary).has(c), "%s has the clip %s" % [b.id, c])
		if mixamo:
			for c: String in built.clips:
				t.ok(str((built.clips[c] as Dictionary).get("src", "mx:")).begins_with("mx:"), "%s/%s is a Mixamo clip" % [b.id, c])
		for c: String in built.clips:
			var k: Dictionary = built.clips[c]
			if str(k.kind) == "walk":
				# P2-701: a jog (tag jog) runs faster than a walk
				var top := 5.0 if (k.tags as Array).has("jog") else 2.0
				# P2-702: a kid's stride is shorter: the floor goes with the body's height (0.7 m/s at 1.729 m)
				t.ok(float(k.speed) > 0.7 * minf(1.0, float(built.rest_height) / 1.729) and float(k.speed) < top, "%s/%s: a walk's own speed is a walk (%.2f m/s)" % [b.id, c, k.speed])
			if str(k.kind) == "sit":
				# P2-702: a kid's chair is lower: the range goes with the body's height (1.729 m: 0.35 to 0.6 m)
				var hs := float(built.rest_height) / 1.729
				t.ok(float(k.seat) > 0.35 * hs and float(k.seat) < 0.6 * hs, "%s/%s: a sit's seat is chair high (%.2f m)" % [b.id, c, k.seat])
			if str(k.kind) == "stand":
				t.ok(absf(float(k.ground)) < 0.1, "%s/%s: a standing clip stands near the origin's height" % [b.id, c])
		var img: Image = built.bones
		var texels := int(built.get("bone_texels", 3))
		t.ok(img.get_width() == int(built.binds) * texels, "%s: the bone image is %d texels a bind wide" % [b.id, texels])
	# a model that keeps another rest (a lead's, as the owner's crowd models will) goes through the same bake
	var lead := "res://characters/rig/lead_danny.scn"
	if ResourceLoader.exists(lead):
		var scene := (load(lead) as PackedScene).instantiate()
		var r := Bake.bake(scene, {"walk_b": data.clips.walk_b, "idle_a": data.clips.idle_a}, data.lods, true)
		scene.free()
		t.ok(bool(r.ok), "a lead model bakes as a crowd body: %s" % str(r.get("error", "")))
		if r.ok:
			t.ok((r.meshes as Array).size() == 3 and (r.bones as Image).get_height() == int(r.clips.walk_b.frames) + int(r.clips.idle_a.frames) + 2, "with its three levels and both clips")
			t.ok(float(r.clips.walk_b.speed) > 1.0, "and its walk's own speed is measured (%.2f m/s)" % r.clips.walk_b.speed)


## P2-650: the stand-in bodies carry the near detail (a long top's skirt, bun, braid, nose, ears) as skinned parts of
## body region 7 on the near and middle levels only; the far level stays cheap; the looks say who wears which.
func test_crowd_parts_on_near_levels_only() -> void:
	var data := _json("res://data/people/bodies.json")
	var looks := Looks.data()
	for b: Dictionary in data.bodies:
		# P2-702: only bodies that carry parts (the stand-ins; a MakeHuman row has `parts` false and its own head)
		if str(b.get("paint", "look")) != "look" or not bool(b.get("parts", true)):
			continue
		var scene := (load(str(b.scene)) as PackedScene).instantiate()
		var sex := str(b.sex)
		var eye := float(((looks.hairline as Dictionary)[sex] as Dictionary).eye)
		var r := Bake.bake(scene, {"idle_a": data.clips.idle_a}, data.lods, false, {"parts": true, "sex": sex, "eye": eye})
		scene.free()
		t.ok(bool(r.ok), "%s bakes with its parts" % b.id)
		if not r.ok:
			continue
		var parts: Dictionary = r.parts
		t.ok(int(parts.get("skirt", 0)) > 200 and int(parts.get("nose", 0)) >= 8, "%s: a skirt and a nose (%s)" % [b.id, str(parts)])
		t.ok((sex == "f") == parts.has("braid") and (sex == "f") == parts.has("bun") and (sex == "m") == parts.has("ears"), "%s: hair parts on the woman, ears on the man" % b.id)
		var by_level := []
		for m: ArrayMesh in r.meshes:
			var arr := m.surface_get_arrays(0)
			var bw: PackedByteArray = arr[Mesh.ARRAY_CUSTOM2]
			var rest: PackedFloat32Array = arr[Mesh.ARRAY_CUSTOM0]
			var n := 0
			var codes_ok := true
			for v in bw.size() / 4:
				if roundi(float(bw[v * 4 + 3]) * 8.0 / 255.0) == 7:
					n += 1
					var code := floori(rest[v * 4 + 3] + 0.001)
					codes_ok = codes_ok and code >= 1 and code <= 6
			by_level.append(n)
			t.ok(codes_ok, "%s: every part vertex carries a part code 1 to 6" % b.id)
		t.ok(int(by_level[0]) > int(by_level[1]) and int(by_level[1]) > 0 and int(by_level[2]) == 0, "%s: parts on the near level, fewer on the middle, none far (%s)" % [b.id, str(by_level)])
		var tris: PackedInt32Array = r.lod_tris
		t.ok(tris[0] <= 9500 and tris[2] <= 1200, "%s: the near level stays under 9,500 triangles with its parts, the far under 1,200 (%s)" % [b.id, str(tris)])
	# who wears which: a long top has a hem under 0.83 m (the skirt shows), a woman's long hair a bun or a braid
	var rnd := PackedFloat32Array()
	rnd.resize(16)
	var seen_do := {}
	for l: Dictionary in looks.looks:
		for k in 40:
			for i in 16:
				rnd[i] = fposmod(float(k) * 0.6180339 + float(i) * 0.137, 1.0)
			var p := Looks.draw(looks, l, rnd)
			var l9: Color = (p.texels as PackedColorArray)[9]
			t.ok(l9.b >= 0.0 and l9.b <= 2.0 and l9.a > 0.0 and l9.a < 0.03, "look %s: the legs' cut and the hair's thickness are in range" % l.id)
			if str(l.sex) == "m":
				t.ok(l9.g == 0.0, "look %s: a man's hair is never a bun or a braid" % l.id)
			seen_do[int(l9.g)] = true
	t.ok(seen_do.has(1) and seen_do.has(2), "women's looks draw buns and braids (%s)" % str(seen_do.keys()))


## P2-704: the tone dial runs the measured ramp end to end (light at 0, deep at 1, each step in between), every drawn
## person carries a layer texel (tone, age -1 for the body's own, tan and blush in their ranges), a hand set skin lands in
## the row, and the bodies' skin ages follow their rows (old 1, kids 0).
func test_skin_dial_and_layers() -> void:
	var d := Looks.data()
	var ramp: Array = d.get("skinTones", [])
	t.ok(ramp.size() == 8, "eight measured tones on the dial (%d)" % ramp.size())
	var a := Looks.skin_tone(d, 0.0)
	var b := Looks.skin_tone(d, 1.0)
	t.ok(a.is_equal_approx(Color.html(str(ramp[0])).srgb_to_linear()) and b.is_equal_approx(Color.html(str(ramp[7])).srgb_to_linear()), "the dial's ends are the ramp's ends")
	t.ok(a.get_luminance() > b.get_luminance() * 4.0, "the dial spans light to deep")
	var rnd := PackedFloat32Array()
	for k in 16:
		rnd.append(0.37 + 0.03 * k)
	var p := Looks.draw(d, Looks.choices(d, "m", [])[0][0], rnd)
	var lay: Color = (p.texels as PackedColorArray)[10]
	var lr: Dictionary = d.get("skinLayers", {})
	t.ok(is_equal_approx(lay.r, rnd[1]) and lay.g == -1.0, "the layer texel holds the tone and the body's age (%s)" % lay)
	t.ok(lay.b >= float(lr.tan[0]) and lay.b <= float(lr.tan[1]) and lay.a >= float(lr.blush[0]) and lay.a <= float(lr.blush[1]), "tan and blush in their ranges (%s)" % lay)
	var w := Looks.with_skin(d, p.texels, [1.0, 0.5, 0.8, 0.2])
	t.ok(Color(w[0].r, w[0].g, w[0].b).is_equal_approx(Color(b.r, b.g, b.b)) and is_equal_approx(w[10].g, 0.5) and is_equal_approx(w[10].b, 0.8), "a hand set skin lands in the row")
	t.ok(CrowdSkin.skin_age("mh_male_old_o1m") == 1.0 and CrowdSkin.skin_age("mh_kid_boy") == 0.0 and CrowdSkin.skin_age("mh_male_middle") == 0.5, "skin ages by body row")
	# (P2-738) the per sex albedo trim: read from looks.json, 1 when absent, held within 0.5 to 2
	var ld := Looks.data()
	var gm := CrowdSkin.sex_gain(ld, "m")
	var gf := CrowdSkin.sex_gain(ld, "f")
	t.ok(gm >= 0.5 and gm <= 2.0 and gf >= 0.5 and gf <= 2.0 and CrowdSkin.sex_gain({}, "m") == 1.0 and CrowdSkin.sex_gain({"skinSexGain": {"f": 9.0}}, "f") == 2.0, "skin trim by sex (m %.2f, f %.2f)" % [gm, gf])
	# the tan line sits under the outfit row's own sleeve hem: a tee's sleeve ends part way down the arm's axis
	var built_path := "res://characters/rig/crowd/mh_male_o1m.res"
	if ResourceLoader.exists(built_path):
		var bm: Dictionary = (load(built_path) as Resource).get_meta("crowd", {})
		var ms: Array = bm.get("meshes", [])
		var hem := CrowdSkin.sleeve_hem(ms[ms.size() - 1] as Mesh) if not ms.is_empty() else Vector3.ZERO
		t.ok(hem.y < -0.5 and hem.x > 0.0 and is_equal_approx(Vector2(hem.x, hem.y).length(), 1.0), "the arm's axis runs out and down (%s)" % hem)
		var shoulder := Vector2(0.2, float((bm.get("axes", [1.38]) as Array)[0])).dot(Vector2(hem.x, hem.y))
		t.ok(hem.z - shoulder > 0.05 and hem.z - shoulder < 0.35, "mh_male_o1m's tee sleeve ends %.3f m down the arm" % (hem.z - shoulder))
