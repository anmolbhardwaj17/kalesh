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
##   route   the GPS route left (game/ui/gps.gd): marigold to an objective, white to a player waypoint; (P2-1120, the
##           owner's GTA VI image) a thick line (an 8 px core with a soft glow to 22 px at 1080p and a thin dark edge
##           by day, minimap_route.gdshader) that fades out over the last stretch near the player arrow (alpha 0 within
##           14 px, full from 74 px; minimap_model.gd route_alpha); dashes from its end to the dot when it ends short
##           of the goal (gps.gd interim)
##   blip    the target: a filled dot in the route colour, on the panel's rounded edge (where the ray from the arrow
##           crosses it) when off the map, drawn over the edge (not clipped); the player arrow low in the middle;
##           (P2-1159) a target actor the mission marker follows (no GPS target): the blip on it, the straight distance
##   marks   (P2-1120) the givers, custom markers and route stops as the kit's icons (hud_style.gd ICONS), pushed off
##           the distance text, the north disc and the arrow disc by the least move (minimap_model.gd settle)
##   readout the distance left along the route, on the top edge (plus the straight line from its end to the target
##           while the target is past the loaded city: gps.gd interim)
## givers  (P2-1073) the talk givers of the playing lead (autoload Givers markers()): a small marigold disc with a
##           dark talk bubble (icon giver_talk), drawn only inside the map
## custom  (P2-1102) the player's named markers (`custom`, filled by the map screen: {id: {at, colour, name}}): a
##           small disc in the marker's colour with a flag (icon custom_flag), clamped to the edge when off the map
## hints   (P2-1076) the running objective's route hints (autoload Missions route_hints(): M01's gali and main road):
##           a small white dot (icon waypoint_dot) with its short name, clamped to the edge when off the map
## police  (P2-1167, police_view.gd) while wanted: the search circle (a red fill and a red and blue ring at its edge,
##           under the roads) and a red and blue dot on each police unit that sees the player now; Dynamic shows the map
## Visibility Dynamic, On or Off (hud.json; minimap_model.gd). Hook left for later: the turn card (a refine row of the
## route guidance).
## The logic is minimap_model.gd; this view steps it on the sim clock through hud.gd.
extends Control

const Model := preload("res://ui/hud/minimap_model.gd")
const CONFIG := "res://data/hud.json"
const Words := preload("res://ui/hud/hud_words.gd")
const Style := preload("res://ui/hud/hud_style.gd")
const GLASS := preload("res://ui/hud/minimap_glass.gdshader")
const ROADS := preload("res://ui/hud/minimap_roads.gdshader")
const ROUTE := preload("res://ui/hud/minimap_route.gdshader")
const Layers := preload("res://ui/hud/minimap_layers.gd")
const Police := preload("res://ui/hud/police_view.gd")

## The thin light edge by day and by night.
const EDGE_DAY := Color(1.0, 1.0, 1.0, 0.34)
const EDGE_NIGHT := Color(0.86, 0.84, 1.0, 0.30)
const OBJECTIVE := Color("#ffb224")
const WAYPOINT := Color(0.97, 0.97, 0.95)
## Px: the narrowest road and the route line, the corner radius, the blip inset from the edge.
const MIN_ROAD_PX := 2.4
## The route line (P2-1120, reader 2026-12-11): the solid core and the whole width with its soft glow (px at 1080p), the
## glow's peak alpha, the dark edge round the core by day (px, alpha at full day; colour share) so the line stands off
## the white roads.
const ROUTE_PX := 8.0
const ROUTE_GLOW_PX := 22.0
const ROUTE_GLOW_A := 0.42
const ROUTE_EDGE_PX := 1.3
const ROUTE_EDGE_A := 0.8
const ROUTE_EDGE_DARK := 0.35
## A route that ends short of its goal (gps.gd interim, the loaded lanes do not reach it) goes on as dashes to the dot.
const CONT_SHORT_M := 15.0
## The destination dot's radius (px at 1080p); the marks' icons and sizes are minimap_layers.gd's.
const DEST_R := 7.0
const MARK_ICONS := Layers.MARK_ICONS
const CORNER := 18.0
const BLIP_INSET := 10.0
## A mark clamped to the edge sits this far in, so its disc clears the rounded corners (px at 1080p).
const MARK_INSET := 14.0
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
## The route line drawn (P2-1148: the HUD page's navigation setting, false for chevrons only; the dot and the distance stay).
var show_route := true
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
## The marks drawn this frame (P2-1120): [{kind, id, icon, loaded, rect (map px), moved (px)}], their overlap with the
## distance text, the north disc and the arrow disc (px of area, 0 wanted) and the route line read back.
var marks_px: Array = []
var mark_overlap := {}
var route_read := {}
## The dashed way on from a route that ends short of its goal (map px): {from, to} or {}.
var cont := {}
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
## The police layer (P2-1167, police_view.gd Mini): hud.gd sets `police.read` (police_view.gd read()) each frame.
var police := Police.Mini.new()

var _glass: ColorRect
var _frame: Panel
var _edge: StyleBoxFlat
var _world: Node2D
var _roads: MeshInstance2D
var _route: Line2D
var _over: Layers.Overlay
var _top: Layers.Top
var _readout: Label
var _readout_label: Label
var _readout_k := ""
var _built_at := Vector2.INF
var _built_radius := 0.0
var _built_tiles := -1
var _route_sig := ""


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
	police.add_search(_world)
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
	# P2-1120: a white texture in stretch mode gives the shader UV.y across the width (core, glow, fade)
	var white := Image.create(2, 2, false, Image.FORMAT_RGBA8)
	white.fill(Color.WHITE)
	_route.texture = ImageTexture.create_from_image(white)
	_route.texture_mode = Line2D.LINE_TEXTURE_STRETCH
	var rtm := ShaderMaterial.new()
	rtm.shader = ROUTE
	_route.material = rtm
	_world.add_child(_route)
	police.add_dots(_frame)
	_over = Layers.Overlay.new()
	_over.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_over.font = Style.font("caption", 700)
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
	_top = Layers.Top.new()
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
	police.t += dt


## One frame: the readings (hud.gd passes the player, its mode and whether a mission runs), then the view.
## `keep`: the HUD's motion still draws the map (fading out), so it keeps drawing while the model no longer wants it.
func refresh(player: Node3D, mode: String, on_mission: bool, hurt: bool, scale_k: float, keep := false) -> void:
	k = scale_k
	var world := get_tree().get_first_node_in_group("world_stream")
	var gps: Node = _gps(world)
	in_vehicle = mode == "vehicle"
	var has_target: bool = (gps != null and gps.target != Vector3.INF) or follow_target() != Vector3.INF
	var kmh := absf(float(player.get("speed"))) * 3.6 if in_vehicle and "speed" in player else 0.0
	model.seen(in_vehicle, on_mission, has_target, hurt, kmh, police.wanted())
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
	police.show(xf, scale_px, size, k, day, arrow_px, ARROW_DISC * k)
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
	_show_route(gps, xf)
	var raw: Array = []
	raw.append_array(_show_givers(xf))
	raw.append_array(_show_custom(xf))
	raw.append_array(_show_hints(xf))
	place_marks(raw)
	_over.arrow_at = arrow_px
	_over.arrow_rot = 0.0 if in_vehicle else heading
	_over.arrow_r = 8.0 * k
	_over.arrow_disc = ARROW_DISC * k
	_over.tint = tint
	_over.queue_redraw()
	_top.queue_redraw()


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
	var fringe := Layers.ROAD_FRINGE_PX * k / px_m
	var rows: Array = []
	for id: String in lanes.near(player_plan.x, player_plan.y, reach):
		var p: Dictionary = lanes.piece(id)
		if not p.is_empty():
			rows.append(p)
	pieces_drawn = rows.size()
	builds += 1
	_roads.mesh = Layers.road_mesh(rows, min_w, fringe)
	build_ms = (Time.get_ticks_usec() - t0) / 1000.0


## The GPS route left from the player, the blip and the distance readout.
func _show_route(gps: Node, xf: Transform2D) -> void:
	var on: bool = gps != null and gps.target != Vector3.INF
	# P2-1159 (R-230): with no GPS target, a target actor the mission marker follows is the blip (no route line)
	var follow: Vector3 = Vector3.INF if on else follow_target()
	var any := on or follow != Vector3.INF
	target_kind = (str(gps.get("kind")) if "kind" in gps else "objective") if on else ("objective" if any else "")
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
	if follow != Vector3.INF:
		left_m = Vector2(follow.x, follow.z).distance_to(player_plan)
	var sig := "%d:%s:%s" % [pts3.size(), left[0] if left.size() > 0 else Vector2.ZERO, target_kind]
	if sig != _route_sig:
		_route_sig = sig
		_route.points = left
	_route.width = ROUTE_GLOW_PX * k / maxf(0.001, scale_px)
	_route.default_color = col
	_route.visible = left.size() >= 2 and show_route
	var rm := _route.material as ShaderMaterial
	rm.set_shader_parameter("player_plan", player_plan)
	rm.set_shader_parameter("px_per_m", scale_px)
	rm.set_shader_parameter("half_px", ROUTE_GLOW_PX * 0.5 * k)
	rm.set_shader_parameter("core_px", ROUTE_PX * 0.5 * k)
	rm.set_shader_parameter("glow_alpha", ROUTE_GLOW_A)
	rm.set_shader_parameter("edge_px", ROUTE_EDGE_PX * k)
	rm.set_shader_parameter("edge_alpha", ROUTE_EDGE_A * day)
	rm.set_shader_parameter("edge_dark", ROUTE_EDGE_DARK)
	rm.set_shader_parameter("fade_px", Model.ROUTE_FADE_PX * k)
	rm.set_shader_parameter("fade_pow", Model.ROUTE_FADE_POW)
	route_px = PackedVector2Array()
	for q in left:
		route_px.append(xf * q)
	route_read = Model.route_look(route_px, arrow_px, Rect2(Vector2.ZERO, size), CORNER * k, ROUTE_GLOW_PX * 0.5 * k, k) \
		if _route.visible else {}
	target_plan = Vector2(gps.target.x, gps.target.z) if on else (Vector2(follow.x, follow.z) if any else Vector2.INF)
	if any:
		var c := Model.edge_dot(xf * target_plan, arrow_px, Rect2(Vector2.ZERO, size), CORNER * k)
		blip = {"pos": c.pos, "clamped": c.clamped, "edge": c.edge}
		_top.dest_at = c.pos
		_top.dest_col = col
		_top.dest_r = DEST_R * k
	else:
		blip = {}
		_top.dest_at = Vector2.INF
	# the route ends short of the goal (interim): dashes on from its end to the dot
	cont = {}
	if on and left.size() >= 2 and (bool(gps.route.get("interim", false)) or left[left.size() - 1].distance_to(target_plan) > CONT_SHORT_M):
		cont = {"from": xf * left[left.size() - 1], "to": blip.pos}
	_over.cont = cont
	_over.cont_col = col
	_over.k = k
	_readout.visible = any and left_m >= 0.0
	readout_overlap = 0.0
	if _readout.visible:
		if _readout_k != Style.edge_key(k):
			_readout_k = Style.edge_key(k)
			Style.apply(_readout, "readout", k)
			var ls := _readout.label_settings
			ls.font_size = int(round(READOUT_PX * k))
			# the kit's one edge (P2-1142), so the white text holds on the light day glass
			Style.set_edge(ls, k)
		_readout.text = Model.fmt_distance(left_m)
		_readout.size = Vector2.ZERO
		var rz := _readout.get_combined_minimum_size()
		_readout.size = rz
		# off the blip when it is clamped to the top edge (R-063) and off the north disc
		var bp: Vector2 = blip.pos if not blip.is_empty() else Vector2.INF
		_readout.position = Model.readout_at(size, rz, bp, (DEST_R + 2.0) * k, 12 * k, [[north_px, (NORTH_DISC + 2.0) * k]])
		readout_overlap = Model.readout_overlap(Rect2(_readout.position, rz), bp, (DEST_R + 2.0) * k)


## The target actor the mission marker follows (world metres, P2-1159), Vector3.INF when none.
func follow_target() -> Vector3:
	var ms := get_node_or_null("/root/Missions")
	var v: Variant = ms.call("actor_target_at") if ms != null and ms.has_method("actor_target_at") else null
	return v if v is Vector3 else Vector3.INF


## The talk givers of the playing lead inside the map (GP-10): raw marks [{kind, id, at (map px), clamped}].
func _show_givers(xf: Transform2D) -> Array:
	var out := []
	var g := get_node_or_null("/root/Givers")
	if g != null:
		var inner := Rect2(Vector2.ZERO, size).grow(-BLIP_INSET * k)
		for m: Dictionary in g.markers():
			var p: Vector2 = xf * (m.at as Vector2)
			if inner.has_point(p):
				out.append({"kind": "giver", "id": str(m.id), "at": p, "clamped": false})
	return out


## The running objective's route hints (P2-1076), clamped to the edge when off the map: raw marks with their name.
func _show_hints(xf: Transform2D) -> Array:
	var out := []
	var ms := get_node_or_null("/root/Missions")
	if ms != null and ms.has_method("route_hints"):
		for h: Dictionary in ms.route_hints():
			var e := Model.clamp_to_edge(xf * (h.at as Vector2), Rect2(Vector2.ZERO, size), MARK_INSET * k)
			out.append({"kind": "stop", "id": str(h.key), "at": e.pos, "clamped": e.clamped, "label": Words.word(str(h.key))})
	return out


## The player's custom markers (P2-1102), clamped to the edge when off the map: raw marks with their colour.
func _show_custom(xf: Transform2D) -> Array:
	var out := []
	for id: String in custom:
		var c: Variant = custom[id]
		if not (c is Dictionary) or not (c.get("at") is Vector2):
			continue
		var e := Model.clamp_to_edge(xf * (c.at as Vector2), Rect2(Vector2.ZERO, size), MARK_INSET * k)
		out.append({"kind": "custom", "id": id, "name": str(c.get("name", "")), "at": e.pos, "clamped": e.clamped,
			"colour": c.get("colour", WAYPOINT)})
	return out


## The keep-out rects of the marks (map px): the arrow disc, the north disc and the distance text when shown.
func keepouts() -> Array:
	var ar := (ARROW_DISC + 1.0) * k
	var nr := (NORTH_DISC + 1.0) * k
	var out: Array = [Rect2(arrow_px - Vector2(ar, ar), Vector2(ar, ar) * 2.0), Rect2(north_px - Vector2(nr, nr), Vector2(nr, nr) * 2.0)]
	if _readout != null and _readout.visible:
		out.append(Rect2(_readout.position, _readout.size))
	return out


## Places the raw marks (P2-1120): each the kit icon of its kind at its size, a stop's name to its right, the rect
## pushed off `keep` (keepouts(): the arrow disc, the north disc, the distance text); fills the overlay's marks, the
## info rows (givers, custom, hints, marks) and the overlap left with each keep-out.
func place_marks(raw: Array, keep: Array = []) -> void:
	if keep.is_empty():
		keep = keepouts()
	var f: Font = _over.font if _over != null and _over.font != null else ThemeDB.fallback_font
	var p := Layers.place(raw, keep, size, k, f)
	marks_px = p.marks
	giver_px = p.givers
	custom_px = p.custom
	hint_px = p.hints
	mark_overlap = p.overlap
	if _over != null:
		_over.marks = p.drawn
		_over.label_px = p.labelPx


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
			"blip": {"pos": [snappedf(blip.pos.x, 0.1), snappedf(blip.pos.y, 0.1)], "clamped": blip.clamped, "edgePx": snappedf(float(blip.edge), 0.01),
				"r": snappedf(DEST_R * k, 0.01)} if not blip.is_empty() else null,
			"routeLook": _route_info(), "marks": marks_px, "markOverlap": mark_overlap,
			"route": head, "configErrors": config_errors, "givers": giver_px, "custom": custom_px, "hints": hint_px,
			"readoutRect": _rect_of(_readout) if _readout != null and _readout.visible else null, "readoutOverlap": snappedf(readout_overlap, 0.01),
			"search": police.search_info(), "police": police.dots_info(),
		}}



## The route line read back (P2-1120): its core and glow widths (px), the fade, the highest alpha within 30 px of the
## arrow, the sample half way along its run on the panel and the one about 26 px from the arrow (map px).
func _route_info() -> Variant:
	if route_read.is_empty():
		return null
	var pt := func(s: Variant) -> Variant:
		if s == null:
			return null
		return {"pos": [snappedf(s.pos.x, 0.01), snappedf(s.pos.y, 0.01)], "normal": [snappedf(s.normal.x, 0.0001), snappedf(s.normal.y, 0.0001)],
			"alpha": snappedf(float(s.alpha), 0.0001), "dPx": snappedf(float(s.d), 0.01)}
	return {"corePx": snappedf(ROUTE_PX * k, 0.01), "glowPx": snappedf(ROUTE_GLOW_PX * k, 0.01), "fadePx": [Model.ROUTE_FADE_PX.x * k,
		Model.ROUTE_FADE_PX.y * k], "visiblePx": route_read.visiblePx, "nearMaxAlpha": snappedf(float(route_read.nearMax), 0.0001),
		"cont": {"from": [snappedf(cont.from.x, 0.1), snappedf(cont.from.y, 0.1)], "to": [snappedf(cont.to.x, 0.1), snappedf(cont.to.y, 0.1)]}
			if not cont.is_empty() else null, "mid": pt.call(route_read.mid), "near": pt.call(route_read.near), "nears": (route_read.nears as Array).map(pt)}


static func _rect_of(c: Control) -> Array:
	var r := c.get_global_rect()
	return [snappedf(r.position.x, 0.1), snappedf(r.position.y, 0.1), snappedf(r.size.x, 0.1), snappedf(r.size.y, 0.1)]
