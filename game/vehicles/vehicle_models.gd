## Game-ready vehicle models by asset id (P2-054; TECH.md "Assets"). tools/vehicles/build.mjs makes each owner model
## into a .glb with nodes body (LOD0 without wheels), lod0, lod1, lod2, far and wheel_<i>, all LOD nodes on one vertex
## buffer, two materials (veh_body: vertex colour, atlas, class and occlusion in UV2; veh_glass), and the scene extras
## `kalesh` (parody name, kind, wheels, paint reference, credit). Ingest puts it in public/assets/manifest.json
## (models[id].path). `model(id)` loads it once (GLTFDocument, outside res:// like the lead models) and answers:
##   {id, meta, traffic: ArrayMesh (LOD0 with wheels; mesh LODs lod1, lod2, far), parked: ArrayMesh (LOD1 base; lods
##    lod2, far), body: ArrayMesh (LOD0 without wheels, for a driven vehicle), wheels: [{mesh, pos, r, width}],
##    bands: {close, near, mid, far} the parked MultiMesh meshes with their materials (mid and far one surface, the glass folded in as a dark class:
##    one draw for the parked bands past 35 m, P2-096), atlas: Texture2D or null}
## or {} when the id has no file: the caller keeps its procedural stand-in. `material(m, paint, wear)` and
## `glass()` are the shared materials (cached per paint and wear). Thread safe (a mutex around the caches); loading
## builds ArrayMeshes and an ImageTexture, so call it from the main thread or warm it on a worker with `warm`.
extends RefCounted

const AssetImages := preload("res://core/asset_images.gd")
const BODY_SHADER := preload("res://vehicles/shaders/vehicle_b.gdshader")
const GLASS_SHADER := preload("res://vehicles/shaders/vehicle_glass.gdshader")
const VehicleProc := preload("res://vehicles/vehicle_proc.gd")

## Mesh LOD keys (Godot swaps when key * view width / (distance * 2 tan(hfov / 2)) drops under one pixel; 1920 px,
## 70 degree vertical FOV): lod1 from about 27 m (18 m at 1280 px; the atlas fades out by 16 m), lod2 from 60 m, the far proxy from 150 m.
## The largest atlas side kept in memory (RGBA8 with mipmaps: about 5.6 MB at 1024; the compressed atlas beside the
## file, P2-096, is 0.7 MB in DXT1 or 1.4 MB in DXT5).
const ATLAS_PX := 1024
const LOD_KEYS := {"lod1": 0.035, "lod2": 0.078, "far": 0.195}
## The platform cars' build sheets and their model dictionaries (P2-345).
const PLATFORM_DIR := "res://data/vehicles/platform/cars/"
const PACK_MODELS := "res://vehicles/platform/pack_models.gd"

static var _cache := {}
static var _mats := {}
static var _glass: ShaderMaterial = null
static var _mutex := Mutex.new()
static var _loading := {}
static var _manifest := {}
static var _manifest_read := false
static var _packs: GDScript = null


## The model of an asset id (cached), or {} when it is not delivered.
static func model(id: String) -> Dictionary:
	_mutex.lock()
	var hit: Variant = _cache.get(id)
	_mutex.unlock()
	if hit != null:
		return hit
	# one load per id at a time (the parked placement asks from several tile workers, P2-096): a second caller of the
	# same id waits and takes the first one's result; different ids load in parallel
	_mutex.lock()
	if not _loading.has(id):
		_loading[id] = Mutex.new()
	var lm: Mutex = _loading[id]
	_mutex.unlock()
	lm.lock()
	_mutex.lock()
	hit = _cache.get(id)
	_mutex.unlock()
	if hit != null:
		lm.unlock()
		return hit
	var file := find(id)
	var m := load_file(file) if file != "" else {}
	# the procedural heavy vehicles (bus, truck, loader: vehicle_proc.gd, P2-096) answer the same dictionary; off with
	# the delivered models (--vehicle-models=off keeps every stand-in for the A/B)
	if file == "" and VehicleProc.is_proc(id) and not ("--vehicle-models=off" in OS.get_cmdline_user_args()):
		m = VehicleProc.model(id)
	# a platform car (a build sheet with a body pack, game/vehicles/platform/pack_models.gd, P2-345) answers the same
	# dictionary by default; --platform-cars=off (or the models off) keeps it out, the set then picks the rest
	if file == "" and m.is_empty() and is_platform(id):
		m = _pack_models().model(id)
	_mutex.lock()
	_cache[id] = m
	_mutex.unlock()
	lm.unlock()
	return m


## True when `id` is a platform car's build sheet (game/data/vehicles/platform/cars/<id>.json) and platform cars are
## on: the default since P2-345; the user arg `--platform-cars=off` (or `--vehicle-models=off`) gives the old set back.
static func is_platform(id: String) -> bool:
	var args := OS.get_cmdline_user_args()
	if "--platform-cars=off" in args or "--vehicle-models=off" in args:
		return false
	return id != "" and id.is_valid_filename() and FileAccess.file_exists(PLATFORM_DIR + id + ".json")


## pack_models.gd by path at first use (it preloads this script for the LOD keys).
static func _pack_models() -> GDScript:
	if _packs == null:
		_packs = load(PACK_MODELS)
	return _packs


## The glass material of a model: a platform car's own (vehicle_p_glass), else the shared one.
static func glass_of(m: Dictionary) -> ShaderMaterial:
	if _is_pack(m):
		_mutex.lock()
		var g: ShaderMaterial = _pack_models().glass_material()
		_mutex.unlock()
		return g
	return glass()


static func _is_pack(m: Dictionary) -> bool:
	return bool((m.get("meta", {}) as Dictionary).get("platform", false))


## The .glb of a model id from the manifest, or "". The user arg `--vehicle-models=off` answers "" for every id (the
## procedural stand-ins: the before shots and the perf A/B).
static func find(id: String) -> String:
	if "--vehicle-models=off" in OS.get_cmdline_user_args():
		return ""
	_mutex.lock()
	if not _manifest_read:
		_manifest_read = true
		var path := AssetImages.repo_root().path_join(AssetImages.MANIFEST)
		if FileAccess.file_exists(path):
			var j: Variant = JSON.parse_string(FileAccess.get_file_as_string(path))
			if j is Dictionary and (j as Dictionary).get("models") is Dictionary:
				_manifest = j.models
	var entry: Variant = _manifest.get(id)
	_mutex.unlock()
	if not (entry is Dictionary) or not ((entry as Dictionary).get("path") is String):
		return ""
	var file := AssetImages.repo_root().path_join("public").path_join(str(entry.path))
	return file if FileAccess.file_exists(file) else ""


## Loads and builds a game-ready vehicle .glb (any path; the shot tools pass a fresh build). {} on failure.
static func load_file(path: String, levels := false) -> Dictionary:
	var doc := GLTFDocument.new()
	var st := GLTFState.new()
	# the importer need not decode or upload the atlas: atlas_image reads it from the file
	st.handle_binary_image = GLTFState.HANDLE_BINARY_DISCARD_TEXTURES
	if doc.append_from_file(path, st) != OK:
		push_warning("vehicle_models: cannot read %s" % path)
		return {}
	var meta := {}
	var scenes: Array = st.json.get("scenes", [])
	if scenes.size() > 0 and (scenes[0] as Dictionary).get("extras") is Dictionary:
		meta = (scenes[0].extras as Dictionary).get("kalesh", {})
	# meshes from the importer's CPU-side data (ImporterMesh), never from a generated scene: reading a GPU mesh back
	# (surface_get_arrays) stalls a hidden window until it draws (the harness boot waited about 12 s at times)
	var by_name := {}
	var meshes := st.get_meshes()
	for n: GLTFNode in st.get_nodes():
		if n.mesh < 0 or n.mesh >= meshes.size():
			continue
		var nm: String = n.original_name if n.original_name != "" else str(n.resource_name)
		by_name[nm] = (meshes[n.mesh] as GLTFMesh).mesh
	if not by_name.has("lod0"):
		push_warning("vehicle_models: %s has no lod0 node" % path)
		return {}
	# the atlas straight from the file's bytes (the importer was told to skip textures)
	var atlas: Texture2D = null
	# the VRAM-compressed atlas beside the file when there is one (P2-096: compress_atlas.gd at ingest), else the
	# glb's own image as RGBA8 with mipmaps
	var img := atlas_bin(atlas_bin_path(path))
	if img == null:
		img = atlas_image(path, st.json)
		if img != null:
			img = _mipmapped(img, ATLAS_PX)
	if img != null:
		atlas = ImageTexture.create_from_image(img)
	var out := {"id": str(meta.get("card", path.get_file().get_basename())), "meta": meta, "atlas": atlas}
	out.traffic = _with_lods(by_name, "lod0", ["lod1", "lod2", "far"])
	out.parked = _with_lods(by_name, "lod1", ["lod2", "far"])
	out.body = _with_lods(by_name, "body", []) if by_name.has("body") else out.traffic
	var wheels := []
	var wm: Array = meta.get("wheels", [])
	for i in wm.size():
		var node: Variant = by_name.get("wheel_%d" % i)
		if node == null:
			continue
		var w: Dictionary = wm[i]
		var mesh := _with_lods(by_name, "wheel_%d" % i, [])
		wheels.append({"mesh": mesh, "pos": Vector3(float(w.pos[0]), float(w.pos[1]), float(w.pos[2])), "r": float(w.r), "width": float(w.width)})
	out.wheels = wheels
	# the parked bands (P2-096) built here from the CPU arrays with their materials set: duplicating an uploaded mesh
	# reads it back from the GPU, which stalls the hidden harness window while the city boots
	out.bands = _bands(by_name, out)
	if levels:
		out.levels = {}
		for ln in ["lod0", "lod1", "lod2", "far"]:
			if by_name.has(ln):
				out.levels[ln] = _with_lods(by_name, ln, [])
	return out


## The atlas as RGBA8 with mipmaps, at most `max_px` (not VRAM compressed: this runs while the city boots, on the main
## thread; about 5.6 MB a model at 1024).
static func _mipmapped(img: Image, max_px: int) -> Image:
	if img.get_format() != Image.FORMAT_RGBA8:
		img.convert(Image.FORMAT_RGBA8)
	while maxi(img.get_width(), img.get_height()) > max_px:
		img.resize(maxi(1, img.get_width() / 2), maxi(1, img.get_height() / 2), Image.INTERPOLATE_LANCZOS)
	img.generate_mipmaps()
	return img


## Where the compressed atlas of a vehicle .glb lives (<name>.atlas.bin beside it).
static func atlas_bin_path(glb: String) -> String:
	return glb.get_basename() + ".atlas.bin"


## The compressed atlas written by compress_atlas.gd (mipmapped S3TC), or null when there is none or it is unreadable.
static func atlas_bin(path: String) -> Image:
	if not FileAccess.file_exists(path):
		return null
	var b := FileAccess.get_file_as_bytes(path)
	if b.size() < 20 or b.slice(0, 4).get_string_from_ascii() != "KVA1":
		return null
	var w := b.decode_u32(4)
	var h := b.decode_u32(8)
	var fmt := b.decode_u32(12)
	var n := b.decode_u32(16)
	if b.size() < 20 + n or w == 0 or h == 0:
		return null
	var img := Image.create_from_data(w, h, true, fmt, b.slice(20, 20 + n))
	return img if img != null and not img.is_empty() else null


## The first image of a .glb (the vehicle atlas, PNG or JPEG in the binary chunk), or null.
static func atlas_image(path: String, json: Dictionary) -> Image:
	var images: Array = json.get("images", [])
	if images.is_empty() or not (images[0] as Dictionary).has("bufferView"):
		return null
	var bv: Dictionary = (json.get("bufferViews", []) as Array)[int(images[0].bufferView)]
	var bytes := FileAccess.get_file_as_bytes(path)
	if bytes.size() < 20:
		return null
	# glb: 12 byte header, then the JSON chunk (length, type, data), then the BIN chunk (length, type, data)
	var json_len := bytes.decode_u32(12)
	var bin_start := 20 + json_len + 8
	var from := bin_start + int(bv.get("byteOffset", 0))
	var data := bytes.slice(from, from + int(bv.byteLength))
	var out := Image.new()
	var mime := str(images[0].get("mimeType", ""))
	var err := out.load_png_from_buffer(data) if mime == "image/png" else out.load_jpg_from_buffer(data)
	return out if err == OK and not out.is_empty() else null


## An ArrayMesh with the surfaces of node `base` and the index arrays of `lods` as its mesh LODs (the build writes all
## LOD nodes over one vertex buffer, so their indices are valid against the base's vertices). Surfaces are matched by
## material name; a LOD that has no such surface gets one zero-area triangle.
static func _with_lods(by_name: Dictionary, base: String, lods: Array) -> ArrayMesh:
	var src: ImporterMesh = by_name[base]
	var out := ArrayMesh.new()
	for s in src.get_surface_count():
		var arrays := src.get_surface_arrays(s)
		var mat := src.get_surface_material(s)
		var mname := mat.resource_name if mat != null else ""
		var lod_map := {}
		var lookup := {}
		for ln: String in lods:
			if not by_name.has(ln):
				continue
			if lookup.is_empty():
				lookup = _vertex_lookup(arrays)
			var lm: ImporterMesh = by_name[ln]
			var idx := PackedInt32Array([0, 0, 0])
			for t in lm.get_surface_count():
				var tm := lm.get_surface_material(t)
				if (tm.resource_name if tm != null else "") == mname:
					var got := _remap(arrays, lookup, lm.get_surface_arrays(t))
					if got.size() > 0:
						idx = got
			lod_map[LOD_KEYS[ln]] = idx
		# keep only what the vehicle material reads (no tangents: no normal maps)
		arrays[Mesh.ARRAY_TANGENT] = null
		out.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays, [], lod_map)
		out.surface_set_name(s, mname)
	return out


## Glass folded into the body (the parked bands past 35 m): a dark blue grey, class 2 (dark), sRGB encoded like COLOR.
const GLASS_FAR := Color(0.2, 0.24, 0.27)


## One surface (`veh_body`) with every surface of node `name`, the glass recoloured as dark body (one draw).
static func _single(by_name: Dictionary, name: String) -> ArrayMesh:
	var src: ImporterMesh = by_name[name]
	var v := PackedVector3Array()
	var n := PackedVector3Array()
	var c := PackedColorArray()
	var uv := PackedVector2Array()
	var uv2 := PackedVector2Array()
	var idx := PackedInt32Array()
	for s in src.get_surface_count():
		var a := src.get_surface_arrays(s)
		var mat := src.get_surface_material(s)
		var glass_s := mat != null and mat.resource_name == "veh_glass"
		var sv: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
		var cnt := sv.size()
		var base := v.size()
		v.append_array(sv)
		var sn: Variant = a[Mesh.ARRAY_NORMAL]
		if sn is PackedVector3Array and (sn as PackedVector3Array).size() == cnt:
			n.append_array(sn)
		else:
			for i in cnt:
				n.append(Vector3.UP)
		var sc: Variant = a[Mesh.ARRAY_COLOR]
		var su: Variant = a[Mesh.ARRAY_TEX_UV]
		var s2: Variant = a[Mesh.ARRAY_TEX_UV2]
		for i in cnt:
			c.append(GLASS_FAR if glass_s or not (sc is PackedColorArray and (sc as PackedColorArray).size() == cnt) else (sc as PackedColorArray)[i])
			uv.append((su as PackedVector2Array)[i] if su is PackedVector2Array and (su as PackedVector2Array).size() == cnt else Vector2.ZERO)
			var u2: Vector2 = (s2 as PackedVector2Array)[i] if s2 is PackedVector2Array and (s2 as PackedVector2Array).size() == cnt else Vector2(1.0, 1.0)
			uv2.append(Vector2(2.0, u2.y) if glass_s else u2)
		var si: Variant = a[Mesh.ARRAY_INDEX]
		if si is PackedInt32Array and (si as PackedInt32Array).size() > 0:
			for k: int in si:
				idx.append(base + k)
		else:
			for k in cnt:
				idx.append(base + k)
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = v
	arrays[Mesh.ARRAY_NORMAL] = n
	arrays[Mesh.ARRAY_COLOR] = c
	arrays[Mesh.ARRAY_TEX_UV] = uv
	arrays[Mesh.ARRAY_TEX_UV2] = uv2
	arrays[Mesh.ARRAY_INDEX] = idx
	var out := ArrayMesh.new()
	out.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	out.surface_set_name(0, "veh_body")
	return out


## Position -> vertex indices of a surface's arrays (the importer compacts each glTF primitive's vertices, so a LOD's
## indices must be mapped back onto the base's vertices).
static func _vertex_lookup(arrays: Array) -> Dictionary:
	var out := {}
	var v: PackedVector3Array = arrays[Mesh.ARRAY_VERTEX]
	for i in v.size():
		var k := _qkey(v[i])
		if out.has(k):
			(out[k] as PackedInt32Array).append(i)
		else:
			out[k] = PackedInt32Array([i])
	return out


## A position key to 2 mm: the importer may quantise each primitive's positions against its own bounds.
static func _qkey(p: Vector3) -> Vector3i:
	return Vector3i(roundi(p.x * 500.0), roundi(p.y * 500.0), roundi(p.z * 500.0))


## The index array of LOD `la` over the base's vertices (same position to 2 mm, then the closest normal and uv), or
## empty when a vertex has no match.
static func _remap(base: Array, lookup: Dictionary, la: Array) -> PackedInt32Array:
	var lv: PackedVector3Array = la[Mesh.ARRAY_VERTEX]
	var ln: PackedVector3Array = la[Mesh.ARRAY_NORMAL]
	var lu: PackedVector2Array = la[Mesh.ARRAY_TEX_UV]
	var bn: PackedVector3Array = base[Mesh.ARRAY_NORMAL]
	var bu: PackedVector2Array = base[Mesh.ARRAY_TEX_UV]
	var map := PackedInt32Array()
	map.resize(lv.size())
	for i in lv.size():
		var key := _qkey(lv[i])
		var cands: Variant = lookup.get(key)
		if cands == null:
			# a position on a rounding edge: the neighbouring keys
			var near := PackedInt32Array()
			for dx in [-1, 0, 1]:
				for dy in [-1, 0, 1]:
					for dz in [-1, 0, 1]:
						var c2: Variant = lookup.get(key + Vector3i(dx, dy, dz))
						if c2 != null:
							near.append_array(c2)
			if near.is_empty():
				return PackedInt32Array()
			cands = near
		var pick := -1
		var best := INF
		for j: int in cands:
			var d := (1.0 - bn[j].dot(ln[i])) + (0.0 if bu.is_empty() else bu[j].distance_to(lu[i]) * 10.0)
			if d < best:
				best = d
				pick = j
		map[i] = pick if pick >= 0 else (cands as PackedInt32Array)[0]
	var idx: PackedInt32Array = la[Mesh.ARRAY_INDEX]
	var out := PackedInt32Array()
	out.resize(idx.size())
	for i in idx.size():
		out[i] = map[idx[i]]
	return out


## The body material of a model with a paint (alpha 0: the model's own colours) and a wear (dust) 0..1, cached.
## `textured` false draws vertex colour only: LOD1 and below collapse across uv seams, so the parked mesh (LOD1 at its
## base, seen near) never samples the atlas.
static func material(m: Dictionary, paint: Color, wear: float, textured := true) -> ShaderMaterial:
	if _is_pack(m):
		_mutex.lock()
		var pm: ShaderMaterial = _pack_models().material(m, paint, wear)
		_mutex.unlock()
		return pm
	var key := "%s|%s|%.2f|%s" % [m.get("id", ""), paint.to_html(), wear, textured]
	_mutex.lock()
	var hit: Variant = _mats.get(key)
	_mutex.unlock()
	if hit != null:
		return hit
	var mat := ShaderMaterial.new()
	mat.shader = BODY_SHADER
	mat.resource_name = "veh_body"
	var atlas: Texture2D = m.get("atlas")
	mat.set_shader_parameter("use_atlas", atlas != null and textured)
	if atlas != null:
		mat.set_shader_parameter("atlas", atlas)
	mat.set_shader_parameter("paint", paint)
	mat.set_shader_parameter("paint_ref", float((m.get("meta", {}) as Dictionary).get("paintRef", 0.4)))
	mat.set_shader_parameter("wear", wear)
	# (P2-308) the parked mesh (textured false) is a parked body: no lamp glows at night
	mat.set_shader_parameter("lamps", textured)
	_mutex.lock()
	_mats[key] = mat
	_mutex.unlock()
	return mat


## The shared glass material.
static func glass() -> ShaderMaterial:
	_mutex.lock()
	if _glass == null:
		_glass = ShaderMaterial.new()
		_glass.shader = GLASS_SHADER
		_glass.resource_name = "veh_glass"
	var g := _glass
	_mutex.unlock()
	return g


## A mesh with its surface materials set for a paint and wear (a copy that shares the vertex buffers' arrays; cached).
static func painted(m: Dictionary, which: String, paint: Color, wear: float) -> ArrayMesh:
	if _is_pack(m):
		_mutex.lock()
		var pmesh: ArrayMesh = _pack_models().painted(m, which, paint, wear)
		_mutex.unlock()
		return pmesh
	var key := "%s|%s|%s|%.2f" % [m.get("id", ""), which, paint.to_html(), wear]
	_mutex.lock()
	var hit: Variant = _mats.get(key)
	_mutex.unlock()
	if hit != null:
		return hit
	var src: ArrayMesh = m[which]
	var mesh := src.duplicate() as ArrayMesh
	for s in mesh.get_surface_count():
		mesh.surface_set_material(s, glass() if mesh.surface_get_name(s) == "veh_glass" else material(m, paint, wear, which != "parked"))
	_mutex.lock()
	_mats[key] = mesh
	_mutex.unlock()
	return mesh


## The parked MultiMesh body material of a model (P2-096): paint and wear per instance from INSTANCE_CUSTOM (rgb paint,
## a = +-(1 + wear), negative keeps the model's own colours), vertex colour only. Cached per model.
static func parked_material(m: Dictionary, textured := false) -> ShaderMaterial:
	var key := "%s|parked_mm|%s" % [m.get("id", ""), textured]
	_mutex.lock()
	var hit: Variant = _mats.get(key)
	_mutex.unlock()
	if hit != null:
		return hit
	var mat := ShaderMaterial.new()
	mat.shader = BODY_SHADER
	mat.resource_name = "veh_body"
	var atlas: Texture2D = m.get("atlas")
	mat.set_shader_parameter("use_atlas", atlas != null and textured)
	if atlas != null and textured:
		mat.set_shader_parameter("atlas", atlas)
	mat.set_shader_parameter("per_instance", true)
	mat.set_shader_parameter("paint_ref", float((m.get("meta", {}) as Dictionary).get("paintRef", 0.4)))
	_mutex.lock()
	_mats[key] = mat
	_mutex.unlock()
	return mat


## The parked band meshes of a loaded .glb, fresh from the importer's arrays (no GPU readback).
static func _bands(by_name: Dictionary, m: Dictionary) -> Dictionary:
	var pm := parked_material(m)
	var cm := parked_material(m, true)
	var close := _with_lods(by_name, "lod0", ["lod1", "lod2", "far"])
	var near := _with_lods(by_name, "lod1", ["lod2", "far"])
	var mid := _single(by_name, "lod2") if by_name.has("lod2") else _with_lods(by_name, "lod1", [])
	var far := _single(by_name, "far") if by_name.has("far") else mid
	for x: ArrayMesh in [close, near, mid, far]:
		for s in x.get_surface_count():
			x.surface_set_material(s, glass() if x.surface_get_name(s) == "veh_glass" else (cm if x == close else pm))
	return {"close": close, "near": near, "mid": mid, "far": far}


## The parked band meshes of a model for MultiMesh (P2-096): {close: the traffic mesh (LOD0 base, atlas on), near: the
## parked mesh (LOD1 base, glass on its own material), mid: LOD2 in one surface, far: the far proxy in one surface},
## on parked_material. Built at load (`bands`); a model without them (the procedural ones) gets copies, cached.
static func parked_bands(m: Dictionary) -> Dictionary:
	if m.has("bands"):
		return m.bands
	var key := "%s|parked_bands" % m.get("id", "")
	_mutex.lock()
	var hit: Variant = _mats.get(key)
	_mutex.unlock()
	if hit != null:
		return hit
	var pm := parked_material(m)
	# a procedural model builds fresh copies from its arrays (a duplicate() reads back from the renderer, P2-653)
	var proc := m.has("src")
	var near := VehicleProc.copy(m, "traffic") if proc else (m.parked as ArrayMesh).duplicate() as ArrayMesh
	for s in near.get_surface_count():
		near.surface_set_material(s, glass() if near.surface_get_name(s) == "veh_glass" else pm)
	# close: the traffic mesh (LOD0, its mesh LODs below) on a per-instance material that keeps the atlas
	var cm := parked_material(m, true)
	var close := VehicleProc.copy(m, "traffic") if proc else (m.traffic as ArrayMesh).duplicate() as ArrayMesh
	for s in close.get_surface_count():
		close.surface_set_material(s, glass() if close.surface_get_name(s) == "veh_glass" else cm)
	var mid := VehicleProc.copy(m, "mid") if proc else (m.mid as ArrayMesh).duplicate() as ArrayMesh
	var far := VehicleProc.copy(m, "mid") if proc else (m.far1 as ArrayMesh).duplicate() as ArrayMesh
	for x: ArrayMesh in [mid, far]:
		for s in x.get_surface_count():
			x.surface_set_material(s, glass() if x.surface_get_name(s) == "veh_glass" else pm)
	var out := {"close": close, "near": near, "mid": mid, "far": far}
	_mutex.lock()
	_mats[key] = out
	_mutex.unlock()
	return out


## A whole vehicle node (the traffic mesh, wheels included) for shots and stand-ins.
static func instance(m: Dictionary, paint: Color, _wheels := true, level := "") -> Node3D:
	var n := Node3D.new()
	var mi := MeshInstance3D.new()
	mi.name = "Vehicle"
	if level != "" and (m.get("levels", {}) as Dictionary).has(level):
		var lm: ArrayMesh = (m.levels[level] as ArrayMesh).duplicate()
		for s in lm.get_surface_count():
			lm.surface_set_material(s, glass() if lm.surface_get_name(s) == "veh_glass" else material(m, paint, 0.0, level == "lod0"))
		mi.mesh = lm
	else:
		mi.mesh = painted(m, "traffic", paint, 0.0)
	n.add_child(mi)
	return n


## Triangles of a mesh's surfaces at LOD 0 (tests and the stats table).
static func triangles(mesh: ArrayMesh) -> int:
	var n := 0
	for s in mesh.get_surface_count():
		var idx: PackedInt32Array = mesh.surface_get_arrays(s)[Mesh.ARRAY_INDEX]
		n += idx.size() / 3
	return n


## Forgets loaded models and materials (tests).
static func clear() -> void:
	_mutex.lock()
	_cache.clear()
	_mats.clear()
	_manifest = {}
	_manifest_read = false
	if _packs != null:
		_packs.clear()
	_mutex.unlock()
