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
extends RefCounted

const DATA := "res://data/light_cal.json"
## Gains (times the preset's number) and mixes (0 none, 1 all the way; colour only, never an asset's).
const KEYS := ["sun", "fill", "exposure", "sky"]
const MIXES := ["sun_white", "fill_neutral"]

## The switch (the game arg --light-cal=on; the debug hook sets it too).
static var on := false
## Gains the debug hook set for a tuning sweep, over the data's ({} = the data's own).
static var override := {}
static var _data_gains := {}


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
	var out := _data_gains.duplicate()
	for k: String in KEYS + MIXES:
		if override.has(k):
			out[k] = float(override[k])
	return out


## A gain above 0, or a mix from 0 to 1.
static func _valid(k: String, v: Variant) -> bool:
	if not (v is float or v is int):
		return false
	return float(v) > 0.0 if k in KEYS else (float(v) >= 0.0 and float(v) <= 1.0)


## Sets the switch and, for a tuning sweep, gains over the data's (`g` {sun, fill, exposure}, missing keys keep the
## data's; an empty one clears the override).
static func set_state(enabled: bool, g := {}) -> void:
	on = enabled
	override = {}
	for k: String in KEYS + MIXES:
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
	return out


## For the debug state (state().time.lightCal): the switch and the gains in force.
static func info() -> Dictionary:
	var g := gains()
	return {"on": on, "sun_gain": g.sun, "fill_gain": g.fill, "exposure_gain": g.exposure, "sky_gain": g.sky, "sun_white": g.sun_white,
		"fill_neutral": g.fill_neutral, "override": not override.is_empty()}
