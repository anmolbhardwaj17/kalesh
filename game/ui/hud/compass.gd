## The compass top centre (P2-1101; harness/design/HUD_GTA6_REFERENCE.md sections 2 and 4, rule 5 of section 6),
## restyled like GTA VI in P2-1121 (owner direction 2026-12-10, the top of caption_and_prompt.png): no strip or panel
## behind it, the N E S W letters (game/data/translations/ui.csv compass_*) small and faint in the look kit's caption
## font with its soft stacked shadow, turned with the camera's heading on foot and the vehicle's when driving, over
## compass.widthFrac of the width (40 percent). Markers sit on the letters' row, each a small white disc with its kit
## icon (hud_style.gd ICONS), one meaning per icon as on the minimap:
##   objective  the marigold dot    the current mission objective (the runner's marker), else a GPS objective target
##   waypoint   a dark dot          the player's own waypoint (the GPS target of kind waypoint)
##   giver      the marigold talk   a mission giver of the playing lead within compass.giverM (Givers markers())
##   custom     the flag            `custom` (a hook the map task fills: {id: {at: Vector2 world plan, colour: Color}})
## A letter under a disc fades out. A marker past the range clamps to its end. The GPS target (or the objective with no
## GPS target) carries its distance in small white text under its disc (the minimap's route distance when it has one,
## else straight). Hook only: `tint`, the police red and blue on the letters (DEFERRED.md 'Wanted HUD'). The logic and
## the look data are compass_model.gd; the HUD (hud.gd) steps it on the sim clock and shows and hides it through its
## motion module (group "compass").
extends Control

const Model := preload("res://ui/hud/compass_model.gd")
const Words := preload("res://ui/hud/hud_words.gd")
const MinimapModel := preload("res://ui/hud/minimap_model.gd")
const Style := preload("res://ui/hud/hud_style.gd")

const INK := Style.TEXT
const OBJECTIVE := Style.OBJECTIVE
const WAYPOINT := Color(0.97, 0.97, 0.95)
## Sizes at 1080p (px): the slot's height, its end padding (a clamped disc still fits), the row's centre from the top,
## the marker disc's radius, the letters' and the distance text's size and weight (the kit's caption font, Figtree).
const HEIGHT := 46.0
const END_PAD := 16.0
const ROW_Y := 14.0
const MARK_R := 10.5
const CARDINAL_PX := 17
const CARDINAL_WEIGHT := 600
const DIST_PX := 15
const DIST_WEIGHT := 600
## The disc's soft shadow: [grow px, alpha, offset down px] at 1080p, under the white disc.
const DISC_SHADOW := [[3.0, 0.16, 1.0], [1.2, 0.32, 0.5]]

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
## Hook for the wanted HUD: a tint on the letters during a police search (Color(0, 0, 0, 0) for none; never a panel).
var tint := Color(0, 0, 0, 0)
var wants := false
## What the last _draw drew (P2-1121): {panels (0: no strip), letters [{word, alpha}], discs [{kind, icon, loaded}], labels}.
var _drawn := {"panels": 0, "letters": [], "discs": [], "labels": 0}
## The markers in draw order (the target last, over a giver's or a custom marker's disc) and the icon nodes over their
## discs, one TextureRect each (P2-1121: a draw_texture_rect of the kit icon after the antialiased disc circles in the
## same canvas item drew as a solid square of its modulate on Metal; a child TextureRect, the hud_style_sheet path,
## draws it clean with mipmaps).
var _order: Array = []
## The game hour and day amount the texts' halo follows (P2-1121; DayClock read only).
var hour := 15.0
var day := 1.0
## The distance texts' screen-local rects of the last _draw (glyph box), for the contrast check.
var _label_rects: Array = []
var _icons: Array[TextureRect] = []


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
	var dc := get_node_or_null("/root/DayClock")
	hour = float(dc.get("hour")) if dc != null else 15.0
	day = Style.day_amount(hour)
	_order = markers.filter(func(m: Dictionary) -> bool: return not m.target) + markers.filter(func(m: Dictionary) -> bool: return m.target)
	_place_icons()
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
			_add("custom", id, c.at, c.get("colour") if c.get("colour") is Color else INK, false, -1.0)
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
	var drawn := {"panels": 0, "letters": [], "discs": [], "labels": 0}
	var cx := size.x * 0.5
	var row := ROW_Y * k
	var mr := MARK_R * k
	var xs := markers.map(func(m: Dictionary) -> float: return float(m.x))
	# the letters: small, faint, the kit's soft shadow; faded out where a disc sits on them (no panel behind)
	var lf := Style.font("caption", CARDINAL_WEIGHT)
	var f: Font = lf if lf != null else ThemeDB.fallback_font
	var fs := int(round(CARDINAL_PX * k))
	for t: Dictionary in Model.ticks(heading, deg_to_rad(model.range_deg), half_px()):
		if str(t.cardinal) == "":
			continue
		var w := Words.word(str(t.cardinal))
		var sz := f.get_string_size(w, HORIZONTAL_ALIGNMENT_LEFT, -1, fs)
		var x := cx + float(t.x)
		var a := Model.letter_alpha(x, sz.x * 0.5, xs, mr + 2.0 * k, Model.LETTER_FADE_PX * k)
		if a > 0.005:
			_text(f, Vector2(x - sz.x * 0.5, row + fs * 0.36), w, fs, Model.letter_colour(INK, tint, a), a / Model.LETTER_ALPHA, Model.halo("letter", day))
		drawn.letters.append({"word": w, "alpha": snappedf(a, 0.001)})
	# the markers: a white disc with its kit icon; the target's distance under it
	var df := Style.font("caption", DIST_WEIGHT)
	var f2: Font = df if df != null else ThemeDB.fallback_font
	var fs2 := int(round(DIST_PX * k))
	var labels := []
	for m: Dictionary in _order:
		var at := Vector2(float(m.x), row)
		for l: Array in DISC_SHADOW:
			draw_circle(at + Vector2(0.0, float(l[2]) * k), mr + float(l[0]) * k, Color(0, 0, 0, float(l[1])), true, -1.0, true)
		draw_circle(at, mr, INK, true, -1.0, true)
		var look := Model.marker_look(str(m.kind), m.colour)
		drawn.discs.append({"kind": m.kind, "icon": look.icon, "loaded": Style.icon(str(look.icon)) != null})
		if float(m.dist) >= 0.0:
			var txt := MinimapModel.fmt_distance(float(m.dist))
			var w2 := f2.get_string_size(txt, HORIZONTAL_ALIGNMENT_LEFT, -1, fs2).x
			var tx := Model.label_x(at.x, w2, size.x, 2.0 * k)
			var base := Vector2(tx, row + mr + 4.0 * k + fs2 * 0.78)
			_text(f2, base, txt, fs2, INK, 1.0, Model.halo("dist", day))
			drawn.labels += 1
			labels.append(Rect2(Vector2(tx, base.y - f2.get_ascent(fs2)), Vector2(w2, f2.get_ascent(fs2) + f2.get_descent(fs2))))
	_drawn = drawn
	_label_rects = labels


## The kit icon of each marker in its own TextureRect over its disc (in _order, so the target's icon is on top).
func _place_icons() -> void:
	while _icons.size() < _order.size():
		var r := TextureRect.new()
		r.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		r.stretch_mode = TextureRect.STRETCH_SCALE
		r.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
		r.mouse_filter = Control.MOUSE_FILTER_IGNORE
		add_child(r)
		_icons.append(r)
	var row := ROW_Y * k
	var mr := MARK_R * k
	for i in _icons.size():
		var r := _icons[i]
		if i >= _order.size():
			r.visible = false
			continue
		var m: Dictionary = _order[i]
		var look := Model.marker_look(str(m.kind), m.colour)
		var side := mr * 2.0 * float(look.scale)
		r.texture = Style.icon(str(look.icon))
		r.self_modulate = look.tint
		r.position = Vector2(float(m.x), row) - Vector2(side, side) * 0.5
		r.size = Vector2(side, side)
		r.visible = r.texture != null


## A text with a stacked dark halo (layers [grow px, alpha, offset down px] at 1080p, Model.halo), its strength times
## `shade`.
func _text(f: Font, at: Vector2, txt: String, fs: int, colour: Color, shade: float, layers: Array) -> void:
	for l: Array in layers:
		draw_string_outline(f, at + Vector2(0.0, float(l[2]) * k), txt, HORIZONTAL_ALIGNMENT_LEFT, -1, fs,
			maxi(1, int(round(float(l[0]) * k))), Color(0, 0, 0, float(l[1]) * clampf(shade, 0.0, 1.0)))
	draw_string(f, at, txt, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, colour)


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
			"custom": custom.size(), "tint": tint.a > 0.0, "configErrors": config_errors,
			"panels": int(_drawn.panels), "look": {"letterAlpha": Model.LETTER_ALPHA, "letters": _drawn.letters, "discs": _drawn.discs,
			"labels": _drawn.labels, "discPx": snappedf(MARK_R * 2.0 * k, 0.1), "letterPx": int(round(CARDINAL_PX * k)),
			"distPx": int(round(DIST_PX * k)), "font": str(Style.FONTS.caption.family), "hour": snappedf(hour, 0.01), "day": snappedf(day, 0.001),
			"letterHalo": "caption" if Model.halo("letter", day) == Style.CAPTION_HALO else "kit", "distHalo": "caption",
			"labelRects": _label_rects.map(func(q: Rect2) -> Array: return [snappedf(r.position.x + q.position.x, 0.1), snappedf(r.position.y + q.position.y, 0.1),
				snappedf(q.size.x, 0.1), snappedf(q.size.y, 0.1)])}}}
