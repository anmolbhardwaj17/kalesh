## The indicators (P2-634, game/vehicles/platform/indicators.gd and game/ai/traffic_indicators.gd): the stalk toggles
## a side and switches across, the hazards win while on and give the side back, the blink is about 1.5 Hz and starts
## lit, the self cancel needs a real turn (a lane change's small steer keeps it), and a traffic turn reads left or right
## from the headings (world x east, z south).
extends RefCounted

const Indicators := preload("res://vehicles/platform/indicators.gd")
const TrafficInd := preload("res://ai/traffic_indicators.gd")

var t
var tree: SceneTree


func test_stalk_and_hazards() -> void:
	var s: RefCounted = Indicators.new()
	s.keys(true, false, false)
	t.ok(s.side == -1, "the left key signals left")
	s.keys(true, false, false)
	t.ok(s.side == -1, "a held key toggles once")
	s.keys(false, false, false)
	s.keys(false, true, false)
	t.ok(s.side == 1, "the right key switches across")
	s.keys(false, false, false)
	s.keys(false, true, false)
	t.ok(s.side == 0, "the same key again cancels")
	s.keys(false, false, true)
	s.step(0.0)
	t.ok(s.hazard and s.lit_l and s.lit_r, "the hazards light both sides at once")
	s.signal_side("left")
	s.keys(false, false, false)
	s.keys(false, false, true)
	t.ok(not s.hazard and s.side == -1, "hazards off give the stalk's side back")


func test_blink_rate_and_phase() -> void:
	var s: RefCounted = Indicators.new()
	s.signal_side("right")
	var edges := 0
	s.step(1.0 / 60.0)
	t.ok(s.lit_r and not s.lit_l, "lit at once, the right side only")
	for k in 600:
		if s.step(1.0 / 60.0) and s.lit_r:
			edges += 1
	t.ok(edges >= 13 and edges <= 16, "%d flashes in 10 s (about 1.5 Hz)" % (edges + 1))


func test_self_cancel_needs_a_turn() -> void:
	var s: RefCounted = Indicators.new()
	s.signal_side("left")
	for st: float in [-0.05, -0.1, -0.08, 0.0]:
		s.step(0.016, st)
	t.ok(s.side == -1, "a lane change's small steer keeps the signal")
	for st: float in [-0.2, -0.4, -0.3, -0.1, -0.02]:
		s.step(0.016, st)
	t.ok(s.side == 0, "a left turn and the wheel back cancels it")
	s.signal_side("right")
	for st: float in [-0.4, -0.02]:
		s.step(0.016, st)
	t.ok(s.side == 1, "a turn the other way does not cancel it")


func test_traffic_turn_side() -> void:
	var north := Vector2(0, -1)
	t.ok(TrafficInd._bend(north, Vector2(-1, 0)) == -1, "north to west is a left turn")
	t.ok(TrafficInd._bend(north, Vector2(1, 0)) == 1, "north to east is a right turn")
	t.ok(TrafficInd._bend(north, Vector2(0.2, -1).normalized()) == 0, "a slight bend is straight on")
	var a := {"ind": -1, "ind_t0": 10.0}
	t.ok(TrafficInd.lit(a, 10.1) and not TrafficInd.lit(a, 10.45), "a traffic signal blinks from when it switched on")
	var sp: Dictionary = TrafficInd.spots({"model": "model_veh_dzire", "hl": 2.0, "hw": 0.9, "hh": 1.6})
	t.ok((sp.front.left as Vector3).x < 0.0 and (sp.front.right as Vector3).x > 0.0 and (sp.front.left as Vector3).z < 0.0 and (sp.rear.left as Vector3).z > 0.0,
		"the dzire's spots: left at -x, front at -z (%s)" % [sp])
