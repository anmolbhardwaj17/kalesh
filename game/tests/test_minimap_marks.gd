## The minimap's route line and marks (P2-1120, the owner's GTA VI minimap image): the route fades out toward the player
## (alpha under 0.2 within 30 px of the arrow, over 0.8 mid route), the destination dot sits on the rounded edge when
## the goal is off the map, and the waypoint dots, giver and custom marker icons draw from the look kit
## (hud_style.gd ICONS) and overlap the distance text, the north disc and the arrow disc by 0 px (rects).
extends RefCounted

const Model := preload("res://ui/hud/minimap_model.gd")
const Minimap := preload("res://ui/hud/minimap.gd")
const Style := preload("res://ui/hud/hud_style.gd")
const Hud := preload("res://ui/hud/hud.gd")

var t
var tree: SceneTree

const SIZE := Vector2(340, 200)


static func _disc(c: Vector2, r: float) -> Rect2:
	return Rect2(c - Vector2(r, r), Vector2(r, r) * 2.0)


func test_route_fades_toward_the_player() -> void:
	t.ok(Model.route_alpha(0.0) == 0.0 and Model.route_alpha(14.0) == 0.0, "alpha 0 at the arrow and to 14 px (just outside its disc)")
	t.ok(Model.route_alpha(30.0) < 0.2, "alpha under 0.2 at 30 px (%.3f)" % Model.route_alpha(30.0))
	t.ok(Model.route_alpha(45.0) > 0.25 and Model.route_alpha(45.0) < 0.6, "half faded about 45 px out: a long tail (%.3f)" % Model.route_alpha(45.0))
	t.ok(Model.route_alpha(74.0) == 1.0 and Model.route_alpha(140.0) == 1.0, "full from 74 px")
	t.ok(absf(Model.route_alpha(60.0, 2.0) - Model.route_alpha(30.0)) < 1e-6, "the fade scales with the HUD scale")
	var mono := true
	for d in range(0, 80):
		if Model.route_alpha(float(d + 1)) < Model.route_alpha(float(d)):
			mono = false
	t.ok(mono, "the alpha never drops going away from the player")
	# a route from the arrow straight up, then right along the top: near and mid read back
	var arrow := Vector2(170, 150)
	var pts := PackedVector2Array([arrow, Vector2(170, 60), Vector2(400, 60)])
	var look := Model.route_look(pts, arrow, Rect2(Vector2.ZERO, SIZE), 18.0, 13.0)
	t.ok(float(look.nearMax) < 0.2, "the highest alpha within 30 px of the arrow is under 0.2 (%.3f)" % look.nearMax)
	t.ok(look.mid != null and float(look.mid.alpha) > 0.8, "mid route alpha over 0.8 (%s)" % [look.mid])
	t.ok(look.near != null and absf(float(look.near.d) - 26.0) <= 2.0, "a sample about 26 px from the arrow (%s)" % [look.near])
	t.ok(float(look.visiblePx) > 200.0, "the run on the panel is read (%s px)" % look.visiblePx)


func test_destination_dot_on_the_edge() -> void:
	var rect := Rect2(Vector2.ZERO, SIZE)
	var arrow := Model.arrow_point(SIZE, 0.75)
	for far: Vector2 in [Vector2(170, -900), Vector2(2000, 150), Vector2(-500, -700), Vector2(170, 900), Vector2(900, -900)]:
		var d := Model.edge_dot(far, arrow, rect, 18.0)
		t.ok(d.clamped and absf(float(d.edge)) <= 0.5, "a goal off the map at %s sits on the edge (%.2f px)" % [far, d.edge])
		var dir := (far - arrow).normalized()
		t.ok(((d.pos as Vector2) - arrow).normalized().dot(dir) > 0.999, "on the ray from the arrow toward it")
	var inside := Model.edge_dot(Vector2(100, 80), arrow, rect, 18.0)
	t.ok(not inside.clamped and inside.pos == Vector2(100, 80), "a goal on the map stays where it is")


func test_marks_settle_off_the_text_and_the_discs() -> void:
	var bounds := Rect2(Vector2.ZERO, SIZE)
	var arrow := _disc(Vector2(170, 150), 13.0)
	var north := _disc(Vector2(170, 13), 11.0)
	var readout := Rect2(12, 12, 64, 22)
	var keep := [arrow, north, readout]
	var marks: Array[Rect2] = [_disc(Vector2(170, 150), 11.0), _disc(Vector2(176, 18), 11.0), _disc(Vector2(30, 20), 7.5),
		Rect2(20, 14, 70, 16), _disc(Vector2(160, 140), 11.0), _disc(Vector2(80, 22), 11.0), _disc(Vector2(12, 12), 11.0)]
	for m: Rect2 in marks:
		var p := Model.settle(m, keep, bounds)
		var o := 0.0
		for k: Rect2 in keep:
			o += Model.overlap(p, k)
		t.ok(o == 0.0 and bounds.encloses(p), "a mark at %s moves to %s: 0 px over the text and the discs" % [m, p])
		t.ok(p.position.distance_to(m.position) < 40.0, "it moves only a little (%.1f px)" % p.position.distance_to(m.position))
	var under := Model.settle(Model.side_off(_disc(Vector2(168, 146), 11.0), arrow), keep, bounds)
	t.ok(Model.overlap(under, arrow) == 0.0 and absf(under.get_center().y - 146.0) < 0.01 and under.get_center().x < 157.0,
		"a mark under the arrow moves sideways to its own side, not up onto the route (%s)" % under)
	var free := _disc(Vector2(260, 100), 11.0)
	t.ok(Model.settle(free, keep, bounds) == free, "a mark clear of them stays put")


func test_marks_draw_from_the_kit() -> void:
	for kind: String in Minimap.MARK_ICONS:
		var id: String = Minimap.MARK_ICONS[kind]
		var tex := Style.icon(id)
		t.ok(id in Style.ICONS and tex != null and tex.resource_path == Style.ICON_DIR + id + ".svg",
			"the %s mark is the kit icon %s" % [kind, id])
	var root := tree.root
	var old_size := root.size
	root.size = Vector2i(1920, 1080)
	var player := Node3D.new()
	player.add_to_group("player")
	root.add_child(player)
	var hud: CanvasLayer = Hud.new()
	root.add_child(hud)
	await tree.process_frame
	await tree.process_frame
	for i in 20:
		hud.motion.step(1.0 / 60.0)
	# a custom marker where the player stands: drawn as the kit's flag, pushed off the arrow disc
	hud.minimap.custom = {"m1": {"at": Vector2.ZERO, "colour": Color("#4fc3f7"), "name": "Lal chowk"}}
	await tree.process_frame
	await tree.process_frame
	var e: Dictionary = hud.info().elements.minimap
	var ms: Array = e.value.marks
	t.ok(ms.size() == 1 and ms[0].kind == "custom" and ms[0].loaded and str(ms[0].texPath).ends_with("custom_flag.svg"),
		"the custom marker draws the kit's flag (%s)" % [ms])
	t.ok(float(e.value.markOverlap.arrow) == 0.0 and float(ms[0].moved) > 0.0, "it sits off the arrow disc (%s)" % [e.value.markOverlap])
	# every kind at once, on the arrow, on the north disc and on a distance text
	var mm: Control = hud.minimap
	var a: Vector2 = mm.arrow_px
	var n: Vector2 = mm.north_px
	var text := Rect2(12, 12, 66, 22)
	var keep: Array = mm.keepouts()
	keep.append(text)
	var raw := [{"kind": "giver", "id": "DRV0", "at": a, "clamped": false},
		{"kind": "custom", "id": "m2", "at": n, "clamped": true, "colour": Color.WHITE},
		{"kind": "stop", "id": "route_m01_gali", "at": Vector2(24, 22), "clamped": true, "label": "Gali"},
		{"kind": "stop", "id": "route_m01_main", "at": n + Vector2(6, 4), "clamped": true, "label": "Main road"}]
	mm.place_marks(raw, keep)
	var over: Array = mm.get("_over").marks
	t.ok(over.size() == 4, "four marks drawn")
	for i in over.size():
		var d: Dictionary = over[i]
		var tex: Texture2D = d.tex
		t.ok(tex != null and tex.resource_path == Style.ICON_DIR + str(Minimap.MARK_ICONS[d.kind]) + ".svg",
			"%s draws %s from the kit" % [raw[i].id, tex.resource_path if tex != null else "nothing"])
		var o := 0.0
		for k: Rect2 in keep:
			o += Model.overlap(d.rect, k)
		t.ok(o == 0.0, "%s overlaps the text, the north disc and the arrow disc by 0 px (%s)" % [raw[i].id, d.rect])
	t.ok(mm.mark_overlap.values().all(func(v: float) -> bool: return v == 0.0), "the info rows say 0 px (%s)" % [mm.mark_overlap])
	t.ok(mm.giver_px.size() == 1 and mm.custom_px.size() == 1 and mm.hint_px.size() == 2, "the giver, custom and hint rows are kept")
	hud.queue_free()
	player.queue_free()
	root.size = old_size
	await tree.process_frame
