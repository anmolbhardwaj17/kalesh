## Road studs (P2-640): placement from the road faces' lane frame (road_stud_place.gd), the stud mesh
## (road_stud_draw.gd) and the system on real test tiles. Colours by IRC:35-2015 5.4 (white lane lines, red left edge,
## yellow median edge), studs in the gaps of dashed lines (5.3.1), none on galis and minor roads, fewer and broken in
## poorer areas, and no stud in the road's plane (the placement layer resolver and the mesh finish audit).
extends RefCounted

const Place := preload("res://world/systems/road_stud_place.gd")
const Draw := preload("res://render/road_stud_draw.gd")
const Glint := preload("res://render/road_stud_glint.gd")
const Studs := preload("res://world/systems/road_studs.gd")
const TileReader := preload("res://world/streaming/tile_reader.gd")
const Finish := preload("res://world/kits/mesh_finish.gd")
const Layers := preload("res://world/kits/placement_layers.gd")
const Audit := preload("res://world/kits/placement_audit.gd")

var t
var tree


## A straight one-way carriageway running north (-z) from z = 0 to z = -len: `n` lanes 3.5 m wide from x = 0 east,
## each lane's faces one quad, UV.x 0 at its west border, UV.y metres along; codes: the west border an edge (3, left of
## the northward travel: the shoulder, traffic keeps left), the east border an edge (right of it: the median side),
## dashed between.
static func _road(n: int, length: float) -> Dictionary:
	var pos := PackedVector3Array()
	var uv := PackedVector2Array()
	var uv2 := PackedVector2Array()
	var idx := PackedInt32Array()
	for k in n:
		var x0 := k * 3.5
		var x1 := x0 + 3.5
		var cl := 3.0 if k == 0 else 1.0
		var cr := 3.0 if k == n - 1 else 1.0
		var b := pos.size()
		for v: Array in [[x0, 0.0, 0.0, 0.0], [x1, 0.0, 1.0, 0.0], [x1, -length, 1.0, length], [x0, -length, 0.0, length]]:
			pos.append(Vector3(v[0], 0.0, v[1]))
			uv.append(Vector2(v[2], v[3]))
			uv2.append(Vector2(cl, cr))
		idx.append_array(PackedInt32Array([b, b + 1, b + 2, b, b + 2, b + 3]))
	return {"pos": pos, "uv": uv, "uv2": uv2, "idx": idx}


static func _lanes(n: int, length: float, cls: String, layer := 0, gali := false) -> Array:
	var out := []
	for k in n:
		var x := k * 3.5 + 1.75
		out.append({"cls": cls, "layer": layer, "gali": gali, "pts": PackedVector3Array([Vector3(x, 0, 0), Vector3(x, 0, -length)])})
	return out


## A one-cell style grid of wear and paint.
static func _grid(wear: float, paint: float) -> Dictionary:
	var rgba := PackedByteArray([int(wear * 255.0), int(paint * 255.0), 0, 0])
	return {"w": 1, "h": 1, "rgba": rgba, "rect": Vector4(-5000.0, -5000.0, 10000.0, 1.0)}


static func _all(res: Dictionary) -> Array:
	var out := []
	for ck: Vector2i in res.chunks:
		var b: PackedFloat32Array = res.chunks[ck]
		for o in range(0, b.size(), Place.FLOATS):
			out.append({"p": Vector3(b[o + 3], b[o + 7], b[o + 11]), "colour": int(b[o + 12]), "state": int(b[o + 13]), "active": int(b[o + 14])})
	return out


func test_a_rich_fast_road_has_full_rows_coloured_by_irc() -> void:
	var res := Place.place([_road(3, 600.0)], _lanes(3, 600.0, "trunk"), PackedVector3Array(), _grid(0.28, 0.9))
	var all := _all(res)
	var lines := _rows(all)
	# 4 lines: the shoulder edge (x 0.28), two lane lines (3.5, 7.0), the median edge (10.5 - 0.28)
	t.ok(lines.size() == 4, "four rows of studs (%s)" % str(lines.keys()))
	t.ok(lines.has(10.22) and int(lines[10.22].colour) == 1, "the median side edge (right of the travel) is yellow (%s)" % str(lines.get(10.22)))
	t.ok(lines.has(0.28) and int(lines[0.28].colour) == 2, "the shoulder side edge (left of the travel) is red (%s)" % str(lines.get(0.28)))
	t.ok(lines.has(3.5) and int(lines[3.5].colour) == 0 and lines.has(7.0) and int(lines[7.0].colour) == 0, "the lane lines are white")
	# 600 m at 7.5 m: 80 a row, a rich area loses at most a few
	var rich: Dictionary = res.counts.rich
	t.ok(int(rich.placed) >= 300 and int(rich.missing) <= 16, "a rich fast road keeps full rows: %s" % str(rich))
	# the lane line studs sit in the middle of the gap between dashes (s mod 7.5 = 5.25), never on a dash
	var on_dash := 0
	for s: Dictionary in all:
		var sv := -(s.p as Vector3).z
		if fposmod(sv, Place.DASH_PERIOD) < 3.0:
			on_dash += 1
	t.ok(on_dash == 0, "no stud on a dash (%d)" % on_dash)


## Owner 2026-11-28 (P2-652): an ordinary city arterial has no studs in the middle of the road, only its red left edge
## and yellow median edge rows; a flyover deck of the same class keeps its white lane line rows.
func test_a_city_arterial_has_only_edge_rows_and_a_deck_keeps_its_lane_lines() -> void:
	for cls: String in ["primary", "secondary", "primary_link"]:
		var res := Place.place([_road(3, 600.0)], _lanes(3, 600.0, cls), PackedVector3Array(), _grid(0.28, 0.9))
		var lines := _rows(_all(res))
		var white := _all(res).filter(func(s: Dictionary) -> bool: return int(s.colour) == 0).size()
		t.ok(lines.size() == 2 and lines.has(0.28) and lines.has(10.22) and white == 0 and int(res.skipped.slow_line) > 0,
			"%s: only the two edge rows, no white stud (%s, %d white)" % [cls, str(lines.keys()), white])
	var deck := Place.place([_road(3, 600.0)], _lanes(3, 600.0, "primary", 1), PackedVector3Array(), _grid(0.28, 0.9))
	var dl := _rows(_all(deck))
	t.ok(dl.size() == 4 and int(dl[3.5].colour) == 0, "a primary flyover deck keeps its white lane lines (%s)" % str(dl.keys()))


static func _rows(all: Array) -> Dictionary:
	var lines := {}
	for s: Dictionary in all:
		var x := snappedf((s.p as Vector3).x, 0.01)
		if not lines.has(x):
			lines[x] = {"n": 0, "colour": s.colour}
		lines[x].n += 1
	return lines


func test_a_bright_glint_keeps_its_amber_or_red_hue() -> void:
	for k in [1, 2]:
		for s: float in [0.3, 1.0, 3.0, 6.6]:
			var c := Glint.tint(Glint._refl(k), s)
			var hi := maxf(c.r, maxf(c.g, c.b))
			var lo := minf(c.r, minf(c.g, c.b))
			var sat := (hi - lo) / maxf(hi, 1e-4)
			t.ok(hi <= Glint.GLINT_CAP + 1e-4 and sat >= 0.9 and c.h * 360.0 < 35.0 and c.a <= 1.0 and c.a > 0.0,
				"%s at %.1f: brightest channel %.2f, saturation %.2f, hue %.0f, alpha %.2f" % [["", "amber", "red"][k], s, hi, sat, c.h * 360.0, c.a])


func test_poorer_areas_have_gaps_and_broken_studs_and_galis_none() -> void:
	var road := _road(3, 1500.0)
	var rich := Place.place([road], _lanes(3, 1500.0, "secondary"), PackedVector3Array(), _grid(0.25, 0.9))
	var poor := Place.place([road], _lanes(3, 1500.0, "secondary"), PackedVector3Array(), _grid(0.7, 0.6))
	var r: Dictionary = rich.counts.rich
	var p: Dictionary = poor.counts.poor
	var r_share := float(r.missing) / float(r.missing + r.placed)
	var p_share := float(p.missing) / float(p.missing + p.placed)
	t.ok(p_share > 0.25 and r_share < 0.05, "missing share: poor %.2f, rich %.2f" % [p_share, r_share])
	t.ok(int(p.cracked) + int(p.sunk) > int(p.placed) * 0.15, "poor: cracked %d and sunk %d of %d" % [int(p.cracked), int(p.sunk), int(p.placed)])
	var faded := Place.place([road], _lanes(3, 1500.0, "primary"), PackedVector3Array(), _grid(0.8, 0.25))
	t.ok(int(faded.count) == 0, "a poor area whose paint is mostly gone has none (%d)" % int(faded.count))
	var gali := Place.place([road], _lanes(3, 1500.0, "primary", 0, true), PackedVector3Array(), _grid(0.3, 0.9))
	t.ok(int(gali.count) == 0 and int(gali.skipped.gali) > 0, "a gali has none")
	var minor := Place.place([road], _lanes(3, 1500.0, "residential"), PackedVector3Array(), _grid(0.3, 0.9))
	t.ok(int(minor.count) == 0, "a residential road has none")


func test_solar_studs_on_expressways_decks_and_high_grade_areas() -> void:
	var road := _road(3, 300.0)
	for c: Array in [["motorway", 0, 0.5], ["primary", 1, 0.5], ["primary", 0, 0.2]]:
		var res := Place.place([road], _lanes(3, 300.0, str(c[0]), int(c[1])), PackedVector3Array(), _grid(float(c[2]), 0.9))
		var act := 0
		var lane_act := 0
		for s: Dictionary in _all(res):
			act += int(s.active)
			var x := (s.p as Vector3).x
			if int(s.active) == 1 and (absf(x - 3.5) < 0.01 or absf(x - 7.0) < 0.01):
				lane_act += 1
		t.ok(act > 0 and lane_act == 0, "%s layer %d wear %.1f: %d solar studs on the edges, none on lane lines" % [c[0], c[1], c[2], act])
	var plain := Place.place([road], _lanes(3, 300.0, "primary"), PackedVector3Array(), _grid(0.5, 0.9))
	t.ok(_all(plain).all(func(s: Dictionary) -> bool: return int(s.active) == 0), "a plain arterial in a middle area has no solar studs")


func test_no_stud_by_a_stop_line_and_none_twice() -> void:
	var road := _road(2, 100.0)
	var marks := PackedVector3Array()
	for x in range(0, 8):
		marks.append(Vector3(x, 0.02, -50.0))
	var res := Place.place([road], _lanes(2, 100.0, "trunk"), marks, _grid(0.1, 1.0))
	var near := 0
	for s: Dictionary in _all(res):
		if absf((s.p as Vector3).z + 50.0) < 2.0:
			near += 1
	t.ok(near == 0 and int(res.skipped.marking) > 0, "no stud on the marks (%d near, %d left out)" % [near, int(res.skipped.marking)])
	# the line between the lanes is a border of both: one stud a spot
	var keys := {}
	var twice := 0
	for s: Dictionary in _all(res):
		var k := Vector2i(roundi((s.p as Vector3).x * 10.0), roundi((s.p as Vector3).z * 10.0))
		twice += 1 if keys.has(k) else 0
		keys[k] = true
	t.ok(twice == 0 and int(res.skipped.dup) > 0, "every spot once (%d twice, %d shared borders folded)" % [twice, int(res.skipped.dup)])


func test_the_stud_mesh_is_finished_and_sits_off_the_road_plane() -> void:
	var m := Draw.stud_mesh()
	var aabb := m.get_aabb()
	t.ok(aabb.size.x > 0.095 and aabb.size.x < 0.105 and aabb.size.z > 0.095 and aabb.size.z < 0.105, "about 10 by 10 cm (%s)" % str(aabb.size))
	t.ok(aabb.end.y > 0.018 and aabb.end.y < 0.022 and aabb.position.y < -0.003, "2 cm high, its foot under the road (%s)" % str(aabb))
	t.ok(Finish.mesh_overlaps(m).is_empty(), "no coplanar faces in the stud (mesh finish audit)")
	# the reflector faces face along the road (x) and up, never into the road
	var a := m.surface_get_arrays(0)
	var refl := 0
	for i in (a[Mesh.ARRAY_COLOR] as PackedColorArray).size():
		if (a[Mesh.ARRAY_COLOR] as PackedColorArray)[i].r > 0.5:
			refl += 1
			var n: Vector3 = (a[Mesh.ARRAY_NORMAL] as PackedVector3Array)[i]
			if absf(n.x) < 0.55 or n.y < 0.0:
				refl = -1000
	t.ok(refl == 8 or refl == 12, "two reflector faces of two triangles, facing along the road (%d vertices)" % refl)
	# the placement layer resolver: a stud on the road is no fight (its only face near the road plane is under it)
	var road_quad := ArrayMesh.new()
	var q := []
	q.resize(Mesh.ARRAY_MAX)
	q[Mesh.ARRAY_VERTEX] = PackedVector3Array([Vector3(-1, 0, -1), Vector3(1, 0, -1), Vector3(1, 0, 1), Vector3(-1, 0, -1), Vector3(1, 0, 1), Vector3(-1, 0, 1)])
	road_quad.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, q)
	var insts := [{"mesh": road_quad, "xf": Transform3D.IDENTITY, "id": "road", "key": -1, "uid": "road|-1", "piece": false, "col": "road", "fixed": true}]
	for k in 4:
		insts.append({"mesh": m, "xf": Transform3D(Basis.IDENTITY, Vector3(-0.6 + k * 0.4, 0, 0)), "id": "stud", "key": k, "uid": "stud|%d" % k, "piece": true, "col": "pstud%d" % k})
	var res := Layers.resolve(insts)
	t.ok(int(res.fights) == 0 and (res.moves as Dictionary).is_empty() and (res.drops as Dictionary).is_empty(), "the layer resolver finds no stud in the road's plane (%d fights)" % int(res.fights))
	t.ok(Audit.new().audit(insts, Layers.NEAR_M).is_empty(), "the placement audit: no fight")


func test_the_system_places_studs_on_a_real_tile() -> void:
	var total := 0
	var arterial := 0
	for path: String in ["res://world/test_tiles/-3_-6.ktl", "res://world/test_tiles/8_-5.ktl", "res://world/test_tiles/9_-5.ktl"]:
		var tile := TileReader.read(path)
		if not tile.get("ok", false):
			continue
		var sys := Studs.new(Node3D.new())
		var res: Dictionary = sys.prepare(tile)
		total += int(res.count)
		var head: Variant = tile.header.get("lanes")
		if head is Dictionary:
			for l: Dictionary in head.list:
				if str(l.get("cls", "")).trim_suffix("_link") in Place.ARTERIAL:
					arterial += 1
		(sys.draw as Node).free()
	t.ok(arterial == 0 or total > 0, "the test tiles' arterials get studs (%d studs, %d arterial lane pieces)" % [total, arterial])


## P2-656: the draw node outlives the tiles (world_stream.gd keeps it); dropping its last tile empties the MultiMesh
## and the glint at once, with no camera to rebuild it.
func test_dropping_the_last_tile_empties_the_draw() -> void:
	var draw: Node3D = Draw.new()
	tree.root.add_child(draw)
	var res := Place.place([_road(3, 300.0)], _lanes(3, 300.0, "trunk"), PackedVector3Array(), _grid(0.28, 0.9))
	draw.add_tile(Vector2i(0, 0), res)
	draw._rebuild(Vector3(5, 0, -150))
	var shown: int = draw.mm.instance_count
	var glints: int = (draw.glint.studs as PackedFloat32Array).size()
	t.ok(shown > 0 and glints > 0, "a live tile is drawn (%d studs, %d glint floats)" % [shown, glints])
	draw.drop_tile(Vector2i(0, 0))
	t.ok(draw.mm.instance_count == 0 and int(draw.info().drawn) == 0 and (draw.glint.studs as PackedFloat32Array).is_empty() and draw.glint.mm.instance_count == 0,
		"its drop leaves no stud in the MultiMesh or the glint (%d, %d)" % [draw.mm.instance_count, (draw.glint.studs as PackedFloat32Array).size()])
	draw.free()


func test_the_glint_lights_a_stud_in_a_beam_and_not_behind_it() -> void:
	# a lamp at 0.7 m looking along +x, the eye 6.5 m behind it and 3 m up (the chase camera)
	var lamps := [[Vector3(0, 0.7, 0), Vector3(1, 0, 0)]]
	var eye := Vector3(-6.5, 3.0, 0)
	var ahead := Glint._retro(Vector3(40, 0.015, 0.0), Vector3(1, 0, 0), eye, lamps)
	var side := Glint._retro(Vector3(40, 0.015, 0.0), Vector3(1, 0, 0), Vector3(30, 1.5, 25), lamps)
	var behind := Glint._retro(Vector3(-20, 0.015, 0.0), Vector3(1, 0, 0), eye, lamps)
	var wide := Glint._retro(Vector3(20, 0.015, 20.0), Vector3(1, 0, 0), eye, lamps)
	var turned := Glint._retro(Vector3(40, 0.015, 0.0), Vector3(0, 0, 1), eye, lamps)
	t.ok(ahead > 0.3, "a stud 40 m ahead in the beam returns it to the chase eye (%.3f)" % ahead)
	t.ok(side > 0.02 and side < ahead * 0.5, "seen from the side it is a softer gleam (%.3f of %.3f)" % [side, ahead])
	t.ok(behind == 0.0 and wide == 0.0, "nothing behind the lamp or 45 degrees off its beam (%.3f, %.3f)" % [behind, wide])
	t.ok(turned < 0.01, "no return off a face turned across the beam (%.3f)" % turned)
