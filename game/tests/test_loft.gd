## The body loft (P2-331, game/vehicles/platform/body/): the G2 corner curves, the profile schema's named errors, and
## the test saloon's four levels (fixed point count per section, triangle ranges, the feature rows 8 mm apart, outward
## unit normals, the mirror, the (u, v) range, the build time and the per body cache).
extends RefCounted

const Curve2 := preload("res://vehicles/platform/body/loft_curve.gd")
const Profile := preload("res://vehicles/platform/body/loft_profile.gd")
const Loft := preload("res://vehicles/platform/body/loft.gd")

var t
var tree: SceneTree


func _profile() -> Dictionary:
	var j: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://data/vehicles/platform/bodies/test_saloon.json"))
	return j.profile


func test_corner_meets_its_lines_with_no_curvature() -> void:
	var pts := PackedVector2Array([Vector2(0, 0), Vector2(1, 0), Vector2(1, 1)])
	var c := Curve2.curve(pts, PackedFloat32Array([0.0, 0.1, 0.0]))
	var p: PackedVector2Array = c.p
	var tin: PackedVector2Array = c.tin
	# the corner reaches 2.12 r along each leg (a 90 degree corner)
	var d := Curve2.reaches(pts, PackedFloat32Array([0.0, 0.1, 0.0]))
	t.near(d[1].x, 0.212, 0.001, "a 90 degree corner of radius 0.1 reaches 0.212 m along its legs")
	t.near(p[1].distance_to(Vector2(1.0 - 0.212, 0.0)), 0.0, 1e-4, "the corner starts on the first line")
	# the turn between neighbouring samples is small at the ends (zero curvature) and largest at the apex
	var first := absf(tin[1].angle_to(tin[2]))
	var mid := absf(tin[1 + Curve2.CORNER_N / 2].angle_to(tin[2 + Curve2.CORNER_N / 2]))
	t.ok(first < mid * 0.25, "the corner turns slowly where it leaves the line (%.4f against %.4f at the apex)" % [first, mid])
	# the apex radius: the arc between two samples over their turn
	var r := p[1 + Curve2.CORNER_N / 2].distance_to(p[2 + Curve2.CORNER_N / 2]) / maxf(mid, 1e-9)
	t.near(r, 0.1, 0.015, "the apex radius is the asked radius (%.4f)" % r)
	var send := float((c.s as PackedFloat32Array)[p.size() - 1])
	t.ok(send > 2.0 - 0.424 + 0.30 and send < 2.0, "the arc length runs the whole curve, the corner shorter than its legs (%.4f)" % send)


func test_sharp_vertex_is_a_crease() -> void:
	var c := Curve2.curve(PackedVector2Array([Vector2(0, 0), Vector2(1, 0), Vector2(2, 0.3)]), PackedFloat32Array([0.0, 0.0, 0.0]))
	t.ok((c.crease as PackedInt32Array).size() == 1, "a vertex of radius 0 is one crease point")
	var k: int = c.crease[0]
	t.ok((c.tin[k] as Vector2).angle_to(c.tout[k]) > 0.2, "the crease keeps its two tangents")


func test_profile_errors_are_named() -> void:
	t.ok((Profile.read(null).errors as Array)[0].begins_with("loft_profile"), "not an object")
	var p := _profile().duplicate(true)
	p.erase("side")
	t.ok(str(Profile.read(p).errors[0]).begins_with("loft_side:missing"), "no side view")
	p = _profile().duplicate(true)
	p.side.nose = [[-2.25, 0.93], [-2.35, 0.3]]
	t.ok((Profile.read(p).errors as Array).any(func(e: String) -> bool: return e.begins_with("loft_raked_end")), "a raked nose is refused in this version")
	p = _profile().duplicate(true)
	p.side.belt = [[-2.25, 1.2], [2.25, 1.2]]
	t.ok((Profile.read(p).errors as Array).any(func(e: String) -> bool: return e.begins_with("loft_nesting")), "a belt over the top line")
	p = _profile().duplicate(true)
	p.side.top = [[1.0, 1.0], [0.0, 1.2]]
	t.ok((Profile.read(p).errors as Array).any(func(e: String) -> bool: return e.begins_with("loft_line:side.top")), "a line that runs back")
	p = _profile().duplicate(true)
	p.features = ["wing"]
	t.ok((Profile.read(p).errors as Array).has("loft_feature:wing"), "an unknown feature line")
	t.ok((Profile.read(_profile()).errors as Array).is_empty(), "the test saloon reads clean (%s)" % [Profile.read(_profile()).errors])


func test_value_tables_blend_smoothly() -> void:
	var tb := PackedVector2Array([Vector2(0.0, 1.0), Vector2(1.0, 3.0)])
	t.near(Profile.value(tb, -1.0), 1.0, 1e-6, "before the first key")
	t.near(Profile.value(tb, 0.5), 2.0, 1e-6, "smootherstep half way")
	t.near(Profile.value(tb, 0.01), 1.0, 0.001, "flat at a key (no kink along the length)")


func test_test_saloon_levels() -> void:
	Loft.clear()
	var r := Loft.load_id("test_saloon")
	t.ok(r.ok, "the test saloon builds (%s)" % [r.errors])
	if not r.ok:
		return
	print("    loft test_saloon: all levels built in %.1f ms" % r.ms)
	t.less(float(r.ms), 150.0, "all levels build in under 150 ms (%.1f)" % r.ms)
	t.ok(is_same(Loft.load_id("test_saloon"), r), "a second load is the cached build")
	var want := [[14000, 18000], [4000, 5000], [1400, 2000], [400, 600]]
	for k in 4:
		var a: Dictionary = r.levels[k]
		t.ok(int(a.tris) >= want[k][0] and int(a.tris) <= want[k][1], "level %s: %d triangles (%d to %d)" % [Loft.LEVELS[k].name, a.tris, want[k][0], want[k][1]])
		_check_level(a, k)
	# levels by building again: fewer stations and points each
	for k in range(1, 4):
		t.ok(int(r.levels[k].stations) < int(r.levels[k - 1].stations) and int(r.levels[k].points) < int(r.levels[k - 1].points), "level %d has fewer stations and points" % k)


func _check_level(a: Dictionary, k: int) -> void:
	var v: PackedVector3Array = a.verts
	var n: PackedVector3Array = a.norms
	var uv: PackedVector2Array = a.uvs
	var m: int = a.points
	var ns: int = a.stations
	# the first stations x points vertices are the right half grid, one section after another, all the same count
	var bad_n := 0
	var inward := 0
	for j in range(1, ns - 1):
		var mid := Vector3(0.0, (v[j * m].y + v[j * m + m - 1].y) * 0.5, v[j * m].z)
		for q in m:
			var i := j * m + q
			if absf(n[i].length() - 1.0) > 0.001:
				bad_n += 1
			if v[i].x > 0.05 and n[i].dot(v[i] - mid) <= 0.0:
				inward += 1
		if absf(v[j * m].z - v[j * m + m - 1].z) > 1e-6:
			t.ok(false, "station %d is one z plane" % j)
	t.ok(bad_n == 0, "level %d: unit normals (%d not)" % [k, bad_n])
	t.ok(inward == 0, "level %d: normals face out (%d face in)" % [k, inward])
	var right := 0
	var left := 0
	for p: Vector3 in v:
		if p.x > 1e-6:
			right += 1
		elif p.x < -1e-6:
			left += 1
	t.ok(right == left, "level %d: the left half mirrors the right (%d and %d)" % [k, right, left])
	var uv_ok := true
	for q: Vector2 in uv:
		uv_ok = uv_ok and q.x >= -1e-4 and q.x <= 1.0001 and q.y >= -1e-4 and q.y <= 2.0001
	t.ok(uv_ok, "level %d: (u, v) in 0..1 by 0..2" % k)
	if k == 0:
		# the two feature lines: their two rows 8 mm apart on every station
		var rows: Array = Loft._strip_rows(Loft.LEVELS[0], m)
		var worst := 0.0
		for j in ns:
			for s: int in rows:
				worst = maxf(worst, absf(v[j * m + s].distance_to(v[j * m + s + 1]) - 0.008))
		t.less(worst, 0.0006, "player level: each feature line is two rows 8 mm apart (worst %.4f m off)" % worst)
		var strips := 0
		for b: int in a.strip:
			strips += b
		t.ok(strips == 2 * 2 * 2 * (ns - 1), "player level: the strip faces of two lines on both sides (%d)" % strips)
