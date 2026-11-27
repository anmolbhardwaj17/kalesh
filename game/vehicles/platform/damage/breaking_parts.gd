## The breaking parts of the player's platform car drawn and moved (P2-337, harness/design/VEHICLE_PLATFORM.md section
## 11): part_state.gd holds the record; this applies it to the assembled body (assembler.gd) and steps what hangs.
## - Cracks: each crack's point and reach on the glass materials (`crack_at`, the part id plus the reach in w); a lamp's
##   crack is drawn on its glass children (the lens). The glass shader draws the lines from the point
##   (vehicle_p_glass.gdshader crack()).
## - Dead lamps: the lamp and its children in `part_dead` on every body and glass material (no glow), its head lamp spot
##   off (assembler pool_dead).
## - Gone: shattered glass and fallen parts are hidden by the assembler's gone mask (merged and free materials); a
##   shattered pane throws one burst of shards (debris.gd burst), a fallen part becomes a loose piece (debris.gd spawn)
##   with its own meshes and children.
## - Hanging: each hanging part is its own node (assembler part_node) turned on its hinge or its last clip by hang.gd:
##   a damped spring toward its rest angle, driven by what the car's motion does to it (doors swing out in turns and
##   shut under braking; a bonnet off its latch lifts with the wind and flies off past FLY_KMH; a bumper hangs from one
##   end toward the ground; a plate swings from one screw). A hanging part on a hanging parent rides in its node.
## step(dt) runs from car_damage.gd each sim tick while a part hangs; its cost is kept (hang_us).
## No class_name: loaded by path.
extends RefCounted

const PartState := preload("res://vehicles/platform/damage/part_state.gd")
const Hang := preload("res://vehicles/platform/damage/hang.gd")
const Debris := preload("res://vehicles/platform/damage/debris.gd")
const BodyPack := preload("res://vehicles/platform/body_pack.gd")

const CRACK_SLOTS := 12
const FLY_KMH := 90.0
const FLY_HOLD_S := 0.25
## A clipped part's lowest point stays this far over the ground (Lean frame y 0) as it hangs.
const GROUND_CLEAR := 0.04
const DOOR_MAX_DEG := 60.0
## Air on an open door at speed shuts it (rad/s2 per (m/s)^2, by the sine of its angle).
const DOOR_AERO := 0.02
## The bonnet's flutter in the wind (rad/s2 at full speed).
const FLUTTER := 2.5

var vehicle: RigidBody3D
var kit: RefCounted
var lean: Node3D
var state := PartState.new()
## id -> Swing {pivot, axis, at (the node's rest origin), r0 (its centre from the pivot), th, om, target, k, c, lo, hi, mode,
## parent (the hanging ancestor whose node it rides in, or "")}
var swing := {}
var _v_prev := Vector3.ZERO
var _fast_s := 0.0
var _time := 0.0
## The hanging step's script time (us) over the ticks it ran, and the maths alone.
var hang_us := 0
var math_us := 0
var hang_ticks := 0
var events: Array[Dictionary] = []


func setup(v: RigidBody3D, k: RefCounted, l: Node3D) -> void:
	vehicle = v
	kit = k
	lean = l
	state.setup(kit.pack, kit.offset)


## A hit in the Lean frame (car_damage.gd hit): the changes it made, applied.
func on_hit(c: Vector3, kmh: float, reach: float, event: int) -> Array[Dictionary]:
	var ch := state.hit(c, kmh, reach, event)
	# a part that hangs on sags further as its hold falls (no change is reported for it)
	for id: String in swing:
		var sw: Swing = swing[id]
		if sw.mode == M_SPRING and sw.kind == "hang_fall" and state.parts.has(id):
			sw.target = minf(Hang.sag_target(float(state.parts[id].hold)), sw.hi)
	if ch.is_empty():
		return ch
	_apply(ch)
	return ch


func _apply(ch: Array[Dictionary]) -> void:
	var rebuild := false
	for x: Dictionary in ch:
		var id := str(x.part)
		events.append({"part": id, "what": x.what})
		if events.size() > 32:
			events.remove_at(0)
		match str(x.what):
			"gone":
				_shatter(id)
			"hang":
				swing[id] = _make(id)
				rebuild = true
			"fall":
				_drop(id)
				rebuild = true
	if rebuild:
		_rebuild_nodes()
	_upload()


## Everything drawn again from the record (a loaded state, a repair): no burst, no piece thrown; hanging parts start at
## rest.
func refresh() -> void:
	swing.clear()
	for id: String in state.parts:
		if state.hanging(id) and not state.off_car(id):
			swing[id] = _make(id)
			swing[id].th = swing[id].target
	_rebuild_nodes()
	_upload()
	_pose_all()


func repair() -> void:
	state.clear()
	refresh()


## The gone mask, the dead lamps, the cracks and the pool lights on the materials.
func _upload() -> void:
	var gone: Array[String] = []
	var dead: Array[String] = []
	for id: String in kit.pack.order:
		if _gone(id):
			gone.append(id)
	for id: String in state.parts:
		if str(state.parts[id].breaks) == "crack_dead" and state.bits(id) == PartState.GONE:
			dead.append(id)
			dead.append_array(BodyPack.children(kit.pack, id))
	kit.set_gone(gone)
	var dm := _mask(dead)
	for m: ShaderMaterial in kit.all_materials():
		m.set_shader_parameter("part_dead", dm)
	var arr := PackedVector4Array()
	for k: Dictionary in state.cracks:
		var id := str(k.part)
		var drawn: Array[String] = []
		if bool(kit.pack.parts[id].get("glass", false)):
			drawn.append(id)
		for c: String in BodyPack.children(kit.pack, id):
			if bool(kit.pack.parts[c].get("glass", false)):
				drawn.append(c)
		for d in drawn:
			var box := BodyPack.part_aabb(kit.pack.parts[d])
			box.position += kit.offset
			var p := PartState.clamp_to(box, k.p)
			arr.append(Vector4(p.x, p.y, p.z, float(kit.pack.parts[d].idx) + clampf(float(k.r), 0.05, 0.95)))
	while arr.size() > CRACK_SLOTS:
		arr.remove_at(0)
	var n := arr.size()
	while arr.size() < CRACK_SLOTS:
		arr.append(Vector4.ZERO)
	for m: ShaderMaterial in kit.glass_materials():
		m.set_shader_parameter("crack_at", arr)
		m.set_shader_parameter("crack_n", n)
	var dead_sides := {}
	for side: String in ["l", "r"]:
		if dead.has("lamp_head_" + side):
			dead_sides["PoolLight_" + side] = true
	kit.set_pool_dead(dead_sides)


## A part is not on the car: off it by the record, or a child of one.
func _gone(id: String) -> bool:
	var k := id
	for i in 6:
		if state.parts.has(k) and state.off_car(k):
			return true
		k = str((kit.pack.parts[k].mount as Dictionary).get("parent", ""))
		if k == "":
			return false
	return false


func _mask(ids: Array[String]) -> Vector4i:
	var w := [0, 0, 0, 0]
	for id in ids:
		var ix := int(kit.pack.parts[id].idx)
		w[ix / 30] = int(w[ix / 30]) | (1 << (ix % 30))
	return Vector4i(w[0], w[1], w[2], w[3])


## How a part hangs: its pivot and axis in the Lean frame, its stops, its spring and what drives it.
func _swing_of(id: String) -> Dictionary:
	var p: Dictionary = kit.pack.parts[id]
	var m: Dictionary = p.mount
	var br := str(p.damage.breaks)
	var box := BodyPack.part_aabb(p)
	box.position += kit.offset
	var s := {"at": kit.pivot_of(id), "th": 0.0, "om": 0.0, "target": 0.0, "k": 40.0, "c": 4.0, "lo": 0.0, "hi": deg_to_rad(60.0),
		"mode": br, "parent": ""}
	if str(m.kind) == "hinge":
		s.pivot = kit.pivot_of(id)
		s.axis = (m.axis as Vector3).normalized()
		s.hi = deg_to_rad(float((m.limits_deg as Array)[1]))
		match br:
			"swing_fall":
				s.k = 29.0
				s.c = 3.2
				s.hi = minf(s.hi, deg_to_rad(DOOR_MAX_DEG))
			"flap_fly":
				s.k = 40.0
				s.c = 4.4
			"bounce_fall":
				s.k = 0.0
				s.c = 1.5
			"fold_fall":
				s.k = 30.0
				s.c = 3.0
				s.target = minf(deg_to_rad(65.0), s.hi)
		return s
	var end := int(state.parts[id].end) if state.parts.has(id) else 1
	if end == 0:
		end = 1
	if br == "fold_fall":
		# a clipped mirror folds back about its foot (the box face toward the car)
		var inner := box.end.x if box.get_center().x < 0.0 else box.position.x
		s.pivot = Vector3(inner, box.get_center().y, box.get_center().z)
		s.axis = Vector3.UP if box.get_center().x < 0.0 else Vector3.DOWN
		s.k = 30.0
		s.c = 3.0
		s.target = deg_to_rad(60.0)
		s.hi = deg_to_rad(80.0)
		return s
	# a clipped part hangs from its last clip at one end (end 1: its right end; its left end drops), about the car's
	# length axis; a plate from one screw at its top corner swings as a pendulum
	var plate := id.begins_with("plate")
	var x := box.end.x if end > 0 else box.position.x
	var y := box.end.y if plate else lerpf(box.position.y, box.end.y, 0.7)
	s.pivot = Vector3(x, y, box.get_center().z)
	s.axis = Vector3.BACK if end > 0 else Vector3.FORWARD
	if plate:
		s.k = 0.0
		s.c = 1.2
		s.hi = deg_to_rad(88.0)
		s.mode = "pendulum"
	else:
		s.k = 60.0
		s.c = 4.0
		s.hi = _ground_limit(id, s.pivot, s.axis)
		s.target = minf(Hang.sag_target(float(state.parts[id].hold)), s.hi)
	return s


## The most a clipped part may turn before its lowest point is GROUND_CLEAR over the ground (the car level at rest).
func _ground_limit(id: String, piv: Vector3, axis: Vector3) -> float:
	var vs: PackedVector3Array = (kit.pack.parts[id].levels[0] as Dictionary).verts
	var step := maxi(1, vs.size() / 400)
	var pts := PackedVector3Array()
	for i in range(0, vs.size(), step):
		pts.append(vs[i] + kit.offset - piv)
	var lo := 0.0
	var hi := deg_to_rad(25.0)
	if _lowest(pts, piv, axis, hi) >= GROUND_CLEAR:
		return hi
	for i in 14:
		var mid := (lo + hi) * 0.5
		if _lowest(pts, piv, axis, mid) >= GROUND_CLEAR:
			lo = mid
		else:
			hi = mid
	return lo


static func _lowest(pts: PackedVector3Array, piv: Vector3, axis: Vector3, th: float) -> float:
	var b := Basis(axis, th)
	var low := INF
	for q: Vector3 in pts:
		low = minf(low, piv.y + (b * q).y)
	return low


## The hanging parts' nodes made again for the set that hangs now: each part apart with the hanging parts below it
## left out (they have their own nodes, put under its node).
func _rebuild_nodes() -> void:
	for id: String in kit.nodes.keys():
		kit.rejoin(id)
	var order: Array = kit.pack.order
	for id: String in order:
		if not swing.has(id):
			continue
		var ex: Array[String] = []
		for c: String in BodyPack.children(kit.pack, id):
			if swing.has(c):
				ex.append(c)
		kit.part_node(id, ex)
		var par := str((kit.pack.parts[id].mount as Dictionary).get("parent", ""))
		swing[id].parent = ""
		for i in 6:
			if par == "":
				break
			if swing.has(par):
				swing[id].parent = par
				break
			par = str((kit.pack.parts[par].mount as Dictionary).get("parent", ""))
	for id: String in swing:
		var pid := str(swing[id].parent)
		if pid != "" and kit.nodes.has(pid):
			var n: Node3D = kit.nodes[id]
			n.reparent(kit.nodes[pid] as Node3D, false)
	_relist()
	_pose_all()


## The hanging parts as a typed list for the tick, and how many flap.
var _list: Array[Swing] = []
var _flaps := 0
func _relist() -> void:
	_list.clear()
	_flaps = 0
	for id: String in swing:
		_list.append(swing[id])
		if (swing[id] as Swing).mode == M_FLAP:
			_flaps += 1


func _pose_all() -> void:
	for id: String in swing:
		_pose(id)


func _pose(id: String) -> void:
	if not kit.nodes.has(id):
		return
	var s: Swing = swing[id]
	var xf := Hang.pose(s.pivot, s.axis, s.th, s.at)
	if s.parent != "":
		xf = Transform3D(Basis.IDENTITY, -(swing[s.parent] as Swing).at) * xf
	(kit.nodes[id] as Node3D).transform = xf


## One sim tick of the hanging parts: the car's specific force in the Lean frame, each part's spring step (hang.gd's
## step and drive written out in place: a call each cost more than its maths), its pose.
func step(dt: float) -> void:
	var v := vehicle.linear_velocity
	if swing.is_empty() or dt <= 0.0:
		_v_prev = v
		return
	var t0 := Time.get_ticks_usec()
	_time += dt
	var lb := lean.global_transform.basis
	var f: Vector3 = (Vector3(0.0, -9.8, 0.0) - (v - _v_prev) / dt) * lb
	_v_prev = v
	var pert := f + Vector3(0.0, 9.8, 0.0)
	var fwd := -v.dot(lb.z)
	var kmh := absf(fwd) * 3.6
	var fly := ""
	var flutter := 0.0 if _flaps == 0 else FLUTTER * smoothstep(40.0, 90.0, kmh) * (sin(_time * 11.0) + 0.6 * sin(_time * 17.3 + 1.0))
	for s: Swing in _list:
		var ax := s.axis
		var r := s.r0.rotated(ax, s.th) if s.th != 0.0 else s.r0
		var ff := f if s.mode == M_GRAVITY else pert
		var rp := r - ax * r.dot(ax)
		var drv := r.cross(ff).dot(ax) / maxf(rp.length_squared(), 0.0025)
		var target := s.target
		if s.mode == M_DOOR:
			drv -= DOOR_AERO * fwd * absf(fwd) * sin(s.th)
		elif s.mode == M_FLAP:
			target = Hang.flap_target(kmh)
			drv += flutter
			if kmh > FLY_KMH:
				fly = s.id
		var om := s.om + (s.k * (target - s.th) - s.c * s.om + drv) * dt
		var th := s.th + om * dt
		if th < s.lo:
			th = s.lo
			if om < 0.0:
				om = -om * 0.25
		elif th > s.hi:
			th = s.hi
			if om > 0.0:
				om = -om * 0.25
		s.th = th
		s.om = om
	math_us += Time.get_ticks_usec() - t0
	_fast_s = _fast_s + dt if fly != "" else 0.0
	_pose_all()
	hang_us += Time.get_ticks_usec() - t0
	hang_ticks += 1
	if fly != "" and _fast_s >= FLY_HOLD_S:
		_fast_s = 0.0
		var ch := state.set_hold(fly, 0.0)
		if not ch.is_empty():
			_apply([ch] as Array[Dictionary])


const M_SPRING := 0
const M_DOOR := 1
const M_FLAP := 2
const M_GRAVITY := 3


## One hanging part's motion, typed (the tick reads it).
class Swing:
	var id := ""
	var pivot := Vector3.ZERO
	var axis := Vector3.BACK
	var at := Vector3.ZERO
	var r0 := Vector3.ZERO
	var th := 0.0
	var om := 0.0
	var target := 0.0
	var k := 40.0
	var c := 4.0
	var lo := 0.0
	var hi := 1.0
	var mode := 0
	var kind := ""
	var parent := ""


func _make(id: String) -> Swing:
	var d := _swing_of(id)
	var s := Swing.new()
	s.id = id
	s.pivot = d.pivot
	s.axis = d.axis
	s.at = d.at
	s.r0 = _centre(id) - (d.pivot as Vector3)
	s.target = float(d.target)
	s.k = float(d.k)
	s.c = float(d.c)
	s.lo = float(d.lo)
	s.hi = float(d.hi)
	s.kind = str(d.mode)
	s.mode = {"swing_fall": M_DOOR, "flap_fly": M_FLAP, "bounce_fall": M_GRAVITY, "pendulum": M_GRAVITY}.get(s.kind, M_SPRING)
	return s


## A part's centre in the Lean frame (its box), cached.
var _centres := {}
func _centre(id: String) -> Vector3:
	if not _centres.has(id):
		var box := BodyPack.part_aabb(kit.pack.parts[id])
		_centres[id] = box.get_center() + kit.offset
	return _centres[id]


## A shattered pane: one burst of shards from its box, thrown out of the car.
func _shatter(id: String) -> void:
	if not vehicle.is_inside_tree():
		return
	var box := BodyPack.part_aabb(kit.pack.parts[id])
	box.position += kit.offset
	var lx := lean.global_transform
	var c := lx * box.get_center()
	var out := lx.basis * Vector3(signf(box.get_center().x) if absf(box.get_center().x) > 0.3 else 0.0, 0.2, 0.0 if absf(box.get_center().x) > 0.3 else signf(box.get_center().z - 1.0))
	var n := clampi(int(box.size.x * box.size.y * 40.0 + box.size.y * box.size.z * 40.0 + box.size.x * box.size.z * 40.0), 10, Debris.SHARD_MAX)
	Debris.burst(_world(), c, lx.basis.get_scale() * box.size * 0.35, out.normalized(), vehicle.linear_velocity, lx.origin.y, n)


## A fallen part (and its children still on it) as a loose piece in the world, from where it is drawn now.
func _drop(id: String) -> void:
	var xf_lean: Transform3D = Transform3D(Basis.IDENTITY, kit.pivot_of(id))
	if kit.nodes.has(id):
		var n: Node3D = kit.nodes[id]
		xf_lean = lean.global_transform.affine_inverse() * n.global_transform
	# the children hanging on it go with it
	for c: String in BodyPack.children(kit.pack, id):
		swing.erase(c)
	swing.erase(id)
	if not vehicle.is_inside_tree():
		return
	var ids: Array[String] = [id]
	for c: String in BodyPack.children(kit.pack, id):
		# a child already off on its own (fallen before, shattered) is not on the piece
		var own_off := state.parts.has(c) and (state.fallen(c) or (bool(state.parts[c].glass) and state.bits(c) == PartState.GONE
			and str(state.parts[c].breaks) == "crack_shatter"))
		if not own_off:
			ids.append(c)
	var mats: Array = kit.free_materials().map(func(m: ShaderMaterial) -> ShaderMaterial:
		var d := m.duplicate() as ShaderMaterial
		d.set_shader_parameter("part_hide", Vector4i.ZERO)
		return d)
	var meshes: Array = kit.part_meshes(id, ids, mats[0], mats[1])
	var world := lean.global_transform * xf_lean
	var box := BodyPack.part_aabb(kit.pack.parts[id])
	box.position += kit.offset - kit.pivot_of(id)
	var com: Vector3 = lean.global_transform * (box.get_center() + (kit.pivot_of(id) as Vector3))
	var v := vehicle.linear_velocity + vehicle.angular_velocity.cross(com - vehicle.global_position)
	var down := -lean.global_transform.basis.y
	var kick := down * 0.6 + lean.global_transform.basis * Vector3(signf(box.get_center().x + kit.pivot_of(id).x) * 0.3, 0.0, 0.0)
	if str(kit.pack.parts[id].damage.breaks) == "flap_fly":
		kick = lean.global_transform.basis * Vector3(0.0, 4.0, 1.5)
	var mass := float(kit.pack.parts[id].damage.get("mass_kg", 2.0))
	# a tumble that depends on the part (no random draw: a replay gives the same piece)
	var h := float(hash(id) % 1000) / 1000.0
	var spin := lean.global_transform.basis * Vector3(h - 0.5, 0.6 - h, 0.3) * 2.0
	Debris.spawn(_world(), id, meshes, world, box, mass, v + kick, spin)


func _world() -> Node:
	var sc := vehicle.get_tree().current_scene
	return sc if sc != null else vehicle.get_parent()


## Hanging parts now: {id: {deg, targetDeg, mode, parent, pivot}}, the cost and the loose pieces.
func report() -> Dictionary:
	var h := {}
	for id: String in swing:
		var s: Swing = swing[id]
		var pv: Vector3 = s.pivot
		h[id] = {"deg": snappedf(rad_to_deg(s.th), 0.01), "targetDeg": snappedf(rad_to_deg(s.target), 0.01), "hiDeg": snappedf(rad_to_deg(s.hi), 0.01),
			"mode": s.kind, "parent": s.parent, "pivot": [snappedf(pv.x, 0.001), snappedf(pv.y, 0.001), snappedf(pv.z, 0.001)],
			"lowestM": snappedf(_lowest_now(id), 0.001)}
	var r := state.report()
	r["hanging"] = h
	r["events"] = events.duplicate()
	r["debris"] = Debris.report()
	r["cost"] = {"hangUsPerTick": snappedf(float(hang_us) / maxf(1.0, float(hang_ticks)), 0.001), "mathUsPerTick": snappedf(float(math_us) / maxf(1.0, float(hang_ticks)), 0.001), "ticks": hang_ticks}
	return r


## The lowest point of a hanging part over the Lean frame's ground (m).
func _lowest_now(id: String) -> float:
	if not kit.nodes.has(id):
		return NAN
	var n: Node3D = kit.nodes[id]
	var xf := lean.global_transform.affine_inverse() * n.global_transform
	var box := BodyPack.part_aabb(kit.pack.parts[id])
	box.position += kit.offset - kit.pivot_of(id)
	var low := INF
	for i in 8:
		low = minf(low, (xf * box.get_endpoint(i)).y)
	return low


func pack() -> PackedByteArray:
	return state.pack()


func unpack(b: PackedByteArray) -> bool:
	if not state.unpack(b):
		return false
	refresh()
	return true
