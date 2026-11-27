## The material audit of the harness (P2-083; debug hook city('materials', opts), scenario material_audit): what
## every visible surface of the current view is made of, measured on the frame, against the material library
## (game/render/materials/material_library.gd, game/data/materials.json).
## How: the frame as the player sees it is kept; then every material in the scene is swapped for a flat code colour
## (red and green its number, blue the distance) and the same camera draws the view again in a plain side viewport;
## the materials go back. For every 8 px block that lies inside one material the frame's local contrast (the standard
## deviation of 16 luma samples over their mean) says how much detail the eye gets there. Per material: its share of
## the frame, the median detail of its near blocks (within `nearM`), where its flattest near block is in the world,
## the mesh and node that draw it, and what the library says it is. Nothing moves; debug only.
##   {minM: 0.8, nearM: 25, rangeM: 220, minBlocks: 30, flat: 0.0105, edgeM: 8, idsPng: "<path>", edges: true, flush: true,
##    aa: false (true measures the frame with the look's AA on)}
## Answers {size, blocks, materials: [...], problems: [...], counts}. A problem is one of:
##   flat          a surface whose near blocks show no detail (a flat colour), or a plain StandardMaterial3D
##   unregistered  a material the library does not know
##   no_wear       a library material with no wear mask (and no debt entry for it)
##   no_contact    a wall, floor or kerb material with no contact mask at its seams
##   no_depth      a library material with no depth layer (listed as debt when the registry says so)
##   hard_edge     a kit piece within `edgeM` (8 m) whose long edges meet at a right angle with no chamfer
##   flush         a footpath or plaza top that meets a carriageway with no kerb and no step
## Each lists material, mesh, node and position. `debt: true` marks a gap the registry lists with its follow-up.
extends Node

const Lib := preload("res://render/materials/material_library.gd")
const Edges := preload("res://debug/material_edges.gd")
const CodeShader := preload("res://debug/code_shader.gd")
const AntiAlias := preload("res://render/anti_alias.gd")
const BLOCK := 8
## Near detail under this is a flat colour.
const FLAT := 0.0105
const SAMPLE := [0, 2, 5, 7]
const ID_SHADER := "
shader_type spatial;
render_mode unshaded, fog_disabled, shadows_disabled, CULL;
uniform vec2 code;
uniform float range_m = 220.0;
float lin(float v) { return v <= 0.04045 ? v / 12.92 : pow((v + 0.055) / 1.055, 2.4); }
void fragment() {
	float d = clamp(length(VERTEX) / range_m, 0.0, 1.0);
	ALBEDO = vec3(lin(code.x), lin(code.y), lin(d));
}
"
const HIDE_SHADER := "
shader_type spatial;
render_mode unshaded, shadows_disabled, cull_disabled;
void vertex() { POSITION = vec4(2.0, 2.0, 2.0, 1.0); }
void fragment() { discard; }
"

var _id_back: Shader = null
var _id_both: Shader = null
var _hide: ShaderMaterial = null
var _geo: RefCounted = Edges.new()


func run(o: Dictionary) -> Dictionary:
	var vp := get_viewport()
	var cam := vp.get_camera_3d()
	if cam == null:
		return {"ok": false, "error": "materials: no camera"}
	if o.has("regionsPng"):
		return await _regions(o, cam)
	var near_m := float(o.get("nearM", 25.0))
	# nearer than this the play cameras never get to a surface (a pole filling the frame from 0.4 m is no view)
	var min_m := float(o.get("minM", 0.8))
	var range_m := float(o.get("rangeM", 220.0))
	var min_blocks := int(o.get("minBlocks", 30))
	# measured 2026-11-15 at the complaint views: flat colours and smooth paint read 0 to 0.009 (flat twins 0, kerb
	# paint 0.006 to 0.007, a painted soffit 0.009), the faintest surfaces with real grain 0.012 and more
	var flat_t := float(o.get("flat", FLAT))
	var fixture: Node3D = null
	if o.get("fixture", false):
		fixture = _fixture(cam)
		await RenderingServer.frame_post_draw
		await RenderingServer.frame_post_draw
	# 1. the frame as drawn. (P2-521) With the look's temporal AA (P2-478: MetalFX from a 0.77 view) the history
	# averages the fine grain away: road, kerb and ground read 25 to 40 percent less detail and fall under the flat line
	# the measure was set on (no AA, 2026-11-15). So the measured frame is drawn without AA at full size (`aa: true`
	# keeps the player's AA); the shots of the views keep it.
	var aa := AntiAlias.current(vp)
	var aa_off: bool = aa != "off" and not bool(o.get("aa", false))
	if aa_off:
		AntiAlias.apply(vp, "off")
		for k in 3:
			await RenderingServer.frame_post_draw
	await RenderingServer.frame_post_draw
	var beauty := vp.get_texture().get_image()
	if aa_off:
		AntiAlias.apply(vp, aa)
	if beauty == null or beauty.is_empty():
		_end_fixture(fixture)
		return {"ok": false, "error": "materials: the viewport gave no image (headless?)"}
	beauty.convert(Image.FORMAT_RGB8)
	var w := beauty.get_width()
	var h := beauty.get_height()
	# 2. every drawn surface and its material
	var mats := []
	var index := {}
	var uses := []
	_collect(get_tree().root, cam, mats, index, uses)
	# 3. the code view
	var swaps := _swap(mats, uses, range_m)
	var sub := SubViewport.new()
	sub.size = Vector2i(w, h)
	sub.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	sub.msaa_3d = Viewport.MSAA_DISABLED
	sub.screen_space_aa = Viewport.SCREEN_SPACE_AA_DISABLED
	sub.use_debanding = false
	sub.positional_shadow_atlas_size = 0
	var c2 := Camera3D.new()
	c2.fov = cam.fov
	c2.near = cam.near
	c2.far = range_m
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
	c2.global_transform = cam.global_transform
	c2.make_current()
	await RenderingServer.frame_post_draw
	await RenderingServer.frame_post_draw
	var ids := sub.get_texture().get_image()
	_restore(swaps)
	sub.queue_free()
	if ids == null or ids.is_empty():
		_end_fixture(fixture)
		return {"ok": false, "error": "materials: the code view gave no image"}
	ids.convert(Image.FORMAT_RGB8)
	if o.has("idsPng"):
		ids.save_png(str(o.idsPng))
	# 4. the blocks
	var stats := _measure(beauty, ids, mats.size(), min_m, near_m, range_m)
	var total: int = stats.blocks
	var out := []
	var problems := []
	for i in mats.size():
		var s: Dictionary = stats.per[i]
		if int(s.n) == 0:
			continue
		var m: Material = mats[i].material
		var d := Lib.describe(m)
		var near_vals: Array = s.near
		near_vals.sort()
		var med: float = float(near_vals[near_vals.size() / 2]) if near_vals.size() > 0 else -1.0
		var px: Vector2 = s.low_px
		var pos: Vector3 = mats[i].pos
		if near_vals.size() > 0:
			# the flattest near block, back in the world (the blue code is the distance along the ray)
			pos = cam.project_ray_origin(px) + cam.project_ray_normal(px) * float(s.low_d)
		var rec := {
			"material": Edges.label(m), "id": d.id, "family": d.get("family", ""), "class": d.get("class", ""),
			"exempt": d.get("exempt", ""), "share": snappedf(float(s.n) / maxf(total, 1.0), 0.0001), "blocks": s.n,
			"nearBlocks": near_vals.size(), "detail": snappedf(med, 0.0001),
			"mesh": mats[i].mesh, "node": mats[i].node, "pos": Edges.v3(pos), "px": [int(px.x), int(px.y)],
			"plain": _plain(m),
		}
		out.append(rec)
		var where := {"material": rec.material, "id": rec.id, "mesh": rec.mesh, "node": rec.node, "pos": rec.pos, "share": rec.share}
		for j: Dictionary in judge(d, bool(rec.plain), med, near_vals.size(), int(s.n) >= min_blocks, min_blocks, flat_t):
			problems.append(_problem(str(j.kind), where, str(j.why), bool(j.debt)))
	_end_fixture(fixture)
	out.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return float(a.share) > float(b.share))
	if o.get("edges", true):
		problems.append_array(_geo.hard_edges(uses, mats, float(o.get("edgeM", 8.0)), cam.global_position))
	if o.get("flush", true):
		problems.append_array(_geo.flush(get_tree().get_first_node_in_group("world_stream"), cam, float(o.get("flushM", 40.0))))
	var counts := {}
	for p: Dictionary in problems:
		var k := str(p.kind) + ("_debt" if p.get("debt", false) else "")
		counts[k] = int(counts.get(k, 0)) + 1
	return {"ok": true, "result": {"size": [w, h], "blocks": total, "sky": stats.sky, "mixed": stats.mixed, "materials": out, "problems": problems, "counts": counts}}


## What the audit finds wrong with one measured material: [{kind, why, debt}] (pure; the fixture test of
## game/tests/test_materials.gd). `d` is what the library knows of it (Lib.describe), `plain` a StandardMaterial3D
## with no texture, `med` the median detail of its `near` near blocks (-1 with none), `seen` whether it covers enough
## of the frame to judge. A named exception (`exempt`) is never a problem; `debt` marks a gap the registry lists.
static func judge(d: Dictionary, plain: bool, med: float, near: int, seen: bool, min_blocks: int, flat_t: float) -> Array:
	var out := []
	if str(d.get("exempt", "")) != "":
		return out
	var debt: Dictionary = d.get("debt", {})
	if near >= min_blocks and med < flat_t:
		out.append({"kind": "flat", "why": "near detail %.4f under %.3f over %d blocks%s" % [med, flat_t, near,
			(": " + str(debt.detail)) if debt.has("detail") else ""], "debt": debt.has("detail")})
	elif seen and plain and str(d.get("id", "")) == "":
		out.append({"kind": "flat", "why": "a plain StandardMaterial3D with no texture", "debt": false})
	if not seen:
		return out
	if str(d.get("id", "")) == "":
		out.append({"kind": "unregistered", "why": "the material library does not know this material", "debt": false})
		return out
	var wear: Array = d.get("wear", [])
	if wear.is_empty():
		out.append({"kind": "no_wear", "why": str(debt.get("wear", "no wear mask")), "debt": debt.has("wear")})
	if str(d.get("class", "")) in Lib.NEEDS_CONTACT and not "contact" in wear:
		out.append({"kind": "no_contact", "why": str(debt.get("contact", "no contact mask at its seams")), "debt": debt.has("contact")})
	if str(d.get("depth", "none")) == "none":
		out.append({"kind": "no_depth", "why": str(debt.get("depth", "no depth layer")), "debt": debt.has("depth")})
	return out


## The audit's own fixture (option `fixture`, scenario material_audit: the audit proves it can fail before it is
## trusted to pass): two 1.2 m boxes 3 m in front of the camera for one run, a flat colour (a plain
## StandardMaterial3D, FIXTURE_FLAT) and a library surface whose registry entry has no wear layer (FIXTURE_ID on
## FIXTURE_NO_WEAR). Both must come back as problems with no debt mark.
const FIXTURE_ID := "fixture_no_wear"
const FIXTURE_FLAT := "AuditFixtureFlat"
const FIXTURE_NO_WEAR := "AuditFixtureNoWear"


func _fixture(cam: Camera3D) -> Node3D:
	(Lib.data().materials as Dictionary)[FIXTURE_ID] = {"class": "wall", "family": "lib_surface", "detail": "procedural", "depth": "bump", "rough": true, "wear": []}
	var root := Node3D.new()
	root.name = "AuditFixture"
	var b := cam.global_transform.basis
	var at := cam.global_position - b.z * 3.0 - b.y * 0.2
	var flat := StandardMaterial3D.new()
	flat.albedo_color = Color(0.55, 0.52, 0.48)
	var worn: ShaderMaterial = (Lib.surface("concrete_precast") as ShaderMaterial).duplicate()
	worn.set_meta(Lib.META, FIXTURE_ID)
	var boxes := [[FIXTURE_FLAT, flat, -0.75], [FIXTURE_NO_WEAR, worn, 0.75]]
	for e: Array in boxes:
		var mi := MeshInstance3D.new()
		mi.name = str(e[0])
		var bm := BoxMesh.new()
		bm.size = Vector3(1.2, 1.2, 1.2)
		mi.mesh = bm
		mi.material_override = e[1]
		# (the look leaves a node marked styled alone: the flat colour must stay flat)
		mi.set_meta("styled", true)
		root.add_child(mi)
		mi.position = at + b.x * float(e[2])
	# (under the scene root: the probe leaves its own children out of the count)
	get_tree().root.add_child(root)
	return root


func _end_fixture(fixture: Node3D) -> void:
	if fixture != null:
		fixture.queue_free()
		(Lib.data().materials as Dictionary).erase(FIXTURE_ID)


static func _problem(kind: String, where: Dictionary, why: String, debt := false) -> Dictionary:
	var p := where.duplicate()
	p["kind"] = kind
	p["why"] = why
	if debt:
		p["debt"] = true
	return p


## A material that can only be a flat colour: a StandardMaterial3D with no albedo, normal or detail texture.
static func _plain(m: Material) -> bool:
	if not (m is BaseMaterial3D):
		return false
	var b := m as BaseMaterial3D
	return b.albedo_texture == null and b.normal_texture == null and b.detail_albedo == null and not b.emission_enabled


# ------------------------------------------------------------------ the scene's materials


## Every visible geometry instance under `node`: `uses` gets {node, mesh, surfaces: [material index per surface],
## override: bool, mm: bool}, `mats` one {material, node, mesh, pos, dist} per distinct material (the nearest user).
func _collect(node: Node, cam: Camera3D, mats: Array, index: Dictionary, uses: Array) -> void:
	if node == self:
		return
	if node is GeometryInstance3D and (node as GeometryInstance3D).is_visible_in_tree():
		var gi := node as GeometryInstance3D
		var mesh: Mesh = null
		if gi is MeshInstance3D:
			mesh = (gi as MeshInstance3D).mesh
		elif gi is MultiMeshInstance3D and (gi as MultiMeshInstance3D).multimesh != null:
			mesh = (gi as MultiMeshInstance3D).multimesh.mesh
		if mesh != null:
			var box := gi.global_transform * gi.get_aabb()
			# the point of its box nearest the camera
			var near := Vector3(clampf(cam.global_position.x, box.position.x, box.end.x), clampf(cam.global_position.y, box.position.y, box.end.y),
				clampf(cam.global_position.z, box.position.z, box.end.z))
			var dist := near.distance_to(cam.global_position)
			var use := {"node": gi, "mesh": mesh, "surfaces": [], "whole": gi.material_override != null, "dist": dist, "near": near}
			for i in mesh.get_surface_count():
				var m: Material = gi.material_override
				if m == null and gi is MeshInstance3D:
					m = (gi as MeshInstance3D).get_surface_override_material(i)
				if m == null:
					m = mesh.surface_get_material(i)
				if m == null:
					m = _none()
				if not index.has(m):
					index[m] = mats.size()
					mats.append({"material": m, "node": str(gi.get_path()), "mesh": Edges.mesh_name(mesh, i), "pos": near, "dist": dist})
				elif dist < float(mats[index[m]].dist):
					var e: Dictionary = mats[index[m]]
					e.node = str(gi.get_path())
					e.mesh = Edges.mesh_name(mesh, i)
					e.pos = near
					e.dist = dist
				use.surfaces.append(index[m])
			uses.append(use)
		elif not (gi is MeshInstance3D) and not (gi is MultiMeshInstance3D):
			# labels, sprites, particles, CSG: no mesh to recode; hidden while the code view draws
			uses.append({"node": gi, "mesh": null, "surfaces": [], "whole": false, "dist": INF, "near": Vector3.ZERO, "hide": true})
	for c in node.get_children():
		_collect(c, cam, mats, index, uses)


var _no_material: StandardMaterial3D = null


func _none() -> Material:
	if _no_material == null:
		_no_material = StandardMaterial3D.new()
		_no_material.resource_name = "(no material)"
	return _no_material


# ------------------------------------------------------------------ the code view


## True for a material that carries light or haze over the scene, not a surface: hidden in the code view.
static func _overlay(m: Material) -> bool:
	var d := Lib.describe(m)
	if str(d.get("class", "")) == "overlay":
		return true
	if m is ShaderMaterial and (m as ShaderMaterial).shader != null:
		var code := (m as ShaderMaterial).shader.code
		return code.contains("blend_add") or code.contains("depth_test_disabled")
	if m is BaseMaterial3D:
		return (m as BaseMaterial3D).blend_mode == BaseMaterial3D.BLEND_MODE_ADD
	return false


static func _two_sided(m: Material) -> bool:
	if m is BaseMaterial3D:
		return (m as BaseMaterial3D).cull_mode == BaseMaterial3D.CULL_DISABLED
	if m is ShaderMaterial and (m as ShaderMaterial).shader != null:
		return (m as ShaderMaterial).shader.code.contains("cull_disabled")
	return false


func _code_material(i: int, m: Material, range_m: float) -> ShaderMaterial:
	if _overlay(m):
		if _hide == null:
			_hide = ShaderMaterial.new()
			_hide.shader = Shader.new()
			_hide.shader.code = HIDE_SHADER
		return _hide
	# number i + 1 as two 6 bit digits, each on a byte value that is a multiple of 4 (0 is "nothing drawn")
	var n := i + 1
	var code := Vector2(float((n & 63) * 4) / 255.0, float(((n >> 6) & 63) * 4) / 255.0)
	# (P2-521) foliage folds its far tree levels and cuts its cards: its own shader draws its code
	if CodeShader.wants(m):
		return CodeShader.material(m as ShaderMaterial, code, range_m)
	if _id_back == null:
		_id_back = Shader.new()
		_id_back.code = ID_SHADER.replace("CULL", "cull_back")
		_id_both = Shader.new()
		_id_both.code = ID_SHADER.replace("CULL", "cull_disabled")
	var s := ShaderMaterial.new()
	s.shader = _id_both if _two_sided(m) else _id_back
	s.set_shader_parameter("code", code)
	s.set_shader_parameter("range_m", range_m)
	return s


## Puts the code materials on: surface overrides on mesh instances, the mesh's own surface materials for multimeshes
## (and instances that share those meshes), the whole-instance override where one was set. Returns what to undo.
func _swap(mats: Array, uses: Array, range_m: float) -> Array:
	var codes := []
	for i in mats.size():
		codes.append(_code_material(i, mats[i].material, range_m))
	return _apply(codes, uses)


## Puts one code material per collected material (`codes`, by material index) on every use. Returns what to undo.
func _apply(codes: Array, uses: Array) -> Array:
	var undo := []
	var meshes := {}
	for u: Dictionary in uses:
		var gi: GeometryInstance3D = u.node
		if u.get("hide", false):
			undo.append([3, gi])
			gi.visible = false
			continue
		if u.whole:
			undo.append([0, gi, gi.material_override])
			gi.material_override = codes[u.surfaces[0]] if u.surfaces.size() > 0 else null
			continue
		if gi is MeshInstance3D:
			var mi := gi as MeshInstance3D
			for i in u.surfaces.size():
				undo.append([1, mi, i, mi.get_surface_override_material(i)])
				mi.set_surface_override_material(i, codes[u.surfaces[i]])
		else:
			var mesh: Mesh = u.mesh
			if meshes.has(mesh):
				continue
			meshes[mesh] = true
			for i in u.surfaces.size():
				undo.append([2, mesh, i, mesh.surface_get_material(i)])
				mesh.surface_set_material(i, codes[u.surfaces[i]])
	return undo


func _restore(undo: Array) -> void:
	for r: Array in undo:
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
					(r[1] as GeometryInstance3D).visible = true


# ------------------------------------------------------------------ the measure


## Per material: n blocks, the detail of each near block, and the near block with the least detail (pixel, metres).
func _measure(beauty: Image, ids: Image, count: int, min_m: float, near_m: float, range_m: float) -> Dictionary:
	var w := beauty.get_width()
	var h := beauty.get_height()
	var a := beauty.get_data()
	var b := ids.get_data()
	var per := []
	for i in count:
		# (a plain Array: a packed array inside a Dictionary is a value, appending to it changes a copy)
		per.append({"n": 0, "near": [], "low": INF, "low_px": Vector2.ZERO, "low_d": 0.0})
	var blocks := 0
	var sky := 0
	var mixed := 0
	for by in range(0, h - BLOCK + 1, BLOCK):
		for bx in range(0, w - BLOCK + 1, BLOCK):
			blocks += 1
			var o0 := (by * w + bx) * 3
			var r0 := b[o0]
			var g0 := b[o0 + 1]
			var id := -1
			var ok := true
			var sum := 0.0
			var sq := 0.0
			var dsum := 0.0
			for sy: int in SAMPLE:
				var row := ((by + sy) * w + bx) * 3
				for sx: int in SAMPLE:
					var o := row + sx * 3
					if absi(b[o] - r0) > 2 or absi(b[o + 1] - g0) > 2:
						ok = false
						break
					var l := 0.2126 * a[o] + 0.7152 * a[o + 1] + 0.0722 * a[o + 2]
					sum += l
					sq += l * l
					dsum += b[o + 2]
				if not ok:
					break
			if not ok:
				mixed += 1
				continue
			var rq := roundi(r0 / 4.0)
			var gq := roundi(g0 / 4.0)
			if absi(r0 - rq * 4) > 1 or absi(g0 - gq * 4) > 1:
				mixed += 1
				continue
			id = rq + gq * 64 - 1
			if id < 0:
				sky += 1
				continue
			if id >= count:
				mixed += 1
				continue
			var mean := sum / 16.0
			var sd := sqrt(maxf(sq / 16.0 - mean * mean, 0.0))
			# the blue byte is the distance over the range (the shader wrote its linear value, the target stores sRGB)
			var dist := dsum / 16.0 / 255.0 * range_m
			var s: Dictionary = per[id]
			s.n = int(s.n) + 1
			if dist <= near_m and dist >= min_m:
				# contrast over the mean, with a floor so the 8 bit steps of a dark flat colour do not read as detail
				var det := maxf(sd - 0.6, 0.0) / (mean + 12.0)
				(s.near as Array).append(det)
				if det < float(s.low):
					s.low = det
					s.low_px = Vector2(bx + BLOCK * 0.5, by + BLOCK * 0.5)
					s.low_d = dist
	return {"per": per, "blocks": blocks, "sky": sky, "mixed": mixed}


# ------------------------------------------------------------------ the region view (P2-431)


const REGION_SHADER := "
shader_type spatial;
render_mode unshaded, fog_disabled, shadows_disabled, CULL;
uniform bool other = false;
void fragment() {
	vec3 n = normalize((INV_VIEW_MATRIX * vec4(NORMAL, 0.0)).xyz);
	ALBEDO = other ? vec3(1.0) : (n.y > 0.6 ? vec3(0.0, 1.0, 0.0) : (n.y < -0.6 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0)));
}
"
## The visual layer the trees draw on alone (vegetation.gd TREE_LAYER): their leaf cards are cut by alpha, so in the
## region view they are "other" (the card rectangles cover more than the leaves do).
const TREE_BITS := 2


## The region view of the current camera (option `regionsPng`, P2-431 grade checks; tools/look/grade_regions.mjs reads
## it next to the shot): every surface drawn flat by its world normal, the sky left black. Red: an upright face (walls,
## fronts, kerb faces, people and vehicle sides); green: an up-facing one (ground, roofs, tops); blue: a down-facing one
## (soffits, awning undersides); white: the trees. Overlays (haze boxes, glows, pools) are hidden. Reads only.
func _regions(o: Dictionary, cam: Camera3D) -> Dictionary:
	await RenderingServer.frame_post_draw
	var size := Vector2i(get_viewport().get_texture().get_size())
	var mats := []
	var uses := []
	_collect(get_tree().root, cam, mats, {}, uses)
	var trees := {}
	for u: Dictionary in uses:
		var gi: GeometryInstance3D = u.node
		if (gi.layers & TREE_BITS) != 0 and (gi.layers & 1) == 0:
			for s: int in u.surfaces:
				trees[s] = true
	var shaders := {}
	var codes := []
	for i in mats.size():
		var m: Material = mats[i].material
		if _overlay(m):
			codes.append(_code_material(i, m, 1.0))
			continue
		var cull := "cull_disabled" if _two_sided(m) else "cull_back"
		if not shaders.has(cull):
			shaders[cull] = Shader.new()
			(shaders[cull] as Shader).code = REGION_SHADER.replace("CULL", cull)
		var s := ShaderMaterial.new()
		s.shader = shaders[cull]
		s.set_shader_parameter("other", trees.has(i))
		codes.append(s)
	var swaps := _apply(codes, uses)
	var sub := SubViewport.new()
	sub.size = size
	sub.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	sub.msaa_3d = Viewport.MSAA_DISABLED
	sub.positional_shadow_atlas_size = 0
	var c2 := Camera3D.new()
	c2.fov = cam.fov
	c2.near = cam.near
	c2.far = float(o.get("rangeM", cam.far))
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
	c2.global_transform = cam.global_transform
	c2.make_current()
	await RenderingServer.frame_post_draw
	await RenderingServer.frame_post_draw
	var img := sub.get_texture().get_image()
	_restore(swaps)
	sub.queue_free()
	if img == null or img.is_empty():
		return {"ok": false, "error": "materials: the region view gave no image"}
	img.convert(Image.FORMAT_RGB8)
	var path := str(o.regionsPng)
	if not path.is_absolute_path():
		# relative to the repository (the folder over game/)
		path = ProjectSettings.globalize_path("res://").path_join("..").path_join(path).simplify_path()
	DirAccess.make_dir_recursive_absolute(path.get_base_dir())
	img.save_png(path)
	return {"ok": true, "result": {"size": [img.get_width(), img.get_height()], "regionsPng": path, "materials": mats.size()}}
