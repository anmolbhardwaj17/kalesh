## The wanted group top right (P2-1122, owner direction 2026-12-10, wanted_ammo_weapon.png; HUD_GTA6_REFERENCE.md
## section "Owner direction 2026-12-10"). This draws what the wanted runtime (police/wanted_runtime.gd, P2-1166) hands it
## through Hud.set_wanted({level 0 to 5, searching, known: [witnesses, clothes, face, vehicle]}); hud('demo', {wanted})
## still drives it for the HUD checks. "Lal Batti" stays the level's name in words (GAME.md); the HUD
## draws stars.
##   stars   5 (GAME.md levels 1 to 5; the image has 6), our own star icons right aligned in the wanted slot, no panel:
##           filled white for the current level on the right, mid grey for the rest on the left, each over the look kit's
##           one edge (hud_style.gd edge(): stacked dark star layers grown 10 to 12, 6 to 7, 3 and 1 px, stronger by day),
##           so dim stars hold over bright foliage (P2-1142: the dim grey was lightened, the dark one read 1.3 on its
##           halo). While searching the filled stars blink (0.5 s lit, 0.5 s dim, stepped on
##           SimClock); with reduced motion they pulse softly instead (alpha 1 to 0.55 over 1.2 s).
##           P2-1166, SEEN apart from SEARCHING in any still: seen the filled stars are solid white; searching they
##           never show white: the lit beat is police blue (SEARCH_TINT) and the dim beat the dim star at SEARCH_OFF_A
##           alpha, darker than the dim stars of the levels not reached (the reduced pulse is blue too).
##   chips   under the stars, round dark red chips (hud_style.gd CHIP_RED) with white icons for what the police know,
##           only the known ones, in the reference order, right aligned.
## Level 0 hides the group through the motion module (Hud.motion, group "wanted"); the last level stays drawn while it
## fades out. The top right stack (top_right()): wanted, the weapon card (hud_weapon.gd), the money, then the phone cards, so
## a long phone text can never push the money out of the top third (closes R-092).
## Pure parts (parse, blink, star states, rects, the stack) are tested in game/tests/test_hud_wanted.gd.
extends Control

const Style := preload("res://ui/hud/hud_style.gd")
const Model := preload("res://ui/hud/hud_model.gd")
const Words := preload("res://ui/hud/hud_words.gd")
const Text := preload("res://ui/hud/hud_text.gd")

## What the police can know, in the reference's order (left to right when all show).
const KNOWN: Array[String] = ["witnesses", "clothes", "face", "vehicle"]
const MAX_LEVEL := 5
## Sizes at 1080p (px): the star and chip boxes and their steps (the reference: a gap of about half a star between
## stars, the chips about a star across on nearly the same step, their row 1.5 star heights under the stars).
const STAR_PX := 40.0
const STAR_STEP := 51.0
const CHIP_PX := 40.0
const CHIP_STEP := 48.0
const CHIP_TOP := 51.0
## The wanted slot (px at 1080p): 5 stars over the chip row.
const SLOT := Vector2(STAR_STEP * (MAX_LEVEL - 1) + STAR_PX, CHIP_TOP + CHIP_PX)
## The searching blink: lit for BLINK_S, dim for BLINK_S. Reduced motion: a pulse of PULSE_S from 1 to PULSE_LOW.
const BLINK_S := 0.5
const PULSE_S := 1.2
const PULSE_LOW := 0.55
## P2-1166: the searching stars' lit tint and the alpha of their dim beat.
const SEARCH_TINT := Color("#5C9BFF")
const SEARCH_OFF_A := 0.3

## The state as the wanted system (or the demo) set it.
var level := 0
var searching := false
var known: Array[String] = []
## The level and chips drawn: the last shown ones stay while the group fades out at level 0.
var shown_level := 0
var shown_known: Array[String] = []
## Seconds since searching began (the blink's phase), stepped on SimClock.
var search_t := 0.0
var reduced := false
var k := 1.0
var _stars: Array[TextureRect] = []
## The halo layers under each star: _halos[star][layer], drawn before every star and chip.
var _halos: Array = []
var _chips: Dictionary = {}


func _init() -> void:
	name = "Wanted"
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	visible = false
	for i in MAX_LEVEL:
		var layers: Array[TextureRect] = []
		for j in Style.edge().size():
			var h := _icon_rect("Halo%d_%d" % [i, j])
			h.texture = Style.icon("star_filled")
			layers.append(h)
		_halos.append(layers)
	for i in MAX_LEVEL:
		var s := _icon_rect("Star%d" % i)
		_stars.append(s)
	for id: String in KNOWN:
		var c := _icon_rect("Chip_" + id)
		c.texture = Style.icon("chip_" + id)
		_chips[id] = c


func _icon_rect(n: String) -> TextureRect:
	var r := TextureRect.new()
	r.name = n
	r.mouse_filter = Control.MOUSE_FILTER_IGNORE
	r.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	r.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	r.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	add_child(r)
	return r


## --- pure ------------------------------------------------------------------------------------------------------------

## Reads a wanted state {level, searching, known}: level clamped to 0..5, known filtered to KNOWN in its order with no
## repeats. Returns {level, searching, known, errors}. Pure.
static func parse(d: Dictionary) -> Dictionary:
	var errors: Array[String] = []
	var lv := 0
	var raw: Variant = d.get("level", 0)
	if raw is int or raw is float:
		lv = int(raw)
		if lv < 0 or lv > MAX_LEVEL:
			errors.append("level %s outside 0 to %d" % [raw, MAX_LEVEL])
			lv = clampi(lv, 0, MAX_LEVEL)
	else:
		errors.append("level %s is not a number" % [raw])
	var got: Array = d.get("known", []) if d.get("known", []) is Array else []
	if d.has("known") and not (d.known is Array):
		errors.append("known is not a list")
	var ids: Array[String] = []
	for id: String in KNOWN:
		if got.has(id):
			ids.append(id)
	for g: Variant in got:
		if not KNOWN.has(str(g)):
			errors.append("unknown chip %s" % g)
	return {"level": lv, "searching": bool(d.get("searching", false)), "known": ids, "errors": errors}


## The searching blink at t seconds since searching began: lit for the first BLINK_S of each second. Pure.
static func blink_on(t: float) -> bool:
	return fposmod(t, BLINK_S * 2.0) < BLINK_S


## The reduced motion pulse's alpha at t: 1 at the start, PULSE_LOW halfway through each PULSE_S. Pure.
static func pulse(t: float) -> float:
	return PULSE_LOW + (1.0 - PULSE_LOW) * (0.5 + 0.5 * cos(TAU * t / PULSE_S))


## Each star left to right: {filled (by the level, right aligned), lit (drawn as the filled icon now), alpha, tint (the
## icon's colour: white, or SEARCH_TINT for a searching star)}. Pure.
static func star_states(lv: int, search: bool, t: float, reduce: bool) -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	for i in MAX_LEVEL:
		var filled := i >= MAX_LEVEL - lv
		var lit := filled
		var a := 1.0
		var tint := Color.WHITE
		if filled and search:
			tint = SEARCH_TINT
			if reduce:
				a = pulse(t)
			else:
				lit = blink_on(t)
				a = 1.0 if lit else SEARCH_OFF_A
		out.append({"filled": filled, "lit": lit, "alpha": a, "tint": tint})
	return out


## The star boxes left to right in the slot (local px at scale k), right aligned. Pure.
static func star_rects(kk: float) -> Array[Rect2]:
	var out: Array[Rect2] = []
	var w := SLOT.x * kk
	for i in MAX_LEVEL:
		out.append(Rect2(Vector2(w - (STAR_PX + (MAX_LEVEL - 1 - i) * STAR_STEP) * kk, 0.0), Vector2(STAR_PX, STAR_PX) * kk))
	return out


## The boxes of n chips left to right under the stars (local px at scale k), right aligned. Pure.
static func chip_rects(n: int, kk: float) -> Array[Rect2]:
	var out: Array[Rect2] = []
	var w := SLOT.x * kk
	for j in n:
		out.append(Rect2(Vector2(w - (CHIP_PX + (n - 1 - j) * CHIP_STEP) * kk, CHIP_TOP * kk), Vector2(CHIP_PX, CHIP_PX) * kk))
	return out


## A halo layer's box round a star box r: grown g px at 1080p each side (scale k), moved down by `down` px. Pure.
static func halo_rect(r: Rect2, g: float, down: float, kk: float) -> Rect2:
	return Rect2(r.position + Vector2(-g, -g + down) * kk, r.size + Vector2(g, g) * 2.0 * kk)


## The near-star alpha of the halo layers stacked (1 - product of (1 - alpha)). Pure.
static func halo_alpha() -> float:
	var keep := 1.0
	for lay: Array in Style.edge():
		keep *= 1.0 - float(lay[1])
	return 1.0 - keep


## The top right stack's tops (px): the wanted slot at the top margin, the weapon card under it, the money under that,
## the phone cards (notifications) under the money. Each group takes its room only as far as it holds it (wanted_a,
## weapon_a, money_a 0..1: the motion module's room(), P2-1159; P2-1123: a hidden weapon card leaves no gap between the
## chips and the money). Nothing sits
## under the cards, so a card of any length leaves the rest where it is. Pure.
static func stack(top: float, wanted_h: float, weapon_h: float, money_h: float, money_a: float, gap: float,
		wanted_a := 1.0, weapon_a := 1.0) -> Dictionary:
	var weapon_y := top + clampf(wanted_a, 0.0, 1.0) * (wanted_h + gap)
	var money_y := weapon_y + clampf(weapon_a, 0.0, 1.0) * (weapon_h + gap)
	return {"wanted": top, "weapon": weapon_y, "money": money_y, "notif": money_y + clampf(money_a, 0.0, 1.0) * (money_h + gap)}


## --- state and drawing -----------------------------------------------------------------------------------------------

## Sets the wanted state (Hud.set_wanted). Searching from off restarts the blink lit. Returns parse()'s result.
func set_state(d: Dictionary) -> Dictionary:
	var p := parse(d)
	var was := searching and level > 0
	level = int(p.level)
	searching = bool(p.searching)
	known = p.known
	if level > 0:
		shown_level = level
		shown_known = known.duplicate()
	if not (searching and level > 0) or not was:
		search_t = 0.0
	return p


func step(dt: float) -> void:
	if searching and level > 0:
		search_t += maxf(0.0, dt)


## Lays the group out for the frame at scale kk: the star icons and alphas, the known chips. The Hud places and fades
## the control itself (top_right()).
func draw_frame(kk: float, reduce: bool) -> void:
	k = kk
	reduced = reduce
	size = SLOT * kk
	var states := star_states(shown_level, searching and level > 0, search_t, reduce)
	var rects := star_rects(kk)
	for i in MAX_LEVEL:
		var s: TextureRect = _stars[i]
		var st: Dictionary = states[i]
		s.texture = Style.icon("star_filled" if bool(st.lit) else "star_dim")
		s.set_meta("filled", bool(st.filled))
		s.set_meta("lit", bool(st.lit))
		s.position = rects[i].position
		s.size = rects[i].size
		s.modulate = Color(st.tint, float(st.alpha))
		var layers: Array = _halos[i]
		for j in layers.size():
			var lay: Array = Style.edge()[j]
			var hr := halo_rect(rects[i], float(lay[0]), float(lay[2]), kk)
			var h: TextureRect = layers[j]
			h.position = hr.position
			h.size = hr.size
			h.modulate = Color(0, 0, 0, float(lay[1]) * float(st.alpha))
	var cr := chip_rects(shown_known.size(), kk)
	for id: String in KNOWN:
		var c: TextureRect = _chips[id]
		var j := shown_known.find(id)
		c.visible = j >= 0
		if j >= 0:
			c.position = cr[j].position
			c.size = cr[j].size


## The top right corner for the Hud h at the safe margins (mx, my) and gap (px): the wanted group, the weapon card
## (hud_weapon.gd, P2-1123), the money and the phone cards' top (h.notif_top), each through h.motion.
static func top_right(h: CanvasLayer, mx: float, my: float, gap: float) -> void:
	var kk: float = h.k
	var sc: Vector2 = h.screen
	var w: Control = h.wanted
	var on: bool = w.level > 0
	h.motion.want("wanted", on, on)
	var wp: Control = h.weapon
	h.motion.want("weapon", not h.motion.calm("weapon"), wp.id != "")
	w.draw_frame(kk, h.motion.reduced)
	wp.draw_frame(kk, h.get_process_delta_time())
	var money_on: bool = h.model.money_visible()
	h.motion.want("money", money_on, h.model.money_known)
	if h.motion.group("money").want:
		# the money in the kit's numerals, no panel (hud_text.gd, P2-1124; closes R-173)
		Text.money(h)
	var money_h: float = (h._money as Control).size.y
	var weapon_a: float = h.motion.alpha("weapon")
	# each group holds its place by the room rule (hud_motion.gd room(), P2-1159), never by its alpha, so the group
	# under it never rides up into one still coming in or fading out
	var ys := stack(my, SLOT.y * kk, wp.stack_h * kk, money_h, h.motion.room("money"), gap, h.motion.room("wanted"), h.motion.room("weapon"))
	h.slots["wanted"] = Rect2(Vector2(sc.x - mx - SLOT.x * kk, float(ys.wanted)), SLOT * kk)
	# the weapon slot is the card while it shows, a line of no height where it would come in when it does not
	h.slots["weapon"] = Rect2(Vector2(sc.x - mx - wp.size.x, float(ys.weapon)), Vector2(wp.size.x, wp.stack_h * kk if weapon_a > 0.0 else 0.0))
	h._apply("wanted", w, (h.slots.wanted as Rect2).position)
	h._apply("weapon", wp, (h.slots.weapon as Rect2).position)
	wp.mark_drawn(weapon_a)
	h._apply("money", h._money, Vector2(sc.x - mx - (h._money as Control).size.x, float(ys.money)))
	h.notif_top = float(ys.notif)


## The drawn rect (screen px) of the stars and the shown chips, or an empty rect when the group is not drawn.
func drawn_rect() -> Rect2:
	if not is_visible_in_tree():
		return Rect2()
	var r := Rect2()
	var all: Array = []
	all.append_array(_stars)
	all.append_array(_chips.values())
	for c: TextureRect in all:
		if c.visible:
			r = c.get_global_rect() if not r.has_area() else r.merge(c.get_global_rect())
	return r


## The debug read (hud('wanted'), hud('info').elements.wanted): the state, the stars and chips as drawn (filled and
## dim counts by the drawn icons' level flags, lit now), the blink, the rects (screen px).
func info() -> Dictionary:
	var drawn := is_visible_in_tree()
	var filled := 0
	var lit := 0
	var stars := []
	for s: TextureRect in _stars:
		var f := bool(s.get_meta("filled", false))
		var l := bool(s.get_meta("lit", false))
		filled += 1 if f else 0
		lit += 1 if l else 0
		stars.append({"filled": f, "lit": l, "alpha": snappedf(s.modulate.a, 0.001), "tint": s.modulate.to_html(false),
			"rect": _arr(s.get_global_rect())})
	var chips := []
	for id: String in KNOWN:
		var c: TextureRect = _chips[id]
		if c.visible:
			chips.append({"id": id, "rect": _arr(c.get_global_rect()), "loaded": c.texture != null})
	return {"visible": drawn and modulate.a > 0.01, "drawn": drawn, "alpha": snappedf(modulate.a if drawn else 0.0, 0.001),
		"level": level, "searching": searching, "known": known, "shownLevel": shown_level,
		"filled": filled if drawn else 0, "dim": (MAX_LEVEL - filled) if drawn else 0, "lit": lit if drawn else 0,
		"blinkOn": blink_on(search_t), "searchS": snappedf(search_t, 0.01), "reduced": reduced,
		"pulse": snappedf(pulse(search_t), 0.001), "stars": stars, "chips": chips.map(func(c: Dictionary) -> String: return str(c.id)),
		"chipRects": chips, "rect": _arr(drawn_rect()), "slot": _arr(get_global_rect()),
		"starPx": snappedf(STAR_PX * k, 0.1), "halo": {"layers": Style.edge().size(), "alpha": snappedf(halo_alpha(), 0.001)}, "chipPx": snappedf(CHIP_PX * k, 0.1), "chipColour": Style.CHIP_RED.to_html(false),
		"panels": 0}


static func _arr(r: Rect2) -> Array:
	return [snappedf(r.position.x, 0.1), snappedf(r.position.y, 0.1), snappedf(r.size.x, 0.1), snappedf(r.size.y, 0.1)]
