## Placement layers (P2-076 round 4, harness/design/WORLD_LOGIC.md "Coplanar layers"): the bake test that fails on
## any coplanar placement (the building shells included, as a fixed placement). The resolver (game/world/kits/placement_layers.gd) steps one of two placements that share
## a plane off it, a piece out in front, a wall column whole; a piece that cannot clear is left out. The committed
## layers files of the test tiles leave zero placements in one plane (the audit, placement_audit.gd), the same tiles
## without them have fights (the test can fail), and every layers folder was made for its tiles' bake and for the
## module library as it is now (a kit change without the pass fails here).
extends RefCounted

const Library := preload("res://world/kits/module_library.gd")
const Buildings := preload("res://world/systems/buildings.gd")
const TileReader := preload("res://world/streaming/tile_reader.gd")
const TileIndex := preload("res://world/streaming/tile_index.gd")
const Audit := preload("res://world/kits/placement_audit.gd")
const Layers := preload("res://world/kits/placement_layers.gd")
const LAYER := preload("res://world/kits/layers.gd")

## the two test tiles every kit test reads (test_area_kits.gd), judged whole; the small one judged without its layers
const JUDGED := ["-3_-6", "8_-5"]
const BARE := "-3_-7"

var t
var tree
var _lib: Library = null


func _library() -> Library:
	if _lib == null:
		_lib = Library.new(false)
	return _lib


## A quad mesh 2w by 2w facing +z at depth `z`.
static func _quad(z: float, w := 1.0) -> ArrayMesh:
	var a := []
	a.resize(Mesh.ARRAY_MAX)
	a[Mesh.ARRAY_VERTEX] = PackedVector3Array([Vector3(-w, -w, z), Vector3(-w, w, z), Vector3(w, w, z), Vector3(-w, -w, z), Vector3(w, w, z), Vector3(w, -w, z)])
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a)
	return m


static func _place(mesh: Mesh, id: String, piece: bool, col: String, at := Vector3.ZERO, key := 1) -> Dictionary:
	return {"mesh": mesh, "xf": Transform3D(Basis.IDENTITY, at), "id": id, "key": key, "uid": "%s|%d" % [id, key], "piece": piece, "col": col}


static func _apply(insts: Array, res: Dictionary) -> Array:
	var out := []
	for p: Dictionary in insts:
		if res.drops.has(p.uid):
			continue
		var q := p.duplicate()
		var mv: Variant = res.moves.get(p.uid)
		if mv != null:
			q.xf = (p.xf as Transform3D).translated(Vector3(mv[0], mv[1], mv[2]))
		out.append(q)
	return out


func test_a_piece_on_a_wall_steps_out_in_front() -> void:
	var wall := _place(_quad(0.0), "kit.wall", false, "c1")
	var sign := _place(_quad(0.0, 0.5), "kit.sign", true, "pc1")
	var insts := [wall, sign]
	t.ok(Audit.new().audit(insts, Layers.NEAR_M).size() == 1, "a sign laid in the wall's plane is one fight")
	var res := Layers.resolve(insts)
	t.ok(res.fights == 1 and res.left == 0, "resolved: %d fights, %d left" % [res.fights, res.left])
	t.ok(res.moves.has("kit.sign|1") and not res.moves.has("kit.wall|1"), "the piece steps, the wall stays (%s)" % str(res.moves))
	var mv: Array = res.moves.get("kit.sign|1", [0, 0, 0])
	t.ok(float(mv[2]) > Layers.NEAR_M and float(mv[2]) <= Layers.MAX_OFF_PIECE, "out in front of the wall, more than the fight distance (%.4f m)" % float(mv[2]))
	t.ok(Audit.new().audit(_apply(insts, res), Layers.NEAR_M).is_empty(), "no fight after the step")


func test_two_walls_part_by_a_whole_column_and_never_along_the_wall() -> void:
	# two wall modules overlapping in one plane; the later has a storey above it (one column) and a piece on it
	var a := _place(_quad(0.0), "kit.wall", false, "c1")
	var b := _place(_quad(0.0), "kit.wall2", false, "c2", Vector3(1.5, 0, 0), 2)
	var up := _place(_quad(0.0), "kit.wall3", false, "c2", Vector3(1.5, 2.0, 0), 3)
	var pc := _place(_quad(0.02, 0.4), "kit.board", true, "pc2", Vector3(1.5, 0, 0), 2)
	var insts := [a, b, up, pc]
	var res := Layers.resolve(insts)
	t.ok(res.left == 0, "resolved (%d fights, %d left)" % [res.fights, res.left])
	var mb: Array = res.moves.get(b.uid, [0, 0, 0])
	var mu: Array = res.moves.get(up.uid, [0, 0, 0])
	var mp: Array = res.moves.get(pc.uid, [0, 0, 0])
	t.ok(absf(float(mb[2])) > Layers.NEAR_M and float(mb[0]) == 0.0 and not res.moves.has(a.uid), "the later wall steps off the plane, not along the wall, the first stays (%s)" % str(res.moves))
	t.ok(mu == mb and mp == mb, "its storey above and its piece step with it (%s %s)" % [str(mu), str(mp)])
	t.ok(Audit.new().audit(_apply(insts, res), Layers.NEAR_M).is_empty(), "no fight after the step")


func test_a_piece_that_cannot_clear_is_left_out() -> void:
	# a wall with a face every 3 mm out to 4 cm in front: no step of a piece laid on it clears them all
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in 14:
		var z := 0.003 * float(i)
		var w := 1.0 - 0.01 * float(i)
		for v: Vector3 in [Vector3(-w, -w, z), Vector3(-w, w, z), Vector3(w, w, z), Vector3(-w, -w, z), Vector3(w, w, z), Vector3(w, -w, z)]:
			st.add_vertex(v)
	var wall := _place(st.commit(), "kit.wall", false, "c1")
	var sign := _place(_quad(0.0, 0.5), "kit.sign", true, "pc1")
	var res := Layers.resolve([wall, sign])
	t.ok(res.drops.has("kit.sign|1") and res.moves.is_empty(), "the piece is left out, nothing steps (%s %s)" % [str(res.drops), str(res.moves)])
	t.ok(res.left == 0, "no fight left (%d)" % res.left)


func test_layers_files_round_trip_and_cells_of_applies_them() -> void:
	var res := {"moves": {"a.b|5": [0.004, 0.0, -0.012], "c.d|1048577": [0.0, 0.0081, 0.0]}, "drops": {"e.f|3": true}}
	var back := Layers.decode(Layers.encode(res))
	t.ok(back.drops.get("e.f", {}).has(3) and back.moves.size() == 2 and back.moves.get("c.d", {}).has(1048577), "drops and moves come back by module id and key")
	var m: Vector3 = back.moves.get("a.b", {}).get(5, Vector3.ZERO)
	t.ok(m.is_equal_approx(Vector3(0.004, 0, -0.012)), "a step comes back to 0.01 mm (%s)" % str(m))
	var lib := _library()
	var tile := TileReader.read(ProjectSettings.globalize_path("res://world/test_tiles/%s.ktl" % BARE))
	var bare := Layers.placements(Buildings.cells_of(tile, lib), lib.data.types)
	var mine := {"moves": {}, "drops": {}}
	mine.moves[bare[0].uid] = [0.0, 0.0, 0.004]
	mine.drops[bare[1].uid] = true
	var after := Layers.placements(Buildings.cells_of(tile, lib, [], Layers.by_id(mine)), lib.data.types)
	t.ok(after.size() == bare.size() - 1, "a left out placement is not drawn (%d of %d)" % [after.size(), bare.size()])
	var found := false
	for p: Dictionary in after:
		if p.uid == bare[0].uid:
			found = ((p.xf as Transform3D).origin - (bare[0].xf as Transform3D).origin).is_equal_approx(Vector3(0, 0, 0.004))
	t.ok(found, "a stepped placement is drawn at its step")


func test_the_test_tiles_have_no_two_placements_in_one_plane() -> void:
	var lib := _library()
	var dir := TileIndex.folder_of("test")
	var index: RefCounted = TileIndex.open(dir)
	var src := Layers.source(dir, str(index.bake_hash))
	var back: Array = index.plots.get("back_faces", []) if not index.plots.is_empty() else []
	t.ok(src != "", "the test tiles have layers made for their bake (node harness/bin/shimmer.mjs layers --set test)")
	for id: String in JUDGED:
		var t0 := Time.get_ticks_msec()
		var tile := TileReader.read(ProjectSettings.globalize_path(dir + id + ".ktl"))
		var insts := Layers.placements(Buildings.cells_of(tile, lib, back, Layers.read(src, id)), lib.data.types)
		var shell := Layers.shell_of(tile)
		if not shell.is_empty():
			insts.push_front(shell)
		var hits := Audit.new().audit(insts, Layers.NEAR_M)
		var names := []
		for h: Dictionary in hits.slice(0, 6):
			names.append("%s / %s at %s" % [insts[h.a].uid, insts[h.b].uid, str((h.at as Vector3).snapped(Vector3.ONE * 0.01))])
		t.ok(hits.is_empty(), "%s: %d placements, %d pairs in one plane within %.1f mm (%s) [%d ms]" % [id, insts.size(), hits.size(), Layers.NEAR_M * 1000.0, ", ".join(names), Time.get_ticks_msec() - t0])
	# switched off, the same check fails: the bare tile has fights
	var tile2 := TileReader.read(ProjectSettings.globalize_path(dir + BARE + ".ktl"))
	var bare := Audit.new().audit(Layers.placements(Buildings.cells_of(tile2, lib, back), lib.data.types), Layers.NEAR_M)
	t.ok(bare.size() > 10, "without its layers %s has placements in one plane (%d): the check can fail" % [BARE, bare.size()])


func test_every_layers_folder_is_made_for_its_bake_and_this_library() -> void:
	var fp := Layers.fingerprint(_library().meshes)
	var n := 0
	for set: String in ["test", "full"]:
		var dir := TileIndex.folder_of(set)
		if not FileAccess.file_exists(dir + "index.json"):
			continue
		var bake := str(TileIndex.open(dir).bake_hash)
		var f := Layers.dir_of(dir) + "index.json"
		var j: Variant = JSON.parse_string(FileAccess.get_file_as_string(f)) if FileAccess.file_exists(f) else null
		t.ok(j is Dictionary, "%s exists (node harness/bin/shimmer.mjs layers --set %s)" % [f, set])
		if not (j is Dictionary):
			continue
		n += 1
		t.ok(str(j.bakeHash) == bake, "%s: made for bake %s, the tiles are %s" % [f, j.bakeHash, bake])
		t.ok(str(j.lib) == fp, "%s: made with module library %s, it is now %s (a kit changed: rerun the pass)" % [f, j.lib, fp])
		t.ok(int(j.left) == 0, "%s: %d fights left after the pass (%s)" % [f, int(j.left), str(j.get("leftTiles", []))])
	t.ok(n >= 1, "at least the test tiles' layers are checked (%d folders)" % n)
	t.ok(LAYER.STEP > Layers.NEAR_M, "a layer step (%.1f mm) clears the fight distance (%.1f mm)" % [LAYER.STEP * 1000.0, Layers.NEAR_M * 1000.0])
