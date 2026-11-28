## The shimmer check of the harness (P2-076; debug hook city('shimmer', opts), scenario shimmer_scan, report
## harness/bin/shimmer.mjs): z-fighting and depth flicker in the current view, measured on the frame. Every drawn
## surface is swapped for a flat code colour (its slot: one mesh instance surface, or one multimesh surface with a
## few bits of the instance), and the same camera draws the view in a plain side viewport several times. In each pass
## every surface is nudged along the view ray by +-depthM (1 mm) with a sign from a hash of its slot and instance:
## the nudge is along the ray, so nothing moves on screen and an edge flips no pixel, while two surfaces closer than
## the nudge (two faces in one plane, a layer offset too thin for the depth precision at 4 km from the origin)
## swap which one wins a pixel. That is the flicker the player sees when the camera moves. The frames go to `dir` as
## PNG (with the beauty frame and a legend of the slots); harness/bin/shimmer.mjs (tools/shimmer/flicker.mjs) compares
## them and names the two surfaces of every flipping block. The materials go back; nothing moves; debug only.
##   {dir, key, passes: 9, depthM: 0.001, fixture: bool, rangeM: 400}
## Answers {key, size, frames: [png], beauty: png, legend: json, slots, fixture}. With `fixture` two overlapping quads
## in one plane (and a pair 4 mm apart, which must not flip) are put 0.6 m in front of the camera first: the check proves
## it can fail before it is trusted to pass.
## The triangle dump of the same check (city('tris', opts), shimmer_tris.gd) is in the sibling file.
extends Node

const Edges := preload("res://debug/material_edges.gd")
const ID_SHADER := "
shader_type spatial;
render_mode unshaded, fog_disabled, shadows_disabled, CULL;
uniform vec2 code;
uniform int slot = 0;
uniform bool mm = false;
// a material that pushes its surface back along the view ray (its meta depth_push_m) gets the same push here
uniform float push_m = 0.0;
global uniform int shimmer_pass;
global uniform float shimmer_depth;
CUT_UNIFORMS
varying flat int inst;
// (flat: the provoking vertex's paint names the triangle)
float lin(float v) { return v <= 0.04045 ? v / 12.92 : pow((v + 0.055) / 1.055, 2.4); }
void vertex() {
	// the sign key: the slot's own bits (two surfaces next in the slot order always differ in bit 0), turned by a
	// hash of the instance's place (a multimesh slot is shared by its instances and by every node of that mesh) and of
	// the triangle's part code (UV2: two parts of one merged kit mesh that fight show). Never the vertex colour: it
	// shades across a face (contact grime, wear), so the corners of one face took different pushes, the face tilted
	// and its own two triangles crossed along their diagonal, a flip no game frame ever shows (P2-076 round 2).
	vec3 o = floor(MODEL_MATRIX[3].xyz * 64.0);
	uint h = mm ? (uint(int(o.x)) * 73856093u ^ uint(int(o.y)) * 19349663u ^ uint(int(o.z)) * 83492791u) : 0u;
	h ^= uint(int(floor(UV2.x * 8.0 + 0.5))) * 40503u;
	h ^= h >> 15u; h *= 2246822519u; h ^= h >> 13u;
	inst = int(h & 63u);
	uint key = uint(slot) ^ ((h >> 6u) & 15u);
	float s = 0.0;
	if (shimmer_pass > 0) {
		int k = (shimmer_pass - 1) / 2;
		float b = float((key >> uint(k)) & 1u) * 2.0 - 1.0;
		s = (shimmer_pass - 1) % 2 == 0 ? b : -b;
	}
	vec4 v = MODELVIEW_MATRIX * vec4(VERTEX, 1.0);
	v.xyz *= 1.0 + (s * shimmer_depth + push_m) / max(length(v.xyz), 1e-4);
	POSITION = PROJECTION_MATRIX * v;
}
void fragment() {
	CUT_TEST
	ALBEDO = vec3(lin(code.x), lin(code.y), lin(float(inst * 4) / 255.0));
}
"
const CUT_UNIFORMS := "uniform sampler2D cut_tex : source_color, filter_linear_mipmap, repeat_enable;\nuniform float cut = 0.5;\nuniform vec4 cut_uv = vec4(1.0, 1.0, 0.0, 0.0);\nuniform float cut_a = 1.0;"
const CUT_TEST := "if (texture(cut_tex, UV * cut_uv.xy + cut_uv.zw).a * cut_a < cut) { discard; }"
const HIDE_SHADER := "
shader_type spatial;
render_mode unshaded, shadows_disabled, cull_disabled;
void vertex() { POSITION = vec4(2.0, 2.0, 2.0, 1.0); }
void fragment() { discard; }
"
## The depth nudge of a pass (m): two surfaces nudged opposite ways swing 2 mm against each other, over the vertex
## error of float positions 4 km from the origin (about 0.5 mm) and under the layer table's smallest step (4 mm,
## game/world/kits/layers.gd, WORLD_LOGIC.md "Coplanar layers").
const DEPTH_M := 0.001
## The passes: the first plain, then four pairs of opposite signs (four bits of the sign key), so any two surfaces
## whose key bits differ are drawn both ways round.
const PASSES := 9
const SLOTS := 4095

var _shaders := {}
var _globals_added := false
var _hide: ShaderMaterial = null
var _no_material: StandardMaterial3D = null


func run(o: Dictionary) -> Dictionary:
	var vp := get_viewport()
	var cam := vp.get_camera_3d()
	if cam == null:
		return {"ok": false, "error": "shimmer: no camera"}
	var dir := str(o.get("dir", ""))
	if dir == "":
		dir = ProjectSettings.globalize_path("res://").path_join("../harness/reports/shimmer/frames").simplify_path()
	DirAccess.make_dir_recursive_absolute(dir)
	var key := str(o.get("key", "view"))
	var passes := int(o.get("passes", PASSES))
	var depth_m := float(o.get("depthM", DEPTH_M))
	_globals()
	var range_m := float(o.get("rangeM", 400.0))
	var fixture: Node3D = null
	if o.get("fixture", false):
		fixture = _fixture(cam)
		await RenderingServer.frame_post_draw
	await RenderingServer.frame_post_draw
	var beauty := vp.get_texture().get_image()
	if beauty == null or beauty.is_empty():
		_end(fixture)
		return {"ok": false, "error": "shimmer: the viewport gave no image (headless?)"}
	var w := beauty.get_width()
	var h := beauty.get_height()
	var beauty_png := dir.path_join(key + "__beauty.png")
	beauty.save_png(beauty_png)
	# every drawn surface, nearest first, gets a slot
	var uses := []
	_collect(get_tree().root, cam, uses)
	uses.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return float(a.dist) < float(b.dist))
	var legend := []
	var undo := _swap(uses, legend)
	var sub := SubViewport.new()
	sub.size = Vector2i(w, h)
	sub.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	sub.msaa_3d = Viewport.MSAA_DISABLED
	sub.screen_space_aa = Viewport.SCREEN_SPACE_AA_DISABLED
	sub.use_taa = false
	sub.use_debanding = false
	sub.positional_shadow_atlas_size = 0
	sub.scaling_3d_scale = 1.0
	var c2 := Camera3D.new()
	c2.fov = cam.fov
	c2.near = cam.near
	c2.far = minf(cam.far, range_m)
	c2.keep_aspect = cam.keep_aspect
	c2.cull_mask = cam.cull_mask
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color(0, 0, 0)
	env.ambient_light_source = Environment.AMBIENT_SOURCE_DISABLED
	env.tonemap_mode = Environment.TONE_MAPPER_LINEAR
	c2.environment = env
	c2.attributes = CameraAttributesPractical.new()
	sub.add_child(c2)
	add_child(sub)
	c2.make_current()
	var base := cam.global_transform
	c2.global_transform = base
	RenderingServer.global_shader_parameter_set("shimmer_depth", depth_m)
	var frames := []
	for k in passes:
		RenderingServer.global_shader_parameter_set("shimmer_pass", k)
		await RenderingServer.frame_post_draw
		await RenderingServer.frame_post_draw
		var img := sub.get_texture().get_image()
		if img == null or img.is_empty():
			break
		img.convert(Image.FORMAT_RGB8)
		var png := dir.path_join("%s__id%d.png" % [key, k])
		img.save_png(png)
		frames.append(png)
	RenderingServer.global_shader_parameter_set("shimmer_pass", 0)
	_restore(undo)
	sub.queue_free()
	_end(fixture)
	if frames.size() != passes:
		return {"ok": false, "error": "shimmer: the code view gave no image"}
	var legend_file := dir.path_join(key + "__legend.json")
	var f := FileAccess.open(legend_file, FileAccess.WRITE)
	f.store_string(JSON.stringify({"key": key, "size": [w, h], "cam": Edges.v3(base.origin), "slots": legend}))
	f.close()
	return {"ok": true, "result": {"key": key, "size": [w, h], "frames": frames, "beauty": beauty_png, "legend": legend_file, "slots": legend.size(), "fixture": fixture != null}}


## The two global uniforms the code shader reads (added once a run; they stay for the session, debug only).
func _globals() -> void:
	# (global_shader_parameter_get_list is editor only: an error line in a game run)
	if _globals_added:
		return
	RenderingServer.global_shader_parameter_add("shimmer_pass", RenderingServer.GLOBAL_VAR_TYPE_INT, 0)
	RenderingServer.global_shader_parameter_add("shimmer_depth", RenderingServer.GLOBAL_VAR_TYPE_FLOAT, DEPTH_M)
	_globals_added = true


# ------------------------------------------------------------------ the fixture


## Two quads in one plane that overlap (must flip) and two quads 4 mm apart (must not), 0.6 m in front of the camera,
## left and right of the centre. Each has its own plain material.
func _fixture(cam: Camera3D) -> Node3D:
	var root := Node3D.new()
	root.name = "ShimmerFixture"
	var b := cam.global_transform.basis
	var at := cam.global_position - b.z * 0.6
	var cols := [Color(0.8, 0.2, 0.2), Color(0.2, 0.3, 0.8), Color(0.8, 0.7, 0.2), Color(0.2, 0.7, 0.3)]
	# [name, side offset, offset along the view (toward the camera), colour]
	var quads := [["ShimmerFixtureFightA", -0.75, 0.0, 0], ["ShimmerFixtureFightB", -0.55, 0.0, 1], ["ShimmerFixtureGapA", 0.75, 0.0, 2], ["ShimmerFixtureGapB", 0.95, 0.004, 3]]
	for q: Array in quads:
		var mi := MeshInstance3D.new()
		mi.name = str(q[0])
		var qm := QuadMesh.new()
		qm.size = Vector2(0.14, 0.14)
		mi.mesh = qm
		var m := StandardMaterial3D.new()
		m.albedo_color = cols[int(q[3])]
		mi.material_override = m
		mi.set_meta("styled", true)
		root.add_child(mi)
	get_tree().root.add_child(root)
	# a little turned off square on, as a wall is seen from the street; the pairs are offset in that plane, the gap
	# pair also along its normal
	var qb := b * Basis(Vector3.UP, 0.35)
	for i in quads.size():
		var mi: MeshInstance3D = root.get_child(i)
		var q: Array = quads[i]
		var side := -0.65 if i < 2 else 0.65
		mi.global_transform = Transform3D(qb, at + (b.x * side + qb.x * (float(q[1]) - side) + qb.y * 0.1 * float(i % 2)) * 0.2 + qb.z * float(q[2]))
	return root


func _end(fixture: Node3D) -> void:
	if fixture != null:
		fixture.queue_free()


# ------------------------------------------------------------------ the code view


## Every visible geometry instance under `node` with its distance: {node, mesh, dist, hide}.
func _collect(node: Node, cam: Camera3D, uses: Array) -> void:
	if node == self:
		return
	if node is Decal and (node as Decal).is_visible_in_tree():
		uses.append({"node": node, "mesh": null, "dist": INF, "hide": true})
	elif node is GeometryInstance3D and (node as GeometryInstance3D).is_visible_in_tree():
		var gi := node as GeometryInstance3D
		var mesh: Mesh = null
		if gi is MeshInstance3D:
			mesh = (gi as MeshInstance3D).mesh
		elif gi is MultiMeshInstance3D and (gi as MultiMeshInstance3D).multimesh != null:
			mesh = (gi as MultiMeshInstance3D).multimesh.mesh
		if mesh != null and fading_in(gi, cam.global_position):
			# a LOD level fading in over the one fading out: Godot draws both alpha blended (FADE_SELF), no depth fight
			uses.append({"node": gi, "mesh": null, "dist": INF, "hide": true})
		elif mesh != null and gi.cast_shadow != GeometryInstance3D.SHADOW_CASTING_SETTING_SHADOWS_ONLY:
			var box := gi.global_transform * gi.get_aabb()
			var p := cam.global_position
			var near := Vector3(clampf(p.x, box.position.x, box.end.x), clampf(p.y, box.position.y, box.end.y), clampf(p.z, box.position.z, box.end.z))
			uses.append({"node": gi, "mesh": mesh, "dist": near.distance_to(p), "hide": false})
		elif not (gi is MeshInstance3D) and not (gi is MultiMeshInstance3D):
			# labels, sprites, particles, CSG: no mesh to recode; hidden while the code view draws
			uses.append({"node": gi, "mesh": null, "dist": INF, "hide": true})
	for c in node.get_children():
		_collect(c, cam, uses)


## A mesh surface's name for the reports, with the module or piece id a multimesh draws (buildings.gd meta "module").
static func mesh_label(gi: GeometryInstance3D, mesh: Mesh, i: int) -> String:
	var n := Edges.mesh_name(mesh, i)
	return "%s <%s>" % [n, gi.get_meta("module")] if gi.has_meta("module") else n


## True while an instance fades in at its visibility range's begin (FADE_SELF): drawn alpha blended over the level
## fading out, so the two never fight for depth. Distance to the box centre, as Godot measures it.
static func fading_in(gi: GeometryInstance3D, eye: Vector3) -> bool:
	if gi.visibility_range_fade_mode != GeometryInstance3D.VISIBILITY_RANGE_FADE_SELF or gi.visibility_range_begin <= 0.0:
		return false
	var d := (gi.global_transform * gi.get_aabb()).get_center().distance_to(eye)
	# (measured in 4.7, game/world/landmarks/landmark_model.gd set_range: a level fades in from begin to begin + margin)
	return d >= gi.visibility_range_begin and d < gi.visibility_range_begin + gi.visibility_range_begin_margin


## The material a surface draws with (override, surface override, the mesh's own).
static func surface_material(gi: GeometryInstance3D, mesh: Mesh, i: int) -> Material:
	var m: Material = gi.material_override
	if m == null and gi is MeshInstance3D:
		m = (gi as MeshInstance3D).get_surface_override_material(i)
	if m == null:
		m = mesh.surface_get_material(i)
	return m


## True for a material that carries light or haze over the scene, not a surface (additive, no depth test).
static func overlay(m: Material) -> bool:
	if m is ShaderMaterial and (m as ShaderMaterial).shader != null:
		var code := (m as ShaderMaterial).shader.code
		return code.contains("blend_add") or code.contains("depth_test_disabled")
	if m is BaseMaterial3D:
		var b := m as BaseMaterial3D
		return b.blend_mode == BaseMaterial3D.BLEND_MODE_ADD or b.no_depth_test
	return false


static func two_sided(m: Material) -> bool:
	if m is BaseMaterial3D:
		return (m as BaseMaterial3D).cull_mode == BaseMaterial3D.CULL_DISABLED
	if m is ShaderMaterial and (m as ShaderMaterial).shader != null:
		return (m as ShaderMaterial).shader.code.contains("cull_disabled")
	return false


## The cut-out of a plain material (alpha scissor, hash or blend with an albedo texture): [texture, threshold, uv].
static func cutout(m: Material) -> Array:
	if not (m is BaseMaterial3D):
		return []
	var b := m as BaseMaterial3D
	if b.transparency == BaseMaterial3D.TRANSPARENCY_DISABLED or b.albedo_texture == null:
		return []
	var t := 0.5 if b.transparency != BaseMaterial3D.TRANSPARENCY_ALPHA else 0.02
	if b.transparency == BaseMaterial3D.TRANSPARENCY_ALPHA_SCISSOR:
		t = b.alpha_scissor_threshold
	return [b.albedo_texture, t, Vector4(b.uv1_scale.x, b.uv1_scale.y, b.uv1_offset.x, b.uv1_offset.y), b.albedo_color.a]


func _code_material(slot: int, m: Material, mm: bool) -> ShaderMaterial:
	if overlay(m):
		if _hide == null:
			_hide = ShaderMaterial.new()
			_hide.shader = Shader.new()
			_hide.shader.code = HIDE_SHADER
		return _hide
	var cut := cutout(m)
	var sk := ("both" if two_sided(m) else "back") + ("_cut" if not cut.is_empty() else "")
	if not _shaders.has(sk):
		var sh := Shader.new()
		sh.code = ID_SHADER.replace("CULL", "cull_disabled" if two_sided(m) else "cull_back") \
			.replace("CUT_UNIFORMS", CUT_UNIFORMS if not cut.is_empty() else "").replace("CUT_TEST", CUT_TEST if not cut.is_empty() else "")
		_shaders[sk] = sh
	var s := ShaderMaterial.new()
	s.shader = _shaders[sk]
	# slot + 1 as two 6 bit digits, each on a byte value that is a multiple of 4 (0 is "nothing drawn")
	var n := slot + 1
	s.set_shader_parameter("code", Vector2(float((n & 63) * 4) / 255.0, float(((n >> 6) & 63) * 4) / 255.0))
	s.set_shader_parameter("slot", slot)
	s.set_shader_parameter("mm", mm)
	s.set_shader_parameter("push_m", float(m.get_meta("depth_push_m", 0.0)))
	if not cut.is_empty():
		s.set_shader_parameter("cut_tex", cut[0])
		s.set_shader_parameter("cut", float(cut[1]))
		s.set_shader_parameter("cut_uv", cut[2])
		s.set_shader_parameter("cut_a", float(cut[3]))
	return s


## Puts the code materials on, one slot per mesh instance surface (multimeshes: per mesh surface, shared by the
## instances of that mesh; the instance bits tell them apart). Fills `legend` [{slot, node, mesh, material}].
## Returns what to undo.
func _swap(uses: Array, legend: Array) -> Array:
	var undo := []
	var mesh_slots := {}
	for u: Dictionary in uses:
		if u.hide:
			# (a decal is no GeometryInstance3D)
			var hn: Node3D = u.node
			undo.append([3, hn])
			hn.visible = false
			continue
		var gi: GeometryInstance3D = u.node
		var mesh: Mesh = u.mesh
		var mm := gi is MultiMeshInstance3D
		if mm and mesh_slots.has(mesh):
			continue
		var codes := []
		for i in mesh.get_surface_count():
			var m := surface_material(gi, mesh, i)
			if m == null:
				m = _none()
			var slot := legend.size() % SLOTS
			legend.append({"slot": slot, "node": str(gi.get_path()), "mesh": mesh_label(gi, mesh, i), "material": Edges.label(m), "mm": mm, "overlay": overlay(m), "dist": snappedf(float(u.dist), 0.1)})
			codes.append(_code_material(slot, m, mm))
		if mm:
			mesh_slots[mesh] = true
			for i in codes.size():
				undo.append([2, mesh, i, mesh.surface_get_material(i)])
				mesh.surface_set_material(i, codes[i])
			if gi.material_override != null:
				undo.append([0, gi, gi.material_override])
				gi.material_override = null
		else:
			var mi := gi as MeshInstance3D
			if gi.material_override != null:
				undo.append([0, gi, gi.material_override])
				gi.material_override = null
			for i in codes.size():
				undo.append([1, mi, i, mi.get_surface_override_material(i)])
				mi.set_surface_override_material(i, codes[i])
	return undo


func _restore(undo: Array) -> void:
	# backwards, so a surface override put back before the whole-instance override over it
	for j in range(undo.size() - 1, -1, -1):
		var r: Array = undo[j]
		match int(r[0]):
			0:
				if is_instance_valid(r[1]):
					(r[1] as GeometryInstance3D).material_override = r[2]
			1:
				if is_instance_valid(r[1]):
					(r[1] as MeshInstance3D).set_surface_override_material(int(r[2]), r[3])
			2:
				(r[1] as Mesh).surface_set_material(int(r[2]), r[3])
			3:
				if is_instance_valid(r[1]):
					(r[1] as Node3D).visible = true


func _none() -> Material:
	if _no_material == null:
		_no_material = StandardMaterial3D.new()
		_no_material.resource_name = "(no material)"
	return _no_material
