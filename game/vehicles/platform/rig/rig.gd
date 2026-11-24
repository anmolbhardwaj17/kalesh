## The visible running gear of a platform car (P2-326, harness/design/VEHICLE_PLATFORM.md sections 4 and 9): real
## moving parts under the vehicle's Lean node, posed every sim tick from the physics (vehicle.gd _update_wheels).
## - Per wheel a hub node at the physics wheel centre: front hubs steer (each by its own Ackermann angle), rear hubs
##   tilt with the axle beam. Under it the wheel (tyre, rim, disc; rig_wheel.gd) spins at the physics wheel spin;
##   a front hub also carries the knuckle and caliper, which steer and do not spin.
## - Front corners: the lower and upper arms swing about their frame pivots to the knuckle's ball joints; the coil and
##   damper stand on the lower arm and stretch to the frame tower.
## - Rear: the axle beam between the two rear hubs, a coil and damper on each end, the prop shaft from the gearbox to
##   the pinion.
## - The frame (rails, cross members, towers, engine and gearbox, tank): one static mesh.
## 17 draw calls for four wheels. Arms, springs, frame, prop and knuckles hide past HIDE_M and cast no shadow; the
## wheels cast shadows. One vehicle_b material for every part (vertex colour, class and occlusion; rig_geo.gd).
## No class_name: loaded by path.
extends RefCounted

const Layout := preload("res://vehicles/platform/rig/rig_layout.gd")
const Wheel := preload("res://vehicles/platform/rig/rig_wheel.gd")
const Parts := preload("res://vehicles/platform/rig/rig_parts.gd")
const SHADER := preload("res://vehicles/shaders/vehicle_b.gdshader")
const HIDE_M := 25.0

var L: Dictionary = {}
var root: Node3D
## Per wheel: the hub node (posed), its spinning wheel mesh.
var hubs: Array[Node3D] = []
var wheels: Array[MeshInstance3D] = []
## Front wheel index -> knuckle mesh, [lower arm, upper arm] and coilover; rear wheel index -> coilover.
var knuckles := {}
var arms := {}
var coils := {}
var beam: MeshInstance3D
var prop: MeshInstance3D
var frame: MeshInstance3D
## The drawn spin rate of each wheel (rad/s, positive rolling forward) from the last two poses: what the eye sees.
var drawn_rate := PackedFloat32Array()
## The ride lengths the meshes are built at (scaled to the posed length): per arm, coil and the prop.
var _arm_len := {}
var _coil_len := {}
var _prop_len := 1.0
var _pos := PackedVector3Array()
var _yaw := PackedFloat32Array()
var _angle := PackedFloat32Array()
var _last_angle := PackedFloat32Array()
var _mat: ShaderMaterial


## True when the tune is a platform car (its fit report rides on it): it draws the running gear.
static func wants(t: Resource) -> bool:
	return t != null and t.has_meta("platform_fit") and t.wheels.size() == 4


## Builds the running gear under lean from the tune and answers the hub nodes in wheel order.
func build(lean: Node3D, t: Resource) -> Array[Node3D]:
	L = Layout.from_tune(t)
	root = Node3D.new()
	root.name = "RunningGear"
	lean.add_child(root)
	_mat = ShaderMaterial.new()
	_mat.shader = SHADER
	_mat.resource_name = "veh_rig"
	_mat.set_shader_parameter("paint", Color(0, 0, 0, 0))
	_mat.set_shader_parameter("wear", 0.0)
	var n: int = (L.hubs as Array).size()
	for arr in [_yaw, _angle, _last_angle, drawn_rate]:
		arr.resize(n)
		arr.fill(0.0)
	_pos.resize(n)
	var design := str(L.rim) if str(L.rim) in Wheel.RIMS else Wheel.RIMS[0]
	var wheel_r := Wheel.wheel(L, design, false).mesh(_mat, "rig_wheel_r")
	var wheel_l := Wheel.wheel(L, design, true).mesh(_mat, "rig_wheel_l")
	for i in n:
		var h: Vector3 = L.hubs[i]
		_pos[i] = h
		var left := h.x < 0.0
		var hub := Node3D.new()
		hub.name = "Hub%d" % i
		hub.position = h
		root.add_child(hub)
		hubs.append(hub)
		var wm := _mi("Wheel", wheel_l if left else wheel_r, true, false)
		hub.add_child(wm)
		wheels.append(wm)
	for i: int in L.front:
		var left: bool = (L.hubs[i] as Vector3).x < 0.0
		var k := _mi("Knuckle", Wheel.knuckle(L, left).mesh(_mat, "rig_knuckle"), false, true)
		hubs[i].add_child(k)
		knuckles[i] = k
		var c: Dictionary = L.corners[i]
		var pose := Layout.front_pose(c, L.hubs[i])
		var lo_len := _xy_len((pose.lbj as Vector3) - (c.lowerPivot as Vector3))
		var up_len := _xy_len((pose.ubj as Vector3) - (c.upperPivot as Vector3))
		_arm_len[i] = [lo_len, up_len]
		var la := _mi("LowerArm%d" % i, Parts.arm(lo_len, Layout.LOWER_SPREAD, true, lo_len * float(c.coilFrac)).mesh(_mat, "rig_arm_lower"), false, true)
		var ua := _mi("UpperArm%d" % i, Parts.arm(up_len, Layout.UPPER_SPREAD, false).mesh(_mat, "rig_arm_upper"), false, true)
		root.add_child(la)
		root.add_child(ua)
		arms[i] = [la, ua]
		_coil_len[i] = float(pose.coilLen)
		var cm := _mi("Coil%d" % i, Parts.coilover(_coil_len[i], false).mesh(_mat, "rig_coil_front"), false, true)
		root.add_child(cm)
		coils[i] = cm
	var rl: Array = L.rear
	var bf := Layout.beam_frame(L.hubs[rl[0]], L.hubs[rl[1]]) if rl.size() == 2 else Transform3D.IDENTITY
	beam = _mi("AxleBeam", Parts.beam(L).mesh(_mat, "rig_beam"), false, false)
	root.add_child(beam)
	for i: int in rl:
		var p := Layout.rear_pose(L.rearSprings[i], bf)
		_coil_len[i] = float(p.coilLen)
		var cm := _mi("Coil%d" % i, Parts.coilover(_coil_len[i], true).mesh(_mat, "rig_coil_rear"), false, true)
		root.add_child(cm)
		coils[i] = cm
	_prop_len = (L.gearboxOut as Vector3).distance_to(bf * Layout.PINION)
	prop = _mi("PropShaft", Parts.prop(_prop_len).mesh(_mat, "rig_prop"), false, true)
	root.add_child(prop)
	frame = _mi("Frame", Parts.frame(L).mesh(_mat, "rig_frame"), false, true)
	root.add_child(frame)
	pose(0.0)
	return hubs


## One wheel's state for the next pose: its centre in the Lean frame, its steer (radians about up, positive turns
## left as Basis(UP) does) and its spin angle (radians about its axle, negative rolling forward). With dt >= 0 (the
## last wheel of a tick) every part is posed.
func set_wheel(i: int, lean_pos: Vector3, yaw: float, angle: float, dt := -1.0) -> void:
	_pos[i] = lean_pos
	_yaw[i] = yaw
	_angle[i] = angle
	if dt >= 0.0:
		pose(dt)


## Poses every part from the wheel states (dt: the sim step since the last pose, for the drawn spin rate).
func pose(dt: float) -> void:
	var rl: Array = L.rear
	var bf := Layout.beam_frame(_pos[rl[0]], _pos[rl[1]]) if rl.size() == 2 else Transform3D.IDENTITY
	for i in hubs.size():
		var hub := hubs[i]
		hub.position = _pos[i]
		hub.basis = bf.basis if i in rl else Basis(Vector3.UP, _yaw[i])
		wheels[i].basis = Basis(Vector3.RIGHT, _angle[i])
		if dt > 0.0:
			drawn_rate[i] = -wrapf(_angle[i] - _last_angle[i], -PI, PI) / dt
		_last_angle[i] = _angle[i]
	for i: int in L.front:
		var c: Dictionary = L.corners[i]
		var p := Layout.front_pose(c, _pos[i])
		var pair: Array = arms[i]
		(pair[0] as Node3D).transform = Transform3D(Layout.aim_arm(c.lowerPivot, p.lbj, _arm_len[i][0]), c.lowerPivot)
		(pair[1] as Node3D).transform = Transform3D(Layout.aim_arm(c.upperPivot, p.ubj, _arm_len[i][1]), c.upperPivot)
		(coils[i] as Node3D).transform = Transform3D(Layout.aim_y(p.seat, p.top, _coil_len[i]), p.seat)
	beam.transform = bf
	for i: int in rl:
		var p := Layout.rear_pose(L.rearSprings[i], bf)
		(coils[i] as Node3D).transform = Transform3D(Layout.aim_y(p.seat, p.top, _coil_len[i]), p.seat)
	var go: Vector3 = L.gearboxOut
	prop.transform = Transform3D(Layout.aim_y(go, bf * Layout.PINION, _prop_len), go)


## The drawn coil length of a wheel's spring (metres, from the posed mesh: its two ends in the world).
func drawn_coil_len(i: int) -> float:
	var mi: Node3D = coils[i]
	var g := mi.global_transform
	return g.origin.distance_to(g * Vector3(0, float(_coil_len[i]), 0))


## The coil length the physics gives a wheel's spring: the corner posed from the physics wheel centres (Lean frame).
func physics_coil_len(i: int, centres: PackedVector3Array) -> float:
	if knuckles.has(i):
		return float(Layout.front_pose(L.corners[i], centres[i]).coilLen)
	var rl: Array = L.rear
	return float(Layout.rear_pose(L.rearSprings[i], Layout.beam_frame(centres[rl[0]], centres[rl[1]])).coilLen)


## The drawn tyre's radius at the tread (from its mesh).
func tyre_radius() -> float:
	return wheels[0].mesh.get_aabb().size.y * 0.5


## Triangles and draw calls: one wheel, the running gear without the wheels, every part, and the draw calls of the
## bare chassis (every visible part's surfaces).
func stats() -> Dictionary:
	var parts := {}
	var gear := 0
	var calls := 0
	for mi: MeshInstance3D in _meshes():
		var tri := _tris(mi.mesh)
		var key := str(mi.mesh.resource_name)
		parts[key] = int(parts.get(key, 0)) + tri
		if not mi in wheels:
			gear += tri
		if mi.is_visible_in_tree():
			calls += mi.mesh.get_surface_count()
	return {"wheelTris": _tris(wheels[0].mesh), "gearTris": gear, "drawCalls": calls, "parts": parts, "meshes": _meshes().size()}


func _meshes() -> Array[MeshInstance3D]:
	var out: Array[MeshInstance3D] = []
	for n in root.find_children("*", "MeshInstance3D", true, false):
		out.append(n as MeshInstance3D)
	return out


static func _tris(m: Mesh) -> int:
	var n := 0
	for s in m.get_surface_count():
		var a := m.surface_get_arrays(s)
		var ix: PackedInt32Array = a[Mesh.ARRAY_INDEX]
		n += ix.size() / 3 if ix.size() > 0 else (a[Mesh.ARRAY_VERTEX] as PackedVector3Array).size() / 3
	return n


func _mi(nm: String, mesh: Mesh, shadow: bool, hide_far: bool) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	mi.name = nm
	mi.mesh = mesh
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if shadow else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	if hide_far:
		mi.visibility_range_end = HIDE_M
	return mi


static func _xy_len(d: Vector3) -> float:
	return Vector2(d.x, d.y).length()
