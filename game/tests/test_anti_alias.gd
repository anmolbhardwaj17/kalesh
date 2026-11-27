## P2-478: the look-wide anti-aliasing modes (game/render/anti_alias.gd): parsing, which modes are temporal, and that
## applying a mode to a viewport sets exactly its AA and 3D scaling and reads back as the same mode.
extends RefCounted

const AA := preload("res://render/anti_alias.gd")

var t
var tree: SceneTree


func test_parse() -> void:
	var p: Array = AA.parse("metalfx@0.67")
	t.ok(p[0] == "metalfx", "metalfx@0.67 is metalfx")
	t.near(float(p[1]), 0.67, 1e-6, "at scale 0.67")
	t.near(float(AA.parse("fsr2")[1]), 0.77, 1e-6, "a scaled kind with no scale runs at 0.77")
	t.near(float(AA.parse("fsr2@0.2")[1]), 0.5, 1e-6, "scale is clamped to 0.5 or more")
	t.near(float(AA.parse("taa@0.5")[1]), 1.0, 1e-6, "an unscaled kind keeps scale 1")


func test_temporal() -> void:
	for m in ["taa", "metalfx@0.77", "fsr2@0.67"]:
		t.ok(AA.temporal(m), "%s is temporal" % m)
	for m in ["off", "fxaa", "smaa", "msaa2", "fsr1@0.77"]:
		t.ok(not AA.temporal(m), "%s is not temporal" % m)


func test_apply_round_trip() -> void:
	var vp := SubViewport.new()
	tree.root.add_child(vp)
	for m in ["off", "fxaa", "smaa", "msaa2", "taa", "fsr2@0.67", "fsr1@0.77"]:
		var r: Dictionary = AA.apply(vp, m)
		t.ok(r.mode == m and AA.current(vp) == m, "%s applies and reads back (%s)" % [m, AA.current(vp)])
	AA.apply(vp, "taa")
	AA.apply(vp, "off")
	t.ok(not vp.use_taa and vp.msaa_3d == Viewport.MSAA_DISABLED and vp.scaling_3d_scale == 1.0, "off clears TAA, MSAA and scaling")
	t.ok(AA.apply(vp, "nonsense").mode == "off", "an unknown mode is off")
	vp.queue_free()


## The look runs a temporal AA (DEFAULT), whose history averages the soft Low filter's turning taps into a smooth
## penumbra, so the sun's filter is soft Low with the wider blur; with no AA (aa-off) the soft taps would draw dots
## (P2-105, P2-265), so the filter is hard and the blur 1.0. (Moved from test_style.gd: the module size rule.)
func test_sun_shadow_filter_follows_the_aa() -> void:
	var SB: GDScript = load("res://render/styles/stylised_b.gd")
	var root := Node3D.new()
	tree.root.add_child(root)
	var sun := DirectionalLight3D.new()
	root.add_child(sun)
	var preset: Resource = load("res://render/styles/stylised_b.tres")
	var light: Resource = load("res://render/styles/light_afternoon.tres")
	var st: RefCounted = SB.new(preset, light)
	t.ok(AA.temporal(AA.DEFAULT), "the look's AA (%s) is temporal" % AA.DEFAULT)
	st.setup_sun(sun)
	t.ok(SB._shadow_q == RenderingServer.SHADOW_QUALITY_SOFT_LOW, "under a temporal AA the sun's shadow filter is soft Low")
	t.near(sun.shadow_blur, SB.TEMPORAL_BLUR, 1e-6, "with the wider temporal blur")
	var hard: RefCounted = SB.new(preset, light)
	hard.set_off(PackedStringArray(["aa-off"]))
	hard.setup_sun(sun)
	t.ok(SB._shadow_q == RenderingServer.SHADOW_QUALITY_HARD, "with no AA (aa-off) the filter is hard (no rotated soft taps)")
	t.near(sun.shadow_blur, 1.0, 1e-6, "and the blur is 1.0")
	st.setup_sun(sun)
	root.free()
