## The enemy fighters' part of the hook combat(cmd, opts) (P2-1163, docs/GAME_HOOKS.md "Enemy fighters"): staging and
## reading the pool of combat/fighter_pool.gd in any scene with a PlayerMode (the city, the course). Staging only: a
## spawn puts fighters down, the player is never moved here (foot('stage') does that) and fights with the keys or the
## scripted player of combat('pilot') (game/debug/fight_pilot.gd), which presses them.
##   spawn {kind: thug|officer|suspect, n: 1, place, distM: 6, spreadDeg: 80, seed, wanted, target: 'player', headingDeg (P2-1166: a set facing, compass degrees)}
##                    n fighters of kind. place: [x, z] (world metres) or {path: '<zone>:<path id>', s, lat} (a footpath
##                    of game/data/people/zones.json); without it they stand distM in front of the player, spread over
##                    spreadDeg; each next one at place stands 1.5 m further along. seed starts a new brain (the same
##                    seed, the same fight; every fighter of the pool goes). wanted sets the brain's wanted level (the
##                    officer's hostility). Answers {ids, pos, seed, zone (the no-combat zone there, "" none)}
##   fighters         the pool: {seed, ticks, maxAttackers, attackHist, thinkUs, thinkUsMean, watch, routes {id: {metres,
##                    ticks, at100, paths}}, fighters {id: core and brain state, pos, heading, speed, anim, beaten},
##                    player {health, phase}, pilot, stepUs}
##   pilot {style: full|noblock|chase|off, limitS: 60, target}   the scripted player (off stops it)
##   watch {on, reset}   the per tick body checks (inside the world, feet under the ground)
##   where {path, s, lat}   a footpath point: {x, z, heading (compass radians along the path), zone, length}
##   camwatch {on, reset}   the fight camera watch (P2-1164, fight_cam_watch.gd): per tick the player and the locked
##                    enemy in the frame, the camera inside geometry, the brackets on the lock, the pull back by tick
##   reset            every fighter away, the pilot stopped, the player's fighter back to full health and on its feet
extends Node

const Pool := preload("res://combat/fighter_pool.gd")
const Pilot := preload("res://debug/fight_pilot.gd")
const CamWatch := preload("res://debug/fight_cam_watch.gd")
const Moves := preload("res://combat/combat_moves.gd")

var pilot: Node = null
var camwatch: Node = null


func hook(cmd: String, fp: Node, c: CharacterBody3D, o: Dictionary) -> Dictionary:
	var pm: Node = fp.mode_node()
	var fighter: Node = pm.get("fighter") if pm != null else null
	if fighter == null:
		return {"ok": false, "error": "combat(%s): the player has no fighter (player_mode.gd)" % cmd}
	var host: Node = fighter.host
	var pool: Node = Pool.of(host, c.get_parent() as Node3D)
	match cmd:
		"spawn":
			return await _spawn(fp, c, host, pool, o)
		"fighters":
			var out: Dictionary = pool.info()
			out["player"] = {"health": host.core.fighter("player").health, "phase": str(host.core.fighter("player").phase),
				"pos": [c.global_position.x, c.global_position.z]}
			out["pilot"] = pilot.info() if pilot != null and is_instance_valid(pilot) else {}
			out["stepUs"] = host.step_us
			return {"ok": true, "result": out}
		"pilot":
			if pilot != null and is_instance_valid(pilot):
				pilot.stop()
			pilot = null
			var style := str(o.get("style", "full"))
			if style == "off":
				return {"ok": true, "result": {"style": "off"}}
			if not style in ["full", "noblock", "chase"]:
				return {"ok": false, "error": "combat(pilot): style %s (full, noblock, chase, off)" % style}
			pilot = Pilot.new()
			pilot.setup(host, pool, pm, style, float(o.get("limitS", 60.0)), str(o.get("target", "")),
				o.get("ids", []) if o.get("ids") is Array else [])
			return {"ok": true, "result": pilot.info()}
		"watch":
			if bool(o.get("reset", true)):
				pool.watch_reset()
			pool.watching = bool(o.get("on", true))
			return {"ok": true, "result": pool.watch}
		"camwatch":
			if camwatch == null:
				camwatch = CamWatch.new()
				camwatch.name = "FightCamWatch"
				add_child(camwatch)
			if bool(o.get("reset", false)):
				camwatch.reset()
			if o.has("on"):
				camwatch.on = bool(o.on)
			camwatch.attach()
			return {"ok": true, "result": camwatch.out.duplicate(true)}
		"where":
			var w := _where(pool, o)
			if w.has("error"):
				return {"ok": false, "error": "combat(where): " + str(w.error)}
			w["zone"] = _zone(host, Vector3(float(w.x), 0.0, float(w.z)))
			return {"ok": true, "result": w}
		"reset":
			if pilot != null and is_instance_valid(pilot):
				pilot.stop()
			pilot = null
			pool.reset(pool.seed_value)
			var f: Object = host.core.fighter("player")
			f.health = f.max_health
			f.phase = "idle"
			f.phase_left = 0
			f.move = -1
			f.knocked_out = false
			f.hits.clear()
			fighter.down = false
			Moves.act(c, "")
			await fp.ticks(2)
			return {"ok": true, "result": {"health": f.health}}
	return {"ok": false, "error": "combat(%s)" % cmd}


func _spawn(fp: Node, c: CharacterBody3D, host: Node, pool: Node, o: Dictionary) -> Dictionary:
	var kind := str(o.get("kind", "thug"))
	if not Pool.KINDS.has(kind):
		return {"ok": false, "error": "combat(spawn): kind %s (dummy, thug, officer, suspect)" % kind}
	if o.has("seed"):
		pool.reset(int(o.seed))
	if o.has("wanted"):
		pool.brain.set_wanted(int(o.wanted))
	var n := int(o.get("n", 1))
	var spots := []
	var pl: Variant = o.get("place")
	var face_to := c.global_position
	if pl is Dictionary:
		var w := _where(pool, pl as Dictionary)
		if w.has("error"):
			return {"ok": false, "error": "combat(spawn): " + str(w.error)}
		var h := float(w.heading)
		for i in n:
			spots.append(Vector3(float(w.x), 0.0, float(w.z)) + Vector3(sin(h), 0.0, -cos(h)) * 1.5 * i)
	elif pl is Array and (pl as Array).size() >= 2:
		for i in n:
			spots.append(Vector3(float(pl[0]) + 1.5 * i, 0.0, float(pl[1])))
	else:
		var dist := float(o.get("distM", 6.0))
		var spread := deg_to_rad(float(o.get("spreadDeg", 80.0)))
		var h0 := float(c.motor.heading)
		for i in n:
			var a := h0 + (0.0 if n == 1 else spread * (float(i) / float(n - 1) - 0.5))
			spots.append(c.global_position + Vector3(sin(a), 0.0, -cos(a)) * dist)
	var ids := []
	var pos := []
	for p: Vector3 in spots:
		var to := face_to - p
		var h := atan2(to.x, -to.z)
		if o.has("headingDeg"): # P2-1166: a set facing (compass degrees) instead of facing the player
			h = deg_to_rad(float(o.headingDeg))
		var id: String = pool.spawn(kind, p.x, p.z, h, str(o.get("target", "player")))
		ids.append(id)
		pos.append([snappedf(p.x, 0.01), snappedf(p.z, 0.01)])
	await fp.ticks(2)
	return {"ok": true, "result": {"ids": ids, "pos": pos, "seed": pool.seed_value, "zone": _zone(host, spots[0] if not spots.is_empty() else c.global_position)}}


func _where(pool: Node, o: Dictionary) -> Dictionary:
	var pi: int = pool.path_index(str(o.get("path", "")))
	if pi < 0:
		return {"error": "no footpath %s (<zone>:<path id> of game/data/people/zones.json)" % o.get("path", "")}
	var g: Object = pool.graph
	var length := float(g.paths[pi].len)
	var s := clampf(float(o.get("s", 0.0)), 0.0, length)
	var p: Vector3 = g.point(pi, s, float(o.get("lat", 0.0)))
	var t: Vector2 = g.tangent(pi, s)
	return {"x": p.x, "z": p.z, "heading": atan2(t.x, -t.y), "length": length, "s": s}


## The no-combat zone at a world point ("" none).
func _zone(host: Node, p: Vector3) -> String:
	var frame: Variant = host.frame
	if frame == null:
		var ws: Node = get_tree().get_first_node_in_group("world_stream")
		frame = ws.get("frame") if ws != null else null
	if frame == null:
		return host.core.protect.zone_at({"block": "", "x": p.x, "z": p.z})
	var bm: Dictionary = frame.world_to_block("centre", p.x, p.z)
	return host.core.protect.zone_at({"block": "centre", "x": float(bm.x), "z": float(bm.z)})
