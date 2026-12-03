## The light calibration (P2-831, game/render/light_cal.gd): off by default and a pass-through when off (the golden
## street keeps its look), the gains eased in by the day share, the data's gains read, the hook's override, the game
## arg, and the day curve and the style runner's --light preset both going through it.
extends RefCounted

const LightCal := preload("res://render/light_cal.gd")
const DayCycle := preload("res://render/day_cycle.gd")
const DIR := "res://render/styles/"

var t
var tree: SceneTree


func _reset() -> void:
	LightCal.set_state(false)


func test_off_by_default_and_a_pass_through() -> void:
	_reset()
	t.ok(GameArgs.parse(PackedStringArray()).light_cal == "", "no --light-cal: the switch arg is empty")
	var lp: Resource = DayCycle.at(12.0)
	t.ok(LightCal.apply(lp) == lp, "switch off: apply hands back the very same preset")
	var a: Resource = DayCycle.at(15.0)
	var b: Resource = load(DIR + "light_afternoon.tres")
	t.near(a.exposure, b.exposure, 1e-6, "switch off: the 15:00 curve is the afternoon preset, untouched")
	t.near(a.sun_energy, b.sun_energy, 1e-6, "switch off: sun energy untouched")


func test_calibrate_scales_by_the_day_share() -> void:
	var g := {"sun": 0.5, "fill": 2.0, "exposure": 0.8, "sky": 3.0}
	var day: Resource = load(DIR + "light_afternoon.tres")
	var c: Resource = LightCal.calibrate(day, g)
	t.near(c.sky_energy, day.sky_energy * 3.0, 1e-6, "day: the sky dome times the sky gain")
	t.near(c.sun_energy, day.sun_energy * 0.5, 1e-6, "day: sun times the sun gain")
	t.near(c.ambient_energy, day.ambient_energy * 2.0, 1e-6, "day: fill times the fill gain")
	t.near(c.exposure, day.exposure * 0.8, 1e-6, "day: exposure times the exposure gain")
	t.ok(c != day and day.exposure == load(DIR + "light_afternoon.tres").exposure, "a copy: the preset on disk is not changed")
	t.ok(c.sun_color == day.sun_color and c.ambient_color == day.ambient_color, "no colour changes")
	var night: Resource = load(DIR + "light_night.tres")
	var n: Resource = LightCal.calibrate(night, g)
	t.near(night.night, 1.0, 1e-6, "the night preset is full night")
	t.near(n.exposure, night.exposure, 1e-6, "full night keeps its own exposure")
	t.near(n.sun_energy, night.sun_energy, 1e-6, "full night keeps its own moon")
	t.near(n.sky_energy, night.sky_energy, 1e-6, "full night keeps its own sky")
	var half: Resource = night.duplicate()
	half.night = 0.5
	t.near(LightCal.calibrate(half, g).exposure, half.exposure * lerpf(1.0, 0.8, 0.5), 1e-6, "half night: half the gain")


func test_colour_mixes_move_the_light_never_toward_blue() -> void:
	var day: Resource = load(DIR + "light_afternoon.tres")
	var c: Resource = LightCal.calibrate(day, {"sun_white": 1.0, "fill_neutral": 1.0})
	t.ok(c.sun_color.is_equal_approx(Color(1, 1, 1)), "sun_white 1: a white noon sun")
	var a: Color = c.ambient_color
	t.near(a.r, a.b, 1e-4, "fill_neutral 1: a neutral grey fill")
	t.ok(a.b <= a.r + 1e-4, "the fill never turns blue (P2-052)")
	t.near(a.get_luminance(), day.ambient_color.get_luminance(), 0.02, "the fill keeps its level")
	var n: Resource = LightCal.calibrate(load(DIR + "light_night.tres"), {"sun_white": 1.0, "fill_neutral": 1.0})
	t.ok(n.ambient_color == load(DIR + "light_night.tres").ambient_color, "full night keeps its own fill colour")


func test_switch_on_moves_the_day_curve_and_the_light_preset() -> void:
	_reset()
	LightCal.set_state(true, {"sun": 0.6, "fill": 1.5, "exposure": 0.7})
	var g := LightCal.gains()
	t.near(g.sun, 0.6, 1e-6, "the override is in force")
	var off_lp: Resource = load(DIR + "light_afternoon.tres")
	var on_lp: Resource = DayCycle.at(15.0)
	t.near(on_lp.exposure, off_lp.exposure * 0.7, 1e-6, "switch on: the curve's 15:00 is calibrated")
	t.near(on_lp.sun_energy, off_lp.sun_energy * 0.6, 1e-6, "switch on: the sun too")
	t.near(LightCal.apply(load(DIR + "light_afternoon.tres")).exposure, off_lp.exposure * 0.7, 1e-6, "a --light preset goes through it as well")
	t.near(load(DIR + "light_afternoon.tres").exposure, off_lp.exposure, 1e-6, "the cached preset is never changed in place")
	LightCal.set_state(true)
	t.ok(not LightCal.info().override, "set_state with no gains clears the override")
	_reset()
	t.ok(not LightCal.on, "back off")


func test_data_gains_read_and_sane() -> void:
	_reset()
	var g := LightCal.gains()
	for k: String in ["sun", "fill", "exposure", "sky"]:
		t.ok(float(g[k]) > 0.05 and float(g[k]) < 8.0, "the data's %s gain is a sane number (%s)" % [k, g[k]])
	for k: String in ["sun_white", "fill_neutral"]:
		t.ok(float(g[k]) >= 0.0 and float(g[k]) <= 1.0, "the data's %s mix is 0 to 1 (%s)" % [k, g[k]])
	var info := LightCal.info()
	t.ok(info.has("on") and info.has("exposure_gain"), "info for the debug state")


func test_light_cal_arg() -> void:
	var d := GameArgs.parse(PackedStringArray(["--light-cal=on", "--time=12"]))
	t.ok(d.light_cal == "on" and d.unknown.is_empty(), "--light-cal is a known value arg")
	t.ok(GameArgs.light_cal_on("on") and not GameArgs.light_cal_on("off") and not GameArgs.light_cal_on(""), "only `on` turns it on")


## The air (P2-833): the height haze factor, the air block read, the air keys eased in by the day share and off a
## pass-through.
func test_haze_factor_thins_with_height() -> void:
	t.near(LightCal.haze_factor(1.6, 30.0, 0.15), 1.0, 1e-6, "at eye height the street's own haze")
	t.near(LightCal.haze_factor(2.0, 30.0, 0.15), 1.0, 1e-6, "up to HAZE_EYE_M the street's own haze")
	var f70 := LightCal.haze_factor(70.0, 30.0, 0.15)
	var x := 68.0 / 30.0
	t.near(f70, (1.0 - exp(-x)) / x, 1e-6, "70 m: the mean of exp(-y / H) on the ray to the ground")
	t.ok(f70 < 0.5 and f70 > 0.3, "70 m: about a 0.4 share of the street haze (%.3f)" % f70)
	t.ok(LightCal.haze_factor(10.0, 30.0, 0.15) > LightCal.haze_factor(40.0, 30.0, 0.15), "thinner the higher")
	t.near(LightCal.haze_factor(5000.0, 30.0, 0.15), 0.15, 1e-6, "never under the floor")
	t.near(LightCal.haze_factor(-3.0, 30.0, 0.15), 1.0, 1e-6, "under the ground (a probe that hit a roof): the street's")
	_reset()
	t.near(LightCal.haze_now_factor(70.0), 1.0, 1e-6, "switch off: no height haze")


func test_read_air_keeps_only_valid_values() -> void:
	var a := LightCal.read_air({"sky_share": 0.7, "bounce": 1.4, "fog_energy": 2.2, "haze_scale_m": -1, "bounce_color": [0.6, 0.5, 0.4], "fog_cool_color": [1.2, 0, 0], "sky_haze": "x"})
	t.near(float(a.get("sky_share", -1.0)), 0.7, 1e-6, "a mix 0 to 1 is kept")
	t.ok(not a.has("bounce"), "a mix over 1 is dropped")
	t.near(float(a.get("fog_energy", -1.0)), 2.2, 1e-6, "a gain over 0 is kept")
	t.ok(not a.has("haze_scale_m"), "a negative height is dropped")
	t.ok(a.get("bounce_color") is Color and (a.bounce_color as Color).is_equal_approx(Color(0.6, 0.5, 0.4)), "an sRGB triple becomes a Color")
	t.ok(not a.has("fog_cool_color") and not a.has("sky_haze"), "a colour out of range or a string is dropped")
	var g := LightCal.gains()
	for k: String in ["sky_share", "bounce", "sky_haze", "fog_cool", "haze_floor"]:
		t.ok(g.has(k) and float(g[k]) >= 0.0 and float(g[k]) <= 1.0, "the data's air %s is 0 to 1 (%s)" % [k, g.get(k)])
	t.ok(g.has("fog_energy") and float(g.fog_energy) > 0.5 and float(g.fog_energy) < 6.0, "the data's fog_energy is sane")
	t.ok(g.has("haze_scale_m") and float(g.haze_scale_m) >= 5.0, "the data's haze_scale_m is a height in m")


func test_air_eased_by_the_day_share() -> void:
	var g := {"sky_share": 0.7, "bounce": 0.8, "bounce_color": Color(0.62, 0.52, 0.4), "sky_haze": 0.7, "fog_energy": 2.0, "fog_cool": 0.5, "fog_cool_color": Color(0.7, 0.76, 0.84)}
	var day: Resource = load(DIR + "light_afternoon.tres")
	t.near(day.ground_bounce, 0.0, 1e-6, "the presets carry no bounce")
	t.near(day.fog_energy, 1.0, 1e-6, "the presets light the haze at 1")
	var c: Resource = LightCal.calibrate(day, g)
	t.near(c.ambient_sky_share, 0.7, 1e-6, "day: the sky share of the fill raised")
	t.near(c.ground_bounce, 0.8, 1e-6, "day: the ground half toward the sunlit ground")
	t.ok((c.ground_bounce_color as Color).is_equal_approx(Color(0.62, 0.52, 0.4)), "the bounce colour")
	t.near(c.sky_haze, 0.7, 1e-6, "day: the sky half toward the pale horizon")
	t.near(c.fog_energy, 2.0, 1e-6, "day: the haze lit by the fog gain")
	var fc: Color = c.fog_color
	t.ok(fc.b - fc.r > day.fog_color.b - day.fog_color.r, "day: the haze a little cooler")
	var night: Resource = load(DIR + "light_night.tres")
	var n: Resource = LightCal.calibrate(night, g)
	t.near(n.ambient_sky_share, night.ambient_sky_share, 1e-6, "full night keeps its own sky share")
	t.near(n.ground_bounce, 0.0, 1e-6, "full night: no bounce")
	t.near(n.fog_energy, 1.0, 1e-6, "full night: the haze's own light")
	t.ok(n.fog_color == night.fog_color, "full night: the haze's own colour")
	_reset()
	var lp: Resource = DayCycle.at(15.0)
	t.near(lp.ground_bounce, 0.0, 1e-6, "switch off: the curve carries no bounce")
	t.near(lp.ambient_sky_share, day.ambient_sky_share, 1e-6, "switch off: the sky share untouched")
	t.ok(lp.fog_color == day.fog_color, "switch off: the haze colour untouched")


## P2-833 round 2: with the switch off the light reaching the look is main's exactly: every preset field on the day
## curve, the Environment (fog, fill, exposure), the sun, the sky shader's uniforms (the two new ones 0, their
## shader defaults 0, so sky_b.gdshader skips both new branches) and the height haze leaving the fog alone.
func test_off_path_is_mains_exactly() -> void:
	_reset()
	const HeightHaze := preload("res://render/height_haze.gd")
	for kh: Array in [[6.3, "dawn"], [15.0, "afternoon"], [17.75, "golden"], [22.0, "night"]]:
		var lp: Resource = DayCycle.at(float(kh[0]))
		var disk: Resource = load(DIR + "light_" + str(kh[1]) + ".tres")
		var diff: Array[String] = []
		for p in disk.get_property_list():
			if (p.usage & PROPERTY_USAGE_SCRIPT_VARIABLE) and lp.get(p.name) != disk.get(p.name):
				diff.append(str(p.name))
		t.ok(diff.is_empty(), "off, %s: every field of the curve's preset is the preset on disk (%s)" % [kh[1], ", ".join(diff)])
		t.ok(lp.fog_energy == 1.0 and lp.ground_bounce == 0.0 and lp.sky_haze == 0.0, "off, %s: the new fields sit at their off values" % kh[1])
	var lp: Resource = DayCycle.at(15.0)
	var st: RefCounted = load(DIR + "stylised_b.gd").new(load(DIR + "stylised_b.tres"), lp)
	var env: Environment = st.environment()
	var dawn: float = st._dawn_weight()
	# the Environment keeps its numbers as 32 bit floats: the same preset value set the same way reads back within F32
	const F32 := 1e-6
	# the values main's stylised.gd and stylised_b.gd set, each from the preset (fog_light_energy main never set: the
	# engine's default 1.0)
	t.near(env.fog_density, lp.fog_density * (1.0 - 0.15 * dawn), F32, "fog density %.5f" % env.fog_density)
	t.ok(env.fog_light_color == lp.fog_color, "fog colour %s" % env.fog_light_color)
	t.near(env.fog_light_energy, 1.0, 0.0, "fog light energy 1.0 (the engine default main left)")
	t.near(env.fog_sun_scatter, lp.fog_sun_scatter, F32, "fog sun scatter %.3f" % env.fog_sun_scatter)
	t.near(env.fog_aerial_perspective, lp.fog_aerial, F32, "fog aerial perspective %.3f" % env.fog_aerial_perspective)
	t.near(env.fog_sky_affect, lp.fog_sky_affect, F32, "fog sky affect %.3f" % env.fog_sky_affect)
	t.near(env.fog_height, lp.fog_height, F32, "fog height %.1f" % env.fog_height)
	t.near(env.fog_height_density, 0.0, 0.0, "fog height density 0")
	t.ok(env.ambient_light_color == lp.ambient_color, "fill colour %s" % env.ambient_light_color)
	t.near(env.ambient_light_sky_contribution, lp.ambient_sky_share, F32, "fill sky share %.2f" % env.ambient_light_sky_contribution)
	t.near(env.ambient_light_energy, lp.ambient_energy, F32, "fill energy %.2f" % env.ambient_light_energy)
	t.near(env.tonemap_exposure, lp.exposure * float(st.preset.exposure_scale), F32, "exposure %.3f" % env.tonemap_exposure)
	var sm := env.sky.sky_material as ShaderMaterial
	t.ok(sm != null, "the stylised B sky shader draws the sky")
	if sm != null:
		for k: String in ["sky_top", "sky_horizon", "ground_horizon", "ground_bottom"]:
			t.ok(sm.get_shader_parameter(k) == lp.get(k), "sky %s from the preset" % k)
		t.near(float(sm.get_shader_parameter("energy")), lp.sky_energy, F32, "sky energy %.2f" % lp.sky_energy)
		for k: String in ["ground_bounce", "sky_haze"]:
			t.near(float(sm.get_shader_parameter(k)), 0.0, 0.0, "off: sky %s set to 0, its branch skipped" % k)
			# the shader's own declaration (default 0) and the guard that skips the new mix unless it is above 0
			var code: String = sm.shader.code
			t.ok(code.contains("uniform float %s = 0.0;" % k), "sky_b.gdshader declares %s with default 0.0" % k)
			t.ok(code.contains("AT_CUBEMAP_PASS && %s > 0.0" % k), "sky_b.gdshader runs the %s mix only when it is above 0 and only in the radiance map" % k)
	# the sun: the curve's preset (off) sets the same light as the preset on disk
	var a := DirectionalLight3D.new()
	var b := DirectionalLight3D.new()
	st.setup_sun(a)
	load(DIR + "stylised_b.gd").new(load(DIR + "stylised_b.tres"), load(DIR + "light_afternoon.tres")).setup_sun(b)
	t.ok(a.light_energy == b.light_energy and a.light_color == b.light_color and a.transform == b.transform, "the sun: energy %.2f, colour %s, aim the preset's" % [a.light_energy, a.light_color])
	a.free()
	b.free()
	# the height haze leaves the fog alone with the switch off
	var d0 := env.fog_density
	t.near(HeightHaze.new(null).step(env), 1.0, 0.0, "off: height haze factor 1")
	t.near(env.fog_density, d0, 0.0, "off: the fog density untouched by the height haze")
	t.ok(LightCal.haze_now.is_empty(), "off: no haze reported")
