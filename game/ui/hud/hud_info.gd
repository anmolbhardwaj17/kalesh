## The HUD's debug read (P2-1099, split from hud.gd): hud('info') for the autoload Hud `h`. Every element {visible,
## text, value, rect: [x, y, w, h]}, the frame numbers of the checkable rules (coverage, margins, the centre box, the
## smallest text) and every group of the motion module with its corner, rect, alpha and mode (docs/GAME_HOOKS.md "HUD").
extends RefCounted

const Model := preload("res://ui/hud/hud_model.gd")
const Words := preload("res://ui/hud/hud_words.gd")
const Prompt := preload("res://ui/hud/hud_prompt.gd")
const Text := preload("res://ui/hud/hud_text.gd")
const Style := preload("res://ui/hud/hud_style.gd")


## Every element: {visible, text, value, rect: [x, y, w, h]} plus the frame numbers of the checkable rules.
static func info(h: CanvasLayer) -> Dictionary:
	var shown: bool = h.visible and h._root.visible
	var els := {
		"banner": _el(h._banner, h._banner_title.text + " | " + h._banner_goal.text, {"title": h.model.title, "goal": h.model.goal,
			"leftS": snappedf(h.model.banner_left, 0.01)}),
		"tracker": _el(h._tracker, h._tracker_title.text + " | " + h._tracker_goal.text, {"title": h.model.title, "goal": h.model.goal}),
		"timer": _el(h._timer, h._timer_label.text, snappedf(h.model.timer_shown(h._mission_timer()), 0.01)),
		"money": _el(h._money, h._money_label.text, {"shown": h.model.money_value(), "to": h.model.money_to, "from": h.model.money_from,
			"leftS": snappedf(h.model.money_left, 0.01)}),
		"prompt": _el(h._prompt, _prompt_text(h), {"target": str(h.usables.prompt.get("name", "")), "id": str(h.usables.prompt.get("id", "")),
			"distM": h.usables.prompt.get("dist"), "verbs": (h.usables.prompt.get("verbs", []) as Array).map(func(v: Dictionary) -> String: return str(v.verb)),
			"at": h.prompt_at, "opacity": snappedf(h._prompt.modulate.a if h._prompt.visible else 0.0, 0.001),
			"opacityScale": snappedf(h.hints.model.opacity(), 0.001)}.merged(_prompt_look(h))),
		"dots": {"visible": h._dots.is_visible_in_tree() and h._dots.pts.size() > 0, "text": "", "value": h._dots.pts.size(),
			"opacity": snappedf(h._dots.modulate.a, 0.001), "outline": true,
			"items": Prompt.dot_items(h.usables.dots).map(func(i: Dictionary) -> Dictionary: return {"id": i.id, "name": i.name, "distM": i.dist})},
		"health": _el(h._vitals, h._vitals_label.text, {"ratio": snappedf(h.model.health, 0.001), "calmS": snappedf(h.model.calm_t, 0.01),
			"source": h._health_source}),
		"speed": _el(h._speed, h._speed_num.text, h.kmh_now),
		"minimap": h.minimap.info(_font_px),
		"compass": h.compass.info(),
		"wanted": h.wanted.info(),
		"weapon": h.weapon.info(h.motion.info().get("weapon", {})),
		"hints": h.hints.info(),
	}
	var panels: Array = []
	var texts: Array = []
	for key in ["banner", "tracker", "timer", "money", "health", "speed", "hints"]:
		if els[key].visible:
			panels.append(_rect_of(els[key].rect))
	var with_slot := panels.duplicate()
	with_slot.append(h._map_slot.get_global_rect())
	for l in _labels(h):
		if l.is_visible_in_tree():
			texts.append({"text": l.text, "px": _font_px(l)})
	var min_px := INF
	for t: Dictionary in texts:
		min_px = minf(min_px, float(t.px))
	var m := Model.margins(with_slot, h.screen as Vector2)
	return {
		"visible": shown, "hidden": h.hidden, "layer": h.visible, "mode": h.mode, "screen": [h.screen.x, h.screen.y], "scale": snappedf(h.k, 0.001),
		"elements": els, "goals": h.model.goals,
		"frame": {"coverage": snappedf(Model.coverage(panels, h.screen), 0.0001), "coverageWithSlot": snappedf(Model.coverage(with_slot, h.screen), 0.0001),
			"centreClear": Model.centre_clear(panels, h.screen), "margins": {"left": m.left, "right": m.right, "top": m.top, "bottom": m.bottom},
			"minTextPx": min_px if min_px < INF else null, "texts": texts.size()},
		"words": Words.count(),
		"groups": groups(h),
		"layout": {"name": h.motion.layout, "changes": h.motion.layout_changes, "hintsLayout": h.hints.motion.layout,
			"hintsPops": h.hints.motion.pops},
		"slots": _slots(h),
		"motion": {"pops": h.motion.pops, "maxStep": snappedf(h.motion.max_step, 0.001), "reduced": h.motion.reduced,
			"enterMs": roundi(h.motion.enter_s * 1000.0), "exitMs": roundi(h.motion.exit_s * 1000.0), "wakeMs": roundi(h.motion.wake_s * 1000.0),
			"slidePx": h.motion.slide_px, "queueMs": roundi(h.motion.queue_s * 1000.0), "configErrors": h.config_errors},
		"visibleGroups": visible_names(h),
		"centreThird": _rect_arr(Model.centre_third(h.screen)),
		"inCentreThird": in_centre_third(h),
		# P2-1125: the drawn groups and the mission cards that draw over each other ([{a, b, px}], 0 wanted)
		"overlaps": Model.overlaps(drawn_rects(h)),
		# P2-1159: the text boxes drawn now that draw over each other, inside a group too ([{a, b, px}], 0 wanted)
		"textOverlaps": Model.overlaps(text_boxes(h)),
		"bottom": {"base": snappedf(h.base_y, 0.1), "feetY": snappedf(h.feet_y, 0.1), "foot": h.mode == "foot"},
		# P2-1124: panels and font families of every text group (hud_text.gd look())
		"look": Text.look(h),
		# P2-1188: the canvas draw calls of the main viewport's last frame (the HUD: the 3D world draws none) and what one
		# styled caption line's edge and text cost now (Style.edge_calls)
		"canvas": {"drawCalls": h.get_viewport().get_render_info(Viewport.RENDER_INFO_TYPE_CANVAS, Viewport.RENDER_INFO_DRAW_CALLS_IN_FRAME),
			"labelCalls": Style.edge_calls(Style.label_settings("caption", h.k)), "day": snappedf(Style.day_now, 0.01)},
	}


## Every HUD group (P2-1099): {corner (the reference table's), at (the h.screen third its rect's middle is in), rect,
## alpha, h.mode, want, phase, slide, calmS, pops, maxStep, moves, visible (alpha above 0.01)}.
static func groups(h: CanvasLayer) -> Dictionary:
	var out: Dictionary = h.motion.info()
	out["hints"] = h.hints.group_info()
	var rects := group_rects(h)
	for n: String in out:
		var r: Rect2 = rects.get(n, Rect2())
		var d: Dictionary = out[n]
		d["rect"] = _rect_arr(r)
		# a line (an empty slot of no height) still has its corner
		d["at"] = Model.region_of(r, h.screen) if r.size.x > 0.0 or r.size.y > 0.0 else ""
		d["visible"] = float(d.alpha) > 0.01
		if n == "prompts":
			d["on"] = h.prompt_at
	return out


## The h.screen rect of each group: its panel, or its reserved slot for the empty ones.
static func group_rects(h: CanvasLayer) -> Dictionary:
	var r := {
		"objective": h._tracker.get_global_rect().merge(h._timer.get_global_rect()) if h._timer.visible else h._tracker.get_global_rect(),
		"vitals": h._vitals.get_global_rect(),
		"banner": h._banner.get_global_rect(),
		"money": h._money.get_global_rect(),
		"minimap": h._map_slot.get_global_rect(),
		"prompts": h._prompt.get_global_rect(),
		"speed": h._speed.get_global_rect(),
	}
	for n: String in h.slots:
		r[n] = h.slots[n]
	# the weapon card's place at its full size while armed or drawn (its stack slot has no height while it is hidden,
	# P2-1123); unarmed with no card, the slot's line (P2-1124: the money and cards under it then start at its top)
	if h.slots.has("weapon"):
		var full: bool = h.weapon.id != "" or h.motion.alpha("weapon") > 0.0
		var ws: Vector2 = h.weapon.size
		r["weapon"] = Rect2((h.slots.weapon as Rect2).position, ws if full else Vector2(ws.x, 0.0))
	var gv: Node = h.get_node_or_null("/root/Givers")
	var card: Variant = gv.get("card") if gv != null else null
	r["notifications"] = card.rect() if card is CanvasLayer and card.has_method("rect") else Rect2()
	var subs: Node = h.get_node_or_null("/root/Subtitles")
	r["subtitles"] = subs.rect() if subs != null and subs.has_method("rect") else Rect2()
	return r


## hud('layout') (P2-1125): the lean read a play script samples 4 times a second: {visible, mode, screen, prompt (where
## the prompt stands: object, fallback or ""), visibleGroups, rects ({name: [x, y, w, h]} of drawn_rects), overlaps,
## inCentreThird, texts ({name: [x, y, w, h]} of text_boxes), textOverlaps (P2-1159)}.
static func layout(h: CanvasLayer) -> Dictionary:
	var drawn := drawn_rects(h)
	var texts := text_boxes(h)
	var rects := {}
	for n: String in drawn:
		rects[n] = _rect_arr(drawn[n])
	var shown: bool = h.visible and h._root.visible
	return {"visible": shown, "mode": h.mode, "screen": [h.screen.x, h.screen.y], "prompt": h.prompt_at,
		"visibleGroups": visible_names(h) if shown else [], "rects": rects, "overlaps": Model.overlaps(drawn),
		"inCentreThird": in_centre_third(h) if shown else [], "texts": _rects_arr(texts), "textOverlaps": Model.overlaps(texts)}


## The text boxes drawn now by name (P2-1159, R-141, R-218): each word line of the HUD's text groups (the tracker's
## title and goal, the timer, the banner's title and goal, the vitals label, the money, the speed), the caption
## (subtitles) and the mission start card, each while it draws (visible, alpha above 0.01 along its parents, words in
## it). Unlike drawn_rects (one rect a group) the lines of one group count apart, so a timer over its own tracker's
## goal line is an overlap.
static func text_boxes(h: CanvasLayer) -> Dictionary:
	var out := {}
	if h.visible and h._root.visible:
		var lines := {"trackerTitle": h._tracker_title, "trackerGoal": h._tracker_goal, "timer": h._timer_label,
			"bannerTitle": h._banner_title, "bannerGoal": h._banner_goal, "vitals": h._vitals_label, "money": h._money_label,
			"speed": h._speed}
		for n: String in lines:
			var c: Control = lines[n]
			var words: String = (c as Label).text if c is Label else "x"
			if c.is_visible_in_tree() and words.strip_edges() != "" and _alpha_of(c) > 0.01:
				var r := c.get_global_rect()
				if r.has_area():
					out[n] = r
		var subs: Node = h.get_node_or_null("/root/Subtitles")
		var sr: Rect2 = subs.rect() if subs != null and subs.has_method("rect") else Rect2()
		var sbox: Variant = subs.get("_box") if subs != null else null
		if sr.has_area() and (not (sbox is CanvasItem) or _alpha_of(sbox) > 0.01):
			out["subtitles"] = sr
	var cards: Node = h.get_node_or_null("/root/Cards")
	if cards != null and cards.has_method("start_rect"):
		var s: Variant = cards.start_rect()
		if s is Rect2 and (s as Rect2).has_area():
			out["startCard"] = s
	return out


## The alpha a control draws with: its modulate and self_modulate times every parent CanvasItem's modulate.
static func _alpha_of(c: CanvasItem) -> float:
	var a := c.self_modulate.a
	var n: Node = c
	while n is CanvasItem:
		a *= (n as CanvasItem).modulate.a
		n = n.get_parent()
	return a


static func _rects_arr(named: Dictionary) -> Dictionary:
	var out := {}
	for n: String in named:
		out[n] = _rect_arr(named[n])
	return out


## The screen rects drawn now by name (P2-1125): every visible group while the HUD shows (its rect, empty slots left
## out), plus the mission start card (startCard) and the pass or fail card (coverCard) while they show (the cover card
## sits over a hidden HUD).
static func drawn_rects(h: CanvasLayer) -> Dictionary:
	var out := {}
	if h.visible and h._root.visible:
		var rects := group_rects(h)
		for n: String in visible_names(h):
			var r: Rect2 = rects.get(n, Rect2())
			if r.size.x > 0.0 and r.size.y > 0.0:
				out[n] = r
	var cards: Node = h.get_node_or_null("/root/Cards")
	if cards != null and cards.has_method("start_rect"):
		var s: Variant = cards.start_rect()
		if s is Rect2:
			out["startCard"] = s
		var c: Variant = cards.call("cover_rect") if cards.has_method("cover_rect") else null
		if c is Rect2:
			out["coverCard"] = c
	return out


## The groups drawn now that reach into the centre third (a prompt on its object may).
static func in_centre_third(h: CanvasLayer) -> Array:
	var third := Model.centre_third(h.screen as Vector2)
	var rects := group_rects(h)
	var out := []
	for n: String in visible_names(h):
		if n == "prompts" and h.prompt_at == "object":
			continue
		if (rects.get(n, Rect2()) as Rect2).intersects(third):
			out.append(n)
	return out


## The groups drawn now (alpha above 0.01): the HUD motion's, the hint stack from its own motion (P2-1100).
static func visible_names(h: CanvasLayer) -> Array[String]:
	var out: Array[String] = h.motion.visible_names()
	out.erase("hints")
	if h.hints.motion.alpha("hints") > 0.01 and h.hints.stack.visible:
		out.append("hints")
	return out


## The reserved slots (screen rects) by name: compass, reveal, wanted, weapon, hints.
static func _slots(h: CanvasLayer) -> Dictionary:
	var out := {}
	for n: String in h.slots:
		out[n] = _rect_arr(h.slots[n])
	return out


static func _rect_arr(r: Rect2) -> Array:
	return [snappedf(r.position.x, 0.1), snappedf(r.position.y, 0.1), snappedf(r.size.x, 0.1), snappedf(r.size.y, 0.1)]


static func _el(c: Control, text: String, value: Variant) -> Dictionary:
	var r := c.get_global_rect()
	return {"visible": c.is_visible_in_tree(), "text": text, "value": value,
		"rect": [snappedf(r.position.x, 0.1), snappedf(r.position.y, 0.1), snappedf(r.size.x, 0.1), snappedf(r.size.y, 0.1)]}


static func _rect_of(a: Array) -> Rect2:
	return Rect2(float(a[0]), float(a[1]), float(a[2]), float(a[3]))


static func _labels(h: CanvasLayer) -> Array[Label]:
	var out: Array[Label] = [h._banner_title, h._banner_goal, h._tracker_title, h._tracker_goal, h._timer_label, h._money_label,
		h._prompt_name, h._vitals_label, h._speed_num, h._speed_unit]
	out.append_array(h.hints.labels())
	for row in h._prompt_rows.get_children():
		for c in row.get_children():
			if c is Label:
				out.append(c)
			elif c is Control:
				for cc in c.get_children():
					if cc is Label and (cc as Label).visible:
						out.append(cc)
	return out


static func _font_px(l: Label) -> int:
	return l.label_settings.font_size if l.label_settings != null else l.get_theme_font_size("font_size")


## The world prompt's look (P2-1118): the words and ring of each shown row, the pad flag, panels drawn (0: none), the
## target on screen, the side, the first ring's centre and its px from the target, the anchor (the px from the target to
## the prompt's nearest edge), a person's head box and the player's box with the prompt's px squared over each.
static func _prompt_look(h: CanvasLayer) -> Dictionary:
	var rows := []
	var ring0 := Vector2(-1, -1)
	for row in h._prompt_rows.get_children():
		if not (row as Control).visible:
			continue
		var ring := row.get_child(0) as Control
		var kl := ring.get_child(0) as Label
		var vl := row.get_child(1) as Label
		var rr := ring.get_global_rect()
		if ring0.x < 0.0:
			ring0 = rr.get_center()
		rows.append({"ring": str(ring.get_meta("ring", "")), "key": kl.text if kl.visible else "", "words": vl.text.to_upper(),
			"upper": vl.uppercase, "px": _font_px(vl), "ringRect": _rect_arr(rr), "drawn": ring.is_visible_in_tree() and str(ring.get_meta("ring", "")) != ""})
	var box: StyleBox = (h._prompt as Control).get_theme_stylebox("panel")
	var out := {"rows": rows, "pad": h.pad_in_use, "panels": 0 if box == null or box is StyleBoxEmpty else 1}
	var g: Dictionary = h.prompt_geo
	if g.has("target") and h._prompt.is_visible_in_tree():
		var pr: Rect2 = (h._prompt as Control).get_global_rect()
		var tgt: Vector2 = g.target
		out["targetPx"] = [snappedf(tgt.x, 0.1), snappedf(tgt.y, 0.1)]
		out["side"] = g.side
		out["ringPx"] = snappedf(tgt.distance_to(ring0), 0.1)
		out["anchorPx"] = snappedf(Prompt.gap_px(tgt, pr), 0.1)
		if (g.get("player", Rect2()) as Rect2).has_area():
			out["player"] = _rect_arr(g.player)
			out["overPlayerPx"] = snappedf(Prompt.overlap_px(pr, g.player), 0.1)
		if g.get("head") is Rect2:
			out["head"] = _rect_arr(g.head)
			out["overHeadPx"] = snappedf(Prompt.overlap_px(pr, g.head), 0.1)
	return out


static func _prompt_text(h: CanvasLayer) -> String:
	var parts: Array[String] = []
	for v: Dictionary in h.usables.prompt.get("verbs", []):
		parts.append("%s %s" % [Prompt.glyph(str(v.action)), Prompt.words(v, str(h.usables.prompt.get("name", "")))])
	return " / ".join(parts)
