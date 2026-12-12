## The ammo and weapon card top right (P2-1123, owner direction 2026-12-10, wanted_ammo_weapon.png; HUD_GTA6_REFERENCE.md
## section "Owner direction 2026-12-10" and section 6 rules 2, 3 and 8). No combat system exists yet: this draws what
## it will hand the HUD through Hud.set_weapon({id, clip, reserve}), and hud('demo', {weapon}) drives it until then.
##   numbers  the clip in white and the reserve in light grey, the kit's heavy numerals (hud_style.gd "numerals" and
##            "numerals_dim", Russo One, OFL) with the kit's dark edge and soft shadow, no panel, right aligned on the
##            stars' right edge. A melee weapon (game/data/hud.json weapons.<id>.ammo false) shows no numbers.
##   weapon   our own shaded side view (game/ui/hud/icons/weapon_<id>.svg, drawn tight to its box in hud.json, the
##            pistol about the numerals' height), right aligned under the numbers, over a soft dark copy of itself 2 px
##            down so it holds on a bright wall.
## The card follows the calm rule with the vitals: the group "weapon" of the motion module (Hud.motion) fades out after
## its calmS (8 s) with no fire, switch or reload, and a fire or a switch wakes it at once (the 120 ms wake fade, never
## queued). The numbers ease over EASE_S (rule 8). Under the wanted group, over the money (hud_wanted.gd top_right()).
## P2-1165, quiet ground: {lowered: true} (the player stands in a no-combat zone) draws the side view lowered: tipped
## LOWER_DEG nose down about its centre, LOWER_DOWN px lower and at LOWER_A alpha, the numbers dimmed the same; a
## change of lowered alone is the change "lower" or "raise" and wakes the card.
## Pure parts (parse, the change kind, the ease, the card layout, the weapons table) are tested in
## game/tests/test_hud_weapon.gd.
extends Control

const Style := preload("res://ui/hud/hud_style.gd")

## The weapons table when game/data/hud.json has none: id -> {icon, ammo}.
const DEFAULT_WEAPONS := {
	"pistol": {"icon": "weapon_pistol", "ammo": true, "box": [92, 40]},
	"lathi": {"icon": "weapon_lathi", "ammo": false, "box": [150, 20]},
}
## Sizes at 1080p (px): a side view's box when its row has none (each svg is drawn tight to its box, so the box is the
## drawn weapon: about the numerals' height for the pistol, reader 2026-12-11), the gap between the clip and the
## reserve (the reference: about one digit), the gap from the numerals' baseline to the top of the side view (the
## reference's, tightened by the reader 2026-12-11).
const ICON := Vector2(92, 40)
const NUM_GAP := 26.0
const ROW_GAP := 12.0
## The lowered weapon (P2-1165): degrees nose down (clockwise on screen), px down at 1080p, alpha.
const LOWER_DEG := 28.0
const LOWER_DOWN := 6.0
const LOWER_A := 0.55
## The numbers' ease (s, rule 8: a readout eases like the speed).
const EASE_S := 0.12
## The side view's soft shadow: px down at 1080p and its alpha.
const SHADOW_DOWN := 2.0
const SHADOW_A := 0.45
## How fast a shorter card gives its room back in the top right stack (s, the time constant), so a switch to a melee
## weapon never jumps the money up.
const HEIGHT_S := 0.08

var weapons: Dictionary = parse_weapons(DEFAULT_WEAPONS).weapons
var config_errors: Array[String] = []
## The state as the combat system (or the demo) set it: "" is unarmed (the card hides).
var id := ""
var clip := 0
var reserve := 0
## The weapon is lowered (the player stands in a no-combat zone, P2-1165).
var lowered := false
## The weapon drawn: it stays while the card fades out after a switch to unarmed.
var shown_id := ""
## The numbers' ease: from, to and the time into it.
var clip_from := 0
var reserve_from := 0
var ease_t := EASE_S
## The last change: fire, switch, reload or "" (hud('weapon').last).
var last := ""
## Frames from the last wake (a fire or a switch) to the first frame the card drew (hud('weapon').wakeFrames).
var wake_frame := -1
var wake_frames := -1
## The card's height in the stack (px at 1080p), eased toward the drawn weapon's card.
var stack_h := 0.0
var k := 1.0
var _k_styled := ""
var _clip: Label
var _reserve: Label
var _icon: TextureRect
var _shadow: TextureRect
## The light rim round the side view (hud_style.gd ICON_RIM), so the dark gun holds on dark ground at night.
var _rim: TextureRect


func _init() -> void:
	name = "Weapon"
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	visible = false
	_shadow = _icon_rect("Shadow")
	_rim = _icon_rect("HaloRim")
	_rim.stretch_mode = TextureRect.STRETCH_SCALE
	_rim.material = Style.silhouette_material()
	_icon = _icon_rect("SideView")
	_clip = _label("Clip")
	_reserve = _label("Reserve")


func _icon_rect(n: String) -> TextureRect:
	var r := TextureRect.new()
	r.name = n
	r.mouse_filter = Control.MOUSE_FILTER_IGNORE
	r.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	r.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	r.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	add_child(r)
	return r


func _label(n: String) -> Label:
	var l := Label.new()
	l.name = n
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(l)
	return l


## Reads game/data/hud.json weapons (id -> {icon, ammo}); a bad table keeps the defaults. Answers the errors.
func load_config(cfg: Dictionary) -> Array[String]:
	var p := parse_weapons(cfg.get("weapons", DEFAULT_WEAPONS))
	config_errors = p.errors
	if config_errors.is_empty():
		weapons = p.weapons
	return config_errors


## --- pure ------------------------------------------------------------------------------------------------------------

## Checks a weapons table: each id has an icon of the kit (hud_style.gd ICONS), an ammo flag and a box [w, h] (px at
## 1080p, optional: ICON). Pure.
static func parse_weapons(raw: Variant) -> Dictionary:
	var errors: Array[String] = []
	var out := {}
	if not (raw is Dictionary) or (raw as Dictionary).is_empty():
		return {"weapons": parse_weapons(DEFAULT_WEAPONS).weapons, "errors": ["weapons is not a table of ids"]}
	for wid: String in raw:
		var w: Variant = raw[wid]
		if not (w is Dictionary):
			errors.append("weapons.%s is not a table" % wid)
			continue
		var ic := str((w as Dictionary).get("icon", ""))
		if not Style.ICONS.has(ic):
			errors.append("weapons.%s.icon %s is not a kit icon" % [wid, ic])
		var am: Variant = (w as Dictionary).get("ammo")
		if not (am is bool):
			errors.append("weapons.%s.ammo is not true or false" % wid)
		var bx: Variant = (w as Dictionary).get("box", [ICON.x, ICON.y])
		var box := ICON
		if bx is Array and (bx as Array).size() == 2 and (bx[0] is float or bx[0] is int) and (bx[1] is float or bx[1] is int) \
				and float(bx[0]) > 0.0 and float(bx[1]) > 0.0:
			box = Vector2(float(bx[0]), float(bx[1]))
		else:
			errors.append("weapons.%s.box is not [w, h] in px" % wid)
		out[wid] = {"icon": ic, "ammo": am is bool and am, "box": box}
	return {"weapons": out, "errors": errors}


## Reads a weapon state {id, clip, reserve} against a weapons table: id "" or missing is unarmed, an unknown id is an
## error and reads as unarmed, clip and reserve are whole numbers of 0 or more (0 for a melee weapon). Returns {id,
## clip, reserve, ammo, errors}. Pure.
static func parse(d: Dictionary, table: Dictionary) -> Dictionary:
	var errors: Array[String] = []
	var wid := str(d.get("id", "")) if d.get("id") != null else ""
	if wid != "" and not table.has(wid):
		errors.append("unknown weapon %s" % wid)
		wid = ""
	var ammo := wid != "" and bool((table[wid] as Dictionary).get("ammo", false))
	var nums := {}
	for key: String in ["clip", "reserve"]:
		var v: Variant = d.get(key, 0)
		var n := 0
		if v is int or v is float:
			n = int(v)
			if n < 0:
				errors.append("%s %s below 0" % [key, v])
				n = 0
		elif d.has(key):
			errors.append("%s %s is not a number" % [key, v])
		nums[key] = n if ammo else 0
	var low: Variant = d.get("lowered", false)
	if not (low is bool):
		errors.append("lowered %s is not true or false" % [low])
	return {"id": wid, "clip": nums.clip, "reserve": nums.reserve, "ammo": ammo, "lowered": low is bool and low and wid != "",
		"errors": errors}


## What a new state is next to the old one: "switch" (another weapon, or armed from unarmed), "fire" (the same weapon,
## fewer in the clip, the reserve the same), "reload" (any other count change), "" (no change, or still unarmed). Pure.
static func change(old_id: String, old_clip: int, old_res: int, new_id: String, new_clip: int, new_res: int) -> String:
	if new_id != old_id:
		return "switch" if new_id != "" else "holster"
	if new_id == "":
		return ""
	if new_clip < old_clip and new_res == old_res:
		return "fire"
	if new_clip != old_clip or new_res != old_res:
		return "reload"
	return ""


## The number shown t seconds into an ease of dur from `from` to `to`: ease out cubic, rounded. Pure.
static func eased(from: int, to: int, t: float, dur: float) -> int:
	var u := clampf(t / maxf(dur, 1e-6), 0.0, 1.0)
	return int(round(lerpf(float(from), float(to), 1.0 - pow(1.0 - u, 3.0))))


## The card's boxes in local px (the card's right edge at its width): {size, clip, reserve, icon}. num_h is the number
## row's height to the numerals' baseline, clip_w and reserve_w the numbers' widths (px, already scaled), box the side
## view's box at 1080p; with no ammo the side view takes the top. Every box ends at the right edge or left of the next.
## Pure.
static func layout(kk: float, ammo: bool, clip_w: float, reserve_w: float, num_h: float, box := ICON) -> Dictionary:
	var icon := box * kk
	var w := icon.x
	var top := 0.0
	var out := {}
	if ammo:
		var row_w := clip_w + NUM_GAP * kk + reserve_w
		w = maxf(w, row_w)
		out["reserve"] = Rect2(Vector2(w - reserve_w, 0.0), Vector2(reserve_w, num_h))
		out["clip"] = Rect2(Vector2(w - row_w, 0.0), Vector2(clip_w, num_h))
		top = num_h + ROW_GAP * kk
	out["icon"] = Rect2(Vector2(w - icon.x, top), icon)
	out["size"] = Vector2(w, top + icon.y)
	return out


## --- state and drawing -----------------------------------------------------------------------------------------------

## Sets the weapon state (Hud.set_weapon). Answers parse()'s result plus {change}; the caller wakes the card on any
## change but a holster.
func set_state(d: Dictionary) -> Dictionary:
	var p := parse(d, weapons)
	var ch := change(id, clip, reserve, str(p.id), int(p.clip), int(p.reserve))
	if ch == "" and bool(p.lowered) != lowered:
		ch = "lower" if bool(p.lowered) else "raise"
	lowered = bool(p.lowered)
	if ch == "lower" or ch == "raise":
		last = ch
		wake_frame = Engine.get_process_frames()
		wake_frames = -1
	elif ch != "":
		var shown_c := shown_clip()
		var shown_r := shown_reserve()
		id = str(p.id)
		if ch == "switch":
			clip_from = int(p.clip)
			reserve_from = int(p.reserve)
		else:
			clip_from = shown_c
			reserve_from = shown_r
		clip = int(p.clip)
		reserve = int(p.reserve)
		ease_t = 0.0 if ch != "switch" else EASE_S
		last = ch
		if id != "":
			shown_id = id
			wake_frame = Engine.get_process_frames()
			wake_frames = -1
	p["change"] = ch
	return p


func step(dt: float) -> void:
	ease_t = minf(EASE_S, ease_t + maxf(0.0, dt))


## The clip and reserve shown now (eased).
func shown_clip() -> int:
	return eased(clip_from, clip, ease_t, EASE_S)


func shown_reserve() -> int:
	return eased(reserve_from, reserve, ease_t, EASE_S)


func ammo_shown() -> bool:
	return shown_id != "" and bool((weapons.get(shown_id, {}) as Dictionary).get("ammo", false))


## Lays the card out for the frame at scale kk and steps its height in the stack (delta s). The Hud places and fades
## the control itself (hud_wanted.gd top_right()).
func draw_frame(kk: float, delta: float) -> void:
	k = kk
	if _k_styled != Style.edge_key(kk):
		Style.apply(_clip, "numerals", kk)
		Style.apply(_reserve, "numerals_dim", kk)
		_k_styled = Style.edge_key(kk)
	var ammo := ammo_shown()
	_clip.visible = ammo
	_reserve.visible = ammo
	var cw := 0.0
	var rw := 0.0
	var nh := 0.0
	if ammo:
		_clip.text = str(shown_clip())
		_reserve.text = str(shown_reserve())
		cw = _text_w(_clip)
		rw = _text_w(_reserve)
		nh = _baseline(_clip)
	var lay := layout(kk, ammo, cw, rw, nh, box_of(shown_id))
	size = lay.size
	if ammo:
		_place(_clip, lay.clip)
		_place(_reserve, lay.reserve)
	var tex: Texture2D = Style.icon(str((weapons.get(shown_id, {}) as Dictionary).get("icon", ""))) if shown_id != "" else null
	_icon.texture = tex
	_shadow.texture = tex
	var ir: Rect2 = lay.icon
	var low := lowered and id != ""
	var drop := Vector2(0.0, LOWER_DOWN * kk if low else 0.0)
	var a := LOWER_A if low else 1.0
	_icon.position = ir.position + drop
	_icon.size = ir.size
	_icon.modulate = Color(1, 1, 1, a)
	_shadow.position = ir.position + drop + Vector2(0.0, SHADOW_DOWN * kk)
	_shadow.size = ir.size
	_shadow.modulate = Color(0, 0, 0, SHADOW_A * a)
	var g := float(Style.ICON_RIM[0]) * kk
	_rim.texture = tex
	_rim.position = ir.position + drop - Vector2(g, g) + Vector2(0.0, float(Style.ICON_RIM[2]) * kk)
	_rim.size = ir.size + Vector2(g, g) * 2.0
	var rc: Color = Style.ICON_RIM[1]
	_rim.modulate = Color(rc.r, rc.g, rc.b, rc.a * a)
	for r: TextureRect in [_icon, _shadow, _rim]:
		r.pivot_offset = r.size * 0.5
		r.rotation = deg_to_rad(LOWER_DEG) if low else 0.0
	_clip.modulate.a = a
	_reserve.modulate.a = a
	var goal := (lay.size as Vector2).y / maxf(kk, 1e-6)
	# a taller card takes its room at once (nothing under it ever overlaps it); a shorter one gives it back eased
	stack_h = goal if goal >= stack_h else lerpf(stack_h, goal, 1.0 - exp(-maxf(0.0, delta) / HEIGHT_S))


## The side view box (px at 1080p) of a weapon id.
func box_of(wid: String) -> Vector2:
	var b: Variant = (weapons.get(wid, {}) as Dictionary).get("box", ICON)
	return b if b is Vector2 else ICON


## The px from a label's top to its first line's baseline (the numerals have no descenders: the row ends there).
func _baseline(l: Label) -> float:
	var f: Font = l.label_settings.font if l.label_settings != null else null
	return f.get_ascent(l.label_settings.font_size) if f != null else l.get_minimum_size().y


## A label's text width without the trailing letter spacing (the numbers' right edge sits on the stars').
func _text_w(l: Label) -> float:
	var sp := 0.0
	var f := l.label_settings.font if l.label_settings != null else null
	if f is FontVariation:
		sp = float((f as FontVariation).spacing_glyph)
	return maxf(0.0, l.get_minimum_size().x - sp)


func _place(l: Label, r: Rect2) -> void:
	l.position = r.position
	l.size = l.get_minimum_size()


## Records the first frame the card drew after a wake (alpha a of the group this frame).
func mark_drawn(a: float) -> void:
	if wake_frame >= 0 and wake_frames < 0 and a > 0.01:
		wake_frames = Engine.get_process_frames() - wake_frame


## The drawn boxes (screen px): the numbers (without trailing spacing) and the side view.
func rects() -> Dictionary:
	var out := {}
	if _clip.visible:
		out["clip"] = Rect2(_clip.global_position, Vector2(_text_w(_clip), _baseline(_clip)))
		out["reserve"] = Rect2(_reserve.global_position, Vector2(_text_w(_reserve), _baseline(_reserve)))
	if _icon.texture != null:
		out["icon"] = _icon.get_global_rect()
	return out


## The drawn rect (screen px) of the numbers and the side view, or an empty rect when the card is not drawn.
func drawn_rect() -> Rect2:
	if not is_visible_in_tree():
		return Rect2()
	var r := Rect2()
	for b: Rect2 in rects().values():
		r = b if not r.has_area() else r.merge(b)
	return r


## The debug read (hud('weapon'), hud('info').elements.weapon): the state, the numbers and side view as drawn, the
## rects (screen px), the wake.
func info(group: Dictionary) -> Dictionary:
	var drawn := is_visible_in_tree()
	var rs := rects()
	var ra := {}
	for n: String in rs:
		ra[n] = _arr(rs[n])
	var icon_id := str((weapons.get(shown_id, {}) as Dictionary).get("icon", "")) if shown_id != "" else ""
	return {"visible": drawn and modulate.a > 0.01, "drawn": drawn, "alpha": snappedf(modulate.a if drawn else 0.0, 0.001),
		"id": id, "shownId": shown_id, "clip": clip, "reserve": reserve, "numbers": drawn and _clip.visible,
		"clipText": _clip.text if drawn and _clip.visible else "", "reserveText": _reserve.text if drawn and _reserve.visible else "",
		"icon": icon_id if drawn else "", "iconLoaded": _icon.texture != null, "lowered": lowered, "iconDeg": snappedf(rad_to_deg(_icon.rotation), 0.1),
		"iconAlpha": snappedf(_icon.modulate.a, 0.01), "last": last, "wakeFrames": wake_frames,
		"easing": ease_t < EASE_S, "calmS": group.get("calmS", 0.0), "phase": group.get("phase", ""), "rects": ra,
		"rect": _arr(drawn_rect()), "numeralPx": Style.px("numerals", k), "clipColour": Style.TEXT.to_html(false),
		"reserveColour": Style.TEXT_DIM.to_html(false), "weapons": weapons.keys(), "panels": 0}


static func _arr(r: Rect2) -> Array:
	return [snappedf(r.position.x, 0.1), snappedf(r.position.y, 0.1), snappedf(r.size.x, 0.1), snappedf(r.size.y, 0.1)]
