## The usable dots and the object prompt of the HUD (P2-1148, split from hud.gd to keep it under the 600 line limit,
## closes R-179; the logic is the one P2-1099 and P2-1118 built there). For the autoload Hud `h`: show() draws the dots
## within 6 m and the prompt beside its target (hud_prompt.gd stand()), or at the bottom centre fallback, through the
## motion module's "prompts" group; blocks() is the drawn groups a prompt keeps off; on_screen() a world point inside
## the safe area.
extends RefCounted

const Model := preload("res://ui/hud/hud_model.gd")
const Prompt := preload("res://ui/hud/hud_prompt.gd")
const Info := preload("res://ui/hud/hud_info.gd")


static func show(h: CanvasLayer) -> void:
	var cam := h.get_viewport().get_camera_3d()
	var pts := PackedVector2Array()
	var p: Dictionary = h.usables.prompt
	for i: Dictionary in Prompt.dot_items(h.usables.dots):
		if not p.is_empty() and str(i.id) == str(p.id):
			continue
		var s: Variant = on_screen(h, cam, i.anchor)
		if s != null:
			pts.append(s)
	h._dots.r = 5.0 * h.k
	h._dots.modulate.a = h.hints.model.opacity() if h.motion.mode_of("prompts") != "off" else 0.0
	h._dots.pts = pts
	h._dots.queue_redraw()
	var on := not p.is_empty()
	var new_target: bool = on and str(p.id) != h._prompt_id
	h._prompt_id = str(p.id) if on else ""
	h.motion.want("prompts", on, on, new_target)
	if not on:
		if not h.motion.drawn("prompts"):
			h.prompt_at = ""
			h.prompt_geo = {}
		h._apply("prompts", h._prompt, h._prompt_base)
		h._prompt.modulate.a *= h.hints.model.opacity()
		return
	Prompt.fill_rows(h._prompt_rows, p.verbs, str(p.name), h.k, h.pad_in_use)
	h._prompt.size = Vector2.ZERO
	var size: Vector2 = h._prompt.get_combined_minimum_size()
	h._prompt.size = size
	var target: Variant = p.get("target", p.anchor)
	var s2: Variant = on_screen(h, cam, target)
	var mg := Model.margin(h.screen)
	var pos := Vector2.ZERO
	h.prompt_geo = {}
	if s2 != null:
		h.prompt_at = "object"
		h.prompt_geo = Prompt.stand(cam, p, s2, size, h.k, h.screen, mg, h.player_node() if h.mode == "foot" else null)
		pos = Prompt.keep_out((h.prompt_geo.pos as Vector2), size, blocks(h), h.screen, mg).round()
	else:
		h.prompt_at = "fallback"
		pos = Vector2((h.screen.x - size.x) * 0.5, h.base_y - size.y).round()
	h._prompt_base = pos
	h._apply("prompts", h._prompt, pos)
	h._prompt.modulate.a *= h.hints.model.opacity()


## The drawn HUD groups a prompt on its object keeps off (P2-1125): every visible group's rect but the prompt's own and
## the caption's (the caption keeps off the prompt).
static func blocks(h: CanvasLayer) -> Array:
	var out := []
	var rects := Info.group_rects(h)
	for n: String in Info.visible_names(h):
		if n == "prompts" or n == "subtitles":
			continue
		var r: Rect2 = rects.get(n, Rect2())
		if r.size.x > 0.0 and r.size.y > 0.0:
			out.append(r)
	return out


## A world point on screen inside the safe area, or null (behind the camera or outside).
static func on_screen(h: CanvasLayer, cam: Camera3D, at: Variant) -> Variant:
	if cam == null or not (at is Vector3) or cam.is_position_behind(at):
		return null
	var s := cam.unproject_position(at)
	var k: float = h.k
	var screen: Vector2 = h.screen
	var safe := Rect2(Vector2(Model.MARGIN_X, Model.MARGIN_Y) * k, screen - Vector2(Model.MARGIN_X, Model.MARGIN_Y) * 2.0 * k)
	return s if safe.has_point(s) else null
