## The frame tiles' plain building masses (P2-475, game/world/systems/masses.gd): a record builds four walls and a roof
## (10 triangles), every face drawn on its outward side (Godot's front is clockwise), a box collider over the
## rectangle at the mass's middle with its size, nothing for a short record, and the system stays off for another
## frame bake or a one-set index.
extends RefCounted

const Masses := preload("res://world/systems/masses.gd")

var t
var tree: SceneTree

## A 10 by 6 m mass turned 30 degrees, foot 1 m under, roof 14 m: [family, y0, y1, shade, corners...].
func _rec() -> Array:
	var a := deg_to_rad(30.0)
	var u := Vector2(cos(a), sin(a))
	var w := Vector2(-sin(a), cos(a))
	var o := Vector2(20.0, 30.0)
	var c: Array[Vector2] = [o, o + u * 10.0, o + u * 10.0 + w * 6.0, o + w * 6.0]
	return [1, -1.0, 14.0, 0.6, c[0].x, c[0].y, c[1].x, c[1].y, c[2].x, c[2].y, c[3].x, c[3].y]


func test_a_record_builds_walls_and_a_roof_facing_out() -> void:
	var b := Masses.build([_rec()])
	t.ok(b.mesh != null, "a mesh")
	t.ok(int(b.tris) == 10, "four walls and a roof are 10 triangles (got %d)" % int(b.tris))
	var arrays: Array = (b.mesh as ArrayMesh).surface_get_arrays(0)
	var pos: PackedVector3Array = arrays[Mesh.ARRAY_VERTEX]
	var nor: PackedVector3Array = arrays[Mesh.ARRAY_NORMAL]
	var mid := Vector3(0.0, 6.5, 0.0)
	for i in range(0, pos.size(), 3):
		mid.x += (pos[i].x + pos[i + 1].x + pos[i + 2].x) / pos.size()
		mid.z += (pos[i].z + pos[i + 1].z + pos[i + 2].z) / pos.size()
	var outward := 0
	var clockwise := 0
	for i in range(0, pos.size(), 3):
		var n := nor[i]
		var c := (pos[i] + pos[i + 1] + pos[i + 2]) / 3.0
		if n.dot(c - mid) > 0.0:
			outward += 1
		# clockwise seen from the side the normal points to: the right hand normal points away from it
		if (pos[i + 1] - pos[i]).cross(pos[i + 2] - pos[i]).dot(n) < 0.0:
			clockwise += 1
	t.ok(outward == 10, "every face's normal points out of the mass (%d of 10)" % outward)
	t.ok(clockwise == 10, "every face is clockwise seen from outside, Godot's front (%d of 10)" % clockwise)
	var ys := {}
	for p in pos:
		ys[snappedf(p.y, 0.01)] = true
	t.ok(ys.size() == 2 and ys.has(-1.0) and ys.has(14.0), "the walls run from the foot to the flat roof")


func test_the_collider_is_a_box_over_the_rectangle() -> void:
	var b := Masses.build([_rec()])
	t.ok((b.shapes as Array).size() == 1, "one box")
	var box: BoxShape3D = b.shapes[0]
	t.near(box.size.x, 10.0, 0.01, "box length along the front")
	t.near(box.size.y, 15.0, 0.01, "box height foot to roof")
	t.near(box.size.z, 6.0, 0.01, "box depth")
	var xf: Transform3D = b.xforms[0]
	var a := deg_to_rad(30.0)
	var want := Vector2(20.0, 30.0) + Vector2(cos(a), sin(a)) * 5.0 + Vector2(-sin(a), cos(a)) * 3.0
	t.near(xf.origin.x, want.x, 0.01, "box middle x")
	t.near(xf.origin.z, want.y, 0.01, "box middle z")
	t.near(xf.origin.y, 6.5, 0.01, "box middle y")
	t.near(xf.basis.determinant(), 1.0, 0.001, "a turn, never a mirror")


func test_a_short_record_builds_nothing() -> void:
	var b := Masses.build([[1, 0.0, 5.0, 0.5, 0.0, 0.0]])
	t.ok(b.mesh == null and (b.shapes as Array).is_empty(), "no mesh, no box")


func test_off_for_one_set_or_another_bake() -> void:
	var host := Node3D.new()
	var m: RefCounted = Masses.new(host)
	t.ok(not m.setup({}, "x"), "a one-set index has no masses")
	if FileAccess.file_exists(Masses.DIR + "index.json"):
		t.ok(not m.setup({Vector2i(0, 0): "frame"}, "not-this-bake"), "masses of another frame bake stay off")
	host.free()
