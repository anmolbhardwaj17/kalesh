## The world prompt's button ring (P2-1118, reader round 2026-12-10; caption_and_prompt.png "OPEN FOR LUCIA"): a thick
## pure white stroke over a dark disc, a soft dark halo outside it so it reads on a pale roof, and the glyph inside: the
## key letter (a child Label "Key", set by hud_prompt.gd) for a key ring, or the four pad button dots with the pressed
## one filled for a pad ring. Drawn in code, never tinted: the HUD hour tint and the world light never touch it.
extends Control

## Stroke width, disc and halo as shares of the diameter (the reference stroke is about a ninth of the ring).
const STROKE := 0.12
const DISC_ALPHA := 0.66
const HALO := [[0.20, 0.10], [0.13, 0.16], [0.07, 0.24]]
const WHITE := Color(1, 1, 1, 1)
## The pad dots: offset from the centre and radius as shares of the ring radius, by ring id.
const PAD_DOTS := {"pad_north": Vector2(0, -1), "pad_east": Vector2(1, 0), "pad_south": Vector2(0, 1), "pad_west": Vector2(-1, 0)}
const DOT_AT := 0.36
const DOT_R := 0.15

## The ring id: key_ring, or pad_north, pad_east, pad_south, pad_west.
var ring := "key_ring":
	set(v):
		if v != ring:
			ring = v
			queue_redraw()


func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	resized.connect(queue_redraw)


func _draw() -> void:
	var d := minf(size.x, size.y)
	if d <= 0.0:
		return
	var c := size * 0.5
	var r := d * 0.5
	var w := maxf(2.0, d * STROKE)
	# P2-1124: a ring wider than it is tall (a hint's long key name, "Shift") is a pill with the same stroke and halo
	if size.x > size.y + 1.0 and not PAD_DOTS.has(ring):
		_pill(d, w)
		return
	for h: Array in HALO:
		draw_circle(c, r + d * float(h[0]), Color(0, 0, 0, float(h[1])), true, -1.0, true)
	draw_circle(c, r - w * 0.5, Color(0.04, 0.04, 0.05, DISC_ALPHA), true, -1.0, true)
	draw_arc(c, r - w * 0.5, 0.0, TAU, 64, WHITE, w, true)
	if PAD_DOTS.has(ring):
		for id: String in PAD_DOTS:
			var p: Vector2 = c + (PAD_DOTS[id] as Vector2) * r * DOT_AT * 1.25
			if id == ring:
				draw_circle(p, r * DOT_R * 1.35, WHITE, true, -1.0, true)
			else:
				draw_arc(p, r * DOT_R, 0.0, TAU, 24, Color(1, 1, 1, 0.55), maxf(1.0, d * 0.03), true)


## The pill: the halo layers, the dark disc and the white stroke as rounded boxes of the control's size.
func _pill(d: float, w: float) -> void:
	for h: Array in HALO:
		var g := d * float(h[0])
		_box(Rect2(-Vector2(g, g), size + Vector2(g, g) * 2.0), Color(0, 0, 0, float(h[1])), 0.0, d * 0.5 + g)
	_box(Rect2(Vector2.ZERO, size).grow(-w * 0.5), Color(0.04, 0.04, 0.05, DISC_ALPHA), 0.0, d * 0.5 - w * 0.5)
	_box(Rect2(Vector2.ZERO, size), Color(0, 0, 0, 0), w, d * 0.5, WHITE)


func _box(r: Rect2, fill: Color, border: float, radius: float, edge := Color(0, 0, 0, 0)) -> void:
	var st := StyleBoxFlat.new()
	st.bg_color = fill
	st.draw_center = fill.a > 0.0
	st.set_corner_radius_all(int(round(radius)))
	st.anti_aliasing = true
	if border > 0.0:
		st.set_border_width_all(int(round(border)))
		st.border_color = edge
	draw_style_box(st, r)
