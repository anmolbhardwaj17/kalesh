## The heat shimmer pass (P2-356, render/shaders/shimmer.gdshader made by stylised_b.gd make_shimmer).
extends RefCounted

const DIR := "res://render/styles/"

var t
var tree: SceneTree


## P2-356: the heat shimmer repaints the screen from the copy taken before the transparent pass, so it must draw first
## there (lowest priority, farthest sort) or it erases the vehicle glass blended before it; its ground mask must not
## hang on an absolute world height (the streamed city stands about 216 m up).
func test_heat_shimmer_draws_first() -> void:
	var mi: MeshInstance3D = load(DIR + "stylised_b.gd").make_shimmer(1.0)
	var m := mi.mesh.surface_get_material(0) as ShaderMaterial
	t.ok(m.render_priority == Material.RENDER_PRIORITY_MIN, "the shimmer has the lowest render priority (%d)" % m.render_priority)
	t.ok(mi.sorting_offset <= -1.0e5, "the shimmer sorts behind everything (offset %.0f)" % mi.sorting_offset)
	t.ok(mi.visible and mi.name == "HeatShimmer", "made shown at heat 1, named HeatShimmer")
	var cool: MeshInstance3D = load(DIR + "stylised_b.gd").make_shimmer(0.2)
	t.ok(not cool.visible, "hidden under heat 0.3")
	cool.free()
	var code: String = m.shader.code
	t.ok(code.contains("hint_normal_roughness_texture") and not code.contains("smoothstep(0.3, 2.2, wp.y)"), "the ground mask reads the surface normal, not the world height")
	mi.free()
