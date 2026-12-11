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


## The state machine of a two-phase plan (min 5, max 10, clearance 4) step by step.
func test_the_state_machine() -> void:
	var p: Dictionary = Phase.new(_cfg(2)).plans[0]
	t.ok(str(p.st) == Phase.IDLE, "a plan starts idle")
	Phase.advance(p, 0.0, _d(2, [0]), 0)
	t.ok(str(p.st) == Phase.GREEN and int(p.i) == 0, "the first request's phase goes green at once (%s %d)" % [p.st, p.i])
	Phase.advance(p, 3.0, _d(2, [1]), 0)
	t.ok(str(p.st) == Phase.GREEN and int(p.i) == 0, "before min_s a green holds though its own queue is empty")
	Phase.advance(p, 6.0, _d(2, [0, 1]), 1)
	t.ok(str(p.st) == Phase.GREEN, "past min_s a green with a request queued holds")
	Phase.advance(p, 7.0, _d(2, [1]), 1)
	t.ok(str(p.st) == Phase.CLEAR, "past min_s with no request of its own and another waiting it clears (gap out)")
	Phase.advance(p, 9.0, _d(2, [1]), 1)
	t.ok(str(p.st) == Phase.CLEAR, "the clearance holds while a body granted in the green still holds its path")
	Phase.advance(p, 9.5, _d(2, [1]), 0)
	t.ok(str(p.st) == Phase.GREEN and int(p.i) == 1, "once the granted bodies left the next phase goes green (%s %d)" % [p.st, p.i])
	Phase.advance(p, 15.0, _d(2, [0, 1]), 2)
	t.ok(str(p.st) == Phase.GREEN, "under max_s a green with a queue holds")
	Phase.advance(p, 19.5, _d(2, [0, 1]), 2)
	t.ok(str(p.st) == Phase.CLEAR, "at max_s a green clears though its queue is not empty (max out)")
	Phase.advance(p, 23.0, _d(2, [0, 1]), 2)
	t.ok(str(p.st) == Phase.CLEAR, "the clearance runs while bodies hold, under clear_s")
	Phase.advance(p, 23.5, _d(2, [0, 1]), 2)
	t.ok(str(p.st) == Phase.GREEN and int(p.i) == 0, "at clear_s the next phase goes green though a body still holds")
	var s0: Dictionary = p.stats[0]
	t.ok(int(s0.cycles) == 1 and absf(float(s0.cycleMaxS) - 23.5) < 1e-3, "phase 0's cycle is 23.5 s (%s)" % [s0])
	t.ok(absf(float((p.stats[1] as Dictionary).greenMaxS) - 10.0) < 1e-3 and absf(float(s0.greenMaxS) - 7.0) < 1e-3, "green used: 7 s gapped out, 10 s maxed out")
	# rest: no other phase waits, the green rests past its max; the cycle leaves that time out
	Phase.advance(p, 30.0, _d(2, [0]), 0)
	Phase.advance(p, 60.0, _d(2, [0]), 0)
	t.ok(str(p.st) == Phase.GREEN and int(p.i) == 0, "with no other phase waiting a green rests past its max")
	Phase.advance(p, 61.0, _d(2, [0, 1]), 0)
	t.ok(str(p.st) == Phase.CLEAR, "a request of another phase ends the rest")
	Phase.advance(p, 61.5, _d(2, [1]), 0)
	t.ok(str(p.st) == Phase.GREEN and int(p.i) == 1, "phase 1 green")
	var s1: Dictionary = p.stats[1]
	print("    phase 1 cycle raw %.1f s, less rest %.1f s" % [float(s1.cycleRawMaxS), float(s1.cycleMaxS)])
	t.ok(float(s1.cycleRawMaxS) > 40.0 and float(s1.cycleMaxS) < Phase.CYCLE_MAX_S, "the rest is not counted in the cycle (raw %.1f, cycle %.1f)" % [float(s1.cycleRawMaxS), float(s1.cycleMaxS)])
	Phase.advance(p, 62.0, _d(2, []), 0)
	Phase.advance(p, 67.0, _d(2, []), 0)
	t.ok(str(p.st) == Phase.GREEN and int(p.i) == 1, "past min_s with nothing waiting anywhere a green rests (%s)" % p.st)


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
