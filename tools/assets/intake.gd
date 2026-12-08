## Asset intake measurer (P2-150): loads a .glb, .gltf or .fbx through Godot's own importers (GLTFDocument, FBXDocument:
## the code the editor import runs) and prints what the model holds, for tools/assets/intake.mjs to judge against the
## kind's spec. Run headless: godot --headless --path <empty project> -s <this file> -- <in> [out.glb]
## Prints one line "INTAKE_JSON {...}" or "INTAKE_FAIL <why>". With out.glb (an FBX upload) it also writes the model as
## a binary glTF. Per mesh node: name, triangles, the transform's determinant (negative = mirrored), the bounds in model
## space, and per surface the material name, world area, UV area and the albedo texture size. Collision shapes, markers
## and every other node are listed by name. P2-827: per surface also its base colour as Godot imported it (`colour`:
## the albedo colour in sRGB 0 to 1, metallic, whether the vertex colour is albedo, the 64 commonest vertex colours with
## their counts, and the albedo texture shrunk to at most 64 px a side as sRGB hex with alpha); tools/assets/base_colour_lib.mjs
## judges it. Not part of the game.
extends SceneTree

var _meshes: Array = []
var _shapes: Array = []
var _markers: Array = []
var _tex_cache := {}
const TEX_SIDE := 64
const VC_KEEP := 64


func _initialize() -> void:
	var args := OS.get_cmdline_user_args()
	if args.size() < 1:
		_fail("usage: -- <in.glb|in.gltf|in.fbx> [out.glb]")
		return
	var src: String = args[0]
	var out_glb: String = args[1] if args.size() > 1 else ""
	var ext := src.get_extension().to_lower()
	var scene: Node = null
	if ext == "glb" or ext == "gltf":
		var doc := GLTFDocument.new()
		var st := GLTFState.new()
		st.handle_binary_image = GLTFState.HANDLE_BINARY_EMBED_AS_UNCOMPRESSED
		var err := doc.append_from_file(src, st, 0, src.get_base_dir())
		if err != OK:
			_fail("Godot could not read the glTF (error %d)" % err)
			return
		scene = doc.generate_scene(st)
	elif ext == "fbx":
		var fdoc := FBXDocument.new()
		var fst := FBXState.new()
		fst.handle_binary_image = GLTFState.HANDLE_BINARY_EMBED_AS_UNCOMPRESSED
		var ferr := fdoc.append_from_file(src, fst, 0, src.get_base_dir())
		if ferr != OK:
			_fail("Godot could not read the FBX (error %d)" % ferr)
			return
		scene = fdoc.generate_scene(fst)
	else:
		_fail("not a model file (.glb, .gltf or .fbx): %s" % src)
		return
	if scene == null:
		_fail("the file has no scene")
		return
	_walk(scene, Transform3D.IDENTITY)
	if out_glb != "":
		var gdoc := GLTFDocument.new()
		var gst := GLTFState.new()
		var werr := gdoc.append_from_scene(scene, gst, 0)
		if werr == OK:
			werr = gdoc.write_to_filesystem(gst, out_glb)
		if werr != OK:
			_fail("could not write the .glb (error %d)" % werr)
			return
	var data := {"meshes": _meshes, "shapes": _shapes, "markers": _markers, "engine": Engine.get_version_info().string}
	print("INTAKE_JSON ", JSON.stringify(data))
	scene.free()
	quit(0)


func _walk(n: Node, parent_xf: Transform3D) -> void:
	var xf := parent_xf
	if n is Node3D:
		xf = parent_xf * (n as Node3D).transform
	if n is MeshInstance3D:
		var mi := n as MeshInstance3D
		if mi.mesh != null:
			_add_mesh(String(n.name), xf, _array_surfaces(mi.mesh, mi))
	elif n is ImporterMeshInstance3D:
		var imi := n as ImporterMeshInstance3D
		if imi.mesh != null:
			_add_mesh(String(n.name), xf, _importer_surfaces(imi.mesh))
	elif n is CollisionShape3D:
		var cs := n as CollisionShape3D
		_shapes.append({"name": String(n.name), "shape": cs.shape.get_class() if cs.shape != null else ""})
	elif n is Node3D and n != null:
		_markers.append({"name": String(n.name), "pos": _v(xf.origin)})
	for c in n.get_children():
		_walk(c, xf)


func _array_surfaces(mesh: Mesh, mi: MeshInstance3D) -> Array:
	var out: Array = []
	for i in mesh.get_surface_count():
		var prim := Mesh.PRIMITIVE_TRIANGLES
		if mesh is ArrayMesh:
			prim = (mesh as ArrayMesh).surface_get_primitive_type(i)
		var mat: Material = mi.get_surface_override_material(i)
		if mat == null:
			mat = mesh.surface_get_material(i)
		out.append({"arrays": mesh.surface_get_arrays(i), "prim": prim, "mat": mat})
	return out


func _importer_surfaces(mesh: ImporterMesh) -> Array:
	var out: Array = []
	for i in mesh.get_surface_count():
		out.append({"arrays": mesh.get_surface_arrays(i), "prim": mesh.get_surface_primitive_type(i), "mat": mesh.get_surface_material(i)})
	return out


func _add_mesh(name: String, xf: Transform3D, surfaces: Array) -> void:
	var tris_all := 0
	var lo := Vector3(INF, INF, INF)
	var hi := Vector3(-INF, -INF, -INF)
	var surf_out: Array = []
	for s in surfaces:
		if int(s["prim"]) != Mesh.PRIMITIVE_TRIANGLES:
			continue
		var arrays: Array = s["arrays"]
		var verts: PackedVector3Array = arrays[Mesh.ARRAY_VERTEX]
		var uvs: PackedVector2Array = PackedVector2Array()
		if arrays[Mesh.ARRAY_TEX_UV] != null:
			uvs = arrays[Mesh.ARRAY_TEX_UV]
		# (P2-1055) the tile UV of a tiling slot (glTF TEXCOORD_1): its area over the surface gives the set's repeats
		var uv2s: PackedVector2Array = PackedVector2Array()
		if arrays[Mesh.ARRAY_TEX_UV2] != null:
			uv2s = arrays[Mesh.ARRAY_TEX_UV2]
		var idx: PackedInt32Array = PackedInt32Array()
		if arrays[Mesh.ARRAY_INDEX] != null:
			idx = arrays[Mesh.ARRAY_INDEX]
		var n := idx.size() if idx.size() > 0 else verts.size()
		var tris := n / 3
		var world_area := 0.0
		var uv_area := 0.0
		var uv2_area := 0.0
		for v in verts:
			var w := xf * v
			lo = lo.min(w)
			hi = hi.max(w)
		for t in tris:
			var a := idx[t * 3] if idx.size() > 0 else t * 3
			var b := idx[t * 3 + 1] if idx.size() > 0 else t * 3 + 1
			var c := idx[t * 3 + 2] if idx.size() > 0 else t * 3 + 2
			var pa := xf * verts[a]
			world_area += 0.5 * (xf * verts[b] - pa).cross(xf * verts[c] - pa).length()
			if uvs.size() == verts.size():
				var ua := uvs[a]
				var ub := uvs[b] - ua
				var uc := uvs[c] - ua
				uv_area += 0.5 * absf(ub.x * uc.y - ub.y * uc.x)
			if uv2s.size() == verts.size():
				var wa := uv2s[a]
				var wb := uv2s[b] - wa
				var wc := uv2s[c] - wa
				uv2_area += 0.5 * absf(wb.x * wc.y - wb.y * wc.x)
		tris_all += tris
		var mat: Material = s["mat"]
		var mat_name := ""
		var tex: Array = []
		if mat != null:
			mat_name = mat.resource_name
			if mat is BaseMaterial3D:
				var t2 := (mat as BaseMaterial3D).albedo_texture
				if t2 != null:
					tex = [t2.get_width(), t2.get_height()]
		var vcols: PackedColorArray = PackedColorArray()
		if arrays[Mesh.ARRAY_COLOR] != null:
			vcols = arrays[Mesh.ARRAY_COLOR]
		surf_out.append({"material": mat_name, "tris": tris, "worldArea": world_area, "uvArea": uv_area, "uv2Area": uv2_area, "hasUv": uvs.size() == verts.size(), "tex": tex, "colour": _colour(mat, vcols)})
	if tris_all == 0:
		return
	_meshes.append({"name": name, "tris": tris_all, "det": xf.basis.determinant(), "min": _v(lo), "max": _v(hi), "surfaces": surf_out})


## (P2-827) A surface's base colour as Godot holds it: albedo colour (sRGB), metallic, vertex colour as albedo, the
## commonest vertex colours ([rrggbb as int, count], at most VC_KEEP) and the albedo texture's pixels (sRGB hex with alpha).
func _colour(mat: Material, vcols: PackedColorArray) -> Dictionary:
	var out := {"albedo": [1.0, 1.0, 1.0], "metallic": 0.0, "vcAlbedo": false, "vc": [], "vcCount": vcols.size(), "tex": "", "texSide": []}
	if mat is BaseMaterial3D:
		var bm := mat as BaseMaterial3D
		out["albedo"] = [snappedf(bm.albedo_color.r, 0.0001), snappedf(bm.albedo_color.g, 0.0001), snappedf(bm.albedo_color.b, 0.0001)]
		out["metallic"] = snappedf(bm.metallic, 0.001)
		out["vcAlbedo"] = bm.vertex_color_use_as_albedo
		if bm.albedo_texture != null:
			var px := _tex_pixels(bm.albedo_texture)
			out["tex"] = px[0]
			out["texSide"] = px[1]
	var counts := {}
	for c in vcols:
		var k := (clampi(roundi(c.r * 255.0), 0, 255) << 16) | (clampi(roundi(c.g * 255.0), 0, 255) << 8) | clampi(roundi(c.b * 255.0), 0, 255)
		counts[k] = int(counts.get(k, 0)) + 1
	var keys := counts.keys()
	keys.sort_custom(func(a, b): return int(counts[a]) > int(counts[b]))
	var vc: Array = []
	for k in keys.slice(0, VC_KEEP):
		vc.append([k, counts[k]])
	out["vc"] = vc
	return out


## The albedo texture's pixels as one hex string (rrggbbaa, sRGB; the judge skips cut-out pixels by alpha), shrunk
## to at most TEX_SIDE a side (cached per texture).
func _tex_pixels(t: Texture2D) -> Array:
	var id := t.get_instance_id()
	if _tex_cache.has(id):
		return _tex_cache[id]
	var img := t.get_image()
	if img == null:
		_tex_cache[id] = ["", []]
		return _tex_cache[id]
	img = img.duplicate()
	if img.is_compressed():
		img.decompress()
	img.convert(Image.FORMAT_RGBA8)
	var w := img.get_width()
	var h := img.get_height()
	var f := float(TEX_SIDE) / float(maxi(w, h))
	if f < 1.0:
		img.resize(maxi(1, roundi(w * f)), maxi(1, roundi(h * f)), Image.INTERPOLATE_BILINEAR)
	var hex := img.get_data().hex_encode()
	_tex_cache[id] = [hex, [img.get_width(), img.get_height()]]
	return _tex_cache[id]


func _v(v: Vector3) -> Array:
	return [snappedf(v.x, 0.0001), snappedf(v.y, 0.0001), snappedf(v.z, 0.0001)]


func _fail(why: String) -> void:
	print("INTAKE_FAIL ", why)
	quit(1)
