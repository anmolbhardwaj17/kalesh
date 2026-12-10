## The ammo and weapon card top right (P2-1123, owner direction 2026-12-10, wanted_ammo_weapon.png): the pure logic of
## game/ui/hud/hud_weapon.gd (the set_weapon state read, the change kinds, the numbers' ease, the card layout, the
## weapons table in game/data/hud.json) and the HUD view at 1920x1080: with stars, chips and the weapon card all on,
## the block keeps its right edge within 2 px and overlaps by 0 px; the lathi shows no numbers; the card hides after
## its calm and wakes on a fire within 2 steps; a hidden card leaves no gap between the chips and the money.
extends RefCounted

const Wp := preload("res://ui/hud/hud_weapon.gd")
const Hud := preload("res://ui/hud/hud.gd")
const Style := preload("res://ui/hud/hud_style.gd")
const DT := 1.0 / 60.0

var t
var tree: SceneTree


func test_parse_state() -> void:
	var tab := Wp.DEFAULT_WEAPONS
	var p := Wp.parse({"id": "pistol", "clip": 12, "reserve": 48}, tab)
	t.ok(p.id == "pistol" and p.clip == 12 and p.reserve == 48 and p.ammo and (p.errors as Array).is_empty(), "a pistol reads (%s)" % p)
	p = Wp.parse({"id": "lathi", "clip": 5, "reserve": 9}, tab)
	t.ok(p.id == "lathi" and not p.ammo and p.clip == 0 and p.reserve == 0, "a melee weapon carries no numbers (%s)" % p)
	p = Wp.parse({"id": "rpg", "clip": 1}, tab)
	t.ok(p.id == "" and (p.errors as Array).size() == 1, "an unknown weapon is an error and reads unarmed (%s)" % p)
	p = Wp.parse({"id": "pistol", "clip": -3, "reserve": "many"}, tab)
	t.ok(p.clip == 0 and p.reserve == 0 and (p.errors as Array).size() == 2, "a count below 0 or not a number is an error (%s)" % p)
	p = Wp.parse({"id": "pistol", "clip": 9.0, "reserve": 48.0}, tab)
	t.ok(p.clip == 9 and p.reserve == 48, "JSON numbers read as whole counts")
	t.ok(Wp.parse({}, tab).id == "" and Wp.parse({"id": null}, tab).id == "", "no id is unarmed")


func test_change_kinds() -> void:
	t.ok(Wp.change("", 0, 0, "pistol", 12, 48) == "switch", "armed from unarmed is a switch")
	t.ok(Wp.change("pistol", 12, 48, "pistol", 9, 48) == "fire", "fewer in the clip, the same reserve: a fire")
	t.ok(Wp.change("pistol", 3, 48, "pistol", 12, 39) == "reload", "a reload moves rounds from the reserve")
	t.ok(Wp.change("pistol", 9, 48, "lathi", 0, 0) == "switch", "another weapon is a switch")
	t.ok(Wp.change("lathi", 0, 0, "", 0, 0) == "holster", "unarmed is a holster")
	t.ok(Wp.change("pistol", 9, 48, "pistol", 9, 48) == "" and Wp.change("", 0, 0, "", 0, 0) == "", "no change is nothing")


func test_ease() -> void:
	t.ok(Wp.eased(12, 9, 0.0, Wp.EASE_S) == 12 and Wp.eased(12, 9, Wp.EASE_S, Wp.EASE_S) == 9 and Wp.eased(12, 9, 1.0, Wp.EASE_S) == 9,
		"the clip eases from 12 to 9 over %.2f s" % Wp.EASE_S)
	var seen: Array[int] = []
	var prev := 12
	var down := true
	for i in 10:
		var n := Wp.eased(12, 9, i * DT, Wp.EASE_S)
		down = down and n <= prev
		prev = n
		if not seen.has(n):
			seen.append(n)
	t.ok(down and seen.size() >= 3, "the numbers step down through the middle values, never back up (%s)" % [seen])
	t.ok(Wp.eased(0, 48, Wp.EASE_S * 0.5, Wp.EASE_S) > 24, "ease out: past half way at half time")


func test_layout() -> void:
	var l := Wp.layout(1.0, true, 40.0, 60.0, 56.0)
	var r: Rect2 = l.reserve
	var c: Rect2 = l.clip
	var i: Rect2 = l.icon
	var w: float = (l.size as Vector2).x
	t.ok(absf(r.end.x - w) < 1e-4 and absf(i.end.x - w) < 1e-4, "the reserve and the side view end on the card's right edge (%s, %s, %s)" % [r, i, w])
	t.near(r.position.x - c.end.x, Wp.NUM_GAP, 1e-4, "the clip sits one gap left of the reserve")
	t.ok(i.position.y >= r.end.y and c.end.y <= i.position.y, "the side view sits under the number row")
	t.ok(i.size == Wp.ICON, "the side view keeps its box")
	var m := Wp.layout(1.0, false, 0.0, 0.0, 0.0)
	t.ok(not m.has("clip") and not m.has("reserve") and (m.icon as Rect2).position.y == 0.0 and (m.size as Vector2) == Wp.ICON,
		"a melee weapon: no numbers, the side view at the top")
	var wide := Wp.layout(1.0, true, 120.0, 150.0, 56.0)
	t.ok(absf((wide.clip as Rect2).position.x) < 1e-4 and (wide.size as Vector2).x > Wp.ICON.x, "long numbers widen the card to the left")
	t.near((Wp.layout(1.5, false, 0, 0, 0).size as Vector2).x, Wp.ICON.x * 1.5, 1e-3, "the card scales with the window")
	var lathi := Wp.layout(1.0, false, 0, 0, 0, Vector2(150, 20))
	t.ok((lathi.icon as Rect2).size == Vector2(150, 20) and (lathi.size as Vector2) == Vector2(150, 20), "a weapon's own box sizes the side view")
	t.near((l.icon as Rect2).position.y - 56.0, Wp.ROW_GAP, 1e-4, "the side view sits ROW_GAP under the numerals' baseline")


func test_weapons_table() -> void:
	var cfg: Dictionary = Hud._read_config()
	var p := Wp.parse_weapons(cfg.get("weapons"))
	t.ok((p.errors as Array).is_empty() and p.weapons.has("pistol") and p.weapons.has("lathi"), "game/data/hud.json weapons reads clean (%s)" % [p.errors])
	t.ok(bool(p.weapons.pistol.ammo) and not bool(p.weapons.lathi.ammo), "the pistol has ammo, the lathi none")
	for wid: String in p.weapons:
		var tex := Style.icon(str(p.weapons[wid].icon))
		var box: Vector2 = p.weapons[wid].box
		var ok := tex != null and absf(float(tex.get_width()) / float(tex.get_height()) - box.x / box.y) < 0.03 * box.x / box.y
		t.ok(ok, "%s: our own side view loads, its aspect matches its box %s" % [wid, box])
	t.ok(float((p.weapons.pistol.box as Vector2).y) <= 48.0, "the pistol is about the numerals' height (%s)" % p.weapons.pistol.box)
	var bad := Wp.parse_weapons({"knife": {"icon": "nope", "ammo": "no", "box": [0, 5]}})
	t.ok((bad.errors as Array).size() == 3, "a missing icon and a bad ammo flag are errors (%s)" % [bad.errors])
	t.ok((Wp.parse_weapons([]).errors as Array).size() == 1 and Wp.parse_weapons(null).weapons.has("pistol"), "a bad table keeps the defaults")


## The HUD in the test tree at 1920x1080: stars, chips and the card all on; the lathi; the calm fade and the wake.
func test_view_block() -> void:
	var root := tree.root
	var old_size := root.size
	root.size = Vector2i(1920, 1080)
	var player := Node3D.new()
	player.add_to_group("player")
	root.add_child(player)
	var hud: CanvasLayer = Hud.new()
	root.add_child(hud)
	await tree.process_frame
	t.ok(not hud.info().elements.weapon.visible, "no card while unarmed")
	hud.demo({"wanted": {"level": 4, "known": ["witnesses", "clothes", "face", "vehicle"]}, "weapon": {"id": "pistol", "clip": 12, "reserve": 48}})
	await _settle(hud)
	var i: Dictionary = hud.info()
	var wp: Dictionary = i.elements.weapon
	var wd: Dictionary = i.elements.wanted
	t.ok(wp.visible and wp.clipText == "12" and wp.reserveText == "48" and wp.icon == "weapon_pistol" and wp.panels == 0,
		"the pistol card: 12 and 48 over the side view (%s %s %s)" % [wp.clipText, wp.reserveText, wp.icon])
	var right := 1920.0 - 1920.0 * 0.03
	var edges := {"stars": _rect(wd.stars[4].rect).end.x, "chips": _rect(wd.chipRects[3].rect).end.x,
		"reserve": _rect(wp.rects.reserve).end.x, "weapon": _rect(wp.rects.icon).end.x}
	var spread := 0.0
	for n: String in edges:
		spread = maxf(spread, absf(float(edges[n]) - right))
	t.ok(spread <= 2.0, "the block keeps its right edge within 2 px of %.0f (%s)" % [right, edges])
	var boxes := {"wanted": _rect(wd.rect), "clip": _rect(wp.rects.clip), "reserve": _rect(wp.rects.reserve), "weapon": _rect(wp.rects.icon)}
	var over := _overlap(boxes)
	t.ok(over == 0.0 and boxes.clip.end.x < boxes.reserve.position.x and boxes.reserve.end.y <= boxes.weapon.position.y,
		"stars, chips, numbers and weapon overlap by 0 px, in that order down (%s)" % boxes)
	# the money joins under the card: still no overlap, still in the top third
	hud.demo({"money": 500})
	await _settle(hud)
	i = hud.info()
	boxes["money"] = _rect(i.elements.money.rect)
	t.ok(_overlap(boxes) == 0.0 and (boxes.money as Rect2).end.y <= 360.0, "the money under the card: 0 px overlap, ends in the top third (%s)" % boxes.money)
	# the lathi: the side view, no numbers
	hud.set_weapon({"id": "lathi"})
	await _settle(hud)
	wp = hud.info().elements.weapon
	t.ok(wp.visible and not wp.numbers and wp.clipText == "" and wp.icon == "weapon_lathi" and not (wp.rects as Dictionary).has("clip"),
		"the lathi: the side view and no numbers (%s)" % wp.rects)
	t.ok(absf(_rect(wp.rects.icon).end.x - right) <= 2.0, "the lathi keeps the right edge")
	# the calm: hidden after 8 s with no fire or switch, then a fire wakes it within 2 steps
	hud.set_weapon({"id": "pistol", "clip": 12, "reserve": 48})
	await _settle(hud)
	for n in int(8.4 / DT):
		hud.motion.step(DT)
	await tree.process_frame
	for n in 20:
		hud.motion.step(DT)
	await tree.process_frame
	var calm: Dictionary = hud.info().elements.weapon
	t.ok(not calm.visible and hud.motion.calm("weapon"), "after 8 s calm the card is gone (alpha %s)" % calm.alpha)
	hud.set_weapon({"id": "pistol", "clip": 9, "reserve": 48})
	var first: float = hud.motion.alpha("weapon")
	await tree.process_frame
	var woke: Dictionary = hud.info().elements.weapon
	t.ok(first > 0.2 and woke.visible and woke.last == "fire", "a fire brings it back on the next frame with no sim step (alpha %.3f at once)" % first)
	await _settle(hud)
	t.ok(hud.info().elements.weapon.clipText == "9", "the clip reads 9 after the ease")
	# holstered: the card goes and the money closes the gap under the chips
	hud.set_weapon({"id": ""})
	await _settle(hud)
	var g: Dictionary = hud.info()
	t.ok(not g.elements.weapon.drawn and float((hud.slots.weapon as Rect2).size.y) == 0.0, "holstered: the card is gone, its slot has no height")
	hud.queue_free()
	player.queue_free()
	root.size = old_size
	await tree.process_frame


func _settle(hud: CanvasLayer) -> void:
	await tree.process_frame
	for n in 40:
		hud.motion.step(DT)
		hud.weapon.step(DT)
	await tree.process_frame
	await tree.process_frame


static func _overlap(boxes: Dictionary) -> float:
	var over := 0.0
	var names := boxes.keys()
	for a in names.size():
		for b in range(a + 1, names.size()):
			over += (boxes[names[a]] as Rect2).intersection(boxes[names[b]]).get_area()
	return over


static func _rect(a: Array) -> Rect2:
	return Rect2(float(a[0]), float(a[1]), float(a[2]), float(a[3]))
