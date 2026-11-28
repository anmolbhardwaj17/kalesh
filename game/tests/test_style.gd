## Phase 0 style tests (P0-011): the --light arg, the sun direction maths in the game frame (east +X, north -Z),
## the grade, the material swap by key and the wear data that drives the Old Delhi grime.
extends RefCounted

const Stylised := preload("res://render/styles/stylised.gd")
const Kit := preload("res://scenes/standin/kit.gd")
const Builder := preload("res://scenes/standin/builder.gd")
const DIR := "res://render/styles/"

var t
var tree: SceneTree


func _style(id: String, light: String) -> RefCounted:
	return load(DIR + id + ".gd").new(load(DIR + id + ".tres"), load(DIR + "light_" + light + ".tres"))


func test_light_arg() -> void:
	var d := GameArgs.parse(PackedStringArray(["--style=stylised", "--light=golden"]))
	t.ok(d.style == "stylised" and d.light == "golden" and d.unknown.is_empty(), "--light is a known value arg")
	t.ok(GameArgs.parse(PackedStringArray()).light == "", "no light by default")


func test_sun_vector_axes() -> void:
	var n: Vector3 = Stylised.sun_vector(0.0, 0.0)
	t.near(n.z, -1.0, 1e-6, "azimuth 0 is north, which is -Z")
	var e: Vector3 = Stylised.sun_vector(90.0, 0.0)
	t.near(e.x, 1.0, 1e-6, "azimuth 90 is east, which is +X")
	var up: Vector3 = Stylised.sun_vector(123.0, 90.0)
	t.near(up.y, 1.0, 1e-6, "elevation 90 is straight up")
	var w: Vector3 = Stylised.sun_vector(270.0, 12.0)
	t.ok(w.x < -0.9 and w.y > 0.2 and w.y < 0.21, "a low western sun is -X and a little up")


func test_sun_node_shines_away_from_the_sun() -> void:
	var root := Node3D.new()
	tree.root.add_child(root)
	var sun := DirectionalLight3D.new()
	root.add_child(sun)
	var st := _style("stylised", "golden")
	st.setup_sun(sun)
	var to_sun: Vector3 = Stylised.sun_vector(st.light.sun_azimuth_deg, st.light.sun_elevation_deg)
	t.near((-sun.global_basis.z).dot(-to_sun), 1.0, 1e-4, "the light travels along its -Z, away from the sun")
	t.ok(sun.global_basis.determinant() > 0.0, "no mirrored sun basis")
	root.free()


func test_grade() -> void:
	var z := Vector3.ZERO
	var g: Vector3 = Stylised.grade(Vector3(0.5, 0.5, 0.5), z, z, 1.4)
	t.near(g.distance_to(Vector3(0.5, 0.5, 0.5)), 0.0, 1e-6, "saturation leaves greys alone")
	var warm: Vector3 = Stylised.grade(Vector3(0.9, 0.9, 0.9), z, Vector3(0.05, 0.0, -0.05), 1.0)
	t.ok(warm.x > warm.z, "a warm highlight tint makes bright greys warm")
	var c: Vector3 = Stylised.grade(Vector3(1, 1, 1), Vector3(0.1, 0.1, 0.1), Vector3(0.1, 0.1, 0.1), 2.0)
	t.ok(c.x <= 1.0 and c.y <= 1.0 and c.z <= 1.0, "clamped to 0..1")


func test_every_kit_material_has_a_styled_twin() -> void:
	for id in ["stylised", "stylised_grime"]:
		var st := _style(id, "afternoon")
		var mats := Kit.materials()
		for k in mats:
			t.ok(st.material_for(mats[k]) != null, "%s styles kit material %s" % [id, k])
		t.ok(st.material_for(StandardMaterial3D.new()) == null, "%s leaves unknown materials alone" % id)
	var b := _style("stylised", "afternoon")
	var g := _style("stylised_grime", "afternoon")
	var mats := Kit.materials()
	t.near(b.material_for(mats["matte"]).get_shader_parameter("wear_scale"), 0.0, 1e-6, "look B has no grime")
	t.near(g.material_for(mats["matte"]).get_shader_parameter("wear_scale"), 1.0, 1e-6, "B+D turns the grime layer on")
	t.ok(g.material_for(mats["satin"]) is StandardMaterial3D, "people and signs (satin) get no grime shader")


func test_wear_follows_the_area() -> void:
	t.ok(Builder.AREA_WEAR.get("Bazaar", 0.0) > 0.5, "the old city bazaar is worn")
	t.ok(Builder.AREA_WEAR.get("Lutyens", 0.0) < 0.1, "the Lutyens block is near clean")
	var root := Node3D.new()
	tree.root.add_child(root)
	Builder.new().build(root, "areas")
	var bazaar := root.get_node("Bazaar")
	t.ok(bazaar.get_meta("wear") > 0.5 and bazaar.get_meta("facades").size() == 2, "bazaar mesh carries wear and its shop fronts")
	t.ok(bazaar.get_meta("facades")[0][3].size() > 10, "west shop front lists its wall piers")
	t.ok(root.get_node("Lutyens").get_meta("wear") < 0.1, "lutyens mesh is near clean")
	root.free()


func test_environment_settings() -> void:
	var env: Environment = _style("stylised", "golden").environment()
	t.ok(env.ssao_enabled and env.glow_enabled and env.fog_enabled, "SSAO, glow and haze on")
	t.ok(env.adjustment_color_correction is ImageTexture3D, "a 3D LUT grade")


# ---------------------------------------------------------------- batch B (P0-034)

const DayCycle := preload("res://render/day_cycle.gd")


func test_time_and_style_off_args() -> void:
	var d := GameArgs.parse(PackedStringArray(["--style=stylised_b", "--time=21.5", "--style-off=volfog,lights"]))
	t.ok(d.time == "21.5" and d.style_off == "volfog,lights" and d.unknown.is_empty(), "--time and --style-off are value args")


func test_day_cycle_keys_are_the_presets() -> void:
	for id in DayCycle.PRESET_HOURS:
		var at: Resource = DayCycle.at(DayCycle.PRESET_HOURS[id])
		var p: Resource = DayCycle.key(id)
		t.near(at.sun_elevation_deg, p.sun_elevation_deg, 1e-4, "--time at the %s hour is the %s preset (sun)" % [id, id])
		t.near(at.exposure, p.exposure, 1e-4, "--time at the %s hour is the %s preset (exposure)" % [id, id])


## P2-083 step 2: a preset read from disk inside a live relight frame cost about 3 ms (relight_live_street); the first
## key() call loads every key preset, so the running clock never meets an unloaded one.
func test_day_cycle_first_key_loads_every_preset() -> void:
	DayCycle._cache.clear()
	DayCycle.key("afternoon")
	for k: Array in DayCycle.KEYS:
		t.ok(DayCycle._cache.has(str(k[1])), "the %s preset is loaded with the first key" % k[1])


func test_day_cycle_is_continuous_and_wraps() -> void:
	var worst := 0.0
	var prev: Resource = DayCycle.at(0.0)
	var h := 0.05
	while h <= 24.0:
		var cur: Resource = DayCycle.at(h)
		worst = maxf(worst, absf(cur.sun_energy - prev.sun_energy))
		prev = cur
		h += 0.05
	t.ok(worst < 0.25, "sun energy changes smoothly through the day (largest 3 minute step %.3f)" % worst)
	t.near(DayCycle.at(24.0).night, DayCycle.at(0.0).night, 1e-6, "midnight wraps")
	t.ok(DayCycle.at(13.0).night < 0.05 and DayCycle.at(23.0).night > 0.95, "lights off at noon, on at night")
	t.ok(DayCycle.at(14.0).heat > 0.5 and DayCycle.at(3.0).heat == 0.0, "heat shimmer only by day")
	var mid: float = DayCycle.blend(DayCycle.key("dusk"), DayCycle.key("night"), 0.5).sun_azimuth_deg
	t.ok(mid > 140.0 and mid < 290.0, "the azimuth blends the short way round (%.1f)" % mid)


func test_stylised_b_materials_and_presets() -> void:
	for light in ["dawn", "afternoon", "golden", "night"]:
		var st := _style("stylised_b", light)
		var mats := Kit.materials()
		for k in mats:
			t.ok(st.material_for(mats[k]) != null, "stylised_b %s styles kit material %s" % [light, k])
		t.ok(st.material_for(mats["satin"]) is StandardMaterial3D, "people stay on a clean material (%s)" % light)
		var tiles: Texture2DArray = st.material_for(mats["matte"]).get_shader_parameter("tiles")
		t.ok(tiles != null and tiles.get_layers() == 6 and tiles.get_width() == 512, "six generated tiling layers load")
	t.ok(load(DIR + "light_night.tres").night == 1.0 and load(DIR + "light_afternoon.tres").night == 0.0, "night flag on the presets")


## P0-037: stylised B runs the lean path (no volumetric fog, calm surfaces, night fill, dawn contrast); realistic keeps
## the P0-034 setup.
func test_stylised_b_lean_path_for_the_performance_target() -> void:
	var weights := {}
	for light in ["dawn", "afternoon", "golden", "night"]:
		var st := _style("stylised_b", light)
		t.ok(st._lean(), "stylised_b %s is lean" % light)
		t.ok(not st.environment().volumetric_fog_enabled, "no volumetric fog pass (%s)" % light)
		t.near(st.material_for(Kit.materials()["road"]).get_shader_parameter("calm"), 1.0, 1e-6, "calm surfaces on (%s)" % light)
		weights[light] = st._dawn_weight()
	t.near(weights.dawn, 1.0, 1e-6, "dawn gets the full contrast lift")
	t.ok(weights.afternoon == 0.0 and weights.golden == 0.0 and weights.night == 0.0, "only dawn gets the contrast lift")
	var night := _style("stylised_b", "night")
	t.ok(night.environment().ambient_light_sky_contribution < 1.0, "moonlit fill colour at night")
	var real := _style("realistic", "night")
	t.ok(not real._lean(), "realistic keeps the P0-034 setup")
	t.ok(real.material_for(Kit.materials()["road"]).get_shader_parameter("calm") == null, "realistic leaves calm unset")
	var p34 := _style("stylised_b", "golden")
	p34.set_off(PackedStringArray(["p34"]))
	t.ok(not p34._lean(), "--style-off=p34 measures the old setup")


## P2-265: every soft filter draws its penumbra as a band of halftone dots (a few taps turned by a screen hash, no TAA
## to average them); the sun's shadows are hard filtered on the default 4096 atlas (8192 cost 2.2 to 2.9 ms), set once.
func test_stylised_b_sun_shadow_has_no_dithered_penumbra() -> void:
	var SB: GDScript = load(DIR + "stylised_b.gd")
	var root := Node3D.new()
	tree.root.add_child(root)
	var sun := DirectionalLight3D.new()
	root.add_child(sun)
	var st := _style("stylised_b", "afternoon")
	st.setup_sun(sun)
	t.ok(SB._shadow_q == RenderingServer.SHADOW_QUALITY_SOFT_LOW, "soft Low under the look's temporal AA (P2-478, test_anti_alias.gd)")
	t.ok(SB._shadow_atlas == SB.SHADOW_ATLAS, "the directional shadow atlas is %d" % SB.SHADOW_ATLAS)
	t.near(sun.light_angular_distance, 0.0, 1e-6, "no PCSS (its blocker search is hashed too)")
	# (P2-436) the split layout of the smallest shadow texel on screen over the on-foot views: 0.03, 0.09, 0.28
	t.near(sun.directional_shadow_split_1, 0.03, 1e-6, "the first split ends near (finer texels where the player looks)")
	t.near(sun.directional_shadow_split_2, 0.09, 1e-6, "the second split ends at 21.6 m of the 240")
	t.near(sun.directional_shadow_split_3, 0.28, 1e-6, "the third split ends at 67 m of the 240")
	var low := _style("stylised_b", "afternoon")
	low.set_off(PackedStringArray(["shadowlow", "atlas8k"]))
	low.setup_sun(sun)
	t.ok(SB._shadow_q == RenderingServer.SHADOW_QUALITY_SOFT_LOW, "--style-off=shadowlow puts the old Low filter back")
	t.ok(SB._shadow_atlas == 8192, "--style-off=atlas8k the finer atlas")
	st.setup_sun(sun)
	root.free()


# ---------------------------------------------------------------- realistic reference (P0-038)


func test_realistic_turns_on_the_pbr_layer_and_the_render_features() -> void:
	t.ok("realistic" in load("res://render/style_runner.gd").STYLES, "realistic is a known style id")
	for light in ["dawn", "afternoon", "golden", "night"]:
		var st := _style("realistic", light)
		var mats := Kit.materials()
		for k in mats:
			t.ok(st.material_for(mats[k]) != null, "realistic %s styles kit material %s" % [light, k])
		t.ok(st.material_for(mats["satin"]) is StandardMaterial3D, "people stay on a clean material (%s)" % light)
		var road: ShaderMaterial = st.material_for(mats["road"])
		t.near(road.get_shader_parameter("pbr"), 1.0, 1e-6, "PBR layer on (%s)" % light)
		var env: Environment = st.environment()
		t.ok(env.ssr_enabled and env.ssil_enabled and env.volumetric_fog_enabled and not env.sdfgi_enabled, "SSR, SSIL and volumetric fog on, SDFGI opt-in (%s)" % light)
		t.ok(env.tonemap_mode == Environment.TONE_MAPPER_FILMIC, "filmic tonemap (%s)" % light)
		t.ok((env.sky.sky_material is PhysicalSkyMaterial) == (light != "night"), "physical sky by day only (%s)" % light)
	var b := _style("stylised_b", "dawn")
	var bp: Variant = b.material_for(Kit.materials()["road"]).get_shader_parameter("pbr")
	t.ok(bp == null or float(bp) == 0.0, "stylised_b keeps the PBR layer off")
	t.ok(load(DIR + "light_dawn.tres").wet > load(DIR + "light_afternoon.tres").wet, "dawn streets are wetter than the afternoon")
	t.ok(load(DIR + "light_afternoon.tres").dust > load(DIR + "light_dawn.tres").dust, "the afternoon is dustier than dawn")


func test_builder_records_dressing_anchors_without_geometry() -> void:
	var root := Node3D.new()
	tree.root.add_child(root)
	Builder.new().build(root, "areas")
	var kinds := {}
	for a in root.get_node("Bazaar").get_meta("anchors", []):
		kinds[a[0]] = kinds.get(a[0], 0) + 1
	for k in ["shop", "window", "balcony", "tank", "roof", "lane", "pole", "person"]:
		t.ok(kinds.get(k, 0) > 0, "bazaar records %s anchors (%d)" % [k, kinds.get(k, 0)])
	t.ok(not root.get_node("Bazaar").has_node("Dressing"), "the default look adds no dressing")
	root.free()


# ---------------------------------------------------------------- default look and the day clock (P1-002)

const DayClockScript := preload("res://core/day_clock.gd")
const SimClockScript := preload("res://core/sim_clock.gd")
const RUNNER := "res://render/style_runner.gd"


func test_no_style_arg_is_stylised_b_and_none_loads_no_runner() -> void:
	t.ok(GameArgs.style_id(GameArgs.parse(PackedStringArray()).style) == "stylised_b", "no --style gives stylised_b")
	t.ok(GameArgs.style_id("none") == "none" and GameArgs.style_id("stylised") == "stylised", "--style=<id> is kept")
	t.ok(GameArgs.style_id("", "render") == "none", "an architecture bench sets up its own look")
	var keep: String = GameArgs.style
	GameArgs.style = GameArgs.style_id("")
	var r: RefCounted = GameArgs.make_style_runner(tree)
	t.ok(r != null and r.style_id == "stylised_b" and r.style != null, "the default args make a stylised_b runner")
	if r != null:
		t.near(r.hour, 15.0, 1e-9, "the default look starts at 15:00")
		t.near(r.style.light.sun_elevation_deg, DayCycle.key("afternoon").sun_elevation_deg, 1e-9,
			"15:00 is the afternoon preset itself")
		r.stop()
	GameArgs.style = "none"
	t.ok(GameArgs.make_style_runner(tree) == null, "--style=none loads no style runner")
	GameArgs.style = keep


func test_day_clock_start_from_args() -> void:
	var s: Dictionary = DayClockScript.start("", "")
	t.ok(s.hour == 15.0 and not s.pinned, "no args: 15:00, running")
	s = DayClockScript.start("golden", "")
	t.ok(s.hour == 17.75 and s.pinned, "--light=golden pins 17.75")
	s = DayClockScript.start("night", "9.5")
	t.ok(s.hour == 9.5 and s.pinned, "--time wins over --light and pins")
	s = DayClockScript.start("", "25")
	t.near(s.hour, 1.0, 1e-9, "--time wraps into 0..24")
	t.ok(DayClockScript.label(17.75) == "17:45" and DayClockScript.label(23.999) == "00:00", "clock labels")
	# the exact key hour is the preset itself, so --time=17.75 is the approved --light=golden look
	var g: Resource = DayCycle.at(17.75)
	var k: Resource = DayCycle.key("golden")
	t.ok(g.sun_color == k.sun_color and g.exposure == k.exposure and g.fog_density == k.fog_density,
		"--time=17.75 is exactly the golden preset")


func test_day_clock_advances_one_game_hour_on_the_sim_clock() -> void:
	var sim: Node = SimClockScript.new()
	var day: Node = DayClockScript.new()
	sim.sim_tick.connect(day.advance)
	var before: Resource = DayCycle.at(day.hour)
	# one game hour of sim seconds, one tick per physics frame
	sim.run_frames(roundi(60.0 / DayClockScript.DEFAULT_RATE))
	t.near(day.hour, 16.0, 1e-6, "one game hour after %.0f sim seconds" % (1.0 / DayClockScript.DEFAULT_RATE))
	var after: Resource = DayCycle.at(day.hour)
	t.ok(absf(after.sun_elevation_deg - before.sun_elevation_deg) > 1.0 and after.sun_color != before.sun_color,
		"the blended light changes: sun %.1f to %.1f degrees" % [before.sun_elevation_deg, after.sun_elevation_deg])
	# C1: the time scale changes how many physics frames run per real second, never the sim per frame
	sim.set_scale(2.0)
	sim.run_frames(3600)
	t.near(day.hour, 16.5, 1e-6, "60 sim seconds are half a game hour at any time scale")
	sim.set_scale(1.0)
	sim.hold({"at": sim.t})
	sim.run_frames(3600)
	t.near(day.hour, 16.5, 1e-6, "a held sim holds the day")
	sim.hold({"release": true})
	day.set_time({"pin": true})
	sim.run_frames(3600)
	t.near(day.hour, 16.5, 1e-6, "a pinned clock stands still")
	day.set_time({"hour": 23.9, "pin": false})
	sim.run_frames(1440)
	t.near(day.hour, 0.1, 1e-6, "midnight wraps")
	sim.free()
	day.free()


func test_scene_load_follows_the_day_clock() -> void:
	var clock: Node = tree.root.get_node("DayClock")
	var keep: Dictionary = clock.state()
	var r: RefCounted = load(RUNNER).new(tree, "stylised_b", "", "", "")
	var afternoon: float = r.style.light.sun_elevation_deg
	clock.set_time({"hour": 15.0 + 0.5 / 60.0})
	t.ok(not r.follow_clock(), "under a game minute: the light is kept")
	clock.set_time({"hour": 16.0})
	t.ok(r.follow_clock(), "a game hour later a scene load builds the light again")
	t.near(r.hour, 16.0, 1e-9, "the look's hour is the clock's")
	t.ok(absf(r.style.light.sun_elevation_deg - afternoon) > 1.0, "the new light is the 16:00 blend")
	r.stop()
	clock.set_time({"hour": keep.hour, "rate": keep.rate, "pin": keep.pinned})


func test_time_of_day_is_in_state() -> void:
	var keep_port: int = GameArgs.debug_port
	GameArgs.debug_port = 47181 + 613
	var server: Node = load(GameArgs.DEBUG_SERVER_PATH).new()
	tree.root.add_child(server)
	var st: Dictionary = server.state()
	t.ok(st.has("time") and st.time.hour is float and st.time.clock is String and st.time.pinned is bool
		and st.time.rate is float, "state().time has hour, clock, rate and pinned: %s" % [st.get("time")])
	t.ok("timeOfDay" in server.METHODS, "timeOfDay is a debug server method")
	tree.root.remove_child(server)
	server.free()
	GameArgs.debug_port = keep_port


# ---------------------------------------------------------------- live relight (P1-028)


## Every light-driven Environment setting of a relit look equals a fresh build at that light: a scene that stays loaded
## from golden to night looks like one loaded at night (sky, ambient and night fill, exposure, haze, dawn contrast).
func test_relight_in_place_matches_a_fresh_build() -> void:
	for pair in [["golden", "night"], ["afternoon", "dawn"], ["night", "afternoon"]]:
		var st := _style("stylised_b", pair[0])
		var env: Environment = st.environment()
		st.relight(DayCycle.key(pair[1]).duplicate(), true)
		var fresh: Environment = _style("stylised_b", pair[1]).environment()
		t.ok(st.environment() == env, "%s to %s: the same Environment object (no rebuild)" % pair)
		var sm: ShaderMaterial = env.sky.sky_material
		var fm: ShaderMaterial = fresh.sky.sky_material
		for u in ["sky_top", "sky_horizon", "energy", "disc_deg", "cloud_cover", "city_glow"]:
			t.ok(sm.get_shader_parameter(u) == fm.get_shader_parameter(u), "%s to %s: the sky %s" % [pair[0], pair[1], u])
		for p in ["ambient_light_energy", "ambient_light_color", "ambient_light_sky_contribution", "tonemap_exposure",
				"fog_light_color", "fog_density", "fog_sun_scatter", "adjustment_contrast"]:
			t.ok(env.get(p) == fresh.get(p), "%s to %s: %s %s (fresh %s)" % [pair[0], pair[1], p, env.get(p), fresh.get(p)])
		t.ok(env.adjustment_color_correction == fresh.adjustment_color_correction, "%s to %s: the exact grade LUT" % pair)


## Night lights and lit windows a live look makes at any hour: hidden by day, on at night, energy by the night factor;
## the daylight bounce lights the other way round. The window pane share follows the light.
func test_live_night_lights_and_windows_follow_the_light() -> void:
	var st := _style("stylised_b", "golden")
	t.ok(st.can_relight() and st._live(), "stylised_b relights live")
	t.ok(not _style("realistic", "golden").can_relight(), "realistic keeps the rebuild on a scene load")
	var lamp := SpotLight3D.new()
	var shop := OmniLight3D.new()
	var bounce := OmniLight3D.new()
	st._night_light(lamp, 300.0)
	st._night_light(shop, 2.2, 0.5)
	st._night_light(bounce, -1.0)
	t.ok(not lamp.visible and not shop.visible and bounce.visible, "golden: lamps off, the bounce light on")
	var win: ShaderMaterial = st.material_for(_named_material("winlit"))
	t.near(win.get_shader_parameter("share"), 0.08, 1e-6, "golden: 8% of the window panes lit")
	st.relight(DayCycle.at(19.0), true)
	t.ok(lamp.visible and shop.visible and bounce.light_energy < 0.2, "dusk: lamps and shop lights on, bounce dimmed")
	t.near(lamp.light_energy, 300.0 * 0.75, 1e-3, "lamp energy by the night factor")
	t.near(win.get_shader_parameter("share"), 0.4, 1e-6, "dusk: 40% of the window panes lit")
	st.relight(DayCycle.key("night").duplicate(), true)
	t.near(lamp.light_energy, 300.0, 1e-3, "full night: full lamp energy")
	t.ok(not bounce.visible, "full night: the daylight bounce light is off")
	var stats: Dictionary = st.live_stats()
	t.ok(stats.nightLights == 2 and stats.nightLightsOn == 2, "stats count the night lights: %s" % [stats])
	st.relight(DayCycle.key("afternoon").duplicate(), true)
	t.ok(not lamp.visible and bounce.visible and win.get_shader_parameter("share") == 0.0, "afternoon: all off again")
	lamp.free()
	shop.free()
	bounce.free()


## A running clock gets its grade LUT from a worker thread (quantised); poll() puts it into the same Environment.
func test_live_grade_lut_comes_from_a_worker_thread() -> void:
	var st := _style("stylised_b", "golden")
	var env: Environment = st.environment()
	var before: Texture3D = env.adjustment_color_correction
	st.relight(DayCycle.at(18.6), false)
	t.ok(st.lut_busy(), "a new blend starts a worker-thread LUT")
	t.ok(env.adjustment_color_correction == before, "the old grade stays until it is ready")
	st.finish()
	st.relight(DayCycle.at(18.6), false)
	var deadline := Time.get_ticks_msec() + 5000
	while st.lut_busy() and Time.get_ticks_msec() < deadline:
		OS.delay_msec(5)
		st.poll()
	t.ok(not st.lut_busy() and env.adjustment_color_correction != before, "the worker LUT is in the Environment")
	t.ok(env.adjustment_color_correction.get_depth() == Stylised.LUT_SIZE, "a full size LUT")


## The runner relights a loaded scene when the clock moves, without building the style again.
func test_runner_relights_live_without_a_rebuild() -> void:
	var clock: Node = tree.root.get_node("DayClock")
	var keep: Dictionary = clock.state()
	clock.set_time({"hour": 17.0, "pin": true})
	var r: RefCounted = load(RUNNER).new(tree, "stylised_b", "", "17", "")
	var builds: int = r.builds
	var env: Environment = r.style.environment()
	clock.set_time({"hour": 17.0 + 0.5 / 60.0})
	t.ok(not r.relight_to_clock(), "under a game minute: no relight")
	clock.set_time({"hour": 20.0})
	t.ok(r.relight_to_clock(), "three game hours later the look relights")
	t.ok(r.builds == builds and r.style.environment() == env, "no rebuild: the same style and Environment")
	t.near(r.hour, 20.0, 1e-9, "the look's hour is the clock's")
	t.ok(r.style.light.night > 0.9, "20:00 is night: %.2f" % r.style.light.night)
	var live: Dictionary = r.live_state()
	t.ok(live.relights == 1 and live.live, "live state counts the relight: %s" % [live])
	r.stop()
	clock.set_time({"hour": keep.hour, "rate": keep.rate, "pin": keep.pinned})


func _named_material(key: String) -> Material:
	var m := StandardMaterial3D.new()
	m.resource_name = key
	return m


## Flat stand-in colours (the scaffold ground, the streamed city's tile materials) get a darker twin under the look;
## dark colours (asphalt) keep their albedo; kit materials and unmarked materials are untouched.
func test_flat_stand_ins_get_a_darker_twin() -> void:
	var st := _style("stylised_b", "afternoon")
	var sand := StandardMaterial3D.new()
	sand.albedo_color = Color(0.784314, 0.705882, 0.541176)
	sand.set_meta(Stylised.FLAT_META, true)
	var road := StandardMaterial3D.new()
	road.albedo_color = Color(0.22, 0.22, 0.24)
	road.set_meta(Stylised.FLAT_META, true)
	var tw: StandardMaterial3D = st.material_for(sand)
	t.ok(tw != null and tw != sand and tw.albedo_color.get_luminance() < sand.albedo_color.get_luminance() - 0.15,
		"sand reads darker: %s to %s" % [sand.albedo_color, tw.albedo_color if tw != null else null])
	t.ok(st.material_for(sand) == tw, "one twin per stand-in material")
	var rt: StandardMaterial3D = st.material_for(road)
	t.ok(rt != null and absf(rt.albedo_color.r - 0.22) < 0.02, "asphalt keeps its albedo: %s" % [rt.albedo_color if rt != null else null])
	t.ok(st.material_for(StandardMaterial3D.new()) == null, "an unmarked material is kept")
	var TileMesh := load("res://world/systems/tile_mesh.gd")
	t.ok((TileMesh.stand_ins()["ground"] as Material).has_meta(Stylised.FLAT_META), "the city tile materials are flat stand-ins")


# ---------------------------------------------------------------- shade, sky and street lamps (P2-052)


const StreetLamps := preload("res://render/street_lamps.gd")
const StreetLampMeshes := preload("res://render/street_lamp_meshes.gd")
const StylisedBScript := preload("res://render/styles/stylised_b.gd")


## The shade fill is the preset's neutral warm grey with only a share of the sky's light by day (dusk and night: a cool grey); never blue
## (FIDELITY_BAR.md row 8); the sky is the stylised B sky shader with a disc by day and clouds in all four lights.
func test_shade_is_warm_grey_and_the_sky_has_clouds_and_a_sun() -> void:
	for light in ["dawn", "afternoon", "golden", "dusk", "night"]:
		var p: Resource = DayCycle.key(light)
		var c: Color = p.ambient_color
		if light in ["dusk", "night"]:
			# P2-075 round 2 (owner: "too yellow"): after sunset the shade is a cool blue-grey from the sky against the
			# warm lamp pools, but a grey, never navy
			t.ok(c.b >= c.r and c.b - c.r <= 0.1, "%s: the shade is a cool grey (%s)" % [light, c])
		else:
			t.ok(c.b <= c.r and c.b <= c.g, "%s: the shade colour is not blue (%s)" % [light, c])
		t.ok(p.ambient_sky_share <= 0.4, "%s: at most 40%% of the fill from the sky (%.2f)" % [light, p.ambient_sky_share])
		t.ok(p.shadow_tint.z <= p.shadow_tint.x + 0.005, "%s: the grade does not push shade toward blue" % light)
		t.ok(p.cloud_cover > 0.0, "%s: a cloud layer" % light)
	for light in ["dawn", "afternoon", "golden"]:
		t.ok(DayCycle.key(light).disc_deg > 0.5, "%s: a sun disc" % light)
	var env: Environment = _style("stylised_b", "afternoon").environment()
	t.ok(env.sky.sky_material is ShaderMaterial, "the stylised B sky shader")
	t.near(env.ambient_light_sky_contribution, DayCycle.key("afternoon").ambient_sky_share, 1e-6, "the fill's sky share")
	t.ok(env.ambient_light_color == DayCycle.key("afternoon").ambient_color, "the fill colour from the preset")


## P2-105 (owner 2026-11-15, "is this sky too orange?"): golden hour warms the lit faces and the sky near the sun only.
## The fog, the sky away from the sun and the grade stay near neutral, so stone keeps its colour and the far end of
## Kartavya Path is not lost in orange haze.
func test_golden_is_warm_light_not_an_orange_frame() -> void:
	var p: Resource = DayCycle.key("golden")
	t.ok(p.sky_top.b > p.sky_top.r + 0.15, "golden: the sky top is pale blue (%s)" % p.sky_top)
	t.ok(_spread(p.sky_horizon) <= 0.2, "golden: the horizon is hazy cream, not orange (%s)" % p.sky_horizon)
	t.ok(_spread(p.fog_color) <= 0.1, "golden: the haze colour is near neutral (%s)" % p.fog_color)
	t.ok(p.sun_color.g >= 0.75 and p.sun_color.b >= 0.5, "golden: a warm sun, not an orange one (%s)" % p.sun_color)
	t.ok(p.grade_saturation <= 1.1, "golden: no saturation push in the grade (%.2f)" % p.grade_saturation)
	t.ok(absf(p.shadow_tint.x - p.shadow_tint.z) <= 0.005, "golden: neutral shade in the grade (%s)" % p.shadow_tint)
	t.ok(p.fog_density <= 0.0028, "golden: thin enough haze for the far axis (%.4f)" % p.fog_density)


static func _spread(c: Color) -> float:
	return maxf(c.r, maxf(c.g, c.b)) - minf(c.r, minf(c.g, c.b))


## Lamp feet along a lane: one every spacing metres on each side, set out by half the width plus 1.3 m, facing the lane.
func test_street_lamp_kerb_points() -> void:
	# a lane running north (-Z) along x = 0, 100 m long, 3.5 m wide
	var pts := PackedVector3Array([Vector3(0, 0, 0), Vector3(0, 0, -50), Vector3(0, 0, -100)])
	var f: Array = StreetLampMeshes.kerb_points(pts, 3.5, 30.0)
	t.ok(f.size() == 6, "3 stations, 2 sides (%d)" % f.size())
	var q: Vector3 = f[0][0]
	t.near(q.x, -(1.75 + 1.3), 1e-4, "the kerb side of a north lane is west (left when traffic keeps left)")
	t.near(q.z, -15.0, 1e-4, "the first station half a spacing in")
	t.ok((f[0][1] as Vector3).is_equal_approx(Vector3(1, 0, 0)), "the kerb lamp faces the lane (east)")
	t.near((f[1][0] as Vector3).x, 1.75 + 1.3, 1e-4, "the right side lamp is east")
	t.near((f[4][0] as Vector3).z, -75.0, 1e-4, "spacing carries over the segment joint")


## Lamp colours by area (P2-075): warm white LED outside the old city (arterials, CP, Lutyens), part sodium on the old
## city poles and warm bulbs in its galis; the decal pool texture falls off from a bright middle to nothing at the rim.
func test_street_lamp_colours_by_area() -> void:
	var led := 0
	var sodium := 0
	for k in 100:
		var h := (k + 0.5) / 100.0
		var c: Color = StreetLamps.lamp_colour(false, false, h)
		t.ok(c == StreetLamps.LED_4000 or c == StreetLamps.LED_3500, "outside the old city every pole is LED (%.2f)" % h)
		if StreetLamps.lamp_colour(true, false, h) == StreetLamps.SODIUM:
			sodium += 1
		else:
			led += 1
	t.ok(sodium >= 6 and sodium <= 20, "about 1 in 8 old city poles is sodium, an accent (%d)" % sodium)
	t.ok(StreetLamps.lamp_colour(true, true, 0.1) == StreetLamps.BULB, "an old city gali bracket is a warm bulb")
	# LED warm white is far less saturated than sodium (3500 to 4000 K against about 2000 K)
	var sat := func(c: Color) -> float: return (c.r - c.b) / c.r
	t.ok(sat.call(StreetLamps.LED_4000) < 0.35 and sat.call(StreetLamps.SODIUM) > 0.6, "LED is near white, sodium orange")
	var tex: ImageTexture = StreetLampMeshes.pool_texture(32)
	var img := tex.get_image()
	t.ok(img.get_pixel(16, 16).r > 0.7, "the pool is bright in the middle")
	t.ok(img.get_pixel(0, 16).r < 0.03 and img.get_pixel(0, 0).r < 0.01, "and nothing at the rim")
	# P2-663: a cone's footprint with a defined edge, faint from high up. P2-669: shaped by the optic and the ground, not
	# a disc: longer along the road than across, under half behind the kerb line (the house-side shield)
	var big: Image = StreetLampMeshes.pool_texture(100).get_image()
	var along_px := big.get_pixel(90, 50).r
	var across_px := big.get_pixel(50, 90).r
	var road_px := big.get_pixel(50, 81).r
	var house_px := big.get_pixel(50, 18).r
	t.ok(along_px > across_px * 1.5 and house_px < road_px * 0.6 and big.get_pixel(99, 50).r < 0.02 and big.get_pixel(50, 99).r < 0.02 and StreetLampMeshes.high_fade(1.7) == 1.0 and StreetLampMeshes.high_fade(94.0) < 0.6, "a pole's pool: an oblong along the road (%.2f along, %.2f across), the house side dim (%.2f against %.2f), a defined edge, faded from high up" % [along_px, across_px, house_px, road_px])
	# P2-669: a gali bulb's spill holds to the walls across the gali and rises from a height
	var sp: Image = StreetLampMeshes.spill_texture(64).get_image()
	t.ok(sp.get_pixel(32, 54).r > sp.get_pixel(32, 32).r * 0.55 and sp.get_pixel(63, 32).r < 0.02 and StreetLampMeshes.spill_gain(1.7) == 1.0 and StreetLampMeshes.spill_gain(73.0) > 2.0, "a gali spill reaches its walls (%.2f of %.2f) and gains from a height" % [sp.get_pixel(32, 54).r, sp.get_pixel(32, 32).r])
	# a few dead and flickering lamps per long street, the rest lit; a flicker stays in 0..1 and dips sometimes
	var dead := 0
	var flick := 0
	for k in 1000:
		var st := StreetLampMeshes.lamp_state((k + 0.5) / 1000.0)
		dead += 1 if st == StreetLampMeshes.DEAD else 0
		flick += 1 if st == StreetLampMeshes.FLICKER else 0
	t.ok(dead >= 15 and dead <= 40 and flick >= 10 and flick <= 30, "about 1 in 40 dead, 1 in 50 flickering (%d, %d)" % [dead, flick])
	var lo := 1.0
	for k in 600:
		var f := StreetLampMeshes.flicker(k * 0.05, 7)
		t.ok(f >= 0.0 and f <= 1.0, "flicker in 0..1")
		lo = minf(lo, f)
	t.ok(lo < 0.2, "a flickering lamp blinks out now and then (%.2f)" % lo)


func test_stylised_b_dark_stand_ins_are_neutral_grey() -> void:
	# P2-052 round 2: the bake's road grey leans blue; stylised B moves dark greys to a warm neutral of the same luma
	var road := Color(0.22, 0.22, 0.24).srgb_to_linear()
	var n: Color = StylisedBScript.neutral_dark(road)
	var l0 := road.r * 0.2126 + road.g * 0.7152 + road.b * 0.0722
	var l1 := n.r * 0.2126 + n.g * 0.7152 + n.b * 0.0722
	t.near(l1, l0, 0.002, "the luma stays")
	t.ok(n.b < n.r, "blue below red (%.4f, %.4f)" % [n.r, n.b])
	var lawn := Color(0.42, 0.55, 0.32).srgb_to_linear()
	t.ok(StylisedBScript.neutral_dark(lawn).is_equal_approx(lawn), "a coloured stand-in keeps its colour")
	var path := Color(0.66, 0.64, 0.6).srgb_to_linear()
	t.ok(StylisedBScript.neutral_dark(path).is_equal_approx(path), "a light stand-in keeps its colour")


## P2-075 round 3: at night the light flat stand-ins of the city (footways, ground, lawns) are darker and cooler, the
## asphalt and the lane markings keep theirs, and by day nothing moves; the lamp rig's real lights stay few and short.
func test_night_flat_stand_ins_and_the_lamp_budget() -> void:
	var luma := func(c: Color) -> float: return c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722
	var g := Stylised.FLAT_GAIN
	var walk := Color(0.7, 0.6, 0.52).srgb_to_linear() * g
	var nw: Color = StylisedBScript.night_flat(walk, 1.0)
	t.ok(luma.call(nw) < luma.call(walk) * 0.8, "a tan footway is darker at night (%.3f to %.3f)" % [luma.call(walk), luma.call(nw)])
	t.ok(nw.r / nw.b < walk.r / walk.b * 0.7, "and cooler (red over blue %.2f to %.2f)" % [walk.r / walk.b, nw.r / nw.b])
	var lawn := Color(0.42, 0.55, 0.32).srgb_to_linear() * 0.58
	var nl: Color = StylisedBScript.night_flat(lawn, 1.0)
	t.ok(nl.g > nl.r and nl.g >= nl.b and nl.b / nl.r > lawn.b / lawn.r * 1.3, "a lawn stays green and loses its olive (%s)" % nl)
	t.ok(StylisedBScript.night_flat(walk, 0.0).is_equal_approx(walk), "by day nothing moves")
	var road := Color(0.22, 0.22, 0.24).srgb_to_linear()
	t.ok(StylisedBScript.night_flat(road, 1.0).is_equal_approx(road), "asphalt keeps its albedo")
	var mark := Color(0.92, 0.92, 0.86).srgb_to_linear() * g
	t.ok(StylisedBScript.night_flat(mark, 1.0).is_equal_approx(mark), "lane markings stay white")
	# a twin follows the night on a relight and comes back by day
	var st := _style("stylised_b", "night")
	var m := StandardMaterial3D.new()
	m.albedo_color = Color(0.7, 0.6, 0.52)
	m.set_meta(Stylised.FLAT_META, true)
	var tw: StandardMaterial3D = st.material_for(m)
	var day := _style("stylised_b", "afternoon")
	var td: StandardMaterial3D = day.material_for(m)
	t.ok(tw.albedo_color.get_luminance() < td.albedo_color.get_luminance() - 0.03, "the night twin is darker than the day twin")
	# the cost levers (FIDELITY_BAR lights line, city_lamps_cost): few real lights, the long reach only for the sheen
	t.ok(StreetLamps.MAX_LIGHTS <= 16 and StreetLamps.MAX_SHEEN <= 6, "at most 16 real lights, 6 of them long")
	t.ok(StreetLamps.POOL_RANGE <= 26.0 and StreetLamps.SHEEN_RANGE <= 36.0, "short pool lights")
	t.ok(StreetLamps.FILL_OLD < 1.0 and StreetLamps.GLOW_OLD < 1.0, "less fill in the old city")
