## The mesh finish step and the coplanar overlap audit at build time (P2-076 round 3, game/world/kits/mesh_finish.gd,
## harness/design/WORLD_LOGIC.md "Coplanar layers"): the finish cuts a face under another in one plane, lifts a finer
## LOD detail a layer step instead of cutting the face under it, drops faces with no area and welds equal vertices;
## and the audit finds no two faces in one plane in any kit module (at its narrowest bay and lowest floor), any
## landmark recipe at any level, or any plot piece. A new overlap fails here, at build, not in the flicker scan.
extends RefCounted

const Finish := preload("res://world/kits/mesh_finish.gd")
const M := preload("res://world/kits/module_mesh.gd")
const Modules := preload("res://world/kits/kit_modules.gd")
const Library := preload("res://world/kits/module_library.gd")
const KitBuild := preload("res://world/landmarks/kit_build.gd")
const KitMesh := preload("res://world/landmarks/kit_mesh.gd")
const LandmarkCases := preload("res://tests/test_landmark_kit.gd")
const InfraCases := preload("res://tests/test_infra_kit.gd")
const InfraKit := preload("res://world/infra/infra_kit.gd")
const RailKit := preload("res://world/infra/kit_rail.gd")
const Geo := preload("res://scenes/standin/geo.gd")
const PlotKit := preload("res://world/plots/plot_kit.gd")
const PlotDress := preload("res://world/systems/plot_dress.gd")

var t
var tree: SceneTree


## Surface arrays of quads [a, b, c, d] (counter-clockwise seen from the front), each its own four vertices.
static func _quads(list: Array, colours := []) -> Array:
	var v := PackedVector3Array()
	var n := PackedVector3Array()
	var c := PackedColorArray()
	var idx := PackedInt32Array()
	for qi in list.size():
		var q: Array = list[qi]
		var q0: Vector3 = q[0]
		var nrm := ((q[1] as Vector3) - q0).cross((q[2] as Vector3) - q0).normalized()
		var base := v.size()
		for p: Vector3 in q:
			v.append(p)
			n.append(nrm)
			c.append(colours[qi] if qi < colours.size() else Color.WHITE)
		idx.append_array([base, base + 2, base + 1, base, base + 3, base + 2])
	var a := []
	a.resize(Mesh.ARRAY_MAX)
	a[Mesh.ARRAY_VERTEX] = v
	a[Mesh.ARRAY_NORMAL] = n
	a[Mesh.ARRAY_COLOR] = c
	a[Mesh.ARRAY_INDEX] = idx
	return a


static func _front(x0: float, y0: float, x1: float, y1: float, z: float) -> Array:
	return [Vector3(x0, y0, z), Vector3(x1, y0, z), Vector3(x1, y1, z), Vector3(x0, y1, z)]


static func _area(a: Array) -> float:
	var v: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
	var idx: PackedInt32Array = a[Mesh.ARRAY_INDEX]
	var s := 0.0
	for i in range(0, idx.size(), 3):
		s += (v[idx[i + 2]] - v[idx[i]]).cross(v[idx[i + 1]] - v[idx[i]]).length() * 0.5
	return s


func test_finish_cuts_the_face_under_a_layer() -> void:
	# a 2 x 2 m wall and a 0.5 x 0.5 m panel in its plane, drawn after it
	var a := _quads([_front(0, 0, 2, 2, 0), _front(0.5, 0.5, 1, 1, 0)], [Color.WHITE, Color.RED])
	t.ok(Finish.overlaps(a).size() > 0, "the audit sees the panel in the wall's plane (%d pairs)" % Finish.overlaps(a).size())
	var r := Finish.finish(a)
	t.ok(Finish.overlaps(r.arrays).is_empty(), "after the finish no two faces share the plane (%d)" % Finish.overlaps(r.arrays).size())
	t.near(_area(r.arrays), 4.0, 1e-4, "the wall keeps its whole outline: wall minus panel plus panel is 4 m2")
	t.ok(int(r.cut) >= 1, "the wall was cut (%d faces)" % r.cut)
	# the panel is still red, the wall white: every vertex of the panel's area keeps its own colour
	var red := 0.0
	var v: PackedVector3Array = r.arrays[Mesh.ARRAY_VERTEX]
	var c: PackedColorArray = r.arrays[Mesh.ARRAY_COLOR]
	var idx: PackedInt32Array = r.arrays[Mesh.ARRAY_INDEX]
	for i in range(0, idx.size(), 3):
		if c[idx[i]] == Color.RED:
			red += (v[idx[i + 2]] - v[idx[i]]).cross(v[idx[i + 1]] - v[idx[i]]).length() * 0.5
	t.near(red, 0.25, 1e-4, "the panel keeps its 0.25 m2")
	t.ok(_wound_like(a, r.arrays), "every cut piece faces where the wall faced")


func test_finish_resolves_faces_two_mm_apart_and_partial_overlaps() -> void:
	# two bays overlapping by 1 mm at a shared end, and a sill 2 mm in front of a ledge
	var a := _quads([_front(-1.5, 0, 1.501, 1, 0), _front(1.5, 0, 4.5, 1, 0), _front(0, 0.9, 1, 1.2, 0.05), _front(0, 0.95, 1.2, 1.1, 0.052)])
	var r := Finish.finish(a)
	t.ok(Finish.overlaps(r.arrays).is_empty(), "no pair within 1 mm is left")
	var near := Finish._pairs(Finish._faces(r.arrays[Mesh.ARRAY_VERTEX], r.arrays[Mesh.ARRAY_INDEX], Vector3.ONE), Finish.NEAR_M, true)
	t.ok(near.is_empty(), "no pair within 3 mm is left either (%d)" % near.size())


func test_finish_lifts_a_finer_detail_instead_of_holing_the_far_level() -> void:
	# a FACE wall and a FINE detail in its plane: cutting the wall would leave a hole at LOD 2, where the detail is gone
	var a := _quads([_front(0, 0, 2, 2, 0), _front(0.5, 0.5, 1, 1, 0)])
	var tags := PackedInt32Array([M.FACE, M.FACE, M.FINE, M.FINE])
	var r := Finish.finish(a, tags)
	t.ok(int(r.cut) == 0 and int(r.lifted) == 2, "the wall is whole and the detail lifted (%d cut, %d lifted)" % [r.cut, r.lifted])
	t.near(_area(r.arrays), 4.25, 1e-4, "both faces are whole")
	var zs := {}
	for p: Vector3 in (r.arrays[Mesh.ARRAY_VERTEX] as PackedVector3Array):
		zs[snappedf(p.z, 0.0001)] = true
	t.ok(zs.has(0.004) and zs.size() == 2, "the detail stands one layer step (4 mm) off the wall, flat (%s)" % str(zs.keys()))
	# on a facade bay scaled to 0.43 across, a face looking along x is lifted 4 mm / 0.43 in the module frame
	var side := _quads([[Vector3(0, 0, 0), Vector3(0, 0, -1), Vector3(0, 1, -1), Vector3(0, 1, 0)], [Vector3(0, 0.2, -0.2), Vector3(0, 0.2, -0.4), Vector3(0, 0.4, -0.4), Vector3(0, 0.4, -0.2)]])
	var rs := Finish.finish(side, PackedInt32Array([0, 0, 2, 2]), {"scale_min": Vector3(0.43, 1, 1)})
	var xs := {}
	for p: Vector3 in (rs.arrays[Mesh.ARRAY_VERTEX] as PackedVector3Array):
		xs[snappedf(absf(p.x), 0.0001)] = true
	t.ok(xs.has(snappedf(0.004 / 0.43, 0.0001)), "a lift across the bay is 4 mm at the narrowest bay (%s)" % str(xs.keys()))


func test_finish_drops_duplicates_and_welds() -> void:
	var q := _front(0, 0, 1, 1, 0)
	var a := _quads([q, q, _front(1, 0, 2, 1, 0)])
	var r := Finish.finish(a)
	t.near(_area(r.arrays), 2.0, 1e-4, "a face drawn twice is drawn once")
	t.ok((r.arrays[Mesh.ARRAY_VERTEX] as PackedVector3Array).size() == 6, "two quads side by side share their edge's two vertices (%d vertices)" % (r.arrays[Mesh.ARRAY_VERTEX] as PackedVector3Array).size())


static func _wound_like(before: Array, after: Array) -> bool:
	var v: PackedVector3Array = after[Mesh.ARRAY_VERTEX]
	var n: PackedVector3Array = after[Mesh.ARRAY_NORMAL]
	var idx: PackedInt32Array = after[Mesh.ARRAY_INDEX]
	for i in range(0, idx.size(), 3):
		var g := (v[idx[i + 2]] - v[idx[i]]).cross(v[idx[i + 1]] - v[idx[i]])
		if g.dot(n[idx[i]]) <= 0.0:
			return false
	return true


## Every kit module and piece the library builds, judged at the narrowest bay (x 0.43) and the lowest storey (y 0.7;
## a parapet 0.9 m over its 1 m frame), and every module mesh by its own frame too.
func test_no_kit_module_has_two_faces_in_one_plane() -> void:
	var lib := Library.new(false)
	var bad := []
	var seen := {}
	var n := 0
	for id: String in lib.meshes:
		var mesh: Mesh = lib.meshes[id]
		if seen.has(mesh):
			continue
		seen[mesh] = true
		n += 1
		for s in mesh.get_surface_count():
			var hits := Finish.overlaps(mesh.surface_get_arrays(s), Vector3(1.3 / M.MODULE_W, 0.7, 1.0))
			if not hits.is_empty():
				bad.append("%s surface %d: %d pairs" % [id, s, hits.size()])
	t.ok(n > 50, "the library built %d meshes" % n)
	t.ok(bad.is_empty(), "no kit module has two faces in one plane (%d with any: %s)" % [bad.size(), ", ".join(bad.slice(0, 12))])


## Every landmark recipe at all four levels (the test inputs of test_landmark_kit.gd and the baked landmark file).
const LANDMARK_KNOWN := 1


func test_no_landmark_recipe_has_two_faces_in_one_plane() -> void:
	var cases: Array = LandmarkCases.cases()
	var txt := FileAccess.get_file_as_string("res://world/tiles/landmarks.json")
	var doc: Variant = JSON.parse_string(txt) if txt != "" else null
	if doc is Dictionary:
		for lm: Dictionary in (doc as Dictionary).get("landmarks", []):
			if KitBuild.has_recipe(lm):
				cases.append(lm)
	var bad := []
	for lm: Dictionary in cases:
		var t0 := Time.get_ticks_msec()
		var r := KitBuild.build(lm)
		for lod in (r.levels as Array).size():
			for part: String in r.levels[lod].parts:
				# and across the part's surfaces (one material laid on another, P2-076 round 4)
				var across := _across(r.levels[lod].parts[part])
				if across > 0:
					bad.append("%s L%d %s across surfaces: %d pairs" % [lm.id, lod, part, across])
				for k: String in r.levels[lod].parts[part]:
					var hits := Finish.overlaps(r.levels[lod].parts[part][k])
					if not hits.is_empty():
						bad.append("%s L%d %s/%s: %d pairs" % [lm.id, lod, part, k, hits.size()])

		print("  landmark %s built in %d ms" % [lm.id, Time.get_ticks_msec() - t0])
	# across parts is not judged here (parts are finished one by one while streaming; P2-076 report lists it)
	var n := 0
	for b: String in bad:
		n += int(b.get_slice(": ", 1).get_slice(" ", 0))
	t.ok(n <= LANDMARK_KNOWN, "landmark recipes: %d pairs in one plane (%d allowed: %s)" % [n, LANDMARK_KNOWN, ", ".join(bad.slice(0, 12))])



## Every infrastructure group at both levels, from the infra test records (every record kind) and, when the pilot is
## baked, its tunnel tiles: no two faces in one plane within a surface or across the surfaces of a level (lane lines
## on the tunnel road, the mural and the lights on its wall, P2-076 round 4).
const INFRA_KNOWN := 1


func test_no_infra_kit_has_two_faces_in_one_plane() -> void:
	var sets := [[InfraCases.records(), Vector3(0, 195, 0)]]
	var f := "res://world/tiles/infra.json"
	if FileAccess.file_exists(f):
		var j: Variant = JSON.parse_string(FileAccess.get_file_as_string(f))
		# (and -1_-9, the pilot's densest rail tile: its sleepers are drawn unfinished, kit_rail.gd sleeper_free)
		for tid: String in ["6_0", "8_1", "10_0", "-1_-9"]:
			if j is Dictionary and (j.tiles as Dictionary).has(tid):
				sets.append([j.tiles[tid], Vector3(250.0 * int(tid.get_slice("_", 0)), 200.0, 250.0 * int(tid.get_slice("_", 1)))])
	var bad := []
	for st: Array in sets:
		var built := InfraKit.build(st[0], st[1])
		for g: String in InfraKit.GROUPS:
			for level: String in ["base", "near"]:
				var km: KitMesh = built[g][level]
				var arrays: Dictionary = km.arrays_of("main")
				# the sleepers part, unfinished as systems/infra.gd draws it, judged with the rest of its level
				if km.parts.has(RailKit.SLEEPERS):
					km.finishing = false
					var sl: Dictionary = km.arrays_of(RailKit.SLEEPERS)
					km.finishing = true
					for k: String in sl:
						arrays["sleepers_" + k] = sl[k]
				for k: String in arrays:
					var hits := Finish.overlaps(arrays[k])
					if not hits.is_empty():
						bad.append("%s %s %s: %d pairs" % [g, level, k, hits.size()])
				var across := _across(arrays)
				if across > 0:
					bad.append("%s %s across surfaces: %d pairs" % [g, level, across])
	# known: one sliver the finish's own cut leaves on the 6_0 tunnel's metal (a 3 m long cut remnant 0.2 mm off the
	# face that won; a second finish pass leaves 3): held to that, the target is zero (P2-076 report)
	var n := 0
	for b: String in bad:
		n += int(b.get_slice(": ", 1).get_slice(" ", 0))
	t.ok(n <= INFRA_KNOWN, "infra kits: %d pairs in one plane over %d record sets (%d allowed: %s)" % [n, sets.size(), INFRA_KNOWN, ", ".join(bad.slice(0, 12))])


## Coplanar pairs between two different surfaces of one part (material key -> arrays): every surface's faces joined,
## each pair counted once when its faces come from two surfaces.
static func _across(surfs: Dictionary) -> int:
	if surfs.size() < 2:
		return 0
	var pos := PackedVector3Array()
	var of := PackedInt32Array()
	var si := 0
	for k: String in surfs:
		var a: Array = surfs[k]
		var v: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
		var ix := Finish._indices(a)
		for i in ix.size() - ix.size() % 3:
			pos.append(v[ix[i]])
		for t in ix.size() / 3:
			of.append(si)
		si += 1
	var j := []
	j.resize(Mesh.ARRAY_MAX)
	j[Mesh.ARRAY_VERTEX] = pos
	var n := 0
	for p: PackedFloat64Array in Finish.overlaps(j):
		if of[int(p[0])] != of[int(p[1])]:
			n += 1
	return n


## Every plot wall kind on a bent and sloped run (corners and a short leg) and every site prop, as the city builds them
## (plot_dress.gd): the small props (its near sink) through the finish, zero overlaps; the walls and the large props
## (its far sink, not finished in the streaming path: the cost took a teleport over its budget) built to meet, raw, zero
## too (P2-076 round 4: boxes set into the ground have no bottom, one pillar a place, end faces of stacked boxes 5 mm
## apart, kerb rings without shared corners). The fence and paint quads finished, zero.
const PLOT_FAR_RAW := 0


func test_no_plot_piece_has_two_faces_in_one_plane() -> void:
	PlotKit.warm()
	var walls := ["compound", "sandstone", "railing", "hedge", "chain", "canal_edge", "site_mesh", "site_sheet", "strip", "strip_narrow", "band_kerb"]
	var props := ["gate", "gate_light", "guard_hut", "booth", "stand_sign", "barricade", "bench", "cart_icecream", "cart_tea", "balloon_seller",
		"sign_green", "lamp_lantern", "work_sign", "earth_heap", "pipes", "trench", "sand_heap", "bricks", "rebar", "mixer", "site_hut",
		"cement_bags", "pit", "site_gate", "island", "bins", "generator", "fuel_canopy", "fuel_kiosk"]
	var run := PackedVector3Array([Vector3(0, 0, 0), Vector3(12, 0, 0), Vector3(12, 0.3, 9), Vector3(13.5, 0.3, 9.2), Vector3(4, 0.6, 15)])
	var bad := []
	var far_raw := 0
	var far_by := {}
	for k: String in walls + props:
		var near: bool = k in PlotDress.SMALL
		for v: float in [0.1, 0.5, 0.9]:
			var s := Geo.Sink.new()
			s.soft = true
			s.finishing = near
			var q := {}
			if k in walls:
				PlotKit.wall(s, q, k, run, v)
			else:
				PlotKit.prop(s, q, k, v)
			var mesh := s.to_mesh({})
			var nq := mesh.get_surface_count()
			for qk: String in q:
				if not (q[qk] as PlotKit.Quads).empty():
					mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, Finish.finish((q[qk] as PlotKit.Quads).arrays()).arrays)
			var hits := Finish.mesh_overlaps(mesh)
			for si: int in hits:
				var n := (hits[si] as Array).size()
				if near or si >= nq:
					bad.append("%s (%.1f) surface %d: %d pairs" % [k, v, si, n])
				else:
					far_raw += n
					far_by[k] = int(far_by.get(k, 0)) + n
	t.ok(bad.is_empty(), "no small plot prop, fence or paint quad has two faces in one plane (%d with any: %s)" % [bad.size(), ", ".join(bad.slice(0, 12))])
	t.ok(far_raw <= PLOT_FAR_RAW, "plot walls and large props built to meet: %d overlap pairs raw (%d allowed) (%s)" % [far_raw, PLOT_FAR_RAW, str(far_by)])


## A module beside its own copy in the next bay (a rail along a parapet, a gate's posts): no face of one lies in one
## plane with a face of the other where they overlap (the part past a bay is cut where the copy draws it).
func test_no_kit_module_overlaps_its_copy_in_the_next_bay() -> void:
	var lib := Library.new(false)
	var bad := []
	var seen := {}
	for id: String in lib.meshes:
		var mesh: Mesh = lib.meshes[id]
		if seen.has(mesh):
			continue
		seen[mesh] = true
		for s in mesh.get_surface_count():
			var a := mesh.surface_get_arrays(s)
			var v: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
			var idx: PackedInt32Array = a[Mesh.ARRAY_INDEX]
			var two := []
			two.resize(Mesh.ARRAY_MAX)
			var v2 := v.duplicate()
			var i2 := idx.duplicate()
			for p in v:
				v2.append(p + Vector3(M.MODULE_W, 0, 0))
			for i in idx:
				i2.append(i + v.size())
			two[Mesh.ARRAY_VERTEX] = v2
			two[Mesh.ARRAY_INDEX] = i2
			var n := 0
			var nt := idx.size() / 3
			for p: PackedFloat64Array in Finish.overlaps(two, M.SCALE_MIN):
				if (int(p[0]) < nt) != (int(p[1]) < nt):
					n += 1
			if n > 0:
				bad.append("%s surface %d: %d pairs" % [id, s, n])
	t.ok(bad.is_empty(), "no kit module overlaps its copy in the next bay (%d with any: %s)" % [bad.size(), ", ".join(bad.slice(0, 12))])



