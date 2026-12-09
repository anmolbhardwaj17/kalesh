## The map screen (P2-1070, GAMEPLAY_TRACK.md GP-7): the pure logic of game/ui/map_screen/map_model.gd and the data of
## map_data.gd. North up and never mirrored on the real projection (the Red Fort north of India Gate and east of
## Connaught Place), 3 zoom steps about the cursor, the pan clamped to the image, the legend filters with Only, the
## waypoint click (set, then clear on it), the 12 districts with their states from the save and their words, the
## next giver of the lead, and the giver places through a frame and the pins.
extends RefCounted

const Model := preload("res://ui/map_screen/map_model.gd")
const Data := preload("res://ui/map_screen/map_data.gd")
const GreyMap := preload("res://ui/grey_map.gd")
const Save := preload("res://core/save.gd")
const Words := preload("res://ui/hud/hud_words.gd")
const Frame := preload("res://geo/world_frame.gd")

var t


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
	t.ok(Model.ROWS.size() == 4, "four legend rows")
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
