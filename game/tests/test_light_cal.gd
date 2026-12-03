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
