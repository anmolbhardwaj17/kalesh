## The grey HUD's logic (P2-1067, GAMEPLAY_TRACK.md GP-4; HUD.md "Component list", "Motion rules", "Checkable rules").
## Pure: no node, no scene. The view (hud.gd) feeds it readings and events and steps it on the sim clock; the tests
## drive it straight.
##   objective(title, goal)  a new goal: top centre large for BANNER_S, then in the tracker top left until cleared
##   money_seen(balance)     the first reading is the baseline; a change shows the money for MONEY_S (count up COUNT_S)
##   health_seen(ratio)      the vitals show while hurt and for CALM_S after any change; full and calm they hide
##   step(dt)                counts the timers (sim seconds)
## Statics: the usable picker (dots within DOT_M, the prompt on the nearest in reach, at most MAX_VERBS verbs), the
## readouts (timer m:ss, rupees with Indian grouping, km/h) and the frame checks (coverage, margins, centre box).
extends RefCounted

const BANNER_S := 4.0
const MONEY_S := 4.0
const COUNT_S := 0.6
const CALM_S := 8.0
const DOT_M := 6.0
const PROMPT_M := 3.0
const MAX_VERBS := 2
## HUD.md: safe margins at 1080p and the centre box (share of the screen) only world markers may use. P2-1099 (the
## GTA VI reference section 6 rule 9): the margins are 3 percent of the width at the sides and 5 percent of the height
## top and bottom (margin()); MARGIN_X and MARGIN_Y are those shares of 1920 by 1080.
const MARGIN_W := 0.03
const MARGIN_H := 0.05
const MARGIN_X := 57.6
const MARGIN_Y := 54.0
const CENTRE_W := 0.4
const CENTRE_H := 0.5
## Two HUD rects overlap when they share at least this many px on both sides (P2-1125, overlaps()).
const MIN_OVERLAP_PX := 1.0

var title := ""
var goal := ""
var banner_left := 0.0
var tracker_on := false
## How many goals came (each new goal is one).
var goals := 0

var money_known := false
var balance_known := false
var last_balance := 0
var money_from := 0
var money_to := 0
var money_left := 0.0
var money_count_t := 0.0

var health := 1.0
var calm_t := CALM_S

## A demo timer (seconds left; below 0 none) the debug hook sets; a running mission's timer wins over it.
var demo_timer := -1.0
## A demo health and how long it holds (the reading resumes after).
var demo_health := -1.0
var demo_health_left := 0.0


func objective(new_title: String, new_goal: String) -> void:
	title = new_title
	goal = new_goal
	banner_left = BANNER_S
	tracker_on = new_goal != ""
	goals += 1


func clear_objective() -> void:
	title = ""
	goal = ""
	banner_left = 0.0
	tracker_on = false
	demo_timer = -1.0


func banner_visible() -> bool:
	return banner_left > 0.0 and goal != ""


func tracker_visible() -> bool:
	return tracker_on and not banner_visible()


## A balance reading: the first one is the baseline (no show); a different one from the last reading starts a change.
## Only a change of the real balance counts, so a demo change (money_change) is not undone by the next reading.
func money_seen(balance: int) -> void:
	if not balance_known:
		balance_known = true
		last_balance = balance
		if not money_known:
			money_known = true
			money_from = balance
			money_to = balance
		return
	if balance != last_balance:
		money_change(money_value() if money_visible() else last_balance, balance)
		last_balance = balance


func money_change(from: int, to: int) -> void:
	money_known = true
	money_from = from
	money_to = to
	money_left = MONEY_S
	money_count_t = 0.0


func money_visible() -> bool:
	return money_left > 0.0


## The shown amount: counts from the old balance to the new one over COUNT_S.
func money_value() -> int:
	var k := clampf(money_count_t / COUNT_S, 0.0, 1.0)
	return int(round(lerpf(float(money_from), float(money_to), k)))


func health_seen(ratio: float) -> void:
	var r := clampf(ratio, 0.0, 1.0)
	if demo_health_left > 0.0:
		r = demo_health
	if absf(r - health) > 0.0005:
		calm_t = 0.0
	health = r


func health_visible() -> bool:
	return health < 0.999 or calm_t < CALM_S


func step(dt: float) -> void:
	banner_left = maxf(0.0, banner_left - dt)
	money_left = maxf(0.0, money_left - dt)
	money_count_t += dt
	calm_t += dt
	if demo_timer > 0.0:
		demo_timer = maxf(0.0, demo_timer - dt)
	if demo_health_left > 0.0:
		demo_health_left = maxf(0.0, demo_health_left - dt)


## The timer to show: a mission's (seconds left, or below 0 for none) or the demo's.
func timer_shown(mission_timer: float) -> float:
	return mission_timer if mission_timer >= 0.0 else demo_timer


## "m:ss", rounded up (a timer never shows 0:00 while time is left).
static func fmt_timer(s: float) -> String:
	var n := int(ceil(maxf(0.0, s) - 0.0001))
	return "%d:%02d" % [n / 60, n % 60]


## Rupees with Indian grouping: 950, 12,450, 1,24,500. A minus sign for a debt.
static func fmt_money(n: int) -> String:
	var neg := n < 0
	var s := str(absi(n))
	var out := ""
	if s.length() <= 3:
		out = s
	else:
		out = s.substr(s.length() - 3)
		var rest := s.substr(0, s.length() - 3)
		while rest.length() > 2:
			out = rest.substr(rest.length() - 2) + "," + out
			rest = rest.substr(0, rest.length() - 2)
		if rest != "":
			out = rest + "," + out
	return ("-" if neg else "") + out


static func kmh(speed_ms: float) -> int:
	return int(round(absf(speed_ms) * 3.6))


## The usable things near the player: items [{id, name, dist (m), reach (m, the prompt distance; PROMPT_M when
## missing), verbs: [{action, verb}]}]. Answers {dots: [items within DOT_M, nearest first], prompt: the nearest item
## within its reach with at most MAX_VERBS verbs, or {}}.
static func pick_usables(items: Array) -> Dictionary:
	var near := items.filter(func(i: Dictionary) -> bool: return float(i.get("dist", INF)) <= DOT_M)
	near.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return float(a.dist) < float(b.dist))
	var prompt := {}
	for i: Dictionary in near:
		var reach := minf(float(i.get("reach", PROMPT_M)), PROMPT_M)
		if float(i.dist) <= reach and not (i.get("verbs", []) as Array).is_empty():
			prompt = i.duplicate()
			prompt["verbs"] = (i.verbs as Array).slice(0, MAX_VERBS)
			break
	return {"dots": near, "prompt": prompt}


## Why the HUD is hidden now ("" when shown): the pause menu, a covering screen (the map screen, a card), fly mode,
## or no player in the scene.
static func hidden_reason(paused: bool, covered: bool, flying: bool, has_player: bool) -> String:
	if paused:
		return "pause"
	if covered:
		return "cover"
	if flying:
		return "fly"
	if not has_player:
		return "no_player"
	return ""


## The share of the screen the rects cover (their union, on a 8 px grid).
static func coverage(rects: Array, screen: Vector2) -> float:
	if rects.is_empty() or screen.x <= 0.0 or screen.y <= 0.0:
		return 0.0
	var cell := 8.0
	var cols := int(ceil(screen.x / cell))
	var rows := int(ceil(screen.y / cell))
	var hit := PackedByteArray()
	hit.resize(cols * rows)
	var n := 0
	for r: Rect2 in rects:
		var c := r.intersection(Rect2(Vector2.ZERO, screen))
		if c.size.x <= 0.0 or c.size.y <= 0.0:
			continue
		for y in range(int(c.position.y / cell), int(ceil(c.end.y / cell))):
			for x in range(int(c.position.x / cell), int(ceil(c.end.x / cell))):
				var i := y * cols + x
				if hit[i] == 0:
					hit[i] = 1
					n += 1
	return float(n) / float(cols * rows)


## The smallest gap of any rect to each screen edge ({left, right, top, bottom} px; INF with no rect).
static func margins(rects: Array, screen: Vector2) -> Dictionary:
	var m := {"left": INF, "right": INF, "top": INF, "bottom": INF}
	for r: Rect2 in rects:
		m.left = minf(m.left, r.position.x)
		m.right = minf(m.right, screen.x - r.end.x)
		m.top = minf(m.top, r.position.y)
		m.bottom = minf(m.bottom, screen.y - r.end.y)
	return m


## The centre box: CENTRE_W by CENTRE_H of the screen around its middle.
static func centre_box(screen: Vector2) -> Rect2:
	var size := Vector2(screen.x * CENTRE_W, screen.y * CENTRE_H)
	return Rect2((screen - size) * 0.5, size)


## True when no rect reaches into the centre box.
static func centre_clear(rects: Array, screen: Vector2) -> bool:
	var box := centre_box(screen)
	for r: Rect2 in rects:
		if r.intersects(box):
			return false
	return true


## The safe margins in px for a screen: 3 percent of the width, 5 percent of the height (P2-1099).
static func margin(screen: Vector2) -> Vector2:
	return Vector2(screen.x * MARGIN_W, screen.y * MARGIN_H)


## The centre third of the screen (the middle third of its width and of its height): only the reticle and a prompt on
## an object may draw there (the reference section 6 rule 6).
static func centre_third(screen: Vector2) -> Rect2:
	return Rect2(screen / 3.0, screen / 3.0)


## The screen region a rect's middle falls in: top_left, top_centre, top_right, middle_left, centre, middle_right,
## bottom_left, bottom_centre, bottom_right (thirds of the width and the height).
static func region_of(r: Rect2, screen: Vector2) -> String:
	var c := r.get_center()
	var col := clampi(int(floor(c.x / maxf(1.0, screen.x) * 3.0)), 0, 2)
	var row := clampi(int(floor(c.y / maxf(1.0, screen.y) * 3.0)), 0, 2)
	if row == 1 and col == 1:
		return "centre"
	var rows: Array[String] = ["top", "middle", "bottom"]
	var cols: Array[String] = ["left", "centre", "right"]
	return rows[row] + "_" + cols[col]


## The pairs of named screen rects that draw over each other (P2-1125): [{a, b, px}] with a before b by name, px the
## overlap's area in px squared. A pair counts only when the overlap is at least MIN_OVERLAP_PX on both sides (a whole
## pixel drawn twice; touching edges and float rounding are not an overlap). Empty rects never count.
static func overlaps(named: Dictionary) -> Array:
	var names: Array = named.keys()
	names.sort()
	var out := []
	for i in names.size():
		var a: Rect2 = named[names[i]]
		if a.size.x <= 0.0 or a.size.y <= 0.0:
			continue
		for j in range(i + 1, names.size()):
			var b: Rect2 = named[names[j]]
			if b.size.x <= 0.0 or b.size.y <= 0.0:
				continue
			var c := a.intersection(b)
			if c.size.x >= MIN_OVERLAP_PX and c.size.y >= MIN_OVERLAP_PX:
				out.append({"a": str(names[i]), "b": str(names[j]), "px": snappedf(c.size.x * c.size.y, 0.1)})
	return out
