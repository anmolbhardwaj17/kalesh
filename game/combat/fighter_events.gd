## The fighter brain's reactions to what happened (P2-1163, split from game/combat/fighter_brain.gd for size, R-246).
## Pure logic on the brain's own fields: no scene, node or autoload access. Each brain tick starts with read_core(),
## which reads the combat core's new events since the last tick:
##   combat:move    the mover counts as fighting now (a cop arrests only a target that stopped fighting)
##   combat:hit     a hit provokes its victim (a thug or a cop turns on whoever hit it; an ally's hit never does), makes a
##                  hit civilian flee and panics the civilians within panicM of the victim
##   combat:shot    the shooter counts as fighting; a hostile cop whose target fired within hearM takes the pistol; the
##                  civilians within hearM flee
## panic() is also the brain's own call for a civilian that gets back up.
extends RefCounted


static func read_core(b: RefCounted) -> void:
	while b._seen < b.core.events.size():
		var ev: Dictionary = b.core.events[b._seen]
		b._seen += 1
		var d: Dictionary = ev.data
		match String(ev.type):
			"combat:move":
				b._aggro[String(d.id)] = b.core.tick_now
			"combat:hit":
				on_hit(b, String(d.id), String(d.get("by", "")), String(d.get("source", "")))
			"combat:shot":
				_on_shot(b, String(d.id))


static func _on_shot(b: RefCounted, shooter: String) -> void:
	b._aggro[shooter] = b.core.tick_now
	if b.minds.has(shooter) and b.minds[shooter].role == "cop":
		return
	var hear := float(b.data.get("hearM", 40.0))
	for id: String in b.minds:
		var m: Object = b.minds[id]
		if m.role == "cop" and m.target == shooter and m.hostile and b.pos.has(id) and b.pos.has(shooter) \
				and b._dist(id, shooter) <= hear:
			m.shot_at = true
	panic_near(b, shooter, hear)


static func on_hit(b: RefCounted, victim: String, by: String, source: String) -> void:
	var m: Object = b.mind(victim)
	if m != null:
		var ally: bool = b.minds.has(by) and b.minds[by].role == m.role
		if m.role == "civilian":
			panic(b, m, b._at(by), false)
		elif not ally and by != "":
			m.provoked = true
			m.hostile = true
			m.target = by
			if m.role == "cop" and source == "pistol":
				m.shot_at = true
			if m.state == "idle":
				b._alert(m)
	panic_near(b, victim, float(b.data.get("panicM", 15.0)))


## Civilians within radius of a body flee from it (a fresh scare restarts the flight; a scared one keeps running).
static func panic_near(b: RefCounted, at_id: String, radius: float) -> void:
	if not b.pos.has(at_id):
		return
	var at: Vector2 = b.pos[at_id]
	for id: String in b.minds:
		var m: Object = b.minds[id]
		if m.role == "civilian" and id != at_id and b.pos.has(id) and (b.pos[id] as Vector2).distance_to(at) <= radius:
			panic(b, m, at, false)


## A civilian scared by something at `from`: an alert beat, then flee or cower; now_flee skips the beat.
static func panic(b: RefCounted, m: Object, from: Vector2, now_flee: bool) -> void:
	var c: Dictionary = b.data.get("civilian", {})
	m.threat = from
	if m.state == "flee" and not now_flee:
		m.until = maxi(m.until, b.core.tick_now + b._roll_ticks(c.get("fleeS", [6.0, 10.0])))
		return
	if now_flee:
		m.cower = false
		m.until = b.core.tick_now + b._roll_ticks(c.get("fleeS", [6.0, 10.0]))
		b._to(m, "flee")
	elif m.state != "alert":
		b._alert(m)
