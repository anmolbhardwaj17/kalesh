## The folded shop rooms of P2-350: the room code carries the fold, the owner's box net is cut into its five panels in
## the right places, the stand-in net unfolds the old photo through its pinhole, the shell cutter takes exactly the
## opening out of a wall and nothing else, the room box stands behind the opening with its panels facing in, and on
## the Chandni Chowk tiles the shell's wall is where the shop modules say it is (the holes are cut).
extends RefCounted

const Rooms := preload("res://world/kits/interior_rooms.gd")
const Nets := preload("res://world/kits/room_nets.gd")
const Folded := preload("res://world/kits/folded_rooms.gd")
const ShellCut := preload("res://world/kits/shell_cut.gd")
const AssetImages := preload("res://core/asset_images.gd")
const Buildings := preload("res://world/systems/buildings.gd")
const TileMesh := preload("res://world/systems/tile_mesh.gd")
const TileReader := preload("res://world/streaming/tile_reader.gd")
const Edges := preload("res://debug/material_edges.gd")
## (P2-359) with the golden street ring's tiles whose shops stood on tile lines (4_-18, 5_-18, 4_-17, 3_-17)
const CHOWK_TILES := ["res://world/tiles/2_-19.ktl", "res://world/tiles/2_-20.ktl", "res://world/tiles/1_-20.ktl", "res://world/tiles/0_-20.ktl",
	"res://world/tiles/4_-18.ktl", "res://world/tiles/5_-18.ktl", "res://world/tiles/4_-17.ktl", "res://world/tiles/3_-17.ktl"]

var t
var tree: SceneTree


func test_the_fold_rides_on_the_room_code() -> void:
	for code in [0, 2, 10, 13]:
		var a := Rooms.encode(0.37, code + Rooms.FOLD)
		var d: Array = Rooms.decode(a)
		t.ok(Rooms.is_folded(a) and int(d[1]) == code and absf(float(d[0]) - 0.37) < 1e-4, "room %d folded: decodes to its code and wear" % code)
		t.ok(not Rooms.is_folded(Rooms.encode(0.37, code)), "room %d unfolded is not folded" % code)
	t.ok(not Rooms.is_folded(Rooms.encode(0.99, Rooms.DARK)), "a dark window is never read as folded")
	t.ok(Rooms.folds("bazaar", "gf_shop") and not Rooms.folds("gali", "gf_shop") and not Rooms.folds("bazaar", "up_window"),
		"the bazaar's shops fold, other kits and the windows keep the shader rooms")
	var nets := Rooms.net_rooms()
	t.ok("cloth" in nets and "sweet" in nets and not "home" in nets and not "office" in nets, "the nets load the folded kits' trades: %s" % [nets])
	t.ok("shoes" in nets and "hardware" in nets and "tea_stall" in nets, "(P2-466) the owner's shoes, hardware and tea stall nets load: %s" % [nets])


func test_the_pinhole_puts_the_back_wall_on_its_rect() -> void:
	var b: Array = Rooms.BACK["cloth"]
	t.ok(Rooms.photo_uv(Vector3(0, 0, 1), b).distance_to(Vector2(b[0], b[1])) < 1e-5, "the back wall's top left corner")
	t.ok(Rooms.photo_uv(Vector3(1, 1, 1), b).distance_to(Vector2(b[2], b[3])) < 1e-5, "the back wall's bottom right corner")
	var f := Rooms.photo_uv(Vector3(0, 0.5, 0), b)
	t.ok(f.x < float(b[0]) - 0.15, "the front of the left wall lies far left of the back wall (%.3f)" % f.x)


func test_an_owner_net_is_cut_into_its_panels() -> void:
	# a 3 x 3 net with a colour per cell: back red, left green, right blue, ceiling white, floor yellow, grey corners
	var net := Image.create(96, 96, false, Image.FORMAT_RGBA8)
	net.fill(Color(0.5, 0.5, 0.5))
	net.fill_rect(Rect2i(32, 32, 32, 32), Color.RED)
	net.fill_rect(Rect2i(0, 32, 32, 32), Color.GREEN)
	net.fill_rect(Rect2i(64, 32, 32, 32), Color.BLUE)
	net.fill_rect(Rect2i(32, 0, 32, 32), Color.WHITE)
	net.fill_rect(Rect2i(32, 64, 32, 32), Color.YELLOW)
	var parts := Nets.cut(net, 64)
	t.ok(parts.size() == 3, "three layers")
	var back: Image = parts[0]
	var sides: Image = parts[1]
	var cf: Image = parts[2]
	t.ok(_near(back.get_pixel(32, 32), Color.RED), "the back layer is the middle cell")
	t.ok(_near(sides.get_pixel(10, 32), Color.GREEN) and _near(sides.get_pixel(54, 32), Color.BLUE), "left wall in the left half, right wall in the right")
	t.ok(_near(cf.get_pixel(32, 10), Color.WHITE) and _near(cf.get_pixel(32, 54), Color.YELLOW), "ceiling over floor")
	t.ok(Nets.cut(Image.create(10, 4, false, Image.FORMAT_RGBA8), 64).is_empty(), "a picture that is no net gives nothing")


func test_an_off_grid_net_is_cut_where_its_panels_are() -> void:
	# (P2-466) the owner's nets draw the middle row taller than a third: on a 300 px net the back wall 100..200 across
	# and 90..225 down, grey corners; the cut follows the panels, not the grid
	var net := Image.create(300, 300, false, Image.FORMAT_RGBA8)
	net.fill(Color(0.5, 0.5, 0.5))
	net.fill_rect(Rect2i(100, 90, 100, 135), Color.RED)
	net.fill_rect(Rect2i(0, 90, 100, 135), Color.GREEN)
	net.fill_rect(Rect2i(200, 90, 100, 135), Color.BLUE)
	net.fill_rect(Rect2i(100, 0, 100, 90), Color.WHITE)
	net.fill_rect(Rect2i(100, 225, 100, 75), Color.YELLOW)
	var f := Nets.frame(net)
	t.ok(f == Rect2i(100, 90, 100, 135), "the back panel is found where it is drawn (%s)" % str(f))
	var parts := Nets.cut(net, 64)
	var back: Image = parts[0]
	var sides: Image = parts[1]
	var cf: Image = parts[2]
	t.ok(_near(back.get_pixel(2, 2), Color.RED) and _near(back.get_pixel(61, 61), Color.RED), "the back layer is all back wall to its corners")
	t.ok(_near(sides.get_pixel(2, 1), Color.GREEN) and _near(sides.get_pixel(61, 62), Color.BLUE), "the side walls keep their tops and feet")
	t.ok(_near(cf.get_pixel(32, 30), Color.WHITE) and _near(cf.get_pixel(32, 33), Color.YELLOW), "no back wall strip on the ceiling or the floor")
	# the owner's real nets: every edge found off the grid's thirds where the corners are grey
	for trade: String in ["shoes", "hardware", "tea_stall"]:
		for sfx: String in ["", "_night"]:
			var file := AssetImages.find("tex_room_%s_net%s" % [trade, sfx])
			if file == "":
				continue
			var img := Image.load_from_file(file)
			img.convert(Image.FORMAT_RGBA8)
			var r := Nets.frame(img)
			var w := img.get_width()
			t.ok(r.position.x > w / 5 and r.end.x < w - w / 5 and r.size.y > w / 3 + w / 40, "%s%s: the back panel %s (the walls taller than a third)" % [trade, sfx, str(r)])


func test_the_stand_in_net_unfolds_the_photo() -> void:
	# a one-point photo drawn in flat colours: the back wall rect red, the left wall green, the right wall blue, the
	# ceiling white, the floor yellow (each the region its pinhole lines bound)
	var b := [0.3, 0.3, 0.7, 0.7]
	var n := 128
	var photo := Image.create(n, n, false, Image.FORMAT_RGBA8)
	for y in n:
		for x in n:
			var u := (float(x) + 0.5) / n
			var v := (float(y) + 0.5) / n
			var c := Color.RED
			if u < 0.3 and v > u and v < 1.0 - u:
				c = Color.GREEN
			elif u > 0.7 and v > 1.0 - u and v < u:
				c = Color.BLUE
			elif v < 0.3 and not (u >= 0.3 and u <= 0.7 and v >= 0.3):
				c = Color.WHITE
			elif v > 0.7:
				c = Color.YELLOW
			photo.set_pixel(x, y, c)
	var parts := Nets.stand_in(photo, b, 64)
	var back: Image = parts[0]
	var sides: Image = parts[1]
	var cf: Image = parts[2]
	t.ok(_near(back.get_pixel(32, 32), Color.RED, 0.05), "the back layer is the photo's back wall")
	t.ok(_near(sides.get_pixel(12, 32), Color.GREEN, 0.25) and _near(sides.get_pixel(52, 32), Color.BLUE, 0.25), "the side walls come from the photo's side walls")
	t.ok(_near(cf.get_pixel(32, 12), Color.WHITE, 0.25), "the ceiling from the photo's ceiling")
	t.ok(_near(cf.get_pixel(32, 52), Color.YELLOW, 0.25), "the floor from the photo's floor")


func test_the_shell_cutter_takes_out_the_opening_only() -> void:
	# a 10 x 4 m wall on z = 0 facing +z (two triangles, Godot's clockwise front) and a roof quad over it
	var a := []
	a.resize(Mesh.ARRAY_MAX)
	a[Mesh.ARRAY_VERTEX] = PackedVector3Array([Vector3(0, 0, 0), Vector3(10, 0, 0), Vector3(10, 4, 0), Vector3(0, 4, 0),
		Vector3(0, 4, 0), Vector3(10, 4, 0), Vector3(10, 4, -5), Vector3(0, 4, -5)])
	a[Mesh.ARRAY_NORMAL] = PackedVector3Array([Vector3.BACK, Vector3.BACK, Vector3.BACK, Vector3.BACK, Vector3.UP, Vector3.UP, Vector3.UP, Vector3.UP])
	a[Mesh.ARRAY_TEX_UV] = PackedVector2Array([Vector2(0, 0), Vector2(10, 0), Vector2(10, 4), Vector2(0, 4), Vector2.ZERO, Vector2.ZERO, Vector2.ZERO, Vector2.ZERO])
	a[Mesh.ARRAY_INDEX] = PackedInt32Array([0, 2, 1, 0, 3, 2, 4, 6, 5, 4, 7, 6])
	var holes := [
		{"o": Vector3(3, 0, 0), "ex": Vector3.RIGHT, "ey": Vector3.UP, "n": Vector3.BACK, "x0": -1.3, "x1": 1.3, "y0": 0.18, "y1": 2.55},
		{"o": Vector3(6.2, 0, 0), "ex": Vector3.RIGHT, "ey": Vector3.UP, "n": Vector3.BACK, "x0": -1.3, "x1": 1.3, "y0": 0.18, "y1": 2.55},
	]
	var r := ShellCut.cut(a, holes)
	var out: Array = r.arrays
	var pos: PackedVector3Array = out[Mesh.ARRAY_VERTEX]
	var idx: PackedInt32Array = out[Mesh.ARRAY_INDEX]
	var wall := 0.0
	var roof := 0.0
	var inside := 0
	var flipped := 0
	for i in idx.size() / 3:
		var p0 := pos[idx[i * 3]]
		var p1 := pos[idx[i * 3 + 1]]
		var p2 := pos[idx[i * 3 + 2]]
		var cr := (p1 - p0).cross(p2 - p0)
		if absf(p0.z) < 1e-4 and absf(p1.z) < 1e-4 and absf(p2.z) < 1e-4:
			wall += cr.length() * 0.5
			# clockwise front (Godot): the cross of a +z face points to -z
			if cr.z > 0.0:
				flipped += 1
			var m := (p0 + p1 + p2) / 3.0
			for h: Dictionary in holes:
				var s := m.x - float(h.o.x)
				if s > float(h.x0) and s < float(h.x1) and m.y > float(h.y0) and m.y < float(h.y1):
					inside += 1
		else:
			roof += cr.length() * 0.5
	var hole_area := 2.6 * 2.37
	t.near(wall, 40.0 - 2.0 * hole_area, 1e-3, "the wall keeps its area less the two openings")
	t.near(roof, 50.0, 1e-4, "a face off the wall's plane is left alone")
	t.ok(inside == 0, "no triangle is left inside an opening (%d)" % inside)
	t.ok(flipped == 0, "the pieces keep the wall's winding (%d flipped)" % flipped)
	t.near(float(r.areas[0]), hole_area, 1e-3, "the first opening is cut whole")
	t.near(float(r.areas[1]), hole_area, 1e-3, "the second, on the same triangles, too")
	var uv: PackedVector2Array = out[Mesh.ARRAY_TEX_UV]
	var bad_uv := 0
	for i in pos.size():
		var nr: Vector3 = (out[Mesh.ARRAY_NORMAL] as PackedVector3Array)[i]
		if nr.z > 0.5 and uv[i].distance_to(Vector2(pos[i].x, pos[i].y)) > 1e-3:
			bad_uv += 1
	t.ok(bad_uv == 0, "the facade UV is carried onto the new corners (%d off)" % bad_uv)


func test_the_room_box_stands_behind_the_opening() -> void:
	var xf := PackedFloat32Array([0.9, 0, 0, 10.0, 0, 1.05, 0, 2.0, 0, 0, 1, 20.0])
	var f := {"xf": xf, "room": Rooms.index_of("cloth"), "w": 1.3}
	var a := Folded.arrays([f], false)
	var pos: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
	var nrm: PackedVector3Array = a[Mesh.ARRAY_NORMAL]
	var idx: PackedInt32Array = a[Mesh.ARRAY_INDEX]
	t.ok(idx.size() / 3 == 10, "five panels, ten triangles (%d)" % [idx.size() / 3])
	var centre := Vector3(10.0, 2.0 + 1.05 * (Folded.TOP + Folded.FLOOR_Y) * 0.5, 20.0 - Folded.DEPTH * 0.5)
	var facing_in := 0
	var winding_ok := 0
	for i in idx.size() / 3:
		var p0 := pos[idx[i * 3]]
		var p1 := pos[idx[i * 3 + 1]]
		var p2 := pos[idx[i * 3 + 2]]
		var n := nrm[idx[i * 3]]
		if (centre - p0).dot(n) > 0.0:
			facing_in += 1
		# Godot's front faces are clockwise: the cross of the drawn order points away from the face's normal
		if (p1 - p0).cross(p2 - p0).dot(n) < 0.0:
			winding_ok += 1
	t.ok(facing_in == 10 and winding_ok == 10, "every panel faces into the room and is wound to be seen from inside (%d, %d)" % [facing_in, winding_ok])
	var lo := Vector3(INF, INF, INF)
	var hi := -lo
	for p: Vector3 in pos:
		lo = lo.min(p)
		hi = hi.max(p)
	var h := Folded.hole(f)
	t.near(lo.x, 10.0 + float(h.x0), 1e-4, "the left wall stands on the opening's left edge")
	t.near(hi.x, 10.0 + float(h.x1), 1e-4, "the right wall on its right edge")
	t.near(lo.y, 2.0 + float(h.y0), 1e-4, "the floor at the opening's foot (the step's top)")
	t.near(hi.y, 2.0 + float(h.y1), 1e-4, "the ceiling at the lintel")
	t.near(lo.z, 20.0 - Folded.DEPTH, 1e-4, "the back wall the room's depth in")
	var cu: PackedFloat32Array = a[Mesh.ARRAY_CUSTOM0]
	t.ok(cu.size() == pos.size() * 4 and int(cu[3]) % 8 == Folded.BACK and int(cu[3]) / 8 == Rooms.index_of("cloth"), "each corner carries its panel and room")
	var with_props := Folded.arrays([f], true)
	t.ok((with_props[Mesh.ARRAY_INDEX] as PackedInt32Array).size() / 3 > 10, "a stand-in cloth room adds its gaddi and desk")


## (P2-521) The material audit's hard edge check (material_edges.gd) on a stand-in room with its props: the room box's
## own corners are inside corners, and every prop edge the street sees is chamfered, so no long edge is a bare right
## angle (the checkpoint of 2026-11-27 measured 9.1 of 24.3 m hard at ma_chandni_street_eye). Every prop face faces
## out of its box toward the street side (up, front or an open side), wound to be seen from there.
func test_the_room_props_have_no_bare_right_angles() -> void:
	var xf := PackedFloat32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0])
	for trade: String in ["cloth", "sweet", "jeweller"]:
		var f := {"xf": xf, "room": Rooms.index_of(trade), "w": 1.3}
		var e: Dictionary = Edges.new().edges(Folded.mesh([f], null, true))
		t.ok(float(e.long_m) > 2.0 and float(e.hard_m) == 0.0, "%s: no hard edge (%.2f of %.2f m)" % [trade, e.hard_m, e.long_m])
		var a := Folded.arrays([f], true)
		var pos: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
		var nrm: PackedVector3Array = a[Mesh.ARRAY_NORMAL]
		var idx: PackedInt32Array = a[Mesh.ARRAY_INDEX]
		var cu: PackedFloat32Array = a[Mesh.ARRAY_CUSTOM0]
		var bad := 0
		var props := 0
		for i in idx.size() / 3:
			var i0 := idx[i * 3]
			if int(cu[i0 * 4 + 3]) % 8 != Folded.PROP:
				continue
			props += 1
			var n := nrm[i0]
			var cr := (pos[idx[i * 3 + 1]] - pos[i0]).cross(pos[idx[i * 3 + 2]] - pos[i0])
			if n.y < -1e-4 or n.z < -1e-4 or cr.dot(n) >= 0.0:
				bad += 1
		t.ok(props > 0 and bad == 0, "%s: %d prop triangles face the street, wound right (%d off)" % [trade, props, bad])


func test_the_chowk_shells_have_the_shop_walls() -> void:
	var lib := Buildings.library()
	var found := 0
	for path: String in CHOWK_TILES:
		if not FileAccess.file_exists(path):
			continue
		var tile := TileReader.read(path)
		if not tile.get("ok", false):
			continue
		var cells := Buildings.cells_of(tile, lib, [], {}, true)
		var folds: Array = cells.folds
		if folds.is_empty():
			continue
		found += 1
		var holes := Folded.holes(folds)
		var cut := []
		cut.resize(holes.size())
		cut.fill(0.0)
		var t0 := Time.get_ticks_msec()
		var shell := TileMesh.build(tile, {"building": StandardMaterial3D.new(), TileMesh.OTHER: StandardMaterial3D.new()}, Buildings.ONLY, [], Callable(),
			func(arr: Array) -> Array:
				var r := ShellCut.cut(arr, holes)
				for i in holes.size():
					cut[i] = float(cut[i]) + float(r.areas[i])
				return r.arrays)
		var ms := Time.get_ticks_msec() - t0
		var res := Buildings.fold_rooms(cells, holes, cut)
		var st: Dictionary = res.stats
		print("    %s: %d folded shops, %d unfolded, %d partial, %.1f of %.1f m2 cut, shell %d ms" % [path.get_file(), st.shops, st.unfolded, st.partial, st.cutM2, st.holeM2, ms])
		t.ok(shell.get("mesh") != null, "%s: the shell builds with its openings cut" % path.get_file())
		# (P2-359) a building's modules are in its shell's tile, so every shop's wall is in the shell it is cut out of
		t.ok(int(st.unfolded) == 0, "%s: the shell's wall is where every shop says (%d of %d not)" % [path.get_file(), st.unfolded, folds.size()])
		t.ok(float(st.cutM2) >= 0.85 * float(st.holeM2) * float(st.shops) / float(folds.size()), "%s: the cut shops lose their whole opening" % path.get_file())
	if found == 0:
		print("    (no Chandni Chowk tile with folded shops here: the baked tiles are not in this checkout)")


## (P2-355) The room nets cost the boot about 1 s (2.4 s of one thread beside the tiles and the room images): the city's
## buildings system no longer starts them, the boot's wait for the images leaves them out, and they start once the city
## is ready (world_stream.gd calls start_nets), on a few workers. Runs on its own library so the shared one is untouched.
func test_the_room_nets_load_off_the_boot_path() -> void:
	var keep: Variant = Buildings._lib
	Buildings._lib = null
	var holder := Node3D.new()
	# (untyped: the calls below must also run on the code before P2-355, where they fail as asserts)
	var b: Object = Buildings.new(holder, TileMesh.stand_ins())
	var lib = Buildings.library()
	var started: bool = lib.nets.pending() or lib.nets.texture != null
	t.ok(not started, "the city's buildings system does not start the room net loads on the boot path")
	var t0 := Time.get_ticks_msec()
	while b.call("rooms_pending") and Time.get_ticks_msec() - t0 < 60000:
		lib.poll_rooms()
		lib.poll_surfaces()
		await tree.process_frame
	if b.has_method("start_nets"):
		b.call("start_nets")
		t.ok(lib.nets.pending() or lib.nets.texture != null, "start_nets starts them once the city is ready")
		t.ok(not b.call("rooms_pending") and (b.call("rooms_pending", true) or lib.nets.texture != null),
			"the boot's wait for the room images leaves the nets out; the reel rig's wait keeps them")
	else:
		t.ok(false, "the buildings system has start_nets (the nets start once the city is ready)")
	t0 = Time.get_ticks_msec()
	while lib.nets.pending() and Time.get_ticks_msec() - t0 < 60000:
		lib.poll_nets()
		await tree.process_frame
	lib.poll_nets()
	var info: Dictionary = lib.nets_info()
	print("    nets %s in %d ms (array %d ms on the main thread), stand-ins %s" % ["loaded" if info.loaded else "not loaded", int(info.loadMs), int(info.get("pollMs", -1)), info.standin])
	t.ok(lib.nets.texture != null and lib.nets.texture.get_layers() == lib.nets.trades.size() * 2 * Nets.PARTS,
		"the nets arrive: %d trades, three layers a net, day and night" % lib.nets.trades.size())
	holder.free()
	Buildings._lib = keep


static func _near(a: Color, b: Color, tol := 0.02) -> bool:
	return absf(a.r - b.r) < tol and absf(a.g - b.g) < tol and absf(a.b - b.b) < tol
