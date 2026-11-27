## The ground class grid of the whole map (P2-471): game/data/ground_class.json and its binary, written by
## tools/bake/areas/write_groundclass.mjs from the district zone map. One byte a 10 m cell: what the open ground is
## made of outside the pilot's plots cover image (0 built: dusty earth and broken paving, 1 lawn, 2 the Ridge floor,
## 3 river sand and silt, 4 dry grass, 5 airside grass, 6 the apron). Read once; the texture is shared by the ground
## shader (ground_cover.gdshader) and the far rings (far_lod.gdshader) through ground_class.gdshaderinc.
extends RefCounted

const FILE := "res://data/ground_class.json"
## The index whose world frame offset places the grid (as road_look.gd).
const TILE_INDEXES := ["res://world/tiles_city/index.json", "res://world/tiles/index.json"]
const CLASSES := ["built", "lawn", "ridge", "sand", "dry_grass", "airside", "apron"]

static var _grid := {}
static var _tex: Texture2D = null
## The pilot's plots cover image rect (x0, z0, width m, height m; plot_dress.gd ground_materials sets it): inside it the
## cover image is the ground, so the far rings keep their baked ground colour there. Zero size: none.
static var cover_rect := Vector4.ZERO


## {w, h, bytes, rect: Vector4(world x0, z0, width m, height m), cell_m} or {} when the files are missing or wrong.
static func load_grid() -> Dictionary:
	if not _grid.is_empty() or not FileAccess.file_exists(FILE):
		return _grid
	var j: Variant = JSON.parse_string(FileAccess.get_file_as_string(FILE))
	if not (j is Dictionary):
		return _grid
	var g: Dictionary = j
	var w := int(g.get("w", 0))
	var h := int(g.get("h", 0))
	var bytes := FileAccess.get_file_as_bytes(FILE.get_base_dir().path_join(str(g.get("file", ""))))
	if w <= 0 or h <= 0 or bytes.size() != w * h:
		push_warning("ground_class: %s does not match its size (%d bytes for %d x %d)" % [FILE, bytes.size(), w, h])
		return _grid
	var off := Vector2.ZERO
	for f: String in TILE_INDEXES:
		if not FileAccess.file_exists(f):
			continue
		var idx: Variant = JSON.parse_string(FileAccess.get_file_as_string(f))
		if idx is Dictionary and (idx as Dictionary).get("offset") is Array and (idx.offset as Array).size() == 2:
			off = Vector2(float(idx.offset[0]), float(idx.offset[1]))
			break
	var c := float(g.cell_m)
	_grid = {"w": w, "h": h, "bytes": bytes, "cell_m": c, "rect": Vector4(float(g.x0) + off.x, float(g.z0) + off.y, w * c, h * c)}
	return _grid


## The class at a world point (x east, z south), -1 outside the grid or without one.
static func class_at(x: float, z: float) -> int:
	var g := load_grid()
	if g.is_empty():
		return -1
	var r: Vector4 = g.rect
	var i := int(floor((x - r.x) / float(g.cell_m)))
	var k := int(floor((z - r.y) / float(g.cell_m)))
	if i < 0 or k < 0 or i >= int(g.w) or k >= int(g.h):
		return -1
	return int((g.bytes as PackedByteArray)[k * int(g.w) + i])


## The grid as a texture (R8, one texel a cell, about 2.2 MB of video memory), made once.
static func texture() -> Texture2D:
	if _tex != null:
		return _tex
	# `--style-off=groundclass`: the one ground of before P2-471 (the cost and video memory A/B across sessions)
	var ga: Node = (Engine.get_main_loop() as SceneTree).root.get_node_or_null("GameArgs") if Engine.get_main_loop() is SceneTree else null
	if ga != null and "groundclass" in str(ga.get("style_off")).split(","):
		return null
	var g := load_grid()
	if g.is_empty():
		return null
	_tex = ImageTexture.create_from_image(Image.create_from_data(int(g.w), int(g.h), false, Image.FORMAT_R8, g.bytes))
	return _tex


## Puts the grid on a material of a shader that includes ground_class.gdshaderinc; false without a grid.
static func apply(m: ShaderMaterial) -> bool:
	var t := texture()
	if t == null:
		return false
	m.set_shader_parameter("gc_tex", t)
	m.set_shader_parameter("gc_rect", load_grid().rect)
	m.set_shader_parameter("gc_on", true)
	m.set_shader_parameter("gc_keep", cover_rect)
	return true
