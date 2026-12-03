## The light calibration (P2-831, game/data/light_cal.json): gains on the day curve's sun energy, sky fill (ambient
## energy), exposure and the sky dome's energy, set on the look-dev stage's grey ball and chart against dated Delhi photos, so a mid grey card
## reads mid grey in the noon sun and a believable step darker in shade (tools/look/light_cal.mjs reads it). Behind a
## switch: the game arg --light-cal=on (GameArgs) or the day clock hook timeOfDay({lightCal}) turn it on; off, every
## preset passes through untouched, so the golden street's look does not change. The gains ease in by the day share
## (1 - night): the night presets keep their own numbers. Two light colour mixes go with them: the sun toward white
## (sun_white) and the shade fill toward its own neutral grey (fill_neutral, never toward blue: P2-052). No asset
## colours change: only the light.
## day_cycle.gd at() and the style runner's --light preset pass through apply(). Pure maths in calibrate (tested in
## game/tests/test_light_cal.gd).
## The air (P2-833, analysis 2026-12-03 section 4.4 items 3 and 4), same switch: a two tone fill (the sky's share of
## the fill raised to sky_share, and the sky's ground half in the radiance map mixed toward bounce_color by bounce, so
## faces that look down, a colonnade ceiling or a cornice underside, take the warm light of the sunlit ground and faces
## that look up the sky's, its blue top mixed toward the pale horizon by sky_haze so shade on the ground is not navy); the haze lit like the street (fog_energy, since the calibrated exposure darkened a fog
## colour tuned for exposure 1) with its colour a little cooler (fog_cool toward fog_cool_color); and the haze thinning
## with height: the camera's fog density times haze_factor(height over the ground), the mean of exp(-y / haze_scale_m)
## on a ray from the eye to the ground, 1 at eye height, so street views keep their haze and the air view gets its
## distance back (the style runner sets it on the world Environment every frame, fly mode on its own copy).
extends RefCounted

const DATA := "res://data/light_cal.json"
## Gains (times the preset's number) and mixes (0 none, 1 all the way; colour only, never an asset's).
const KEYS := ["sun", "fill", "exposure", "sky"]
const MIXES := ["sun_white", "fill_neutral"]
## The air (P2-833): mixes 0 to 1 (sky_share, bounce, fog_cool, haze_floor), a gain (fog_energy), a height (haze_scale_m)
## and two sRGB colours.
const AIR_MIXES := ["sky_share", "bounce", "sky_haze", "fog_cool", "haze_floor"]
const AIR_GAINS := ["fog_energy", "haze_scale_m"]
const AIR_COLOURS := ["bounce_color", "fog_cool_color"]
## Height over the ground (m) up to which the haze is the street's own (an eye on foot, a chase camera).
const HAZE_EYE_M := 2.0

## The switch (the game arg --light-cal=on; the debug hook sets it too).
static var on := false
## Gains the debug hook set for a tuning sweep, over the data's ({} = the data's own).
static var override := {}
static var _data_gains := {}
## The height haze drawn now, for the debug state (the style runner writes it): {height, factor, base, density}.
static var haze_now := {}


## The gains in force: {sun, fill, exposure, sky, sun_white, fill_neutral}, the data's with the hook's override on top
## (gains 1.0 and mixes 0.0 when missing).
static func gains() -> Dictionary:
	if _data_gains.is_empty():
		_data_gains = {"sun": 1.0, "fill": 1.0, "exposure": 1.0, "sky": 1.0, "sun_white": 0.0, "fill_neutral": 0.0}
		var d: Variant = JSON.parse_string(FileAccess.get_file_as_string(DATA)) if FileAccess.file_exists(DATA) else null
		if d is Dictionary and (d as Dictionary).get("gains") is Dictionary:
			for k: String in KEYS + MIXES:
				if _valid(k, d.gains.get(k)):
					_data_gains[k] = float(d.gains.get(k))
		if d is Dictionary and (d as Dictionary).get("air") is Dictionary:
			_data_gains.merge(read_air(d.air), true)
	var out := _data_gains.duplicate()
	for k: String in KEYS + MIXES + AIR_MIXES + AIR_GAINS:
		if override.has(k):
			out[k] = float(override[k])
	return out


## A gain above 0, or a mix from 0 to 1.
static func _valid(k: String, v: Variant) -> bool:
	if not (v is float or v is int):
		return false
	return float(v) > 0.0 if (k in KEYS or k in AIR_GAINS) else (float(v) >= 0.0 and float(v) <= 1.0)


## The air block of the data (P2-833): its valid numbers, and its colours (sRGB triples 0 to 1) as Colors. Pure.
static func read_air(a: Dictionary) -> Dictionary:
	var out := {}
	for k: String in AIR_MIXES + AIR_GAINS:
		if _valid(k, a.get(k)):
			out[k] = float(a.get(k))
	for k: String in AIR_COLOURS:
		var c: Variant = a.get(k)
		if c is Array and (c as Array).size() == 3 and (c as Array).all(func(v: Variant) -> bool: return (v is float or v is int) and float(v) >= 0.0 and float(v) <= 1.0):
			out[k] = Color(float(c[0]), float(c[1]), float(c[2]))
	return out


## The share of the street's haze a camera `h` m over the ground sees: the mean of exp(-y / scale_m) along a ray from
## the eye down to the ground, with the first HAZE_EYE_M taken as the street's own; 1 at eye height, falling to `lo` at
## most. Pure.
static func haze_factor(h: float, scale_m: float, lo: float) -> float:
	var x := maxf(h - HAZE_EYE_M, 0.0) / maxf(scale_m, 0.1)
	var f := 1.0 if x < 1e-4 else (1.0 - exp(-x)) / x
	return clampf(f, clampf(lo, 0.0, 1.0), 1.0)


## The haze factor for a camera `h` m over the ground with the gains in force (1 with the switch off or no air data).
static func haze_now_factor(h: float) -> float:
	if not on:
		return 1.0
	var g := gains()
	if not g.has("haze_scale_m"):
		return 1.0
	return haze_factor(h, float(g.haze_scale_m), float(g.get("haze_floor", 0.0)))


## Sets the switch and, for a tuning sweep, gains over the data's (`g` {sun, fill, exposure}, missing keys keep the
## data's; an empty one clears the override).
static func set_state(enabled: bool, g := {}) -> void:
	on = enabled
	override = {}
	for k: String in KEYS + MIXES + AIR_MIXES + AIR_GAINS:
		if _valid(k, g.get(k)):
			override[k] = float(g.get(k))


## The preset the game draws: `lp` itself with the switch off, else a calibrated copy.
static func apply(lp: Resource) -> Resource:
	if not on or lp == null:
		return lp
	return calibrate(lp, gains())


## A copy of the preset `lp` with the gains `g` eased in by its day share (1 - night). Pure.
static func calibrate(lp: Resource, g: Dictionary) -> Resource:
	var out: Resource = lp.duplicate()
	var day := 1.0 - clampf(float(lp.get("night")), 0.0, 1.0)
	out.set("sun_energy", float(lp.get("sun_energy")) * lerpf(1.0, float(g.get("sun", 1.0)), day))
	out.set("ambient_energy", float(lp.get("ambient_energy")) * lerpf(1.0, float(g.get("fill", 1.0)), day))
	out.set("exposure", float(lp.get("exposure")) * lerpf(1.0, float(g.get("exposure", 1.0)), day))
	# the sky dome's brightness (sky_energy, which also feeds the sky share of the fill and the reflections): about
	# 1 / exposure, so the lower exposure does not turn a hazy afternoon sky slate
	out.set("sky_energy", float(lp.get("sky_energy")) * lerpf(1.0, float(g.get("sky", 1.0)), day))
	# the sun's tint toward white (a noon sun is near white; the warmth stays in the low sun of the presets' mornings
	# and evenings, which carry less day share), and the shade fill's tint toward its own neutral grey
	var sc: Color = lp.get("sun_color")
	out.set("sun_color", sc.lerp(Color(1.0, 1.0, 1.0), clampf(float(g.get("sun_white", 0.0)), 0.0, 1.0) * day))
	var ac: Color = lp.get("ambient_color")
	var l := ac.get_luminance()
	out.set("ambient_color", ac.lerp(Color(l, l, l), clampf(float(g.get("fill_neutral", 0.0)), 0.0, 1.0) * day))
	# the air (P2-833): each eased in by the day share; a missing key changes nothing
	if g.has("sky_share"):
		out.set("ambient_sky_share", lerpf(float(lp.get("ambient_sky_share")), float(g.sky_share), day))
	if g.has("bounce") and g.get("bounce_color") is Color:
		out.set("ground_bounce", clampf(float(g.bounce), 0.0, 1.0) * day)
		out.set("ground_bounce_color", g.bounce_color)
	if g.has("sky_haze"):
		out.set("sky_haze", clampf(float(g.sky_haze), 0.0, 1.0) * day)
	if g.has("fog_energy"):
		out.set("fog_energy", float(lp.get("fog_energy")) * lerpf(1.0, float(g.fog_energy), day))
	if g.has("fog_cool") and g.get("fog_cool_color") is Color:
		var fc: Color = lp.get("fog_color")
		out.set("fog_color", fc.lerp(g.fog_cool_color, clampf(float(g.fog_cool), 0.0, 1.0) * day))
	return out


## For the debug state (state().time.lightCal): the switch and the gains in force.
static func info() -> Dictionary:
	var g := gains()
	return {"on": on, "sun_gain": g.sun, "fill_gain": g.fill, "exposure_gain": g.exposure, "sky_gain": g.sky, "sun_white": g.sun_white,
		"fill_neutral": g.fill_neutral, "override": not override.is_empty(), "air": _air_info(g), "haze": haze_now.duplicate()}


## The air gains in force for the debug state (colours as sRGB triples).
static func _air_info(g: Dictionary) -> Dictionary:
	var out := {}
	for k: String in AIR_MIXES + AIR_GAINS:
		if g.has(k):
			out[k] = g[k]
	for k: String in AIR_COLOURS:
		if g.get(k) is Color:
			var c: Color = g[k]
			out[k] = [snappedf(c.r, 0.001), snappedf(c.g, 0.001), snappedf(c.b, 0.001)]
	return out
