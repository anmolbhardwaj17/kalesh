## The pure logic of the mission givers (P2-1073, GAMEPLAY_TRACK.md GP-10, sections 5.1 and 5.3; HUD.md
## "Notifications"). No node, scene or autoload access: the autoload Givers (givers.gd) feeds it and
## game/tests/test_givers.gd drives it directly.
##   offers  the missions a lead is offered now: its own lead, a giver that is not a test stub (who "test"), not passed
##           yet, and the mission named by giver.after (if any) passed. Id order. None while a mission runs.
##   ring    a talk giver is used from its ground ring: on foot within RING_R of the giver, or in a vehicle stopped
##           (STOP_MS or slower) within RING_R + VEHICLE_SLACK_M (the vehicle's centre stands off the kerb).
##   talk    idle -> talking (the giver's lines play) -> the mission starts on the first step after the last line
##           ends (start_due), so the start is within one sim tick of the last line.
##   phone   a phone offer texts after TEXT_DELAY_S of free sim (no card, no mission); each text is a card for TEXT_S
##           of shown time, one at a time, at most TEXT_QUEUE waiting (a fourth drops the oldest waiting). A blocked
##           step (a mission card, a running mission, a talk) neither shows nor ages a card. The reply key on a
##           shown text starts its mission and drops that mission's other texts. An unanswered offer texts again
##           after RETEXT_S of free sim.
extends RefCounted

const RING_R := 3.0
const VEHICLE_SLACK_M := 1.5
const STOP_MS := 1.0
const TEXT_S := 6.0
const TEXT_QUEUE := 3
const TEXT_DELAY_S := 2.0
const RETEXT_S := 120.0
## The stub giver of the test missions (CRS0, DRV0T): never offered.
const TEST_WHO := "test"

## The talk in progress: {} or {mission, ids, t, heard}.
var talk: Dictionary = {}
## Talks finished (their mission started).
var talks := 0
## Free sim seconds (steps that were not blocked).
var t := 0.0
## The text on screen: {} or {mission, line: {...}, shown}.
var showing: Dictionary = {}
var queue: Array[Dictionary] = []
## Mission id -> {wait (s left before the texts go), at (t of the last texts, -1 before)}.
var phone: Dictionary = {}
var shown_count := 0
var dropped := 0
var replies := 0


## The offered missions of `lead`. missions: [{id, lead, giver}]; passed: the save's shared.missions ({id: {passes}}).
static func offers(missions: Array, lead: String, passed: Dictionary, running: bool) -> Array:
	var out := []
	if running:
		return out
	for m: Dictionary in missions:
		if str(m.get("lead", "")) != lead:
			continue
		var g: Variant = m.get("giver")
		if not (g is Dictionary) or str((g as Dictionary).get("who", "")) in ["", TEST_WHO]:
			continue
		if is_passed(passed, str(m.id)):
			continue
		var after := str((g as Dictionary).get("after", ""))
		if after != "" and not is_passed(passed, after):
			continue
		out.append(m)
	out.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return str(a.id) < str(b.id))
	return out


static func is_passed(passed: Dictionary, id: String) -> bool:
	var rec: Variant = passed.get(id)
	return rec is Dictionary and int((rec as Dictionary).get("passes", 0)) > 0


static func kind_of(m: Dictionary) -> String:
	var g: Variant = m.get("giver")
	return str((g as Dictionary).get("kind", "")) if g is Dictionary else ""


## True when the player at `dist` m from a talk giver, in `mode` (foot or vehicle) at `speed` m/s, is in its ring.
static func in_ring(dist: float, mode: String, speed: float) -> bool:
	if mode == "foot":
		return dist <= RING_R
	if mode == "vehicle":
		return absf(speed) <= STOP_MS and dist <= RING_R + VEHICLE_SLACK_M
	return false


## The distance the HUD prompt reads for a giver: the ring's own distance on foot, less the slack in a vehicle.
static func prompt_dist(dist: float, mode: String) -> float:
	return maxf(0.0, dist - VEHICLE_SLACK_M) if mode == "vehicle" else dist


## --- talk ----------------------------------------------------------------------------------------------------------

func talk_begin(mission: String, ids: Array) -> bool:
	if not talk.is_empty():
		return false
	talk = {"mission": mission, "ids": ids.duplicate(), "t": 0.0, "heard": false}
	return true


## One step of the talk: `busy` is true while one of its lines plays or waits. Returns the mission to start when the
## last line has ended (the talk then ends), else "".
func talk_step(dt: float, busy: bool) -> String:
	if talk.is_empty():
		return ""
	talk.t = float(talk.t) + dt
	if busy:
		talk.heard = true
		return ""
	# a talk whose lines never played (all refused) still starts its mission after a moment
	if bool(talk.heard) or float(talk.t) >= 0.5:
		var id := str(talk.mission)
		talk = {}
		talks += 1
		return id
	return ""


func talk_cancel() -> void:
	talk = {}


## --- phone ---------------------------------------------------------------------------------------------------------

## The phone offers of this step: [{id, lines: [line dictionaries]}]. A new offer starts its wait; an offer no longer
## there (passed, started, another lead) loses its texts.
func phone_offers(list: Array) -> void:
	var ids := {}
	for o: Dictionary in list:
		var id := str(o.id)
		ids[id] = true
		if not phone.has(id):
			phone[id] = {"wait": TEXT_DELAY_S, "at": -1.0, "lines": o.get("lines", [])}
		else:
			phone[id].lines = o.get("lines", [])
	for id: String in phone.keys():
		if not ids.has(id):
			phone.erase(id)
			drop_mission(id)


## One step of the phone. blocked: a mission card shows, a mission runs or a talk plays.
func phone_step(dt: float, blocked: bool) -> void:
	if blocked:
		return
	t += dt
	for id: String in phone:
		var p: Dictionary = phone[id]
		var waiting := _has_texts(id)
		if waiting:
			continue
		if float(p.at) >= 0.0 and t - float(p.at) < RETEXT_S:
			continue
		p.wait = float(p.wait) - dt
		if float(p.wait) <= 0.0:
			p.at = t
			p.wait = TEXT_DELAY_S
			for l: Variant in p.lines:
				push_text(id, l)
	if not showing.is_empty():
		showing.shown = float(showing.shown) + dt
		if float(showing.shown) >= TEXT_S:
			showing = {}
	if showing.is_empty() and not queue.is_empty():
		showing = queue.pop_front()
		showing["shown"] = 0.0
		shown_count += 1


func push_text(mission: String, line: Variant) -> void:
	if queue.size() >= TEXT_QUEUE:
		queue.pop_front()
		dropped += 1
	queue.append({"mission": mission, "line": line})


## The reply key: the mission of the text on screen (its texts go), or "" when none shows or the step is blocked.
func reply(blocked: bool) -> String:
	if blocked or showing.is_empty():
		return ""
	var id := str(showing.mission)
	replies += 1
	drop_mission(id)
	return id


func drop_mission(id: String) -> void:
	if not showing.is_empty() and str(showing.mission) == id:
		showing = {}
	queue = queue.filter(func(q: Dictionary) -> bool: return str(q.mission) != id)


func _has_texts(id: String) -> bool:
	if not showing.is_empty() and str(showing.mission) == id:
		return true
	for q: Dictionary in queue:
		if str(q.mission) == id:
			return true
	return false


func info() -> Dictionary:
	return {"talk": {} if talk.is_empty() else {"mission": talk.mission, "t": snappedf(float(talk.t), 0.01), "heard": talk.heard},
		"talks": talks, "t": snappedf(t, 0.01),
		"showing": {} if showing.is_empty() else {"mission": showing.mission, "id": str((showing.line as Dictionary).get("id", "")) if showing.line is Dictionary else "",
			"shownS": snappedf(float(showing.shown), 0.01)},
		"queued": queue.map(func(q: Dictionary) -> String: return str(q.mission)), "shown": shown_count, "dropped": dropped,
		"replies": replies, "offers": phone.keys()}
