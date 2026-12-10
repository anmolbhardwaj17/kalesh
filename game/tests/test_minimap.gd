## The grey minimap (P2-1068, GAMEPLAY_TRACK.md GP-5): the pure logic of game/ui/hud/minimap_model.gd. Dynamic
## visibility (hides on foot after 8 s calm with no target, shows at once in a vehicle, on a mission, with a target or
## hurt; the peek key for 5 s; On and Off), the zoom radius (80 m on foot, 300 to 340 m at 120 km/h, eased), the map
## frame (heading up in a vehicle within 5 degrees at 4 headings, north up on foot, east right: never mirrored), the
## blip clamped to the edge, the route left and the distance readout, the next turn the same in world and map px,
## the hud.json check; then the view in the test tree reads its element through the HUD.
extends RefCounted

const Model := preload("res://ui/hud/minimap_model.gd")
const Hud := preload("res://ui/hud/hud.gd")
const DT := 1.0 / 60.0

var t
var tree: SceneTree


static func _run(m: Model, seconds: float, vehicle := false, mission := false, target := false, hurt := false, kmh := 0.0) -> void:
	for i in int(round(seconds / DT)):
		m.seen(vehicle, mission, target, hurt, kmh)
		m.step(DT)


func test_dynamic_hides_after_calm_and_shows_at_once() -> void:
	var m := Model.new()
	t.ok(m.load_config({}).is_empty() and m.visibility == "dynamic", "Dynamic by default")
	_run(m, 7.9)
	t.ok(m.visible(), "on foot, calm, no target: still shown at 7.9 s")
	_run(m, 0.2)
	t.ok(not m.visible() and m.why == "calm_hidden", "hidden after 8 s calm (%s)" % m.why)
	m.seen(false, false, true, false, 0.0)
	t.ok(m.visible() and m.why == "target", "a target shows it the same tick")
	_run(m, 9.0, false, false, true)
	t.ok(m.visible(), "a target keeps it shown")
	_run(m, 8.1)
	t.ok(not m.visible(), "the target gone: hidden again after 8 s")
	m.seen(true, false, false, false, 0.0)
	t.ok(m.visible() and m.why == "vehicle", "getting in shows it the same tick")
	_run(m, 8.1)
	m.seen(false, true, false, false, 0.0)
	t.ok(m.visible() and m.why == "mission", "a mission shows it")
	_run(m, 8.1)
	m.seen(false, false, false, true, 0.0)
	t.ok(m.visible() and m.why == "hurt", "a hit shows it")


func test_peek_on_off() -> void:
	var m := Model.new()
	m.load_config({})
	_run(m, 9.0)
	t.ok(not m.visible(), "hidden when calm")
	m.peek()
	t.ok(m.visible() and m.why == "peek", "the peek key shows it")
	_run(m, 4.9)
	t.ok(m.visible(), "still shown 4.9 s after the peek")
	_run(m, 0.2)
	t.ok(not m.visible(), "hidden 5 s after the peek")
	t.ok(m.set_visibility("on") and m.visible(), "On: always shown")
	t.ok(m.set_visibility("off"), "Off is a setting")
	m.seen(true, true, true, false, 50.0)
	m.peek()
	t.ok(not m.visible(), "Off: never shown, not in a vehicle, not on a peek")
	t.ok(not m.set_visibility("sometimes") and m.visibility == "off", "an unknown setting is refused")


func test_zoom_radius_with_speed() -> void:
	var m := Model.new()
	m.load_config({})
	t.ok(is_equal_approx(m.radius_for(0.0), 80.0), "80 m at rest")
	var r120 := m.radius_for(120.0)
	t.ok(r120 >= 300.0 and r120 <= 340.0, "300 to 340 m at 120 km/h (%.1f)" % r120)
	t.ok(is_equal_approx(m.radius_for(200.0), 320.0) and m.radius_for(60.0) > 150.0 and m.radius_for(60.0) < 250.0, "capped above 120 km/h, between at 60")
	_run(m, 3.0, false, false, false, false, 120.0)
	t.ok(is_equal_approx(m.radius, 80.0), "on foot the speed does not zoom (%.1f)" % m.radius)
	_run(m, 4.0, true, false, false, false, 120.0)
	t.ok(m.radius >= 300.0 and m.radius <= 340.0, "eased to 300 to 340 m after 4 s at 120 km/h (%.1f)" % m.radius)
	_run(m, 4.0, false)
	t.ok(absf(m.radius - 80.0) < 1.0, "back to 80 m on foot (%.1f)" % m.radius)


func test_frame_heading_up_and_north_up() -> void:
	var player := Vector2(1200.0, -4650.0)
	var c := Vector2(156, 104)
	for deg: float in [0.0, 90.0, 187.0, 273.0]:
		var h := deg_to_rad(deg)
		var up := Model.up_angle(true, h)
		var xf := Model.frame(player, up, 2.0, c)
		var err := absf(rad_to_deg(angle_difference(Model.up_of(xf), h)))
		var ahead := player + Vector2(sin(h), -cos(h)) * 20.0
		var m := Model.to_map(xf, ahead)
		t.ok(err < 5.0 and m.distance_to(c + Vector2(0, -40)) < 0.01, "in a vehicle at %d deg the map's up is the heading (%.2f deg off); 20 m ahead is 40 px up" % [deg, err])
	var foot := Model.frame(player, Model.up_angle(false, deg_to_rad(120.0)), 1.0, c)
	t.ok(absf(Model.up_of(foot)) < 1e-4, "on foot north is up whatever the heading")
	var east := Model.to_map(foot, player + Vector2(30, 0))
	var north := Model.to_map(foot, player + Vector2(0, -30))
	t.ok(east.x > c.x + 29.0 and absf(east.y - c.y) < 0.01 and north.y < c.y - 29.0, "north up: east is right and north is up (never mirrored)")
	t.ok(is_equal_approx(Model.px_per_m(Vector2(312, 208), 80.0), 1.3), "the radius is half the short side")


func test_blip_clamped_to_edge() -> void:
	var rect := Rect2(0, 0, 312, 208)
	var inside := Model.clamp_to_edge(Vector2(100, 50), rect, 10.0)
	t.ok(not inside.clamped and inside.pos == Vector2(100, 50), "a blip on the map stays where it is")
	var far := Model.clamp_to_edge(Vector2(156 + 1000, 104 - 500), rect, 10.0)
	var p: Vector2 = far.pos
	t.ok(far.clamped and is_equal_approx(p.x, 302.0) and p.y > 10.0 and p.y < 104.0, "a far blip sits on the right edge toward it (%s)" % p)
	var d := (p - Vector2(156, 104)).normalized()
	t.ok(d.dot(Vector2(1000, -500).normalized()) > 0.9999, "on the ray from the middle")


func test_route_left_and_readout() -> void:
	var pts := PackedVector2Array([Vector2(0, 0), Vector2(0, -300), Vector2(400, -300)])
	t.ok(is_equal_approx(Model.length_of(pts), 700.0), "route length 700 m")
	var left := Model.distance_left(pts, Vector2(3, -100))
	t.ok(absf(left - 600.0) < 0.01, "600 m left from 100 m along, 3 m off the line (%.2f)" % left)
	t.ok(absf(Model.distance_left(pts, Vector2(200, -296)) - 200.0) < 0.01, "200 m left on the second leg")
	t.ok(Model.fmt_distance(347.0) == "350 m" and Model.fmt_distance(1234.0) == "1.23 km" and Model.fmt_distance(996.0) == "1.00 km",
		"readout: %s, %s, %s" % [Model.fmt_distance(347.0), Model.fmt_distance(1234.0), Model.fmt_distance(996.0)])
	for m: float in [520.0, 1234.0, 2873.0]:
		var txt := Model.fmt_distance(m)
		var v := float(txt.split(" ")[0]) * (1000.0 if txt.ends_with("km") else 1.0)
		t.ok(absf(v - m) / m < 0.02, "the readout of %.0f m is within 2 percent (%s)" % [m, txt])


func test_next_turn_same_in_world_and_map() -> void:
	# north 100 m, then right (east) 100 m: a right turn at about 100 m
	var w := PackedVector2Array([Vector2(0, 0), Vector2(0, -100), Vector2(100, -100)])
	var tw := Model.next_turn(w, 200.0)
	t.ok(tw.dir == 1 and absf(float(tw.at) - 100.0) <= 5.0, "a right turn in the world plan (%s)" % tw)
	var left := Model.next_turn(PackedVector2Array([Vector2(0, 0), Vector2(0, -100), Vector2(-100, -100)]), 200.0)
	t.ok(left.dir == -1, "a left turn (%s)" % left)
	for deg: float in [0.0, 187.0]:
		var xf := Model.frame(Vector2.ZERO, deg_to_rad(deg), 1.5, Vector2(156, 104))
		var mp := PackedVector2Array()
		for q in w:
			mp.append(xf * q)
		var tm := Model.next_turn(mp, 300.0, 40.0, 7.5)
		t.ok(tm.dir == tw.dir and absf(float(tm.at) / 1.5 - float(tw.at)) <= 6.0, "the map line turns the same way at the same distance with up at %d deg (%s)" % [deg, tm])
	t.ok(Model.next_turn(PackedVector2Array([Vector2(0, 0), Vector2(0, -150)]), 200.0).dir == 0, "a straight route has no turn")


## P2-1119: the frosted panel's maths. The arrow at 75 percent of the height; the north disc on the rounded edge
## along the ray from the arrow toward world north, within 3 degrees of true north at 4 headings in a vehicle and
## straight up on foot; the rounded rectangle's distance; the road tint from night to day; the readout inside the
## panel at the top left, off a blip and off the north disc.
func test_panel_arrow_and_north_disc() -> void:
	var size := Vector2(340, 200)
	var rect := Rect2(Vector2.ZERO, size)
	var a := Model.arrow_point(size, 0.75)
	t.ok(a == Vector2(170, 150), "the arrow sits at the middle, 75 percent down (%s)" % a)
	t.ok(Model.rounded_sdf(Vector2(170, 100), rect, 18.0) < -99.0 and absf(Model.rounded_sdf(Vector2(170, 0), rect, 18.0)) < 1e-4,
		"the rounded rect's distance: inside negative, the top edge 0")
	t.ok(absf(Model.rounded_sdf(Vector2(0, 0), rect, 18.0) - (18.0 * sqrt(2.0) - 18.0)) < 1e-3, "a square corner is outside the round one")
	var player := Vector2(1200.0, -4650.0)
	for deg: float in [0.0, 47.0, 165.0, 290.0]:
		var h := deg_to_rad(deg)
		var xf := Model.frame(player, Model.up_angle(true, h), 1.2, a)
		var p := Model.edge_point(a, Model.north_dir(xf), rect, 18.0)
		var drawn := Model.bearing_deg(p - a)
		# heading up: world north shows at minus the heading from the map's up
		var want := wrapf(-deg, -180.0, 180.0)
		var err := absf(angle_difference(deg_to_rad(drawn), deg_to_rad(want)))
		t.ok(rad_to_deg(err) < 3.0 and absf(Model.rounded_sdf(p, rect, 18.0)) < 0.01,
			"heading %d: the north disc at %.2f deg (want %.2f), on the edge (%s)" % [deg, drawn, want, p])
		# the same from a north point projected through the frame (independent of north_dir)
		var np := Model.to_map(xf, player + Vector2(0, -50))
		t.ok(absf(angle_difference(deg_to_rad(Model.bearing_deg(np - a)), deg_to_rad(drawn))) < deg_to_rad(0.01), "the disc lies on the ray to a point 50 m north")
	var foot := Model.frame(player, Model.up_angle(false, 2.0), 1.2, a)
	var fp := Model.edge_point(a, Model.north_dir(foot), rect, 18.0)
	t.ok(fp.distance_to(Vector2(170, 0)) < 0.01, "on foot the north disc sits top middle (%s)" % fp)


func test_panel_tint_and_readout() -> void:
	t.ok(Model.road_tint(1.0).is_equal_approx(Model.ROAD_DAY) and Model.road_tint(0.0).is_equal_approx(Model.ROAD_NIGHT), "the road tint ends")
	var night := Model.road_tint(0.0)
	t.ok(night.b > night.r and night.r >= night.g and night.b - night.g < 0.12, "night roads are a slate grey with a hint of violet (%s)" % night)
	var lum := func(c: Color) -> float: return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b
	t.ok(lum.call(Model.road_tint(1.0)) > 0.9, "day roads near white")
	var map := Vector2(340, 200)
	var pill := Vector2(66, 24)
	var plain := Model.readout_at(map, pill, Vector2.INF, 9.0, 12.0)
	t.ok(plain == Vector2(12, 12), "with no blip the readout sits top left inside (%s)" % plain)
	var tl := Model.readout_at(map, pill, Vector2(40, 10), 9.0, 12.0)
	t.ok(tl.x == 12.0 and tl.y > 30.0 and Model.readout_overlap(Rect2(tl, pill), Vector2(40, 10), 9.0) == 0.0, "a blip at the top left moves it a row down, still left (%s)" % tl)
	var nd := Model.readout_at(map, pill, Vector2.INF, 9.0, 12.0, [[Vector2(24, 22), 12.0]])
	t.ok(nd.x == 12.0 and nd.y > 30.0, "the north disc at the top left moves it a row down (%s)" % nd)
	var never := 0
	for bx in range(0, 341, 4):
		for by: float in [10.0, 40.0, 100.0]:
			if Model.readout_at(map, pill, Vector2(bx, by), 9.0, 12.0).x != 12.0:
				never += 1
	t.ok(never == 0, "it never leaves the left side, wherever the blip is (%d)" % never)


func test_config_check() -> void:
	var f := FileAccess.get_file_as_string("res://data/hud.json")
	var cfg: Variant = JSON.parse_string(f)
	t.ok(cfg is Dictionary and Model.validate(cfg).is_empty(), "game/data/hud.json passes (%s)" % [Model.validate(cfg) if cfg is Dictionary else "no JSON"])
	t.ok(str(cfg.minimap.visibility) == "dynamic", "the shipped setting is Dynamic")
	var bad := [
		[{"minimap": {"visibility": "auto"}}, "visibility"],
		[{"minimap": {"hideAfterS": 0}}, "hideAfterS"],
		[{"minimap": {"radiusFootM": 400, "radiusMaxM": 320}}, "radiusMaxM"],
		[{"minimap": {"zoom": 2}}, "not a known key"],
		[{"minimap": {"arrowAt": 0.95}}, "arrowAt"],
		[{"minimap": {"blurPx": 0}}, "blurPx"],
		[{"minimap": []}, "object"],
	]
	for b: Array in bad:
		var errs := Model.validate(b[0])
		t.ok(errs.size() == 1 and str(b[1]) in errs[0], "refused: %s (%s)" % [b[0], errs])


## The view in the test tree: a fake player on foot with no city reads a shown minimap element with its numbers.
func test_view_element() -> void:
	var root := tree.root
	var old_size := root.size
	root.size = Vector2i(1920, 1080)
	var player := Node3D.new()
	player.add_to_group("player")
	root.add_child(player)
	var hud: CanvasLayer = Hud.new()
	root.add_child(hud)
	await tree.process_frame
	await tree.process_frame
	# P2-1099: the slot slides in through the HUD motion module; step it to rest
	for i in 20:
		hud.motion.step(1.0 / 60.0)
	await tree.process_frame
	var e: Dictionary = hud.info().elements.minimap
	t.ok(e.visible and e.value.setting == "dynamic" and not e.value.inVehicle, "the minimap shows on foot at first (%s)" % [e.value.why])
	t.ok(e.rect[2] > 200 and e.rect[0] >= 57.5 and e.rect[1] + e.rect[3] <= 1080 - 54, "bottom left in the safe margins of 3 and 5 percent (%s)" % [e.rect])
	t.ok(absf(float(e.value.upDeg)) < 0.01 and absf(float(e.value.radiusM) - 80.0) < 0.5, "north up and 80 m on foot (%s, %s)" % [e.value.upDeg, e.value.radiusM])
	t.ok(e.value.configErrors.is_empty() and e.text == "" and e.value.target == "", "no config error, no target, no readout")
	hud.queue_free()
	player.queue_free()
	root.size = old_size
	await tree.process_frame
