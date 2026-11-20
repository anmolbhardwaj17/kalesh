## Traffic signals of the streamed city (P2-161; game/data/traffic/signals.json holds them; the seed of the P3
## traffic system). A signal runs its phases on the sim clock (the same phase at the same sim second whenever the
## traffic started), tells a lane follower how far it may still go before its stop line (room()), and owns its signal
## heads: poles of the asset library kind `traffic_signal`, drawn as one MultiMesh per level with a custom data row
## per head (aspect, seconds), which prop_glow.gdshader turns into the lit lens and the countdown. The countdown
## shows the whole seconds left to the group's next change, down to 1, and nothing on amber.
## A child of the traffic node (game/ai/traffic.gd), which steps it on the sim tick and asks room() for every agent on
## an approach. What a vehicle does at a red is its kind's data (kinds.json `red`): most stop behind the line; some
## roll past it while they wait (creep), a few go through when no one else is in the box (jump), the quickest set
## off a second or two before green (early). Events: `traffic:signal` {id, group, aspect} at every change.
extends Node3D

## A group changed its aspect (0 red, 1 amber, 2 green).
signal aspect_changed(id: String, group: String, aspect: int)

const PropLib := preload("res://world/props/prop_library.gd")
const DATA := "res://data/traffic/signals.json"
const HEAD_KIND := "traffic_signal"
const GREEN := 2
const AMBER := 1
const RED := 0
## A vehicle stops with its front this far behind the stop line, metres.
const LINE_GAP_M := 0.5
## On amber a vehicle that would have to brake harder than this goes on, m/s2.
const AMBER_BRAKE := 3.0
## Rolling past the line while waiting: metres a second.
const CREEP_MPS := 0.3

var lanes: RefCounted
var city: Node = null
## id -> {id, groups: {name: {...}}, phases, cycle_s, offset, free: {path id: true}, stop_back, heads: [...], built}
var signals := {}
## approach piece id -> {sig, group}; junction path id -> {sig, group} (the group of the approach it leaves)
var approaches := {}
var paths := {}
var t := 0.0
## {reds: {group key: agents that stopped at a red}, crept, jumped, early, ranRed (must stay 0), changes}
var audit := {"stopped": 0, "crept": 0, "jumped": 0, "early": 0, "ranRed": 0, "changes": 0, "byKind": {}}
var _rng := RandomNumberGenerator.new()
var _acc := 0.0


func setup(lanes_system: RefCounted, world: Node) -> void:
	lanes = lanes_system
	city = world
	var j: Variant = JSON.parse_string(FileAccess.get_file_as_string(DATA))
	var raw: Dictionary = (j as Dictionary).get("signals", {}) if j is Dictionary else {}
	for id: String in raw:
		var d: Dictionary = raw[id]
		var cycle := 0.0
		for ph: Dictionary in d.get("phases", []):
			cycle += float(ph.get("s", 0.0))
		if cycle <= 0.0:
			continue
		var s := {"id": id, "junction": str(d.get("junction", "")), "groups": {}, "phases": d.phases, "cycle_s": cycle,
			"offset": float(d.get("offset_s", 0.0)), "free": {}, "stop_back": float(d.get("stop_back_m", 5.0)),
			"heads": d.get("heads", []), "built": false, "nodes": [], "last": {}}
		for p: Variant in d.get("free", []):
			s.free[str(p)] = true
		for g: String in d.get("groups", {}):
			s.groups[g] = {"aspect": RED, "left": 0.0, "to_green": 0.0, "red": 0, "queue": 0, "near": 0}
			for a: Variant in (d.groups[g] as Dictionary).get("approaches", []):
				approaches[str(a)] = {"sig": id, "group": g}
		signals[id] = s


func reset(seed: int) -> void:
	_rng.seed = seed
	audit = {"stopped": 0, "crept": 0, "jumped": 0, "early": 0, "ranRed": 0, "changes": 0, "byKind": {}}


## One sim tick: the phases (sim clock time), the heads' rows when a second or an aspect changed, heads built once
## their ground is loaded.
func step(dt: float, now: float) -> void:
	t = now
	for id: String in signals:
		var s: Dictionary = signals[id]
		var changed := false
		for g: String in s.groups:
			var st := _state(s, g)
			var cur: Dictionary = s.groups[g]
			if int(cur.aspect) != int(st.aspect):
				changed = true
				audit.changes += 1
				if int(st.aspect) == RED:
					cur.red = int(cur.red) + 1
				_event(id, g, int(st.aspect))
			if ceili(float(st.left)) != ceili(float(cur.left)):
				changed = true
			cur.aspect = st.aspect
			cur.left = st.left
			cur.to_green = st.to_green
		if changed and bool(s.built):
			_show(s)
	_acc += dt
	if _acc >= 1.0:
		_acc = 0.0
		for id: String in signals:
			if not bool(signals[id].built):
				_build(signals[id])
		_paths()


## The aspect of a group now, the seconds until it changes, and the seconds until its next green (0 on green).
func _state(s: Dictionary, group: String) -> Dictionary:
	var phases: Array = s.phases
	var at := fposmod(t + float(s.offset), float(s.cycle_s))
	var k := 0
	var into := at
	while k < phases.size() - 1 and into >= float(phases[k].s):
		into -= float(phases[k].s)
		k += 1
	var left := float(phases[k].s) - into
	var aspect := GREEN if str(phases[k].get("go", "")) == group else AMBER if str(phases[k].get("amber", "")) == group else RED
	# the seconds until the group's next green: this phase's rest plus every phase before its `go`
	var to_green := 0.0
	if aspect != GREEN:
		to_green = left
		for n in range(1, phases.size()):
			var ph: Dictionary = phases[(k + n) % phases.size()]
			if str(ph.get("go", "")) == group:
				break
			to_green += float(ph.s)
	# a red runs on through the phases that are not this group's: its countdown is the time to green
	return {"aspect": aspect, "left": to_green if aspect == RED else left, "to_green": to_green}


## How far agent `a` on piece `p` may still move its front before it must stand (metres, 0: stop now), INF when it
## may go: no signal on this piece, green, a movement that never waits, an amber it cannot stop for, or the agent
## already past the line. `next_id` is the junction path it will take ("" when not chosen yet).
func room(a: Dictionary, p: Dictionary, next_id: String, box_busy: bool, dt: float) -> float:
	var ap: Variant = approaches.get(a.piece)
	if ap == null:
		return INF
	var s: Dictionary = signals[ap.sig]
	if next_id != "" and s.free.has(next_id):
		return INF
	var g: Dictionary = s.groups[ap.group]
	var aspect := int(g.aspect)
	if aspect == GREEN:
		a.erase("red")
		return INF
	var dist := float(p.length) - float(s.stop_back) - (float(a.s) + float(a.hl))
	if dist < -1.5 and not a.has("red"):
		# past the line before the red: clear the box
		return INF
	if aspect == AMBER:
		# a vehicle that cannot stop gently goes on, and stays committed through the red that follows
		var v := float(a.speed)
		if a.get("go") == int(g.red) + 1 or dist < v * v / (2.0 * AMBER_BRAKE):
			a["go"] = int(g.red) + 1
			return INF
		return maxf(0.0, dist - LINE_GAP_M)
	if a.get("go") == int(g.red):
		return INF
	# red: what this driver does at this red is drawn once
	var k: Dictionary = (a.k as Dictionary).get("red", {})
	if not a.has("red") or int((a.red as Dictionary).n) != int(g.red):
		var r := _rng.randf()
		var habit := "jump" if r < float(k.get("jump", 0.0)) else "creep" if r < float(k.get("jump", 0.0)) + float(k.get("creep", 0.0)) else "stop"
		var early := _rng.randf() * float(k.get("early", 0.0)) if _rng.randf() < float(k.get("early_p", 0.0)) else 0.0
		a["red"] = {"n": int(g.red), "habit": habit, "early": early, "creep": 0.0, "counted": false, "over": false, "ran": false}
	var red: Dictionary = a.red
	if bool(red.over):
		return INF
	if float(red.early) > 0.0 and float(g.to_green) <= float(red.early) and dist < 20.0:
		red.over = true
		_tally(a, "early")
		return INF
	if str(red.habit) == "jump" and dist < 30.0 and not box_busy:
		red.over = true
		_tally(a, "jumped")
		return INF
	if float(a.speed) < 0.2 and dist < 30.0 and not bool(red.counted):
		red.counted = true
		_tally(a, "stopped")
	if str(red.habit) == "creep" and float(a.speed) < 0.6 and dist < 1.5:
		# first in the queue: rolls on past the line a little while it waits
		if float(red.creep) == 0.0:
			_tally(a, "crept")
		red.creep = minf(float(k.get("creep_m", 0.0)), float(red.creep) + CREEP_MPS * dt)
	var stop := dist - LINE_GAP_M + float(red.creep)
	if dist < -1.0 - float(red.creep) and not bool(red.ran):
		# a front past the line on a red that is no creeper's roll, no jump and no early start: the check counts it
		red.ran = true
		audit.ranRed += 1
	return maxf(0.0, stop)


## Counts what a vehicle did at a red, in all and by its kind's class (audit.byKind: {class: {stopped, crept, ...}}).
func _tally(a: Dictionary, what: String) -> void:
	audit[what] = int(audit[what]) + 1
	var cls := str((a.k as Dictionary).get("class", a.get("kind", "")))
	if not audit.byKind.has(cls):
		audit.byKind[cls] = {"stopped": 0, "crept": 0, "jumped": 0, "early": 0}
	audit.byKind[cls][what] = int(audit.byKind[cls][what]) + 1


## True when another group of the signal of `piece_id` has an agent in the box, or near its own line with its light
## open (no jumping the red then).
func box_busy(piece_id: String) -> bool:
	var ap: Variant = approaches.get(piece_id)
	if ap == null:
		return false
	var s: Dictionary = signals[ap.sig]
	for g: String in s.groups:
		if g != str(ap.group) and (int(s.groups[g].queue) > 0 or (int(s.groups[g].near) > 0 and int(s.groups[g].aspect) != RED)):
			return true
	return false


## Tells the signals which agents are in the box (on a junction path) and within 18 m of their line this tick
## (traffic.gd calls it with its agents by piece).
func note(by_piece: Dictionary, agents: Array) -> void:
	for id: String in signals:
		for g: String in signals[id].groups:
			signals[id].groups[g].queue = 0
			signals[id].groups[g].near = 0
	for pid: String in by_piece:
		var e: Variant = paths.get(pid)
		if e != null:
			var g: Dictionary = signals[e.sig].groups[e.group]
			g.queue = int(g.queue) + (by_piece[pid] as Array).size()
			continue
		e = approaches.get(pid)
		if e != null:
			var len := float(lanes.piece(pid).get("length", 0.0))
			for i: int in by_piece[pid]:
				if len - float(agents[i].s) < 18.0:
					signals[e.sig].groups[e.group].near = int(signals[e.sig].groups[e.group].near) + 1


## The junction paths of each approach, once their tile is loaded (path id -> the approach's signal and group).
func _paths() -> void:
	for aid: String in approaches:
		var p: Dictionary = lanes.piece(aid)
		if p.is_empty():
			continue
		for n: Variant in p.next:
			if not paths.has(str(n)):
				paths[str(n)] = approaches[aid]


## The approach pieces of a group.
func approaches_of(sig_id: String, group: String) -> PackedStringArray:
	var out := PackedStringArray()
	for aid: String in approaches:
		if str(approaches[aid].sig) == sig_id and str(approaches[aid].group) == group:
			out.append(aid)
	return out


func info() -> Dictionary:
	var list := []
	for id: String in signals:
		var s: Dictionary = signals[id]
		var groups := {}
		for g: String in s.groups:
			var st: Dictionary = s.groups[g]
			groups[g] = {"aspect": ["red", "amber", "green"][int(st.aspect)], "left": float(st.left), "shows": _shown(st), "reds": int(st.red)}
		list.append({"id": id, "junction": s.junction, "cycleS": s.cycle_s, "built": s.built, "groups": groups, "heads": s.last})
	return {"t": t, "signals": list, "audit": audit}


func _event(id: String, group: String, aspect: int) -> void:
	var ev := get_node_or_null("/root/GameEvents") if is_inside_tree() else null
	if ev != null:
		ev.emit_event("traffic:signal", {"id": id, "group": group, "aspect": ["red", "amber", "green"][aspect]})
	aspect_changed.emit(id, group, aspect)


## The number a head shows for a group's state: the whole seconds left, at least 1; 0 (blank) on amber.
static func _shown(st: Dictionary) -> int:
	return 0 if int(st.aspect) == AMBER else clampi(ceili(float(st.left)), 1, 99)


## Builds the heads of a signal once the ground under each is loaded: one MultiMesh per level of the library kind
## with a custom data row per head, and a static body per pole.
func _build(s: Dictionary) -> void:
	var heads: Array = s.heads
	if heads.is_empty() or city == null or not city.has_method("ground_at"):
		s.built = heads.is_empty()
		return
	var k := PropLib.kind(HEAD_KIND)
	if k.is_empty():
		return
	var off: Array = city.index.raw.get("offset", [0.0, 0.0])
	var xfs: Array[Transform3D] = []
	for h: Dictionary in heads:
		var x := float(h.at_km[0]) * 1000.0 + float(off[0])
		var z := -(float(h.at_km[1]) * 1000.0) + float(off[1])
		var g: Dictionary = city.ground_at(x, z)
		if not bool(g.hit):
			return
		# compass bearing the lenses face (0 north, 90 east): the kind's lenses face -Z, so yaw about +Y is minus it
		xfs.append(Transform3D(Basis(Vector3.UP, -deg_to_rad(float(h.get("yaw", 0.0)))), Vector3(x, float(g.y), z)))
	var lods: Array = k.lods
	var ends: Array = k.lod_m
	for lod in lods.size():
		var mm := MultiMesh.new()
		mm.transform_format = MultiMesh.TRANSFORM_3D
		mm.use_custom_data = true
		mm.mesh = lods[lod]
		mm.instance_count = xfs.size()
		for i in xfs.size():
			mm.set_instance_transform(i, xfs[i])
			mm.set_instance_custom_data(i, Color(0, 0, 0, 1))
		var mmi := MultiMeshInstance3D.new()
		mmi.name = "signal_%s_lod%d" % [s.id, lod]
		mmi.multimesh = mm
		mmi.visibility_range_begin = 0.0 if lod == 0 else float(ends[lod - 1])
		mmi.visibility_range_end = float(ends[lod])
		mmi.visibility_range_begin_margin = 0.0 if lod == 0 else 2.0
		mmi.visibility_range_end_margin = 2.0
		var cast: bool = (k.shadow as Array)[lod] if lod < (k.shadow as Array).size() else false
		mmi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if cast else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(mmi)
		(s.nodes as Array).append(mmi)
	if k.shape != null:
		for i in xfs.size():
			var body := StaticBody3D.new()
			body.name = "signal_body_%s_%d" % [s.id, i]
			body.collision_layer = 1
			body.collision_mask = 0
			var cs := CollisionShape3D.new()
			cs.shape = k.shape
			cs.transform = k.shape_xf
			body.add_child(cs)
			add_child(body)
			body.global_transform = xfs[i]
	s.built = true
	s["xfs"] = xfs
	_show(s)


## Writes each head's row: (aspect, seconds, 0, 1).
func _show(s: Dictionary) -> void:
	var heads: Array = s.heads
	var last := {}
	for i in heads.size():
		var st: Dictionary = s.groups.get(str(heads[i].get("group", "")), {})
		if st.is_empty():
			continue
		var row := Color(float(st.aspect), float(_shown(st)), 0.0, 1.0)
		for n: MultiMeshInstance3D in s.nodes:
			n.multimesh.set_instance_custom_data(i, row)
		last[str(heads[i].get("id", i))] = {"aspect": ["red", "amber", "green"][int(st.aspect)], "shows": _shown(st)}
	s.last = last
