## The minimap (P2-1068, GAMEPLAY_TRACK.md GP-5 and section 5.2; HUD.md "Minimap"): fills the HUD's minimap slot
## (hud.gd) bottom left, a rounded rectangle about 1.7 to 1.
##   panel   (P2-1119, the owner's GTA VI minimap image) a frosted see-through glass: the screen behind blurred
##           (minimap_glass.gdshader) under a tint at the game hour (the look kit's light grey by day, GLASS_NIGHT's
##           slate navy by night, eased through dawn and dusk with hud_style.gd day_amount); a thin light edge, corners
##           18 px at 1080p; soft wide roads (minimap_roads.gdshader). The player arrow is white in a small dark disc at
##           75 percent of the height; the north disc (filled dark, white N) rides just inside the edge at the north
##           bearing; the distance to the goal is small white text with the kit's soft dark halo, always at the left.
##   roads   the lane pieces of the loaded tiles (the lanes system of the streamed city, read only), one 2D mesh in
##           world plan metres, built again when the player has moved a fifth of the radius or the zoom changed
##   frame   heading up in a vehicle, north up on foot (owner Q3 A); the zoom radius grows with speed (80 m on foot,
##           320 m at 120 km/h; game/data/hud.json)
##   route   the GPS route left (game/ui/gps.gd): marigold to an objective, white to a player waypoint
##   blip    the target, clamped to the edge when off the map; the player arrow in the middle
##   readout the distance left along the route, on the top edge (plus the straight line from its end to the target
##           while the target is past the loaded city: gps.gd interim)
## givers  (P2-1073) the talk givers of the playing lead (autoload Givers markers()): a marigold square with the
##           lead's letter, drawn only inside the map
## custom  (P2-1102) the player's named markers (`custom`, filled by the map screen: {id: {at, colour, name}}): a
##           small flag, clamped to the edge when off the map
## hints   (P2-1076) the running objective's route hints (autoload Missions route_hints(): M01's gali and main road):
##           a small hollow marigold ring with its short name, clamped to the edge when off the map
## Visibility Dynamic, On or Off (hud.json; minimap_model.gd). Hooks left for later: the search tint (tint()), police
## blips and the turn card (refine rows of the wanted HUD and the route guidance).
## The logic is minimap_model.gd; this view steps it on the sim clock through hud.gd.
extends Control

const Model := preload("res://ui/hud/minimap_model.gd")
const CONFIG := "res://data/hud.json"
const Words := preload("res://ui/hud/hud_words.gd")
const Style := preload("res://ui/hud/hud_style.gd")
const GLASS := preload("res://ui/hud/minimap_glass.gdshader")
const ROADS := preload("res://ui/hud/minimap_roads.gdshader")

## The thin light edge by day and by night.
const EDGE_DAY := Color(1.0, 1.0, 1.0, 0.34)
const EDGE_NIGHT := Color(0.86, 0.84, 1.0, 0.30)
## Each road class's grey (the panel's road tint, Model.road_tint, multiplies it): main roads and decks full, small
## roads and footways a soft step down.
const ROAD_MAIN := Color(1.0, 1.0, 1.0)
const ROAD_SMALL := Color(0.9, 0.9, 0.9)
const ROAD_FOOT := Color(0.8, 0.8, 0.8)
const ROAD_DECK := Color(1.0, 1.0, 1.0)
const OBJECTIVE := Color("#ffb224")
const WAYPOINT := Color(0.97, 0.97, 0.95)
const MAIN_CLS := ["motorway", "trunk", "primary", "secondary", "tertiary", "motorway_link", "trunk_link", "primary_link",
	"secondary_link", "tertiary_link"]
## Px: the narrowest road and the route line, the corner radius, the blip inset from the edge.
const MIN_ROAD_PX := 2.4
## Roads draw wider than their real width (a soft wide band as in the reference) with a soft fringe (px at 1080p).
const ROAD_WIDEN := 1.5
const ROAD_FRINGE_PX := 1.6
const ROUTE_PX := 4.0
const CORNER := 18.0
const BLIP_INSET := 10.0
## The player arrow's dark disc and the north disc (radius px at 1080p), the readout's size (px at 1080p).
const ARROW_DISC := 12.0
const NORTH_DISC := 10.0
const READOUT_PX := 18
## How much of the world's light the glass lets through at night (1 by day).
const NIGHT_WORLD := 0.85
## The glass at night (P2-1119, reader 2026-12-11): a darker slate navy with violet only as a hint and more see-through
## than the look kit's shared night tint (the phone card keeps the kit's); by day the kit's tint. The frost takes more
## colour out of the world at night (lit warm ground reads grey under the navy) and a slight top to bottom gradient.
const GLASS_NIGHT := Color(0.17, 0.165, 0.25, 0.56)
const FROST := Vector2(0.75, 0.45)
const GRADIENT := Vector2(0.22, 0.06)
## The dark of the discs.
const DISC := Color(0.06, 0.06, 0.08, 0.97)
const DISC_RIM := Color(1, 1, 1, 0.3)

var model := Model.new()
## What the model wants now (the HUD's motion fades the slot in and out on it, P2-1099).
var wants := false
var config_errors: Array[String] = []
var k := 1.0
## The readings of the last frame.
var in_vehicle := false
var heading := 0.0
var up := 0.0
var scale_px := 1.0
var player_plan := Vector2.ZERO
var target_kind := ""
var target_plan := Vector2.INF
var blip := {}
var left_m := -1.0
var route_px := PackedVector2Array()
var pieces_drawn := 0
var builds := 0
var build_ms := 0.0
## The giver markers drawn this frame: [{id, pos: [x, y] map px}].
var giver_px: Array = []
## The readout pill's overlap with the blip (px of area; 0 wanted, R-063).
var readout_overlap := 0.0
## Hook for the map screen (P2-1102): custom markers {id: {at: Vector2 world plan, colour: Color, name}}.
var custom: Dictionary = {}
## The custom markers drawn this frame: [{id, pos: [x, y] map px, clamped}].
var custom_px: Array = []
## The route hints drawn now (P2-1076): [{key, pos, clamped}].
var hint_px: Array = []
## Hook for the wanted HUD: a tint over the map during a police search (Color(0, 0, 0, 0) for none).
var tint := Color(0, 0, 0, 0)
## The frosted panel this frame (P2-1119): the game hour, the day amount, the glass tint (a = the panel's alpha), the
## arrow's place and the north disc's place (map px).
var hour := 15.0
var day := 1.0
var glass := Style.TINT_DAY
var arrow_px := Vector2.ZERO
var north_px := Vector2.ZERO
var north_bearing := 0.0

var _glass: ColorRect
var _frame: Panel
var _edge: StyleBoxFlat
var _world: Node2D
var _roads: MeshInstance2D
var _route: Line2D
var _over: Overlay
var _top: Top
var _readout: Label
var _readout_label: Label
var _readout_k := -1.0
var _built_at := Vector2.INF
var _built_radius := 0.0
var _built_tiles := -1
var _route_sig := ""


## The arrow and the blip, in map px (not turned with the map).
class Overlay extends Control:
	var arrow_at := Vector2.ZERO
	var arrow_rot := 0.0
	var arrow_r := 8.0
	var blip_at := Vector2.INF
	var blip_col := Color.WHITE
	var blip_r := 6.0
	var blip_kind := ""
	var arrow_disc := 12.0
	var tint := Color(0, 0, 0, 0)
	var givers := PackedVector2Array()
	var giver_letter := ""
	var flags: Array = []
	## [[pos, text]] route hints (P2-1076).
	var hints: Array = []

	func _draw() -> void:
		if tint.a > 0.0:
			draw_rect(Rect2(Vector2.ZERO, size), tint)
		for hn: Array in hints:
			var c: Vector2 = hn[0]
			draw_arc(c, blip_r * 1.1, 0.0, TAU, 20, Color(0, 0, 0, 0.6), 4.0)
			draw_arc(c, blip_r * 1.1, 0.0, TAU, 20, Color("#ffb224"), 2.0)
			var hf := ThemeDB.fallback_font
			var hs := int(blip_r * 1.7)
			draw_string_outline(hf, c + Vector2(blip_r * 1.6, hs * 0.36), str(hn[1]), HORIZONTAL_ALIGNMENT_LEFT, -1, hs, 3, Color(0, 0, 0, 0.7))
			draw_string(hf, c + Vector2(blip_r * 1.6, hs * 0.36), str(hn[1]), HORIZONTAL_ALIGNMENT_LEFT, -1, hs, Color(0.97, 0.97, 0.95))
		for g in givers:
			var h := blip_r * 1.25
			draw_rect(Rect2(g - Vector2(h + 1.5, h + 1.5), Vector2(h + 1.5, h + 1.5) * 2.0), Color(0, 0, 0, 0.65))
			draw_rect(Rect2(g - Vector2(h, h), Vector2(h, h) * 2.0), Color("#ffb224"))
			var f := ThemeDB.fallback_font
			var fs := int(h * 1.6)
			var w := f.get_string_size(giver_letter, HORIZONTAL_ALIGNMENT_LEFT, -1, fs)
			draw_string(f, g + Vector2(-w.x * 0.5, fs * 0.36), giver_letter, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, Color(0.08, 0.08, 0.08))
		for fl: Array in flags:
			var q: Vector2 = fl[0]
			var top := q + Vector2(0, -blip_r * 2.2)
			var pen := PackedVector2Array([top, top + Vector2(blip_r * 1.4, blip_r * 0.55), top + Vector2(0, blip_r * 1.1)])
			draw_line(q, top, Color(0, 0, 0, 0.7), 3.5)
			draw_line(q, top, fl[1], 2.0)
			draw_colored_polygon(pen, fl[1])
			draw_circle(q, blip_r * 0.45, fl[1])
		if blip_at.x < INF:
			draw_circle(blip_at, blip_r + 2.0, Color(0, 0, 0, 0.6))
			if blip_kind == "waypoint":
				var r := blip_r * 1.2
				draw_colored_polygon(PackedVector2Array([blip_at + Vector2(0, -r), blip_at + Vector2(r, 0), blip_at + Vector2(0, r),
					blip_at + Vector2(-r, 0)]), blip_col)
			else:
				draw_circle(blip_at, blip_r, blip_col)
		# P2-1119: the white arrow in a small dark disc with a thin light rim
		draw_circle(arrow_at, arrow_disc + 1.0, DISC_RIM)
		draw_circle(arrow_at, arrow_disc, DISC)
		var f := Vector2(0, -1).rotated(arrow_rot)
		var rt := Vector2(-f.y, f.x)
		var r2 := arrow_r
		var pts := PackedVector2Array([arrow_at + f * r2 * 0.95, arrow_at - f * r2 * 0.7 + rt * r2 * 0.72, arrow_at - f * r2 * 0.3,
			arrow_at - f * r2 * 0.7 - rt * r2 * 0.72])
		draw_colored_polygon(pts, Style.TEXT)


## The north disc riding the panel's edge (not clipped by the frame).
class Top extends Control:
	var n_at := Vector2.INF
	var n_r := 10.0
	var font: Font

	func _draw() -> void:
		if n_at.x >= INF:
			return
		draw_circle(n_at, n_r + 1.0, DISC_RIM)
		draw_circle(n_at, n_r, DISC)
		var f := font if font != null else ThemeDB.fallback_font
		var fs := int(round(n_r * 1.35))
		var w := f.get_string_size("N", HORIZONTAL_ALIGNMENT_LEFT, -1, fs)
		draw_string(f, n_at + Vector2(-w.x * 0.5, fs * 0.36), "N", HORIZONTAL_ALIGNMENT_LEFT, -1, fs, Style.TEXT)


func _init() -> void:
	name = "Minimap"
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	config_errors = model.load_config(_read_config())
	if not config_errors.is_empty():
		push_warning("minimap: %s; using the defaults" % ", ".join(config_errors))


static func _read_config() -> Dictionary:
	if not FileAccess.file_exists(CONFIG):
		return {}
	var d: Variant = JSON.parse_string(FileAccess.get_file_as_string(CONFIG))
	return d if d is Dictionary else {}


func _ready() -> void:
	# the frosted glass first, outside the clip parent (a screen read inside a canvas group sees only the group)
	_glass = ColorRect.new()
	_glass.name = "Glass"
	_glass.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var gm := ShaderMaterial.new()
	gm.shader = GLASS
	_glass.material = gm
	add_child(_glass)
	# the frame only clips the map to the rounded rectangle (its own shape is not drawn)
	_frame = Panel.new()
	_frame.name = "Frame"
	_frame.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_frame.clip_children = CanvasItem.CLIP_CHILDREN_ONLY
	var st := StyleBoxFlat.new()
	st.bg_color = Color.WHITE
	st.set_corner_radius_all(int(CORNER))
	st.anti_aliasing = true
	_frame.add_theme_stylebox_override("panel", st)
	add_child(_frame)
	_world = Node2D.new()
	_world.name = "World"
	_frame.add_child(_world)
	_roads = MeshInstance2D.new()
	_roads.name = "Roads"
	var rm := ShaderMaterial.new()
	rm.shader = ROADS
	_roads.material = rm
	_world.add_child(_roads)
	_route = Line2D.new()
	_route.name = "Route"
	_route.joint_mode = Line2D.LINE_JOINT_ROUND
	_route.begin_cap_mode = Line2D.LINE_CAP_ROUND
	_route.end_cap_mode = Line2D.LINE_CAP_ROUND
	_world.add_child(_route)
	_over = Overlay.new()
	_over.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_frame.add_child(_over)
	var edge := Panel.new()
	edge.name = "Edge"
	edge.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_edge = StyleBoxFlat.new()
	_edge.draw_center = false
	_edge.border_color = EDGE_DAY
	_edge.set_border_width_all(1)
	_edge.set_corner_radius_all(int(CORNER))
	_edge.anti_aliasing = true
	edge.add_theme_stylebox_override("panel", _edge)
	edge.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(edge)
	_top = Top.new()
	_top.name = "North"
	_top.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_top.font = Style.font("caption", 800)
	add_child(_top)
	# the distance: small white text, no panel (the look kit's readout style)
	_readout = Label.new()
	_readout.name = "Readout"
	_readout.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_readout_label = _readout
	add_child(_readout)


func step(dt: float) -> void:
	model.step(dt)


## One frame: the readings (hud.gd passes the player, its mode and whether a mission runs), then the view.
## `keep`: the HUD's motion still draws the map (fading out), so it keeps drawing while the model no longer wants it.
func refresh(player: Node3D, mode: String, on_mission: bool, hurt: bool, scale_k: float, keep := false) -> void:
	k = scale_k
	var world := get_tree().get_first_node_in_group("world_stream")
	var gps: Node = _gps(world)
	in_vehicle = mode == "vehicle"
	var has_target: bool = gps != null and gps.target != Vector3.INF
	var kmh := absf(float(player.get("speed"))) * 3.6 if in_vehicle and "speed" in player else 0.0
	model.seen(in_vehicle, on_mission, has_target, hurt, kmh)
	wants = model.visible()
	visible = wants or keep
	if not visible:
		giver_px = []
		custom_px = []
		return
	var at: Vector3 = player.foot_position() if player.has_method("foot_position") else player.global_position
	player_plan = Vector2(at.x, at.z)
	heading = float(player.get("heading")) if "heading" in player else 0.0
	up = Model.up_angle(in_vehicle, heading)
	_frame.size = size
	_over.size = size
	_top.size = size
	_show_glass()
	scale_px = Model.px_per_m(size, model.radius)
	arrow_px = Model.arrow_point(size, model.arrow_at)
	var xf := Model.frame(player_plan, up, scale_px, arrow_px)
	_world.transform = xf
	# the north disc on the edge along the ray from the arrow toward world north
	var nd := Model.north_dir(xf)
	# just inside the edge, as in the reference (the disc's rim touches the border)
	var ni := NORTH_DISC * k + 2.0 * k
	north_px = Model.edge_point(arrow_px, nd, Rect2(Vector2.ZERO, size).grow(-ni), maxf(CORNER * k - ni, 0.0))
	north_bearing = Model.bearing_deg(north_px - arrow_px)
	_top.n_at = north_px
	_top.n_r = NORTH_DISC * k
	_top.queue_redraw()
	var lanes: RefCounted = world.get("lanes") if world != null and "lanes" in world else null
	if lanes != null:
		_build_roads(lanes)
	_over.blip_r = 6.0 * k
	_show_route(gps, xf)
	_show_givers(xf)
	_show_custom(xf)
	_show_hints(xf)
	_over.arrow_at = arrow_px
	_over.arrow_rot = 0.0 if in_vehicle else heading
	_over.arrow_r = 8.0 * k
	_over.arrow_disc = ARROW_DISC * k
	_over.blip_r = 6.0 * k
	_over.tint = tint
	_over.queue_redraw()


## The frosted glass at the game hour: the look kit's tint, the road tint and the edge eased with the day amount.
func _show_glass() -> void:
	var dc := get_node_or_null("/root/DayClock")
	hour = float(dc.get("hour")) if dc != null else 15.0
	day = Style.day_amount(hour)
	glass = GLASS_NIGHT.lerp(Style.TINT_DAY, day)
	_glass.size = size
	var gm := _glass.material as ShaderMaterial
	gm.set_shader_parameter("tint", Vector4(glass.r, glass.g, glass.b, glass.a))
	gm.set_shader_parameter("rect_px", size)
	gm.set_shader_parameter("corner_px", CORNER * k)
	gm.set_shader_parameter("blur_px", model.blur_px * k)
	gm.set_shader_parameter("world_gain", lerpf(NIGHT_WORLD, 1.0, day))
	gm.set_shader_parameter("frost", lerpf(FROST.x, FROST.y, day))
	gm.set_shader_parameter("gradient", lerpf(GRADIENT.x, GRADIENT.y, day))
	_roads.modulate = Model.road_tint(day)
	_edge.border_color = EDGE_NIGHT.lerp(EDGE_DAY, day)
	var cr := int(round(CORNER * k))
	if _edge.corner_radius_top_left != cr:
		_edge.set_corner_radius_all(cr)
		(_frame.get_theme_stylebox("panel") as StyleBoxFlat).set_corner_radius_all(cr)


static func _gps(world: Node) -> Node:
	var g: Variant = world.get("gps") if world != null and "gps" in world else null
	return g if g is Node and is_instance_valid(g) else null


## The roads near the player as one mesh in world plan metres (a quad a segment, a little longer to close the joints).
func _build_roads(lanes: RefCounted) -> void:
	var r := model.radius
	var tiles: int = (lanes.pieces as Dictionary).size()
	if _built_at.x < INF and player_plan.distance_to(_built_at) < r * 0.2 and absf(r - _built_radius) < _built_radius * 0.15 \
			and tiles == _built_tiles:
		return
	var t0 := Time.get_ticks_usec()
	_built_at = player_plan
	_built_radius = r
	_built_tiles = tiles
	# the arrow sits low (arrowAt), so the far top corner is about 2.3 radii away
	var reach := r * 2.6
	var px_m := maxf(0.001, Model.px_per_m(size, r))
	var min_w := MIN_ROAD_PX * k / px_m
	var fringe := ROAD_FRINGE_PX * k / px_m
	var verts := PackedVector2Array()
	var cols := PackedColorArray()
	var uvs := PackedVector2Array()
	var n := 0
	# smaller roads first, decks last, so the main roads and the flyovers draw on top
	var rows: Array = []
	for id: String in lanes.near(player_plan.x, player_plan.y, reach):
		var p: Dictionary = lanes.piece(id)
		if p.is_empty():
			continue
		rows.append(p)
	rows.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return _rank(a) < _rank(b))
	for p: Dictionary in rows:
		var pts: PackedVector3Array = p.pts
		var w := maxf(float(p.get("width", 3.2)) * ROAD_WIDEN, min_w)
		var half := w * 0.5 + fringe
		var solid := (w * 0.5) / half
		var col := _road_colour(p)
		for i in pts.size() - 1:
			var a := Vector2(pts[i].x, pts[i].z)
			var b := Vector2(pts[i + 1].x, pts[i + 1].z)
			var d := b - a
			var l := d.length()
			if l < 0.05:
				continue
			var f := d / l
			var s := Vector2(-f.y, f.x) * half
			a -= f * w * 0.5
			b += f * w * 0.5
			verts.append_array([a + s, b + s, b - s, a + s, b - s, a - s])
			uvs.append_array([Vector2(1, solid), Vector2(1, solid), Vector2(-1, solid), Vector2(1, solid), Vector2(-1, solid), Vector2(-1, solid)])
			for j in 6:
				cols.append(col)
		n += 1
	pieces_drawn = n
	builds += 1
	if verts.is_empty():
		_roads.mesh = null
	else:
		var arrays := []
		arrays.resize(Mesh.ARRAY_MAX)
		arrays[Mesh.ARRAY_VERTEX] = verts
		arrays[Mesh.ARRAY_COLOR] = cols
		arrays[Mesh.ARRAY_TEX_UV] = uvs
		var mesh := ArrayMesh.new()
		mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
		_roads.mesh = mesh
	build_ms = (Time.get_ticks_usec() - t0) / 1000.0


static func _rank(p: Dictionary) -> int:
	if int(p.get("layer", 0)) > 0:
		return 3
	var modes: Array = p.get("modes", [])
	if not ("car" in modes or "auto" in modes):
		return 0
	return 2 if str(p.get("cls", "")) in MAIN_CLS else 1


static func _road_colour(p: Dictionary) -> Color:
	match _rank(p):
		3:
			return ROAD_DECK
		2:
			return ROAD_MAIN
		1:
			return ROAD_SMALL
	return ROAD_FOOT


## The GPS route left from the player, the blip and the distance readout.
func _show_route(gps: Node, xf: Transform2D) -> void:
	var on: bool = gps != null and gps.target != Vector3.INF
	target_kind = str(gps.get("kind")) if on and "kind" in gps else ("objective" if on else "")
	var col := WAYPOINT if target_kind == "waypoint" else OBJECTIVE
	var pts3: PackedVector3Array = gps.route.get("points", PackedVector3Array()) if on and not (gps.route as Dictionary).is_empty() else PackedVector3Array()
	var plan := PackedVector2Array()
	for q in pts3:
		plan.append(Vector2(q.x, q.z))
	var left := Model.route_left(plan, player_plan)
	left_m = Model.length_of(left) if left.size() >= 2 else -1.0
	# a route toward a target past the loaded city (gps.gd interim): the rest is the straight line from its end
	if left_m >= 0.0 and bool(gps.route.get("interim", false)):
		var e: Vector3 = gps.route.end
		left_m += Vector2(gps.target.x - e.x, gps.target.z - e.z).length()
	var sig := "%d:%s:%s" % [pts3.size(), left[0] if left.size() > 0 else Vector2.ZERO, target_kind]
	if sig != _route_sig:
		_route_sig = sig
		_route.points = left
	_route.width = ROUTE_PX * k / maxf(0.001, scale_px)
	_route.default_color = col
	_route.visible = left.size() >= 2
	route_px = PackedVector2Array()
	for q in left:
		route_px.append(xf * q)
	target_plan = Vector2(gps.target.x, gps.target.z) if on else Vector2.INF
	if on:
		var c := Model.clamp_to_edge(xf * target_plan, Rect2(Vector2.ZERO, size), BLIP_INSET * k)
		blip = {"pos": c.pos, "clamped": c.clamped}
		_over.blip_at = c.pos
		_over.blip_col = col
		_over.blip_kind = target_kind
	else:
		blip = {}
		_over.blip_at = Vector2.INF
	_readout.visible = on and left_m >= 0.0
	readout_overlap = 0.0
	if _readout.visible:
		if _readout_k != k:
			_readout_k = k
			Style.apply(_readout, "readout", k)
			var ls := _readout.label_settings
			ls.font_size = int(round(READOUT_PX * k))
			# the kit's stronger soft dark halo (the caption's), so the white text holds on the light day glass
			ls.stacked_shadow_count = 0
			for layer: Array in Style.CAPTION_HALO:
				ls.add_stacked_shadow()
				var i := ls.stacked_shadow_count - 1
				ls.set_stacked_shadow_outline_size(i, maxi(1, int(round(float(layer[0]) * k))))
				ls.set_stacked_shadow_color(i, Color(0, 0, 0, float(layer[1])))
				ls.set_stacked_shadow_offset(i, Vector2(0.0, float(layer[2])) * k)
		_readout.text = Model.fmt_distance(left_m)
		_readout.size = Vector2.ZERO
		var rz := _readout.get_combined_minimum_size()
		_readout.size = rz
		# off the blip when it is clamped to the top edge (R-063) and off the north disc
		var bp: Vector2 = blip.pos if not blip.is_empty() else Vector2.INF
		_readout.position = Model.readout_at(size, rz, bp, _over.blip_r * 1.2 + 2.0, 12 * k, [[north_px, (NORTH_DISC + 2.0) * k]])
		readout_overlap = Model.readout_overlap(Rect2(_readout.position, rz), bp, _over.blip_r * 1.2 + 2.0)


## The talk givers of the playing lead inside the map (GP-10).
func _show_givers(xf: Transform2D) -> void:
	giver_px = []
	var pts := PackedVector2Array()
	var g := get_node_or_null("/root/Givers")
	var lead := ""
	if g != null:
		lead = str(g.get("lead"))
		var inner := Rect2(Vector2.ZERO, size).grow(-BLIP_INSET * k)
		for m: Dictionary in g.markers():
			var p: Vector2 = xf * (m.at as Vector2)
			if inner.has_point(p):
				pts.append(p)
				giver_px.append({"id": m.id, "pos": [snappedf(p.x, 0.1), snappedf(p.y, 0.1)]})
	_over.givers = pts
	_over.giver_letter = {"driver": "B", "cop": "M", "fixer": "D"}.get(lead, "?")


## The running objective's route hints (P2-1076), clamped to the edge when off the map.
func _show_hints(xf: Transform2D) -> void:
	hint_px = []
	var hints := []
	var ms := get_node_or_null("/root/Missions")
	if ms != null and ms.has_method("route_hints"):
		for h: Dictionary in ms.route_hints():
			var e := Model.clamp_to_edge(xf * (h.at as Vector2), Rect2(Vector2.ZERO, size), BLIP_INSET * k)
			hints.append([e.pos, Words.word(str(h.key))])
			hint_px.append({"key": h.key, "pos": [snappedf(e.pos.x, 0.1), snappedf(e.pos.y, 0.1)], "clamped": e.clamped})
	_over.hints = hints


## The player's custom markers (P2-1102), clamped to the edge when off the map.
func _show_custom(xf: Transform2D) -> void:
	custom_px = []
	var flags := []
	for id: String in custom:
		var c: Variant = custom[id]
		if not (c is Dictionary) or not (c.get("at") is Vector2):
			continue
		var e := Model.clamp_to_edge(xf * (c.at as Vector2), Rect2(Vector2.ZERO, size), BLIP_INSET * k)
		flags.append([e.pos, c.get("colour", WAYPOINT)])
		custom_px.append({"id": id, "name": str(c.get("name", "")), "pos": [snappedf(e.pos.x, 0.1), snappedf(e.pos.y, 0.1)], "clamped": e.clamped})
	_over.flags = flags


## The element hud('info') reads: {visible, text (the readout), value, rect}; value carries the frame and the route.
func info(text_px: Callable) -> Dictionary:
	var r := get_global_rect()
	var xf := _world.transform if _world != null else Transform2D.IDENTITY
	var shown := is_visible_in_tree()
	# the drawn route line in map px, its first 300 m
	var head := []
	var run := 0.0
	for i in route_px.size():
		if i > 0:
			run += route_px[i].distance_to(route_px[i - 1])
		head.append([snappedf(route_px[i].x, 0.01), snappedf(route_px[i].y, 0.01)])
		if run > 300.0 * scale_px:
			break
	return {"visible": shown, "text": _readout_label.text if _readout != null and _readout.visible else "",
		"rect": [snappedf(r.position.x, 0.1), snappedf(r.position.y, 0.1), snappedf(r.size.x, 0.1), snappedf(r.size.y, 0.1)],
		"value": {
			"setting": model.visibility, "why": model.why, "calmS": snappedf(model.calm_t, 0.01), "peekS": snappedf(model.peek_left, 0.01),
			"inVehicle": in_vehicle, "headingDeg": snappedf(rad_to_deg(heading), 0.01),
			"upDeg": snappedf(rad_to_deg(Model.up_of(xf)), 0.01) if xf.determinant() != 0.0 else null,
			"radiusM": snappedf(model.radius, 0.1), "radiusGoalM": snappedf(model.radius_goal, 0.1),
			"radiusAt120": snappedf(model.radius_for(120.0), 0.1), "pxPerM": snappedf(scale_px, 0.0001),
			"centre": [arrow_px.x, arrow_px.y], "size": [size.x, size.y],
			"glass": {"hour": snappedf(hour, 0.0001), "day": snappedf(day, 0.0001), "rgba": [snappedf(glass.r, 0.0001), snappedf(glass.g, 0.0001),
				snappedf(glass.b, 0.0001), snappedf(glass.a, 0.0001)], "luminance": snappedf(Style.luminance(glass), 0.0001),
				"alpha": snappedf(glass.a, 0.0001), "blurPx": snappedf(model.blur_px * k, 0.01), "cornerPx": snappedf(CORNER * k, 0.01),
				"road": _roads.modulate.to_html(false) if _roads != null else null},
			"arrow": {"pos": [snappedf(arrow_px.x, 0.1), snappedf(arrow_px.y, 0.1)], "at": snappedf(arrow_px.y / maxf(size.y, 1.0), 0.001),
				"discR": snappedf(ARROW_DISC * k, 0.01)},
			"north": {"pos": [snappedf(north_px.x, 0.1), snappedf(north_px.y, 0.1)], "bearingDeg": snappedf(north_bearing, 0.01),
				"discR": snappedf(NORTH_DISC * k, 0.01)},
			"roads": pieces_drawn, "builds": builds, "buildMs": snappedf(build_ms, 0.01),
			"target": target_kind, "leftM": snappedf(left_m, 0.1) if left_m >= 0.0 else null,
			"readoutPx": text_px.call(_readout_label) if _readout != null and _readout.visible else null,
			"routeColour": _route.default_color.to_html(false) if _route != null and _route.visible else null,
			"blip": {"pos": [snappedf(blip.pos.x, 0.1), snappedf(blip.pos.y, 0.1)], "clamped": blip.clamped} if not blip.is_empty() else null,
			"route": head, "configErrors": config_errors, "givers": giver_px, "custom": custom_px, "hints": hint_px,
			"readoutRect": _rect_of(_readout) if _readout != null and _readout.visible else null, "readoutOverlap": snappedf(readout_overlap, 0.01),
		}}


static func _rect_of(c: Control) -> Array:
	var r := c.get_global_rect()
	return [snappedf(r.position.x, 0.1), snappedf(r.position.y, 0.1), snappedf(r.size.x, 0.1), snappedf(r.size.y, 0.1)]
