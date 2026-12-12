## The hook combat(cmd, opts) of docs/GAME_HOOKS.md (P2-1160): the full body action slot of the leads
## (characters/anim_actions.gd) played and measured in the course scene, the way the melee system (P2-1162) will drive
## it (combat/combat_moves.gd). A second lead body (an on_foot.gd character, not the player) stands in as the victim.
## Staging only: the player is dressed as a lead and the victim is put in front of it; nothing moves the player.
##   move {lead, move, victim, wait, offM}   dresses the player as `lead` (bittu, meera, danny) when it is not, stands
##                    the victim lead (default the next lead) facing it (VICTIM_M in front; for a takedown, offM (0.15 m)
##                    to the side of the takedown's mark, so the snap is shown) and plays `move` (a move of the set, or
##                    "takedown": the lead's own pair). Each tick of the move records the striking limb's reach (skeleton
##                    +Z), each foot's ball and the body's animation cost. wait (true) answers when the move is over:
##                    {lead, move, clip, contactTick (combat.json), furthestTick (the tick the limb was furthest forward),
##                    dTicks, limb, reachM, slideCm {Left, Right, max} (planted feet: the largest flat distance a ball
##                    moved while within 2.5 cm of its lowest), standing, gapM (the victim's distance from its mark as the
##                    takedown started), markM, ticks, startT, msPerTick (median), loopMsPerTick (the same before the
##                    move), chain}; `then` [[move, tick], ...] plays a combo: each next move asked at that tick of the
##                    one before (chain: per move {move, startT, contactTick, furthestTick, dTicks}); wait false answers {startT, lengthTicks} at once and result reads the record later
##   result           the last move's record ({done: false} while it plays)
##   clear            lets any held move go and takes the victim away
##   info             the set's moves per lead and the rules' contact ticks
## P2-1162, the player's melee in play (combat/player_fighter.gd, combat_host.gd, training_dummy.gd). These stage only
## the dummy; the player fights with the keys (input('attack'|'block'|'dodge'|'interact')):
##   spawn {kind: 'dummy', distM: 1.6, look, health, id}   a training dummy distM in front of the player, facing it
##                    (a lead body, by default the next lead): {id, pos, look, health}
##   swing {id}       the dummy's scripted swing at the player (its first fist move), pressed at the next combat tick:
##                    {pressTick, startT (sim s), contactTick, contactT (sim s of its contact), move}
##   state            {player (player_fighter.gd info), dummies {id: state}, hits (the last 32 contacts: by, target,
##                    move, landed, reason, damage, blocked, knockdown, stagger, hitTick (ticks from the move's start),
##                    contactTick (combat.json), animTick (the striker's action slot tick), health, t, tick), tick, stepUs}
##   player {shake, weapon, own}   the camera shake setting for this run (true, false, or null: the profile's setting);
##                    weapon (P2-1166) stages the weapon in hand, fists or pistol with a full clip (an attack press then
##                    fires one shot with no target); own true (P2-1170) also puts it in the save lead's weapons, as a
##                    pickup will: {shake, weapon, rounds, owned (the save lead's weapons, null before a save)}
##   despawn {id}     takes a dummy away (every dummy without id)
## P2-1163, the enemy fighters (combat/fighter_pool.gd): spawn with kind thug, officer or suspect, and fighters, pilot,
## watch, where and reset are answered by game/debug/fighter_probe.gd (documented there); info adds `fighters` (the
## pool's numbers) and despawn without id takes every fighter away too.
## P2-1165, the no-combat zones in play: zone and zonelanes are answered by game/debug/zone_probe.gd (documented there).
extends Node

const Moves := preload("res://combat/combat_moves.gd")
const Core := preload("res://combat/combat_core.gd")
const AnimProbe := preload("res://debug/foot_anim_probe.gd")
const OnFoot := preload("res://characters/on_foot.gd")
const Actions := preload("res://characters/anim_actions.gd")
const LEADS := ["bittu", "meera", "danny"]
const VICTIM_M := 1.25
const PLANT_TOL := 0.025
const VICTIM := "CombatVictim"
const Dummy := preload("res://combat/training_dummy.gd")
const FighterProbe := preload("res://debug/fighter_probe.gd")
const ZoneProbe := preload("res://debug/zone_probe.gd")
## Ticks the feet are still read after a move hands back to the guard (its cross fade).
const TAIL := 8

var _rec := {}
var _rules := {}
var _dummies := {}
var _fighters: Node = null
var _zones: Node = null


func hook(_method: String, a: Array) -> Dictionary:
	var cmd: String = a[0] if a.size() > 0 and a[0] is String else "info"
	var o: Dictionary = a[1] if a.size() > 1 and a[1] is Dictionary else {}
	var fp: Node = get_parent().call("_foot_probe")
	var c: CharacterBody3D = fp.character()
	if c == null:
		return {"ok": false, "error": "combat(%s): no on-foot character in this scene (load('course'))" % cmd}
	if _rules.is_empty():
		_rules = Core.load_rules()
	match cmd:
		"info":
			var out := {"contacts": {}, "takedowns": _rules.get("takedowns", {}), "sets": {}}
			for m: String in Moves.COMBO:
				out.contacts[m] = Moves.contact(_rules, m)
			for l: String in LEADS:
				var lib := Actions.library(l)
				out.sets[l] = lib.get_meta("moves", {}) if lib != null else {}
			var pool: Node = get_tree().get_first_node_in_group("fighter_pool")
			out["fighters"] = pool.info() if pool != null else {}
			return {"ok": true, "result": out}
		"result":
			return {"ok": true, "result": _rec}
		"clear":
			Moves.act(c, "")
			var v := c.get_parent().get_node_or_null(VICTIM)
			if v != null:
				v.queue_free()
			await fp.ticks(2)
			return {"ok": true, "result": {"cleared": true}}
		"spawn", "swing", "state", "player", "despawn":
			if cmd == "spawn" and str(o.get("kind", "dummy")) != "dummy":
				return await _fighter_probe().hook("spawn", fp, c, o)
			var pool: Node = get_tree().get_first_node_in_group("fighter_pool")
			if cmd == "despawn" and pool != null:
				for id: String in pool.actors.keys():
					if not o.has("id") or str(o.id) == id:
						pool.despawn(id)
			return await _melee(cmd, fp, c, o)
		"fighters", "pilot", "watch", "camwatch", "where", "reset":
			return await _fighter_probe().hook(cmd, fp, c, o)
		"zone", "zonelanes":
			var pm: Node = fp.mode_node()
			var fighter: Node = pm.get("fighter") if pm != null else null
			if fighter == null:
				return {"ok": false, "error": "combat(%s): the player has no fighter (player_mode.gd)" % cmd}
			if _zones == null:
				_zones = ZoneProbe.new()
				_zones.name = "ZoneProbe"
				add_child(_zones)
			return _zones.hook(cmd, fighter.host, fighter, o)
		"move":
			var r: Dictionary = await _start(fp, c, o)
			if r.has("error"):
				return {"ok": false, "error": "combat(move): " + str(r.error)}
			if bool(o.get("wait", true)):
				while not bool(_rec.get("done", false)):
					await fp.ticks(1)
				return {"ok": true, "result": _rec}
			return {"ok": true, "result": r}
	return {"ok": false, "error": "combat(cmd): unknown cmd %s (move, result, clear, info, spawn, swing, state, player, despawn, fighters, pilot, watch, camwatch, where, reset, zone, zonelanes)" % cmd}


func _fighter_probe() -> Node:
	if _fighters == null:
		_fighters = FighterProbe.new()
		_fighters.name = "FighterProbe"
		add_child(_fighters)
	return _fighters


## The melee commands of P2-1162 (spawn, swing, state, player, despawn).
func _melee(cmd: String, fp: Node, c: CharacterBody3D, o: Dictionary) -> Dictionary:
	var pm: Node = fp.mode_node()
	var fighter: Node = pm.get("fighter") if pm != null else null
	if fighter == null:
		return {"ok": false, "error": "combat(%s): the player has no fighter (player_mode.gd)" % cmd}
	var host: Node = fighter.host
	for id: String in _dummies.keys():
		if not is_instance_valid(_dummies[id]):
			_dummies.erase(id)
	match cmd:
		"spawn":
			if str(o.get("kind", "dummy")) != "dummy":
				return {"ok": false, "error": "combat(spawn): kind %s (dummy)" % o.get("kind")}
			var id := str(o.get("id", "dummy"))
			if _dummies.has(id):
				_dummies[id].remove()
				_dummies.erase(id)
				await fp.ticks(2)
			var look := str(o.get("look", LEADS[(LEADS.find(str(c.look)) + 1) % 3]))
			var spot := Moves.mark(c.global_position, float(c.motor.heading), float(o.get("distM", 1.6)))
			var d: Node = Dummy.new()
			d.setup(host, c.get_parent() as Node3D, spot.x, spot.z, wrapf(float(c.motor.heading) + PI, -PI, PI), look, id)
			_dummies[id] = d
			if o.has("health"):
				host.core.fighter(id).health = float(o.health)
			await fp.ticks(2)
			return {"ok": true, "result": {"id": id, "look": look, "pos": [spot.x, spot.z], "health": host.core.fighter(id).health}}
		"swing":
			var d: Node = _dummies.get(str(o.get("id", "dummy")))
			if d == null:
				return {"ok": false, "error": "combat(swing): no dummy %s (spawn first)" % o.get("id", "dummy")}
			d.swing()
			while d.swing_rec.is_empty():
				await fp.ticks(1)
			var r: Dictionary = d.swing_rec.duplicate()
			if r.has("startT"):
				r["contactT"] = float(r.startT) + float(r.contactTick) / 60.0
			if r.has("refused"):
				return {"ok": false, "error": "combat(swing): refused in phase %s" % r.get("phase", "")}
			return {"ok": true, "result": r}
		"state":
			var out: Dictionary = host.info()
			out["player"] = fighter.info()
			out["dummies"] = {}
			for id: String in _dummies:
				out.dummies[id] = _dummies[id].info()
			out.erase("fighters")
			return {"ok": true, "result": out}
		"player":
			if o.has("shake"):
				fighter.shake_override = o.shake
			if o.has("weapon"):
				# P2-1166: stages the weapon in hand (fists or pistol, a full clip): what a pickup will give
				var pf: Object = fighter.host.core.fighter("player")
				pf.weapon = str(o.weapon)
				pf.rounds = int(fighter.host.core._pistol().get("rounds", 0))
				pf.reload_until = 0
				fighter._card()
				# P2-1170: own true also puts it in the save lead's weapons (what a pickup will keep; a bust takes it)
				var sg := get_node_or_null("/root/SaveGame")
				if bool(o.get("own", false)) and sg != null and sg.get("save") != null and bool(sg.started):
					var lead: String = sg.save.lead_id(str(fighter.character.look))
					var ws: Array = sg.save.state_of(lead).get("weapons", [])
					if not str(o.weapon) in ws:
						ws.append(str(o.weapon))
					sg.save.apply_lead(lead, {"weapons": ws})
			var pw: Object = fighter.host.core.fighter("player")
			var sg2 := get_node_or_null("/root/SaveGame")
			var owned: Variant = null
			if sg2 != null and sg2.get("save") != null and bool(sg2.started):
				owned = sg2.save.state_of(sg2.save.lead_id(str(fighter.character.look))).get("weapons", [])
			return {"ok": true, "result": {"shake": fighter.shake_on(), "weapon": str(pw.weapon), "rounds": int(pw.rounds), "owned": owned}}
		"despawn":
			for id: String in _dummies.keys():
				if not o.has("id") or str(o.id) == id:
					_dummies[id].remove()
					_dummies.erase(id)
			await fp.ticks(2)
			return {"ok": true, "result": {"dummies": _dummies.keys()}}
	return {"ok": false, "error": "combat(%s)" % cmd}


func _start(fp: Node, c: CharacterBody3D, o: Dictionary) -> Dictionary:
	var lead := str(o.get("lead", c.look))
	if not lead in LEADS:
		return {"error": "lead %s (bittu, meera, danny)" % lead}
	if c.look != lead or c.humanoid == null or c.humanoid.layers == null:
		AnimProbe.dress(fp, lead)
		await fp.ticks(2)
	var h: Node3D = c.humanoid
	if h == null or h.layers == null or h.layers.actions == null:
		return {"error": "the body has no action slot (rig/combat_%s.res)" % lead}
	var acts: Actions = h.layers.actions
	var move := str(o.get("move", "jab"))
	if move == "takedown":
		move = "takedown_" + lead
	if not acts.moves.has(move):
		return {"error": "no move %s in %s's set (%s)" % [move, lead, acts.moves.keys()]}
	var v_look := str(o.get("victim", LEADS[(LEADS.find(lead) + 1) % 3]))
	var victim := _victim(c, v_look)
	var td := move.begins_with("takedown_")
	var heading: float = c.motor.heading
	var at: Vector3 = c.global_position
	if td:
		var spot := Moves.mark(at, heading, float(Moves.takedown(_rules, lead).get("markM", 1.0)))
		var off := float(o.get("offM", 0.15))
		spot += Vector3(cos(heading), 0.0, sin(heading)) * off
		victim.place(spot.x, spot.z, wrapf(heading + PI, -PI, PI))
	else:
		var spot := Moves.mark(at, heading, float(o.get("victimM", VICTIM_M)))
		victim.place(spot.x, spot.z, wrapf(heading + PI, -PI, PI))
	# the body's cost before the guard (on its locomotion only when nothing was played since it was dressed)
	var loop_acting := acts.acting()
	var loop_us := []
	for i in 20:
		await fp.ticks(1)
		loop_us.append(_last_us(h))
	# both take the guard, the fight stance every standing move starts and ends in (a body that lies after a knockdown
	# stays down for its get up)
	Moves.act(victim, "guard")
	if acts.move != "guard" and not (move == "getup" and acts.move == "knockdown"):
		Moves.act(c, "guard")
	await fp.ticks(int(o.get("settleTicks", 24)))
	var started := {}
	if td:
		started = Moves.start_takedown(c, victim, _rules)
		if not bool(started.ok):
			return {"error": "takedown refused: %s (gap %.3f m)" % [started.get("reason", ""), float(started.get("gap", -1.0))]}
	elif not Moves.act(c, move):
		return {"error": "act %s refused" % move}
	var row: Dictionary = acts.moves[move]
	var clock := get_node("/root/SimClock")
	_rec = {"done": false, "lead": lead, "move": move, "victim": v_look, "clip": str(row.get("clip", "")),
		"kind": str(row.get("kind", "")), "limb": str(row.get("limb", "")), "contactTick": Moves.contact(_rules, move),
		"lengthTicks": int(row.get("ticks", 0)), "standing": bool(row.get("standing", false)), "startT": clock.t,
		"gapM": float(started.get("gap", -1.0)), "markM": float(started.get("markM", -1.0)),
		"victimMove": str(started.get("victimMove", "")), "victimTicks": int((acts.moves.get(str(started.get("victimMove", "")), {}) as Dictionary).get("ticks", 0)),
		"loopMsPerTick": snappedf(_median(loop_us) / 1000.0, 0.0001), "loopActing": loop_acting}
	_sample(fp, c, h, acts, move, int(row.get("ticks", 0)), bool(row.get("hold", false)), (o.get("then", []) as Array).duplicate())
	return {"startT": clock.t, "lengthTicks": int(row.get("ticks", 0)), "move": move, "lead": lead, "gapM": _rec.gapM,
		"victimTicks": _rec.victimTicks}


## The victim body: an on_foot.gd character that is not the player, dressed as `look` (made again for another look).
func _victim(c: CharacterBody3D, look: String) -> CharacterBody3D:
	var world := c.get_parent()
	var v := world.get_node_or_null(VICTIM) as CharacterBody3D
	if v != null and v.look != look:
		world.remove_child(v)
		v.free()
		v = null
	if v == null:
		v = OnFoot.new()
		v.name = VICTIM
		v.is_player = false
		v.look = look
		world.add_child(v)
	return v


func _sample(fp: Node, c: CharacterBody3D, h: Node3D, acts: Actions, move: String, length: int, hold: bool, chain: Array) -> void:
	var sk: Skeleton3D = h.skeleton
	var clock := get_node("/root/SimClock")
	# per move of the chain: [move, limb, start time, [[tick, reach]]]
	var segs := [[move, str(_rec.limb), float(_rec.startT), []]]
	var balls := []
	var us := []
	var played := 0
	var tail := 0
	while true:
		await fp.ticks(1)
		if not chain.is_empty() and acts.ticks >= int(chain[0][1]):
			# the next move of a combo, asked at a tick of this one (as a press in its recovery would)
			move = str(chain[0][0])
			chain.pop_front()
			Moves.act(c, move)
			var row: Dictionary = acts.moves.get(move, {})
			length = int(row.get("ticks", 0))
			hold = bool(row.get("hold", false))
			segs.append([move, str(row.get("limb", "")), clock.t, []])
			continue
		if acts.move != move:
			# back into the stance: the feet are read over its cross fade too
			if acts.move != "" and acts.move == acts.stance and tail < TAIL:
				tail += 1
				var bt: Array = h.balls()
				balls.append([bt[0], bt[1]])
				continue
			break
		played = acts.ticks
		var seg: Array = segs[-1]
		if str(seg[1]) != "":
			(seg[3] as Array).append([acts.ticks, limb_point(sk, str(seg[1])).z * h.body_scale])
		var b: Array = h.balls()
		balls.append([b[0], b[1]])
		us.append(_last_us(h))
		if (hold and acts.ticks >= length + 2) or acts.ticks > length + 30:
			break
	var out := []
	for seg in segs:
		var best := -1
		var far := -1e9
		for r in seg[3]:
			if float(r[1]) > far:
				far = float(r[1])
				best = int(r[0])
		var ct := Moves.contact(_rules, str(seg[0]))
		out.append({"move": seg[0], "limb": seg[1], "startT": seg[2], "contactTick": ct, "furthestTick": best,
			"reachM": snappedf(far, 0.001), "dTicks": best - ct if best >= 0 and ct >= 0 else null})
	_rec.merge({"done": true, "furthestTick": out[0].furthestTick, "reachM": out[0].reachM, "dTicks": out[0].dTicks,
		"ticks": played, "chain": out, "slideCm": _slide(balls), "msPerTick": snappedf(_median(us) / 1000.0, 0.0001)}, true)


## The striking point of a limb in skeleton space (characters/tools/mixamo_combat.gd limb_point: a hand's knuckles,
## a foot's ankle).
static func limb_point(sk: Skeleton3D, limb: String) -> Vector3:
	if limb.ends_with("Hand"):
		var kn := sk.find_bone(limb.trim_suffix("Hand") + "MiddleProximal")
		if kn >= 0:
			return sk.get_bone_global_pose(kn).origin
	return sk.get_bone_global_pose(sk.find_bone(limb)).origin


## Per foot, the largest flat distance its ball moved during a run of ticks within PLANT_TOL of its lowest (cm).
static func _slide(balls: Array) -> Dictionary:
	var out := {"Left": 0.0, "Right": 0.0}
	for s in 2:
		var lo := 1e9
		for b in balls:
			lo = minf(lo, (b[s] as Vector3).y)
		var start := Vector3.INF
		var worst := 0.0
		for b in balls:
			var p: Vector3 = b[s]
			if p.y > lo + PLANT_TOL:
				start = Vector3.INF
				continue
			if start == Vector3.INF:
				start = p
			worst = maxf(worst, Vector2(p.x - start.x, p.z - start.z).length())
		out["Left" if s == 0 else "Right"] = snappedf(worst * 100.0, 0.01)
	out["max"] = maxf(out.Left, out.Right)
	return out


static func _last_us(h: Node3D) -> int:
	var ring: PackedInt32Array = h.us_ring
	return ring[(int(h.ticks) - 1) % ring.size()] if ring.size() > 0 else 0


static func _median(a: Array) -> float:
	if a.is_empty():
		return 0.0
	var s := a.duplicate()
	s.sort()
	return float(s[s.size() / 2])
