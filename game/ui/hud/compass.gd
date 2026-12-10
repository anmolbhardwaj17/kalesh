## The grey compass strip top centre (P2-1101; harness/design/HUD_GTA6_REFERENCE.md sections 2 and 4, rule 5 of
## section 6). A thin strip in the HUD's top centre slot (compass.widthFrac of the width, 40 percent): ticks every 15
## degrees, N E S W from game/data/translations/ui.csv compass_*, turned with the camera's heading on foot and the
## vehicle's heading when driving. Markers under the ticks, one meaning per shape and colour (as the minimap):
##   objective  marigold circle   the current mission objective (the runner's marker), else a GPS objective target
##   waypoint   white diamond     the player's own waypoint (the GPS target of kind waypoint)
##   giver      marigold square   a mission giver of the playing lead within compass.giverM (Givers markers())
##   custom     a circle          `custom` (a hook the map task fills: {id: {at: Vector2 world plan, colour: Color}})
## A marker past the strip's range clamps to its end. The GPS target (or the objective with no GPS target) carries its
## distance (the minimap's route distance when it has one, else straight). Hook only: `tint`, the police red and blue
## over the strip (DEFERRED.md 'Wanted HUD'). The logic is compass_model.gd; the HUD (hud.gd) steps it on the sim
## clock and shows and hides it through its motion module (group "compass").
extends Control

const Model := preload("res://ui/hud/compass_model.gd")
const Words := preload("res://ui/hud/hud_words.gd")
const MinimapModel := preload("res://ui/hud/minimap_model.gd")

const BG := Color(0.1, 0.11, 0.12, 0.6)
const INK := Color(0.95, 0.95, 0.92)
const DIM := Color(0.7, 0.7, 0.68)
const OBJECTIVE := Color("#ffb224")
const WAYPOINT := Color(0.97, 0.97, 0.95)
## Sizes at 1080p (px): the strip's height, its end padding (a clamped marker still fits), the marker radius, the
## cardinal and the distance text.
const HEIGHT := 46.0
const END_PAD := 16.0
const MARK_R := 6.0
const CARDINAL_PX := 18
const DIST_PX := 16

var model := Model.new()
var config_errors: Array[String] = []
var k := 1.0
## The heading the strip faces (compass radians) and where it came from (camera, vehicle).
var heading := 0.0
var heading_from := ""
var player_plan := Vector2.ZERO
## The markers this frame: [{kind, id, at: Vector2, bearing, rel, x (px from the strip's left), clamped, colour,
## target, dist (m, -1 without)}].
var markers: Array = []
## Hook for the map task: custom markers {id: {at: Vector2 world plan, colour: Color}}.
var custom: Dictionary = {}
## Hook for the wanted HUD: a tint over the strip during a police search (Color(0, 0, 0, 0) for none).
var tint := Color(0, 0, 0, 0)
var wants := false


func _init() -> void:
	name = "Compass"
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	visible = false


func load_config(cfg: Dictionary) -> void:
	config_errors = model.load_config(cfg)
	if not config_errors.is_empty():
		push_warning("compass: %s; using the defaults" % ", ".join(config_errors))


func step(dt: float) -> void:
	model.step(dt)


func half_px() -> float:
	return maxf(1.0, size.x * 0.5 - END_PAD * k)


func px_per_deg() -> float:
	return half_px() / maxf(1.0, model.range_deg)


## One frame for the HUD `h` (hud.gd): the slot, the readings, the markers, the Dynamic rule and the motion.
func frame(h: CanvasLayer, player: Node3D, mode: String, on_mission: bool, top: float) -> void:
	k = h.k
	size = Vector2(h.screen.x * model.width_frac, HEIGHT * k)
	var slot := Rect2(Vector2((h.screen.x - size.x) * 0.5, top), size)
	h.slots["compass"] = slot
	var driving := mode == "vehicle"
	var at: Vector3 = player.foot_position() if player.has_method("foot_position") else player.global_position
	player_plan = Vector2(at.x, at.z)
	var cam := get_viewport().get_camera_3d()
	if driving and "heading" in player:
		heading = wrapf(float(player.get("heading")), -PI, PI)
		heading_from = "vehicle"
	elif cam != null:
		heading = Model.heading_of(-cam.global_transform.basis.z)
		heading_from = "camera"
	var has_target := _gather(h)
	model.seen(driving, on_mission, has_target, markers.size())
	var motion: RefCounted = h.motion
	motion.group("compass").mode = model.visibility
	wants = model.dynamic_wants()
	motion.want("compass", wants, true)
	visible = motion.drawn("compass")
	modulate.a = motion.alpha("compass")
	position = slot.position + motion.offset("compass") * k
	if visible:
		queue_redraw()


## Collects the markers; answers whether a target (an objective or a waypoint) is set.
func _gather(h: CanvasLayer) -> bool:
	markers = []
	var gps: Node = _gps()
	var gps_on: bool = gps != null and gps.target != Vector3.INF
	var gps_kind := str(gps.get("kind")) if gps_on else ""
	var ms := get_node_or_null("/root/Missions")
	var obj: Variant = ms.call("marker_at") if ms != null and ms.has_method("marker_at") else null
	var left_m: float = float(h.minimap.get("left_m")) if h.minimap != null else -1.0
	if obj is Vector3:
		var target := not gps_on or gps_kind == "objective"
		_add("objective", "objective", Vector2(obj.x, obj.z), OBJECTIVE, target, left_m if target and gps_on else -1.0)
	elif gps_on and gps_kind == "objective":
		_add("objective", "objective", Vector2(gps.target.x, gps.target.z), OBJECTIVE, true, left_m)
	if gps_on and gps_kind == "waypoint":
		_add("waypoint", "waypoint", Vector2(gps.target.x, gps.target.z), WAYPOINT, true, left_m)
	var gv := get_node_or_null("/root/Givers")
	if gv != null and gv.has_method("markers"):
		for g: Dictionary in gv.markers():
			if g.at is Vector2 and (g.at as Vector2).distance_to(player_plan) <= model.giver_m:
				_add("giver", str(g.id), g.at, OBJECTIVE, false, -1.0)
	for id: String in custom:
		var c: Variant = custom[id]
		if c is Dictionary and c.get("at") is Vector2:
			_add("custom", id, c.at, c.get("colour", INK) if c.get("colour") is Color else INK, false, -1.0)
	return gps_on or obj is Vector3


func _add(kind: String, id: String, at: Vector2, colour: Color, target: bool, route_m: float) -> void:
	var b := Model.bearing(player_plan, at)
	var rel := Model.relative(b, heading)
	var p := Model.place(rel, deg_to_rad(model.range_deg), half_px())
	var dist := (route_m if route_m >= 0.0 else at.distance_to(player_plan)) if target else -1.0
	markers.append({"kind": kind, "id": id, "at": at, "bearing": b, "rel": rel, "x": size.x * 0.5 + float(p.x), "clamped": p.clamped,
		"colour": colour, "target": target, "dist": dist})


static func _gps() -> Node:
	var tree := Engine.get_main_loop() as SceneTree
	var world := tree.get_first_node_in_group("world_stream") if tree != null else null
	var g: Variant = world.get("gps") if world != null and "gps" in world else null
	return g if g is Node and is_instance_valid(g) else null


func _draw() -> void:
	var r := Rect2(Vector2.ZERO, size)
	var st := StyleBoxFlat.new()
	st.bg_color = BG
	st.set_corner_radius_all(int(6 * k))
	draw_style_box(st, r)
	if tint.a > 0.0:
		draw_rect(r, tint)
	var f := ThemeDB.fallback_font
	var cx := size.x * 0.5
	var row := 26.0 * k
	for t: Dictionary in Model.ticks(heading, deg_to_rad(model.range_deg), half_px()):
		var x := cx + float(t.x)
		if str(t.cardinal) != "":
			var w := Words.word(str(t.cardinal))
			var fs := int(round(CARDINAL_PX * k))
			var sz := f.get_string_size(w, HORIZONTAL_ALIGNMENT_LEFT, -1, fs)
			draw_string(f, Vector2(x - sz.x * 0.5, 3.0 * k + fs * 0.85), w, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, INK)
		else:
			var tall := 9.0 if int(t.deg) % 45 == 0 else 5.0
			draw_line(Vector2(x, 4.0 * k), Vector2(x, (4.0 + tall) * k), DIM, maxf(1.0, 1.5 * k))
	# the heading mark: a small caret at the top centre
	draw_colored_polygon(PackedVector2Array([Vector2(cx - 5 * k, 0), Vector2(cx + 5 * k, 0), Vector2(cx, 5 * k)]), INK)
	var my := row + 9.0 * k
	var mr := MARK_R * k
	for m: Dictionary in markers:
		var at := Vector2(float(m.x), my)
		draw_circle(at, mr + 2.0 * k, Color(0, 0, 0, 0.6))
		match str(m.kind):
			"waypoint":
				var d := mr * 1.25
				draw_colored_polygon(PackedVector2Array([at + Vector2(0, -d), at + Vector2(d, 0), at + Vector2(0, d), at + Vector2(-d, 0)]), m.colour)
			"giver":
				draw_rect(Rect2(at - Vector2(mr, mr), Vector2(mr, mr) * 2.0), m.colour)
			_:
				draw_circle(at, mr, m.colour)
		if float(m.dist) >= 0.0:
			var txt := MinimapModel.fmt_distance(float(m.dist))
			var fs2 := int(round(DIST_PX * k))
			var w2 := f.get_string_size(txt, HORIZONTAL_ALIGNMENT_LEFT, -1, fs2).x
			var tx := at.x + mr + 5.0 * k
			if tx + w2 > size.x - 4.0 * k:
				tx = at.x - mr - 5.0 * k - w2
			draw_string(f, Vector2(tx, my + fs2 * 0.36), txt, HORIZONTAL_ALIGNMENT_LEFT, -1, fs2, INK)


## hud('info').elements.compass and hud('compass'): {visible, text, rect, value}.
func info() -> Dictionary:
	var r := get_global_rect()
	var ms := []
	for m: Dictionary in markers:
		ms.append({"kind": m.kind, "id": m.id, "world": [snappedf(m.at.x, 0.01), snappedf(m.at.y, 0.01)],
			"bearingDeg": snappedf(rad_to_deg(m.bearing), 0.01), "relDeg": snappedf(rad_to_deg(m.rel), 0.01),
			"x": snappedf(float(m.x), 0.01), "clamped": m.clamped, "colour": (m.colour as Color).to_html(false), "target": m.target,
			"distM": snappedf(float(m.dist), 0.1) if float(m.dist) >= 0.0 else null,
			"distText": MinimapModel.fmt_distance(float(m.dist)) if float(m.dist) >= 0.0 else ""})
	var cards := []
	for t: Dictionary in Model.ticks(heading, deg_to_rad(model.range_deg), half_px()):
		if str(t.cardinal) != "":
			cards.append({"word": Words.word(str(t.cardinal)), "deg": t.deg, "x": snappedf(size.x * 0.5 + float(t.x), 0.01)})
	return {"visible": is_visible_in_tree() and modulate.a > 0.01, "text": " ".join(cards.map(func(c: Dictionary) -> String: return str(c.word))),
		"rect": [snappedf(r.position.x, 0.1), snappedf(r.position.y, 0.1), snappedf(r.size.x, 0.1), snappedf(r.size.y, 0.1)],
		"value": {"setting": model.visibility, "why": model.why, "calmS": snappedf(model.calm_t, 0.01), "wants": wants,
			"headingDeg": snappedf(rad_to_deg(heading), 0.01), "headingFrom": heading_from, "rangeDeg": model.range_deg,
			"centreX": snappedf(size.x * 0.5, 0.01), "pxPerDeg": snappedf(px_per_deg(), 0.0001), "markers": ms, "cardinals": cards,
			"custom": custom.size(), "tint": tint.a > 0.0, "configErrors": config_errors}}
