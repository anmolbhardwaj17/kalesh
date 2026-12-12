## The compass strip's logic (P2-1101; harness/design/HUD_GTA6_REFERENCE.md sections 2 and 4). Pure: no node. The
## view (compass.gd) feeds it readings and steps it on the sim clock; the tests drive it straight.
##   setting      Dynamic (default), On or Off, from game/data/hud.json `compass.visibility` (the HUD group's mode)
##   seen(...)    one reading a frame: in a vehicle, on a mission, a target set, markers on the strip (the givers of
##                the lead within giverM, custom markers); Dynamic shows the strip while any is true and hides it on
##                foot after calmS of calm with nothing to show
##   the frame    the strip shows rangeDeg either side of the heading (the camera's on foot, the vehicle's when
##                driving); a bearing past the range clamps to the strip's end. Compass radians: 0 north, clockwise,
##                in world plan (x east, z south): the bearing of a point is atan2(dx, -dz). Never mirrored: east is
##                right of north on the strip.
##   the look   (P2-1121, owner direction 2026-12-10, the top of caption_and_prompt.png) no strip behind it: the
##              cardinal letters small and faint (LETTER_ALPHA white) with the kit's soft shadow, fading out where a
##              marker sits on them; each marker a small white disc with its kit icon inside (marker_look); the
##              target's distance in small white text centred under its marker (label_x keeps it on the slot).
## All values are ours (the reference found none published).
extends RefCounted

## The look (P2-1121): the cardinal letters' white alpha (the spec asked 50 to 65 percent; 78 since P2-1142, R-194: the
## letters were barely legible at 10 m and read 3.4 on the soft day edge over a pale yellow roof), the px at 1080p over
## which a letter fades out as a marker disc nears it, and the dark of a glyph inside a white disc.
const LETTER_ALPHA := 0.78
const LETTER_FADE_PX := 6.0
const GLYPH := Color("#15171C")
const Style := preload("res://ui/hud/hud_style.gd")

const SETTINGS := ["dynamic", "on", "off"]
const DEFAULTS := {"visibility": "dynamic", "rangeDeg": 90.0, "calmS": 8.0, "giverM": 150.0, "widthFrac": 0.4}
## The cardinal words (game/data/translations/ui.csv) every 90 degrees from north.
const CARDINALS := ["compass_n", "compass_e", "compass_s", "compass_w"]

var visibility := "dynamic"
var range_deg := 90.0
var calm_s := 8.0
var giver_m := 150.0
var width_frac := 0.4
## Seconds of calm with nothing to show (Dynamic hides the strip at calm_s).
var calm_t := 0.0
var busy := true
## Why the strip shows or hides now (vehicle, mission, target, markers, calm, on, off, calm_hidden).
var why := "calm"


## Reads the `compass` block of a hud.json dictionary; answers the problems found ([] when good, the defaults kept).
func load_config(cfg: Dictionary) -> Array[String]:
	var errs := validate(cfg)
	if not errs.is_empty():
		return errs
	var c: Dictionary = cfg.get("compass", {})
	visibility = str(c.get("visibility", DEFAULTS.visibility))
	range_deg = float(c.get("rangeDeg", DEFAULTS.rangeDeg))
	calm_s = float(c.get("calmS", DEFAULTS.calmS))
	giver_m = float(c.get("giverM", DEFAULTS.giverM))
	width_frac = float(c.get("widthFrac", DEFAULTS.widthFrac))
	return errs


## The problems of a hud.json dictionary's `compass` block: a known setting, positive numbers, a range of 30 to 180
## degrees and a width of 0.2 to 0.6 of the screen.
static func validate(cfg: Dictionary) -> Array[String]:
	var errs: Array[String] = []
	var c: Variant = cfg.get("compass", {})
	if not (c is Dictionary):
		return ["compass must be an object"]
	for k: String in (c as Dictionary).keys():
		if not DEFAULTS.has(k) and not k.begins_with("_"):
			errs.append("compass.%s is not a known key" % k)
	var vis := str(c.get("visibility", DEFAULTS.visibility))
	if not vis in SETTINGS:
		errs.append("compass.visibility must be one of %s (got %s)" % [SETTINGS, vis])
	for k: String in ["rangeDeg", "calmS", "giverM", "widthFrac"]:
		var v: Variant = c.get(k, DEFAULTS[k])
		if not (v is float or v is int) or float(v) <= 0.0:
			errs.append("compass.%s must be a number above 0 (got %s)" % [k, v])
	if errs.is_empty():
		if float(c.get("rangeDeg", DEFAULTS.rangeDeg)) < 30.0 or float(c.get("rangeDeg", DEFAULTS.rangeDeg)) > 180.0:
			errs.append("compass.rangeDeg must be 30 to 180")
		if float(c.get("widthFrac", DEFAULTS.widthFrac)) < 0.2 or float(c.get("widthFrac", DEFAULTS.widthFrac)) > 0.6:
			errs.append("compass.widthFrac must be 0.2 to 0.6")
	return errs


func set_visibility(v: String) -> bool:
	if not v in SETTINGS:
		return false
	visibility = v
	return true


## One reading a frame. Busy (Dynamic shows the strip) is any of: in a vehicle, on a mission, a target set, a marker
## on the strip, wanted (P2-1167: the police tint on the letters).
func seen(in_vehicle: bool, on_mission: bool, has_target: bool, markers: int, wanted := false) -> void:
	busy = in_vehicle or on_mission or has_target or markers > 0 or wanted
	if busy:
		calm_t = 0.0
		why = "wanted" if wanted else ("vehicle" if in_vehicle else ("mission" if on_mission else ("target" if has_target else "markers")))


func step(dt: float) -> void:
	if not busy:
		calm_t += dt


## What the Dynamic rule wants now (the HUD's motion module resolves Off and On over it).
func dynamic_wants() -> bool:
	match visibility:
		"off":
			why = "off"
			return false
		"on":
			why = "on"
			return true
	if busy:
		return true
	if calm_t < calm_s:
		why = "calm"
		return true
	why = "calm_hidden"
	return false


## --- the frame ------------------------------------------------------------------------------------------------------

## The compass bearing (radians, 0 north, clockwise) from one world plan point (x, z) to another.
static func bearing(from: Vector2, to: Vector2) -> float:
	return atan2(to.x - from.x, -(to.y - from.y))


## The compass heading of a world direction (a camera's forward, -basis.z).
static func heading_of(fwd: Vector3) -> float:
	return atan2(fwd.x, -fwd.z)


## A bearing relative to the heading, -PI..PI (right of the heading is positive).
static func relative(bearing_rad: float, heading: float) -> float:
	return wrapf(bearing_rad - heading, -PI, PI)


## The strip x (px from its centre) of a relative angle, clamped to the ends: {x, clamped}.
static func place(rel_rad: float, range_rad: float, half_px: float) -> Dictionary:
	var r := clampf(rel_rad, -range_rad, range_rad)
	return {"x": r / maxf(1e-6, range_rad) * half_px, "clamped": absf(rel_rad) > range_rad + 1e-6}


## The ticks within the range: [{deg (0..359, the world bearing), x (px from the centre), cardinal (a word key or "")}]
## every step_deg; a cardinal every 90.
static func ticks(heading: float, range_rad: float, half_px: float, step_deg := 15) -> Array:
	var out := []
	for d in range(0, 360, step_deg):
		var rel := relative(deg_to_rad(float(d)), heading)
		if absf(rel) > range_rad:
			continue
		out.append({"deg": d, "x": rel / range_rad * half_px, "cardinal": CARDINALS[d / 90] if d % 90 == 0 else ""})
	return out


## --- the look (P2-1121) -------------------------------------------------------------------------------------------

## A marker kind's look inside its white disc: the kit icon id (hud_style.gd ICONS), the icon rect's side over the
## disc's diameter, and the icon's modulate. objective: the kit's marigold dot; waypoint: the white dot drawn dark;
## giver: the marigold talk disc; custom: the flag in its own colour, or dark when that colour is too light on white.
static func marker_look(kind: String, colour := Color.WHITE) -> Dictionary:
	match kind:
		"objective":
			return {"icon": "objective_dot", "scale": 1.0, "tint": Color.WHITE}
		"waypoint":
			return {"icon": "waypoint_dot", "scale": 1.35, "tint": GLYPH}
		"giver":
			return {"icon": "giver_talk", "scale": 1.05, "tint": Color.WHITE}
	var light := 0.2126 * colour.r + 0.7152 * colour.g + 0.0722 * colour.b > 0.6
	return {"icon": "custom_flag", "scale": 0.95, "tint": GLYPH if light else Color(colour, 1.0)}


## A cardinal letter's alpha at x (its half width half_w) with marker discs of radius mark_r at mark_xs: LETTER_ALPHA,
## fading to 0 over fade_px as a disc's edge reaches the letter's edge (the disc covers the letter, as in the reference).
static func letter_alpha(x: float, half_w: float, mark_xs: Array, mark_r: float, fade_px := LETTER_FADE_PX) -> float:
	var a := LETTER_ALPHA
	for mx: float in mark_xs:
		var gap := absf(x - mx) - half_w - mark_r
		a = minf(a, LETTER_ALPHA * clampf(gap / maxf(0.001, fade_px), 0.0, 1.0))
	return a


## The left x of a text w wide centred under cx, kept pad inside a slot width wide.
static func label_x(cx: float, w: float, width: float, pad: float) -> float:
	return clampf(cx - w * 0.5, pad, maxf(pad, width - pad - w))


## The letters' colour under a tint (the wanted hook: the police red and blue tints the letters, never a panel).
static func letter_colour(base: Color, tint: Color, alpha: float) -> Color:
	var c := base.lerp(Color(tint.r, tint.g, tint.b), clampf(tint.a, 0.0, 1.0))
	c.a = alpha
	return c


## The stacked dark halo of a compass part (letter, dist or disc) at a day amount (Style.day_amount; 1 by day): the
## look kit's one edge at that day amount for every part (P2-1142: the night letters on the older softer shadow read
## 2.5 over a lamp lit street, the discs' own small shadow 1.3 over a pale yellow roof). The letters' own alpha stays
## LETTER_ALPHA.
static func halo(_role: String, day: float) -> Array:
	return Style.halo_at(day)
