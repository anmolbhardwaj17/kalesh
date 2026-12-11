## The enemy fighters in play (P2-1163, game/combat/fighter_pool.gd, fighter_actor.gd, the brain's suspect and the
## split event file fighter_events.gd): the suspect flees on sight at its flight speed and fights once cornered (its
## target close for suspect.cornerS, or the caller's corner()); in the pool a fleeing suspect runs the footpath graph
## away from the player, across a join onto the next path, counting the metres; the pool's thugs face, approach and
## attack the player with at most 2 attacking in a tick while the scripted player (game/debug/fight_pilot.gd) presses
## its keys; the host strikes only a fighter's own target. Bodies are not stepped: the test moves each by the velocity
## combat asks of its foot motor (on_foot.gd fight_hold).
extends RefCounted

const Core := preload("res://combat/combat_core.gd")
const Brain := preload("res://combat/fighter_brain.gd")
const PlayerMode := preload("res://characters/player_mode.gd")
const Pool := preload("res://combat/fighter_pool.gd")
const Paths := preload("res://ai/people_paths.gd")
const Pilot := preload("res://debug/fight_pilot.gd")
const DT := 1.0 / 60.0

var t
var tree: SceneTree
var _world: Node3D
var _pm: Node
var _pool: Node


func _brain() -> Brain:
	var c := Core.new(Core.load_rules(), 3)
	c.add_fighter("player", "player")
	var b := Brain.new(c, 3)
	b.place("player", 0.0, 0.0)
	return b


func _bstep(b: Brain) -> void:
	b.core.tick()
	b.tick()
	for id: String in b.minds:
		b.pos[id] = (b.pos[id] as Vector2) + b.steer(id) * DT


func test_suspect_flees_on_sight_and_fights_when_cornered() -> void:
	var b := _brain()
	b.add("s", "suspect", "player")
	b.place("s", 0.0, -6.0)
	for i in 30:
		_bstep(b)
	var st := b.state("s")
	t.ok(st.state == "flee" and bool(st.flees), "the suspect flees on sight (%s)" % st.state)
	var v := b.steer("s")
	t.near(v.length(), float(b.data.speeds.flee), 0.01, "it runs at the flight speed")
	t.ok(v.y < -4.0, "away from the player, north (%s)" % v)
	# the player closes in and stays within cornerM: the suspect turns and fights
	b.pos["s"] = Vector2(0.0, -1.2)
	var fought := false
	for i in 120:
		b.core.tick()
		b.tick()
		b.pos["s"] = Vector2(0.0, -1.2)
		if b.mind("s").state in ["approach", "circle", "attack"]:
			fought = true
			break
	t.ok(fought and not bool(b.mind("s").flees), "cornered within %.1f m it fights (%s)" % [float(b.data.suspect.cornerM), b.mind("s").state])


func test_corner_call_turns_the_suspect() -> void:
	var b := _brain()
	b.add("s", "suspect", "player")
	b.place("s", 0.0, -10.0)
	for i in 20:
		_bstep(b)
	t.ok(b.mind("s").state == "flee", "fleeing at 10 m")
	b.corner("s")
	_bstep(b)
	t.ok(not bool(b.mind("s").flees) and b.mind("s").state == "alert", "corner() turns it to fight (%s)" % b.mind("s").state)


func test_suspect_gives_up_beyond_lose_distance() -> void:
	var b := _brain()
	b.add("s", "suspect", "player")
	b.place("s", 0.0, -20.0)
	_bstep(b)
	b.pos["s"] = Vector2(0.0, -90.0)
	_bstep(b)
	t.ok(b.mind("s").state == "idle", "beyond loseM it stops running (%s)" % b.mind("s").state)


# ---- the pool in a scene ---------------------------------------------------------------------------------------

func _setup() -> void:
	_world = Node3D.new()
	tree.root.add_child(_world)
	_pm = PlayerMode.new()
	_world.add_child(_pm)
	_pm.lead = "bittu"
	_pm.setup(_world, null, null, _world)
	_pm.character.global_position = Vector3.ZERO
	_pm.character.motor.heading = 0.0
	_pm.character.view_yaw = 0.0
	_pm.foot_camera.snap_behind(0.0)
	_pool = Pool.of(_pm.fighter.host, _world)


func _teardown() -> void:
	for a in Pilot.KEYS:
		Input.action_release(a)
	tree.root.remove_child(_world)
	_world.free()


## One tick: the host (the pool thinks in it), the pilot when there is one, then every fighting body moves by the
## velocity combat asks of its foot motor and turns to its face; the camera reads the look stick.
func _tick(pilot: Node = null) -> void:
	var ch: CharacterBody3D = _pm.character
	_pm.fighter.steer(ch)
	var v: Vector3 = ch.fight_hold.get("v", Vector3.ZERO)
	ch.global_position += v * DT
	_pm.fighter.host.step(DT)
	if pilot != null:
		pilot.step(DT)
	_pm.foot_camera._read_look(DT)
	ch.view_yaw = _pm.foot_camera.yaw
	for id: String in _pool.actors:
		var b: CharacterBody3D = _pool.actors[id].body
		var hold: Dictionary = b.fight_hold
		b.global_position += (hold.get("v", Vector3.ZERO) as Vector3) * DT
		b.motor.heading = float(hold.get("face", b.motor.heading))


func test_suspect_runs_the_footpath_graph_away() -> void:
	_setup()
	# two strips joined end to start: east 40 m, then a turn north 60 m
	var g := Paths.new()
	g.add_path("a", PackedVector3Array([Vector3(0, 0, 0), Vector3(40, 0, 0)]), 1.1)
	g.add_path("b", PackedVector3Array([Vector3(40.5, 0, -0.5), Vector3(40.5, 0, -60)]), 1.1)
	g.link(1.5)
	_pool.graph = g
	_pool.path_names.assign(["t:a", "t:b"])
	var id: String = _pool.spawn("suspect", 6.0, 0.0, PI * 0.5)
	for i in 900:
		_tick()
		var r: Dictionary = _pool.routes.get(id, {})
		if not r.is_empty() and float(r.metres) >= 70.0:
			break
	var r: Dictionary = _pool.routes.get(id, {})
	t.ok(not r.is_empty(), "the flight runs on the graph")
	t.ok((r.get("paths", []) as Array) == ["t:a", "t:b"], "east along a, then across the join onto b (%s)" % [r.get("paths")])
	t.ok(float(r.get("metres", 0.0)) >= 70.0, "it covers 70 m of footpath (%.1f m)" % float(r.get("metres", 0.0)))
	var at: Vector3 = _pool.actors[id].body.global_position
	t.ok(absf(at.x - 40.5) < 1.2 and at.z < -20.0, "it ran up path b (%.1f, %.1f)" % [at.x, at.z])
	var ticks := int(r.get("ticks", 0))
	t.less(float(ticks) / 60.0, 70.0 / 5.0 + 2.0, "70 m in %.1f s" % (float(ticks) / 60.0))
	_teardown()


func test_three_thugs_never_more_than_two_attack_and_strike_only_the_player() -> void:
	_setup()
	_pool.reset(5)
	for i in 3:
		var a := -0.7 + 0.7 * i
		_pool.spawn("thug", sin(a) * 6.0, -cos(a) * 6.0, a + PI)
	var pilot: Node = Pilot.new()
	pilot.setup(_pm.fighter.host, _pool, _pm, "full", 60.0)
	var faced := 0
	var looked := 0
	for i in 3600:
		_tick(pilot)
		if pilot.result != "":
			break
		for id: String in _pool.actors:
			var m: Object = _pool.brain.mind(id)
			if m.state in ["circle", "attack"]:
				looked += 1
				var b: Node3D = _pool.actors[id].body
				var to: Vector3 = _pm.character.global_position - b.global_position
				if absf(wrapf(atan2(to.x, -to.z) - float(b.motor.heading), -PI, PI)) < 0.35:
					faced += 1
	var host: Node = _pm.fighter.host
	t.ok(int(_pool.max_attackers) <= 2, "never more than 2 attack in a tick (max %d)" % _pool.max_attackers)
	t.ok(int(_pool.max_attackers) >= 1, "they attack")
	var on_player := 0
	var on_ally := 0
	for ev: Dictionary in host.core.events:
		if ev.type == "combat:hit":
			if str(ev.data.id) == "player":
				on_player += 1
			elif str(ev.data.by) != "player":
				on_ally += 1
	t.ok(on_player > 0, "the thugs land hits on the player (%d)" % on_player)
	t.ok(on_ally == 0, "no thug hits another (%d)" % on_ally)
	t.ok(looked > 0 and float(faced) / float(looked) > 0.8, "circling and attacking, they face the player (%d of %d ticks)" % [faced, looked])
	t.ok(pilot.result != "", "the fight ends within 60 s (%s, %s)" % [pilot.result, pilot.info()])
	pilot.stop()
	_teardown()


## One fight of the scripted player against three thugs 6 m off (seed, style): {result, health, ticks, stats}.
func _fight(seed_value: int, style: String) -> Dictionary:
	_setup()
	_pool.reset(seed_value)
	for i in 3:
		var a := -0.7 + 0.7 * i
		_pool.spawn("thug", sin(a) * 6.0, -cos(a) * 6.0, a + PI)
	var pilot: Node = Pilot.new()
	pilot.setup(_pm.fighter.host, _pool, _pm, style, 60.0)
	for i in 3700:
		_tick(pilot)
		if pilot.result != "":
			break
	var out := {"result": pilot.result, "health": float(_pm.fighter.host.core.fighter("player").health),
		"ticks": pilot.info().ticks, "stats": pilot.info().stats, "max": _pool.max_attackers}
	pilot.stop()
	_teardown()
	return out


func test_pacing_full_pilot_wins_and_noblock_loses() -> void:
	for seed_value: int in [1, 2, 3]:
		var r := _fight(seed_value, "full")
		t.ok(r.result == "won" and float(r.health) > 40.0, "seed %d: block and dodge win with over 40 health (%s)" % [seed_value, r])
	var n := _fight(1, "noblock")
	t.ok(n.result == "lost", "never blocking loses (%s)" % n)
