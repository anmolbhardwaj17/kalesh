## A platform car's damage (P2-336, harness/design/VEHICLE_PLATFORM.md section 11): the hits of impact.gd become dents
## in its dent field (dent_field.gd), drawn by the body material (vehicle_p.gdshader, the dents block: no mesh is
## edited, the collision hulls stay), and health loss (GAME.md: 6 points per km/h of speed change above 10).
## vehicle.gd attaches it to the player's platform car with a body pack and calls before(dt) at the start of its tick
## and after() once its impulses are applied; a car without one adds nothing to its tick.
## - hit(h): one hit (impact.gd's dictionary, world frame) into the field and the health: the debug hook car('hit')
##   takes the same path. An impact over several ticks grows the one dent it made (and a hit near an old dent deepens
##   it, dent_field.gd add).
## - damage_state() / apply_damage_state(s): the small record the save keeps {v, health, dents (packed bytes)};
##   repair() clears it (the workshop hook).
## - The body's materials get the field when it changes (dent_n 0: the shader skips the dents block), and the bake
##   (dent_bake.gd) works each vertex's move and the dent grid out once, in that frame (round 2: the shader no longer
##   sums the dents per vertex and pixel every frame).
## P2-337: the same hits break parts (breaking_parts.gd: cracked and gone glass, dead lamps, parts that hang and fall);
## P2-338: they bend wheels and take engine health (wheel_damage.gd; kerb strikes from the springs too), and a damaged
## engine smokes (engine_smoke.gd). damage_state() carries both; repair() clears all.
## No class_name: loaded by path.
extends RefCounted

const DentField := preload("res://vehicles/platform/damage/dent_field.gd")
const BodyPack := preload("res://vehicles/platform/body_pack.gd")
const Impact := preload("res://vehicles/platform/damage/impact.gd")
const DentBake := preload("res://vehicles/platform/damage/dent_bake.gd")
const BreakingParts := preload("res://vehicles/platform/damage/breaking_parts.gd")
const WheelDamage := preload("res://vehicles/platform/damage/wheel_damage.gd")
const EngineSmoke := preload("res://vehicles/platform/damage/engine_smoke.gd")

const LOSS_PER_KMH := 6.0
const LOSS_FROM_KMH := 10.0
## A slide this fast along the other body (km/h) is a full scrape.
const SCRAPE_KMH := 25.0
const STATE_V := 1

var vehicle: RigidBody3D
var kit: RefCounted
var lean: Node3D
var field := DentField.new()
var impact := Impact.new()
## The bake of the car's dent texture (dent_bake.gd); null without a body mesh.
var bake: RefCounted
var health_max := 1000.0
## event id -> {dent (dent id), base (depth before it), base_r, lost (health taken so far), c (dent centre, Lean)}
var _events := {}
var _uploaded := -1
## The last hits for the probe: [{tick, contactTick, kmh, dentId, ...}] (the newest 32).
var log: Array[Dictionary] = []
## The impacts that made a hit: [{event, contactTick, firstHitTick, kmh, loss, dents}] (the newest 16).
var impacts: Array[Dictionary] = []
var cpu_us := 0
var ticks := 0
var parts := BreakingParts.new()
var wheels := WheelDamage.new()
var smoke: Node3D
var _wheels_v := -1
var _kmh := PackedFloat64Array()


static func attach(v: RigidBody3D) -> RefCounted:
	if v.get("body_kit") == null:
		return null
	var d: RefCounted = (load("res://vehicles/platform/damage/car_damage.gd") as GDScript).new()
	d.vehicle = v
	d.kit = v.body_kit
	d.lean = v.get_node("Lean") as Node3D
	d.health_max = float(v.health)
	d.impact.setup(v)
	d.parts.setup(v, d.kit, d.lean)
	d._setup_wheels()
	d.bake = DentBake.make(d.kit, v)
	if d.bake != null:
		d.kit.set("dent_bake", d.bake)
		var mu: Dictionary = d.bake.materials()
		for m: ShaderMaterial in d.kit.call("dent_materials"):
			for k: String in mu:
				m.set_shader_parameter(k, mu[k])
	return d


## The wheels' hubs at rest (Lean frame), the smoke over the bonnet's front edge.
func _setup_wheels() -> void:
	var n: int = vehicle.wheel_count()
	var hubs := PackedVector3Array()
	var hard: PackedVector3Array = vehicle.get("_hard")
	for i in n:
		hubs.append(hard[i] - Vector3(0.0, float(vehicle.tune.rest), 0.0) - lean.position)
	var box: AABB = (kit.body as MeshInstance3D).get_aabb()
	wheels.setup(n, hubs, vehicle.get("_front"), box.position.z)
	_kmh.resize(n)
	smoke = EngineSmoke.new()
	smoke.name = "EngineSmoke"
	var bp: Dictionary = kit.pack.parts.get("bonnet", {})
	var bb: AABB = BodyPack.part_aabb(bp) if not bp.is_empty() else AABB(box.position + Vector3(box.size.x * 0.2, box.size.y * 0.6, 0.0), Vector3(box.size.x * 0.6, 0.1, 0.5))
	bb.position += kit.offset if not bp.is_empty() else Vector3.ZERO
	lean.add_child(smoke)
	# over the bonnet a third of a metre back from its front shut line (the bonnet slopes up to the screen: its front is
	# near the bottom of its box), so the column rises from the bonnet, never ahead of the nose
	smoke.position = Vector3(bb.get_center().x, bb.position.y + 0.09, bb.position.z + 0.32)
	smoke.build(bb.size.x * 0.1)


func before(dt: float) -> void:
	var t0 := Time.get_ticks_usec()
	for h: Dictionary in impact.read(dt):
		hit(h)
	_strikes()
	parts.step(dt)
	if _wheels_v != wheels.version:
		_wheels_v = wheels.version
		wheels.snap()
		wheels.apply(vehicle, vehicle.rig)
	elif vehicle.get("_dmg_on"):
		# the car's own health can stop the engine too
		var dead := wheels.dead(float(vehicle.get("health")))
		if dead != bool(vehicle.get("engine_dead")):
			wheels.apply(vehicle, vehicle.rig)
	smoke.step(2 if bool(vehicle.get("engine_dead")) else wheels.smoke())
	_upload()
	cpu_us += Time.get_ticks_usec() - t0
	ticks += 1


func after() -> void:
	impact.after()


## Kerb strikes (P2-338): a wheel's spring closing fast at speed (the last step's compression).
func _strikes() -> void:
	var n := _kmh.size()
	var touch := PackedByteArray()
	touch.resize(n)
	var hit_flags: PackedByteArray = vehicle.get("_hit")
	var f := -vehicle.global_transform.basis.z
	var v := vehicle.linear_velocity
	for i in n:
		_kmh[i] = v.dot(f) * 3.6
		touch[i] = hit_flags[i]
	for row: Dictionary in wheels.read(vehicle.get("susp_x"), _kmh, touch):
		log.append(row)
		if log.size() > 32:
			log.remove_at(0)


## Holds the strike watch (a staged or placed car).
func hush() -> void:
	wheels.hush()


## One hit in the world frame (impact.gd's fields; `local` true: point, normal and slideDir already in the Lean frame).
func hit(h: Dictionary) -> Dictionary:
	var kmh := float(h.get("kmh", 0.0))
	if kmh < DentField.MIN_KMH:
		return {}
	var inv := lean.global_transform.affine_inverse()
	var local := bool(h.get("local", false))
	var c: Vector3 = h.point if local else inv * (h.point as Vector3)
	var dir: Vector3 = h.normal if local else inv.basis * (h.normal as Vector3)
	var sd: Vector3 = h.get("slideDir", Vector3.ZERO)
	if not local:
		sd = inv.basis * sd
	var scrape := clampf(float(h.get("slideKmh", 0.0)) / SCRAPE_KMH, 0.0, 1.0)
	if scrape < 0.15:
		scrape = 0.0
	var depth := DentField.depth_for(kmh)
	var r := DentField.radius_for(kmh, float(h.get("spread", 0.0)))
	var eid := int(h.get("event", -1))
	var ev: Dictionary = _events.get(eid, {}) if eid >= 0 else {}
	if ev.is_empty() or (scrape > 0.0 and (ev.c as Vector3).distance_to(c) > DentField.MERGE * r):
		# a new dent (or a slide moved the contact along the car: a scrape lays a row of them)
		var a := field.add(c, r, dir.normalized(), depth, scrape, sd)
		var lost := float(ev.get("lost", 0.0))
		ev = {"dent": a.id, "base": a.base_depth, "base_r": a.base_r, "lost": lost, "c": c}
		if eid >= 0:
			_events[eid] = ev
	else:
		field.grow(int(ev.dent), DentField.combine(float(ev.base), depth) if float(ev.base) > 0.0 else depth,
			maxf(r, float(ev.base_r) * 1.15) if float(ev.base_r) > 0.0 else r, scrape, sd)
	# health: 6 a km/h above 10, the impact's total taken once
	var want := LOSS_PER_KMH * maxf(0.0, kmh - LOSS_FROM_KMH)
	var loss := maxf(0.0, want - float(ev.get("lost", 0.0)))
	ev["lost"] = float(ev.get("lost", 0.0)) + loss
	vehicle.set("health", maxf(0.0, float(vehicle.get("health")) - loss))
	var eloss := wheels.engine_hit(loss, c)
	# the parts (P2-337) and the wheels (P2-338) take the same hit
	var broke := parts.on_hit(c, kmh, r, eid)
	var bent := wheels.on_hit(c, kmh, eid)
	var row := {"tick": int(h.get("tick", -1)), "contactTick": int(h.get("contactTick", -1)), "event": eid, "kmh": snappedf(kmh, 0.01),
		"slideKmh": snappedf(float(h.get("slideKmh", 0.0)), 0.01), "dent": int(ev.dent), "c": _v(c), "dir": _v(dir.normalized()),
		"depthMm": snappedf(depth * 1000.0, 0.01), "r": snappedf(r, 0.001), "scrape": snappedf(scrape, 0.01), "loss": snappedf(loss, 0.01),
		"engineLoss": snappedf(eloss, 0.01), "parts": broke.map(func(x: Dictionary) -> String: return "%s %s" % [x.part, x.what]), "wheels": bent.size()}
	log.append(row)
	if log.size() > 32:
		log.remove_at(0)
	_note_impact(row)
	_prune_events()
	return row


func _note_impact(row: Dictionary) -> void:
	var e := int(row.event)
	for m: Dictionary in impacts:
		if e >= 0 and int(m.event) == e:
			m.kmh = row.kmh
			m.loss = snappedf(float(m.loss) + float(row.loss), 0.01)
			if not (m.dents as Array).has(row.dent):
				(m.dents as Array).append(row.dent)
			return
	impacts.append({"event": e, "contactTick": row.contactTick, "firstHitTick": row.tick, "kmh": row.kmh, "loss": row.loss, "dents": [row.dent]})
	if impacts.size() > 16:
		impacts.remove_at(0)


func _prune_events() -> void:
	if _events.size() > 16:
		var ks := _events.keys()
		ks.sort()
		for k in ks.slice(0, ks.size() - 16):
			_events.erase(k)


## The field onto the body's materials when it changed.
func _upload() -> void:
	if _uploaded == field.version:
		return
	_uploaded = field.version
	var u := field.uniforms()
	# the parts the dents reach (P2-465): only those fetch their moves and shade (every part without a bake)
	var parts := Vector4i(-1, -1, -1, -1)
	if bake != null:
		bake.bake(u)
		parts = bake.part_mask(field)
	for m: ShaderMaterial in kit.call("dent_materials"):
		m.set_shader_parameter("dent_a", u.a)
		m.set_shader_parameter("dent_b", u.b)
		m.set_shader_parameter("dent_c", u.c)
		m.set_shader_parameter("dent_d", u.d)
		m.set_shader_parameter("dent_e", u.e)
		m.set_shader_parameter("dent_parts", parts)
		m.set_shader_parameter("dent_n", int(u.n))


## Forces an upload now (a hit from the debug hook between ticks, an applied state).
func flush() -> void:
	_uploaded = -1
	_upload()


func damage_state() -> Dictionary:
	return {"v": STATE_V, "health": snappedf(float(vehicle.get("health")), 0.01), "dents": field.pack(), "parts": parts.pack(), "wheels": wheels.pack()}


func apply_damage_state(s: Dictionary) -> bool:
	if int(s.get("v", 0)) != STATE_V:
		return false
	var b: Variant = s.get("dents", PackedByteArray())
	if b is String:
		b = Marshalls.base64_to_raw(b)
	if not (b is PackedByteArray) or not field.unpack(b):
		return false
	vehicle.set("health", clampf(float(s.get("health", health_max)), 0.0, health_max))
	_events.clear()
	# the parts and wheels (P2-337, P2-338); a state saved before them has none
	if not parts.unpack(_bytes(s.get("parts", PackedByteArray()))) or not wheels.unpack(_bytes(s.get("wheels", PackedByteArray()))):
		return false
	_wheels_v = -1
	wheels.hush()
	flush()
	return true


static func _bytes(b: Variant) -> PackedByteArray:
	if b is String:
		return Marshalls.base64_to_raw(b)
	return b if b is PackedByteArray else PackedByteArray()


func repair() -> void:
	field.clear()
	_events.clear()
	log.clear()
	impacts.clear()
	vehicle.set("health", health_max)
	parts.repair()
	wheels.clear()
	_wheels_v = -1
	wheels.apply(vehicle, vehicle.rig)
	smoke.step(0)
	flush()


func report() -> Dictionary:
	var st := damage_state()
	return {"health": snappedf(float(vehicle.get("health")), 0.01), "healthMax": health_max, "dents": field.report(), "count": field.size(),
		"cap": field.cap, "log": log.duplicate(), "impacts": impacts.duplicate(true), "live": impact.live(), "packedBytes": var_to_bytes(st).size(),
		"dentBytes": (st.dents as PackedByteArray).size(), "partBytes": (st.parts as PackedByteArray).size(), "wheelBytes": (st.wheels as PackedByteArray).size(),
		"parts": parts.report(), "wheels": wheels.report(float(vehicle.get("health"))), "engineDead": bool(vehicle.get("engine_dead")), "smoke": smoke.info(),
		"cost": {"impactUsPerTick": snappedf(float(impact.cpu_us) / maxf(1.0, float(impact.ticks)), 0.001),
			"impactUsNoContact": snappedf(float(impact.cpu_us - impact.contact_us) / maxf(1.0, float(impact.ticks - impact.contact_ticks)), 0.001),
			"impactUsContact": snappedf(float(impact.contact_us) / maxf(1.0, float(impact.contact_ticks)), 0.001),
			"damageUsPerTick": snappedf(float(cpu_us) / maxf(1.0, float(ticks)), 0.001), "ticks": ticks, "contactTicks": impact.contact_ticks}}


static func _v(p: Vector3) -> Array:
	return [snappedf(p.x, 0.001), snappedf(p.y, 0.001), snappedf(p.z, 0.001)]
