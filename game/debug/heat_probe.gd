## The heat shimmer checks (P2-356): the debug hook city('heat', opts) of docs/GAME_HOOKS.md, in any scene. A child of
## the city probe, made on its first call. The full-screen heat shimmer (render/shaders/shimmer.gdshader, made by
## stylised_b.gd) repaints the picture from the copy taken before the transparent pass, so the order it draws in decides
## whether vehicle glass survives it. Options, applied in this order (each optional):
##   add: true        a HeatShimmer in a scene that has none (one that opted out, the car bay), at the clock's heat
##   shimmer: bool    shows or hides every HeatShimmer node (the A/B)
##   mask: bool       paints where the pass moves the picture in green (shimmer.gdshader show_mask)
##   variant: "now" | "before"   the shimmer's shader: the game's, or the pass as it was before P2-356
##                    (shimmer_before.gdshader), for the same-session cost A/B (shimmer_cost)
##   flag: bool       vehicle glass (vehicle_glass and vehicle_p_glass materials) drawn as flat magenta (glass_flag), or back
##   count: true      in the next drawn frame: flagPx (magenta pixels: glass the camera sees), maskPx (green), size
## Answers {shimmers: [{path, visible, priority, sortingOffset}], flagged (materials), heat} plus the count.
extends Node

const FLAG_SHADER := preload("res://debug/glass_flag.gdshader")
const GLASS_SHADERS := ["vehicle_glass.gdshader", "vehicle_p_glass.gdshader"]
const BEFORE_SHADER := preload("res://debug/shimmer_before.gdshader")
const NOW_SHADER := preload("res://render/shaders/shimmer.gdshader")
const DayCycle := preload("res://render/day_cycle.gd")

## [material, original shader, {uniform: value}] while flagged
var _flagged: Array = []


func run(o: Dictionary) -> Dictionary:
	var root := get_tree().current_scene
	if root == null:
		return {"ok": false, "error": "city(heat): no scene"}
	if bool(o.get("add", false)) and _shimmers(root).is_empty():
		var we := root.find_children("*", "WorldEnvironment", true, false)
		if we.is_empty():
			return {"ok": false, "error": "city(heat, {add}): the scene has no WorldEnvironment"}
		var heat: float = DayCycle.at(get_node("/root/DayClock").hour).heat
		var mi: MeshInstance3D = load("res://render/styles/stylised_b.gd").make_shimmer(maxf(heat, 0.3))
		(we[0] as Node).get_parent().add_child(mi)
	if o.has("shimmer"):
		for mi: MeshInstance3D in _shimmers(root):
			mi.visible = bool(o.shimmer)
	if o.has("mask"):
		for mi: MeshInstance3D in _shimmers(root):
			(mi.mesh.surface_get_material(0) as ShaderMaterial).set_shader_parameter("show_mask", bool(o.mask))
	if o.has("variant"):
		for mi: MeshInstance3D in _shimmers(root):
			(mi.mesh.surface_get_material(0) as ShaderMaterial).shader = BEFORE_SHADER if str(o.variant) == "before" else NOW_SHADER
	if o.has("flag"):
		_flag(root, bool(o.flag))
	var out := {"shimmers": [], "flagged": _flagged.size()}
	for mi: MeshInstance3D in _shimmers(root):
		var m := mi.mesh.surface_get_material(0) as ShaderMaterial
		out.shimmers.append({"path": str(mi.get_path()), "visible": mi.is_visible_in_tree(), "priority": m.render_priority,
			"sortingOffset": mi.sorting_offset, "strength": m.get_shader_parameter("strength"),
			"variant": "before" if m.shader == BEFORE_SHADER else "now"})
	if bool(o.get("count", false)):
		await RenderingServer.frame_post_draw
		var img := get_viewport().get_texture().get_image()
		if img == null or img.is_empty():
			return {"ok": false, "error": "city(heat, {count}): the viewport gave no image (headless?)"}
		out.merge(_count(img))
	return {"ok": true, "result": out}


func _shimmers(root: Node) -> Array:
	var out := []
	for n: Node in root.find_children("HeatShimmer*", "MeshInstance3D", true, false):
		out.append(n)
	return out


## Swaps every vehicle glass material in the scene to the flag shader (on) or back (off), keeping its uniforms.
func _flag(root: Node, on: bool) -> void:
	if not on:
		for e: Array in _flagged:
			var m := e[0] as ShaderMaterial
			m.shader = e[1]
			for k: String in e[2]:
				m.set_shader_parameter(k, e[2][k])
		_flagged = []
		return
	if not _flagged.is_empty():
		return
	var mats := {}
	for n: Node in root.find_children("*", "GeometryInstance3D", true, false):
		var meshes: Array[Mesh] = []
		if n is MeshInstance3D:
			var mi := n as MeshInstance3D
			if mi.mesh != null:
				meshes.append(mi.mesh)
			for s in mi.get_surface_override_material_count():
				_take(mi.get_surface_override_material(s), mats)
		elif n is MultiMeshInstance3D and (n as MultiMeshInstance3D).multimesh != null:
			meshes.append((n as MultiMeshInstance3D).multimesh.mesh)
		_take((n as GeometryInstance3D).material_override, mats)
		for mesh: Mesh in meshes:
			if mesh == null:
				continue
			for s in mesh.get_surface_count():
				_take(mesh.surface_get_material(s), mats)
	for m: ShaderMaterial in mats:
		var keep := {}
		for u: Dictionary in m.shader.get_shader_uniform_list():
			keep[u.name] = m.get_shader_parameter(u.name)
		_flagged.append([m, m.shader, keep])
		m.shader = FLAG_SHADER


func _take(m: Material, mats: Dictionary) -> void:
	if m is ShaderMaterial and (m as ShaderMaterial).shader != null and (m as ShaderMaterial).shader.resource_path.get_file() in GLASS_SHADERS:
		mats[m] = true


## Magenta (the glass flag) and green (the shimmer mask) pixels of a frame, after the tonemap and grade.
func _count(img: Image) -> Dictionary:
	var flag := 0
	var mask := 0
	var w := img.get_width()
	var h := img.get_height()
	for y in h:
		for x in w:
			var c := img.get_pixel(x, y)
			if c.r > 0.55 and c.b > 0.55 and c.g < 0.35:
				flag += 1
			elif c.g > 0.55 and c.r < 0.4 and c.b < 0.4:
				mask += 1
	return {"size": [w, h], "flagPx": flag, "maskPx": mask, "maskShare": snappedf(float(mask) / float(maxi(w * h, 1)), 0.0001)}
