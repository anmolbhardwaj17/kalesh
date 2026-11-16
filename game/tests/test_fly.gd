## Fly mode (P2-183): the camera's motion maths, the ring for a height, the place list and its keys, the readout and
## the InputMap actions.
extends RefCounted

const FlyCamera := preload("res://camera/fly_camera.gd")
const FlyMode := preload("res://camera/fly_mode.gd")
const FlyPlaces := preload("res://world/fly_places.gd")
const FlyHud := preload("res://ui/fly_hud.gd")
const RingPlan := preload("res://world/streaming/ring_plan.gd")

var t
var tree: SceneTree


func test_offered_only_in_dev_test_and_harness() -> void:
	t.ok(FlyMode.offered(true, false, false), "development play (the editor binary) has it")
	t.ok(FlyMode.offered(false, true, false), "a test build has it")
	t.ok(FlyMode.offered(false, false, true), "a harness run (--debug) has it")
	t.ok(not FlyMode.offered(false, false, false), "a release build does not")


func test_speeds_and_easing() -> void:
	t.near(FlyCamera.wish_speed(false, false), 60.0, 0.01, "default 60 m/s")
	t.near(FlyCamera.wish_speed(true, false), 250.0, 0.01, "Shift 250 m/s")
	t.near(FlyCamera.wish_speed(false, true), 10.0, 0.01, "Ctrl 10 m/s")
	t.near(FlyCamera.wish_speed(true, true), 250.0, 0.01, "Shift wins over Ctrl")
	var v := Vector3.ZERO
	var wish := FlyCamera.wish_velocity(Vector3(0, 0, 1), 0.0, 60.0)
	t.ok(wish.is_equal_approx(Vector3(0, 0, -60)), "W at yaw 0 flies north (-Z): %s" % wish)
	var east := FlyCamera.wish_velocity(Vector3(0, 0, 1), PI / 2.0, 60.0)
	t.ok(east.is_equal_approx(Vector3(60, 0, 0)), "W at yaw PI/2 flies east (+X): %s" % east)
	var right := FlyCamera.wish_velocity(Vector3(1, 0, 0), 0.0, 60.0)
	t.ok(right.is_equal_approx(Vector3(60, 0, 0)), "D at yaw 0 flies east: %s" % right)
	t.near(FlyCamera.wish_velocity(Vector3(1, 1, 1), 0.3, 60.0).length(), 60.0, 0.01, "diagonals are not faster")
	for i in 60:
		v = FlyCamera.ease_velocity(v, wish, 1.0 / 60.0)
	t.near(v.length(), 60.0, 1.5, "a held key is at 98 percent of the speed after a second")
	var w := FlyCamera.ease_velocity(Vector3.ZERO, wish, 1.0 / 60.0)
	t.less(w.length(), 5.0, "one frame of a tap moves gently")


func test_basis_looks_where_the_angles_say() -> void:
	var f := -FlyCamera.basis_of(0.0, 0.0).z
	t.ok(f.is_equal_approx(Vector3(0, 0, -1)), "yaw 0 looks north: %s" % f)
	f = -FlyCamera.basis_of(PI / 2.0, 0.0).z
	t.ok(f.is_equal_approx(Vector3(1, 0, 0)), "yaw PI/2 looks east: %s" % f)
	f = -FlyCamera.basis_of(0.0, -PI / 2.0).z
	t.ok(f.is_equal_approx(Vector3(0, -1, 0)), "pitch -PI/2 looks straight down: %s" % f)
	var up := FlyCamera.basis_of(0.0, -PI / 2.0).y
	t.ok(up.is_equal_approx(Vector3(0, 0, -1)), "and north is up on screen in the top view: %s" % up)
	t.ok(FlyCamera.basis_of(1.0, -0.4).determinant() > 0.99, "no mirror")


func test_top_view_and_back() -> void:
	var c: Camera3D = FlyCamera.new()
	c.set_view(Vector3(0, 100, 0), 0.5, -0.3)
	c.toggle_top()
	t.ok(c.top and is_equal_approx(c.pitch, -PI / 2.0), "T looks straight down")
	c.turn(0.2, 0.5)
	t.ok(is_equal_approx(c.pitch, -PI / 2.0), "the pitch holds in the top view")
	t.near(c.yaw, 0.7, 1e-5, "the yaw still turns the map")
	c.toggle_top()
	t.ok(not c.top and is_equal_approx(c.pitch, -0.3), "T again goes back to the pitch before")
	t.near(c.position.y, 100.0, 1e-5, "at the same height")
	c.free()


func test_ring_for_height() -> void:
	var low: Dictionary = RingPlan.fly_reach(50.0)
	t.near(float(low.radius), 375.0, 0.01, "low down the play ring")
	t.ok(int(low.cap_tiles) == 40, "and the play cap (%d)" % int(low.cap_tiles))
	var high: Dictionary = RingPlan.fly_reach(1500.0)
	t.near(float(high.radius), RingPlan.FLY_MAX_M, 0.01, "high up the ring grows to its most")
	t.ok(int(high.cap_tiles) > 40 and int(high.cap_bytes) >= int(high.cap_tiles) * 1048576, "and the cap grows with it")
	var mid: Dictionary = RingPlan.fly_reach(400.0)
	t.ok(float(mid.radius) > 375.0 and float(mid.radius) < RingPlan.FLY_MAX_M, "in between, in between")


func test_places_resolve_and_pick() -> void:
	var raw := [{"id": "a", "name": "A", "lat": 1.0, "lon": 2.0, "headingDeg": 90}, {"id": "b", "name": "B", "x": 5000.0, "z": 0.0},
		{"id": "c", "name": "C", "x": 10.0, "z": -20.0}]
	var pins := {"pins": {"p1": {"name": "pin one", "lat": 3.0, "lon": 4.0, "headingDeg": 0}}}
	var to_world := func(lat: float, lon: float) -> Dictionary: return {"x": lat * 100.0, "z": lon * 100.0}
	var inside := func(x: float, _z: float) -> bool: return x < 1000.0
	var r: Dictionary = FlyPlaces.resolve(raw, pins, to_world, inside)
	t.ok(r.places.size() == 3, "two places and the pin are inside (%d)" % r.places.size())
	t.ok(r.outside == ["B"], "the place outside is counted: %s" % [r.outside])
	t.near(float(r.places[0].x), 100.0, 1e-5, "lat and lon go through the frame")
	t.near(float(r.places[0].heading), PI / 2.0, 1e-5, "headingDeg is a compass heading in radians")
	t.ok(r.places[2].kind == "pin" and str(r.places[2].id) == "pin:p1", "spawn pins come after the places")
	t.ok(FlyPlaces.digit_pick(1, 0, 23) == 0 and FlyPlaces.digit_pick(0, 0, 23) == 9, "keys 1 and 0 pick rows 1 and 10")
	t.ok(FlyPlaces.digit_pick(3, 2, 23) == 22 and FlyPlaces.digit_pick(4, 2, 23) == -1, "page 3 holds rows 21 to 23")
	t.ok(FlyPlaces.pages(23) == 3 and FlyPlaces.pages(0) == 1, "pages")
	var v: Dictionary = FlyPlaces.view_of({"x": 0.0, "z": 0.0, "heading": 0.0, "height": 120.0}, 200.0)
	t.ok((v.pos as Vector3).is_equal_approx(Vector3(0, 320, 220)), "the camera hangs south of a place looking north: %s" % v.pos)
	var hit: Vector3 = v.pos + (-FlyCamera.basis_of(v.yaw, v.pitch).z) * (120.0 / sin(-float(v.pitch)))
	t.ok(hit.distance_to(Vector3(0, 200, 0)) < 0.01, "and looks at it: %s" % hit)
	t.ok(FlyPlaces.name_at(0, 0, [{"name": "Far", "x": 3000.0, "z": 0.0, "kind": "place"}], [{"name": "Gate", "x": 50.0, "z": 0.0}]) == "Gate",
		"a landmark close by names the spot")
	t.ok(FlyPlaces.name_at(0, 0, [{"name": "Far", "x": 3000.0, "z": 0.0, "kind": "place"}]) == "3.0 km from Far", "else the nearest place")
	t.ok(FlyPlaces.name_at(0, 0, [{"name": "Near", "x": 300.0, "z": 0.0, "kind": "place"}], [{"name": "Gate", "x": 50.0, "z": 0.0}]) == "Near",
		"a listed place within 400 m wins over a landmark")


func test_the_place_file() -> void:
	var raw := FlyPlaces.load_file()
	t.ok(raw.size() >= 20, "the place file has the pilot's places (%d)" % raw.size())
	var ids := {}
	for p: Dictionary in raw:
		t.ok(p.has("name") and ((p.has("lat") and p.has("lon")) or (p.has("x") and p.has("z"))), "place %s has a name and a point" % p.get("id"))
		t.ok(not ids.has(p.id), "id %s is unique" % p.id)
		ids[p.id] = true
	for want: String in ["india_gate", "cp_inner_circle", "chandni_chowk", "ito", "kartavya_path", "rashtrapati_bhavan", "red_fort", "jama_masjid", "khan_market", "aiims", "hauz_khas"]:
		t.ok(ids.has(want), "the list has %s" % want)


func test_readout_and_actions() -> void:
	var lines: Array = FlyHud.readout_text("India Gate", 120.4, 60.0, true, "")
	t.ok(lines[0] == "India Gate" and lines[1] == "120 m up   60 m/s (216 km/h)   TOP VIEW", "readout: %s" % [lines])
	t.ok("F8" in lines[2] and "WASD" in lines[2] and "M places" in lines[2], "the keys line names the keys")
	t.ok(FlyHud.readout_text("", 10, 0, false, "Red Fort")[0] == "Loading Red Fort...", "a jump says what it loads")
	var want := {"fly_toggle": KEY_F8, "fly_up": KEY_E, "fly_down": KEY_Q, "fly_fast": KEY_SHIFT, "fly_slow": KEY_CTRL,
		"fly_top": KEY_T, "fly_places": KEY_M, "fly_look_left": KEY_LEFT, "fly_look_right": KEY_RIGHT, "fly_look_up": KEY_UP,
		"fly_look_down": KEY_DOWN}
	for a: String in want:
		var bound := false
		if InputMap.has_action(a):
			for e in InputMap.action_get_events(a):
				if e is InputEventKey and e.physical_keycode == want[a]:
					bound = true
		t.ok(bound, "%s is bound to %s" % [a, OS.get_keycode_string(want[a])])
	for a: String in ["move_forward", "move_back", "move_left", "move_right"]:
		t.ok(InputMap.has_action(a), "WASD moves through %s" % a)


func test_haze_thins_with_height() -> void:
	t.near(FlyMode.haze_scale(50.0), 1.0, 1e-6, "street level keeps the look's haze")
	t.near(FlyMode.haze_scale(300.0), 0.5, 1e-6, "300 m up half of it")
	t.near(FlyMode.haze_scale(1500.0), 0.1, 1e-6, "1500 m up a tenth")
	t.near(FlyMode.haze_scale(5000.0), FlyMode.HAZE_MIN, 1e-6, "never less than the floor")
