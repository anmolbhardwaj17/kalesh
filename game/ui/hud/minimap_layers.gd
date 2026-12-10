## The minimap's drawn layers (P2-1119, split out of minimap.gd in P2-1120): Overlay draws the marks (the kit's icons,
## a stop's name) and the player arrow in its dark disc inside the clipped frame; Top draws the destination dot and the
## north disc over the panel's edge (not clipped). minimap.gd fills their fields each frame; nothing here reads the game.
## Statics: place (the marks' layout off the keep-outs) and road_mesh (the roads near the player as one mesh).
extends RefCounted

const Style := preload("res://ui/hud/hud_style.gd")
const Model := preload("res://ui/hud/minimap_model.gd")
## The stop dot's and the giver and custom discs' icon sizes (px at 1080p), the kit icon of each mark kind
## (hud_style.gd ICONS) and a custom marker's colour when it has none.
const STOP_PX := 24.0
const DISC_PX := 22.0
const MARK_ICONS := {"giver": "giver_talk", "custom": "custom_flag", "stop": "waypoint_dot"}
const WAYPOINT := Color(0.97, 0.97, 0.95)
## Each road class's grey (the panel's road tint, Model.road_tint, multiplies it): main roads and decks full, small
## roads and footways a soft step down.
const ROAD_MAIN := Color(1.0, 1.0, 1.0)
const ROAD_SMALL := Color(0.9, 0.9, 0.9)
const ROAD_FOOT := Color(0.8, 0.8, 0.8)
const ROAD_DECK := Color(1.0, 1.0, 1.0)
const MAIN_CLS := ["motorway", "trunk", "primary", "secondary", "tertiary", "motorway_link", "trunk_link", "primary_link",
	"secondary_link", "tertiary_link"]
## Roads draw wider than their real width (a soft wide band as in the reference) with a soft fringe (px at 1080p).
const ROAD_WIDEN := 1.5
const ROAD_FRINGE_PX := 1.6
## The dark of the discs.
const DISC := Color(0.06, 0.06, 0.08, 0.97)
const DISC_RIM := Color(1, 1, 1, 0.3)


## The marks and the arrow, in map px (not turned with the map).
class Overlay extends Control:
	var arrow_at := Vector2.ZERO
	var arrow_rot := 0.0
	var arrow_r := 8.0
	var arrow_disc := 12.0
	var tint := Color(0, 0, 0, 0)
	## [{kind, rect, tex, colour, label, at (the label's baseline)}] (P2-1120).
	var marks: Array = []
	var font: Font
	var label_px := 13
	## The dashed way on from a route that ends short of its goal (P2-1120): {from, to} map px or {}; its colour; the
	## HUD scale.
	var cont := {}
	var cont_col := Color.WHITE
	var k := 1.0

	func _draw() -> void:
		if tint.a > 0.0:
			draw_rect(Rect2(Vector2.ZERO, size), tint)
		if not cont.is_empty():
			_dashes(cont.from, cont.to)
		for m: Dictionary in marks:
			var r: Rect2 = m.rect
			var tex: Texture2D = m.tex
			var ir: Rect2 = m.icon
			if m.kind == "custom":
				var c := ir.get_center()
				var rr := ir.size.x * 0.5
				draw_circle(c, rr * 0.78, Color(0, 0, 0, 0.35))
				draw_circle(c, rr * 0.68, m.colour)
				if tex != null:
					var dark: bool = Style.luminance(m.colour) > 0.6
					draw_texture_rect(tex, ir.grow(-rr * 0.22), false, Color(0.08, 0.08, 0.1) if dark else Color.WHITE)
			elif tex != null:
				draw_texture_rect(tex, ir, false)
			if str(m.label) != "":
				var f := font if font != null else ThemeDB.fallback_font
				draw_string_outline(f, m.at, str(m.label), HORIZONTAL_ALIGNMENT_LEFT, -1, label_px, 3, Color(0, 0, 0, 0.55))
				draw_string(f, m.at, str(m.label), HORIZONTAL_ALIGNMENT_LEFT, -1, label_px, Style.TEXT)
		# P2-1119: the white arrow in a small dark disc with a thin light rim
		draw_circle(arrow_at, arrow_disc + 1.0, DISC_RIM)
		draw_circle(arrow_at, arrow_disc, DISC)
		var f := Vector2(0, -1).rotated(arrow_rot)
		var rt := Vector2(-f.y, f.x)
		var r2 := arrow_r
		var pts := PackedVector2Array([arrow_at + f * r2 * 0.95, arrow_at - f * r2 * 0.7 + rt * r2 * 0.72, arrow_at - f * r2 * 0.3,
			arrow_at - f * r2 * 0.7 - rt * r2 * 0.72])
		draw_colored_polygon(pts, Style.TEXT)


	## Dashes from a route's end to the goal dot: thinner and softer than the route, faded near the arrow as it is.
	func _dashes(a: Vector2, b: Vector2) -> void:
		var d := b - a
		var l := d.length() - 7.0 * k
		if l <= 0.0:
			return
		var f := d / d.length()
		var s := 0.0
		while s < l:
			var p := a + f * s
			var q := a + f * minf(s + 9.0 * k, l)
			var al := 0.7 * Model.route_alpha(minf(p.distance_to(arrow_at), q.distance_to(arrow_at)), k)
			if al > 0.01:
				draw_line(p, q, Color(cont_col, al * 0.35), 9.0 * k, true)
				draw_line(p, q, Color(cont_col, al), 4.5 * k, true)
			s += 16.0 * k


## The north disc riding the panel's edge (not clipped by the frame).
class Top extends Control:
	var n_at := Vector2.INF
	var n_r := 10.0
	var font: Font
	## The destination dot (P2-1120): drawn here, over the edge, so a dot clamped onto the edge shows whole.
	var dest_at := Vector2.INF
	var dest_r := 7.0
	var dest_col := Color.WHITE

	func _draw() -> void:
		if dest_at.x < INF:
			draw_circle(dest_at, dest_r + 4.0, Color(dest_col, 0.22))
			draw_circle(dest_at, dest_r + 1.5, Color(0, 0, 0, 0.38))
			draw_circle(dest_at, dest_r, dest_col)
		if n_at.x >= INF:
			return
		draw_circle(n_at, n_r + 1.0, DISC_RIM)
		draw_circle(n_at, n_r, DISC)
		var f := font if font != null else ThemeDB.fallback_font
		var fs := int(round(n_r * 1.35))
		var w := f.get_string_size("N", HORIZONTAL_ALIGNMENT_LEFT, -1, fs)
		draw_string(f, n_at + Vector2(-w.x * 0.5, fs * 0.36), "N", HORIZONTAL_ALIGNMENT_LEFT, -1, fs, Style.TEXT)


## Places the raw marks [{kind, id, at (map px), clamped, label?, colour?, name?}] on a map of `size` at the HUD scale
## `k` (P2-1120): each the kit icon of its kind at its size, a stop's name to its right (left near the right edge), the
## rect moved off the arrow disc sideways (keep[0], side_off) and off every keep-out by the least move (settle).
## Answers {drawn (the Overlay's marks), marks, givers, custom, hints (the info rows), overlap {arrow, north, readout}
## (px of area left), labelPx}.
static func place(raw: Array, keep: Array, size: Vector2, k: float, f: Font) -> Dictionary:
	var drawn := []
	var marks_px := []
	var giver_px := []
	var custom_px := []
	var hint_px := []
	var over := {"arrow": 0.0, "north": 0.0, "readout": 0.0}
	var names := ["arrow", "north", "readout"]
	var bounds := Rect2(Vector2.ZERO, size)
	var lp := int(round(13.0 * k))
	for m: Dictionary in raw:
		var kind := str(m.kind)
		var px := (STOP_PX if kind == "stop" else DISC_PX) * k
		var at: Vector2 = m.at
		var icon := Rect2(at - Vector2(px, px) * 0.5, Vector2(px, px))
		var label := str(m.get("label", ""))
		var rect := icon
		var lw := 0.0
		# a stop's name to the right of its dot, or to the left when it would run off the panel
		var left := false
		if label != "":
			lw = f.get_string_size(label, HORIZONTAL_ALIGNMENT_LEFT, -1, lp).x
			left = icon.end.x + lw + 6.0 * k > size.x - 4.0 * k
			var lx := icon.position.x - lw - 4.0 * k if left else icon.end.x + 2.0 * k
			rect = icon.merge(Rect2(Vector2(lx, at.y - lp * 0.6), Vector2(lw + 2.0 * k, lp * 1.2)))
		# off the arrow disc sideways first (keep[0]), then the least move off every keep-out
		var placed := Model.settle(Model.side_off(rect, keep[0]) if not keep.is_empty() else rect, keep, bounds)
		var mv := placed.position - rect.position
		icon.position += mv
		var tex := Style.icon(str(MARK_ICONS[kind]))
		var lat := Vector2(icon.position.x - lw - 3.0 * k if left else icon.end.x + 3.0 * k, icon.get_center().y + lp * 0.36)
		drawn.append({"kind": kind, "rect": placed, "icon": icon, "tex": tex, "colour": m.get("colour", WAYPOINT), "label": label, "at": lat})
		for i in keep.size():
			var nm: String = names[i] if i < names.size() else "other"
			over[nm] = float(over.get(nm, 0.0)) + Model.overlap(placed, keep[i])
		var c := icon.get_center()
		var pos := [snappedf(c.x, 0.1), snappedf(c.y, 0.1)]
		marks_px.append({"kind": kind, "id": str(m.id), "icon": MARK_ICONS[kind], "loaded": tex != null,
			"texPath": tex.resource_path if tex != null else "", "rect": [snappedf(placed.position.x, 0.1), snappedf(placed.position.y, 0.1),
			snappedf(placed.size.x, 0.1), snappedf(placed.size.y, 0.1)], "moved": snappedf(mv.length(), 0.1)})
		match kind:
			"giver":
				giver_px.append({"id": str(m.id), "pos": pos})
			"custom":
				custom_px.append({"id": str(m.id), "name": str(m.get("name", "")), "pos": pos, "clamped": bool(m.clamped)})
			"stop":
				hint_px.append({"key": str(m.id), "pos": pos, "clamped": bool(m.clamped)})
	for nm: String in over:
		over[nm] = snappedf(float(over[nm]), 0.01)
	return {"drawn": drawn, "marks": marks_px, "givers": giver_px, "custom": custom_px, "hints": hint_px, "overlap": over, "labelPx": lp}


## The roads near the player as one mesh in world plan metres (a quad a segment, a little longer to close the joints;
## UV.x -1 to 1 across, UV.y the solid share of the half width for minimap_roads.gdshader): smaller roads first, decks
## last, so the main roads and the flyovers draw on top. `min_w` and `fringe` in metres. Null for no road.
static func road_mesh(rows: Array, min_w: float, fringe: float) -> ArrayMesh:
	var verts := PackedVector2Array()
	var cols := PackedColorArray()
	var uvs := PackedVector2Array()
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
	if verts.is_empty():
		return null
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = verts
	arrays[Mesh.ARRAY_COLOR] = cols
	arrays[Mesh.ARRAY_TEX_UV] = uvs
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	return mesh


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
