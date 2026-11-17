## The grey drivable test's fly mode parts (P2-200): its place list, the map key's projection, the key help and keys,
## the building collider split, and the precision probe.
extends RefCounted

const FlyPlaces := preload("res://world/fly_places.gd")
const GreyMap := preload("res://ui/grey_map.gd")
const GreyHud := preload("res://ui/grey_hud.gd")
const Colliders := preload("res://world/systems/colliders.gd")
const PrecisionProbe := preload("res://debug/precision_probe.gd")
const LabelDeclutter := preload("res://world/systems/label_declutter.gd")

var t
var tree: SceneTree


func test_grey_place_list() -> void:
	var raw := FlyPlaces.load_file("res://data/grey_fly_places.json")
	t.ok(raw.size() >= 200, "the grey place list has the design's places (%d)" % raw.size())
	var ids := {}
	for p: Dictionary in raw:
		t.ok(p.has("x") and p.has("z") and p.has("name"), "place %s is an x z world point with a name" % p.get("id"))
		t.ok(not ids.has(p.id), "id %s is unique" % p.id)
		ids[p.id] = true
	var res: Dictionary = FlyPlaces.resolve(raw, {}, Callable(), Callable())
	t.ok((res.places as Array).size() == raw.size() and (res.outside as Array).is_empty(), "every grey place resolves with no geo frame")
	# one coordinate system: India Gate on the pivot, Cyber City south-west (+Z is south), Laxmi Nagar east
	var by := {}
	for p: Dictionary in res.places:
		by[p.id] = p
	var ig: Dictionary = by["lm_india_gate"]
	t.near(float(ig.x), 621.6, 0.05, "India Gate stands on the pilot's pivot (x)")
	t.near(float(ig.z), 467.2, 0.05, "India Gate stands on the pilot's pivot (z)")
	var cc: Dictionary = by["lm_cyber_city_towers"]
	t.ok(float(cc.x) < float(ig.x) - 5000.0 and float(cc.z) > float(ig.z) + 5000.0, "Cyber City is south-west of India Gate (+X east, -Z north)")


func test_map_projection() -> void:
	var cal := GreyMap.load_cal()
	t.ok(not cal.is_empty(), "game/data/grey_map.json reads")
	if cal.is_empty():
		return
	# India Gate is design km (0, 0): on the overview at pad + (0 - view0) * scale
	var ig := GreyMap.world_to_px(cal, 621.6, 467.2)
	t.near(ig.x, float(cal.padL) + 9.55 * float(cal.pxPerKmX), 0.01, "India Gate's map pixel (u)")
	t.near(ig.y, float(cal.padT) + 6.95 * float(cal.pxPerKmY), 0.01, "India Gate's map pixel (v)")
	var east := GreyMap.world_to_px(cal, 1621.6, 467.2)
	var north := GreyMap.world_to_px(cal, 621.6, -532.8)
	t.ok(east.x > ig.x and absf(east.y - ig.y) < 1e-6, "east is right on the map")
	t.ok(north.y < ig.y and absf(north.x - ig.x) < 1e-6, "north (-Z) is up on the map")
	for w: Vector2 in [Vector2(-6098.4, 6607.2), Vector2(1800, -1300), Vector2(5000, -6000)]:
		var px := GreyMap.world_to_px(cal, w.x, w.y)
		var back := GreyMap.px_to_world(cal, px.x, px.y)
		t.near(back.distance_to(w), 0.0, 0.01, "a world point comes back from its map pixel (%s)" % w)
	t.near(GreyMap.marker_rotation(PI / 2.0), PI / 2.0, 1e-6, "heading east turns the arrow a quarter right")


func test_keys_and_help() -> void:
	var line := GreyHud.keys_text(false, false, false)
	t.ok("B buildings: hidden" in line and "N map" in line and "F8 fly" in line, "the key help names the keys: %s" % line)
	t.ok("B buildings: shown" in GreyHud.keys_text(true, true, true), "it says when the buildings are shown")
	var want := {"grey_buildings": KEY_B, "grey_map": KEY_N}
	for a: String in want:
		var bound := false
		if InputMap.has_action(a):
			for e in InputMap.action_get_events(a):
				if e is InputEventKey and e.physical_keycode == want[a]:
					bound = true
		t.ok(bound, "%s is bound to %s" % [a, OS.get_keycode_string(want[a])])


func test_building_faces_split_off() -> void:
	var a := Vector3(0, 0, 0)
	var b := Vector3(1, 0, 0)
	var c := Vector3(0, 0, 1)
	var d := Vector3(5, 3, 5)
	var e := Vector3(6, 3, 5)
	var f := Vector3(5, 3, 6)
	var marks := {d: true, e: true, f: true, a: true}
	var faces := PackedVector3Array([a, b, c, d, e, f, a, e, f])
	var parts: Array = Colliders.split_faces(faces, marks)
	t.ok((parts[0] as PackedVector3Array).size() == 3, "the ground triangle stays (one building vertex is not enough)")
	t.ok((parts[1] as PackedVector3Array).size() == 6, "triangles with all three vertices on a building are split off")


func test_precision_numbers() -> void:
	t.near(PrecisionProbe._ulp(7000.0), pow(2.0, -11.0), 1e-12, "32 bit floats are 0.49 mm apart at 7 km")
	t.near(PrecisionProbe._ulp(500.0), pow(2.0, -15.0), 1e-12, "and 0.03 mm at 500 m")


## P2-226: the place labels shrink and fade with distance, never overlap on screen, and stop at the cap.
func test_label_declutter() -> void:
	var o := LabelDeclutter.DEFAULTS
	t.near(LabelDeclutter.scale_at(100.0), 1.0, 1e-6, "full size near the camera")
	t.near(LabelDeclutter.scale_at(float(o.far_m) + 500.0), float(o.min_scale), 1e-6, "smallest past far_m")
	var mid := (float(o.near_m) + float(o.far_m)) * 0.5
	t.ok(LabelDeclutter.scale_at(mid) < 1.0 and LabelDeclutter.scale_at(mid) > float(o.min_scale), "in between it shrinks")
	t.near(LabelDeclutter.alpha_at(100.0), 1.0, 1e-6, "opaque near the camera")
	t.near(LabelDeclutter.alpha_at(float(o.far_m)), 0.0, 1e-6, "gone at far_m")
	t.ok(LabelDeclutter.alpha_at(float(o.far_m) * 0.9) > 0.0 and LabelDeclutter.alpha_at(float(o.far_m) * 0.9) < 1.0, "fading near far_m")
	t.ok(LabelDeclutter.plan([]).is_empty(), "no labels, none shown")
	# a horizon band: 60 far labels side by side on one screen row, each 100 px wide, 10 px apart
	var band: Array = []
	for i in 60:
		band.append({"i": i, "dist": 1500.0 + i, "screen": Vector2(20.0 + i * 10.0, 300.0), "size": Vector2(100, 20)})
	var shown := LabelDeclutter.plan(band)
	t.ok(shown.size() >= 1 and shown.size() <= 12, "the band shows a few labels, not all 60 (%d)" % shown.size())
	t.ok(int(shown[0].i) == 0, "the nearest label is kept first")
	var boxes: Array[Rect2] = []
	for c: Dictionary in shown:
		var b: Dictionary = band[int(c.i)]
		var sz: Vector2 = (b.size as Vector2) * float(c.scale)
		boxes.append(Rect2((b.screen as Vector2) - sz * 0.5, sz))
	var overlap := false
	for a in boxes.size():
		for b in range(a + 1, boxes.size()):
			overlap = overlap or boxes[a].intersects(boxes[b])
	t.ok(not overlap, "no two shown labels overlap on screen")
	# spread labels never overlap, so only the cap stops them
	var grid: Array = []
	for i in 100:
		grid.append({"i": i, "dist": 200.0 + i, "screen": Vector2((i % 10) * 200.0, floorf(i / 10.0) * 60.0), "size": Vector2(80, 20)})
	t.ok(LabelDeclutter.plan(grid).size() == int(o.cap), "at most cap labels show (%d)" % LabelDeclutter.plan(grid).size())
	# a label past far_m is never shown, whatever the room
	t.ok(LabelDeclutter.plan([{"i": 0, "dist": float(o.far_m) + 1.0, "screen": Vector2(10, 10), "size": Vector2(10, 10)}]).is_empty(), "past far_m none show")
