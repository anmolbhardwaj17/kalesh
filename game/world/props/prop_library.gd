## The prop library at runtime (P2-155, docs/ARCHITECTURE.md "Props"): what the game draws for a library kind is the
## model the asset intake wrote (game/assets/library/<kind>/<kind>.glb, tools/assets/intake.mjs), never a mesh made
## inline. kind(id) loads it once and answers its levels (meshes with their library materials), the far end of each
## level and its shadow setting (from the kind script, prop_kinds.gd), its collision shape and its size. A material
## slot of the model is a library id (game/data/materials.json); the slot gets that id's material:
##   a lib_surface entry      material_library.gd surface(id, the kind's OPTS[id])
##   emit_lamp_head           the street lamp lens shader (dull by day, set_night() lights it)
##   emit_glow                prop_glow.gdshader: a lens or digit lit by its vertex colour, always on (P2-156)
##   plot_fence               the plot fence shader (OPTS: kind, panel_h; with cover_keep and wire_w the see-through screen of fence_screen.gdshader)
##   print_sign               lib_print.gdshader with the slot's own image (the lettering of a board or plate)
##   foliage_scan, bark_scan  the scanned leaf and bark shader with the slot's own images (CC0 plants)
## Static and main thread only (materials are made at setup).
extends RefCounted

const Kinds := preload("res://world/props/prop_kinds.gd")
const Lib := preload("res://render/materials/material_library.gd")
const HEAD_SHADER := preload("res://render/shaders/lamp_head.gdshader")
const FENCE_SHADER := preload("res://world/plots/fence.gdshader")
const SCREEN_SHADER := preload("res://world/plots/fence_screen.gdshader")
const PRINT_SHADER := preload("res://render/materials/lib_print.gdshader")
const SCAN_SHADER := preload("res://world/props/foliage_scan.gdshader")
const GLOW_SHADER := preload("res://world/props/prop_glow.gdshader")
const NOISE := "res://world/kits/textures/kit_noise.png"

static var _kinds := {}
static var _heads: Array[ShaderMaterial] = []
static var _night := 0.0


## A library kind: {id, own (P2-1004: a Blender-made model drawn with its own baked maps, the wear state per instance
## in the MultiMesh custom data, wear_custom), lods: [Mesh], lod_m: [far end per level], shadow: [bool], shape: Shape3D or null,
## shape_xf: Transform3D, aabb: AABB of level 0}; {} when the kind has no model yet (the intake has not passed it).
## `baked` true: the kind's Blender-made model when it has one, approved or not (the look-dev stage asks for it).
static func kind(id: String, baked := false) -> Dictionary:
	# (P2-1004) a Blender-made model the intake took in beside the code model draws its own baked material, in the
	# street only once approved (game/data/props_baked.json) or asked for (--props-baked, the look-dev stage)
	var own := ResourceLoader.exists(Kinds.baked_path(id)) and (baked or baked_allowed(id))
	var key := "%s|baked" % id if own else id
	if _kinds.has(key):
		return _kinds[key]
	var info := Kinds.info(id)
	var path := Kinds.model_path(id)
	if own:
		path = Kinds.baked_path(id)
	if info.is_empty() or not ResourceLoader.exists(path):
		push_warning("prop library: %s has no model (run node tools/assets/props_build.mjs or the intake)" % id)
		_kinds[key] = {}
		return {}
	var scene := load(path) as PackedScene
	var root := scene.instantiate()
	var lods := []
	var shape: Shape3D = null
	var shape_xf := Transform3D.IDENTITY
	for lod in (info.lod_m as Array).size():
		var mi := root.find_child("%s_LOD%d" % [id, lod], true, false) as MeshInstance3D
		if mi == null:
			break
		var mesh: Mesh = mi.mesh
		if own:
			_dress_own(mesh, id)
		else:
			_dress(mesh, info.opts, id, lod, info)
		lods.append(mesh)
	for cs: Node in root.find_children("*", "CollisionShape3D", true, false):
		shape = (cs as CollisionShape3D).shape
		shape_xf = _rel(root, cs as Node3D)
		break
	var box := (lods[0] as Mesh).get_aabb() if not lods.is_empty() else AABB()
	root.free()
	var out := {"id": id, "own": own, "lods": lods, "lod_m": (info.lod_m as Array).slice(0, lods.size()), "shadow": info.shadow, "shape": shape, "shape_xf": shape_xf, "aabb": box}
	_kinds[key] = out
	return out


const BAKED_LIST := "res://data/props_baked.json"
const GameArgs := preload("res://core/game_args.gd")
static var _allowed: Variant = null


## (P2-1004) Whether the street draws a kind's Blender-made model: listed in game/data/props_baked.json (approved
## kinds only, the vitest guard), or named by the game arg --props-baked=<kind,kind|all> (the CP trial's request).
static func baked_allowed(id: String) -> bool:
	if _allowed == null:
		var list := {}
		var d: Variant = JSON.parse_string(FileAccess.get_file_as_string(BAKED_LIST)) if FileAccess.file_exists(BAKED_LIST) else null
		if d is Dictionary:
			for k: Variant in (d as Dictionary).get("street", []):
				list[str(k)] = true
		var arg := str(GameArgs.parse(OS.get_cmdline_user_args()).get("props_baked", ""))
		for k: String in arg.split(",", false):
			list[k.strip_edges()] = true
		_allowed = list
	return (_allowed as Dictionary).has(id) or (_allowed as Dictionary).has("all")


## (P2-1004) Sets the asked-for kinds directly (tests; "" back to the file and the game arg).
static func set_baked_request(ids: PackedStringArray) -> void:
	_allowed = null
	if ids.is_empty():
		return
	baked_allowed("")
	for k in ids:
		(_allowed as Dictionary)[k] = true


## (P2-1004) The wear states of a Blender-made prop, as the bake writes them (blender_bake.mjs --wear).
const WEAR_STATES := ["new", "used", "old"]
## How often each state stands in the street (Delhi footpath props are mostly used or old; a new one is rare).
const WEAR_SHARE := [0.2, 0.45, 0.35]
const OWN_SHADER := preload("res://world/props/prop_baked.gdshader")
static var _own_cache := {}


## (P2-1004) The wear state (index into WEAR_STATES) a prop at `at` stands in: fixed by its place (a reload, another
## tile order or another camera gives the same state), WEAR_SHARE of each over many props.
static func wear_state(at: Vector3) -> int:
	var h := hash(Vector3i(roundi(at.x * 10.0), roundi(at.y * 10.0), roundi(at.z * 10.0)))
	var u := float(absi(h) % 10007) / 10007.0
	var acc := 0.0
	for i in WEAR_SHARE.size():
		acc += float(WEAR_SHARE[i])
		if u < acc:
			return i
	return WEAR_SHARE.size() - 1


## (P2-1004) The MultiMesh custom data that picks a wear state in prop_baked.gdshader (red 0, 0.5, 1).
static func wear_custom(state: int) -> Color:
	return Color(clampf(float(state) * 0.5, 0.0, 1.0), 0.0, 0.0, 0.0)


## (P2-1004) Gives every surface of a Blender-made model's level its own baked material: the slot's albedo, normal and
## occlusion as imported, the wear states' albedo and roughness from beside the model. A slot with no baked albedo (an
## emitter, a kept library slot) keeps the library's material for its id, with the kind's OPTS.
static func _dress_own(mesh: Mesh, kind_id: String) -> void:
	for k in mesh.get_surface_count():
		var src := mesh.surface_get_material(k)
		var id := src.resource_name if src != null else ""
		if id == "" and mesh is ArrayMesh:
			id = (mesh as ArrayMesh).surface_get_name(k)
		var m: Material = null
		var tl := tiling_of(src)
		if not tl.is_empty() and src is BaseMaterial3D and not id.begins_with("emit_"):
			# (P2-1056) a tiling slot: its surface set on UV2 times the baked occlusion and normal on UV (a missing set:
			# the slot's library surface, as before)
			m = tiling_material("%s|%s" % [kind_id, id], id, src as BaseMaterial3D, tl, _wear_maps(kind_id))
		if m != null:
			pass
		elif src is BaseMaterial3D and (src as BaseMaterial3D).albedo_texture != null and not id.begins_with("emit_"):
			m = own_material(kind_id, id, src as BaseMaterial3D)
		else:
			# (P2-867) a slot with no baked albedo (an emitter, a kept library slot such as the fence net: blender_bake.mjs
			# KEEP_SLOTS) draws the library's material with the kind's OPTS for it, as the code model does
			m = material(id, (Kinds.info(kind_id).get("opts", {}) as Dictionary).get(id, {}), src)
		if m != null:
			mesh.surface_set_material(k, m)


## (P2-1004) A Blender-made slot's material (shared per kind and slot): prop_baked.gdshader with the imported maps and
## the wear states found beside the model (none: the model's own albedo is the one state). Tagged with the slot's
## library id, so the material audit and the probes know what it draws.
static func own_material(kind_id: String, id: String, src: BaseMaterial3D) -> ShaderMaterial:
	var key := "%s|%s" % [kind_id, id]
	if _own_cache.has(key):
		return _own_cache[key]
	var albedo: Array[Texture2D] = []
	var rough: Array[Texture2D] = []
	for st: String in WEAR_STATES:
		var pa := Kinds.wear_path(kind_id, "albedo", st)
		if not ResourceLoader.exists(pa):
			break
		albedo.append(load(pa) as Texture2D)
		var pr := Kinds.wear_path(kind_id, "roughness", st)
		rough.append(load(pr) as Texture2D if ResourceLoader.exists(pr) else null)
	var m := own_material_from(kind_id, id, src, albedo, rough)
	_own_cache[key] = m
	return m


## (P2-968) prop_baked.gdshader for a slot from the given wear states' maps (WEAR_STATES order; none: the model's own
## albedo is the one state), with the kind's VARY for the slot. own_material passes the library's maps; the look-dev
## stack (lookdev_stack.gd) passes a bake's, so the stack draws the game's material and its variation.
static func own_material_from(kind_id: String, id: String, src: BaseMaterial3D, albedo: Array[Texture2D], rough: Array[Texture2D]) -> ShaderMaterial:
	var m := ShaderMaterial.new()
	m.shader = OWN_SHADER
	m.resource_name = "prop_own_%s" % id
	if albedo.is_empty():
		albedo.append(src.albedo_texture)
		rough.append(null)
	var has_rough := rough.size() == albedo.size() and not rough.has(null)
	for i in WEAR_STATES.size():
		var j := mini(i, albedo.size() - 1)
		m.set_shader_parameter("albedo_%s" % WEAR_STATES[i], albedo[j])
		if has_rough:
			m.set_shader_parameter("rough_%s" % WEAR_STATES[i], rough[j])
	m.set_shader_parameter("states", albedo.size())
	m.set_shader_parameter("has_rough", has_rough)
	m.set_shader_parameter("rough_base", src.roughness)
	m.set_shader_parameter("metal", src.metallic)
	m.set_shader_parameter("has_normal", src.normal_enabled and src.normal_texture != null)
	if src.normal_texture != null:
		m.set_shader_parameter("normal_tex", src.normal_texture)
	m.set_shader_parameter("has_ao", src.ao_enabled and src.ao_texture != null)
	if src.ao_texture != null:
		m.set_shader_parameter("ao_tex", src.ao_texture)
	var vary: Dictionary = Kinds.info(kind_id).get("vary", {})
	if not vary.is_empty():
		# the kind's "all" row (its add-ons) on every slot, then the slot's own
		_vary(m, (vary.get("all", {}) as Dictionary).merged(vary.get(id, {}), true))
	Lib.tag(m, id)
	return m


## (P2-968) A slot's per instance variation from its kind's VARY row (prop_baked.gdshader): wear (shift the wear state
## by the code), tint (0..1, the plaster tints' strength), patch ([[x0, x1, y0, y1], [..]]: the repaint patches on the
## face, model space), grime (0..1, the grime levels' strength), curtain (the curtains' authored colour, hex: the slot's
## light texels take the instance's curtain colour), open {rect: [x0, x1, y0, y1], z: behind this model z}, paint (the
## joinery's authored colour, hex: the slot takes a door and window paint per instance; paints: three hex colours in
## place of the joinery's green, grey blue and cream), addons ([[min x, y, z, max x,
## y, z], ..] in the model's space: the add-on pick's two, then the item pick's two).
static func _vary(m: ShaderMaterial, v: Dictionary) -> void:
	if v.is_empty():
		return
	m.set_shader_parameter("vary_wear", bool(v.get("wear", false)))
	m.set_shader_parameter("vary_tint", float(v.get("tint", 0.0)))
	m.set_shader_parameter("vary_grime", float(v.get("grime", 0.0)))
	var pa: Array = v.get("patch", [])
	if pa.size() == 2:
		m.set_shader_parameter("vary_patch", true)
		m.set_shader_parameter("patch_a", _v4(pa[0]))
		m.set_shader_parameter("patch_b", _v4(pa[1]))
	if v.has("curtain"):
		m.set_shader_parameter("vary_curtain", true)
		var c := Color(str(v["curtain"])).srgb_to_linear()
		m.set_shader_parameter("curtain_ref", Vector3(c.r, c.g, c.b))
	var op: Dictionary = v.get("open", {})
	if not op.is_empty():
		m.set_shader_parameter("open_rect", _v4(op["rect"]))
		m.set_shader_parameter("open_z", float(op.get("z", 0.0)))
	if v.has("paint"):
		m.set_shader_parameter("vary_paint", true)
		var pc := Color(str(v["paint"])).srgb_to_linear()
		m.set_shader_parameter("paint_ref", Vector3(pc.r, pc.g, pc.b))
		# (P2-850) a kind's own three other paints (hex), in place of the joinery's
		var ps: Array = v.get("paints", [])
		for i in mini(ps.size(), 3):
			var c3 := Color(str(ps[i])).srgb_to_linear()
			m.set_shader_parameter("paint_%d" % (i + 1), Vector3(c3.r, c3.g, c3.b))
	var ad: Array = v.get("addons", [])
	for i in mini(ad.size(), 4):
		var b: Array = ad[i]
		var n := "addon_" + "abcd"[i]
		m.set_shader_parameter(n + "_min", Vector3(float(b[0]), float(b[1]), float(b[2])))
		m.set_shader_parameter(n + "_max", Vector3(float(b[3]), float(b[4]), float(b[5])))


static func _v4(r: Array) -> Vector4:
	return Vector4(float(r[0]), float(r[1]), float(r[2]), float(r[3]))


## (P2-968) The picks of a piece's variation, each by its own weights: [tint (5), patch (none, a, b), grime (3
## levels), curtain (7), open (shut, open), add-on (none, a, b), wear shift (none, older, newer), paint (the joinery's
## own, green, grey blue, cream), item (none, c, d)]. The tint is the block's (a real block is painted whole): picked by
## `block` (one value per mass) when given, else by the place; every other pick by the piece's place (a reload or
## another tile order gives the same).
const VARY_WEIGHTS := [[0.2, 0.2, 0.2, 0.2, 0.2], [0.5, 0.25, 0.25], [0.3, 0.4, 0.3], [1.0 / 7, 1.0 / 7, 1.0 / 7, 1.0 / 7, 1.0 / 7, 1.0 / 7, 1.0 / 7],
	[0.7, 0.3], [0.5, 0.25, 0.25], [0.4, 0.3, 0.3], [0.4, 0.2, 0.2, 0.2], [0.5, 0.25, 0.25]]


static func vary_picks(at: Vector3, block := -1) -> Array[int]:
	var out: Array[int] = []
	for k in VARY_WEIGHTS.size():
		var h := hash([roundi(at.x * 10.0), roundi(at.y * 10.0), roundi(at.z * 10.0), 9681 + k * 131])
		if k == 0 and block >= 0:
			h = hash([block, 9681])
		var u := float(absi(h) % 10007) / 10007.0
		var w: Array = VARY_WEIGHTS[k]
		var acc := 0.0
		var pick := w.size() - 1
		for i in w.size():
			acc += float(w[i])
			if u < acc:
				pick = i
				break
		out.append(pick)
	return out


## (P2-968) The MultiMesh custom data of a piece: its wear state (red, wear_custom) and its variation code (green: tint
## + 5 patch + 15 grime; blue: curtain + 7 open + 14 add-on; alpha: wear shift + 3 paint + 12 item), read by
## prop_baked.gdshader only on the slots its kind's VARY turns on. `block`: one value per mass (its tint).
static func vary_custom(state: int, at: Vector3, block := -1) -> Color:
	var p := vary_picks(at, block)
	var c := wear_custom(state)
	c.g = float(p[0] + 5 * p[1] + 15 * p[2])
	c.b = float(p[3] + 7 * p[4] + 14 * p[5])
	c.a = float(p[6] + 3 * p[7] + 12 * p[8])
	return c


## (P2-1056) The kalesh_tiling record of a baked slot (tools/assets/blender_bake.mjs stampTiling: {set, tile_m, px_per_m,
## uv}), read from the glTF material extras Godot keeps as the material's "extras" meta; {} for every other slot.
static func tiling_of(src: Material) -> Dictionary:
	if src == null or not src.has_meta("extras"):
		return {}
	var ex: Variant = src.get_meta("extras")
	if ex is Dictionary and (ex as Dictionary).get("kalesh_tiling") is Dictionary:
		var t: Dictionary = (ex as Dictionary)["kalesh_tiling"]
		if str(t.get("set", "")) != "":
			return t
	return {}


const TILING_SHADER := preload("res://world/props/prop_baked_tiling.gdshader")
const SURFACES := "res://assets/surfaces/"
static var _tiling_cache := {}
static var _set_cache := {}
const SurfaceSets := preload("res://render/materials/surface_sets.gd")


## (P2-1004) The wear states' albedo and roughness beside a kind's baked model: {albedo: [Texture2D], rough: [Texture2D
## or null]} in WEAR_STATES order, as many as exist.
static func _wear_maps(kind_id: String) -> Dictionary:
	var albedo: Array = []
	var rough: Array = []
	for st: String in WEAR_STATES:
		var pa := Kinds.wear_path(kind_id, "albedo", st)
		if not ResourceLoader.exists(pa):
			break
		albedo.append(load(pa) as Texture2D)
		var pr := Kinds.wear_path(kind_id, "roughness", st)
		rough.append(load(pr) as Texture2D if ResourceLoader.exists(pr) else null)
	return {"albedo": albedo, "rough": rough}


## (P2-1056) A tiling slot's material (shared per `key`): prop_baked_tiling.gdshader with the surface set the record names
## (game/assets/surfaces/<set>/ albedo, normal, orm) on UV2 and the bake's maps on UV: the normal and occlusion of the
## imported slot, and the wear states' albedo and roughness (`wear` {albedo, rough}, _wear_maps), whose colour over the
## set's mean keeps the slot's paint and baked wear. Null with a warning when the set is missing (the caller draws the
## library surface). Tagged with the slot's library id.
static func tiling_material(key: String, id: String, src: BaseMaterial3D, tl: Dictionary, wear: Dictionary) -> ShaderMaterial:
	if _tiling_cache.has(key):
		return _tiling_cache[key]
	var set_id := str(tl.get("set", ""))
	var maps := set_maps(set_id)
	if maps.is_empty():
		push_warning("prop library: %s slot %s names surface set %s, which the library lacks (tools/assets/surface_sets.mjs)" % [key, id, set_id])
		return null
	var m := ShaderMaterial.new()
	m.shader = TILING_SHADER
	m.resource_name = "prop_tiling_%s" % id
	m.set_shader_parameter("set_albedo", maps.albedo)
	m.set_shader_parameter("set_normal", maps.normal)
	m.set_shader_parameter("set_orm", maps.orm)
	m.set_shader_parameter("set_mean", _set_mean(set_id))
	var albedo: Array = wear.get("albedo", [])
	var rough: Array = wear.get("rough", [])
	m.set_shader_parameter("has_atlas", not albedo.is_empty())
	if not albedo.is_empty():
		for i in WEAR_STATES.size():
			var j := mini(i, albedo.size() - 1)
			m.set_shader_parameter("albedo_%s" % WEAR_STATES[i], albedo[j])
			if j < rough.size() and rough[j] != null:
				m.set_shader_parameter("rough_%s" % WEAR_STATES[i], rough[j])
		m.set_shader_parameter("states", albedo.size())
		m.set_shader_parameter("has_rough", rough.size() == albedo.size() and not rough.has(null))
	m.set_shader_parameter("has_normal", src.normal_enabled and src.normal_texture != null)
	if src.normal_texture != null:
		m.set_shader_parameter("normal_tex", src.normal_texture)
	m.set_shader_parameter("has_ao", src.ao_enabled and src.ao_texture != null)
	if src.ao_texture != null:
		m.set_shader_parameter("ao_tex", src.ao_texture)
	Lib.tag(m, id)
	_tiling_cache[key] = m
	return m


## (P2-1056) A surface set's three maps as textures, loaded once per set: the files are kept as they are (importer
## "keep"), so they are read as bytes and decoded as surface_sets.gd does (mipmaps, VRAM compressed; the normal map
## renormalised per mip). {} when a map is missing.
static func set_maps(set_id: String) -> Dictionary:
	if _set_cache.has(set_id):
		return _set_cache[set_id]
	var out := {}
	for part: String in ["albedo", "normal", "orm"]:
		var img := SurfaceSets.read_webp(SURFACES + "%s/%s.webp" % [set_id, part])
		if img == null:
			_set_cache[set_id] = {}
			return {}
		if img.get_format() != Image.FORMAT_RGBA8:
			img.convert(Image.FORMAT_RGBA8)
		if part == "normal":
			img.generate_mipmaps(true)
			img.compress(Image.COMPRESS_S3TC, Image.COMPRESS_SOURCE_NORMAL)
		else:
			img.generate_mipmaps()
			img.compress(Image.COMPRESS_S3TC, Image.COMPRESS_SOURCE_SRGB)
		out[part] = ImageTexture.create_from_image(img)
	_set_cache[set_id] = out
	return out


## A surface set's mean albedo (set.json mean_albedo, sRGB hex) in linear (18 percent grey when the file lacks it).
static func _set_mean(set_id: String) -> Vector3:
	var f := SURFACES + set_id + "/set.json"
	var d: Variant = JSON.parse_string(FileAccess.get_file_as_string(f)) if FileAccess.file_exists(f) else null
	if d is Dictionary and str((d as Dictionary).get("mean_albedo", "")) != "":
		var c := Color.html(str((d as Dictionary)["mean_albedo"])).srgb_to_linear()
		return Vector3(c.r, c.g, c.b)
	return Vector3(0.18, 0.18, 0.18)


## Lights or darkens every lamp lens of the props (0 day, 1 night), as the street lamps do.
static func set_night(night: float) -> void:
	_night = night
	for m in _heads:
		m.set_shader_parameter("energy", 0.0 if night < 0.05 else 2.0 + 4.0 * night)


static func _rel(root: Node, n: Node3D) -> Transform3D:
	var xf := Transform3D.IDENTITY
	var p: Node = n
	while p != null and p != root:
		if p is Node3D:
			xf = (p as Node3D).transform * xf
		p = p.get_parent()
	return xf


## Gives every surface of a level its library material (by the slot's name): a baked level's library surfaces draw
## with its maps (LIB_BAKE), a cut slot as a pierced panel (LIB_CUT; P2-264); a slot the BAKE names in `skip` keeps its
## plain surface (a two sided sheet: one baked normal cannot light both its faces; P2-156).
static func _dress(mesh: Mesh, opts: Dictionary, kind_id := "", lod := -1, info := {}) -> void:
	var bake: Dictionary = info.get("bake", {})
	var cut: Dictionary = info.get("cut", {})
	for k in mesh.get_surface_count():
		var src := mesh.surface_get_material(k)
		var id := src.resource_name if src != null else ""
		if id == "" and mesh is ArrayMesh:
			id = (mesh as ArrayMesh).surface_get_name(k)
		var o: Dictionary = opts.get(id, {})
		var m: Material = null
		var lib := Lib.entry(id).has("surface")
		var trim: Dictionary = info.get("trim", {})
		if lib and id in (trim.get("slots", []) as Array):
			m = _trim(kind_id, lod, id, o, str(trim.get("sheet", "")))
		elif lib and not cut.is_empty() and str(cut.get("slot", "")) == id and lod in (cut.get("lods", []) as Array):
			m = _cut(kind_id, lod, id, o, cut)
		elif lib and lod in (bake.get("lods", []) as Array) and not id in (bake.get("skip", []) as Array) and mesh.surface_get_format(k) & Mesh.ARRAY_FORMAT_TEX_UV2:
			m = _baked(kind_id, lod, id, o)
		if m == null:
			m = material(id, o, src)
		if m != null:
			mesh.surface_set_material(k, m)


## A baked level's library surface with its maps (null when the maps are missing: the plain surface draws).
static func _baked(kind_id: String, lod: int, id: String, opts: Dictionary) -> Material:
	var pn := Kinds.map_path(kind_id, lod, "n")
	var pm := Kinds.map_path(kind_id, lod, "m")
	if not (ResourceLoader.exists(pn) and ResourceLoader.exists(pm)):
		push_warning("prop library: %s level %d has no baked maps (run node tools/assets/props_build.mjs)" % [kind_id, lod])
		return null
	return Lib.baked(id, opts, "LIB_BAKE", {"bake_n": load(pn), "bake_m": load(pm)}, "%s|%d|%s" % [kind_id, lod, id])


## (P2-746) A slot drawn from a trim sheet (res://assets/trims/<sheet>/: albedo, normal, orm; LIB_TRIM), null when
## the sheet is missing (the plain surface draws).
static func _trim(kind_id: String, lod: int, id: String, opts: Dictionary, sheet: String) -> Material:
	var dir := "res://assets/trims/%s/" % sheet
	var paths := [dir + "albedo.png", dir + "normal.png", dir + "orm.png"]
	for p: String in paths:
		if not ResourceLoader.exists(p):
			push_warning("prop library: %s has no trim sheet %s (run node tools/assets/trim_bake.mjs)" % [kind_id, sheet])
			return null
	return Lib.baked(id, opts, "LIB_TRIM", {"trim_a": load(paths[0]), "trim_n": load(paths[1]), "trim_m": load(paths[2])}, "%s|%d|%s|trim" % [kind_id, lod, id])


## A pierced panel's material from its cut map.
static func _cut(kind_id: String, lod: int, id: String, opts: Dictionary, cut: Dictionary) -> Material:
	var p := Kinds.map_path(kind_id, -1, "cut")
	if not ResourceLoader.exists(p):
		push_warning("prop library: %s has no cut map (run node tools/assets/props_build.mjs)" % kind_id)
		return null
	var r: Array = cut.get("rect", [0.0, 0.0, 1.0, 1.0])
	var px: Array = cut.get("px", [1024, 1024])
	return Lib.baked(id, opts, "LIB_CUT", {
		"cut_tex": load(p), "cut_rect": Vector4(float(r[0]), float(r[1]), float(r[2]) - float(r[0]), float(r[3]) - float(r[1])),
		"cut_t": float(cut.get("t", 0.07)), "cut_range": float(cut.get("range", 0.02)), "cut_round": float(cut.get("round", 0.004)),
		"cut_px": Vector2(float(px[0]), float(px[1])),
	}, "%s|%d|%s|cut" % [kind_id, lod, id])


static var _cache := {}


## The material of a library id for a prop slot (shared per id and options; an image slot per image).
static func material(id: String, opts: Dictionary, src: Material = null) -> Material:
	var e := Lib.entry(id)
	if e.has("surface"):
		return Lib.surface(id, opts)
	var tex: Texture2D = null
	if src is BaseMaterial3D:
		tex = (src as BaseMaterial3D).albedo_texture
	var key := "%s|%s|%s" % [id, JSON.stringify(opts), str(tex.get_instance_id()) if tex != null else ""]
	if _cache.has(key):
		return _cache[key]
	var m := ShaderMaterial.new()
	match id:
		"emit_lamp_head":
			m.shader = HEAD_SHADER
			m.set_shader_parameter("energy", 0.0 if _night < 0.05 else 2.0 + 4.0 * _night)
			# (P2-264) a glass globe's own colour by day (milky), else the lens shader's dull housing grey
			if opts.has("body"):
				m.set_shader_parameter("body", opts.body)
			# (P2-1034) a Blender-made lens (the baked model's lens slot with its baked normal and occlusion): glass with
			# its lenslets, prisms or curve and their falloff at night, not a flat disc (lamp_head.gdshader has_maps)
			var bm := src as BaseMaterial3D
			if bm != null and bm.normal_texture != null and bm.ao_texture != null:
				m.set_shader_parameter("has_maps", true)
				m.set_shader_parameter("lens_n", bm.normal_texture)
				m.set_shader_parameter("lens_ao", bm.ao_texture)
			_heads.append(m)
		"emit_glow":
			# (P2-156) a signal's lenses and digits: lit by the vertex colour, day and night
			m.shader = GLOW_SHADER
			m.set_shader_parameter("energy", float(opts.get("energy", 3.0)))
		"plot_fence":
			# (P2-867) a kind that names a far cover (the median fence) draws its mesh as a see-through screen whose far
			# panel keeps that share by alpha (fence_screen.gdshader); every other fence keeps the plot fence shader
			var screen := float(opts.get("cover_keep", 0.0)) > 0.0
			m.shader = SCREEN_SHADER if screen else FENCE_SHADER
			m.set_shader_parameter("noise_tex", load(NOISE))
			m.set_shader_parameter("panel_h", float(opts.get("panel_h", 1.0)))
			if screen:
				m.set_shader_parameter("wire_w", float(opts.get("wire_w", 0.06)))
				m.set_shader_parameter("cover_keep", float(opts.get("cover_keep", 0.0)))
			else:
				m.set_shader_parameter("kind", int(opts.get("kind", 3)))
		"print_sign":
			m.shader = PRINT_SHADER
			m.set_shader_parameter("lib_noise", load(NOISE))
			m.set_shader_parameter("print_tex", tex)
			m.set_shader_parameter("tone2", _lin(opts.get("tone2", Color("#7a7a76"))))
			m.set_shader_parameter("wear", float(opts.get("wear", 0.5)))
			m.set_shader_parameter("fade", float(opts.get("fade", 0.3)))
			m.set_shader_parameter("sheen", float(opts.get("sheen", 0.0)))
			m.set_shader_parameter("rough", float(opts.get("rough", 0.55)))
		"foliage_scan", "bark_scan":
			m.shader = SCAN_SHADER
			m.set_shader_parameter("lib_noise", load(NOISE))
			m.set_shader_parameter("albedo_tex", tex)
			m.set_shader_parameter("part", 1 if id == "foliage_scan" else 0)
			m.set_shader_parameter("tint", _lin(opts.get("tint", Color.WHITE)))
		_:
			push_warning("prop library: no material for slot '%s'" % id)
			return src
	m.resource_name = "prop_%s" % id
	Lib.tag(m, id)
	_cache[key] = m
	return m


static func _lin(c: Variant) -> Color:
	var col: Color = c if c is Color else Color.html(str(c))
	return col.srgb_to_linear()
