## The scanned surface sets on walls (P2-744, content pilot; the sets are P2-743's, game/assets/surfaces/<id>/, index
## surfaces.json). The switch `--surfaces=`: `sets` the wall sets and the ground sets, `ground` (the default since P2-796:
## the ground bench read the asphalt's grain, the footway's interlocking lay and the Chowk sandstone's bedding from the
## scans better than from the procedural) the ground sets only, `off` none (no file is read and every material and shader
## is the one the street had before P2-745, so the A/B is the switch alone). The arrays always hold all 9 layers (the
## shaders name the ground layers 6 to 8), so `ground` loads the wall scans too but no wall reads them.
## With the switch on, the wall sets (WALL_IDS) load on the worker pool, three maps each (albedo sRGB, normal as a
## normal map, the packed occlusion, roughness and metal map as linear data), 1024 px a 2 m tile with mipmaps, VRAM
## compressed (S3TC: about 2.8 MB a set), and become three Texture2DArrays, one layer per set in WALL_IDS order. The
## area kits draw their walls with the sets variants of the kit shader (kit_sets_b, kit_shell_sets_b:
## surface_sets.gdshaderinc, a layer pair per kit from KIT_WALLS), the library surface (lib_surface.gdshader) its walls
## of the kinds in LIB_KINDS. Every material that reads the sets is registered here and gets the arrays when they load;
## until then it draws as before (sets_on 0).
## The files are kept as they are by Godot (importer "keep"), read as bytes and decoded (read_webp).
extends RefCounted

const DIR := "res://assets/surfaces/"
const INDEX := DIR + "surfaces.json"
const ARG := "--surfaces="
const MAPS := ["albedo", "normal", "orm"]
## the kit shader's sets variants (loaded only with the switch on)
const KIT_SHADER := "res://render/shaders/kit_sets_b.gdshader"
const KIT_SHELL_SHADER := "res://render/shaders/kit_shell_sets_b.gdshader"
## (P2-745) the road and ground shaders' sets variants
const ROAD_SHADER := "res://render/shaders/road_sets_b.gdshader"
const GROUND_SHADER := "res://world/plots/ground_cover_sets.gdshader"
## the side of a layer in pixels (a 2 m tile at 512 px a metre)
const SIZE := 1024
## The wall sets the shaders read, in layer order (the other six sets are ground, shutters, wood and sheet: later tasks).
const WALL_IDS := ["plaster_painted_weathered", "plaster_peeling_brick", "lime_wash", "brick_old_exposed",
	"cement_patch_render", "sandstone_red_ashlar"]
const PAINTED := 0
const PEELING := 1
const LIME := 2
const BRICK := 3
const CEMENT := 4
const ASHLAR := 5
## (P2-745) the ground sets, layers 6 to 8 of the same arrays: the road shader's asphalt (surfaces road, parking, gore and
## the road under a marking), the ground shader's footway pavers (ground_cover kind 2, its grey and red interlocking
## pavers) and the Chowk's sandstone (kind 9). Their scans carry the lay (joints, grain); the colour stays the shader's.
const GROUND_IDS := ["asphalt_worn", "footpath_slab_concrete", "paving_sandstone_red"]
const ASPHALT := 6
const FOOTWAY := 7
const PAVE_RED := 8
## every set the arrays hold, in layer order
## the library's pavings whose tops read a ground set (lib_surface set_ground), by material id
const GROUND_LIB := {"paving_footpath": FOOTWAY, "paving_sandstone_red": PAVE_RED}
const IDS := ["plaster_painted_weathered", "plaster_peeling_brick", "lime_wash", "brick_old_exposed",
	"cement_patch_render", "sandstone_red_ashlar", "asphalt_worn", "footpath_slab_concrete", "paving_sandstone_red"]
## The sets of each kit's plastered walls: [the main coat, the second one in patches] (the sets' `replaces` lines: the
## old city's lime and painted plaster, flaking to the brick in patches; the markets' painted render with cement
## patches; the offices' and hotels' cement render; Connaught Place and Lutyens Delhi in lime wash). A grey wall of any
## kit is cement render, a brick tinted one old brick (the kit shader's own picks, surface_b.gdshaderinc).
const KIT_WALLS := {
	"gali": [LIME, PEELING], "bazaar": [PAINTED, PEELING], "hardware": [PAINTED, CEMENT], "market": [PAINTED, PEELING],
	"hotel": [CEMENT, PAINTED], "office": [CEMENT, PAINTED], "colonnade": [LIME, CEMENT], "lutyens": [LIME, CEMENT],
}
## The library kinds (lib_surface.gdshader `kind`) whose walls read a set: 0 cast concrete, 2 dressed stone (red: the
## ashlar), 3 plaster or painted masonry, 10 a structure's masonry by its tint (the shader picks brick, cement or plaster)
const LIB_KINDS := [0, 2, 3, 10]
## (P2-760) a set's palette tone where its scan's own tone is off the palette (sRGB): its albedo is drawn times the gain
## from its mean to this tone (surface_sets.gdshaderinc set_gain). The old brick scan was matched to kits.json brick_red
## (#8a4a3a) and read too red and saturated beside the owner's brick at 3 and 60 m: it takes the style bible's exposed
## brick (STYLE_BIBLE.md palette, #8f5e45).
const TONE := {BRICK: "#8f5e45"}

static var _on := -1
static var _task := -1
static var _images: Array = []
## (P2-760) per set: [mean albedo (linear), mean normal slope], read from each map's 1 px mip at load
static var _stats: Array = []
static var means: Array[Vector3] = []
static var tilts: Array[Vector2] = []
static var _mats: Array = []
static var albedo: Texture2DArray = null
static var normal: Texture2DArray = null
static var orm: Texture2DArray = null
static var load_ms := 0
## the bytes of the three arrays as uploaded (every layer and mip, compressed)
static var bytes := 0
static var missing: Array = []
static var _t0 := 0


## The switch of `args`: 0 off (`--surfaces=off`), 1 the ground sets only (no arg, the default since P2-796, or
## `--surfaces=ground`), 2 the wall and ground sets (`--surfaces=sets`).
static func mode_of(args: PackedStringArray) -> int:
	for a: String in args:
		if a.begins_with(ARG):
			var v := a.get_slice("=", 1)
			return 2 if v == "sets" else (1 if v == "ground" else 0)
	return 1


## True with `--surfaces=sets` in the user args (the wall sets).
static func wanted(args: PackedStringArray) -> bool:
	return mode_of(args) == 2


## The switch of this run (read once), or a test's `force`.
static func mode() -> int:
	if _on < 0:
		_on = mode_of(OS.get_cmdline_user_args())
	return _on


## (tests) the switch as if the run had that mode: 0 off, 1 ground, 2 walls and ground.
static func force(m: int) -> void:
	_on = m


## True when any set loads (the ground sets by default).
static func enabled() -> bool:
	return mode() >= 1


## True when the walls read the sets (`--surfaces=sets`).
static func walls() -> bool:
	return mode() == 2


## The layer pair [main, patches] of a kit's plastered walls.
static func kit_layers(kit: String) -> Array:
	return KIT_WALLS.get(kit, [PAINTED, CEMENT])


## The set layer of a library surface's walls (-1: none). kind 10 returns -2: the shader picks by the tint.
static func lib_layer(kind: int, tone: Color) -> int:
	if not kind in LIB_KINDS:
		return -1
	if kind == 10:
		return -2
	if kind == 2:
		# dressed stone: the red sandstone ashlar for red stone only (marble and buff stone keep the procedural)
		return ASHLAR if tone.r > tone.g * 1.25 and tone.r > tone.b * 1.25 else -1
	if kind == 0:
		return CEMENT
	# plaster: grey is cement render, pale lime wash, a coloured coat painted plaster
	var mx := maxf(tone.r, maxf(tone.g, tone.b))
	var sat := (mx - minf(tone.r, minf(tone.g, tone.b))) / maxf(mx, 0.001)
	if sat < 0.09:
		return CEMENT
	return LIME if tone.get_luminance() > 0.62 else PAINTED


## Problems of the sets index for the wall sets (empty: fine): each set listed, a 2 m tile at 1024 px.
static func validate(index: Dictionary) -> Array:
	var out := []
	if int(index.get("px", 0)) != SIZE:
		out.append("px is %s, not %d" % [index.get("px"), SIZE])
	if not is_equal_approx(float(index.get("tile_m", 0.0)), 2.0):
		out.append("tile_m is %s, not 2" % index.get("tile_m"))
	var sets: Dictionary = index.get("sets", {})
	for id: String in IDS:
		if not sets.has(id):
			out.append("set %s not in the index" % id)
	for kit: String in KIT_WALLS:
		for l: int in KIT_WALLS[kit]:
			if l < 0 or l >= WALL_IDS.size():
				out.append("kit %s names layer %d" % [kit, l])
	return out


static func read_index() -> Dictionary:
	var f := FileAccess.open(INDEX, FileAccess.READ)
	var parsed: Variant = JSON.parse_string(f.get_as_text()) if f != null else null
	return parsed if parsed is Dictionary else {}


## Starts the loads on the worker pool (once; nothing with the switch off).
static func start() -> void:
	if not enabled() or _task >= 0 or albedo != null:
		return
	var bad := validate(read_index())
	if not bad.is_empty():
		push_warning("surface sets: %s" % "; ".join(bad))
	_t0 = Time.get_ticks_msec()
	_images = []
	_images.resize(IDS.size() * MAPS.size())
	_stats = []
	_stats.resize(IDS.size() * MAPS.size())
	_task = WorkerThreadPool.add_group_task(_load_one, _images.size(), -1, false, "surface sets")


static func _load_one(i: int) -> void:
	var id: String = IDS[i / MAPS.size()]
	var map: String = MAPS[i % MAPS.size()]
	var img := read_webp(DIR + "%s/%s.webp" % [id, map])
	if img == null:
		return
	if img.get_format() != Image.FORMAT_RGBA8:
		img.convert(Image.FORMAT_RGBA8)
	if img.get_width() != SIZE or img.get_height() != SIZE:
		img.resize(SIZE, SIZE, Image.INTERPOLATE_LANCZOS)
	if map == "normal":
		# (renormalised per mip, then two channel compressed: the shader rebuilds z)
		img.generate_mipmaps(true)
		_stats[i] = last_mip(img)
		img.compress(Image.COMPRESS_S3TC, Image.COMPRESS_SOURCE_NORMAL)
	else:
		img.generate_mipmaps()
		_stats[i] = last_mip(img)
		# (P2-745) the packed map too as a colour source: as generic data a scan with no metal (blue 0) was found to use
		# two channels and compressed to RGTC_RG, and an array takes one format (DXT1); the sampler decodes it linear
		img.compress(Image.COMPRESS_S3TC, Image.COMPRESS_SOURCE_SRGB)
	_images[i] = img


## The 1 px mip of an RGBA8 image with mipmaps, as a colour (0..1, as stored).
static func last_mip(img: Image) -> Color:
	var n := img.get_mipmap_count()
	var d := img.get_data()
	var o := img.get_mipmap_offset(n)
	if o + 4 > d.size():
		return Color(0.5, 0.5, 0.5)
	return Color8(d[o], d[o + 1], d[o + 2], d[o + 3])


## The per set uniforms from the 1 px mips: the mean albedo in linear light (the sRGB mip as the GPU decodes it) and
## the normal map's mean slope.
static func _read_stats() -> void:
	means = []
	tilts = []
	for si in IDS.size():
		var a: Variant = _stats[si * MAPS.size()]
		var n: Variant = _stats[si * MAPS.size() + 1]
		var c: Color = (a as Color).srgb_to_linear() if a is Color else Color(0.2, 0.2, 0.2)
		means.append(Vector3(c.r, c.g, c.b))
		tilts.append(Vector2((n as Color).r * 2.0 - 1.0, (n as Color).g * 2.0 - 1.0) if n is Color else Vector2.ZERO)


## The tone gain of each set (1 where its scan keeps its tone; TONE: from its mean to the palette tone, linear).
static func gains() -> PackedVector3Array:
	var out := PackedVector3Array()
	for si in IDS.size():
		var g := Vector3.ONE
		if TONE.has(si) and si < means.size():
			var t := Color.html(str(TONE[si])).srgb_to_linear()
			var m: Vector3 = means[si]
			g = Vector3(t.r / maxf(m.x, 0.002), t.g / maxf(m.y, 0.002), t.b / maxf(m.z, 0.002))
		out.append(g)
	return out


## A set's map from its file (the raw bytes: the files are kept as they are, so this works in an export too); null if
## it is missing or does not decode.
static func read_webp(path: String) -> Image:
	var bytes := FileAccess.get_file_as_bytes(path)
	if bytes.is_empty():
		return null
	var img := Image.new()
	if img.load_webp_from_buffer(bytes) != OK or img.is_empty():
		return null
	return img


## Main thread, every frame of the city: once the loads are done, makes the arrays and binds them (true that call).
static func poll() -> bool:
	if _task < 0 or not WorkerThreadPool.is_group_task_completed(_task):
		return false
	return _collect()


## Main thread: waits for the pool task and makes its images into the arrays (bound to the registered materials).
static func _collect() -> bool:
	WorkerThreadPool.wait_for_group_task_completion(_task)
	_task = -1
	var arrays := []
	missing = []
	for mi in MAPS.size():
		var layers: Array[Image] = []
		for si in IDS.size():
			var img: Variant = _images[si * MAPS.size() + mi]
			if not img is Image:
				missing.append("%s/%s" % [IDS[si], MAPS[mi]])
				continue
			layers.append(img)
			bytes += (img as Image).get_data_size()
		var arr := Texture2DArray.new()
		if layers.size() != IDS.size() or arr.create_from_images(layers) != OK:
			arrays.append(null)
		else:
			arrays.append(arr)
	_images = []
	_read_stats()
	if arrays.has(null):
		push_warning("surface sets: not loaded (%s)" % ", ".join(missing))
		return false
	albedo = arrays[0]
	normal = arrays[1]
	orm = arrays[2]
	load_ms = Time.get_ticks_msec() - _t0
	for w: WeakRef in _mats:
		var m: Variant = w.get_ref()
		if m is ShaderMaterial:
			_bind(m)
	return true


## (with the switch on) an area kit material's sets variant: the module or shell shader with SURF_SETS and the kit's
## pair of wall sets; registered for the arrays. Off: the material is left as it is.
static func kit_material(m: ShaderMaterial, kit: String, shell: bool) -> void:
	if not walls():
		return
	m.set_meta("plain_shader", m.shader)
	m.set_meta("sets_shader", KIT_SHELL_SHADER if shell else KIT_SHADER)
	m.set_meta("sets_group", "kit")
	m.shader = load(KIT_SHELL_SHADER if shell else KIT_SHADER)
	set_kit(m, kit)
	register(m)


## (P2-745, with the switch on) a road (road_b) or ground (ground_cover) material on its sets variant, registered for the
## arrays; `ground` picks the ground shader. Off: the material is left as it is. Call before its other parameters.
static func ground_material(m: ShaderMaterial, ground: bool) -> void:
	if not enabled():
		return
	var path := GROUND_SHADER if ground else ROAD_SHADER
	m.set_meta("plain_shader", m.shader)
	m.set_meta("sets_shader", path)
	m.set_meta("sets_group", "ground")
	m.shader = load(path)
	register(m)


## (P2-761, debug A/B of the variant itself: stream_layers `param` sets_variant) every registered kit material on its
## sets variant (true, the arrays bound) or back on the shader it had before (the switch off's shader); the library
## surfaces' sets_on follows unless `lib` is false. Answers the materials changed.
## (P2-745) `group` "kit" or "ground" limits it to the kit or the road and ground materials ("" all).
static func use_variant(on: bool, lib := true, group := "") -> int:
	var n := 0
	for w: WeakRef in _mats:
		var m: Variant = w.get_ref()
		if not m is ShaderMaterial:
			continue
		var sm := m as ShaderMaterial
		if not lib and not sm.has_meta("plain_shader"):
			continue
		if group != "" and str(sm.get_meta("sets_group", "")) != group:
			continue
		if sm.has_meta("plain_shader"):
			sm.shader = load(str(sm.get_meta("sets_shader"))) if on else sm.get_meta("plain_shader")
		if on and albedo != null:
			if sm.has_meta("set_wall"):
				sm.set_shader_parameter("set_wall", sm.get_meta("set_wall"))
			_bind(sm)
		else:
			sm.set_shader_parameter("sets_on", 0.0)
		n += 1
	return n


## The kit's pair of wall sets on a sets variant material (a shell of another kit's material takes its own kit's pair).
static func set_kit(m: ShaderMaterial, kit: String) -> void:
	if not walls():
		return
	var p := kit_layers(kit)
	m.set_shader_parameter("set_wall", Vector2i(int(p[0]), int(p[1])))
	m.set_meta("set_wall", Vector2i(int(p[0]), int(p[1])))


## (with the switch on) a library surface's set layer for its walls (lib_surface.gdshader set_layer), registered for the
## arrays; a kind with no set, or the switch off, leaves the material as it is.
## (P2-745) `id` a paving of GROUND_LIB: its tops read that ground set (set_ground).
static func lib_material(m: ShaderMaterial, kind: int, tone: Color, id := "") -> void:
	if not enabled():
		return
	var l := lib_layer(kind, tone) if walls() else -1
	var g := int(GROUND_LIB.get(id, -1))
	if l == -1 and g == -1:
		return
	if l != -1:
		m.set_shader_parameter("set_layer", l)
	if g != -1:
		m.set_shader_parameter("set_ground", g)
		m.set_meta("sets_ground", g)
	register(m)


## A material that reads the sets: bound now when they are loaded, else when they load.
static func register(m: ShaderMaterial) -> void:
	if not enabled():
		return
	_mats.append(weakref(m))
	if albedo != null:
		_bind(m)


static func _bind(m: ShaderMaterial) -> void:
	# (a kit shell made for one kit and named for another, module_library.gd kit_shell_<kit>, takes its own kit's pair)
	var nm := str(m.resource_name)
	if nm.begins_with("kit_shell_"):
		set_kit(m, nm.trim_prefix("kit_shell_"))
	m.set_shader_parameter("set_albedo", albedo)
	m.set_shader_parameter("set_normal", normal)
	m.set_shader_parameter("set_orm", orm)
	m.set_shader_parameter("set_mean", PackedVector3Array(means))
	m.set_shader_parameter("set_tilt", PackedVector2Array(tilts))
	m.set_shader_parameter("set_gain", gains())
	m.set_shader_parameter("sets_on", 1.0)


## For state().world.buildings.surfaceSets.
static func info() -> Dictionary:
	var ground := 0
	var names := []
	for w: WeakRef in _mats:
		var m: Variant = w.get_ref()
		if m is ShaderMaterial and (str((m as ShaderMaterial).get_meta("sets_group", "")) == "ground" or (m as ShaderMaterial).has_meta("sets_ground")):
			ground += 1
			var sm := m as ShaderMaterial
			names.append("%s %s %s" % [sm.resource_name, str(sm.shader.resource_path).get_file() if sm.shader != null else "-", sm.get_shader_parameter("sets_on")])
	return {"on": enabled(), "walls": walls(), "mode": ["off", "ground", "sets"][mode()], "loaded": albedo != null, "pending": _task >= 0, "layers": IDS.size() if albedo != null else 0, "ground": ground, "groundMaterials": names,
		"loadMs": load_ms, "mb": snappedf(bytes / 1048576.0, 0.01), "missing": missing, "materials": _mats.size()}


## Waits for the pool task (teardown).
## (P2-819) The load is collected, not dropped: another city may still wait for these arrays (start runs once).
static func finish() -> void:
	if _task >= 0:
		_collect()
