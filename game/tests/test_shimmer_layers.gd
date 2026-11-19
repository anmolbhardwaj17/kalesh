## The coplanar layer rules of P2-076 (harness/design/WORLD_LOGIC.md "Coplanar layers"): the layer table's steps, wall
## paint and posters only on solid wall (kit_modules.gd clears), and the kit pieces the shimmer check flagged built a
## step off the face they cover.
extends RefCounted

const L := preload("res://world/kits/layers.gd")
const Modules := preload("res://world/kits/kit_modules.gd")
const M := preload("res://world/kits/module_mesh.gd")

var t


func test_layer_table_steps() -> void:
	t.ok(L.STEP >= 0.004, "the smallest layer step is 4 mm or more (%.4f)" % L.STEP)
	t.ok(L.PAINT >= L.STEP and L.POSTER >= L.PAINT + L.STEP and L.PANEL >= L.POSTER + L.STEP and L.TRIM >= L.PANEL + L.STEP, "each layer is a step over the one below")
	t.near(L.step(2), 2.0 * L.STEP, 1e-6, "step(n) is n steps")


func test_wall_pieces_only_on_solid_wall() -> void:
	# the owner's ITO wall (2026-11-15): a band window across the bay, wall lettering and notices over it
	var band := {"band": true}
	t.ok(not Modules.clears("wallsign", "plain", band), "wall lettering does not go on a bay with a band window")
	t.ok(not Modules.clears("notice", "plain", band), "notices do not go on a bay with a band window")
	t.ok(not Modules.clears("wallboards", "plain", band), "wall boards do not go on a bay with a band window")
	t.ok(Modules.clears("wallsign", "plain", {}), "wall lettering stays on a plain bay with a small window")
	t.ok(Modules.clears("notice", "door", {}), "notices clear a door's opening")
	t.ok(Modules.clears("notice", "door", {"portico": true}), "notices clear a portico door's opening")
	t.ok(Modules.clears("cables", "plain", band), "a piece with no wall rect is not held back")
	for piece: String in Modules.WALL_RECTS:
		t.ok(Modules.PIECES.has(piece), "the wall rect of %s names a piece" % piece)


## The pairs of triangles of a mesh that lie in one plane (1 mm, about 1 degree), face the same way and overlap by
## more than 1 cm2 (the coplanar overlap audit of tools/shimmer/coplanar.mjs, in small).
static func _coplanar_overlaps(mesh: ArrayMesh) -> int:
	var tris := []
	for s in mesh.get_surface_count():
		var arr := mesh.surface_get_arrays(s)
		var pos: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
		var idx: PackedInt32Array = arr[Mesh.ARRAY_INDEX] if arr[Mesh.ARRAY_INDEX] is PackedInt32Array else PackedInt32Array()
		var n := idx.size() if idx.size() > 0 else pos.size()
		for i in range(0, n - 2, 3):
			var a: Vector3 = pos[idx[i] if idx.size() > 0 else i]
			var b: Vector3 = pos[idx[i + 1] if idx.size() > 0 else i + 1]
			var c: Vector3 = pos[idx[i + 2] if idx.size() > 0 else i + 2]
			var nr := (b - a).cross(c - a)
			if nr.length() < 1e-8:
				continue
			tris.append([nr.normalized(), a, b, c])
	var hits := 0
	for i in tris.size():
		var ta: Array = tris[i]
		var na: Vector3 = ta[0]
		var u := na.cross(Vector3.UP if absf(na.y) < 0.9 else Vector3.RIGHT).normalized()
		var v := na.cross(u)
		for j in range(i + 1, tris.size()):
			var tb: Array = tris[j]
			if na.dot(tb[0]) < 0.9998:
				continue
			var off := false
			for k in [1, 2, 3]:
				if absf(na.dot((tb[k] as Vector3) - (ta[1] as Vector3))) > 0.001:
					off = true
			if off:
				continue
			var pa := PackedVector2Array()
			var pb := PackedVector2Array()
			for k in [1, 2, 3]:
				pa.append(Vector2(u.dot(ta[k]), v.dot(ta[k])))
				pb.append(Vector2(u.dot(tb[k]), v.dot(tb[k])))
			for poly: PackedVector2Array in Geometry2D.intersect_polygons(pa, pb):
				var area := 0.0
				for k in poly.size():
					area += poly[k].cross(poly[(k + 1) % poly.size()])
				if absf(area) * 0.5 > 1e-4:
					hits += 1
	return hits


func test_flagged_layers_sit_a_step_off() -> void:
	# the pieces whose faces sat 1 to 3 mm off the face below (the shimmer scan, 2026-11-19)
	for design: String in ["glow", "small", "notice", "wallsign", "blade"]:
		var mesh := Modules.build(design, {}, "bazaar")
		t.ok(mesh.get_surface_count() > 0, "%s builds" % design)
	# the gali shop: the shutter's image on its drum, the meter's glass on its box (one mesh, kit and surf surfaces)
	var shop := Modules.build("shop", {"chhajja": true, "shutter": 0.4, "narrow": true}, "gali", true)
	t.ok(_coplanar_overlaps(shop) == 0, "a gali shop has no two faces in one plane (%d)" % _coplanar_overlaps(shop))
	var window := Modules.build("window", {"fins": true}, "office", true)
	t.ok(_coplanar_overlaps(window) == 0, "an office window bay has no two faces in one plane (%d)" % _coplanar_overlaps(window))


func test_round_two_pieces_meet_never_overlap() -> void:
	# an offset across a facade module is scaled by the bay width (a 1.3 m bay: 0.43), so ACROSS stays a step in the world
	t.ok(L.ACROSS * (1.3 / M.MODULE_W) >= L.STEP, "ACROSS on the narrowest bay is still a step (%.4f m)" % (L.ACROSS * 1.3 / M.MODULE_W))
	# the parapet's coping off the roof plane, the balcony railing's low rail off its balusters, the drawn gate's X bars
	for p: Array in [["parapet", {}, "bazaar"], ["balcony", {}, "bazaar"], ["balcony", {"cage": true}, "gali"], ["grille_door", {}, "bazaar"]]:
		var mesh := Modules.build(p[0], p[1], p[2], true)
		t.ok(_coplanar_overlaps(mesh) == 0, "%s (%s) has no two faces in one plane (%d)" % [p[0], p[2], _coplanar_overlaps(mesh)])
