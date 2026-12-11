## The HUD's text groups (P2-1124, owner direction 2026-12-10; the HUD reference doc in harness/design, section "Owner
## direction 2026-12-10"; split from hud.gd): the objective tracker with the mission timer under it and the vitals top
## left, the goal banner top centre, the money top right (placed by hud_wanted.gd top_right()) and the speed bottom
## right. Each is drawn in the look kit (hud_style.gd): white text with the soft stacked shadow and no panel, as GTA VI
## draws its text on the world; the money, the timer and the speed in the kit's numerals. Layout, timings and modes
## are the ones built in P2-1099 to P2-1101; only the drawing changed.
## look() is the debug read of the look (hud('info').look): panels drawn and the font family of every text group.
extends RefCounted

const Style := preload("res://ui/hud/hud_style.gd")
const Model := preload("res://ui/hud/hud_model.gd")
const Words := preload("res://ui/hud/hud_words.gd")
const Motion := preload("res://ui/hud/hud_motion.gd")

## The vitals bar under its label (px at 1080p): a white fill over a soft dark track, no panel.
const VITALS_BAR_H := 5.0
const TRACK := Color(0.0, 0.0, 0.0, 0.42)
const FILL := Color(0.96, 0.96, 0.95, 1.0)
## The clear room between the compass (its markers' distance texts) and the goal banner's title, px at 1080p beyond
## the HUD gap (P2-1125, reader 2026-12-11: the "40 m" sat almost on the title).
const BANNER_ROOM := 18.0
## The tracker goal wraps past this width (px at 1080p).
const GOAL_MAX_W := 520.0
## The groups whose panels must stay 0 (hud('info').look.greyPanels counts them).
const NO_PANEL := ["tracker", "timer", "money", "speed", "hints"]


## Styles a label with a kit style at scale k, once per style and scale (a LabelSettings each change, not each frame).
static func use(l: Label, style: String, k: float) -> void:
	var key := "%s@%.3f@%.1f" % [style, k, Style.day_now]
	if str(l.get_meta("kit", "")) == key:
		return
	Style.apply(l, style, k)
	l.set_meta("kit", key)


## The width in px a label's own font gives a text.
static func text_w(l: Label, text: String) -> float:
	var ls := l.label_settings
	if ls != null and ls.font != null:
		return ls.font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, ls.font_size).x
	return l.get_theme_font("font").get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, l.get_theme_font_size("font_size")).x


## No panel, no padding: the text sits on the world (the group's rect is its text).
static func bare(p: PanelContainer) -> void:
	if not (p.get_theme_stylebox("panel") is StyleBoxEmpty):
		p.add_theme_stylebox_override("panel", StyleBoxEmpty.new())


## Top left: the tracker (title and goal), the timer under it, the vitals under them, through h.motion.
## P2-1159 (R-139, R-236, class of R-190): every goal text drawn reads the current objective: the tracker's words are
## the model's goal whenever the tracker draws (entering, shown or fading out), and the timer shows only while the
## current objective has one, with its own seconds; it never stays drawn with the last objective's value. The stack
## keeps its groups apart through the motion module's room rule (hud_motion.gd room(), R-218): the timer sits under
## the tracker's whole height while the tracker draws, the vitals under the timer's while it draws.
static func top_left(h: CanvasLayer, mx: float, my: float, gap: float) -> void:
	var k: float = h.k
	# one goal text at a time (P2-1125, decisions.md 2026-12-11): the tracker comes back only once the banner is gone
	var obj_on: bool = h.model.tracker_visible() and h.motion.alpha("banner") <= 0.0
	h.motion.want("objective", obj_on, obj_on)
	# a cleared goal (a pass or a quit) keeps its last words for the fade out
	if h.motion.drawn("objective") and (obj_on or h.model.goal != ""):
		goal_words(h, k)
	h._apply("objective", h._tracker, Vector2(mx, my))
	var obj_a: float = h.motion.alpha("objective")
	var y: float = my + h.motion.room("objective") * (h._tracker.size.y + gap)
	var tleft: float = h.model.timer_shown(h._mission_timer())
	var timer_on: bool = tleft >= 0.0 and (h.model.tracker_on or h.model.banner_visible())
	var timer_a: float = maxf(obj_a, h.motion.alpha("banner")) if timer_on else 0.0
	if timer_on:
		bare(h._timer)
		use(h._timer_label, "timer", k)
		h._timer_label.text = Model.fmt_timer(tleft)
		h._timer.size = Vector2.ZERO
		h._timer.size = h._timer.get_combined_minimum_size()
	h._timer_held = timer_on and timer_a > 0.0
	h._timer.visible = h._timer_held
	h._timer.modulate.a = timer_a
	h._timer.position = Vector2(mx, y) + h.motion.offset("objective") * k
	h._timer_room = Motion.room_step(h._timer_room, h._timer_held, h.get_process_delta_time())
	y += h._timer_room * (h._timer.size.y + gap)
	_vitals(h, mx, y)


## The tracker's words from the model (the current objective's title and goal) and its size.
static func goal_words(h: CanvasLayer, k: float) -> void:
	bare(h._tracker)
	use(h._tracker_title, "title", k)
	use(h._tracker_goal, "goal", k)
	h._tracker_title.text = str(h.model.title).to_upper()
	h._tracker_title.visible = h.model.title != ""
	h._tracker_goal.text = h.model.goal
	h._tracker_goal.custom_minimum_size = Vector2.ZERO
	h._tracker_goal.custom_minimum_size.x = minf(text_w(h._tracker_goal, h.model.goal) + 2.0, GOAL_MAX_W * k)
	h._tracker.size = Vector2.ZERO
	h._tracker.size = h._tracker.get_combined_minimum_size()


static func _vitals(h: CanvasLayer, mx: float, y: float) -> void:
	var k: float = h.k
	var hit: bool = h._last_health >= 0.0 and h._health_source == h._last_source and absf(h.model.health - h._last_health) > 0.0005
	h._last_health = h.model.health
	h._last_source = h._health_source
	if hit:
		h.motion.poke("vitals")
	var hurt: bool = h.model.health < 0.999
	h.motion.want("vitals", hurt or not h.motion.calm("vitals"), true, hit)
	var vs := Vector2(h.VITALS_W * k, h.VITALS_H * k)
	if h.motion.group("vitals").want:
		use(h._vitals_label, "title", k)
		h._vitals_label.text = Words.word("hud_vehicle_health" if h._health_source == "vehicle" else "hud_health")
		h._vitals.size = vs
		h._vitals_panel.visible = false
		h._vitals_label.position = Vector2.ZERO
		h._vitals_label.size = Vector2(vs.x, 22 * k)
		var bar := Rect2(0.0, 26 * k, vs.x, VITALS_BAR_H * k)
		h._vitals_bg.color = TRACK
		h._vitals_bg.position = bar.position
		h._vitals_bg.size = bar.size
		h._vitals_fill.color = FILL
		h._vitals_fill.position = bar.position
		h._vitals_fill.size = Vector2(bar.size.x * h.model.health, bar.size.y)
	h._apply("vitals", h._vitals, Vector2(mx, y))


## Top centre: the goal banner under the compass slot.
static func banner(h: CanvasLayer, gap: float) -> void:
	var k: float = h.k
	# a new goal waits for the tracker's exit (one goal text at a time, P2-1125)
	var ban_on: bool = h.model.banner_visible() and h.motion.alpha("objective") <= 0.0
	h.motion.want("banner", ban_on, ban_on)
	# its words are the current goal whenever it draws (P2-1159), and stay as they were only once the goal is cleared
	if ban_on or (h.motion.drawn("banner") and h.model.goal != ""):
		bare(h._banner)
		use(h._banner_title, "title", k)
		use(h._banner_goal, "banner", k)
		h._banner_title.text = str(h.model.title).to_upper()
		h._banner_title.visible = h.model.title != ""
		h._banner_goal.text = h.model.goal
		h._banner.size = Vector2.ZERO
		h._banner.size = h._banner.get_combined_minimum_size()
	var sc: Vector2 = h.screen
	var under: float = (h.slots.compass as Rect2).end.y
	h._apply("banner", h._banner, Vector2((sc.x - h._banner.size.x) * 0.5, under + gap + BANNER_ROOM * k))
	# its slide in from the top edge (slidePx, more than the gap) never reaches up into the compass (P2-1125)
	h._banner.position.y = maxf(h._banner.position.y, under)


## The money's words and size (top right; hud_wanted.gd top_right() places it): the balance in the kit's numerals and
## the change beside it while it shows.
static func money(h: CanvasLayer) -> void:
	var k: float = h.k
	bare(h._money)
	use(h._money_label, "money", k)
	var d: int = h.model.money_to - h.model.money_from
	h._money_label.text = money_text(Words.word("hud_rupee"), h.model.money_value(), d, h.model.money_visible())
	h._money.size = Vector2.ZERO
	h._money.size = h._money.get_combined_minimum_size()


## The money's words: "Rs 1,24,500", with the change "  +120" while it shows. Pure.
static func money_text(rupee: String, value: int, change: int, with_change: bool) -> String:
	var s := "%s %s" % [rupee, Model.fmt_money(value)]
	if with_change:
		s += "  %s%s" % ["+" if change >= 0 else "-", Model.fmt_money(absi(change))]
	return s


## Bottom right: the speed in a vehicle (numerals and the unit), on the safe margin.
static func speed(h: CanvasLayer, mx: float, my: float, driving: bool) -> void:
	var k: float = h.k
	h.motion.want("speed", driving, driving)
	if driving:
		bare(h._speed)
		use(h._speed_num, "speed", k)
		use(h._speed_unit, "title", k)
		h._speed_num.text = str(h.kmh_now)
		h._speed_unit.text = Words.word("hud_kmh")
		h._speed.size = Vector2.ZERO
		h._speed.size = h._speed.get_combined_minimum_size()
	var sc: Vector2 = h.screen
	h._apply("speed", h._speed, Vector2(sc.x - mx - h._speed.size.x, sc.y - my - h._speed.size.y))


## --- the debug read -------------------------------------------------------------------------------------------------

## The panels a control draws: 1 for a visible ColorRect or a panel style with a coloured background, else 0.
static func panels_of(c: Control) -> int:
	if c == null:
		return 0
	if c is ColorRect:
		return 1 if c.visible and (c as ColorRect).color.a > 0.01 else 0
	if c is PanelContainer or c is Panel:
		var sb := c.get_theme_stylebox("panel")
		if sb is StyleBoxFlat and (sb as StyleBoxFlat).bg_color.a > 0.01:
			return 1
		if sb is StyleBoxTexture:
			return 1
	return 0


## The kit family of a label's font ("Figtree", "Oswald", "Russo One"), or "default" / the font's own name when it is
## not a kit font.
static func family_of(l: Label) -> String:
	var f: Font = l.label_settings.font if l.label_settings != null else null
	if f == null:
		return "default"
	while f is FontVariation and (f as FontVariation).base_font != null:
		f = (f as FontVariation).base_font
	var n := f.get_font_name()
	for role: String in Style.FONTS:
		var fam := str(Style.FONTS[role].family)
		if n.begins_with(fam):
			return fam
	return n if n != "" else "default"


## Whether a family is one of the kit's. Pure.
static func is_kit(family: String) -> bool:
	for role: String in Style.FONTS:
		if str(Style.FONTS[role].family) == family:
			return true
	return false


static func _group(panels: int, labels: Array) -> Dictionary:
	var fams := []
	var off := []
	for l: Label in labels:
		var fam := family_of(l)
		if not fams.has(fam):
			fams.append(fam)
		if not is_kit(fam):
			off.append(l.name)
	return {"panels": panels, "fonts": fams, "offKit": off}


## The look of every text group: {groups: {name: {panels, fonts, offKit}}, greyPanels (the panels of the tracker,
## timer, money, speed and hints), offKit (group/label names not in a kit font)}. The phone card keeps its frosted card
## (panels 1, frosted true).
static func look(h: CanvasLayer) -> Dictionary:
	var g := {
		"tracker": _group(panels_of(h._tracker), [h._tracker_title, h._tracker_goal]),
		"timer": _group(panels_of(h._timer), [h._timer_label]),
		"money": _group(panels_of(h._money), [h._money_label]),
		"speed": _group(panels_of(h._speed), [h._speed_num, h._speed_unit]),
		"banner": _group(panels_of(h._banner), [h._banner_title, h._banner_goal]),
		"vitals": _group(panels_of(h._vitals_panel), [h._vitals_label]),
		"hints": _group(h.hints.panels(), h.hints.all_labels()),
	}
	var gv: Node = h.get_node_or_null("/root/Givers")
	var card: Variant = gv.get("card") if gv != null else null
	if card is CanvasLayer and card.has_method("look"):
		var cl: Dictionary = card.look()
		g["phone"] = _group(int(cl.panels), cl.labels)
		g.phone["frosted"] = cl.frosted
		g.phone["header"] = cl.header
	var note: Node = h.get_tree().root.find_child("SaveNote", true, false)
	if note != null and note.has_method("look"):
		var nl: Dictionary = note.look()
		g["saved"] = _group(int(nl.panels), nl.labels)
		g.saved["shown"] = nl.shown
	var grey := 0
	for n: String in NO_PANEL:
		grey += int(g[n].panels)
	var off := []
	for n: String in g:
		for l: String in g[n].offKit:
			off.append("%s/%s" % [n, l])
	return {"groups": g, "greyPanels": grey, "offKit": off}
