## The screen parts of the grey drivable test (P2-200, --grey; made by world_stream.gd _setup_grey): the key help in
## the bottom left corner and the map key (N): the design map of the whole frame (game/ui/maps/grey_map.png, the road
## map roads_final_overview.png) with the player's position and heading on it, and the fly camera's while flying.
## Keys (InputMap actions, remappable): N `grey_map` opens and closes the map; B `grey_buildings` shows or hides the
## pilot's own baked buildings (hidden at the start: the grey test is about roads and terrain). In the group "hud", so
## the debug hook hud(false) hides it for clean shots. Hook: state().grey (docs/GAME_HOOKS.md), keys through fly('key').
extends CanvasLayer

const GreyMap := preload("res://ui/grey_map.gd")

const BG := Color(0.08, 0.09, 0.1, 0.72)
const INK := Color("#fbf7ea")
const DIM := Color(0.98, 0.97, 0.92, 0.7)
const PLAYER := Color(0.93, 0.33, 0.12)
const FLY := Color(0.12, 0.45, 0.9)
## The map fills this share of the screen height.
const MAP_SHARE := 0.94

## The world (world_stream.gd) that owns the buildings and answers the player.
var world: Node = null
var cal := {}
var map_open := false
## {u, v} image pixels of the player marker and its world point, the last time the map drew.
var marker := {}
var fly_marker := {}
var _k := 1.0
var _keys_panel: PanelContainer
var _keys: Label
var _map: Control
var _image: TextureRect
var _pin: Control
var _fly_pin: Control
var _tex: Texture2D = null


func setup(w: Node) -> void:
	world = w
	cal = GreyMap.load_cal()


func _ready() -> void:
	# over fly mode's readout (90): the open map covers the screen
	layer = 95
	add_to_group("hud")
	process_mode = Node.PROCESS_MODE_ALWAYS
	_keys_panel = _panel()
	add_child(_keys_panel)
	_keys = Label.new()
	_keys.add_theme_color_override("font_color", DIM)
	_keys.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_keys_panel.add_child(_keys)
	_map = Control.new()
	_map.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_map.visible = false
	add_child(_map)
	var shade := ColorRect.new()
	shade.color = Color(0.05, 0.05, 0.06, 0.82)
	shade.mouse_filter = Control.MOUSE_FILTER_IGNORE
	shade.set_anchors_preset(Control.PRESET_FULL_RECT)
	_map.add_child(shade)
	_image = TextureRect.new()
	_image.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	_image.stretch_mode = TextureRect.STRETCH_SCALE
	_image.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	_image.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_map.add_child(_image)
	_fly_pin = _arrow(FLY)
	_map.add_child(_fly_pin)
	_pin = _arrow(PLAYER)
	_map.add_child(_pin)
	# the key help draws over the open map
	move_child(_keys_panel, -1)
	get_viewport().size_changed.connect(_layout)
	_layout()


## The key help line. Pure, unit tested.
static func keys_text(buildings_shown: bool, map_shown: bool, flying: bool) -> String:
	var b := "B buildings: %s" % ("shown" if buildings_shown else "hidden")
	var m := "N map: %s" % ("open (orange: you, blue: the fly camera)" if map_shown else "closed")
	if flying:
		return "Grey test   %s   %s   F8 drive   M places   T top view" % [b, m]
	return "Grey test   %s   %s   F8 fly (then M places, T top view)" % [b, m]


func _process(_delta: float) -> void:
	if world == null or not is_instance_valid(world):
		return
	if _just("grey_buildings"):
		world.grey_set_buildings(not world.grey_buildings_shown())
	if _just("grey_map"):
		set_map(not map_open)
	var fly := get_node_or_null("/root/FlyMode")
	var flying: bool = fly != null and bool(fly.on)
	_keys.text = keys_text(world.grey_buildings_shown(), map_open, flying)
	_keys_panel.reset_size()
	var size := get_viewport().get_visible_rect().size
	_keys_panel.position = Vector2(20 * _k, size.y - _keys_panel.size.y - 20 * _k)
	if map_open:
		_update_markers(fly if flying else null)


func _just(action: String) -> bool:
	return InputMap.has_action(action) and Input.is_action_just_pressed(action)


func set_map(on: bool) -> void:
	if on and _tex == null and not cal.is_empty():
		_tex = _load_texture(str(cal.image))
		_image.texture = _tex
	map_open = on and _tex != null
	_map.visible = map_open
	_layout()
	if map_open:
		var fly := get_node_or_null("/root/FlyMode")
		_update_markers(fly if fly != null and bool(fly.on) else null)


## The imported texture (mipmapped, game/ui/maps/grey_map.png.import), else the file read as an image.
static func _load_texture(path: String) -> Texture2D:
	if ResourceLoader.exists(path):
		return load(path) as Texture2D
	var img := Image.load_from_file(ProjectSettings.globalize_path(path))
	if img == null or img.is_empty():
		return null
	img.generate_mipmaps()
	return ImageTexture.create_from_image(img)


## The player's world point and compass heading (0 north, clockwise): {x, z, heading}, {} with no player.
static func player_pose(p: Node3D) -> Dictionary:
	if p == null:
		return {}
	var at := p.global_position
	if p.has_method("foot_position"):
		at = p.foot_position()
	var h := NAN
	if "heading" in p:
		h = float(p.heading)
	elif "motor" in p and p.motor != null and "heading" in p.motor:
		h = float(p.motor.heading)
	if is_nan(h):
		var f := -p.global_transform.basis.z
		h = atan2(f.x, -f.z)
	return {"x": at.x, "z": at.z, "heading": h}


func _update_markers(fly: Node) -> void:
	var p := get_tree().get_first_node_in_group("player") as Node3D
	marker = _place_pin(_pin, player_pose(p))
	fly_marker = {}
	_fly_pin.visible = false
	if fly != null and fly.camera != null and is_instance_valid(fly.camera):
		var c: Vector3 = fly.camera.position
		fly_marker = _place_pin(_fly_pin, {"x": c.x, "z": c.z, "heading": float(fly.camera.yaw)})


## Puts a pin on the map: {u, v (image pixels), x, z, heading, screen: [x, y]}, {} (pin hidden) with no pose.
func _place_pin(pin: Control, pose: Dictionary) -> Dictionary:
	if pose.is_empty() or cal.is_empty():
		pin.visible = false
		return {}
	var px := GreyMap.world_to_px(cal, float(pose.x), float(pose.z))
	var s := _image.size.x / float(cal.width)
	var at := _image.position + px * s
	pin.visible = true
	pin.position = at
	pin.rotation = GreyMap.marker_rotation(float(pose.heading))
	return {"u": px.x, "v": px.y, "x": pose.x, "z": pose.z, "heading": pose.heading, "screen": [at.x, at.y]}


## An arrow pointing up (north) with its tip ahead of its origin, drawn round (0, 0).
func _arrow(col: Color) -> Control:
	var c := Control.new()
	c.mouse_filter = Control.MOUSE_FILTER_IGNORE
	c.visible = false
	c.draw.connect(func() -> void:
		var r := 11.0 * _k
		var pts := PackedVector2Array([Vector2(0, -r * 1.5), Vector2(r, r), Vector2(0, r * 0.45), Vector2(-r, r)])
		c.draw_circle(Vector2.ZERO, r * 1.9, Color(1, 1, 1, 0.85))
		c.draw_colored_polygon(pts, col)
		c.draw_polyline(PackedVector2Array([pts[0], pts[1], pts[2], pts[3], pts[0]]), Color(0.1, 0.1, 0.1), 1.5 * _k))
	return c


func _layout() -> void:
	var size := get_viewport().get_visible_rect().size
	_k = maxf(0.6, size.y / 720.0)
	_keys.add_theme_font_size_override("font_size", int(12 * _k))
	_map.position = Vector2.ZERO
	_map.size = size
	if not cal.is_empty():
		var h := size.y * MAP_SHARE
		var w := h * float(cal.width) / float(cal.height)
		if w > size.x * 0.98:
			w = size.x * 0.98
			h = w * float(cal.height) / float(cal.width)
		_image.size = Vector2(w, h)
		_image.position = (size - _image.size) * 0.5
	for pin: Control in [_pin, _fly_pin]:
		pin.queue_redraw()


func _panel() -> PanelContainer:
	var p := PanelContainer.new()
	var st := StyleBoxFlat.new()
	st.bg_color = BG
	st.set_corner_radius_all(8)
	st.content_margin_left = 12
	st.content_margin_right = 12
	st.content_margin_top = 6
	st.content_margin_bottom = 6
	p.add_theme_stylebox_override("panel", st)
	p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return p


## What state().grey reports about the screen parts.
func info() -> Dictionary:
	return {"mapOpen": map_open, "marker": marker, "flyMarker": fly_marker, "keys": _keys.text if _keys != null else "",
		"mapRect": [_image.position.x, _image.position.y, _image.size.x, _image.size.y] if _image != null else [],
		"mapImage": [int(cal.get("width", 0)), int(cal.get("height", 0))], "calibrated": not cal.is_empty()}
