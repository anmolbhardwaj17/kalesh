## The streamed city's road surfaces in look B (P2-035): one ShaderMaterial of game/render/shaders/road_b.gdshader per
## tile material of the road (road, parking, gore, joint, marking, kerb, median and planter: P2-104), in place of the flat stand-in colours. Holds
## the owner's images (loaded on a worker after boot; the procedural surface shows until then, or when an id has no
## file, or with --style-off=roadimages: the A/B of REALITY_MATCH.md) and the area style grid
## (game/data/road_style.json, written by tools/bake/areas/write_roadstyle.mjs). Made by stylised_b.gd; `poll` every
## frame from the style's poll.
extends RefCounted

const SHADER := preload("res://render/shaders/road_b.gdshader")
const AssetImages := preload("res://core/asset_images.gd")
const STYLE_FILE := "res://data/road_style.json"
const TILE_INDEX := "res://world/tiles/index.json"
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
	if not FileAccess.file_exists(STYLE_FILE):
		return
	var j: Variant = JSON.parse_string(FileAccess.get_file_as_string(STYLE_FILE))
	if not (j is Dictionary):
		return
	var g: Dictionary = j
	var bytes := Marshalls.base64_to_raw(str(g.get("rgba", "")))
	var w := int(g.get("w", 0))
	var h := int(g.get("h", 0))
	if w <= 0 or h <= 0 or bytes.size() != w * h * 4:
		push_warning("road_look: %s does not match its size" % STYLE_FILE)
		return
	var off := Vector2.ZERO
	if FileAccess.file_exists(TILE_INDEX):
		var idx: Variant = JSON.parse_string(FileAccess.get_file_as_string(TILE_INDEX))
		if idx is Dictionary and (idx as Dictionary).get("offset") is Array and (idx.offset as Array).size() == 2:
			off = Vector2(float(idx.offset[0]), float(idx.offset[1]))
	_style = ImageTexture.create_from_image(Image.create_from_data(w, h, false, Image.FORMAT_RGBA8, bytes))
	_rect = Vector4(float(g.x0) + off.x, float(g.z0) + off.y, float(g.cell_m), 1.0)
	_cells = Vector2(w, h)
	# the medians built as a wall (P2-159): boxes in world metres, the bake frame moved by the same offset
	_walls = PackedVector4Array()
	var walls: Variant = g.get("walls", [])
	if walls is Array:
		for b: Variant in walls:
			if b is Array and (b as Array).size() == 4 and _walls.size() < 4:
				_walls.append(Vector4(float(b[0]) + off.x, float(b[1]) + off.y, float(b[2]) + off.x, float(b[3]) + off.y))
