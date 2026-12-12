## The fight part of a mission in play (P2-1169, GAMEPLAY_TRACK.md section 7 "M03 and M04 block"), owned by the world
## adapter (world_adapter.gd). Read only on the world except for the game's own staging of a retry.
##
## Fighter actors: a mission's actors of kind fighter ({id, kind: fighter, fighter: thug | officer | suspect, at}) stand
## in the scene's fighter pool (combat/fighter_pool.gd, the one brain) under their own ids, after the player. A mission
## `seed` resets the pool's brain to that seed at the start and at every retry, so a drill's fight plays the same.
## Facts (facts(), fight_kinds.gd): beaten, dist, stagger and the arrests of the mission fighters, the wanted level and
## a busted outcome (police/wanted_runtime.gd), the player's fighter out, and the civilian_killed crimes since the
## checkpoint (GameEvents crime:report). The events are read from GameEvents once a step (step()).
## Snapshot and restore (the checkpoint's world, beside the adapter's own): the player's fighter health (R-050: a retry
## gives the player the health of the checkpoint, up again from a knockdown or a knockout), every mission fighter's
## pose and health (one beaten at the checkpoint stays out of the retry), and the wanted level with its centre (a retry
## to the start of a fight is level 0 again; one to a lose_wanted checkpoint is the level searching round the centre).
extends RefCounted

const Pool := preload("res://combat/fighter_pool.gd")
const Kinds := preload("res://missions/fight_kinds.gd")
const Moves := preload("res://combat/combat_moves.gd")
const PLAYER := "player"

var tree: SceneTree
var kinds := Kinds.new()
## Actor id -> its data entry ({id, kind: fighter, fighter, at}), in the mission's order.
var data: Dictionary = {}
## Actor ids that stand in the pool now.
var live: Dictionary = {}
var seed_value := -1
var arrested := {}
var civilians_killed := 0
var _seq := 0
var _facts: Dictionary = {}


func _init(t: SceneTree) -> void:
	tree = t


func player_fighter() -> Node:
	var pm := tree.get_first_node_in_group("player_mode")
	var f: Variant = pm.get("fighter") if pm != null else null
	return f if f is Node and is_instance_valid(f) else null


func host() -> Node:
	var f := player_fighter()
	return f.host if f != null else null


func pool() -> Node:
	var h := host()
	var f := player_fighter()
	if h == null or f == null or f.character == null or f.character.get_parent() == null:
		return null
	return Pool.of(h, f.character.get_parent() as Node3D)


func wanted() -> Node:
	return tree.get_first_node_in_group("wanted_runtime")


## Begins a mission: its seed (-1: none) and the event cursor.
func begin(seed_v: int) -> void:
	seed_value = seed_v
	var p := pool()
	if p != null and seed_value >= 0:
		p.reset(seed_value)
	_mark()


## Spawns a fighter actor at its place (pos: world Vector2, heading: compass radians); false when there is no pool.
func spawn(a: Dictionary, pos: Vector2, heading: float) -> bool:
	var p := pool()
	var id := str(a.get("id", ""))
	data[id] = a
	if p == null or not Pool.KINDS.has(str(a.get("fighter", ""))):
		return false
	p.spawn(str(a.fighter), pos.x, pos.y, heading, PLAYER, id)
	live[id] = true
	return true


func body(id: String) -> Node3D:
	var p := pool()
	var a: Variant = p.actors.get(id) if p != null and live.has(id) else null
	if a == null or not is_instance_valid(a) or not is_instance_valid(a.body):
		return null
	return a.body


## state().mission.fight: {facts (beaten, wanted, playerOut, busted, civiliansKilled), away (s), fighters {id: {pos,
## health, phase, state}}, playerHealth, seed}.
func info() -> Dictionary:
	var f := _facts
	var out := {"beaten": (f.get("beaten", {}) as Dictionary).duplicate(), "wanted": int(f.get("wanted", 0)),
		"playerOut": bool(f.get("player_out", false)), "busted": bool(f.get("busted", false)),
		"civiliansKilled": civilians_killed, "arrested": arrested.keys(), "away": kinds.away.duplicate(), "seed": seed_value,
		"fighters": {}, "playerHealth": -1.0}
	var h := host()
	var pf: Object = h.core.fighter(PLAYER) if h != null else null
	if pf != null:
		out.playerHealth = float(pf.health)
	for id: String in data:
		var b := body(id)
		var cf: Object = h.core.fighter(id) if h != null else null
		if b != null and cf != null:
			out.fighters[id] = {"pos": [snappedf(b.global_position.x, 0.01), snappedf(b.global_position.z, 0.01)],
				"health": float(cf.health), "phase": str(cf.phase)}
	return out


func clear() -> void:
	var p := pool()
	for id: String in live:
		if p != null:
			p.despawn(id)
	live.clear()
	data.clear()
	kinds.reset()
	arrested.clear()
	civilians_killed = 0
	_facts = {}


# ---- each step ----------------------------------------------------------------------------------------------------

## One step: the new events (arrests, civilian_killed), then the facts, then the timed fails.
func step(dt: float, fails: Array, at: Vector3, mode: String) -> void:
	var ev := tree.root.get_node_or_null("GameEvents")
	if ev != null:
		for e: Dictionary in ev.since(_seq):
			_seq = int(e.seq)
			var d: Variant = e.get("data")
			if not (d is Dictionary):
				continue
			var ty := str(e.type)
			if ty == "crime:report" and str(d.get("kind", "")) == "civilian_killed":
				civilians_killed += 1
			elif ty.ends_with(":arrest") and str(d.get("target", "")) != "" and bool(d.get("hold", true)):
				arrested[str(d.target)] = true
	_facts = read_facts(at, mode)
	kinds.step(dt, fails, _facts)


func facts() -> Dictionary:
	return _facts


func read_facts(at: Vector3, mode: String) -> Dictionary:
	var f := {"beaten": {}, "dist": {}, "stagger": {}, "arrested": arrested.duplicate(), "wanted": 0, "player_out": false,
		"busted": false, "civilians_killed": civilians_killed, "mode": mode}
	var p := pool()
	var h := host()
	for id: String in data:
		var a: Variant = p.actors.get(id) if p != null and live.has(id) else null
		if a == null or not is_instance_valid(a):
			f.beaten[id] = live.has(id) # spawned and gone: out of the fight
			continue
		f.beaten[id] = bool(a.beaten())
		var b: Node3D = a.body
		if is_instance_valid(b):
			f.dist[id] = Vector2(b.global_position.x - at.x, b.global_position.z - at.z).length()
		var cf: Object = h.core.fighter(id) if h != null else null
		f.stagger[id] = cf != null and str(cf.phase) == "stagger"
	var pf: Object = h.core.fighter(PLAYER) if h != null else null
	f.player_out = pf != null and str(pf.phase) == "out"
	var w := wanted()
	if w != null:
		f.wanted = int(w.core.level())
		f.busted = str(w.core.outcome().get("kind", "")) == "busted"
	return f


# ---- checkpoints --------------------------------------------------------------------------------------------------

func snapshot() -> Dictionary:
	var s := {"fighters": {}}
	var h := host()
	var pf: Object = h.core.fighter(PLAYER) if h != null else null
	if pf != null:
		s["health"] = float(pf.health)
	for id: String in data:
		var b := body(id)
		var cf: Object = h.core.fighter(id) if h != null else null
		var beaten := bool(_facts.get("beaten", {}).get(id, false)) or (live.has(id) and b == null)
		if b != null and cf != null and not beaten and str(cf.phase) != "out":
			s.fighters[id] = {"x": b.global_position.x, "z": b.global_position.z, "h": float(b.motor.heading),
				"health": float(cf.health)}
		elif not live.has(id):
			s.fighters[id] = {"later": true}
	var w := wanted()
	if w != null:
		s["wanted"] = {"level": int(w.core.level()), "centre": w.core.circle().get("centre", {})}
	s["civilians"] = civilians_killed
	return s


## Back to a snapshot: the player's fighter up with its health, the pool reset (to the mission's seed), each fighter
## that stood respawned at its pose with its health, the wanted level of the snapshot, the timed fails from 0.
func restore(s: Dictionary) -> void:
	var h := host()
	var p := pool()
	if h != null and s.has("health"):
		_player_up(h, float(s.health))
	if p != null:
		for id: String in live:
			p.despawn(id)
		if seed_value >= 0:
			p.reset(seed_value)
	live.clear()
	var fs: Dictionary = s.get("fighters", {})
	for id: String in data:
		var st: Variant = fs.get(id)
		if not (st is Dictionary) or bool(st.get("later", false)) or p == null:
			continue
		var a: Dictionary = data[id]
		p.spawn(str(a.fighter), float(st.x), float(st.z), float(st.h), PLAYER, id)
		live[id] = true
		var cf: Object = h.core.fighter(id)
		if cf != null:
			cf.health = float(st.health)
	var w := wanted()
	if w != null:
		var wv: Dictionary = s.get("wanted", {})
		w.reset()
		if int(wv.get("level", 0)) > 0:
			w.core.restore(int(wv.level), wv.get("centre", {}))
			w._push_hud()
	kinds.reset()
	arrested.clear()
	civilians_killed = int(s.get("civilians", 0))
	_mark()
	_facts = {}


## The player's fighter on its feet with this health (combat('reset')'s staging, the game's own retry).
func _player_up(h: Node, health: float) -> void:
	var f: Object = h.core.fighter(PLAYER)
	if f == null:
		return
	f.health = clampf(health, 1.0, float(f.max_health))
	f.phase = "idle"
	f.phase_left = 0
	f.move = -1
	f.knocked_out = false
	f.hits.clear()
	var pf := player_fighter()
	if pf != null:
		pf.down = false
		if pf.character != null:
			Moves.act(pf.character, "")
			pf.character.health = f.health
			pf.character.health_max = f.max_health


func _mark() -> void:
	var ev := tree.root.get_node_or_null("GameEvents")
	_seq = int(ev.seq) if ev != null else 0
