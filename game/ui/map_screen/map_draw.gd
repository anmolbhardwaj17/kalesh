## The drawing of the map screen's map area (P2-1070): the image, the districts, the GPS route, the landmarks, the
## mission givers, the GPS target and the player arrow, from the screen places map_screen.gd computed this frame.
## North up always: nothing here turns the map (only the player arrow turns, by the heading). P2-1102: the custom
## markers (a teal flag with the name) and a ring on the selected pin.
extends RefCounted

const Model := preload("res://ui/map_screen/map_model.gd")
const Words := preload("res://ui/hud/hud_words.gd")
const Police := preload("res://ui/hud/police_view.gd")
const BG := Color(0.07, 0.08, 0.09, 0.94)
const INK := Color(0.95, 0.95, 0.92)
const DIM := Color(0.72, 0.72, 0.7)
const OBJECTIVE := Color("#ffb224")
const WAYPOINT := Color(0.97, 0.97, 0.95)
const PLAYER := Color(0.93, 0.33, 0.12)
const OPEN_FILL := Color(0.25, 0.7, 0.62, 0.14)
const OPEN_EDGE := Color(0.35, 0.85, 0.75, 0.9)
const SHUT_FILL := Color(0.03, 0.03, 0.04, 0.55)
const SHUT_EDGE := Color(0.6, 0.6, 0.6, 0.7)


## Draws the map area (MapView._draw): the image, the districts, the route, the markers and the player arrow.
static func draw(c: Control, s: Node) -> void:
	var model: RefCounted = s.model
	var view: Dictionary = s.view
	var k: float = s._k
	var off := -c.position
	c.draw_rect(Rect2(Vector2.ZERO, c.size), BG)
	if s._tex == null or view.is_empty():
		return
	var ir: Rect2 = model.image_rect()
	c.draw_texture_rect(s._tex, Rect2(ir.position + off, ir.size), false)
	var font := c.get_theme_default_font()
	var fs := int(16 * k)
	if bool(model.shown.districts):
		_districts(c, s, off, font, fs)
	# P2-1167: the police search circle while wanted, under the route and the markers
	Police.draw_map(c, view.get("search"), off, k)
	if view.route.size() > 1:
		var col := WAYPOINT if view.waypoint != null and str(view.waypoint.kind) == "waypoint" else OBJECTIVE
		var pts := PackedVector2Array()
		for q in view.route:
			pts.append(q + off)
		c.draw_polyline(pts, Color(0, 0, 0, 0.6), 6.0 * k, true)
		c.draw_polyline(pts, col, 3.5 * k, true)
	for l: Dictionary in view.landmarks:
		var q := Vector2(l.screen[0], l.screen[1]) + off
		var r := 6.0 * k
		var dia := PackedVector2Array([q + Vector2(0, -r), q + Vector2(r, 0), q + Vector2(0, r), q + Vector2(-r, 0)])
		c.draw_colored_polygon(dia, WAYPOINT)
		c.draw_polyline(PackedVector2Array([dia[0], dia[1], dia[2], dia[3], dia[0]]), Color(0.1, 0.1, 0.1), 1.5 * k)
		if bool(l.hero) or model.zoom_i > 0:
			_text(c, k, font, q + Vector2(r + 4 * k, 5 * k), str(l.name), int(14 * k), INK)
	if view.waypoint != null:
		var q := Vector2(view.waypoint.screen[0], view.waypoint.screen[1]) + off
		var col := WAYPOINT if str(view.waypoint.kind) == "waypoint" else OBJECTIVE
		c.draw_line(q, q + Vector2(0, -22 * k), Color(0.1, 0.1, 0.1), 3.0 * k)
		c.draw_circle(q + Vector2(0, -24 * k), 8.0 * k, Color(0.1, 0.1, 0.1))
		c.draw_circle(q + Vector2(0, -24 * k), 6.0 * k, col)
		c.draw_circle(q, 3.0 * k, col)
	if view.player != null:
		var q := Vector2(view.player.screen[0], view.player.screen[1]) + off
		var r := 10.0 * k
		var xf := Transform2D(float(view.player.heading), q)
		var pts := PackedVector2Array([Vector2(0, -r * 1.5), Vector2(r, r), Vector2(0, r * 0.45), Vector2(-r, r)])
		var tp := xf * pts
		c.draw_circle(q, r * 1.8, Color(1, 1, 1, 0.8))
		c.draw_colored_polygon(tp, PLAYER)
		c.draw_polyline(PackedVector2Array([tp[0], tp[1], tp[2], tp[3], tp[0]]), Color(0.1, 0.1, 0.1), 1.5 * k)
	for mk: Dictionary in view.get("marks", []):
		var q := Vector2(mk.screen[0], mk.screen[1]) + off
		flag(c, q, k, s.explore.COLOUR)
		_text(c, k, font, q + Vector2(10 * k, -10 * k), str(mk.name), int(15 * k), INK)
	var sel: Dictionary = s.explore.selected
	if not sel.is_empty():
		var q: Vector2 = model.to_screen(s.data.world_to_px(sel.at)) + off
		if str(sel.kind) == "giver":
			q += Vector2(0, -30 * k)
		elif str(sel.kind) == "custom":
			q += Vector2(0, -12 * k)
		c.draw_arc(q, 16.0 * k, 0.0, TAU, 32, Color(0.05, 0.05, 0.06, 0.9), 5.0 * k, true)
		c.draw_arc(q, 16.0 * k, 0.0, TAU, 32, INK, 2.5 * k, true)
	for m: Dictionary in view.missions:
		# a marigold pin with the lead's letter on a stem, so the place under it (often the player) still shows
		var q := Vector2(m.screen[0], m.screen[1]) + off
		var head := q + Vector2(0, -30 * k)
		c.draw_line(q, head, Color(0.1, 0.1, 0.1), 3.0 * k)
		c.draw_circle(q, 3.5 * k, OBJECTIVE)
		c.draw_circle(head, 13.0 * k, Color(0.1, 0.1, 0.1))
		c.draw_circle(head, 11.0 * k, OBJECTIVE)
		var letter := Model.lead_letter(str(m.lead))
		var w := font.get_string_size(letter, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x
		c.draw_string(font, head + Vector2(-w * 0.5, fs * 0.36), letter, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, Color(0.1, 0.1, 0.1))


## A custom marker: a pole from the point with a pennant at its top, in `col`, outlined dark.
static func flag(c: CanvasItem, q: Vector2, k: float, col: Color) -> void:
	var top := q + Vector2(0, -22 * k)
	var pen := PackedVector2Array([top, top + Vector2(13 * k, 5 * k), top + Vector2(0, 10 * k)])
	c.draw_line(q, top, Color(0.05, 0.05, 0.06), 4.0 * k)
	c.draw_line(q, top, col, 2.0 * k)
	c.draw_colored_polygon(pen, col)
	c.draw_polyline(PackedVector2Array([pen[0], pen[1], pen[2], pen[0]]), Color(0.05, 0.05, 0.06), 1.5 * k)
	c.draw_circle(q, 3.0 * k, col)


static func _districts(c: Control, s: Node, off: Vector2, font: Font, fs: int) -> void:
	var model: RefCounted = s.model
	var data: RefCounted = s.data
	var k: float = s._k
	var open_codes: Array = s._open_codes()
	for d: Dictionary in data.districts:
		var on := open_codes.has(str(d.code))
		var tiles := {}
		for t: Array in d.tiles:
			tiles[Vector2i(int(t[0]), int(t[1]))] = true
		for key: Vector2i in tiles:
			var px: Array = data.tile_px([key.x, key.y])
			var a: Vector2 = model.to_screen(px[0]) + off
			var b: Vector2 = model.to_screen(px[1]) + off
			c.draw_rect(Rect2(a, b - a), OPEN_FILL if on else SHUT_FILL)
			var edge := OPEN_EDGE if on else SHUT_EDGE
			if not tiles.has(key + Vector2i(0, -1)):
				c.draw_line(a, Vector2(b.x, a.y), edge, 1.5 * k)
			if not tiles.has(key + Vector2i(0, 1)):
				c.draw_line(Vector2(a.x, b.y), b, edge, 1.5 * k)
			if not tiles.has(key + Vector2i(-1, 0)):
				c.draw_line(a, Vector2(a.x, b.y), edge, 1.5 * k)
			if not tiles.has(key + Vector2i(1, 0)):
				c.draw_line(Vector2(b.x, a.y), b, edge, 1.5 * k)
	for d: Dictionary in (s.view as Dictionary).districts:
		var q := Vector2(d.screen[0], d.screen[1]) + off
		var name := Words.word("map_district_" + str(d.code))
		var w := font.get_string_size(name, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x
		_text(c, k, font, q + Vector2(-w * 0.5, 0), name, fs, INK if bool(d.open) else DIM)
		if not bool(d.open):
			var sub := Words.word("map_closed")
			var w2 := font.get_string_size(sub, HORIZONTAL_ALIGNMENT_LEFT, -1, int(13 * k)).x
			_text(c, k, font, q + Vector2(-w2 * 0.5, 16 * k), sub, int(13 * k), DIM)


## Text with a dark outline so it reads on the map.
static func _text(c: Control, k: float, font: Font, at: Vector2, text: String, size: int, col: Color) -> void:
	c.draw_string_outline(font, at, text, HORIZONTAL_ALIGNMENT_LEFT, -1, size, maxi(2, int(3 * k)), Color(0.05, 0.05, 0.06, 0.9))
	c.draw_string(font, at, text, HORIZONTAL_ALIGNMENT_LEFT, -1, size, col)
