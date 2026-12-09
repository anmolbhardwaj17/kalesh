## The mission cards' logic (P2-1069, GAMEPLAY_TRACK.md GP-6 and section 5.3; the owner's HUD answer Q6 C: the pass
## card is a filmi freeze frame with the title, then the stats and the cash). Pure: no node, no clock, no autoload;
## cards.gd steps it in real seconds (the sim slows and stops under a card, the card does not) and draws what it says.
##
## Cards (one at a time; a new one replaces the shown one):
##   start  the mission name and the lead, START_S, skippable at once. The sim runs under it; it never covers the HUD.
##   pass   the sim slows from its scale to SLOW_SCALE over RAMP_S, then holds (the freeze frame); the title at once,
##          then at STATS_S the time against the best and the medal, the money counting up over COUNT_S, the hook line
##          at HOOK_S. Skippable from SKIP_PASS_S; closes itself at PASS_CLOSE_S.
##   fail   the same slow then hold, the reason in words and the choices: Retry checkpoint (the default key), Restart
##          mission, Skip checkpoint (only when the core offers it: after 3 fails at one checkpoint), Quit. It stays
##          until a choice is made (here or in the pause panel).
## press(action) turns a key action into a choice: "close" (a start or pass card skipped), retry, restart, skip, quit,
## or "" (nothing).
extends RefCounted

const START_S := 2.0
const RAMP_S := 0.4
const SLOW_SCALE := 0.3
const SKIP_PASS_S := 1.0
const STATS_S := 1.0
const COUNT_S := 1.2
const HOOK_S := 2.4
const PASS_CLOSE_S := 10.0

## Key actions (project.godot): Enter is the default (retry on the fail card, skip on the others).
const OK := "card_ok"
const RESTART := "mission_restart"
const SKIP := "mission_skip"
const QUIT := "mission_quit"
## The fail card's choices in order: [choice, action, word key].
const FAIL_CHOICES := [["retry", OK, "card_retry"], ["restart", RESTART, "card_restart"], ["skip", SKIP, "card_skip"],
	["quit", QUIT, "card_quit"]]

var kind := ""
## Real seconds since the card showed.
var t := 0.0
## start: {name, lead}; pass: {name, timeS, bestS, best (a new best), medal, paid, hook}; fail: {name, reason, fails,
## skip, checkpoint}.
var data: Dictionary = {}
## Cards shown since boot, by kind.
var shown: Dictionary = {"start": 0, "pass": 0, "fail": 0}


func show_start(name: String, lead: String) -> void:
	_show("start", {"name": name, "lead": lead})


func show_pass(d: Dictionary) -> void:
	_show("pass", d.duplicate())


func show_fail(d: Dictionary) -> void:
	_show("fail", d.duplicate())


func close() -> void:
	kind = ""
	t = 0.0
	data = {}


func visible() -> bool:
	return kind != ""


## Pass and fail cards cover the HUD (group hud_cover); the start card sits under the goal banner and does not.
func covers_hud() -> bool:
	return kind == "pass" or kind == "fail"


## Advances the card by dt real seconds; a start card closes after START_S, a pass card after PASS_CLOSE_S.
func step(dt: float) -> void:
	if kind == "":
		return
	t += maxf(0.0, dt)
	if (kind == "start" and t >= START_S) or (kind == "pass" and t >= PASS_CLOSE_S):
		close()


## The sim's time scale under the card: from `base` down to SLOW_SCALE over RAMP_S on a pass or fail card, else base.
func scale_now(base: float) -> float:
	if not covers_hud():
		return base
	var k := clampf(t / RAMP_S, 0.0, 1.0)
	return lerpf(base, minf(base, SLOW_SCALE), k)


## True once the slow ramp of a pass or fail card is over: the sim holds (the freeze frame).
func wants_hold() -> bool:
	return covers_hud() and t >= RAMP_S


func skippable() -> bool:
	return kind == "start" or (kind == "pass" and t >= SKIP_PASS_S)


## The pass card's beat: slow, title, stats, hook ("" on other cards).
func phase() -> String:
	if kind != "pass":
		return ""
	if t < RAMP_S:
		return "slow"
	if t < STATS_S:
		return "title"
	if t < HOOK_S:
		return "stats"
	return "hook"


## The money shown on the pass card: 0 until STATS_S, then counting up to the paid sum over COUNT_S.
func money_shown() -> int:
	if kind != "pass":
		return 0
	var paid := int(data.get("paid", 0))
	return int(round(paid * clampf((t - STATS_S) / COUNT_S, 0.0, 1.0)))


## The fail card's choices now: [{choice, action, word, default}]; skip only when the core offers it.
func choices() -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	if kind != "fail":
		return out
	for c: Array in FAIL_CHOICES:
		if c[0] == "skip" and not bool(data.get("skip", false)):
			continue
		out.append({"choice": c[0], "action": c[1], "word": c[2], "default": c[0] == "retry"})
	return out


## A key action pressed while the card shows: the choice it makes ("" for none).
func press(action: String) -> String:
	match kind:
		"start", "pass":
			return "close" if action == OK and skippable() else ""
		"fail":
			for c in choices():
				if c.action == action:
					return str(c.choice)
	return ""


## "0:34.2" for 34.2 s; "--" for none.
static func clock_text(s: Variant) -> String:
	if s == null or not (s is float or s is int) or float(s) < 0.0:
		return "--"
	var tenths := int(round(float(s) * 10.0))
	return "%d:%02d.%d" % [tenths / 600, (tenths / 10) % 60, tenths % 10]


## The pass card's lines from its data and the words (Callable(key) -> text): {title, name, time, best, medal, money,
## hook}. Money is the shown (counting) sum.
func pass_lines(word: Callable) -> Dictionary:
	var d := data
	var medal := str(d.get("medal", ""))
	var best_note: String = word.call("card_new_best") if bool(d.get("best", false)) else ""
	return {
		"title": word.call("card_mission_passed"), "name": word.call(str(d.get("name", ""))),
		"time": "%s  %s" % [word.call("card_time"), clock_text(d.get("timeS"))],
		"best": "%s  %s%s" % [word.call("card_best"), clock_text(d.get("bestS")), ("   " + best_note) if best_note != "" else ""],
		"medal": "%s  %s" % [word.call("card_medal"), word.call("medal_" + (medal if medal != "" else "none"))],
		"money": "%s %d" % [word.call("hud_rupee"), money_shown()],
		"hook": word.call(str(d.get("hook", ""))) if str(d.get("hook", "")) != "" else "",
	}


func info() -> Dictionary:
	return {"kind": kind, "t": snappedf(t, 0.01), "phase": phase(), "skippable": skippable(), "holds": wants_hold(),
		"money": money_shown(), "choices": choices().map(func(c: Dictionary) -> String: return str(c.choice)),
		"data": data.duplicate(), "shown": shown.duplicate()}


func _show(k: String, d: Dictionary) -> void:
	kind = k
	t = 0.0
	data = d
	shown[k] = int(shown.get(k, 0)) + 1
