## The cine core's camera path maths (P2-107, moved from game/debug/reel_path.gd in P2-487, game/cine/cam_path.gd):
## splines through the keys, easing, dolly zoom, shake, speed ramps and depth of field.
extends RefCounted

const CamPath := preload("res://cine/cam_path.gd")

var t
var tree: SceneTree


func _keys() -> Array:
	return CamPath.normalise([
		{"t": 0.0, "pos": [0, 10, 0], "look": [0, 0, -100], "fov": 40},
		{"t": 1.0, "pos": [10, 12, 0], "fov": 60, "focus_m": 3},
		{"t": 3.0, "pos": [30, 20, 5], "look": [50, 0, -100], "focus_m": 250, "hour": 18.0},
	])


func test_spline_passes_through_every_key_and_fills_fields() -> void:
	var k := _keys()
	t.ok(k.size() == 3, "three keys")
	t.ok((k[1].look as Vector3).is_equal_approx(Vector3(0, 0, -100)), "a missing look is carried from the nearest key")
	t.near(float(k[2].fov), 60.0, 1e-6, "a missing fov is carried")
	t.near(float(k[0].focus_m), 3.0, 1e-6, "a missing focus is carried from the nearest key")
	t.near(float(k[0].hour), 18.0, 1e-6, "an hour is carried")
	for i in 3:
		var p := CamPath.sample(k, float(k[i].t))
		t.ok((p.pos as Vector3).is_equal_approx(k[i].pos), "the path passes through key %d" % i)
	var before := CamPath.sample(k, -1.0)
	t.ok((before.pos as Vector3).is_equal_approx(Vector3(0, 10, 0)), "before the first key the pose holds")


func test_spline_speed_is_continuous_through_a_key() -> void:
	var k := _keys()
	var e := 1e-3
	var v_in: Vector3 = ((CamPath.sample(k, 1.0).pos as Vector3) - (CamPath.sample(k, 1.0 - e).pos as Vector3)) / e
	var v_out: Vector3 = ((CamPath.sample(k, 1.0 + e).pos as Vector3) - (CamPath.sample(k, 1.0).pos as Vector3)) / e
	t.less(v_in.distance_to(v_out), 0.05 * maxf(v_in.length(), 1.0), "velocity in and out of a key match (no kink)")


func test_scalars_never_overshoot_their_keys() -> void:
	var k := _keys()
	for i in 31:
		var p := CamPath.sample(k, i * 0.1)
		t.ok(float(p.fov) >= 40.0 - 1e-6 and float(p.fov) <= 60.0 + 1e-6, "fov stays between its keys at %.1f s" % (i * 0.1))
		t.ok(float(p.focus_m) >= 3.0 - 1e-6 and float(p.focus_m) <= 250.0 + 1e-6, "focus stays between its keys")


func test_easing() -> void:
	for kind: String in ["linear", "in", "out", "inout"]:
		t.near(CamPath.ease_t(0.0, kind), 0.0, 1e-9, "%s starts at 0" % kind)
		t.near(CamPath.ease_t(1.0, kind), 1.0, 1e-9, "%s ends at 1" % kind)
	t.near(CamPath.ease_t(0.5, "inout"), 0.5, 1e-9, "inout is symmetric")
	t.less(CamPath.ease_t(0.1, "inout"), 0.1, "inout starts slow")
	t.less(CamPath.ease_t(0.5, "in"), 0.5, "in starts slow")


func test_dolly_zoom_keeps_the_subject_size() -> void:
	t.near(CamPath.dolly_fov(40.0, 50.0, 50.0), 40.0, 1e-4, "same distance, same fov")
	var far := CamPath.dolly_fov(40.0, 50.0, 100.0)
	t.less(far, 40.0, "moving away narrows the fov")
	var w0 := 2.0 * 50.0 * tan(deg_to_rad(40.0) * 0.5)
	var w1 := 2.0 * 100.0 * tan(deg_to_rad(far) * 0.5)
	t.near(w1, w0, 1e-3, "the subject width stays")


func test_shake_is_seeded_and_bounded() -> void:
	var a := CamPath.shake(1.234, 5, 0.3, 0.7)
	var b := CamPath.shake(1.234, 5, 0.3, 0.7)
	t.ok(a.is_equal_approx(b), "the same seed shakes the same way")
	t.ok(not a.is_equal_approx(CamPath.shake(1.234, 6, 0.3, 0.7)), "another seed shakes another way")
	var peak := 0.0
	for i in 600:
		var s := CamPath.shake(i / 60.0, 5, 0.3, 0.7)
		peak = maxf(peak, maxf(absf(s.x), maxf(absf(s.y), absf(s.z))))
	t.less(peak, 0.4, "the shake stays near its amplitude")
	t.ok(CamPath.shake(1.0, 5, 0.0, 0.7) == Vector3.ZERO, "no amplitude, no shake")


func test_speed_ramp_footage_time() -> void:
	t.near(CamPath.footage_time([], 120, 60.0), 2.0, 1e-9, "no ramp: footage time is output time")
	var ramp := [[0.0, 3.0], [1.0, 1.0]]
	t.near(CamPath.speed_at(ramp, 0.5), 2.0, 1e-9, "linear between ramp keys")
	t.near(CamPath.speed_at(ramp, 5.0), 1.0, 1e-9, "after the last key the speed holds")
	var tau := CamPath.footage_time(ramp, 120, 60.0)
	t.ok(tau > 2.9 and tau < 3.1, "a 3x to 1x ramp over the first second adds about a second of footage (got %.3f)" % tau)


func test_depth_of_field_narrows_with_aperture() -> void:
	var wide := CamPath.dof(3.0, 1.4)
	var narrow := CamPath.dof(3.0, 11.0)
	t.ok(float(wide.far_m) - float(wide.near_m) < float(narrow.far_m) - float(narrow.near_m), "a wide aperture has a thinner sharp zone")
	t.ok(float(wide.amount) > float(narrow.amount), "and a stronger blur")
	t.ok(float(wide.near_m) < 3.0 and float(wide.far_m) > 3.0, "the focus distance is sharp")


func test_look_basis_points_at_the_target_and_rolls() -> void:
	var b := CamPath.look_basis(Vector3.ZERO, Vector3(0, 0, -10), 0.0)
	t.ok((-b.z).is_equal_approx(Vector3(0, 0, -1)), "the camera looks down -Z at the target")
	t.ok(b.y.is_equal_approx(Vector3.UP), "no roll keeps the horizon level")
	var r := CamPath.look_basis(Vector3.ZERO, Vector3(0, 0, -10), 10.0)
	t.ok((-r.z).is_equal_approx(Vector3(0, 0, -1)), "roll keeps the view direction")
	t.near(rad_to_deg(r.y.angle_to(Vector3.UP)), 10.0, 1e-3, "roll tilts the horizon by its degrees")
	var down := CamPath.look_basis(Vector3(0, 100, 0), Vector3(0, 0, 0), 0.0)
	t.ok((-down.z).is_equal_approx(Vector3(0, -1, 0)), "a straight down look works")
