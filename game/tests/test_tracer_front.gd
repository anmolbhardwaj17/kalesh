## The tracer front (P2-747, game/world/kits/tracer_front.gd): which kit modules it takes and what replaces them, the
## board on one shop only, the balcony on the middle first floor bay, the pieces turned to face the street, the wear
## marks a layer step off their face, and with the switch off nothing is taken.
extends RefCounted

const Tracer := preload("res://world/kits/tracer_front.gd")
const Decals := preload("res://world/kits/tracer_decals.gd")
const Kinds := preload("res://world/props/prop_kinds.gd")

var t


## A bake transform row (12 floats) of a module facing `n` at `o`, scaled `sx` along the wall.
func _row(o: Vector3, n: Vector3, sx := 1.0) -> PackedFloat32Array:
	var z := n.normalized()
	var x := Vector3.UP.cross(z).normalized() * sx
	return PackedFloat32Array([x.x, 0.0, z.x, o.x, x.y, 1.0, z.y, o.y, x.z, 0.0, z.z, o.z])


func _mod(part: String, y: float, z: float) -> Dictionary:
	return {"part": part, "xf": Transform3D(Basis(Vector3(0, 0, -0.84), Vector3.UP, Vector3(1, 0, 0)), Vector3(1291.35, y, z)), "front": 0}


func test_only_modules_on_the_front_facing_the_street_are_taken() -> void:
	t.ok(Tracer.front_of(1291.35, -4221.2, _row(Vector3.ZERO, Vector3(1, 0, 0)), 0) == 0, "an east-facing bay on the front is taken")
	t.ok(Tracer.front_of(1291.35, -4221.2, _row(Vector3.ZERO, Vector3(0, 0, -1)), 0) == -1, "a side wall's bay in the box is not")
	t.ok(Tracer.front_of(1300.0, -4221.2, _row(Vector3.ZERO, Vector3(1, 0, 0)), 0) == -1, "a bay off the front is not")
	var xf := Tracer.xf_of(_row(Vector3(3, 4, 5), Vector3(1, 0, 0)), 0)
	t.ok(xf.origin.is_equal_approx(Vector3(3, 4, 5)) and xf.basis.z.is_equal_approx(Vector3(1, 0, 0)), "a bake row reads as its transform")


func test_swaps_keep_the_shops_and_doors() -> void:
	t.ok(Tracer.swap_of("gf_shop", false) == "keep" and Tracer.swap_of("gf_door", false) == "keep", "ground floor bays stay the kit's")
	t.ok(Tracer.swap_of("up_window", false) == "facade_window_bay", "a window bay becomes the library's")
	t.ok(Tracer.swap_of("up_blank", true) == "facade_balcony_bay", "the middle first floor bay becomes the balcony")
	t.ok(Tracer.swap_of("roof_parapet", false) == "facade_parapet", "the parapet becomes the library's")


func test_items_one_board_one_balcony_turned_to_the_street() -> void:
	var mods := [_mod("gf_door", 217.49, -4218.71), _mod("gf_shop", 217.49, -4223.77), _mod("gf_shop", 217.49, -4226.3),
		_mod("up_window", 220.89, -4218.71), _mod("up_blank", 220.89, -4221.24), _mod("up_window", 220.89, -4223.77),
		_mod("up_window", 223.99, -4221.24), _mod("roof_parapet", 227.09, -4221.24)]
	var its := Tracer.items(mods)
	var ids := its.map(func(i: Dictionary) -> String: return str(i.id))
	t.ok(ids.count("facade_sign_frame") == 1, "the owner's board goes on one shop only (%s)" % ", ".join(ids))
	t.ok(ids.count("facade_balcony_bay") == 1, "one balcony, on the first floor")
	t.ok(ids.count("facade_window_bay") == 3 and ids.count("facade_parapet") == 1, "the other upper bays and the parapet")
	for it: Dictionary in its:
		var front: Vector3 = (it.xf as Transform3D).basis * Vector3.FORWARD
		t.ok(front.normalized().dot(Vector3(1, 0, 0)) > 0.99, "%s faces the street (east)" % it.id)
	var sign: Dictionary = its[ids.find("facade_sign_frame")]
	var b := (sign.xf as Transform3D).basis
	t.ok(absf(b.x.length() - b.y.length()) < 1e-4, "the board keeps its print's aspect")
	for k: String in Tracer.KINDS:
		t.ok(Kinds.IDS.has(k), "%s is a library kind" % k)


func test_marks_lie_a_layer_off_their_face_and_vary() -> void:
	var its := [{"id": "facade_window_bay", "xf": Transform3D(Basis(), Vector3(0, 0, 0))},
		{"id": "facade_window_bay", "xf": Transform3D(Basis(), Vector3(3, 0, 0))}]
	var qs := Decals.quads(its)
	t.ok(qs.size() == 6, "three marks a window bay (%d)" % qs.size())
	for q: Dictionary in qs:
		var z: float = (q.corners[0] as Vector3).z
		t.ok(z <= Decals.PIECE_FACE - 0.004 + 1e-5, "%s is a layer step off the wall face (%.4f)" % [q.cell, z])


func test_the_switch_off_takes_nothing() -> void:
	t.ok(not Tracer.on(), "the tests run without --surfaces=sets: the tracer is off")
