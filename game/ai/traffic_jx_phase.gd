## (P2-1156, harness/design/TRAFFIC_FOUNDATION.md 3.5) Signal phases of a saturated junction cluster on the space
## ledger (traffic_junction.gd serve asks it in its grant loop). A plan (ring.json junction.phases, keyed by a name)
## groups the cluster's movements (by the first path a request asks for) into phases: each a set of movements whose
## needs share no space by the apart rule bands (the made site's pair table of test_traffic_frame_cluster.gd) or that
## follow on one exit. One phase is green at a time: (attempt 2) its min_s and max_s run from its first grant (a green
## whose movements are still refused by the bodies of the last phase loses none of its time; with no grant by max_s it
## gives way), it holds from min_s out to max_s while it still has a request queued (a platoon asks before its line,
## so a moving platoon is a queued request) and another phase waits, then a clearance until every body granted in it
## has left its paths (Junction held; clear_cap_s is a safety ceiling that prints when it fires, clear_s the clearance
## the cycle budget plans for), then the next phase with a request waiting (an empty phase is skipped; nothing
## waiting: idle, the next request's phase goes green at once). With no other phase waiting a green rests (that time
## is not a cycle's). Inside a green the phase's requests are granted by the ledger's own checks; a request of another
## movement waits with the refusal 'phase'. A request refused by its own exit queue in its green is carried: it keeps
## its turn and is granted as soon as the ledger grants it whatever phase is green, but in another phase's green it
## holds nothing by order (traffic_junction.gd serve, `loose`).
## The safety rule: a phase only narrows which requests may be granted, it never grants what the ledger refuses. A
## request whose approach lies inside the cluster's box (a lane after one of its paths) is never held by a phase: it
## clears the box. A path no phase lists is in one more phase after the listed ones (the rest). Keeps no route metre.
extends RefCounted

const GREEN := "green"
const CLEAR := "clear"
const IDLE := "idle"
## The clearance's safety ceiling when the config names none (clear_cap_s), s.
const CLEAR_CAP_S := 20.0
## The longest cycle a plan may have (every phase at its max_s plus clear_s), s.
const CYCLE_MAX_S := 30.0

## [plan]: {name, min_s, clear_s, max ([s] per phase, the rest last), names, of (path -> phase index), first (a listed
## path: the cluster is J.cluster(first)), n (phases with the rest), st, i (the green or last green phase), t0 (when st
## began), last (the last step's time), granted ({owner: true} in this green), start ([t] per phase: its last green's
## start, -1 none), rest (s of rest and idle since each phase's start), stats [per phase {greens, greenS, greenMaxS,
## grants, cycles, cycleSumS, cycleMaxS, cycleRawMaxS}], clears, clearMaxS}.
var plans: Array = []


## The plans of config `cfg` (ring.json junction.phases: name -> {min_s, clear_s, phases: [{name, max_s, paths}]}); a
## config with problems() makes no plans.
func _init(cfg: Variant = {}) -> void:
	if not (cfg is Dictionary) or not problems(cfg).is_empty():
		return
	for name: String in cfg:
		var c: Dictionary = cfg[name]
		var of := {}
		var mx: Array = []
		var names: Array = []
		var first := ""
		for i in (c.phases as Array).size():
			var ph: Dictionary = c.phases[i]
			mx.append(float(ph.max_s))
			names.append(str(ph.get("name", "p%d" % i)))
			for pid: String in ph.paths:
				of[pid] = i
				if first == "":
					first = pid
		mx.append((mx.max() as float))
		names.append("rest")
		var st: Array = []
		for _i in mx.size():
			st.append({"greens": 0, "greenS": 0.0, "greenMaxS": 0.0, "grants": 0, "cycles": 0, "cycleSumS": 0.0, "cycleMaxS": 0.0, "cycleRawMaxS": 0.0, "toFirstS": 0.0, "firsts": 0})
		var start: Array = []
		start.resize(mx.size())
		start.fill(-1.0)
		var rest: Array = []
		rest.resize(mx.size())
		rest.fill(0.0)
		plans.append({"name": name, "min_s": float(c.min_s), "clear_s": float(c.clear_s), "cap_s": float(c.get("clear_cap_s", CLEAR_CAP_S)),
			"max": mx, "names": names, "of": of, "first": first, "n": mx.size(), "st": IDLE, "i": mx.size() - 1, "t0": 0.0, "tg": -1.0,
			"last": -INF, "granted": {}, "start": start, "rest": rest, "stats": st, "clears": 0, "clearMaxS": 0.0, "ceilings": 0,
			"noGrant": 0, "carried": 0})


## What is wrong with a phases config (pure; [] when it is whole): every plan has min_s over 0, clear_s 0 or more and
## at least one phase; every phase a max_s of min_s or more and paths (strings, each in one phase of the plan only); the
## longest cycle (every phase at its max_s plus clear_s) under CYCLE_MAX_S.
static func problems(cfg: Variant) -> Array[String]:
	var out: Array[String] = []
	if not (cfg is Dictionary):
		return ["junction.phases is not an object"]
	for name: String in cfg:
		var c: Variant = cfg[name]
		if not (c is Dictionary):
			out.append("phases %s is not an object" % name)
			continue
		if not _num(c.get("min_s")) or float(c.min_s) <= 0.0:
			out.append("phases %s: min_s is not a number over 0" % name)
			continue
		if not _num(c.get("clear_s")) or float(c.clear_s) < 0.0:
			out.append("phases %s: clear_s is not a number 0 or more" % name)
			continue
		if c.has("clear_cap_s") and (not _num(c.clear_cap_s) or float(c.clear_cap_s) < float(c.clear_s)):
			out.append("phases %s: clear_cap_s is not a number of clear_s or more" % name)
			continue
		if not (c.get("phases") is Array) or (c.phases as Array).is_empty():
			out.append("phases %s: no phases" % name)
			continue
		var seen := {}
		var cycle := 0.0
		for i in (c.phases as Array).size():
			var ph: Variant = c.phases[i]
			if not (ph is Dictionary) or not _num(ph.get("max_s")) or float(ph.max_s) < float(c.min_s):
				out.append("phases %s phase %d: max_s is not a number of min_s or more" % [name, i])
				continue
			cycle += float(ph.max_s) + float(c.clear_s)
			if not (ph.get("paths") is Array) or (ph.paths as Array).is_empty():
				out.append("phases %s phase %d: no paths" % [name, i])
				continue
			for pid: Variant in ph.paths:
				if not (pid is String) or str(pid) == "":
					out.append("phases %s phase %d: a path is not a string" % [name, i])
				elif seen.has(pid):
					out.append("phases %s: path %s is in phases %d and %d" % [name, pid, int(seen[pid]), i])
				else:
					seen[pid] = i
		if cycle >= CYCLE_MAX_S:
			out.append("phases %s: the longest cycle %.1f s is not under %.0f s" % [name, cycle, CYCLE_MAX_S])
	return out


static func _num(v: Variant) -> bool:
	return v is float or v is int


## The longest cycle of plan p (every phase at its max plus the clearance; the rest phase not counted), s.
static func cycle_of(p: Dictionary) -> float:
	var s := 0.0
	for i in int(p.n) - 1:
		s += float(p.max[i]) + float(p.clear_s)
	return s


## The phase index of a request for path `pid` in plan p (the rest for a path no phase lists).
static func phase_of(p: Dictionary, pid: String) -> int:
	return int(p.of.get(pid, int(p.n) - 1))


## Steps every plan whose cluster has a request or a reservation at time `now` (J the junction, by_cl cluster ->
## [owner] of its waiting requests): cluster -> plan, for the plans in force this serve.
func step(J: RefCounted, now: float, by_cl: Dictionary) -> Dictionary:
	var out := {}
	for p: Dictionary in plans:
		var c: String = J.cluster(str(p.first))
		var demand: Array = []
		demand.resize(int(p.n))
		demand.fill(0)
		for o: Variant in by_cl.get(c, []):
			var q: Dictionary = J.reqs[o]
			# (a carried request goes whatever phase is green: it calls for no green)
			if not inside(J, c, str(q.approach)) and not bool(q.get("carry", false)):
				demand[phase_of(p, str(q.path))] += 1
		var left := 0
		for o: Variant in p.granted:
			if J.held.has(o):
				left += 1
		advance(p, now, demand, left)
		out[c] = p
	return out


## The state machine of plan p at time `now` (pure): demand [requests waiting per phase], left (bodies granted in the
## current green still holding their paths).
static func advance(p: Dictionary, now: float, demand: Array, left: int) -> void:
	var dt := maxf(0.0, now - float(p.last)) if float(p.last) > -INF else 0.0
	p.last = now
	var i := int(p.i)
	var others := false
	for k in demand.size():
		others = others or (k != i and int(demand[k]) > 0)
	match str(p.st):
		IDLE:
			_rest(p, dt)
			var nx := next_of(p, demand)
			if nx >= 0:
				_green(p, nx, now)
		GREEN:
			# (attempt 2) the timers run from the first grant; before it the green gives way once it has had max_s, or at
			# once when its own queue is gone, while another phase waits
			if float(p.tg) < 0.0:
				if others and (int(demand[i]) == 0 or now - float(p.t0) >= float(p.max[i])):
					p.noGrant = int(p.noGrant) + 1
					_clear(p, now)
				elif not others and now - float(p.t0) > float(p.max[i]):
					_rest(p, dt)
				return
			var el := now - float(p.tg)
			if el < float(p.min_s):
				return
			if not others:
				# resting: no other phase waits (time past the max is no cycle's)
				if el > float(p.max[i]):
					_rest(p, minf(dt, el - float(p.max[i])))
				return
			if int(demand[i]) == 0 or el >= float(p.max[i]):
				_clear(p, now)
		CLEAR:
			# (attempt 2) until every body granted in the green has left its paths; the ceiling is safety only
			var fired := left > 0 and now - float(p.t0) >= float(p.cap_s)
			if fired:
				p.ceilings = int(p.ceilings) + 1
				print("traffic phases %s: the clearance of %s reached its ceiling %.1f s with %d bodies still on their paths" % [p.name, p.names[i], float(p.cap_s), left])
			if left == 0 or fired:
				var c_s := now - float(p.t0)
				p.clearMaxS = maxf(float(p.clearMaxS), c_s)
				var nx := next_of(p, demand)
				if nx < 0:
					p.st = IDLE
					p.t0 = now
				else:
					_green(p, nx, now)


## The next phase after the current one (cyclic, the current last) with a request waiting; -1 when none.
static func next_of(p: Dictionary, demand: Array) -> int:
	var n := int(p.n)
	for d in range(1, n + 1):
		var k := (int(p.i) + d) % n
		if int(demand[k]) > 0:
			return k
	return -1


static func _rest(p: Dictionary, dt: float) -> void:
	for k in int(p.n):
		p.rest[k] = float(p.rest[k]) + dt


## Phase k goes green at `now`: the cycle since its last green (less the rest in between) counted.
static func _green(p: Dictionary, k: int, now: float) -> void:
	var s: Dictionary = p.stats[k]
	if float(p.start[k]) >= 0.0:
		var raw := now - float(p.start[k])
		var cyc := raw - float(p.rest[k])
		s.cycles = int(s.cycles) + 1
		s.cycleSumS = float(s.cycleSumS) + cyc
		s.cycleMaxS = maxf(float(s.cycleMaxS), cyc)
		s.cycleRawMaxS = maxf(float(s.cycleRawMaxS), raw)
	p.start[k] = now
	p.rest[k] = 0.0
	p.st = GREEN
	p.i = k
	p.t0 = now
	p.tg = -1.0
	p.granted = {}
	s.greens = int(s.greens) + 1


static func _clear(p: Dictionary, now: float) -> void:
	var s: Dictionary = p.stats[int(p.i)]
	var used := now - float(p.t0)
	s.greenS = float(s.greenS) + used
	s.greenMaxS = maxf(float(s.greenMaxS), used)
	p.st = CLEAR
	p.t0 = now
	p.clears = int(p.clears) + 1


## True when a request of cluster c from approach lane `approach` comes from inside the box: the lane follows one of
## the cluster's paths, straight or over lanes (at most BACK_N, together shorter than J.ROOM_M: the frame stubs
## f:s1578.x + f:s1579.x), so a body there clears the box whatever the phase.
static func inside(J: RefCounted, c: String, approach: String) -> bool:
	if approach == "":
		return false
	var todo: Array = [[approach, 0.0, 0]]
	while not todo.is_empty():
		var x: Array = todo.pop_back()
		var X: Dictionary = J.lanes.piece(str(x[0]))
		var m := float(x[1]) + float(X.get("length", 0.0))
		for bk: String in X.get("back", []):
			var B: Dictionary = J.lanes.piece(bk)
			if J.is_path(B):
				if J.cluster(bk) == c:
					return true
			elif m < float(J.ROOM_M) and int(x[2]) + 1 < int(J.BACK_N):
				todo.append([bk, m, int(x[2]) + 1])
	return false


## True when request q (of cluster c) may be granted under plan p now: its phase is green, or it clears the box, or
## it was carried (refused by its own exit queue in its green; loose() then says it holds nothing by order).
static func allows(J: RefCounted, p: Dictionary, c: String, q: Dictionary) -> bool:
	if inside(J, c, str(q.approach)) or bool(q.get("carry", false)):
		return true
	return own(p, q)


## True when request q's own phase is green in plan p.
static func own(p: Dictionary, q: Dictionary) -> bool:
	return str(p.st) == GREEN and phase_of(p, str(q.path)) == int(p.i)


## (attempt 2) True when request q goes outside its phase's green as a carried request: refused, it holds nothing by
## order there (it never stands in the green's way).
static func loose(J: RefCounted, p: Dictionary, c: String, q: Dictionary) -> bool:
	return bool(q.get("carry", false)) and not own(p, q) and not inside(J, c, str(q.approach))


## (attempt 2) Request q was refused by its own exit queue: in its own green it is carried (it keeps its turn).
static func carry(p: Dictionary, q: Dictionary) -> void:
	if own(p, q) and not bool(q.get("carry", false)):
		q["carry"] = true
		p.carried = int(p.carried) + 1


## What a held request waits on (its `by`): the plan, the phase green or clearing.
static func label(p: Dictionary) -> String:
	return "%s %s %s" % [p.name, p.names[int(p.i)], p.st]


## A grant of owner o made under plan p (counted on the green phase; a body clearing the box is counted where its
## path's phase is).
static func granted(p: Dictionary, o: Variant, pid: String) -> void:
	var k := phase_of(p, pid)
	if str(p.st) == GREEN and k == int(p.i):
		p.granted[o] = true
		# (attempt 2) the green's timers start at its first grant
		if float(p.tg) < 0.0:
			p.tg = float(p.last)
			var s0: Dictionary = p.stats[k]
			s0.toFirstS = float(s0.toFirstS) + float(p.tg) - float(p.t0)
			s0.firsts = int(s0.firsts) + 1
	(p.stats[k] as Dictionary).grants = int((p.stats[k] as Dictionary).grants) + 1


## Per plan and phase (the debug hook traffic('junctions') phases): {plan, phase, name, state (green, clear or idle when
## it is the plan's current phase, else red), maxS, greens, greenUsedS (mean), greenMaxS, grants, grantsPerGreen,
## cycles, cycleMeanS, cycleMaxS (less rest), cycleRawMaxS, cycleCapS (every phase at its max plus the clearance),
## clearMaxS}. Phases never green and with no grant are left out.
func summary() -> Array:
	var out := []
	for p: Dictionary in plans:
		for k in int(p.n):
			var s: Dictionary = p.stats[k]
			if int(s.greens) == 0 and int(s.grants) == 0:
				continue
			var g := maxi(1, int(s.greens))
			out.append({"plan": p.name, "phase": k, "name": p.names[k], "state": str(p.st) if k == int(p.i) else "red", "maxS": p.max[k],
				"greens": s.greens, "greenUsedS": snappedf(float(s.greenS) / g, 0.1), "greenMaxS": snappedf(float(s.greenMaxS), 0.1),
				"grants": s.grants, "grantsPerGreen": snappedf(float(s.grants) / g, 0.1), "cycles": s.cycles,
				"cycleMeanS": snappedf(float(s.cycleSumS) / maxi(1, int(s.cycles)), 0.1), "cycleMaxS": snappedf(float(s.cycleMaxS), 0.1),
				"cycleRawMaxS": snappedf(float(s.cycleRawMaxS), 0.1), "cycleCapS": snappedf(cycle_of(p), 0.1), "clearMaxS": snappedf(float(p.clearMaxS), 0.1),
				"toFirstS": snappedf(float(s.toFirstS) / maxi(1, int(s.firsts)), 0.1), "ceilings": p.ceilings, "noGrant": p.noGrant, "carried": p.carried})
	return out
