## The visible running gear of a platform car (P2-326, harness/design/VEHICLE_PLATFORM.md sections 4 and 9): real
## moving parts under the vehicle's Lean node, posed every sim tick from the physics (vehicle.gd _update_wheels).
## - Per wheel a hub node at the physics wheel centre: front hubs steer (each by its own Ackermann angle), rear hubs
##   tilt with the axle beam. Under it the wheel (tyre, rim, disc; rig_wheel.gd) spins at the physics wheel spin;
##   a front hub also carries the knuckle and caliper, which steer and do not spin.
## - Front corners: the lower and upper arms swing about their frame pivots to the knuckle's ball joints; the coil and
##   damper stand on the lower arm and stretch to the frame tower.
## - Rear: the axle beam between the two rear hubs, a coil and damper on each end, the prop shaft from the gearbox to
##   the pinion.
## - The frame (rails, cross members, towers, engine and gearbox, tank) and the exhaust (rig_exhaust.gd): one static
##   mesh.
## An imported body (P2-335) brings its own tyre, rim and disc (on the wheel node) and caliper (on the hub; the
## knuckle is then built without its own): imported_wheels().
## 17 draw calls for four wheels. Arms, springs, frame, prop and knuckles hide past HIDE_M and cast no shadow; the
## wheels cast shadows. One vehicle_p material for every part (vertex colour, class and occlusion; rig_geo.gd; the
## rims in class 11 and some road grime since P2-329).
## The chassis file picks the rig (P2-527, rig_mono.gd): a monocoque car (mono_fwd, van_rwd) draws MacPherson struts and
## one lower arm a side in front, a twist beam (trailing arms, the cross beam, springs and dampers) or a live axle on
## leaf springs behind, drive shafts and no prop shaft on front drive, a short prop shaft on the rear drive van, and
## the front subframe, engine, gearbox and tank of rig_mono_parts.gd in place of the ladder frame. 19 or 20 draw calls.
## No class_name: loaded by path.
extends RefCounted

const Layout := preload("res://vehicles/platform/rig/rig_layout.gd")
const Wheel := preload("res://vehicles/platform/rig/rig_wheel.gd")
const Parts := preload("res://vehicles/platform/rig/rig_parts.gd")
const Exhaust := preload("res://vehicles/platform/rig/rig_exhaust.gd")
const Mono := preload("res://vehicles/platform/rig/rig_mono.gd")
const MonoParts := preload("res://vehicles/platform/rig/rig_mono_parts.gd")
const Steer := preload("res://vehicles/platform/rig/rig_steer.gd")
const Merge := preload("res://vehicles/platform/rig/rig_merge.gd")
const PackImport := preload("res://vehicles/platform/pack_import.gd")
## The platform shader (P2-329): rims in class 11, the gear's grime from the wear.
const SHADER := preload("res://vehicles/shaders/vehicle_p.gdshader")
const WEAR := 0.1
const HIDE_M := 25.0
## The farthest any part sits from the rig's root (metres): the margin of the pose levels.
const REACH_M := 3.5
enum { FULL, WHEELS, NONE }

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
## The monocoque rig's parts (P2-527): per front wheel its drive shaft, per rear wheel its twist beam arm or the rear
## half of its leaf, and its damper; their ride lengths.
var shafts := {}
var rear_arms := {}
var leaf_rear := {}
var dampers := {}
var _shaft_len := {}
var _arm2_len := {}
var _damper_len := {}
var _beam_len := 1.0
## The steering linkage (P2-530, rig_steer.gd): per front wheel its tie rod and ride length; the rack's last travel.
var tie_rods := {}
var rack: MeshInstance3D
var _tie_len := {}
var rack_travel := 0.0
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
## The pose level (P2-349): force_level >= 0 fixes it (FULL, WHEELS, NONE), else level() picks it from the camera;
## last_level is the one the last tick used. _dt is the sim time since the last pose.
## Wheel damage (P2-338, damage/wheel_damage.gd apply): each hub's lean (rad about +Z: a bent knuckle, its wheel,
## disc and caliper with it, the arms aimed at its turned ball joints) and each tyre's flat (m; 0 round: vehicle_p
## tyre_flat, the down way in the spinning wheel's frame set each pose).
var lean := PackedFloat64Array()
var flat := PackedFloat64Array()
var force_level := -1
var last_level := FULL
var _dt := 0.0
## The parts that hide past HIDE_M, drawn as one skinned mesh (P2-535, rig_merge.gd): {skeleton, mesh_instance, parts}.
var _far_parts: Array[MeshInstance3D] = []
var merged := {}
## The camera of this physics frame, shared by every rig (fetched once a frame).
static var _view_frame := -1
static var _view_ok := false
static var _view_pos := Vector3.ZERO
static var _view_planes: Array[Plane] = []


## True when the tune is a platform car (its fit report rides on it): it draws the running gear.
static func wants(t: Resource) -> bool:
	return t != null and t.has_meta("platform_fit") and t.wheels.size() == 4


## Builds the running gear under lean from the tune and answers the hub nodes in wheel order.
func build(lean: Node3D, t: Resource) -> Array[Node3D]:
	L = Layout.from_tune(t)
	var kinds := Mono.kinds(((t.get_meta("platform_fit") as Dictionary).get("rig", {}) as Dictionary))
	if kinds.frame == "monocoque":
		Mono.extend(L, kinds)
	else:
		L["kinds"] = kinds
	# the steering linkage (P2-530) on the monocoque rigs; the ladder rig's waits for its frame brackets (P2-530 follow-up)
	if kinds.frame == "monocoque":
		Steer.extend(L, float(t.max_steer), float(t.ackermann))
	root = Node3D.new()
	root.name = "RunningGear"
	lean.add_child(root)
	_mat = ShaderMaterial.new()
	_mat.shader = SHADER
	_mat.resource_name = "veh_rig"
	_mat.set_shader_parameter("paint", Color(0, 0, 0, 0))
	_mat.set_shader_parameter("wear", WEAR)
	# the build sheet's rim colour (P2-343): class 11 on the code wheel and the imported one alike
	var rc := str(((t.get_meta("build_sheet", {}) as Dictionary).get("sheet", {}) as Dictionary).get("rims", {}).get("colour", "")) if t.has_meta("build_sheet") else ""
	if rc != "":
		_mat.set_shader_parameter("rim_tint", Color.html(rc))
	var n: int = (L.hubs as Array).size()
	for arr in [_yaw, _angle, _last_angle, drawn_rate]:
		arr.resize(n)
		arr.fill(0.0)
	_pos.resize(n)
	var design := str(L.rim) if str(L.rim) in Wheel.RIMS else Wheel.RIMS[0]
	# an imported body's own wheels (P2-335, owner 2026-11-25): its tyre, rim and disc on these wheel nodes, its
	# caliper on the hub; the physics wheel stays the platform's
	var imp := imported_wheels(t)
	L["ownCalipers"] = imp.values().any(func(w: Dictionary) -> bool: return w.get("caliper") != null)
	var wheel_r: Mesh = imp.r.wheel if imp.has("r") else Wheel.wheel(L, design, false).mesh(_mat, "rig_wheel_r")
	var wheel_l: Mesh = imp.l.wheel if imp.has("l") else Wheel.wheel(L, design, true).mesh(_mat, "rig_wheel_l")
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
		# a rear hub's imported caliper is its own mesh (a front one rides in the knuckle's mesh: no extra draw call)
		var cal: Variant = (imp.l if left else imp.r).get("caliper") if imp.has("l" if left else "r") else null
		if cal != null and not (i in (L.front as Array)):
			hub.add_child(_mi("Caliper", cal, false, true))
	for i: int in L.front:
		var left: bool = (L.hubs[i] as Vector3).x < 0.0
		var side := "l" if left else "r"
		var cal_lv: Variant = imp[side].get("caliper_level") if imp.has(side) else null
		var kg := Wheel.knuckle(L, left, cal_lv == null)
		if cal_lv != null:
			_append(kg, cal_lv)
		if _strut():
			MonoParts.strut_lower(kg, L.corners[i])
		if L.has("steer"):
			Steer.steering_arm(kg, L.steer.corners[i])
		var k := _mi("Knuckle", kg.mesh(_mat, "rig_knuckle"), false, true)
		hubs[i].add_child(k)
		knuckles[i] = k
		if L.has("steer"):
			_tie_len[i] = float(L.steer.corners[i].len)
			var tr := _mi("TieRod%d" % i, Steer.tie_rod(_tie_len[i]).mesh(_mat, "rig_tie_rod"), false, true)
			root.add_child(tr)
			tie_rods[i] = tr
		var c: Dictionary = L.corners[i]
		var pose := Layout.front_pose(c, L.hubs[i])
		var lo_len := _xy_len((pose.lbj as Vector3) - (c.lowerPivot as Vector3))
		if _strut():
			# one lower arm; the strut's spring, rod and top mount ride on the hub (they steer with the knuckle)
			_arm_len[i] = [lo_len]
			var la1 := _mi("LowerArm%d" % i, Parts.arm(lo_len, Mono.LOWER_SPREAD, true, 0.0, Mono.LOWER_NECK).mesh(_mat, "rig_arm_lower"), false, true)
			root.add_child(la1)
			arms[i] = [la1]
			_coil_len[i] = float(Mono.strut_pose(c, (L.hubs[i] as Vector3).y).coilLen)
			var sm := _mi("Strut%d" % i, MonoParts.strut_upper(_coil_len[i]).mesh(_mat, "rig_strut"), false, true)
			hubs[i].add_child(sm)
			coils[i] = sm
			if bool(L.kinds.shafts):
				var inner: Vector3 = L.shaftInner.l if left else L.shaftInner.r
				_shaft_len[i] = inner.distance_to(L.hubs[i])
				var dm := _mi("DriveShaft%d" % i, MonoParts.drive_shaft(_shaft_len[i]).mesh(_mat, "rig_drive_shaft"), false, true)
				root.add_child(dm)
				shafts[i] = dm
			continue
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
	if L.kinds.rear == "twist_beam":
		_build_twist(rl)
	else:
		beam = _mi("AxleBeam", Parts.beam(L).mesh(_mat, "rig_beam"), false, false)
		root.add_child(beam)
	if L.kinds.rear == "leaf_axle":
		_build_leaves(rl, bf)
	for i: int in (rl if L.kinds.rear == "coil_axle" else []):
		var p := Layout.rear_pose(L.rearSprings[i], bf)
		_coil_len[i] = float(p.coilLen)
		var cm := _mi("Coil%d" % i, Parts.coilover(_coil_len[i], true).mesh(_mat, "rig_coil_rear"), false, true)
		root.add_child(cm)
		coils[i] = cm
	if bool(L.kinds.prop):
		_prop_len = (L.gearboxOut as Vector3).distance_to(bf * Layout.PINION)
		prop = _mi("PropShaft", Parts.prop(_prop_len).mesh(_mat, "rig_prop"), false, true)
		root.add_child(prop)
	# the exhaust hangs from the frame (P2-328): one static mesh with it
	var fg: RefCounted
	if L.kinds.frame == "monocoque":
		fg = MonoParts.frame(L)
	else:
		fg = Parts.frame(L)
		Exhaust.add(fg, L)
	if L.has("steer"):
		Steer.housing(fg, L)
		rack = _mi("RackEnds", Steer.rack_ends(L).mesh(_mat, "rig_rack"), false, true)
		root.add_child(rack)
	frame = _mi("Frame", fg.mesh(_mat, "rig_frame"), false, true)
	root.add_child(frame)
	# one draw call for every part that hides past HIDE_M (P2-535): the parts stay as hidden pose proxies
	merged = Merge.build(root, _far_parts, _mat, HIDE_M)
	pose(0.0)
	return hubs


## The imported body's wheels of a tune ({} for a code body): {r: {wheel, caliper}, l: {...}} meshes in the rig's
## material, from its pack (pack_import.gd).
func imported_wheels(t: Resource) -> Dictionary:
	var id := str(t.get_meta("body_pack", "")) if t.has_meta("body_pack") else ""
	# a build sheet's code rim (P2-343: steel_8, alloy_6) in place of the body's own wheel
	if t.has_meta("platform_fit") and ((t.get_meta("platform_fit") as Dictionary).get("rig", {}) as Dictionary).get("ownWheels", true) == false:
		return {}
	if not PackImport.exists(id):
		return {}
	var pk := PackImport.load_pack(id)
	var out := {}
	for side: String in (pk.get("wheels", {}) as Dictionary):
		var w: Dictionary = pk.wheels[side]
		if (w.levels as Array).is_empty():
			continue
		var cal: Array = w.get("caliper", [])
		out[side] = {"wheel": PackImport.wheel_mesh(w.levels[0], _mat, "imp_wheel_" + side),
			"caliper": PackImport.wheel_mesh(cal[0], _mat, "imp_caliper_" + side) if not cal.is_empty() else null,
			"caliper_level": cal[0] if not cal.is_empty() else null}
	return out


## A level's arrays added to a builder (the imported caliper into the knuckle's mesh), in the builder's own frame.
static func _append(g: RefCounted, lv: Dictionary) -> void:
	var base: int = (g.verts as PackedVector3Array).size()
	g.verts.append_array(lv.verts)
	g.norms.append_array(lv.norms)
	g.cols.append_array(lv.cols)
	g.uv2s.append_array(lv.uv2s)
	for i: int in lv.idx:
		g.idx.append(base + i)


## One wheel's state for the next pose: its centre in the Lean frame, its steer (radians about up, positive turns
## left as Basis(UP) does) and its spin angle (radians about its axle, negative rolling forward). With dt >= 0 (the
## last wheel of a tick) the rig is posed at the level the camera needs (level()).
func set_wheel(i: int, lean_pos: Vector3, yaw: float, angle: float, dt := -1.0) -> void:
	_pos[i] = lean_pos
	_yaw[i] = yaw
	_angle[i] = angle
	if dt >= 0.0:
		_dt += dt
		var lv := level()
		last_level = lv
		if lv != NONE:
			pose(_dt, lv == WHEELS)
			_dt = 0.0


## How much of the rig a tick poses (P2-349: posing every part of every car every tick cost about 0.02 ms a car):
## FULL when the camera is within HIDE_M plus the rig's reach, WHEELS (hubs and wheels; the other parts are hidden
## that far out) past it, NONE when the car is outside the camera's view by more than its reach. No camera (tests,
## headless tools) poses FULL. force_level >= 0 fixes the level (the cost probe's A/B).
func level() -> int:
	if force_level >= 0:
		return force_level
	if root == null or not root.is_inside_tree():
		return FULL
	var f := Engine.get_physics_frames()
	if f != _view_frame:
		_view_frame = f
		var cam := root.get_viewport().get_camera_3d()
		_view_ok = cam != null
		if _view_ok:
			_view_pos = cam.global_position
			_view_planes = cam.get_frustum()
	if not _view_ok:
		return FULL
	var p := root.global_position
	if p.distance_squared_to(_view_pos) <= (HIDE_M + REACH_M) * (HIDE_M + REACH_M):
		return FULL
	for pl: Plane in _view_planes:
		if pl.distance_to(p) > REACH_M:
			return NONE
	return WHEELS


## Drops the camera fetched this physics frame (a test that moves its camera within one frame).
static func forget_view() -> void:
	_view_frame = -1


## Poses the parts from the wheel states (dt: the sim time since the last pose, for the drawn spin rate); wheels_only
## poses the hubs and wheels and leaves the parts that hide past HIDE_M as they were.
func pose(dt: float, wheels_only := false) -> void:
	var rl: Array = L.rear
	var bf := Layout.beam_frame(_pos[rl[0]], _pos[rl[1]]) if rl.size() == 2 else Transform3D.IDENTITY
	var bent := not lean.is_empty()
	for i in hubs.size():
		var hb := bf.basis if i in rl else Basis(Vector3.UP, _yaw[i])
		if bent and lean[i] != 0.0:
			hb = hb * Basis(Vector3.BACK, lean[i])
		hubs[i].transform = Transform3D(hb, _pos[i])
		wheels[i].basis = Basis(Vector3.RIGHT, _angle[i])
		if bent and flat[i] > 0.0:
			# the way down (the Lean frame's) in the spinning wheel's own frame, and the squashed hub height
			var dn := (hb * wheels[i].basis).inverse() * Vector3.DOWN
			wheels[i].set_instance_shader_parameter("tyre_flat", Vector4(dn.x, dn.y, dn.z, _tyre_r - flat[i]))
		if dt > 0.0:
			drawn_rate[i] = -wrapf(_angle[i] - _last_angle[i], -PI, PI) / dt
		_last_angle[i] = _angle[i]
	if wheels_only:
		return
	if rack != null:
		_pose_steer()
	for i: int in L.front:
		var c: Dictionary = L.corners[i]
		var p := Layout.front_pose(c, _pos[i], Basis(Vector3.BACK, lean[i]) if bent else Basis.IDENTITY)
		var pair: Array = arms[i]
		(pair[0] as Node3D).transform = Transform3D(Layout.aim_arm(c.lowerPivot, p.lbj, _arm_len[i][0]), c.lowerPivot)
		if pair.size() == 1:
			var sp := Mono.strut_pose(c, _pos[i].y)
			(coils[i] as Node3D).transform = Transform3D(Layout.aim_y(sp.seat, sp.top, _coil_len[i]), sp.seat)
			if shafts.has(i):
				var inner: Vector3 = L.shaftInner.l if _pos[i].x < 0.0 else L.shaftInner.r
				(shafts[i] as Node3D).transform = Transform3D(Layout.aim_y(inner, _pos[i], _shaft_len[i]), inner)
			continue
		(pair[1] as Node3D).transform = Transform3D(Layout.aim_arm(c.upperPivot, p.ubj, _arm_len[i][1]), c.upperPivot)
		(coils[i] as Node3D).transform = Transform3D(Layout.aim_y(p.seat, p.top, _coil_len[i]), p.seat)
	if L.kinds.rear == "twist_beam":
		_pose_twist(rl)
	else:
		beam.transform = bf
	if L.kinds.rear == "leaf_axle":
		_pose_leaves(rl, bf)
	elif L.kinds.rear == "coil_axle":
		for i: int in rl:
			var p := Layout.rear_pose(L.rearSprings[i], bf)
			(coils[i] as Node3D).transform = Transform3D(Layout.aim_y(p.seat, p.top, _coil_len[i]), p.seat)
	if prop != null:
		var go: Vector3 = L.gearboxOut
		prop.transform = Transform3D(Layout.aim_y(go, bf * Layout.PINION, _prop_len), go)
	Merge.sync(merged, root)


## The wheel damage onto the rig (P2-338): each hub's lean and each tyre's flat (m); a tyre made round again clears its
## squash.
func set_damage(lean_rad: PackedFloat64Array, flat_m: PackedFloat64Array) -> void:
	if _tyre_r <= 0.0:
		_tyre_r = tyre_radius()
	var any := false
	for i in lean_rad.size():
		if lean_rad[i] != 0.0 or flat_m[i] != 0.0:
			any = true
		if flat_m[i] == 0.0 and i < wheels.size():
			wheels[i].set_instance_shader_parameter("tyre_flat", Vector4.ZERO)
	lean = lean_rad if any else PackedFloat64Array()
	flat = flat_m if any else PackedFloat64Array()
	pose(0.0)


var _tyre_r := 0.0


## The drawn coil length of a wheel's spring (metres, from the posed mesh: its two ends in the world).
func drawn_coil_len(i: int) -> float:
	var mi: Node3D = coils[i]
	var g := mi.global_transform
	return g.origin.distance_to(g * Vector3(0, float(_coil_len[i]), 0))


## The coil length the physics gives a wheel's spring: the corner posed from the physics wheel centres (Lean frame).
func physics_coil_len(i: int, centres: PackedVector3Array) -> float:
	if knuckles.has(i):
		if _strut():
			return float(Mono.strut_pose(L.corners[i], centres[i].y).coilLen)
		return float(Layout.front_pose(L.corners[i], centres[i]).coilLen)
	var rl: Array = L.rear
	var bf := Layout.beam_frame(centres[rl[0]], centres[rl[1]])
	if L.kinds.rear == "twist_beam":
		return float(Mono.twist_pose(L.twist[i], centres[i]).coilLen)
	if L.kinds.rear == "leaf_axle":
		return float(Mono.leaf_pose(L.leaves[i], bf).coilLen)
	return float(Layout.rear_pose(L.rearSprings[i], bf).coilLen)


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
		# the merged mesh (P2-535) draws the hidden parts: its call counts, its triangles are the parts' own
		if not merged.is_empty() and mi == merged.mesh_instance:
			if mi.is_visible_in_tree():
				calls += mi.mesh.get_surface_count()
			continue
		var tri := _tris(mi.mesh)
		var key := str(mi.mesh.resource_name)
		parts[key] = int(parts.get(key, 0)) + tri
		if not mi in wheels:
			gear += tri
		if mi.is_visible_in_tree():
			calls += mi.mesh.get_surface_count()
	return {"wheelTris": _tris(wheels[0].mesh), "gearTris": gear, "drawCalls": calls, "parts": parts, "meshes": _meshes().size(),
		"kinds": L.kinds}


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
		_far_parts.append(mi)
	return mi


static func _xy_len(d: Vector3) -> float:
	return Vector2(d.x, d.y).length()


func _strut() -> bool:
	return str((L.get("kinds", {}) as Dictionary).get("front", "")) == "strut"


## The twist beam (P2-527): an arm per rear wheel, the cross beam, a spring and a damper a side.
func _build_twist(rl: Array) -> void:
	var bpts := []
	for i: int in rl:
		var a: Dictionary = L.twist[i]
		var p := Mono.twist_pose(a, L.hubs[i])
		_arm2_len[i] = (a.pivot as Vector3).distance_to(p.end)
		var right := float(a.side) > 0.0
		var am := _mi("TwistArm%d" % i, MonoParts.twist_arm(_arm2_len[i], absf((a.stub as Vector3).x), float(L.discR), right).mesh(_mat, "rig_twist_arm"), false, true)
		root.add_child(am)
		rear_arms[i] = am
		_coil_len[i] = float(p.coilLen)
		var sm := _mi("Coil%d" % i, MonoParts.spring(_coil_len[i]).mesh(_mat, "rig_coil_rear"), false, true)
		root.add_child(sm)
		coils[i] = sm
		_damper_len[i] = float(p.damperLen)
		var dm := _mi("Damper%d" % i, MonoParts.damper(_damper_len[i]).mesh(_mat, "rig_damper"), false, true)
		root.add_child(dm)
		dampers[i] = dm
		bpts.append(p.beam)
	_beam_len = (bpts[0] as Vector3).distance_to(bpts[1])
	beam = _mi("TwistBeam", MonoParts.twist_beam(_beam_len).mesh(_mat, "rig_twist_beam"), false, true)
	root.add_child(beam)


func _pose_twist(rl: Array) -> void:
	var bpts := {}
	for i: int in rl:
		var a: Dictionary = L.twist[i]
		var p := Mono.twist_pose(a, _pos[i])
		var pv: Vector3 = a.pivot
		(rear_arms[i] as Node3D).transform = Transform3D(Mono.aim_y_right(pv, p.end, _arm2_len[i]), pv)
		(coils[i] as Node3D).transform = Transform3D(Layout.aim_y(p.seat, p.top, _coil_len[i]), p.seat)
		(dampers[i] as Node3D).transform = Transform3D(Layout.aim_y(p.foot, p.damperTop, _damper_len[i]), p.foot)
		bpts[float(a.side)] = p.beam
	# the cross beam from the left arm to the right one
	var bl: Vector3 = bpts[-1.0]
	beam.transform = Transform3D(Mono.aim_x(bl, bpts[1.0], _beam_len), bl)


## The leaf springs and dampers of a live axle (P2-527): each leaf in two halves, the front one is the spring the
## checks read (coils).
func _build_leaves(rl: Array, bf: Transform3D) -> void:
	for i: int in rl:
		var p := Mono.leaf_pose(L.leaves[i], bf)
		_coil_len[i] = float(p.coilLen)
		_arm2_len[i] = float(p.rearLen)
		var fm := _mi("Leaf%d" % i, MonoParts.leaf_half(_coil_len[i], true).mesh(_mat, "rig_leaf_front"), false, true)
		root.add_child(fm)
		coils[i] = fm
		var rm := _mi("LeafRear%d" % i, MonoParts.leaf_half(_arm2_len[i], false).mesh(_mat, "rig_leaf_rear"), false, true)
		root.add_child(rm)
		leaf_rear[i] = rm
		_damper_len[i] = float(p.damperLen)
		var dm := _mi("Damper%d" % i, MonoParts.damper(_damper_len[i]).mesh(_mat, "rig_damper"), false, true)
		root.add_child(dm)
		dampers[i] = dm


func _pose_leaves(rl: Array, bf: Transform3D) -> void:
	for i: int in rl:
		var p := Mono.leaf_pose(L.leaves[i], bf)
		var eye: Vector3 = p.eye
		var c: Vector3 = p.clamp
		(coils[i] as Node3D).transform = Transform3D(Mono.aim_y_right(eye, c, _coil_len[i]), eye)
		(leaf_rear[i] as Node3D).transform = Transform3D(Mono.aim_y_right(c, p.shackle, _arm2_len[i]), c)
		(dampers[i] as Node3D).transform = Transform3D(Layout.aim_y(p.foot, p.damperTop, _damper_len[i]), p.foot)


## The rack's travel from the front hubs and each tie rod from its inner joint to the steering arm (P2-530).
func _pose_steer() -> void:
	var fl: Array = L.front
	var yaw := []
	for i: int in fl:
		yaw.append(_yaw[i])
	rack_travel = Steer.travel(L, PackedVector3Array([_pos[fl[0]], _pos[fl[1]]]), yaw, float(L.steer.stop))
	rack.transform = Transform3D(Basis.IDENTITY, Vector3(rack_travel, float(L.steer.rackY), float(L.steer.rackZ)))
	for i: int in fl:
		var c: Dictionary = L.steer.corners[i]
		var j: Vector3 = (c.joint as Vector3) + Vector3(rack_travel, 0, 0)
		var o := Steer.outer(_pos[i], _yaw[i], c.end)
		(tie_rods[i] as Node3D).transform = Transform3D(Layout.aim_y(j, o, _tie_len[i]), j)
