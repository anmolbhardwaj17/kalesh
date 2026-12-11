## (P2-1156) The signal phases of a saturated junction cluster (game/ai/traffic_jx_phase.gd): the config check (the
## shipped ring.json junction.phases is whole, a cycle of 30 s or more, a max under the min, a path in two phases and a
## phase with no paths are named) and the state machine (the min green, the gap out, the max out, the clearance until
## the granted bodies have left or clear_s ran, an empty phase skipped, rest and idle kept out of the cycle). Pure.
extends RefCounted

const Phase := preload("res://ai/traffic_jx_phase.gd")

var t
var tree: SceneTree


static func _cfg(n: int, max_s := 10.0, clear_s := 4.0) -> Dictionary:
	var phs := []
	for i in n:
		phs.append({"name": "p%d" % i, "max_s": max_s, "paths": ["P%d" % i]})
	return {"x": {"min_s": 5.0, "clear_s": clear_s, "phases": phs}}


## The shipped config is whole, and each fault of a config is named.
func test_the_config_check() -> void:
	var ring: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://data/traffic/ring.json"))
	var shipped: Dictionary = (ring.get("junction", {}) as Dictionary).get("phases", {})
	t.ok(not shipped.is_empty() and Phase.problems(shipped).is_empty(), "ring.json junction.phases is whole (%s)" % [Phase.problems(shipped)])
	var ph: RefCounted = Phase.new(shipped)
	for p: Dictionary in ph.plans:
		print("    plan %s: %d phases, longest cycle %.1f s" % [p.name, int(p.n) - 1, Phase.cycle_of(p)])
		t.ok(Phase.cycle_of(p) < Phase.CYCLE_MAX_S, "plan %s: the longest cycle %.1f s is under %.0f s" % [p.name, Phase.cycle_of(p), Phase.CYCLE_MAX_S])
	t.ok(Phase.problems(_cfg(2)).is_empty(), "two phases of 10 s with 4 s clearances (28 s) are whole")
	var long := Phase.problems(_cfg(2, 11.0))
	t.ok(long.size() == 1 and "cycle" in long[0], "a 30 s cycle is named (%s)" % [long])
	var c := _cfg(2)
	c.x.phases[1].max_s = 3.0
	t.ok(Phase.problems(c).size() == 1, "a max_s under min_s is named (%s)" % [Phase.problems(c)])
	c = _cfg(2)
	c.x.phases[1].paths = ["P0"]
	t.ok(Phase.problems(c).size() == 1 and "P0" in Phase.problems(c)[0], "a path in two phases is named (%s)" % [Phase.problems(c)])
	c = _cfg(2)
	c.x.phases[0].paths = []
	t.ok(Phase.problems(c).size() == 1, "a phase with no paths is named (%s)" % [Phase.problems(c)])
	t.ok(Phase.new(_cfg(2, 11.0)).plans.is_empty(), "a config with problems makes no plans")


## Demand [per phase, the rest last] of `n` listed phases.
static func _d(n: int, on: Array) -> Array:
	var d := []
	d.resize(n + 1)
	d.fill(0)
	for k: int in on:
		d[k] = 1
	return d


## (attempt 2) The state machine of a two-phase plan (min 5, max 10, planned clearance 4, ceiling 20) step by step:
## the timers run from the first grant, the clearance runs until the granted bodies have left (past clear_s), the
## ceiling fires only as safety, a green with no grant gives way at its max, rest is kept out of the cycle.
func test_the_state_machine() -> void:
	var p: Dictionary = Phase.new(_cfg(2)).plans[0]
	t.ok(str(p.st) == Phase.IDLE, "a plan starts idle")
	Phase.advance(p, 0.0, _d(2, [0]), 0)
	t.ok(str(p.st) == Phase.GREEN and int(p.i) == 0, "the first request's phase goes green at once (%s %d)" % [p.st, p.i])
	Phase.advance(p, 3.0, _d(2, [0, 1]), 0)
	t.ok(str(p.st) == Phase.GREEN and float(p.tg) < 0.0, "before its first grant a green with its own queue holds")
	Phase.granted(p, "a", "P0")
	t.ok(absf(float(p.tg) - 3.0) < 1e-6, "the first grant starts the timers (tg %.1f)" % float(p.tg))
	Phase.advance(p, 7.5, _d(2, [1]), 1)
	t.ok(str(p.st) == Phase.GREEN, "min_s runs from the first grant: at 4.5 s after it the green holds though its queue is gone")
	Phase.advance(p, 8.5, _d(2, [1]), 1)
	t.ok(str(p.st) == Phase.CLEAR, "past min_s from the first grant with no request of its own it clears (gap out)")
	Phase.advance(p, 12.6, _d(2, [1]), 1)
	t.ok(str(p.st) == Phase.CLEAR, "past the planned clear_s the clearance holds while a granted body still holds its path")
	Phase.advance(p, 13.0, _d(2, [1]), 0)
	t.ok(str(p.st) == Phase.GREEN and int(p.i) == 1, "once the granted bodies left the next phase goes green (%s %d)" % [p.st, p.i])
	Phase.advance(p, 20.0, _d(2, [0, 1]), 0)
	t.ok(str(p.st) == Phase.GREEN, "a green with no grant yet holds under its max")
	Phase.advance(p, 23.0, _d(2, [0, 1]), 0)
	t.ok(str(p.st) == Phase.CLEAR and int(p.noGrant) == 1, "a green with no grant by its max gives way (%s, noGrant %d)" % [p.st, int(p.noGrant)])
	Phase.advance(p, 23.1, _d(2, [0, 1]), 0)
	t.ok(str(p.st) == Phase.GREEN and int(p.i) == 0, "nothing granted: the next phase at once")
	Phase.granted(p, "b", "P0")
	Phase.granted(p, "c", "P0")
	Phase.advance(p, 33.0, _d(2, [0, 1]), 2)
	t.ok(str(p.st) == Phase.GREEN, "under max_s from the first grant a green with a queue holds")
	Phase.advance(p, 33.2, _d(2, [0, 1]), 2)
	t.ok(str(p.st) == Phase.CLEAR, "at max_s from the first grant it clears though its queue is not empty (max out)")
	Phase.advance(p, 53.0, _d(2, [0, 1]), 2)
	t.ok(str(p.st) == Phase.CLEAR and int(p.ceilings) == 0, "the clearance holds while bodies hold, under the ceiling")
	Phase.advance(p, 53.3, _d(2, [0, 1]), 2)
	t.ok(str(p.st) == Phase.GREEN and int(p.i) == 1 and int(p.ceilings) == 1, "the safety ceiling fires and is counted (%d)" % int(p.ceilings))
	var s0: Dictionary = p.stats[0]
	t.ok(int(s0.cycles) == 1 and absf(float(s0.cycleMaxS) - 23.1) < 1e-3, "phase 0's cycle is 23.1 s (%s)" % [s0])
	t.ok(absf(float(s0.greenMaxS) - 10.1) < 1e-3, "green used from the green's start: 10.1 s (%.1f)" % float(s0.greenMaxS))
	# rest: no other phase waits, the green rests past its max; the cycle leaves that time out
	Phase.granted(p, "d", "P1")
	Phase.advance(p, 60.0, _d(2, [1]), 1)
	Phase.advance(p, 100.0, _d(2, [1]), 1)
	t.ok(str(p.st) == Phase.GREEN and int(p.i) == 1, "with no other phase waiting a green rests past its max")
	Phase.advance(p, 101.0, _d(2, [0, 1]), 0)
	t.ok(str(p.st) == Phase.CLEAR, "a request of another phase ends the rest")
	Phase.advance(p, 101.5, _d(2, [0]), 0)
	t.ok(str(p.st) == Phase.GREEN and int(p.i) == 0, "phase 0 green")
	print("    phase 0 cycle raw %.1f s, less rest %.1f s" % [float(s0.cycleRawMaxS), float(s0.cycleMaxS)])
	t.ok(float(s0.cycleMaxS) < float(s0.cycleRawMaxS) - 30.0, "the rest is not counted in the cycle (raw %.1f, cycle %.1f)" % [float(s0.cycleRawMaxS), float(s0.cycleMaxS)])


## (attempt 2) A request refused by its own exit queue is carried only in its own green, once.
func test_a_request_is_carried_in_its_own_green() -> void:
	var p: Dictionary = Phase.new(_cfg(2)).plans[0]
	Phase.advance(p, 0.0, _d(2, [0]), 0)
	var q0 := {"path": "P0", "approach": ""}
	var q1 := {"path": "P1", "approach": ""}
	t.ok(Phase.own(p, q0) and not Phase.own(p, q1), "phase 0 green: P0's request is its own, P1's not")
	Phase.carry(p, q1)
	t.ok(not q1.has("carry"), "a request outside its green is not carried")
	Phase.carry(p, q0)
	Phase.carry(p, q0)
	t.ok(bool(q0.get("carry", false)) and int(p.carried) == 1, "a request refused by its exit queue in its green is carried, counted once (%d)" % int(p.carried))


## An empty phase is skipped; a request of a path no phase lists is in the rest phase, after the listed ones.
func test_an_empty_phase_is_skipped() -> void:
	var p: Dictionary = Phase.new(_cfg(3, 6.0, 3.0)).plans[0]
	Phase.advance(p, 0.0, _d(3, [0]), 0)
	Phase.advance(p, 6.0, _d(3, [2]), 0)
	Phase.advance(p, 6.1, _d(3, [2]), 0)
	t.ok(str(p.st) == Phase.GREEN and int(p.i) == 2, "phase 1 with no request is skipped: phase 2 goes green (%s %d)" % [p.st, p.i])
	t.ok(Phase.phase_of(p, "P1") == 1 and Phase.phase_of(p, "Q") == 3, "a listed path reads its phase, another the rest (%d)" % Phase.phase_of(p, "Q"))
	Phase.advance(p, 12.0, _d(3, [3]), 0)
	Phase.advance(p, 12.1, _d(3, [3]), 0)
	t.ok(str(p.st) == Phase.GREEN and int(p.i) == 3, "the rest phase goes green in its turn (%s %d)" % [p.st, p.i])
	Phase.advance(p, 18.0, _d(3, []), 0)
	t.ok(str(p.st) == Phase.GREEN, "a green with nothing waiting anywhere rests")
	Phase.advance(p, 19.0, _d(3, [0]), 0)
	Phase.advance(p, 19.1, _d(3, []), 0)
	t.ok(str(p.st) == Phase.IDLE, "a clearance with nothing waiting goes idle (%s)" % p.st)
	Phase.advance(p, 25.0, _d(3, [1]), 0)
	t.ok(str(p.st) == Phase.GREEN and int(p.i) == 1, "idle, the next request's phase goes green at once (%s %d)" % [p.st, p.i])
