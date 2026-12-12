## Police marks a mission puts on its own actors (P2-1152 attempt 2): the reader of the M02 jeep shot saw a white
## civilian MPV and a woman in a brown top, not a police jeep and an officer. Mission side only, own shapes, no real
## logo or crest:
##   car(v)  a roof light bar (a red and a blue lens that take turns, on the SimClock) and POLICE on the bonnet and
##           both front doors, under the vehicle's Lean node (-Z forward, +X right, origin on the ground);
##   rider(wrap)  a seated lead's uniform read: a peaked cap (light khaki crown, navy band with a red line, black
##           peak, a gold badge) on the Head bone, navy epaulettes with two gold pips on the shoulders, and a round
##           red, blue and gold shoulder badge on each upper arm, each on a BoneAttachment3D so it moves with the clip.
## The car's size comes from its drawn body's vertices (the headlamp pool's surface left out): the roof's top, the
## bonnet's top, the sides at the doors. Data: a chaser's `marks: "police"` and a rider's
## `dress: "police"` (mission_schema.gd). This stands in until the patrol livery (R-130) and a uniformed Meera model
## land in the world and Blender lanes.
extends Node3D

const NAME := "PoliceMarks"
const DRESS := "PoliceDress"
## The light bar: its size (m), how far back of the car's middle it sits, and the lens turn (s).
const BAR := Vector3(1.05, 0.07, 0.26)
const BAR_Z := -0.15
const LENS := Vector3(0.46, 0.09, 0.22)
const FLASH_S := 0.4
const LENS_ON := 1.6
const LENS_OFF := 0.5
const RED := Color(0.92, 0.1, 0.08)
const BLUE := Color(0.1, 0.3, 1.0)
const NAVY := Color(0.09, 0.13, 0.27)
const GOLD := Color(0.86, 0.68, 0.26)
const KHAKI := Color(0.71, 0.6, 0.4)
## The words (own type, the default font): POLICE on the bonnet (its middle this far back of the front, up off the
## box top) and on each front door.
const WORD := "POLICE"
const WORD_INK := Color(0.07, 0.12, 0.33)
const BONNET_BACK_M := 0.6
const DOOR_Y := 0.78
const DOOR_Z := -0.35
## The cap's crown sits this far over the Head bone when the rig has no head top bone (m, world).
const HEAD_TOP_M := 0.135

var _red: StandardMaterial3D
var _blue: StandardMaterial3D
var _t := 0.0
var _on_red := true
var info_out: Dictionary = {}


## Puts the marks on `v` (once); answers where they went ({roofY, bar, bonnet, doors}) or {} without a Lean node.
static func car(v: Node3D) -> Dictionary:
	var lean := v.get_node_or_null("Lean") as Node3D
	if lean == null:
		lean = v
	var old := lean.get_node_or_null(NAME)
	if old != null:
		return old.get("info_out")
	var me: Node3D = load("res://missions/actors/police_marks.gd").new()
	me.name = NAME
	lean.add_child(me)
	me.call("_build", v, lean)
	return me.get("info_out")


func _ready() -> void:
	# P2-1166: a police unit for the wanted runtime's sight (police/wanted_runtime.gd)
	add_to_group("police_unit")
	var clock := get_node_or_null("/root/SimClock")
	if clock != null:
		clock.sim_tick.connect(_tick)


func _exit_tree() -> void:
	var clock := get_node_or_null("/root/SimClock")
	if clock != null and clock.sim_tick.is_connected(_tick):
		clock.sim_tick.disconnect(_tick)


func _tick(dt: float) -> void:
	_t += dt
	if _t < FLASH_S:
		return
	_t = 0.0
	_on_red = not _on_red
	_red.emission_energy_multiplier = LENS_ON if _on_red else LENS_OFF
	_blue.emission_energy_multiplier = LENS_OFF if _on_red else LENS_ON


func _build(v: Node3D, lean: Node3D) -> void:
	var t: Variant = v.get("tune")
	var half: Vector3 = t.get("box_half") if t != null and t.get("box_half") is Vector3 else Vector3(0.95, 0.66, 2.4)
	var pts := _points(lean)
	var roof := _max_in(pts, 1, Vector2(-0.4, 0.4), Vector2(-1.0, 0.6), -1.0, 99.0)
	if roof <= 0.5:
		roof = half.y * 2.0 + 0.3
	var base := _box(BAR, _mat(Color(0.12, 0.12, 0.13), 0.0))
	base.name = "Bar"
	base.position = Vector3(0.0, roof + BAR.y * 0.5, BAR_Z)
	add_child(base)
	_red = _mat(RED, LENS_ON)
	_blue = _mat(BLUE, LENS_OFF)
	for side: float in [-1.0, 1.0]:
		var lens := _box(LENS, _red if side < 0.0 else _blue)
		lens.name = "LensRed" if side < 0.0 else "LensBlue"
		lens.position = Vector3(side * (LENS.x * 0.5 + 0.02), roof + BAR.y + LENS.y * 0.5, BAR_Z)
		add_child(lens)
	# the bonnet: flat on the body's top there, read from in front of the car (text up toward the windscreen)
	var front := _min_z(pts, half.z)
	var bz := front + BONNET_BACK_M
	var by := _max_in(pts, 1, Vector2(-0.3, 0.3), Vector2(bz - 0.12, bz + 0.12), -1.0, 99.0)
	if by <= 0.3:
		by = roof * 0.58
	var bonnet := _word(0.0034)
	bonnet.name = "WordBonnet"
	bonnet.transform = Transform3D(Basis(Vector3(-1, 0, 0), Vector3(0, 0, 1), Vector3(0, 1, 0)), Vector3(0.0, by + 0.012, bz))
	add_child(bonnet)
	var doors := []
	for side: float in [-1.0, 1.0]:
		var dx := _side_x(pts, side, DOOR_Y, DOOR_Z)
		if dx <= 0.5:
			dx = half.x
		var door := _word(0.0026)
		door.name = "WordRight" if side > 0.0 else "WordLeft"
		var x := Vector3(0, 0, -1) if side > 0.0 else Vector3(0, 0, 1)
		door.transform = Transform3D(Basis(x, Vector3(0, 1, 0), Vector3(side, 0, 0)), Vector3(side * (dx + 0.01), DOOR_Y, DOOR_Z))
		add_child(door)
		doors.append(snappedf(dx, 0.01))
	info_out = {"roofY": snappedf(roof, 0.01), "front": snappedf(front, 0.01), "bonnetY": snappedf(by, 0.01), "doorX": doors, "points": pts.size()}


## The drawn body's vertices in the Lean frame (the headlamp pool's surface and seated bodies left out).
static func _points(lean: Node3D) -> PackedVector3Array:
	var out := PackedVector3Array()
	var inv := lean.global_transform.affine_inverse()
	for n: Node in lean.find_children("*", "MeshInstance3D", true, false):
		var m := n as MeshInstance3D
		var path := str(m.get_path())
		if not (m.mesh is ArrayMesh) or path.contains("Seated_") or path.contains(NAME):
			continue
		var am := m.mesh as ArrayMesh
		var xf := inv * m.global_transform
		for i in am.get_surface_count():
			if am.surface_get_name(i).contains("headlight_pool") or am.surface_get_primitive_type(i) != Mesh.PRIMITIVE_TRIANGLES:
				continue
			var a := am.surface_get_arrays(i)
			for p: Vector3 in (a[Mesh.ARRAY_VERTEX] as PackedVector3Array):
				out.append(xf * p)
	return out


## The highest `axis` value of the points inside an x range and a z range (and a y range), or -1.
static func _max_in(pts: PackedVector3Array, axis: int, xr: Vector2, zr: Vector2, y0: float, y1: float) -> float:
	var best := -1.0
	for p in pts:
		if p.x >= xr.x and p.x <= xr.y and p.z >= zr.x and p.z <= zr.y and p.y >= y0 and p.y <= y1:
			best = maxf(best, p[axis])
	return best


## The body's front (least z) over the middle 1 m of its width, or -half_l.
static func _min_z(pts: PackedVector3Array, half_l: float) -> float:
	var best := INF
	for p in pts:
		if absf(p.x) < 0.5 and p.y > 0.3:
			best = minf(best, p.z)
	return best if best < INF and best > -half_l * 1.4 else -half_l


## How far out the body's side is on `side` around height y and place z (m, positive; the door's widest point from
## its sill to its belt line, the mirror above it left out), or -1.
static func _side_x(pts: PackedVector3Array, side: float, y: float, z: float) -> float:
	var best := -1.0
	for p in pts:
		if p.y > y - 0.3 and p.y < y + 0.2 and absf(p.z - z) < 0.6:
			best = maxf(best, p.x * side)
	return best


static func _box(size: Vector3, mat: Material) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var bm := BoxMesh.new()
	bm.size = size
	mi.mesh = bm
	mi.material_override = mat
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	return mi


static func _mat(c: Color, glow: float, metal := 0.0, rough := 0.6) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = c
	m.metallic = metal
	m.roughness = rough
	if glow > 0.0:
		m.emission_enabled = true
		m.emission = c
		m.emission_energy_multiplier = glow
	return m


static func _word(px: float) -> Label3D:
	var l := Label3D.new()
	l.text = WORD
	l.font_size = 96
	l.pixel_size = px
	l.modulate = WORD_INK
	l.outline_size = 0
	l.shaded = true
	l.double_sided = false
	l.alpha_cut = Label3D.ALPHA_CUT_OPAQUE_PREPASS
	return l


## Dresses a seated lead (the wrap node CarRiders puts under Lean: Model/GeneralSkeleton) in the uniform read; answers
## {ok, cap, headTop (where the crown sits in the Lean frame), head (the Head bone in the Lean frame)}.
static func rider(wrap: Node3D, lean: Node3D) -> Dictionary:
	if wrap == null:
		return {"ok": false, "why": "no seated body"}
	var skel := wrap.get_node_or_null("Model/GeneralSkeleton") as Skeleton3D
	if skel == null:
		return {"ok": false, "why": "no GeneralSkeleton"}
	if skel.get_node_or_null(DRESS + "Head") != null:
		return {"ok": true, "again": true}
	var head := skel.find_bone("Head")
	if head < 0:
		return {"ok": false, "why": "no Head bone"}
	var up := lean.global_basis.y.normalized()
	var fwd := -lean.global_basis.z.normalized()
	var right := lean.global_basis.x.normalized()
	var hp := _bone_at(skel, head)
	var top_bone := -1
	for n in ["HeadTop_End", "HeadTop", "head_end"]:
		top_bone = skel.find_bone(n)
		if top_bone >= 0:
			break
	var crown := _bone_at(skel, top_bone) - up * 0.045 if top_bone >= 0 else hp + up * HEAD_TOP_M
	crown += fwd * 0.025
	var cap := Node3D.new()
	cap.name = "Cap"
	_cap_parts(cap)
	_attach(skel, head, DRESS + "Head", cap, Transform3D(Basis(right, up, -fwd), crown))
	var out := {"ok": true, "cap": "HeadTop" if top_bone >= 0 else "head+%.2f" % HEAD_TOP_M,
		"head": _lean_at(lean, hp), "headTop": _lean_at(lean, crown)}
	for s: Array in [["Left", -1.0], ["Right", 1.0]]:
		var sh := skel.find_bone(str(s[0]) + "Shoulder")
		var ua := skel.find_bone(str(s[0]) + "UpperArm")
		var la := skel.find_bone(str(s[0]) + "LowerArm")
		if sh < 0 or ua < 0:
			continue
		var a := _bone_at(skel, sh)
		var b := _bone_at(skel, ua)
		var along := (b - a).normalized()
		var flat := (along - up * along.dot(up)).normalized()
		if flat.length() < 0.5:
			flat = right * signf(float(s[1]))
		var ep := Node3D.new()
		ep.name = "Epaulette"
		_epaulette(ep)
		var ep_at := a.lerp(b, 0.62) + up * 0.055
		_attach(skel, sh, DRESS + str(s[0]) + "Shoulder", ep, Transform3D(Basis(up.cross(flat).normalized(), up, flat), ep_at))
		if la >= 0:
			var c := _bone_at(skel, la)
			var arm := (c - b).normalized()
			var out_dir := (flat - arm * flat.dot(arm)).normalized()
			var badge := Node3D.new()
			badge.name = "Badge"
			_shoulder_badge(badge)
			var bz := out_dir
			var by := (-arm).normalized()
			var bx := by.cross(bz).normalized()
			_attach(skel, ua, DRESS + str(s[0]) + "Arm", badge, Transform3D(Basis(bx, by, bz), b + arm * 0.085 + out_dir * 0.052))
	return out


static func _bone_at(skel: Skeleton3D, i: int) -> Vector3:
	return skel.global_transform * skel.get_bone_global_pose(i).origin


static func _lean_at(lean: Node3D, p: Vector3) -> Array:
	var q := lean.global_transform.affine_inverse() * p
	return [snappedf(q.x, 0.001), snappedf(q.y, 0.001), snappedf(q.z, 0.001)]


## `part` (built in world size) on a BoneAttachment3D of `bone`, placed at `want` (world, the pose now): its local
## transform is the bone's pose now undone, so the part keeps its world size under the model's scale.
static func _attach(skel: Skeleton3D, bone: int, name: String, part: Node3D, want: Transform3D) -> void:
	var ba := BoneAttachment3D.new()
	ba.name = name
	ba.bone_name = skel.get_bone_name(bone)
	skel.add_child(ba)
	ba.on_skeleton_update()
	ba.add_child(part)
	var bone_xf := skel.global_transform * skel.get_bone_global_pose(bone)
	part.transform = bone_xf.affine_inverse() * want


## The peaked cap, its band's bottom at the origin, +Y up, -Z its front (the peak).
static func _cap_parts(cap: Node3D) -> void:
	var crown := MeshInstance3D.new()
	var cm := CylinderMesh.new()
	cm.top_radius = 0.118
	cm.bottom_radius = 0.1
	cm.height = 0.045
	cm.radial_segments = 20
	crown.mesh = cm
	crown.material_override = _mat(KHAKI, 0.0, 0.0, 0.8)
	crown.position = Vector3(0, 0.058, 0)
	crown.scale = Vector3(1.0, 1.0, 1.1)
	cap.add_child(crown)
	var band := MeshInstance3D.new()
	var bm := CylinderMesh.new()
	bm.top_radius = 0.1
	bm.bottom_radius = 0.098
	bm.height = 0.036
	bm.radial_segments = 20
	band.mesh = bm
	band.material_override = _mat(NAVY, 0.0, 0.0, 0.7)
	band.position = Vector3(0, 0.018, 0)
	band.scale = Vector3(1.0, 1.0, 1.1)
	cap.add_child(band)
	var line := MeshInstance3D.new()
	var lm := CylinderMesh.new()
	lm.top_radius = 0.1015
	lm.bottom_radius = 0.1015
	lm.height = 0.008
	lm.radial_segments = 20
	line.mesh = lm
	line.material_override = _mat(Color(0.75, 0.08, 0.08), 0.0)
	line.position = Vector3(0, 0.03, 0)
	line.scale = Vector3(1.0, 1.0, 1.1)
	cap.add_child(line)
	var peak := _box(Vector3(0.17, 0.01, 0.075), _mat(Color(0.03, 0.03, 0.035), 0.0, 0.3, 0.25))
	peak.name = "Peak"
	peak.transform = Transform3D(Basis(Vector3.RIGHT, -0.3), Vector3(0, 0.004, -0.135))
	cap.add_child(peak)
	var badge := MeshInstance3D.new()
	var dm := CylinderMesh.new()
	dm.top_radius = 0.02
	dm.bottom_radius = 0.02
	dm.height = 0.006
	dm.radial_segments = 12
	badge.mesh = dm
	badge.material_override = _mat(GOLD, 0.15, 0.8, 0.35)
	badge.transform = Transform3D(Basis(Vector3.RIGHT, PI * 0.5), Vector3(0, 0.045, -0.12))
	cap.add_child(badge)


## An epaulette along the shoulder, its middle at the origin, +Z out along the shoulder, two gold pips on it.
static func _epaulette(ep: Node3D) -> void:
	ep.add_child(_box(Vector3(0.055, 0.012, 0.13), _mat(NAVY, 0.0, 0.0, 0.7)))
	for z: float in [-0.012, 0.03]:
		var pip := _box(Vector3(0.022, 0.008, 0.022), _mat(GOLD, 0.2, 0.8, 0.35))
		pip.position = Vector3(0, 0.009, z)
		ep.add_child(pip)


## The round shoulder badge, facing +Z: a gold rim, a red top and a navy bottom (own design).
static func _shoulder_badge(b: Node3D) -> void:
	var rim := MeshInstance3D.new()
	var rm := CylinderMesh.new()
	rm.top_radius = 0.04
	rm.bottom_radius = 0.04
	rm.height = 0.006
	rm.radial_segments = 16
	rim.mesh = rm
	rim.material_override = _mat(GOLD, 0.15, 0.7, 0.4)
	rim.transform = Transform3D(Basis(Vector3.RIGHT, PI * 0.5), Vector3.ZERO)
	b.add_child(rim)
	var top := _box(Vector3(0.05, 0.026, 0.006), _mat(Color(0.8, 0.1, 0.08), 0.0))
	top.position = Vector3(0, 0.013, 0.004)
	b.add_child(top)
	var low := _box(Vector3(0.05, 0.026, 0.006), _mat(NAVY, 0.0))
	low.position = Vector3(0, -0.013, 0.004)
	b.add_child(low)
