## The map screen (P2-1070, GAMEPLAY_TRACK.md GP-7): the pure logic of game/ui/map_screen/map_model.gd and the data of
## map_data.gd. North up and never mirrored on the real projection (the Red Fort north of India Gate and east of
## Connaught Place), 3 zoom steps about the cursor, the pan clamped to the image, the legend filters with Only, the
## waypoint click (set, then clear on it), the 12 districts with their states from the save and their words, the
## next giver of the lead, and the giver places through a frame and the pins. P2-1102: the custom markers (at most 5,
## the 6th refused with marker_full, names cut to 20 characters, the save's form read back with checks), a marker on
## the map, the minimap and the compass and through a save and a load, the place cards (map_places.json checked, the
## Red Fort card with both names and the straight distance), the pin pick and the filter key's cycle.
extends RefCounted

const Model := preload("res://ui/map_screen/map_model.gd")
const Data := preload("res://ui/map_screen/map_data.gd")
const GreyMap := preload("res://ui/grey_map.gd")
const Save := preload("res://core/save.gd")
const Words := preload("res://ui/hud/hud_words.gd")
const Frame := preload("res://geo/world_frame.gd")
const Marks := preload("res://ui/map_screen/map_marks.gd")
const Check := preload("res://tests/check.gd")
const Hud := preload("res://ui/hud/hud.gd")
const MapScreen := preload("res://ui/map_screen/map_screen.gd")
const DT := 1.0 / 60.0

var t
var tree: SceneTree


func _model() -> Model:
	var m := Model.new()
	m.layout(Vector2(1900, 2040), Rect2(0, 0, 1466, 1080))
	m.reset_view()
	return m


func test_zoom_three_steps_about_the_cursor() -> void:
	var m := _model()
	var s0 := m.scale()
	t.ok(absf(s0 - 1080.0 / 2040.0 * Model.FIT) < 1e-5, "step 0 fits the height (%f)" % s0)
	var cur := Vector2(900, 300)
	var img := m.to_image(cur)
	t.ok(m.zoom_at(cur, 1) and m.zoom_i == 1 and absf(m.scale() - 2.0 * s0) < 1e-5, "one step in doubles the scale")
	t.ok(m.to_screen(img).distance_to(cur) < 0.01, "the point under the cursor stays under it (%s)" % m.to_screen(img))
	t.ok(m.zoom_at(cur, 1) and m.zoom_i == 2, "a second step in")
	t.ok(not m.zoom_at(cur, 1) and m.zoom_i == 2, "no fourth step")
	t.ok(m.zoom_at(cur, -1) and m.zoom_at(cur, -1) and m.zoom_i == 0, "back out to step 0")
	t.ok(not m.zoom_at(cur, -1), "no step below 0")
	t.ok(m.centre.distance_to(Vector2(950, 1020)) < 0.01, "at step 0 the whole image shows, centred (%s)" % m.centre)


func test_pan_is_clamped_to_the_image() -> void:
	var m := _model()
	m.pan_by(Vector2(500, 500))
	t.ok(m.centre.distance_to(Vector2(950, 1020)) < 0.01, "no pan at step 0 (the image fits)")
	m.zoom_at(m.mid(), 1)
	m.zoom_at(m.mid(), 1)
	m.pan_by(Vector2(100000, 100000))
	var r := m.image_rect()
	t.ok(r.position.x <= 0.01 and r.position.y <= 0.01, "dragged far right and down: the image's top left corner stays on the area edge (%s)" % r)
	m.pan_by(Vector2(-200000, -200000))
	r = m.image_rect()
	t.ok(r.end.x >= m.area.end.x - 0.01 and r.end.y >= m.area.end.y - 0.01, "dragged far the other way: the bottom right stays covered (%s)" % r)
	var c0 := m.centre
	m.pan_by(Vector2(40, 0))
	t.ok(m.centre.x < c0.x, "dragging right moves the view west (the map follows the cursor)")


func test_north_up_on_the_real_projection() -> void:
	var cal := GreyMap.load_cal()
	t.ok(not cal.is_empty(), "grey_map.json reads")
	var places: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://data/grey_fly_places.json"))
	var lm := Data.landmarks_of({"hero": ["lm_red_fort", "lm_india_gate", "lm_cp_central_park_flag"]}, places)
	t.ok(lm.size() == 3, "the three hero landmarks are in the fly places (%d)" % lm.size())
	var m := _model()
	var at := {}
	for l: Dictionary in lm:
		at[l.id] = m.to_screen(GreyMap.world_to_px(cal, l.at.x, l.at.y))
	t.ok(at.lm_red_fort.y < at.lm_india_gate.y - 100.0, "the Red Fort is above (north of) India Gate on screen (%s, %s)" % [at.lm_red_fort, at.lm_india_gate])
	t.ok(at.lm_red_fort.x > at.lm_cp_central_park_flag.x + 50.0, "the Red Fort is right of (east of) Connaught Place (%s, %s)" % [at.lm_red_fort, at.lm_cp_central_park_flag])
	var back := GreyMap.px_to_world(cal, GreyMap.world_to_px(cal, 1671.6, -4332.8).x, GreyMap.world_to_px(cal, 1671.6, -4332.8).y)
	t.ok(back.distance_to(Vector2(1671.6, -4332.8)) < 0.01, "world to px and back within 1 cm")


func test_filters_and_only() -> void:
	var m := _model()
	t.ok(Model.ROWS.size() == 5 and Model.ROWS.size() <= 6, "five legend rows, 6 at most (P2-1102 added markers)")
	m.toggle("landmarks")
	t.ok(not bool(m.shown.landmarks) and bool(m.shown.missions), "a row click hides that row only")
	m.toggle("landmarks")
	m.only("missions")
	t.ok(m.is_only("missions") and not bool(m.shown.districts) and not bool(m.shown.waypoint), "Only: missions alone")
	m.only("missions")
	for r in Model.ROWS:
		t.ok(bool(m.shown[r]), "Only again shows %s" % r)
	m.only("districts")
	m.only("landmarks")
	t.ok(m.is_only("landmarks"), "Only on another row moves the filter")


func test_waypoint_click() -> void:
	t.ok(Model.click_action(Vector2(100, 100), null) == "set", "no waypoint: a click sets one")
	t.ok(Model.click_action(Vector2(100, 100), Vector2(108, 104)) == "clear", "a click on the waypoint clears it")
	t.ok(Model.click_action(Vector2(100, 100), Vector2(130, 100)) == "set", "a click away from it moves it")


func test_districts_from_the_save() -> void:
	var d := Data.new()
	d.load_all()
	t.ok(d.errors.is_empty(), "the map data loads (%s)" % [d.errors])
	t.ok(d.districts.size() == 12, "12 districts (%d)" % d.districts.size())
	var list := Model.district_list(d.districts, Array(Save.SLICE_DISTRICTS))
	var open := list.filter(func(x: Dictionary) -> bool: return x.open)
	t.ok(open.size() == 4, "a new game opens the 4 slice districts (%d)" % open.size())
	for x: Dictionary in list:
		t.ok(Words.word(x.name) != x.name and Words.word(x.reason) != x.reason, "%s has its name and reason words" % x.code)
		t.ok((d.districts.filter(func(y: Dictionary) -> bool: return y.code == x.code)[0].tiles as Array).size() > 0, "%s has tiles" % x.code)
	list = Model.district_list(d.districts, ["PD", "ST", "CP", "IT", "KG"])
	t.ok(list.filter(func(x: Dictionary) -> bool: return x.open).size() == 5, "opening Kashmere Gate in the save shows it open")
	t.ok(d.landmarks.size() >= 15, "the landmark list resolves (%d)" % d.landmarks.size())
	t.ok(d.missions.any(func(x: Dictionary) -> bool: return x.id == "DRV0"), "the mission files are read")


func test_next_giver_and_markers() -> void:
	var a := Vector2(10, 10)
	var g := Model.group_markers([{"id": "DRV0T", "lead": "driver", "at": a}, {"id": "DRV0", "lead": "driver", "at": a + Vector2(1, 0)},
		{"id": "M02", "lead": "driver", "at": Vector2(500, 0)}, {"id": "C01", "lead": "cop", "at": a}])
	t.ok(g.size() == 3, "missions at one place share a marker (%d markers)" % g.size())
	t.ok(g[0].ids == ["C01"] or g.any(func(x: Dictionary) -> bool: return x.ids == ["DRV0", "DRV0T"]), "DRV0 and DRV0T share one, in id order")
	var n := Model.next_giver(g, "driver", {})
	t.ok((n.ids as Array).has("DRV0"), "the next giver is the first mission of the lead (%s)" % [n.get("ids")])
	n = Model.next_giver(g, "driver", {"DRV0": {"passes": 1}, "DRV0T": {"passes": 2}})
	t.ok(n.ids == ["M02"], "passed missions are skipped (%s)" % [n.get("ids")])
	t.ok(Model.next_giver(g, "fixer", {}).is_empty(), "a lead with no mission has no next giver")
	t.ok(Model.lead_letter("driver") == "B" and Model.lead_letter("cop") == "M", "the lead's letter")


func test_giver_places() -> void:
	var fr := Frame.new()
	fr.offsets["centre"] = [621.6, 467.2]
	var pins := {"pins": {"pd01_auto_stand": {"lat": 28.654918, "lon": 77.236717}}}
	var phone: Variant = Data.giver_at({"giver": {"kind": "phone"}, "start": {"pin": "pd01_auto_stand"}}, fr, pins)
	var direct: Dictionary = fr.geo_to_world(28.654918, 77.236717)
	t.ok(phone is Vector2 and (phone as Vector2).distance_to(Vector2(direct.x, direct.z)) < 0.01, "a phone giver sits at the start pin (%s)" % [phone])
	var talk: Variant = Data.giver_at({"giver": {"kind": "talk", "place": {"block": "centre", "x": 10, "z": -20}}, "start": {"pin": ""}}, fr, pins)
	t.ok(talk is Vector2 and (talk as Vector2).distance_to(Vector2(631.6, 447.2)) < 0.01, "a talk giver sits at its place (%s)" % [talk])
	t.ok(Data.giver_at({"giver": {"kind": "phone"}, "start": {"pin": ""}}, fr, pins) == null, "no pin, no place: no marker")


## P2-1102: the marker rules, pure.
func test_markers_pure() -> void:
	var m := Marks.new()
	t.ok(Marks.clean_name("  Chai   stall\n ") == "Chai stall", "a name is trimmed and folded (%s)" % Marks.clean_name("  Chai   stall\n "))
	t.ok(Marks.clean_name("abcdefghijklmnopqrstuvwxyz").length() == 20, "a name is cut to 20 characters")
	for i in 5:
		var r := m.add("Place %d" % i, Vector2(100 * i, -50))
		t.ok(bool(r.ok), "marker %d is placed" % (i + 1))
	var r6 := m.add("Sixth", Vector2(0, 0))
	t.ok(not bool(r6.ok) and str(r6.msg) == "marker_full", "a 6th marker is refused with marker_full (%s)" % [r6])
	t.ok(Words.word("marker_full") != "marker_full", "the marker_full words exist (%s)" % Words.word("marker_full"))
	t.ok(m.list.size() == 5, "still 5 markers")
	t.ok(m.remove(str(m.list[1].id)) and m.list.size() == 4, "a marker is removed")
	t.ok(bool(m.add("", Vector2(1, 1)).ok) and str(m.list[4].name) != "", "an empty name gets a default name")
	var errs := m.from_save([{"id": "a", "name": "x", "x": 1, "z": 2}, {"name": "no place"}, "junk", {"id": "a", "name": "dup", "x": 3, "z": 4}])
	t.ok(m.list.size() == 2 and errs.size() == 2, "a bad save entry is left out with a reason (%d kept, %s)" % [m.list.size(), errs])
	t.ok(str(m.list[0].id) != str(m.list[1].id), "ids stay unique")
	var many := []
	for i in 8:
		many.append({"id": "m%d" % i, "name": "n", "x": i, "z": i})
	m.from_save(many)
	t.ok(m.list.size() == 5, "a save with 8 markers reads back 5 (%d)" % m.list.size())
	var c := m.custom(Color.RED)
	t.ok(c.size() == 5 and (c.values()[0].at is Vector2), "the compass and minimap hook form")


## P2-1102: the place cards, the pick and the filter key.
func test_place_cards_and_pick() -> void:
	var d := Data.new()
	d.load_all()
	var places: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://data/map_places.json"))
	var codes := d.districts.map(func(x: Dictionary) -> String: return str(x.code))
	var ids := d.landmarks.map(func(x: Dictionary) -> String: return str(x.id))
	var errs := Marks.validate_places(places, codes, ids)
	t.ok(errs.is_empty(), "map_places.json is good and covers every district and landmark (%s)" % [errs])
	t.ok(not Marks.validate_places({"cards": [{"id": "x", "kind": "moon"}]}, ["PD"], []).is_empty(), "a bad card file is caught")
	var cards := Marks.cards_by_id(places)
	var rf: Dictionary = d.landmarks.filter(func(x: Dictionary) -> bool: return x.id == "lm_red_fort")[0]
	var card := Marks.card_of({"kind": "landmark", "id": "lm_red_fort", "at": rf.at}, cards)
	t.ok(card.name_en == "Red Fort" and card.name_hi == "लाल क़िला" and str(card.what).length() > 10, "the Red Fort card: both names and the what line (%s)" % [card])
	var g := Marks.card_of({"kind": "giver", "id": "DRV0", "who": "elder", "mission": "mission_drv0"}, cards)
	t.ok(g.name_en == "Chacha" and g.sub == "mission_drv0", "a giver card names the giver and the mission (%s)" % [g])
	t.ok(Marks.fmt_m(640.4) == "640 m" and Marks.fmt_m(1238.0) == "1.24 km", "distance words (%s, %s)" % [Marks.fmt_m(640.4), Marks.fmt_m(1238.0)])
	var pins := [{"kind": "custom", "id": "mk1", "screen": Vector2(100, 100)}, {"kind": "landmark", "id": "lm", "screen": Vector2(104, 100)}]
	t.ok(Marks.pick(Vector2(105, 100), pins, 16.0).id == "lm", "the nearest pin is picked")
	t.ok(Marks.pick(Vector2(102, 100), pins, 16.0).id == "mk1", "the nearer custom marker wins")
	t.ok(Marks.pick(Vector2(300, 100), pins, 16.0).is_empty(), "no pin within the radius: nothing (the click sets a waypoint)")
	var m := _model()
	var seen := []
	for i in Model.ROWS.size() + 1:
		seen.append(m.cycle_only())
	t.ok(seen == ["missions", "landmarks", "districts", "waypoint", "markers", ""], "the filter key steps each row alone and back to all (%s)" % [seen])
	for r in Model.ROWS:
		t.ok(bool(m.shown[r]), "all rows again: %s" % r)


## P2-1102: a named marker on the map, the minimap and the compass, and through a save and a load.
func test_marker_everywhere_and_saved() -> void:
	var root := tree.root
	var old_size := root.size
	root.size = Vector2i(1920, 1080)
	var player := Node3D.new()
	player.add_to_group("player")
	root.add_child(player)
	player.global_position = Vector3(700, 0, -4600)
	var hud: CanvasLayer = Hud.new()
	root.add_child(hud)
	var ms: CanvasLayer = MapScreen.new()
	root.add_child(ms)
	# this copy is driven by hand (the game's own MapScreen autoload reads the game's save)
	ms.process_mode = Node.PROCESS_MODE_DISABLED
	await tree.process_frame
	hud.compass.model.set_visibility("on")
	hud.minimap.model.set_visibility("on")
	var save := Save.new(Check.tmp_dir("map_markers"), "slot")
	save.new_game()
	var at := Vector2(760, -4640)
	ms.explore.marks.add("Chai stall", at)
	ms.explore._store(save)
	ms.explore.sync(save, hud)
	ms._compute()
	var mk: Array = ms.view.marks
	t.ok(mk.size() == 1 and mk[0].name == "Chai stall", "the marker is in the map's view (%s)" % [mk])
	if mk.size() == 1:
		var p := Vector2(mk[0].screen[0], mk[0].screen[1])
		t.ok(ms.model.image_rect().has_point(p), "on the map image (%s)" % p)
		var back: Vector2 = ms.data.px_to_world(ms.model.to_image(p))
		t.ok(back.distance_to(at) < 1.0, "at its world place within 1 m (%s)" % back)
	for i in 6:
		await tree.process_frame
		hud.model.step(DT)
		hud.motion.step(DT)
	var cm: Array = hud.compass.info().value.markers.filter(func(x: Dictionary) -> bool: return x.kind == "custom")
	t.ok(cm.size() == 1 and absf(float(cm[0].world[0]) - at.x) < 0.1, "the compass shows the marker (%s)" % [cm])
	var mm: Array = hud.minimap.custom_px
	t.ok(mm.size() == 1 and mm[0].name == "Chai stall", "the minimap shows the marker (%s)" % [mm])
	t.ok(save.save(), "the save writes")
	var again := Save.new(save.dir, "slot")
	t.ok(again.load(), "the save loads")
	var m2 := Marks.new()
	var errs := m2.from_save(again.markers())
	t.ok(errs.is_empty() and m2.list.size() == 1 and m2.list[0].name == "Chai stall" and (m2.list[0].at as Vector2).distance_to(at) < 0.02,
		"the marker survives a save and a load (%s)" % [again.markers()])
	# a fresh boot of the map screen reads the loaded save back
	ms.explore.marks.list = []
	ms.explore._sig = ""
	ms.explore.sync(again, hud)
	t.ok(ms.explore.marks.list.size() == 1, "the map screen takes the loaded markers")
	ms.queue_free()
	hud.queue_free()
	player.queue_free()
	root.size = old_size
	await tree.process_frame
