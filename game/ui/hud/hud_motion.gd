## The HUD motion module (P2-1099; harness/design/HUD_GTA6_REFERENCE.md section 6, HUD.md "Motion rules"). Every HUD
## group's show and hide goes through here, so nothing pops. Pure: no node; the view (hud.gd, subtitles.gd,
## phone_card.gd) says what each group wants (want), steps it on the sim clock (step) and draws each group with its
## alpha and slide offset. All timings are ours (the reference found none published):
##   enter  ENTER_S ease out (cubic), sliding SLIDE_PX in from the group's own edge
##   exit   EXIT_S ease in (cubic), sliding back toward that edge
##   wake   WAKE_S fade in, no slide, at once (damage, a threat, a new target, a key press): never queued
##   queue  one move per corner at a time: a group waits while another group of its corner moves, at most QUEUE_S
##   reduced motion: every change is a fade (0 px slide)
## Each group has a mode (off, dynamic, on; the view resolves it with resolve()) and its own calm timer: poke() resets it,
## calm() says whether calm_s has passed (vitals and weapon fade out after 8 s calm). A pop is an alpha change of more
## than POP in one step; pops counts them (the calm scenario wants 0).
## P2-1101, the one-key minimise (reference section 6 rule 7; the H key, action hud_minimise): a layout over every
## group's own mode, cycled by next_layout(): dynamic (each group by its own mode) -> minimal (only the minimap and the
## compass, both shown) -> all (every group with something to show, shown) -> vital (only the vitals on a hit) -> back
## to dynamic. A group set Off stays off, and the subtitles (a text setting, not a HUD group) never change with it.
## Every change goes through the same enter and exit moves, so nothing pops.
## P2-1159 (R-218, class of R-190): the room rule. A group stacked over another in its corner holds its whole place
## (room 1) from the first step it draws until it is gone, and only then gives the place back, eased over ROOM_S; a
## group that comes in takes its room at once. The groups under it never ride up into a group that is still coming in
## or fading out (the stacks of hud_text.gd top_left() and hud_wanted.gd top_right() read room(), not alpha()).
extends RefCounted

const ENTER_S := 0.2
const EXIT_S := 0.16
const WAKE_S := 0.12
const SLIDE_PX := 14.0
const QUEUE_S := 0.4
const CALM_S := 8.0
const POP := 0.5
## The time constant (s) a gone group's room eases back over (P2-1159).
const ROOM_S := 0.06
const LAYOUTS: Array[String] = ["dynamic", "minimal", "all", "vital"]
const LAYOUT_FREE: Array[String] = ["subtitles"]
const MINIMAL: Array[String] = ["minimap", "compass"]
const VITAL: Array[String] = ["vitals"]
const MODES: Array[String] = ["off", "dynamic", "on"]
const CORNERS: Array[String] = ["top_left", "top_centre", "top_right", "bottom_left", "bottom_centre", "bottom_right", "object"]
## The groups, their corner and the edge they slide in from (a unit step toward that screen edge). The banner is the
## objective's goal banner (top centre); it takes the objective's mode.
const GROUPS := {
	"objective": {"corner": "top_left", "edge": Vector2(-1, 0)},
	"vitals": {"corner": "top_left", "edge": Vector2(-1, 0), "calmS": CALM_S},
	"banner": {"corner": "top_centre", "edge": Vector2(0, -1), "mode": "objective"},
	"compass": {"corner": "top_centre", "edge": Vector2(0, -1)},
	"wanted": {"corner": "top_right", "edge": Vector2(1, 0)},
	"weapon": {"corner": "top_right", "edge": Vector2(1, 0), "calmS": CALM_S},
	"notifications": {"corner": "top_right", "edge": Vector2(1, 0)},
	"money": {"corner": "top_right", "edge": Vector2(1, 0)},
	"minimap": {"corner": "bottom_left", "edge": Vector2(-1, 0)},
	"prompts": {"corner": "bottom_centre", "edge": Vector2(0, 1)},
	"subtitles": {"corner": "bottom_centre", "edge": Vector2(0, 1)},
	"hints": {"corner": "bottom_right", "edge": Vector2(1, 0)},
	"speed": {"corner": "bottom_right", "edge": Vector2(1, 0)},
}

var enter_s := ENTER_S
var exit_s := EXIT_S
var wake_s := WAKE_S
var slide_px := SLIDE_PX
var queue_s := QUEUE_S
var reduced := false
## Sum of pops of every group, and the largest alpha step seen.
var pops := 0
var max_step := 0.0
var groups: Dictionary = {}
## The one-key minimise layout (LAYOUTS) and how many times it changed.
var layout := "dynamic"
var layout_changes := 0


## One group's motion state.
class Group:
	var name := ""
	var corner := ""
	var edge := Vector2.ZERO
	var mode := "dynamic"
	var calm_s := 0.0
	var calm_t := 0.0
	## What the view wants now, and what the motion is heading to.
	var want := false
	var target := false
	## hidden, enter, shown, exit, wake
	var phase := "hidden"
	var t := 0.0
	var from := 0.0
	var alpha := 0.0
	var slide := 0.0
	var waited := 0.0
	var pops := 0
	var max_step := 0.0
	var moves := 0
	## The share of its stack place it holds (room_step()).
	var room := 0.0

	func moving() -> bool:
		return phase == "enter" or phase == "exit" or phase == "wake"


func _init() -> void:
	for n: String in GROUPS:
		var g := Group.new()
		var d: Dictionary = GROUPS[n]
		g.name = n
		g.corner = str(d.corner)
		g.edge = d.edge
		g.calm_s = float(d.get("calmS", 0.0))
		g.calm_t = g.calm_s
		groups[n] = g


## Reads game/data/hud.json: motion {enterMs, exitMs, wakeMs, slidePx, queueMs, reduced} and groups {<name>: {mode,
## calmS}}. Answers the errors (validate); a bad value keeps the default.
func load_config(cfg: Dictionary) -> Array[String]:
	var errs := validate(cfg)
	var mo: Dictionary = cfg.get("motion", {}) if cfg.get("motion") is Dictionary else {}
	enter_s = _ms(mo, "enterMs", ENTER_S)
	exit_s = _ms(mo, "exitMs", EXIT_S)
	wake_s = _ms(mo, "wakeMs", WAKE_S)
	queue_s = _ms(mo, "queueMs", QUEUE_S)
	var sp: Variant = mo.get("slidePx", SLIDE_PX)
	slide_px = float(sp) if (sp is float or sp is int) and float(sp) >= 0.0 else SLIDE_PX
	reduced = bool(mo.get("reduced", false))
	var gs: Dictionary = cfg.get("groups", {}) if cfg.get("groups") is Dictionary else {}
	for n: String in gs:
		if not groups.has(n) or not (gs[n] is Dictionary):
			continue
		var g: Group = groups[n]
		var m := str((gs[n] as Dictionary).get("mode", "dynamic"))
		g.mode = m if m in MODES else "dynamic"
		var c: Variant = (gs[n] as Dictionary).get("calmS")
		if (c is float or c is int) and float(c) > 0.0:
			g.calm_s = float(c)
			g.calm_t = g.calm_s
	return errs


static func _ms(d: Dictionary, key: String, def: float) -> float:
	var v: Variant = d.get(key)
	return float(v) / 1000.0 if (v is float or v is int) and float(v) > 0.0 else def


## The errors of a hud.json (empty when good): known groups, modes, positive timings.
static func validate(cfg: Dictionary) -> Array[String]:
	var errs: Array[String] = []
	var mo: Variant = cfg.get("motion", {})
	if not (mo is Dictionary):
		errs.append("motion must be an object")
	else:
		for k: String in ["enterMs", "exitMs", "wakeMs", "queueMs"]:
			if (mo as Dictionary).has(k):
				var v: Variant = mo[k]
				if not (v is float or v is int) or float(v) <= 0.0:
					errs.append("motion.%s must be a number above 0" % k)
		if (mo as Dictionary).has("slidePx"):
			var s: Variant = mo.slidePx
			if not (s is float or s is int) or float(s) < 0.0:
				errs.append("motion.slidePx must be a number of 0 or more")
	var gs: Variant = cfg.get("groups", {})
	if not (gs is Dictionary):
		errs.append("groups must be an object")
		return errs
	for n: String in gs:
		if not GROUPS.has(n):
			errs.append("groups.%s is not a HUD group (%s)" % [n, ", ".join(GROUPS.keys())])
			continue
		if not (gs[n] is Dictionary):
			errs.append("groups.%s must be an object" % n)
			continue
		var m := str((gs[n] as Dictionary).get("mode", "dynamic"))
		if not m in MODES:
			errs.append("groups.%s.mode must be off, dynamic or on (got %s)" % [n, m])
	return errs


func group(n: String) -> Group:
	return groups.get(n) as Group


## The mode that rules a group (the banner takes the objective's).
func mode_of(n: String) -> String:
	var via := str((GROUPS.get(n, {}) as Dictionary).get("mode", n))
	var g: Group = groups.get(via)
	return layout_mode(layout, n, g.mode if g != null else "dynamic")


## A group's mode under a minimise layout: Off stays off; minimal forces the minimap and the compass on and the rest
## off; all forces every group on; vital leaves only the vitals to their own mode.
static func layout_mode(l: String, n: String, base: String) -> String:
	if base == "off" or n in LAYOUT_FREE:
		return base
	match l:
		"minimal":
			return "on" if n in MINIMAL else "off"
		"all":
			return "on"
		"vital":
			return base if n in VITAL else "off"
	return base


## The next minimise layout (the H key); answers it.
func next_layout() -> String:
	layout = LAYOUTS[(LAYOUTS.find(layout) + 1) % LAYOUTS.size()]
	layout_changes += 1
	return layout


func set_layout(l: String) -> bool:
	if not l in LAYOUTS:
		return false
	layout = l
	return true


## Off never shows; On shows whenever there is something to show; Dynamic shows when its rule says so.
static func resolve(mode: String, dynamic_wants: bool, has_content: bool) -> bool:
	match mode:
		"off":
			return false
		"on":
			return has_content
	return dynamic_wants and has_content


## The view's wish for a group this frame, through its mode. `wake`: a wake event (a hit, a threat, a new target, a
## key press) brings it in at once with the fast fade, never queued.
func want(n: String, dynamic_wants: bool, has_content := true, wake := false) -> void:
	var g: Group = groups.get(n)
	if g == null:
		return
	g.want = resolve(mode_of(n), dynamic_wants, has_content)
	if wake:
		poke(n)
		if g.want and g.phase != "shown" and g.phase != "wake":
			_start(g, "wake")


## A wake that never waits on a sim step (P2-1123, rule 3: back in one frame): want() with the wake flag, then the
## wake's first step of `first` s at once, so the group draws on the next drawn frame. Only a real wake steps.
func wake_now(n: String, has_content: bool, wake: bool, first := 1.0 / 60.0) -> void:
	want(n, true, has_content, wake)
	var g: Group = groups.get(n)
	if wake and g != null and g.phase == "wake" and g.t <= 0.0:
		_advance(g, first)


## Resets a group's calm timer (a wake event for it).
func poke(n: String) -> void:
	var g: Group = groups.get(n)
	if g != null:
		g.calm_t = 0.0


## True when the group's calm timer passed its calm_s (a group with no calm rule is never calm).
func calm(n: String) -> bool:
	var g: Group = groups.get(n)
	return g != null and g.calm_s > 0.0 and g.calm_t >= g.calm_s


func step(dt: float) -> void:
	# the moves start first (in name order, so the queue is the same every run), then every group advances
	var busy := {}
	for n: String in groups:
		var g: Group = groups[n]
		g.calm_t += dt
		if g.moving() and g.phase != "wake":
			busy[g.corner] = n
	for n: String in groups:
		var g: Group = groups[n]
		if g.want == g.target and not (g.want and g.phase == "hidden"):
			g.waited = 0.0
			continue
		# reversing its own move, or a world-anchored group, never waits
		var holder := str(busy.get(g.corner, ""))
		if holder != "" and holder != n and g.corner != "object" and g.waited < queue_s - 1e-6:
			g.waited += dt
			continue
		g.waited = 0.0
		_start(g, "enter" if g.want else "exit")
		if g.corner != "object":
			busy[g.corner] = n
	for n: String in groups:
		_advance(groups[n], dt)


func _start(g: Group, phase: String) -> void:
	g.target = phase != "exit"
	if phase == "exit" and g.phase == "hidden":
		return
	g.phase = phase
	g.t = 0.0
	g.from = g.alpha
	g.moves += 1


func _advance(g: Group, dt: float) -> void:
	var a0 := g.alpha
	match g.phase:
		"enter":
			g.t += dt
			var k := clampf(g.t / enter_s, 0.0, 1.0)
			var e := 1.0 - pow(1.0 - k, 3.0)
			g.alpha = lerpf(g.from, 1.0, e)
			g.slide = 1.0 - e
			if k >= 1.0 - 1e-6:
				g.phase = "shown"
				g.alpha = 1.0
				g.slide = 0.0
		"wake":
			g.t += dt
			var k := clampf(g.t / wake_s, 0.0, 1.0)
			g.alpha = lerpf(g.from, 1.0, 1.0 - pow(1.0 - k, 3.0))
			g.slide = 0.0
			if k >= 1.0 - 1e-6:
				g.phase = "shown"
				g.alpha = 1.0
		"exit":
			g.t += dt
			var k := clampf(g.t / exit_s, 0.0, 1.0)
			var e := k * k * k
			g.alpha = lerpf(g.from, 0.0, e)
			g.slide = e
			if k >= 1.0 - 1e-6:
				g.phase = "hidden"
				g.alpha = 0.0
				g.slide = 0.0
	g.room = room_step(g.room, g.alpha > 0.0, dt)
	var d := absf(g.alpha - a0)
	g.max_step = maxf(g.max_step, d)
	max_step = maxf(max_step, d)
	if d > POP:
		g.pops += 1
		pops += 1


func alpha(n: String) -> float:
	var g: Group = groups.get(n)
	return g.alpha if g != null else 0.0


## The room rule (P2-1159): the share (0 to 1) of its stack place a group holds after a step of dt s. Drawn: all of it
## at once. Gone: eased back toward 0 (time constant ROOM_S), 0 under a hundredth. Pure.
static func room_step(prev: float, drawn_now: bool, dt: float) -> float:
	if drawn_now:
		return 1.0
	var r := prev * exp(-maxf(0.0, dt) / ROOM_S)
	return r if r >= 0.01 else 0.0


## The share of its stack place a group holds now (room_step()): 1 while it draws, eased to 0 after it is gone.
func room(n: String) -> float:
	var g: Group = groups.get(n)
	return g.room if g != null else 0.0


## True while the group draws (shown or fading).
func shown(n: String) -> bool:
	return alpha(n) > 0.0


## The slide offset in px at 1080p (times the view's scale): toward the group's edge, 0 with reduced motion.
func offset(n: String) -> Vector2:
	var g: Group = groups.get(n)
	if g == null or reduced:
		return Vector2.ZERO
	return g.edge * slide_px * g.slide


## The groups drawn now (alpha above 0.01).
func visible_names() -> Array[String]:
	var out: Array[String] = []
	for n: String in groups:
		if (groups[n] as Group).alpha > 0.01:
			out.append(n)
	return out


## True while the group is wanted or still fading out: the view keeps its node visible (alpha 0 draws nothing).
func drawn(n: String) -> bool:
	var g: Group = groups.get(n)
	return g != null and (g.want or g.alpha > 0.0)


## Resets the pop counters (a scenario's window starts).
func reset_pops() -> void:
	pops = 0
	max_step = 0.0
	for n: String in groups:
		(groups[n] as Group).pops = 0
		(groups[n] as Group).max_step = 0.0


## {name: {corner, mode, want, phase, alpha, slide, calmS, pops, maxStep, moves}}.
func info() -> Dictionary:
	var out := {}
	for n: String in groups:
		var g: Group = groups[n]
		out[n] = {"corner": g.corner, "mode": mode_of(n), "want": g.want, "phase": g.phase, "alpha": snappedf(g.alpha, 0.001),
			"slide": snappedf(offset(n).length(), 0.01), "calmS": snappedf(g.calm_t, 0.01), "pops": g.pops,
			"maxStep": snappedf(g.max_step, 0.001), "moves": g.moves, "room": snappedf(g.room, 0.001)}
	return out
