## The police read a mission puts on its actors (P2-1152 attempt 2, game/missions/actors/police_marks.gd): on a box
## car double (2 m wide, 4.6 m long, its roof 1.8 m up) the light bar sits on the roof over the front seats with a red
## and a blue lens that take turns, POLICE lies on the bonnet and stands on both front doors just outside the body;
## on a seated skeleton double the cap sits over the Head bone and the epaulettes and shoulder badges on both sides,
## each on a bone attachment, and a second call adds nothing.
extends RefCounted

const Police := preload("res://missions/actors/police_marks.gd")

var t
var tree


## A car double: a node with a Lean child holding a 2 x 1.5 x 4.6 m box body whose bottom is 0.3 m up.
func _car() -> Node3D:
	var v := Node3D.new()
	var lean := Node3D.new()
	lean.name = "Lean"
	v.add_child(lean)
	var am := ArrayMesh.new()
	var bm := BoxMesh.new()
	bm.size = Vector3(2.0, 1.5, 4.6)
	bm.subdivide_width = 9
	bm.subdivide_height = 14
	bm.subdivide_depth = 22
	am.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, bm.get_mesh_arrays())
	var mi := MeshInstance3D.new()
	mi.mesh = am
	mi.position = Vector3(0, 1.05, 0)
	lean.add_child(mi)
	return v


func test_the_car_gets_a_light_bar_on_the_roof_and_police_on_bonnet_and_doors() -> void:
	var v := _car()
	(tree.root as Node).add_child(v)
	var out := Police.car(v)
	var marks := v.get_node("Lean/" + Police.NAME) as Node3D
	t.ok(marks != null, "the marks hang under Lean")
	t.ok(absf(float(out.roofY) - 1.8) < 0.01, "the roof is found at 1.8 m (%s)" % out.roofY)
	var bar := marks.get_node("Bar") as Node3D
	t.ok(bar.position.y > 1.8 and bar.position.y < 1.9 and absf(bar.position.z) < 0.5, "the bar sits on the roof over the front seats (%s)" % bar.position)
	var red := marks.get_node("LensRed") as MeshInstance3D
	var blue := marks.get_node("LensBlue") as MeshInstance3D
	t.ok(red.position.x < 0.0 and blue.position.x > 0.0, "a red lens left and a blue lens right")
	var r0 := (red.material_override as StandardMaterial3D).emission_energy_multiplier
	marks.call("_tick", Police.FLASH_S + 0.01)
	var r1 := (red.material_override as StandardMaterial3D).emission_energy_multiplier
	var b1 := (blue.material_override as StandardMaterial3D).emission_energy_multiplier
	t.ok(r0 > r1 and b1 > r1, "the lenses take turns (red %.1f then %.1f, blue %.1f)" % [r0, r1, b1])
	var bonnet := marks.get_node("WordBonnet") as Label3D
	t.ok(bonnet.text == "POLICE" and absf(bonnet.position.y - 1.812) < 0.02 and bonnet.position.z < -1.5, "POLICE on the bonnet (%s)" % bonnet.position)
	t.ok(bonnet.global_basis.z.dot(Vector3.UP) > 0.99 and bonnet.global_basis.y.dot(Vector3.BACK) > 0.99, "it lies flat, read from in front")
	for n: String in ["WordRight", "WordLeft"]:
		var w := marks.get_node(n) as Label3D
		var side := 1.0 if n == "WordRight" else -1.0
		t.ok(w.position.x * side > 1.0 and w.position.x * side < 1.05 and w.global_basis.z.x * side > 0.99, "%s stands just outside the body facing out (%s)" % [n, w.position])
	Police.car(v)
	t.ok((v.get_node("Lean") as Node).get_children().filter(func(c: Node) -> bool: return c.name == Police.NAME).size() == 1, "a second call adds nothing")
	v.free()


## A seated body double: wrap/Model/GeneralSkeleton with a spine, a head and both arms (metres, the model facing +Z
## turned to face -Z as CarRiders does).
func _rider() -> Array:
	var lean := Node3D.new()
	lean.name = "Lean"
	var wrap := Node3D.new()
	wrap.name = "Seated_driver_meera"
	lean.add_child(wrap)
	var model := Node3D.new()
	model.name = "Model"
	model.rotation.y = PI
	model.scale = Vector3.ONE * 0.9
	wrap.add_child(model)
	var sk := Skeleton3D.new()
	sk.name = "GeneralSkeleton"
	model.add_child(sk)
	var bones := [["Hips", -1, Vector3(0, 1.0, 0)], ["Chest", 0, Vector3(0, 0.4, 0)], ["Neck", 1, Vector3(0, 0.15, 0)],
		["Head", 2, Vector3(0, 0.1, 0)], ["LeftShoulder", 1, Vector3(0.04, 0.12, 0)], ["LeftUpperArm", 4, Vector3(0.14, 0, 0)],
		["LeftLowerArm", 5, Vector3(0, -0.28, 0)], ["RightShoulder", 1, Vector3(-0.04, 0.12, 0)],
		["RightUpperArm", 7, Vector3(-0.14, 0, 0)], ["RightLowerArm", 8, Vector3(0, -0.28, 0)]]
	for b: Array in bones:
		var i := sk.add_bone(str(b[0]))
		if int(b[1]) >= 0:
			sk.set_bone_parent(i, int(b[1]))
		sk.set_bone_rest(i, Transform3D(Basis(), b[2]))
		sk.set_bone_pose_position(i, b[2])
	return [lean, wrap, sk]


func test_the_seated_lead_gets_a_cap_epaulettes_and_shoulder_badges() -> void:
	var r := _rider()
	var lean := r[0] as Node3D
	(tree.root as Node).add_child(lean)
	var sk := r[2] as Skeleton3D
	var out := Police.rider(r[1], lean)
	t.ok(bool(out.ok), "dressed (%s)" % [out])
	var ba := sk.get_node_or_null(Police.DRESS + "Head") as BoneAttachment3D
	t.ok(ba != null and ba.bone_name == "Head", "the cap is on the Head bone")
	var cap := ba.get_node("Cap") as Node3D
	var head := sk.global_transform * sk.get_bone_global_pose(sk.find_bone("Head")).origin
	var top: Array = out.headTop
	t.ok(absf(float(top[1]) - (head.y + Police.HEAD_TOP_M)) < 0.01, "the crown sits %.2f m over the Head bone (%s, head %s)" % [Police.HEAD_TOP_M, top, head])
	t.ok(absf(cap.global_basis.get_scale().x - 1.0) < 0.01, "the cap keeps its size under the model's 0.9 scale (%s)" % cap.global_basis.get_scale())
	var peak := cap.get_node("Peak") as Node3D
	t.ok(peak.global_position.z < head.z - 0.08, "the peak is at the front, -Z (%s)" % peak.global_position)
	for s: String in ["Left", "Right"]:
		t.ok(sk.get_node_or_null(Police.DRESS + s + "Shoulder/Epaulette") != null and sk.get_node_or_null(Police.DRESS + s + "Arm/Badge") != null, "%s epaulette and shoulder badge" % s)
	var ep := sk.get_node(Police.DRESS + "RightShoulder/Epaulette") as Node3D
	var ua := sk.global_transform * sk.get_bone_global_pose(sk.find_bone("RightUpperArm")).origin
	t.ok(ep.global_position.y > ua.y + 0.03 and signf(ep.global_position.x) == signf(ua.x), "the epaulette lies on top of its shoulder (%s, arm %s)" % [ep.global_position, ua])
	var again := Police.rider(r[1], lean)
	t.ok(bool(again.get("again", false)), "a second call adds nothing")
	lean.free()
