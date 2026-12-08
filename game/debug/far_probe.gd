## city('lod') (P2-012, P2-524): the far rings' numbers for the harness.
##   {}                 what the far ring holds (world_stream info farRing), the triangles drawn last frame and the
##                      no-LOD estimate round the focus: the triangles the tiles within `radius` (default 900 m, the
##                      shells ring) would draw at full detail. Per tile: its baked meshes (index.json triangles), its
##                      facade module instances (placements) and its streamed items (the vegetation index's trees and
##                      bushes, dress.json's props, plots.json's items), each at the full detail triangles of one such
##                      item on the live tiles (`per`, below). Landmarks, the infrastructure kits, people and vehicles
##                      are left out (drawn, not in the estimate), so the cut it gives is a floor.
##                      `noLod.base` is the P2-012 estimate (meshes and modules only) for comparison.
##   {calibrate: true}  measures `per` again (otherwise once a session, on the first call with live tiles): the full
##                      detail triangles of one item of each kind on the live tiles: module MultiMeshes at their
##                      mesh's triangles; trees, bushes and hedges (Veg slots 0 to 2, never the shadow copy) at LOD 0 of
##                      their one mesh; the dressing's lod0 MultiMeshes (every level holds the tile's props of the
##                      kind) and the plot meshes, parked models left out (their bands hold the same vehicles).
##                      Walks the scene once (about 10 ms): call it before a measured window. Then a call is a loop
##                      over index rows (well under 1 ms, `probeMs`).
##   {far: bool}        shows or hides the far rings (the cost A/B: the same view with and without them).
##   {skyhole: "a" | "b" | "read"}  (P2-554) the sky below the horizon, in three calls with frames between: "a" sets
##                      the background black (ambient, reflections and the fog's sky share held fixed, so the city
##                      draws the same in both), "b" keeps that frame and sets it white, "read" compares the two and
##                      puts the environment back. A pixel that changed is background (sky); {below, rows, horizonY,
##                      width, height, worstColumn} counts those under the horizon line (the projection of a level
##                      look), one pixel of slack for the anti-aliased line. (P2-1020) An optional "c" between "b" and
##                      "read" takes the white frame and sets black again: a pixel that differs between the two black
##                      frames is motion (foliage in the wind), left out of `below` and counted in `moved`, and a lone pixel
##                      with no background pixel beside it is capture noise, counted in `lone`.
##                      (P2-1028) {skyhole: "read", dump: "/abs.png"} also saves the white frame with the counted
##                      pixels in magenta and the horizon row in red; {minBlob: n} adds `largest` (the biggest
##                      8-connected patch of counted pixels) and `patch` (the pixels in patches of n or more).
##   {bandblocks: bool}  (P2-1028) shows or hides the band's shells, massing and cards in place (the cost A/B in one
##                      run, scenario far_bandblocks_ab): {bandblocks, nodes}.
##   {river: bool}      (P2-1040) shows or hides the Yamuna water sheet (river_sheet.gd) in place (its cost A/B in one
##                      run, scenario river_ab): {river, found}.
##   {clear: bool}      (P2-1040) false takes the haze away (the environment's fog and volumetric fog off) for a clear
##                      view of a check shot, true puts it back: {clear, fog}.
##   {trees: {near: [x, z], r: 600}}  (P2-1040) the planted trees (Veg slot 0) and shrubs (slot 1) live within r metres
##                      of near: {trees, shrubs, wet (in the river sheet's wet mask), pos: [[x, y, z], ...] (trees and
##                      shrubs, at most 6000)}: the script tests them against the water. Read only.
##   {rays: [[ax, ay, az, bx, by, bz], ...]}  (P2-1028) physics rays against every collider, each answering
##                      [hit, distance, x, y, z]: a script's camera pose kept out of walls and embankments. Read only.
##   {edgeluma: [[xi, yi, zi, xo, yo, zo], ...], r: 4}  (P2-1019) the ground's tone across the map edge: each pair of
##                      world points (just inside and just outside the edge) projected into the last frame, the mean
##                      Rec. 709 luma (0 to 1 of the sRGB bytes) of a (2r + 1) square round each, pairs with a point
##                      off screen or behind the camera left out: {pairs, used, inside, outside, step (the means'
##                      difference), medianPairStep, size}.
##   {bandview: true}   (P2-1020) the backdrop band blocks in the camera's view: {band, mass, cards, tris, draws} (the
##                      triangles and draws of the band shells, massing cells and cards whose boxes meet the frustum);
##                      P2-1023 adds calls {band (shell tiles), mass, cards, rim} (one draw each in view) and lightDraws.
##   {rimmarks: true}   (P2-1021) the skyline rim and its marks: {rim: far ring info rim, view (band_in_view: rim
##                      triangles and draws in view), marks: [{id, drawnBy, rim (1 when the rim draws it and is shown),
##                      nodes (shown nodes with that landmark id: far silhouettes, kits, the infra kit), drawn (the sum),
##                      pos, groundY}]}: a mark is drawn once.
##   {lights: {near: [x, z], r: 3000, n: 8}}  (P2-1023) the band's night lights (far_lights.gd): far ring info lights
##                      ({loaded, count, moving, bytes, shown, night, t, draws, tris}) and `cars`: the first n moving
##                      lights within r metres of near, [index, x, y, z] where they are drawn now (two calls 1 s apart
##                      show them move).
##   {watch: true, everyS: 1, radius}  samples itself every everyS of sim from the game's own frame (no hook round
##                      trip per sample: a call a second during city_lod_140's recording landed a frame over 33 ms);
##                      {watch: false} stops and answers {samples: [{t, drawn, noLod, noLodBase, cut, cutBase, tiles,
##                      shells, focus, probeMs}]} (P2-524).
extends RefCounted

const WorldFrame := preload("res://geo/world_frame.gd")
const VEG_INDEX := "res://data/vegetation/index.json"
## (P2-692) the composite city's index and the frame bake's folder (tile_index.gd FOLDERS city and grey)
const COMPOSITE_INDEX := "res://world/tiles_city/index.json"
const FRAME_DIR := "res://world/tiles_frame/"

## {per: {module, veg, dress, plots}, counts: {veg, dress, plots: {tile id: items}}, folder}
static var _cal := {}
## the running watch: {w: {samples, every, next, radius}, cb}
static var _watch := {}


static func run(city: Node, o: Dictionary) -> Dictionary:
	var t0 := Time.get_ticks_usec()
	var far: Node3D = city.get_node_or_null("FarRing")
	if o.has("far"):
		if far == null:
			return {"ok": false, "error": "city(lod): no far ring in this world (bake it: node tools/bake/lod/build.ts)"}
		far.visible = bool(o.far)
	if o.has("bandblocks"):
		# (P2-1028) shows or hides the band's shells, massing and cards in place: their cost A/B in one run
		if far == null:
			return {"ok": false, "error": "city(lod, bandblocks): no far ring in this world"}
		var n := 0
		var nodes: Array = []
		nodes.append_array((far.get("band") as Dictionary).values())
		nodes.append_array((far.get("mass") as Dictionary).values())
		nodes.append(far.get("cards"))
		for mi: Variant in nodes:
			if mi is Node3D:
				(mi as Node3D).visible = bool(o.bandblocks)
				n += 1
		return {"ok": true, "result": {"bandblocks": bool(o.bandblocks), "nodes": n}}
	if o.has("river"):
		# (P2-1040) the water sheet shown and hidden in place: its cost A/B in one run
		var sheet: Node3D = city.get_node_or_null("RiverSheet")
		if sheet != null:
			sheet.visible = bool(o.river)
		return {"ok": true, "result": {"river": bool(o.river), "found": sheet != null}}
	if o.has("clear"):
		return _clear(city, bool(o.clear))
	if o.has("trees"):
		return _trees(city, o.trees as Dictionary)
	if o.has("watch"):
		return _set_watch(city, o)
	if o.has("skyhole"):
		return _skyhole(city, str(o.skyhole), str(o.get("dump", "")), int(o.get("minBlob", 0)))
	if o.has("rays"):
		return _rays(city, o.rays as Array)
	if o.has("edgeluma"):
		return _edge_luma(city, o.edgeluma as Array, int(o.get("r", 4)))
	if o.has("bandview"):
		if far == null:
			return {"ok": false, "error": "city(lod, bandview): no far ring in this world"}
		return {"ok": true, "result": far.call("band_in_view")}
	if o.has("rimmarks"):
		return _rim_marks(city, far)
	if o.has("lights"):
		var lt: Variant = far.get("lights") if far != null else null
		if lt == null:
			return {"ok": false, "error": "city(lod, lights): no band lights in this world (npm run farlod:city, or --style-off=farlights)"}
		var lo: Dictionary = o.lights if o.lights is Dictionary else {}
		return {"ok": true, "result": {"lights": lt.call("info"), "cars": lt.call("sample", lo.get("near"), float(lo.get("r", 3000.0)), int(lo.get("n", 8)))}}
	var folder: String = city.index.layers
	if _cal.get("folder", "") != folder:
		_cal = {"folder": folder, "counts": _counts(folder)}
	if bool(o.get("calibrate", false)) or not _cal.has("per"):
		var per := _per(city, _cal.counts)
		if per.module > 0.0:
			_cal.per = per
	var per: Dictionary = _cal.get("per", {"module": 0.0, "veg": 0.0, "dress": 0.0, "plots": 0.0, "liveTiles": 0})
	var counts: Dictionary = _cal.counts
	var radius := float(o.get("radius", 900.0))
	var focus: Vector3 = city.core.focus
	var tiles := 0
	var mesh_tris := 0
	var placements := 0
	var items := {"veg": 0, "dress": 0, "plots": 0}
	for t: Dictionary in city.index.raw.get("tiles", []):
		var key := Vector2i(int(t.x), int(t.z))
		if WorldFrame.tile_distance(key, focus.x, focus.z) > radius:
			continue
		tiles += 1
		# (P2-692) a composite city row carries no mesh numbers: the row of the same tile in the set it comes from has
		# them (pilot and rim tiles: the pilot's, a rim tile's clipped frame part left out, so still a floor; frame and
		# framerim tiles: the frame bake's)
		var from_frame := str(t.get("set", "")) in ["frame", "framerim"]
		var rows: Dictionary = counts.frame_rows if from_frame else counts.rows
		var row: Dictionary = t if t.has("triangles") else rows.get(str(t.id), {})
		mesh_tris += int(row.get("triangles", 0))
		placements += int(row.get("placements", 0))
		for k: String in items:
			items[k] += int((counts[k] as Dictionary).get(str(t.id), 0))
	var base := mesh_tris + roundi(placements * float(per.module))
	var item_tris := roundi(items.veg * float(per.veg) + items.dress * float(per.dress) + items.plots * float(per.plots))
	var no_lod := base + item_tris
	var drawn := RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_PRIMITIVES_IN_FRAME)
	return {"ok": true, "result": {"far": far.call("info") if far != null else null, "farVisible": far.visible if far != null else false,
		"drawnTris": drawn, "noLod": {"radiusM": radius, "tiles": tiles, "meshTris": mesh_tris, "placements": placements,
		"moduleTrisPerInstance": snappedf(float(per.module), 0.1), "items": items, "itemTris": item_tris, "per": per, "base": base, "tris": no_lod},
		"cut": 1.0 - float(drawn) / float(no_lod) if no_lod > 0 else 0.0, "cutBase": 1.0 - float(drawn) / float(base) if base > 0 else 0.0,
		"focus": [snappedf(focus.x, 0.1), snappedf(focus.z, 0.1)], "probeMs": snappedf((Time.get_ticks_usec() - t0) / 1000.0, 0.01)}}


## Item counts per tile id of the three streamed item kinds, from their index files (read once a session).
static func _counts(folder: String) -> Dictionary:
	var out := {"veg": {}, "dress": {}, "plots": {}, "rows": _rows(folder + "index.json"), "frame_rows": {}}
	# (P2-692) the tile rows (triangles, placements) of the sets the composite city's tiles come from: its index lists
	# them without these numbers (city_index.gd), its layers folder is the pilot's, its frame tiles are the frame bake's
	if folder != FRAME_DIR and FileAccess.file_exists(COMPOSITE_INDEX):
		out.frame_rows = _rows(FRAME_DIR + "index.json")
	var veg: Variant = _json(VEG_INDEX)
	if veg is Dictionary:
		out.veg = (veg as Dictionary).get("tiles", {})
	var dress: Variant = _json(folder + "dress.json")
	if dress is Dictionary:
		var d: Dictionary = (dress as Dictionary).get("tiles", {})
		for id: String in d:
			out.dress[id] = int((d[id] as Array)[0]) if d[id] is Array else int(d[id])
	var plots: Variant = _json(folder + "plots.json")
	if plots is Dictionary:
		out.plots = (plots as Dictionary).get("tiles", {})
	return out


## A tile index's rows by tile id ({} when the file is missing).
static func _rows(path: String) -> Dictionary:
	var out := {}
	var idx: Variant = _json(path)
	if idx is Dictionary:
		for r: Variant in (idx as Dictionary).get("tiles", []):
			if r is Dictionary:
				out[str((r as Dictionary).get("id", ""))] = r
	return out


static func _json(path: String) -> Variant:
	if not FileAccess.file_exists(path):
		return null
	return JSON.parse_string(FileAccess.get_file_as_string(path))


## Triangles of a mesh at full detail (LOD 0: the index of every surface).
static func _tris(mesh: Mesh) -> int:
	if mesh == null:
		return 0
	var t := 0
	for s in mesh.get_surface_count():
		var il: int = mesh.surface_get_array_index_len(s)
		t += (il if il > 0 else int(mesh.surface_get_array_len(s))) / 3
	return t


## The full detail triangles of one item of each kind, measured on the live tiles (see the header).
static func _per(city: Node, counts: Dictionary) -> Dictionary:
	var sums := {"veg": 0, "dress": 0, "plots": 0}
	var live := {"veg": {}, "dress": {}, "plots": {}}
	var inst := 0
	var inst_tris := 0
	for n: Node in city.find_children("buildings_*", "MultiMeshInstance3D", true, false):
		var mm: MultiMesh = (n as MultiMeshInstance3D).multimesh
		if mm != null and mm.mesh != null:
			inst += mm.instance_count
			inst_tris += mm.instance_count * _tris(mm.mesh)
	for n: Node in city.find_children("Veg_*", "MultiMeshInstance3D", true, false):
		var p := String(n.name).split("_")  # Veg_slot_cell_x_y_build
		if p.size() < 6 or int(p[1]) > 2:
			continue
		var mm: MultiMesh = (n as MultiMeshInstance3D).multimesh
		if mm != null:
			sums.veg += mm.instance_count * _tris(mm.mesh)
			live.veg["%s_%s" % [p[3], p[4]]] = true
	for n: Node in city.find_children("Dress_*", "MultiMeshInstance3D", true, false):
		var p := String(n.name).split("_")  # Dress_kind_lod<n>_x_y (the kind may hold _)
		if p.size() < 5:
			continue
		live.dress["%s_%s" % [p[p.size() - 2], p[p.size() - 1]]] = true
		if p[p.size() - 3] != "lod0":
			continue
		var mm: MultiMesh = (n as MultiMeshInstance3D).multimesh
		if mm != null:
			sums.dress += mm.instance_count * _tris(mm.mesh)
	for n: Node in city.find_children("Plots_*", "GeometryInstance3D", true, false):
		var p := String(n.name).split("_")  # Plots_level_x_y; Plots_parked_* left out
		if p.size() < 4 or p[1] == "parked":
			continue
		live.plots["%s_%s" % [p[p.size() - 2], p[p.size() - 1]]] = true
		if n is MeshInstance3D:
			sums.plots += _tris((n as MeshInstance3D).mesh)
		elif n is MultiMeshInstance3D and (n as MultiMeshInstance3D).multimesh != null:
			var mm: MultiMesh = (n as MultiMeshInstance3D).multimesh
			sums.plots += mm.instance_count * _tris(mm.mesh)
	var out := {"module": float(inst_tris) / float(inst) if inst > 0 else 0.0, "liveTiles": live.veg.size()}
	for k: String in sums:
		var items := 0
		for id: String in live[k]:
			items += int((counts[k] as Dictionary).get(id, 0))
		out[k] = snappedf(float(sums[k]) / float(items), 0.1) if items > 0 else 0.0
	return out


static func _set_watch(city: Node, o: Dictionary) -> Dictionary:
	var tree := city.get_tree()
	if _watch.has("cb") and tree.process_frame.is_connected(_watch.cb):
		tree.process_frame.disconnect(_watch.cb)
	var samples: Array = (_watch.w as Dictionary).samples if _watch.has("w") else []
	_watch = {}
	if not bool(o.watch):
		return {"ok": true, "result": {"samples": samples}}
	var every := maxf(0.1, float(o.get("everyS", 1.0)))
	var w := {"samples": [], "every": every, "next": SimClock.t + every, "radius": float(o.get("radius", 900.0))}
	# (P2-531) the callable is kept beside its state, never inside it: a dictionary that holds the lambda that holds
	# the dictionary is a cycle that outlives the watch ("1 resources still in use at exit", a console error)
	var cb := func() -> void: _watch_tick(city, w)
	_watch = {"w": w, "cb": cb}
	tree.process_frame.connect(cb)
	return {"ok": true, "result": {"watching": true, "everyS": every}}


static func _watch_tick(city: Node, w: Dictionary) -> void:
	if not is_instance_valid(city) or SimClock.t < float(w.next):
		return
	w.next = SimClock.t + float(w.every)
	var r: Dictionary = run(city, {"radius": w.radius}).result
	var f: Variant = r.far
	(w.samples as Array).append({"t": snappedf(SimClock.t, 0.1), "drawn": r.drawnTris, "noLod": r.noLod.tris, "noLodBase": r.noLod.base,
		"cut": snappedf(r.cut, 0.0001), "cutBase": snappedf(r.cutBase, 0.0001), "tiles": r.noLod.tiles,
		"shells": (f as Dictionary).shells.shown if f is Dictionary else 0, "focus": r.focus, "probeMs": r.probeMs})


## (P2-554) the sky-below-the-horizon count: the saved environment and the first frame between the three calls
static var _hole := {}


## (P2-1028) physics rays for a script's camera pose: each [ax, ay, az, bx, by, bz] (world metres) answers
## [hit (0 or 1), distance from a, hit x, y, z] against every collider (or the mask of a seventh number); read only.
static func _rays(city: Node, list: Array) -> Dictionary:
	var space: PhysicsDirectSpaceState3D = (city as Node3D).get_world_3d().direct_space_state
	var out := []
	for r: Variant in list:
		var q: Array = r as Array
		var a := Vector3(float(q[0]), float(q[1]), float(q[2]))
		var b := Vector3(float(q[3]), float(q[4]), float(q[5]))
		# (P2-1035) a seventh number is the collision mask (1: the world's colliders, never a vehicle body)
		var hit := space.intersect_ray(PhysicsRayQueryParameters3D.create(a, b, int(q[6]) if q.size() > 6 else 0xFFFFFFFF))
		if hit.is_empty():
			out.append([0, -1.0, 0.0, 0.0, 0.0])
		else:
			var p: Vector3 = hit.position
			out.append([1, snappedf(a.distance_to(p), 0.01), snappedf(p.x, 0.01), snappedf(p.y, 0.01), snappedf(p.z, 0.01)])
	return {"ok": true, "result": out}


static func _skyhole(city: Node, step: String, dump: String = "", min_blob: int = 0) -> Dictionary:
	var vp := city.get_viewport()
	var cam := vp.get_camera_3d()
	if cam == null:
		return {"ok": false, "error": "city(lod, skyhole): no camera"}
	var env: Environment = cam.environment if cam.environment != null else vp.world_3d.environment
	if env == null:
		return {"ok": false, "error": "city(lod, skyhole): no environment"}
	match step:
		"a":
			_hole = {"env": env, "saved": {"background_mode": env.background_mode, "background_color": env.background_color,
				"background_energy_multiplier": env.background_energy_multiplier, "ambient_light_source": env.ambient_light_source,
				"ambient_light_color": env.ambient_light_color, "reflected_light_source": env.reflected_light_source,
				"fog_sky_affect": env.fog_sky_affect, "fog_aerial_perspective": env.fog_aerial_perspective, "glow_enabled": env.glow_enabled}}
			env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
			env.reflected_light_source = Environment.REFLECTION_SOURCE_DISABLED
			env.fog_sky_affect = 0.0
			env.fog_aerial_perspective = 0.0
			env.glow_enabled = false
			env.background_mode = Environment.BG_COLOR
			env.background_energy_multiplier = 1.0
			env.background_color = Color.BLACK
			return {"ok": true, "result": {"step": "a"}}
		"b":
			if _hole.is_empty():
				return {"ok": false, "error": "city(lod, skyhole): call a first"}
			_hole.a = vp.get_texture().get_image()
			env.background_color = Color.WHITE
			return {"ok": true, "result": {"step": "b"}}
		"c":
			# (P2-1020) a third frame, black again: a pixel that changed between the two black frames (foliage in the
			# wind, a car going by) is motion, not the background, and "read" leaves it out
			if not _hole.has("a"):
				return {"ok": false, "error": "city(lod, skyhole): call a and b first"}
			_hole.b = vp.get_texture().get_image()
			env.background_color = Color.BLACK
			return {"ok": true, "result": {"step": "c"}}
		"read":
			if not _hole.has("a"):
				return {"ok": false, "error": "city(lod, skyhole): call a and b first"}
			var a2: Image = null
			var b := vp.get_texture().get_image()
			if _hole.has("b"):
				a2 = b
				b = _hole.b
				a2.convert(Image.FORMAT_RGBA8)
			var a: Image = _hole.a
			var saved: Dictionary = _hole.saved
			for k: String in saved:
				env.set(k, saved[k])
			_hole = {}
			a.convert(Image.FORMAT_RGBA8)
			b.convert(Image.FORMAT_RGBA8)
			var w := mini(a.get_width(), b.get_width())
			var h := mini(a.get_height(), b.get_height())
			# the horizon line: where a level look from the camera lands on screen (a camera with no roll)
			var fwd := -cam.global_transform.basis.z
			var flat := Vector3(fwd.x, 0.0, fwd.z)
			var hy := -1.0
			if flat.length() > 1e-4 and not cam.is_position_behind(cam.global_position + flat.normalized() * 1000.0):
				hy = cam.unproject_position(cam.global_position + flat.normalized() * 1000.0).y * float(h) / vp.get_visible_rect().size.y
			var y0 := clampi(floori(hy) + 2, 0, h) if hy >= 0.0 else 0
			var below := 0
			var rows := {}
			var cols := PackedInt32Array()
			cols.resize(w)
			var da := a.get_data()
			var db := b.get_data()
			var dc := a2.get_data() if a2 != null else PackedByteArray()
			var moved := 0
			var bpp := da.size() / (a.get_width() * a.get_height())
			var mask := PackedByteArray()
			mask.resize(w * h)
			for y in range(y0, h):
				for x in w:
					var i := (y * a.get_width() + x) * bpp
					if int(db[i]) - int(da[i]) + int(db[i + 1]) - int(da[i + 1]) + int(db[i + 2]) - int(da[i + 2]) > 192:
						if not dc.is_empty() and absi(int(dc[i]) - int(da[i])) + absi(int(dc[i + 1]) - int(da[i + 1])) + absi(int(dc[i + 2]) - int(da[i + 2])) > 96:
							moved += 1
							continue
						mask[y * w + x] = 1
			# (P2-1020) with the third frame, a lone pixel (no neighbour of the background beside it) is noise of the
			# capture (a shadow flicker, the anti-aliasing): a hole is two pixels side by side or more; counted in `lone`
			var lone := 0
			for y in range(y0, h):
				var row := 0
				for x in w:
					if mask[y * w + x] == 0:
						continue
					if not dc.is_empty() and not ((x > 0 and mask[y * w + x - 1] == 1) or (x + 1 < w and mask[y * w + x + 1] == 1) or (y > y0 and mask[(y - 1) * w + x] == 1) or (y + 1 < h and mask[(y + 1) * w + x] == 1)):
						lone += 1
						continue
					row += 1
					cols[x] += 1
				if row > 0:
					rows[y] = row
				below += row
			var worst := 0
			for x in w:
				if cols[x] > cols[worst]:
					worst = x
			# (P2-1028) the counted pixels as patches (8-connected): `largest` and `patch` (the pixels in patches of
			# min_blob or more; a hole in the world is a patch, a speck of 1 to 4 pixels on a near edge is the raster)
			var largest := 0
			var patch := 0
			var patches := []
			if min_blob > 0:
				var seen := PackedByteArray()
				seen.resize(w * h)
				for i0 in range(y0 * w, h * w):
					if mask[i0] == 0 or seen[i0] == 1:
						continue
					var stack := PackedInt32Array([i0])
					seen[i0] = 1
					var n := 0
					while not stack.is_empty():
						var k := stack[stack.size() - 1]
						stack.remove_at(stack.size() - 1)
						n += 1
						var kx := k % w
						var ky := k / w
						for dy in range(-1, 2):
							for dx in range(-1, 2):
								var xx := kx + dx
								var yy := ky + dy
								if xx < 0 or yy < y0 or xx >= w or yy >= h:
									continue
								var kk := yy * w + xx
								if mask[kk] == 1 and seen[kk] == 0:
									seen[kk] = 1
									stack.append(kk)
					largest = maxi(largest, n)
					if n >= min_blob:
						patch += n
						# (P2-1035) what lies behind a patch: a world ray (mask 1) from the camera through its first pixel
						if patches.size() < 8:
							var vs := vp.get_visible_rect().size
							var sp := Vector2((float(i0 % w) + 0.5) * vs.x / float(w), (float(i0 / w) + 0.5) * vs.y / float(h))
							var o := cam.project_ray_origin(sp)
							var q := PhysicsRayQueryParameters3D.create(o, o + cam.project_ray_normal(sp) * 6000.0, 1)
							var hit := (city as Node3D).get_world_3d().direct_space_state.intersect_ray(q)
							var hp: Vector3 = hit.position if not hit.is_empty() else Vector3.ZERO
							patches.append([i0 % w, i0 / w, n, 0 if hit.is_empty() else 1, snappedf(o.distance_to(hp), 0.1) if not hit.is_empty() else -1.0, snappedf(hp.x, 0.1), snappedf(hp.y, 0.1), snappedf(hp.z, 0.1)])
			# (P2-1028) {dump: absolute png path}: the white frame with the counted pixels in magenta, the moved and
			# lone ones in cyan and the horizon row in red, to name the source of a count
			if dump != "":
				var img := b.duplicate() as Image
				for y in range(y0, h):
					for x in w:
						if mask[y * w + x] == 1:
							img.set_pixel(x, y, Color(1, 0, 1))
				if hy >= 0.0 and int(hy) < h:
					for x in range(0, w, 4):
						img.set_pixel(x, int(hy), Color(1, 0, 0))
				img.save_png(dump)
			return {"ok": true, "result": {"below": below, "moved": moved, "lone": lone, "largest": largest, "patch": patch, "rows": rows.size(), "firstRow": rows.keys().min() if not rows.is_empty() else -1,
				"horizonY": snappedf(hy, 0.1), "width": w, "height": h, "worstColumn": [worst, cols[worst] if w > 0 else 0],
				"camera": [snappedf(cam.global_position.x, 0.1), snappedf(cam.global_position.y, 0.1), snappedf(cam.global_position.z, 0.1)], "far": cam.far, "patches": patches}}
	return {"ok": false, "error": "city(lod, skyhole): step a, b or read"}


## (P2-1019) the ground's tone across the map edge in the last frame (city('lod', {edgeluma})).
static func _edge_luma(city: Node, pairs: Array, r: int) -> Dictionary:
	var vp := city.get_viewport()
	var cam := vp.get_camera_3d()
	if cam == null:
		return {"ok": false, "error": "city(lod, edgeluma): no camera"}
	var img := vp.get_texture().get_image()
	img.convert(Image.FORMAT_RGBA8)
	var w := img.get_width()
	var h := img.get_height()
	var sx := float(w) / vp.get_visible_rect().size.x
	var sy := float(h) / vp.get_visible_rect().size.y
	var data := img.get_data()
	var luma := func(p: Vector3) -> float:
		if cam.is_position_behind(p):
			return -1.0
		var s := cam.unproject_position(p)
		var cx := roundi(s.x * sx)
		var cy := roundi(s.y * sy)
		if cx - r < 0 or cy - r < 0 or cx + r >= w or cy + r >= h:
			return -1.0
		var sum := 0.0
		for y in range(cy - r, cy + r + 1):
			for x in range(cx - r, cx + r + 1):
				var i := (y * w + x) * 4
				sum += (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255.0
		return sum / float((2 * r + 1) * (2 * r + 1))
	var si := 0.0
	var so := 0.0
	var steps: Array[float] = []
	for q: Variant in pairs:
		var a: Array = q
		if a.size() != 6:
			continue
		var li: float = luma.call(Vector3(a[0], a[1], a[2]))
		var lo: float = luma.call(Vector3(a[3], a[4], a[5]))
		if li < 0.0 or lo < 0.0:
			continue
		si += li
		so += lo
		steps.append(absf(li - lo))
	steps.sort()
	var n := steps.size()
	return {"ok": true, "result": {"pairs": pairs.size(), "used": n, "inside": snappedf(si / n, 0.001) if n > 0 else -1.0,
		"outside": snappedf(so / n, 0.001) if n > 0 else -1.0, "step": snappedf(absf(si - so) / n, 0.001) if n > 0 else -1.0,
		"medianPairStep": snappedf(steps[n / 2], 0.001) if n > 0 else -1.0, "size": [w, h]}}


## (P2-1021) How many times each skyline mark of the rim is drawn (far_rim.gd: once).
static func _rim_marks(city: Node, far: Node3D) -> Dictionary:
	if far == null:
		return {"ok": false, "error": "city(lod, rimmarks): no far ring in this world"}
	var info: Dictionary = far.call("info")
	var rim_on: bool = far.get("rim") != null and (far.get("rim") as Node3D).is_visible_in_tree()
	var marks: Array = []
	var meta: Dictionary = far.get("meta")
	var nodes := city.find_children("*", "GeometryInstance3D", true, false)
	for k: Variant in ((meta.get("rim", {}) as Dictionary).get("marks", []) as Array):
		var id := str(k.id)
		var n := 0
		for g: Node in nodes:
			if str(g.get_meta("landmark", "")) == id and (g as Node3D).is_visible_in_tree():
				n += 1
		var r := 1 if (rim_on and str(k.drawnBy) == "rim") else 0
		marks.append({"id": id, "drawnBy": str(k.drawnBy), "rim": r, "nodes": n, "drawn": r + n, "pos": k.pos, "groundY": float(k.get("groundY", 0.0))})
	return {"ok": true, "result": {"rim": info.get("rim", {}), "view": far.call("band_in_view"), "marks": marks}}


## (P2-1040) the haze off (false) or back (true): the environment's fog and volumetric fog, as they were.
static var _fog := {}


static func _clear(city: Node, on: bool) -> Dictionary:
	var vp := city.get_viewport()
	var cam := vp.get_camera_3d()
	var env: Environment = cam.environment if cam != null and cam.environment != null else vp.world_3d.environment
	if env == null:
		return {"ok": false, "error": "city(lod, clear): no environment"}
	if not on and _fog.is_empty():
		_fog = {"env": env, "fog": env.fog_enabled, "vol": env.volumetric_fog_enabled}
		env.fog_enabled = false
		env.volumetric_fog_enabled = false
	elif on and not _fog.is_empty():
		var e: Environment = _fog.env
		e.fog_enabled = bool(_fog.fog)
		e.volumetric_fog_enabled = bool(_fog.vol)
		_fog = {}
	return {"ok": true, "result": {"clear": not on, "fog": env.fog_enabled}}


## (P2-1040) the live trees and shrubs round a point, for the no tree in the water check.
static func _trees(city: Node, o: Dictionary) -> Dictionary:
	var near: Array = o.get("near", [0, 0])
	var c := Vector2(float(near[0]), float(near[1]))
	var r := float(o.get("r", 600.0))
	var out := {"trees": 0, "shrubs": 0, "wet": 0, "pos": []}
	var rs := preload("res://world/systems/river_sheet.gd")
	for n: Node in city.find_children("Veg_*", "MultiMeshInstance3D", true, false):
		var p := String(n.name).split("_")  # Veg_slot_cell_x_y_build
		if p.size() < 6 or int(p[1]) > 1:
			continue
		var mi := n as MultiMeshInstance3D
		var mm: MultiMesh = mi.multimesh
		if mm == null:
			continue
		var xf := mi.global_transform
		for i in mm.instance_count:
			var at := xf * mm.get_instance_transform(i).origin
			if Vector2(at.x, at.z).distance_to(c) > r:
				continue
			out[("trees" if int(p[1]) == 0 else "shrubs")] += 1
			if rs.wet(at.x, at.z):
				out.wet += 1
			if (out.pos as Array).size() < 6000:
				(out.pos as Array).append([snappedf(at.x, 0.01), snappedf(at.y, 0.01), snappedf(at.z, 0.01)])
	return {"ok": true, "result": out}
