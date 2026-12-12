## The wanted stars and police knowledge chips top right (P2-1122, owner direction 2026-12-10, wanted_ammo_weapon.png):
## the pure logic of game/ui/hud/hud_wanted.gd (the set_wanted state read with its clamp and chip filter, the searching
## blink 0.5 s lit and 0.5 s dim, the reduced motion pulse, the star states at every level right aligned, the star and
## chip boxes, the top right stack) and the HUD view at 1920x1080: the right filled and dim counts at every level, chips
## only for the known items, level 0 hidden through the motion module, and with stars, chips, the weapon slot, the money
## and a long phone card all on the stack overlaps by 0 px with the money in the top third (closes R-092).
extends RefCounted

const W := preload("res://ui/hud/hud_wanted.gd")
const Hud := preload("res://ui/hud/hud.gd")
const Style := preload("res://ui/hud/hud_style.gd")
const DT := 1.0 / 60.0
## A weapon card's height at 1080p (a number row and the side view, hud_weapon.gd).
const CARD_H := 136.0

var t
var tree: SceneTree


func test_parse_state() -> void:
	var p := W.parse({"level": 3, "searching": true, "known": ["vehicle", "witnesses"]})
	t.ok(p.level == 3 and p.searching and str(p.known) == str(["witnesses", "vehicle"]) and (p.errors as Array).is_empty(),
		"a state reads with the chips in the reference order (%s)" % p)
	p = W.parse({"level": 9, "known": ["face", "face", "shoes"]})
	t.ok(p.level == 5 and not p.searching and str(p.known) == str(["face"]) and (p.errors as Array).size() == 2,
		"level clamps to 5, a repeat chip shows once, an unknown chip is an error (%s)" % p)
	p = W.parse({"level": -2})
	t.ok(p.level == 0 and (p.errors as Array).size() == 1, "level clamps to 0 (%s)" % p)
	p = W.parse({"level": "two", "known": "face"})
	t.ok(p.level == 0 and (p.known as Array).is_empty() and (p.errors as Array).size() == 2, "a word level and a non list known are errors (%s)" % p)
	p = W.parse({"level": 2.0})
	t.ok(p.level == 2, "a JSON number reads as a whole level")


func test_blink_and_pulse() -> void:
	t.ok(W.blink_on(0.0) and W.blink_on(0.49) and not W.blink_on(0.5) and not W.blink_on(0.99) and W.blink_on(1.0) and W.blink_on(1.2),
		"the blink: lit 0 to 0.5 s, dim 0.5 to 1 s, lit again")
	t.near(W.pulse(0.0), 1.0, 1e-5, "the pulse starts full")
	t.near(W.pulse(W.PULSE_S * 0.5), W.PULSE_LOW, 1e-5, "the pulse is softest halfway")
	var lo := 1.0
	var hi := 0.0
	var steps := 0.0
	var prev := W.pulse(0.0)
	for i in 120:
		var a := W.pulse(i * DT)
		lo = minf(lo, a)
		hi = maxf(hi, a)
		steps = maxf(steps, absf(a - prev))
		prev = a
	t.ok(lo >= W.PULSE_LOW - 1e-5 and hi <= 1.0 and steps < 0.05, "the pulse stays soft: %.2f to %.2f, at most %.3f a frame" % [lo, hi, steps])


func test_star_states_every_level() -> void:
	for lv in range(0, 6):
		var s := W.star_states(lv, false, 0.0, false)
		var filled := s.filter(func(x: Dictionary) -> bool: return x.filled).size()
		var lit := s.filter(func(x: Dictionary) -> bool: return x.lit).size()
		var right := true
		for i in 5:
			right = right and bool(s[i].filled) == (i >= 5 - lv)
		t.ok(s.size() == 5 and filled == lv and lit == lv and right, "level %d: %d filled on the right, %d dim" % [lv, filled, 5 - filled])
	var on := W.star_states(3, true, 0.2, false)
	var off := W.star_states(3, true, 0.7, false)
	t.ok(on.filter(func(x: Dictionary) -> bool: return x.lit).size() == 3 and off.filter(func(x: Dictionary) -> bool: return x.lit).size() == 0
		and off.filter(func(x: Dictionary) -> bool: return x.filled).size() == 3, "searching: the 3 filled stars blink, the dim ones stay")
	var red := W.star_states(3, true, W.PULSE_S * 0.5, true)
	t.ok(red.filter(func(x: Dictionary) -> bool: return x.lit).size() == 3 and absf(float(red[4].alpha) - W.PULSE_LOW) < 1e-4
		and float(red[0].alpha) == 1.0, "reduced motion: the filled stars stay lit and pulse, the dim ones keep full alpha")
	# P2-1166: searching never shows the seen look: blue on the lit beat, the dim beat darker than the unreached stars
	var seen := W.star_states(3, false, 0.7, false)
	t.ok(seen[4].tint == Color.WHITE and float(seen[4].alpha) == 1.0 and bool(seen[4].lit), "seen: the filled stars are solid white")
	t.ok(on[4].tint == W.SEARCH_TINT and on[4].tint != Color.WHITE and float(on[4].alpha) == 1.0, "searching, lit beat: police blue")
	t.ok(float(off[4].alpha) <= 0.35 and float(off[0].alpha) == 1.0, "searching, dim beat: %.2f alpha, under the unreached stars' 1.0" % float(off[4].alpha))
	t.ok(red[4].tint == W.SEARCH_TINT, "reduced motion searching: blue too")


func test_rects() -> void:
	var s := W.star_rects(1.0)
	t.ok(absf(s[4].end.x - W.SLOT.x) < 1e-4 and absf(s[0].position.x) < 1e-4, "the stars fill the slot, right aligned (%s .. %s)" % [s[0], s[4]])
	var gaps := true
	for i in 4:
		gaps = gaps and s[i].end.x < s[i + 1].position.x
	t.ok(gaps, "the star boxes never touch")
	for n in range(1, 5):
		var c := W.chip_rects(n, 1.0)
		var ok := absf(c[n - 1].end.x - W.SLOT.x) < 1e-4 and c[0].position.y >= s[0].end.y
		for i in n - 1:
			ok = ok and c[i].end.x < c[i + 1].position.x
		t.ok(ok, "%d chips under the stars, right aligned, apart" % n)
	var big := W.chip_rects(4, 1.5)
	t.near(big[3].end.x, W.SLOT.x * 1.5, 1e-3, "the boxes scale with the window")


func test_halo() -> void:
	var r := Rect2(100, 50, 40, 40)
	var h := W.halo_rect(r, 10.0, 2.0, 1.0)
	t.ok(h.position == Vector2(90, 42) and h.size == Vector2(60, 60), "a 10 px layer grows the star box 10 px a side, 2 px down (%s)" % h)
	t.near(W.halo_rect(r, 3.0, 0.0, 1.5).size.x, 49.0, 1e-4, "the halo scales with the window")
	t.ok(W.halo_alpha() >= 0.6 and W.halo_alpha() <= 0.9, "the kit's one edge: 60 to 90 percent black at the edge (%.3f)" % W.halo_alpha())


func test_stack_pure() -> void:
	var top := 54.0
	var gap := 10.0
	var ys := W.stack(top, W.SLOT.y, CARD_H, 46.0, 1.0, gap)
	t.ok(ys.weapon >= top + W.SLOT.y + gap and ys.money >= ys.weapon + CARD_H + gap and ys.notif >= ys.money + 46.0 + gap,
		"wanted, weapon, money, cards in that order (%s)" % ys)
	t.ok(ys.money + 46.0 <= 1080.0 / 3.0, "the money ends in the top third at 1080p (%.0f)" % (ys.money + 46.0))
	var hid := W.stack(top, W.SLOT.y, CARD_H, 46.0, 0.0, gap)
	t.ok(hid.notif == hid.money, "with no money the cards sit straight under the weapon slot")
	var bare := W.stack(top, W.SLOT.y, CARD_H, 46.0, 1.0, gap, 1.0, 0.0)
	t.ok(bare.money == bare.weapon and bare.weapon == top + W.SLOT.y + gap, "with no weapon card the money sits straight under the chips (P2-1123)")
	var none := W.stack(top, W.SLOT.y, CARD_H, 46.0, 1.0, gap, 0.0, 0.0)
	t.ok(none.money == top, "with no stars and no weapon the money takes the top margin")


## The HUD in the test tree at 1920x1080: every level through set_wanted (the wanted system's call) and the demo hook.
func test_view_levels_and_stack() -> void:
	var root := tree.root
	var old_size := root.size
	root.size = Vector2i(1920, 1080)
	var player := Node3D.new()
	player.add_to_group("player")
	root.add_child(player)
	var hud: CanvasLayer = Hud.new()
	root.add_child(hud)
	await tree.process_frame
	t.ok(not hud.info().elements.wanted.visible, "no stars before a wanted level")
	var all: Array[String] = ["witnesses", "clothes", "face", "vehicle"]
	for lv in range(1, 6):
		var known: Array = all.slice(0, lv - 1)
		hud.demo({"wanted": {"level": lv, "searching": false, "known": known}})
		await _settle(hud)
		var w: Dictionary = hud.info().elements.wanted
		t.ok(int(w.halo.layers) == Style.EDGE_LAYERS, "level %d: %d halo layers under the stars" % [lv, Style.EDGE_LAYERS])
		t.ok(w.visible and w.filled == lv and w.dim == 5 - lv and str(w.chips) == str(known) and w.panels == 0,
			"level %d: %d filled, %d dim, chips %s (%s %s %s)" % [lv, lv, 5 - lv, known, w.filled, w.dim, w.chips])
	# all on: 5 stars, 4 chips, the money and a phone card longer than any real one
	hud.set_wanted({"level": 5, "searching": true, "known": all})
	hud.demo({"money": 12450})
	await _settle(hud)
	var i: Dictionary = hud.info()
	var w2: Dictionary = i.elements.wanted
	var wr := _rect(w2.rect)
	var weapon: Rect2 = hud.slots.weapon
	var money := _rect(i.elements.money.rect)
	var card := Rect2(Vector2(1920.0 * 0.97 - 440.0, hud.notif_top), Vector2(440, 400))
	var rects := {"wanted": wr, "weapon": weapon, "money": money, "card": card}
	var over := 0.0
	var names := rects.keys()
	for a in names.size():
		for b in range(a + 1, names.size()):
			var x: Rect2 = (rects[names[a]] as Rect2).intersection(rects[names[b]])
			over += x.get_area()
	t.ok(i.elements.money.visible and w2.chips.size() == 4 and wr.has_area(), "stars, 4 chips and the money all drawn (%s, %s)" % [w2.rect, i.elements.money.rect])
	t.ok(over == 0.0, "the top right stack overlaps by 0 px (%s)" % rects)
	t.ok(money.end.y <= 360.0 and money.position.y >= weapon.end.y, "the money stays in the top third under the weapon slot (%s)" % money)
	t.ok(wr.end.x <= 1920.0 * 0.97 + 0.5 and wr.position.y >= 54.0 - 0.5, "the stars keep the safe margins (%s)" % wr)
	var chip_px := float(w2.chipRects[0].rect[2])
	t.ok(chip_px >= 36.0 and chip_px <= 44.0 and Style.icon("chip_face") != null and Style.icon("star_filled") != null, "chips about 40 px with the kit icons")
	# level 0 hides the group through the motion module
	hud.set_wanted({"level": 0})
	await tree.process_frame
	var mid: Dictionary = hud.info().elements.wanted
	await _settle(hud)
	var gone: Dictionary = hud.info().elements.wanted
	t.ok(mid.shownLevel == 5 and not gone.visible and not gone.drawn and gone.filled == 0 and hud.motion.group("wanted").want == false,
		"level 0 fades the group out with the last level drawn, then hides it (%s, %s)" % [mid.alpha, gone.alpha])
	hud.queue_free()
	player.queue_free()
	root.size = old_size
	await tree.process_frame


func _settle(hud: CanvasLayer) -> void:
	await tree.process_frame
	for n in 40:
		hud.motion.step(DT)
	await tree.process_frame
	await tree.process_frame


static func _rect(a: Array) -> Rect2:
	return Rect2(float(a[0]), float(a[1]), float(a[2]), float(a[3]))
