## The mounted views of the vehicle camera (P2-543, chase_camera.gd): the bonnet view and the cockpit view, each a point
## and a pitch in the vehicle's Lean frame (vehicle_core.gd: origin on the ground under the centre of mass, -Z forward,
## +X right, up +Y; the two wheelers' lean is on it), and the vehicle kind the camera keeps the player's view choice by
## (car, suv, auto, scooter).
## A platform car with a body pack (platform/assembler.gd) takes its cockpit from the pack's `eye_driver` mount (the
## seated 1.7 m figure's eye, body/parts/seat_pose.gd; the driver sits on the right) and its bonnet view from the
## bonnet and windscreen parts: centred, a little ahead of the windscreen's foot and over both. Other vehicles (the
## hand written tunes and their stand-in bodies) take points from the collision box. Both views ride on the body.
## No class_name: loaded by path.
extends RefCounted

const BodyPack := preload("res://vehicles/platform/body_pack.gd")

## Degrees the view looks down from the body's forward axis.
const PITCH := {"bonnet": -2.5, "cockpit": -2.5}
## A four wheeler whose body top stands this high over the ground (m) or more is an SUV.
const SUV_ROOF_M := 1.7
## The bonnet camera over the bonnet's top (and the windscreen's foot) and ahead of the windscreen's foot (m).
const BONNET_UP := 0.08
const BONNET_AHEAD := 0.3
## P2-630: the bonnet's front silhouette at least this far under the level line (degrees), so the bonnet fills the
## bottom fifth of the frame or less and the road the lower two thirds (at 0.3 m ahead of the windscreen the Bichhoo's
## tall bonnet filled 30 percent); the camera moves forward over the bonnet in 5 cm steps until it is, never nearer
## than BONNET_MIN_OVER to the bonnet's front.
const BONNET_EDGE_DEG := 28.0
const BONNET_MIN_OVER := 0.45


## "scooter" (two wheels), "auto" (three), "suv" (a body top at SUV_ROOF_M or more, or an SUV id) or "car".
static func kind_of(v: Node) -> String:
	var n: int = v.wheel_count() if v.has_method("wheel_count") else 4
	if n <= 2:
		return "scooter"
	if n == 3:
		return "auto"
	var t: Variant = v.get("tune")
	if t != null and "suv" in str(t.get("id")):
		return "suv"
	return "suv" if roof_m(v) >= SUV_ROOF_M else "car"


## The node the views ride on: the vehicle's Lean node (the vehicle itself without one).
static func lean_of(v: Node) -> Node3D:
	var l := v.get_node_or_null("Lean") as Node3D
	return l if l != null else v as Node3D


## The top of the vehicle's body over the ground (m): the pack body's box, else the collision box.
static func roof_m(v: Node) -> float:
	var kit: Variant = v.get("body_kit")
	if kit != null and kit.get("body") is MeshInstance3D:
		var b := kit.body as MeshInstance3D
		return (b.transform * b.get_aabb()).end.y
	var t: Variant = v.get("tune")
	if t == null:
		return 1.5
	return t.ride_height() + float(t.box_y) + (t.box_half as Vector3).y


## The view's point in the Lean frame and its pitch: {pos, pitch_deg}.
static func local_view(v: Node, view: String) -> Dictionary:
	var pitch := float(PITCH.get(view, 0.0))
	var kit: Variant = v.get("body_kit")
	if kit != null and kit.get("pack") is Dictionary:
		var p := _pack_point(kit, view)
		if not is_nan(p.x):
			return {"pos": p, "pitch_deg": pitch}
	return {"pos": _box_point(v, view), "pitch_deg": pitch}


## The view's world transform: on the Lean node, looking along the body's forward axis, pitched down.
## The render layer of a pack body's glass (layer 20): the cockpit view leaves it out of its cull mask, so the driver
## sees the street through a clear windscreen, not the outside tint (vehicle_p_glass.gdshader); every other camera's
## mask holds it.
const GLASS_LAYER := 1 << 19


## Puts the vehicle's pack glass on GLASS_LAYER (once); false for a vehicle without pack glass.
static func tag_glass(v: Node) -> bool:
	var kit: Variant = v.get("body_kit")
	if kit == null or not (kit.get("glass") is MeshInstance3D):
		return false
	var g := kit.glass as MeshInstance3D
	if g.layers != GLASS_LAYER:
		g.layers = GLASS_LAYER
	return true


static func view_xform(v: Node, view: String) -> Transform3D:
	var lv := local_view(v, view)
	var local := Transform3D(Basis(Vector3.RIGHT, deg_to_rad(float(lv.pitch_deg))), lv.pos as Vector3)
	return lean_of(v).global_transform * local


static func _pack_point(kit: Object, view: String) -> Vector3:
	if view == "cockpit":
		var m: Dictionary = kit.mount("eye_driver")
		return (m.pos as Vector3) if m.has("pos") else Vector3(NAN, 0, 0)
	# the bonnet point is worked out once per body (the bonnet's level 0 is thousands of points)
	if kit.has_meta("bonnet_view"):
		return kit.get_meta("bonnet_view")
	var parts: Dictionary = (kit.pack as Dictionary).get("parts", {})
	if not parts.has("bonnet"):
		return Vector3(NAN, 0, 0)
	var off: Vector3 = kit.offset
	var verts: PackedVector3Array = (parts.bonnet.levels[0] as Dictionary).verts
	var bon := BodyPack.part_aabb(parts.bonnet)
	var top := bon.end.y
	var z := bon.end.z - BONNET_AHEAD
	if parts.has("glass_screen"):
		var scr := BodyPack.part_aabb(parts.glass_screen)
		top = maxf(top, scr.position.y)
		z = minf(z, scr.position.z - BONNET_AHEAD)
	var y := top + BONNET_UP
	while z - 0.05 >= bon.position.z + BONNET_MIN_OVER and edge_deg(verts, y, z) < BONNET_EDGE_DEG:
		z -= 0.05
	var p := Vector3(0.0, y, z) + off
	kit.set_meta("bonnet_view", p)
	return p


## How far under the level line (degrees) the bonnet's front silhouette stands from a camera at height y and z (pack
## space, the camera looking along -Z): the least depression of the bonnet's points ahead of it.
static func edge_deg(verts: PackedVector3Array, y: float, z: float) -> float:
	var least := 90.0
	for q: Vector3 in verts:
		var ahead := z - q.z
		if ahead < 0.05:
			continue
		least = minf(least, rad_to_deg(atan2(y - q.y, ahead)))
	return least


## Stand-in points from the collision box (no pack): the driver's eye a little under the top, on the right in a car
## (Indian cars are right hand drive), centred on the auto and the scooter; the bonnet point over the front.
static func _box_point(v: Node, view: String) -> Vector3:
	var t: Variant = v.get("tune")
	var half: Vector3 = t.box_half if t != null else Vector3(0.9, 0.7, 2.2)
	var roof := roof_m(v)
	match kind_of(v):
		"scooter":
			return Vector3(0.0, 1.45, 0.05) if view == "cockpit" else Vector3(0.0, 1.12, -half.z + 0.2)
		"auto":
			return Vector3(0.0, roof - 0.42, -half.z + 0.85) if view == "cockpit" else Vector3(0.0, roof - 0.62, -half.z + 0.05)
		_:
			return Vector3(0.36, roof - 0.32, -0.15) if view == "cockpit" else Vector3(0.0, roof - 0.42, -half.z * 0.5)
