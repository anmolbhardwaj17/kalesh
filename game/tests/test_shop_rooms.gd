## The shop rooms and awnings of P2-320: every room's back wall rect and prop boxes are well formed and sit inside
## the room (props stand on the floor, below the eye), the shader arrays come out padded to 16 rooms, and a sloped
## bar (an awning arm) is a thin tube along its line, not the box round both ends (the owner's black wedges over the
## awnings, 2026-11-24).
extends RefCounted

const M := preload("res://world/kits/module_mesh.gd")
const Rooms := preload("res://world/kits/interior_rooms.gd")
const SF := preload("res://world/kits/kit_shopfront.gd")

var t
var tree: SceneTree


func test_room_back_rects_and_props_are_well_formed() -> void:
	for r: String in Rooms.ROOMS:
		var b: Array = Rooms.BACK[r]
		t.ok(b[0] > 0.05 and b[2] < 0.95 and b[1] > 0.05 and b[3] < 0.95 and b[2] - b[0] > 0.3 and b[3] - b[1] > 0.3,
			"%s: the back wall rect lies inside the image with margins on all sides" % r)
	for r: String in Rooms.PROPS:
		t.ok(r in Rooms.ROOMS, "%s props belong to a room with an image" % r)
		var boxes: Array = Rooms.PROPS[r]
		t.ok(boxes.size() <= 3, "%s has at most three prop boxes (the shader's slots)" % r)
		for p: Array in boxes:
			t.ok(p.size() == 5, "%s: a prop is x0 x1 z0 z1 top" % r)
			t.ok(0.0 <= p[0] and p[0] < p[1] and p[1] <= 1.0 and 0.0 <= p[2] and p[2] < p[3] and p[3] <= 1.0,
				"%s: a prop box lies inside the room" % r)
			# (y down: the top is above the floor at 1 and below the photo's eye, so its top face is what the photo saw)
			t.ok(p[4] > 0.5 and p[4] < 0.99, "%s: a prop stands on the floor below eye height (top y %.2f)" % [r, p[4]])
	var boxes_v := Rooms.prop_boxes()
	var tops := Rooms.prop_tops()
	t.ok(boxes_v.size() == 48 and tops.size() == 16, "48 prop slots and 16 top rows for the shader")
	var cloth := Rooms.index_of("cloth")
	t.ok(boxes_v[cloth * 3].y > boxes_v[cloth * 3].x and absf(tops[cloth].x - 0.95) < 1e-4, "the cloth shop's gaddi rides in its slot")
	var none := Rooms.index_of("home")
	t.ok(boxes_v[none * 3] == Vector4.ZERO, "a room with no props has empty slots")


func test_a_sloped_bar_is_a_tube_along_its_line() -> void:
	var m := M.new()
	m.paint(M.IRON, M.OWN, Color(0.3, 0.3, 0.3))
	var a := Vector3(0.0, 2.7, 0.44)
	var b := Vector3(0.0, 2.25, 1.3)
	m.bar(a, b, 0.028)
	t.ok(m.v.size() == 24, "a sloped bar is 6 quads (got %d vertices)" % m.v.size())
	var axis := (b - a).normalized()
	var worst := 0.0
	for p: Vector3 in m.v:
		# distance of each corner from the bar's line: at most half the diagonal of its section
		var q := p - a
		worst = maxf(worst, (q - axis * q.dot(axis)).length())
	t.ok(worst < 0.028 * 0.75, "every corner lies within the tube's section of the line (%.3f m)" % worst)
	# the axis aligned bar keeps its box
	var m2 := M.new()
	m2.paint(M.IRON, M.OWN, Color(0.3, 0.3, 0.3))
	m2.bar(Vector3(-1.0, 2.0, 0.5), Vector3(1.0, 2.0, 0.5), 0.03)
	var lo := Vector3(INF, INF, INF)
	var hi := -lo
	for p: Vector3 in m2.v:
		lo = lo.min(p)
		hi = hi.max(p)
	t.ok((hi - lo).distance_to(Vector3(2.03, 0.03, 0.03)) < 1e-4, "a level bar is still its box")


func test_an_awning_has_no_plate_above_its_cloth() -> void:
	# the cloth runs from y at the wall line z0 down to y - drop at the front bar z1; nothing but the wall brackets may
	# stand more than a tube's width over it (the old arms were 0.45 m plates through the cloth)
	var m := M.new()
	var y := 2.71
	var z0 := 0.44
	var z1 := 1.3
	var drop := 0.45
	SF.cloth_awning(m, -1.5, 1.5, y, z0, z1, drop)
	var worst := 0.0
	for p: Vector3 in m.v:
		if p.z <= z0 + 0.02:
			continue
		var tz := clampf((p.z - z0) / (z1 - z0), 0.0, 1.0)
		worst = maxf(worst, p.y - lerpf(y, y - drop, tz))
	t.ok(worst < 0.06, "the awning frame stands at most 6 cm over its cloth (%.3f m)" % worst)
