## The scanned surface sets on walls (P2-744, content pilot; the sets are P2-743's, game/assets/surfaces/<id>/, index
## surfaces.json). Behind the switch `--surfaces=sets` (default off: no file is read and every material and shader is the
## one the street had before, so the A/B is the switch alone).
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

static var _on := -1
static var _task := -1
static var _images: Array = []
static var _mats: Array = []
static var albedo: Texture2DArray = null
static var normal: Texture2DArray = null
static var orm: Texture2DArray = null
static var load_ms := 0
## the bytes of the three arrays as uploaded (every layer and mip, compressed)
static var bytes := 0
static var missing: Array = []
static var _t0 := 0


## True with `--surfaces=sets` in the user args.
static func wanted(args: PackedStringArray) -> bool:
	for a: String in args:
		if a.begins_with(ARG):
			return a.get_slice("=", 1) == "sets"
	return false


## The switch of this run (read once).
static func enabled() -> bool:
	if _on < 0:
		_on = 1 if wanted(OS.get_cmdline_user_args()) else 0
	return _on == 1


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
	for id: String in WALL_IDS:
		if not sets.has(id):
			out.append("wall set %s not in the index" % id)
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
	_images.resize(WALL_IDS.size() * MAPS.size())
	_task = WorkerThreadPool.add_group_task(_load_one, _images.size(), -1, false, "surface sets")


static func _load_one(i: int) -> void:
	var id: String = WALL_IDS[i / MAPS.size()]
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
		img.compress(Image.COMPRESS_S3TC, Image.COMPRESS_SOURCE_NORMAL)
	else:
		img.generate_mipmaps()
		img.compress(Image.COMPRESS_S3TC, Image.COMPRESS_SOURCE_SRGB if map == "albedo" else Image.COMPRESS_SOURCE_GENERIC)
	_images[i] = img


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
	WorkerThreadPool.wait_for_group_task_completion(_task)
	_task = -1
	var arrays := []
	missing = []
	for mi in MAPS.size():
		var layers: Array[Image] = []
		for si in WALL_IDS.size():
			var img: Variant = _images[si * MAPS.size() + mi]
			if not img is Image:
				missing.append("%s/%s" % [WALL_IDS[si], MAPS[mi]])
				continue
			layers.append(img)
			bytes += (img as Image).get_data_size()
		var arr := Texture2DArray.new()
		if layers.size() != WALL_IDS.size() or arr.create_from_images(layers) != OK:
			arrays.append(null)
		else:
			arrays.append(arr)
	_images = []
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
	if not enabled():
		return
	m.shader = load(KIT_SHELL_SHADER if shell else KIT_SHADER)
	set_kit(m, kit)
	register(m)


## The kit's pair of wall sets on a sets variant material (a shell of another kit's material takes its own kit's pair).
static func set_kit(m: ShaderMaterial, kit: String) -> void:
	if not enabled():
		return
	var p := kit_layers(kit)
	m.set_shader_parameter("set_wall", Vector2i(int(p[0]), int(p[1])))


## (with the switch on) a library surface's set layer for its walls (lib_surface.gdshader set_layer), registered for the
## arrays; a kind with no set, or the switch off, leaves the material as it is.
static func lib_material(m: ShaderMaterial, kind: int, tone: Color) -> void:
	if not enabled():
		return
	var l := lib_layer(kind, tone)
	if l == -1:
		return
	m.set_shader_parameter("set_layer", l)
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
	m.set_shader_parameter("sets_on", 1.0)


## For state().world.buildings.surfaceSets.
static func info() -> Dictionary:
	return {"on": enabled(), "loaded": albedo != null, "pending": _task >= 0, "layers": WALL_IDS.size() if albedo != null else 0,
		"loadMs": load_ms, "mb": snappedf(bytes / 1048576.0, 0.01), "missing": missing, "materials": _mats.size()}


## Waits for the pool task (teardown).
static func finish() -> void:
	if _task >= 0:
		WorkerThreadPool.wait_for_group_task_completion(_task)
		_task = -1
