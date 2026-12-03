## The streamed city's road surfaces in look B (P2-035): one ShaderMaterial of game/render/shaders/road_b.gdshader per
## tile material of the road (road, parking, gore, joint, marking, kerb, median and planter: P2-104), in place of the flat stand-in colours. Holds
## the owner's images (loaded on a worker after boot; the procedural surface shows until then, or when an id has no
## file, or with --style-off=roadimages: the A/B of REALITY_MATCH.md) and the area style grid
## (game/data/road_style.json, written by tools/bake/areas/write_roadstyle.mjs). Made by stylised_b.gd; `poll` every
## frame from the style's poll.
extends RefCounted

const SHADER := preload("res://render/shaders/road_b.gdshader")
const AssetImages := preload("res://core/asset_images.gd")
const SurfaceSets := preload("res://render/materials/surface_sets.gd")
const STYLE_FILE := "res://data/road_style.json"
## The index whose world frame offset places the grid: the composite city's first (P2-469), the pilot set's otherwise
## (both use one offset today).
const TILE_INDEXES := ["res://world/tiles_city/index.json", "res://world/tiles/index.json"]
## tile material -> the shader's `surface`
const SURFACES := {"road": 0, "parking": 1, "gore": 2, "joint": 3, "marking": 4, "kerb": 5, "median": 6, "planter": 6}
## shader uniform -> [asset id, longest side in px, the switch uniform]
const IMAGES := {
	"tex_asphalt": ["tex_road_asphalt_delhi", 2048, "use_asphalt"],
	"tex_marks": ["decal_road_marks_sheet", 2048, "use_decals"],
	"tex_wet": ["decal_road_wet_sheet", 1024, "use_decals"],
}

## tile material name -> ShaderMaterial
var materials := {}
var images := {}
var images_on := true
var _task := -1
var _out := {}
var _style: Texture2D = null
var _rect := Vector4(0, 0, 25, 0)
var _cells := Vector2.ONE
## The boxes of the medians built as a wall (P2-159, road_style.json `walls`), world metres [x0, z0, x1, z1].
var _walls := PackedVector4Array()
## the shader's value noise: 256 px of seeded random values, mipmapped
var _noise: Texture2D = null


func _init(with_images := true) -> void:
	images_on = with_images
	_load_style()
	if with_images:
		var want := {}
		for u: String in IMAGES:
			want[u] = IMAGES[u]
		_task = WorkerThreadPool.add_task(AssetImages.prepare_all.bind(want, _out), false, "road images")


func _notification(what: int) -> void:
	if what == NOTIFICATION_PREDELETE and _task >= 0:
		WorkerThreadPool.wait_for_task_completion(_task)
		_task = -1


## True for a tile material this look draws.
static func handles(name: String) -> bool:
	return SURFACES.has(name)


## The material for a tile material `name`, its tone the stand-in's colour after the look's tint (sRGB Color).
func material(name: String, tone: Color) -> ShaderMaterial:
	if materials.has(name):
		return materials[name]
	var m := ShaderMaterial.new()
	m.shader = SHADER
	# (P2-745) --surfaces=sets: the asphalt reads the scanned ground set (the sets variant; off: nothing changes)
	# (P2-998) and the kerb its cast concrete's grain from the cement render scan (road_b.gdshaderinc kerb branch)
	if SURFACES[name] <= 2 or SURFACES[name] == 4 or SURFACES[name] == 5:
		SurfaceSets.ground_material(m, false)
	m.resource_name = "road_%s" % name
	m.set_shader_parameter("surface", SURFACES[name])
	var lin := tone.srgb_to_linear()
	m.set_shader_parameter("tone", Vector3(lin.r, lin.g, lin.b))
	m.set_shader_parameter("noise_tex", _noise_texture())
	if _style != null:
		m.set_shader_parameter("style_lin", _style)
		m.set_shader_parameter("style_near", _style)
		m.set_shader_parameter("style_rect", _rect)
		m.set_shader_parameter("style_cells", _cells)
		m.set_shader_parameter("wall_boxes", _walls)
		m.set_shader_parameter("wall_count", _walls.size())
	materials[name] = m
	_apply(m)
	return m


## The night sheen of P2-075 on the asphalt (stylised_b.gd NIGHT_ROUGHNESS, NIGHT_SPECULAR): `night` 0 day, 1 full
## night. The asphalt surfaces get smoother with a stronger F0 so the lamps leave their streak; kerbs lose their
## specular (as the light flat stand-ins do); paint keeps its own.
func set_night(night: float, rough: float, spec: float) -> void:
	for m: ShaderMaterial in materials.values():
		m.set_shader_parameter("night", night)
		m.set_shader_parameter("night_rough", rough)
		m.set_shader_parameter("night_spec", spec)


## Every frame: puts finished images on the materials. True when it did.
func poll() -> bool:
	if _task < 0 or not WorkerThreadPool.is_task_completed(_task):
		return false
	WorkerThreadPool.wait_for_task_completion(_task)
	_task = -1
	for u: String in _out:
		images[u] = ImageTexture.create_from_image(_out[u])
	_out.clear()
	for m: ShaderMaterial in materials.values():
		_apply(m)
	return true


## What the debug state reports.
func info() -> Dictionary:
	return {"materials": materials.keys(), "images": images.keys(), "pending": _task >= 0, "on": images_on, "style": _style != null}


func _apply(m: ShaderMaterial) -> void:
	var switches := {}
	for u: String in IMAGES:
		var sw: String = IMAGES[u][2]
		switches[sw] = bool(switches.get(sw, true)) and images.has(u)
		if images.has(u):
			m.set_shader_parameter(u, images[u])
	for sw: String in switches:
		m.set_shader_parameter(sw, 1.0 if images_on and switches[sw] else 0.0)


func _noise_texture() -> Texture2D:
	if _noise != null:
		return _noise
	var rng := RandomNumberGenerator.new()
	rng.seed = 20261115
	var bytes := PackedByteArray()
	bytes.resize(256 * 256)
	for i in bytes.size():
		bytes[i] = rng.randi() & 255
	var img := Image.create_from_data(256, 256, false, Image.FORMAT_L8, bytes)
	img.generate_mipmaps()
	_noise = ImageTexture.create_from_image(img)
	return _noise


## The style grid as a texture (RGBA8, one texel a cell) and its place in world metres: the bake frame grid moved by
## the world frame offset of the tile index (game/geo/world_frame.gd).
func _load_style() -> void:
	var grid := load_grid()
	if grid.is_empty():
		return
	_style = ImageTexture.create_from_image(Image.create_from_data(int(grid.w), int(grid.h), false, Image.FORMAT_RGBA8, grid.rgba))
	_rect = grid.rect
	_cells = Vector2(int(grid.w), int(grid.h))
	_walls = grid.walls


static var _grid := {}


## The style grid of game/data/road_style.json and its binary (P2-469: the whole map, written by
## tools/bake/areas/write_roadstyle.mjs), read once: {w, h, rgba: PackedByteArray, pave: PackedByteArray (the footway
## paver a cell: 0 grey, 1 red, 2 tiles, 3 worn), rect: Vector4(world x0, z0, cell m, 1), walls: PackedVector4Array}, or
## {} when the files are missing or do not match. The world frame offset comes from the tile index.
static func load_grid() -> Dictionary:
	if not _grid.is_empty() or not FileAccess.file_exists(STYLE_FILE):
		return _grid
	var j: Variant = JSON.parse_string(FileAccess.get_file_as_string(STYLE_FILE))
	if not (j is Dictionary):
		return _grid
	var g: Dictionary = j
	var w := int(g.get("w", 0))
	var h := int(g.get("h", 0))
	var bytes := PackedByteArray()
	if g.has("file"):
		bytes = FileAccess.get_file_as_bytes(STYLE_FILE.get_base_dir().path_join(str(g.file)))
	else:
		bytes = Marshalls.base64_to_raw(str(g.get("rgba", "")))
	if w <= 0 or h <= 0 or bytes.size() < w * h * 4:
		push_warning("road_look: %s does not match its size" % STYLE_FILE)
		return _grid
	var off := Vector2.ZERO
	for f: String in TILE_INDEXES:
		if not FileAccess.file_exists(f):
			continue
		var idx: Variant = JSON.parse_string(FileAccess.get_file_as_string(f))
		if idx is Dictionary and (idx as Dictionary).get("offset") is Array and (idx.offset as Array).size() == 2:
			off = Vector2(float(idx.offset[0]), float(idx.offset[1]))
			break
	var pave := PackedByteArray()
	if bytes.size() >= w * h * 5:
		pave = bytes.slice(w * h * 4, w * h * 5)
	# the medians built as a wall (P2-159): boxes in world metres, the bake frame moved by the same offset
	var walls := PackedVector4Array()
	var wl: Variant = g.get("walls", [])
	if wl is Array:
		for b: Variant in wl:
			if b is Array and (b as Array).size() == 4 and walls.size() < 4:
				walls.append(Vector4(float(b[0]) + off.x, float(b[1]) + off.y, float(b[2]) + off.x, float(b[3]) + off.y))
	_grid = {"w": w, "h": h, "rgba": bytes.slice(0, w * h * 4), "pave": pave, "walls": walls,
		"rect": Vector4(float(g.x0) + off.x, float(g.z0) + off.y, float(g.cell_m), 1.0)}
	return _grid


## The footway paver grid as a texture (R8, one texel a cell; P2-469) and its world rect (x0, z0, width m, height m) for
## the footway outside the plots cover image (plot_dress.gd ground_materials), or [] without one.
static func footway_grid() -> Array:
	var g := load_grid()
	if g.is_empty() or (g.pave as PackedByteArray).is_empty():
		return []
	var tex := ImageTexture.create_from_image(Image.create_from_data(int(g.w), int(g.h), false, Image.FORMAT_R8, g.pave))
	var r: Vector4 = g.rect
	return [tex, Vector4(r.x, r.y, int(g.w) * r.z, int(g.h) * r.z)]
