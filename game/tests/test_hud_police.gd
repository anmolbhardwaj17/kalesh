## The police search on the HUD (P2-1167, game/ui/hud/police_view.gd): the read of the wanted runtime (the circle's
## centre and radius, only the units that see the player), the circle and the dots in minimap px through the minimap's
## frame (centre within 0.5 px, radius 150 m at the scale), the red and blue flash, the compass tint while wanted and
## none at 0, Dynamic shows the minimap and the compass while wanted, and in the HUD view at 1920x1080: the circle, one
## dot for one seeing officer of two, and on set_wanted level 0 (the runtime's tick) the circle, the dots and the
## compass tint gone at once.
extends RefCounted

const P := preload("res://ui/hud/police_view.gd")
const Core := preload("res://police/wanted_core.gd")
const MapModel := preload("res://ui/hud/minimap_model.gd")
const CompassModel := preload("res://ui/hud/compass_model.gd")
const Hud := preload("res://ui/hud/hud.gd")

var t
var tree: SceneTree


class FakeRuntime extends Node:
	var core: RefCounted
	var units: Array[Dictionary] = []


func _runtime(lv: int, centre: Vector2) -> FakeRuntime:
	var r := FakeRuntime.new()
	r.core = Core.new()
	if lv > 0:
		r.core.restore(lv, {"block": "", "x": centre.x, "z": centre.y})
	r.add_to_group("wanted_runtime")
	tree.root.add_child(r)
	return r


func test_read() -> void:
	t.ok(int(P.read(tree).level) == 0, "no runtime reads level 0")
	var r := _runtime(1, Vector2(120.0, -40.0))
	r.units.append({"id": "a", "kind": "officer", "eye": Vector3(130.0, 1.6, -45.0), "sees": true})
	r.units.append({"id": "b", "kind": "officer", "eye": Vector3(90.0, 1.6, -45.0), "sees": false})
	var p := P.read(tree)
	t.ok(int(p.level) == 1 and (p.centre as Vector2).is_equal_approx(Vector2(120.0, -40.0)) and is_equal_approx(float(p.radius_m), 150.0),
		"level 1: the circle round the last seen place, 150 m (%s)" % p)
	t.ok((p.seen as Array).size() == 1 and str(p.seen[0].id) == "a" and (p.seen[0].at as Vector2).is_equal_approx(Vector2(130.0, -45.0)),
		"only the unit that sees the player is read (%s)" % [p.seen])
	r.core.reset()
	t.ok(int(P.read(tree).level) == 0, "level 0 once the core clears")
	r.queue_free()
	await tree.process_frame


func test_minimap_px() -> void:
	var size := Vector2(340.0, 200.0)
	var radius := 80.0
	var s := MapModel.px_per_m(size, radius)
	var arrow := MapModel.arrow_point(size, 0.75)
	var player := Vector2(100.0, -20.0)
	for up: float in [0.0, 0.7, -2.1]:
		var xf := MapModel.frame(player, up, s, arrow)
		var p := {"level": 1, "state": "SEARCHING", "centre": Vector2(160.0, -60.0), "radius_m": 150.0,
			"seen": [{"id": "a", "kind": "officer", "at": Vector2(110.0, -25.0)}, {"id": "far", "kind": "officer", "at": Vector2(900.0, 0.0)}]}
		var sp := P.search_px(p, xf, s)
		var want: Vector2 = xf * Vector2(160.0, -60.0)
		t.ok((sp.centre as Vector2).distance_to(want) < 0.5, "up %.1f: the circle's centre at the map point of the last seen place" % up)
		var edge: Vector2 = xf * (Vector2(160.0, -60.0) + Vector2(150.0, 0.0).rotated(0.4))
		t.near(float(sp.radius_px), (sp.centre as Vector2).distance_to(edge), 0.05, "up %.1f: the radius is 150 m at the map's scale" % up)
		var d := P.dots_px(p, xf, size, 1.0)
		t.ok(d.size() == 1 and str(d[0].id) == "a", "up %.1f: a dot for the seen unit on the map, none for one off it (%s)" % [up, d])
		var pushed := P.dots_px(p, xf, size, 1.0, arrow, 20.0)
		var at: Vector2 = pushed[0].at
		t.ok(absf((pushed[0].pos as Vector2).distance_to(arrow) - 20.0) < 0.01 and ((pushed[0].pos as Vector2) - arrow).normalized().dot((at - arrow).normalized()) > 0.999,
			"up %.1f: a dot under the arrow's disc goes to its rim on the same bearing (%s)" % [up, pushed[0]])
	t.ok(P.search_px({"level": 0}, Transform2D.IDENTITY, 1.0).is_empty() and P.dots_px({"level": 0}, Transform2D.IDENTITY, size, 1.0).is_empty(),
		"level 0: no circle and no dots")


func test_flash_and_compass_tint() -> void:
	t.ok(P.flash(0.0) == P.RED and P.flash(P.FLASH_S * 0.49) == P.RED and P.flash(P.FLASH_S * 0.5) == P.BLUE and P.flash(P.FLASH_S * 1.1) == P.RED,
		"the flash: red then police blue, again")
	var on := P.compass_tint({"level": 2}, 0.0)
	t.ok(on.a > 0.5 and Color(on.r, on.g, on.b) == P.RED, "wanted: the compass letters take the red (%s)" % on)
	t.ok(P.compass_tint({"level": 0}, 0.0).a == 0.0, "level 0: no compass tint")
	var c := CompassModel.letter_colour(Color.WHITE, on, 0.6)
	t.ok(c.r > c.b and c.g < 0.5 and is_equal_approx(c.a, 0.6), "the tinted letter is red at its own alpha (%s)" % c)


func test_dynamic_while_wanted() -> void:
	var m := MapModel.new()
	m.seen(false, false, false, false, 0.0, true)
	t.ok(m.visible() and m.why == "wanted", "the minimap shows on foot with no target while wanted (%s)" % m.why)
	var c := CompassModel.new()
	c.seen(false, false, false, 0, true)
	t.ok(c.dynamic_wants() and c.why == "wanted", "the compass shows while wanted (%s)" % c.why)
	c.seen(false, false, false, 0)
	t.ok(c.why == "wanted" and not c.busy, "not busy once the level clears (the calm time runs)")


func test_hud_view_and_clear() -> void:
	var root := tree.root
	var old_size := root.size
	root.size = Vector2i(1920, 1080)
	var player := Node3D.new()
	player.add_to_group("player")
	root.add_child(player)
	player.global_position = Vector3(50.0, 0.0, 10.0)
	var r := _runtime(1, Vector2(70.0, 0.0))
	r.units.append({"id": "a", "kind": "officer", "eye": Vector3(60.0, 1.6, 0.0), "sees": true})
	r.units.append({"id": "b", "kind": "officer", "eye": Vector3(40.0, 1.6, 20.0), "sees": false})
	var hud: CanvasLayer = Hud.new()
	root.add_child(hud)
	for i in 4:
		await tree.process_frame
	var mm: Dictionary = hud.minimap.info(func(_l: Label) -> Variant: return null).value
	var cv: Dictionary = hud.compass.info().value
	t.ok(mm.search != null and int(mm.search.level) == 1, "the minimap draws the circle while wanted (%s)" % [mm.search])
	if mm.search != null:
		t.near(float(mm.search.radiusPx), 150.0 * float(mm.pxPerM), 150.0 * float(mm.pxPerM) * 0.01, "the circle's radius is 150 m at the minimap's scale")
	t.ok((mm.police as Array).size() == 1 and str(mm.police[0].id) == "a", "one dot: the officer that sees the player (%s)" % [mm.police])
	t.ok(bool(cv.tint) and cv.tintColour != null, "the compass carries the police tint (%s)" % cv.tintColour)
	# the level clears: the runtime's tick calls set_wanted at 0; everything goes before any frame
	r.core.reset()
	hud.set_wanted({"level": 0})
	mm = hud.minimap.info(func(_l: Label) -> Variant: return null).value
	cv = hud.compass.info().value
	t.ok(mm.search == null and (mm.police as Array).is_empty() and not bool(cv.tint), "set_wanted 0 clears the circle, the dots and the tint at once (%s %s %s)" % [mm.search, mm.police, cv.tint])
	await tree.process_frame
	mm = hud.minimap.info(func(_l: Label) -> Variant: return null).value
	t.ok(mm.search == null and not bool(hud.compass.info().value.tint), "and they stay clear on the next frame")
	hud.queue_free()
	player.queue_free()
	r.queue_free()
	root.size = old_size
	await tree.process_frame
