## The city checks of the harness (P1-024): the debug hook city(cmd, opts) of docs/GAME_HOOKS.md. A child of the debug
## server, made on its first call. It reads the streamed city and the camera; it moves nothing.
##   pins                     pins of the live tiles [{id, name, kind, x, y, z, tile}] (world metres); a landmark pin
##                            (kind landmark, id lm:<registry id>) also has tier, mode, yaw and height
##   landmarks {at: [x, z], limit}  the landmark file of the tile folder (P2-006): {limits, placed, silhouettes, far:
##                            [{id, pos, bearing, distance, reachable, nav}], heroesAtFullDetail, plan: [{id, tier,
##                            level, distance}]}: the LOD slot each landmark shows from `at` (the camera when left
##                            out), nearest first; level -1 is the far silhouette (game/world/landmark_slots.gd)
##   kit {visible, at: [x, z]}  the parts kit landmarks (P2-007, game/world/systems/landmarks.gd): {ready, building,
##                            shown, far, landmarks: [{id, tier, recipe, source kit|model, built, pos, registryHeightM,
##                            heightM, heightPart, topM, heightErrPct, triangles per level, parts, colliders, ranges,
##                            distance, level, worship, combatArena}]}; `visible` shows or hides them all first;
##                            `hazeAt: [m]` adds haze: the skyline fog against the camera's scene fog (P2-312)
##   geo {places: [{id, lat, lon}]}  where the game's projection puts each place: [{id, x, z}] (the world frame of the
##                            loaded tile index: offset + geo_to_world, game/geo/world_frame.gd)
##   screen {points: [[x, y, z]]}  where the current camera draws each world point: {size: [w, h], points: [{x, y,
##                            front}]} (pixels from the top left; front false when the point is behind the camera)
##   pixels {rects: [[x, y, w, h]]}  the mean sRGB colour and luma of each screen rectangle in the next drawn frame
##   heat {add, shimmer, mask, flag, count}  the heat shimmer pass against vehicle glass (P2-356, game/debug/heat_probe.gd):
##                            any scene; flat magenta glass and the shimmer's mask counted in the next drawn frame
##   mirror                   every node under the scene's World root: a negative scale or a mirrored basis (local or
##                            global), every MultiMesh instance and every streamed collider body (server bodies, no
##                            node) with a mirrored basis: {nodes, instances, bodies, bad}
##   materials {nearM, rangeM, minBlocks, flat, idsPng, edges, flush, detail}  the material audit of the current view
##                            (P2-083, game/debug/material_probe.gd): every visible material with its library id, its
##                            share of the frame and its measured near detail, and the problems (flat, unregistered,
##                            no_wear, no_contact, no_depth, hard_edge, flush) with material, mesh, node and position
##   shimmer {dir, key, nudges, fixture}  the flicker scan of the current view (P2-076, game/debug/shimmer_probe.gd):
##                            code frames of every surface with sub-pixel camera nudges, the beauty frame and a slot
##                            legend written to `dir`; harness/bin/shimmer.mjs compares them
##   tris {file, at, radiusM, local}  every drawn triangle near a point in world metres (or each loaded mesh once in its
##                            own space) written to `file` for the coplanar overlap audit (P2-076, shimmer_tris.gd)
##   edges {kind, near: [x, z], limit, sets}  the grey world's edge layer (P2-193): {info, sites: [{id, kind (exit, arm,
##                            closure, gate, edge), name, barrier, x, y, z, dir, w, set, at, distM}]}; `sets` true opens
##                            every mission set (the debug key), false shuts them
##   boards {at: [x, z], radiusM, list}  the shop board census (P2-362, game/debug/board_census.gd): every front board of
##                            the live tiles, its bay's room and the cells the kit shader can draw on it: {boards, shops,
##                            matched, mismatched, noRoom, byKit, byTrade, bad, list}
##   shops {at: [x, z], radiusM, hours: [h], list}  the shop census by hour (P2-435, game/debug/shop_census.gd): every
##                            shop front of the live tiles, open or shut at each hour by the shop hours of the kit shader
##                            (game/world/kits/shop_hours.gd): {shops, byKit, hours: [{hour, kitShut, open, share}]}
##   surface {points: [[x, z]]}  for each point a ray down from above everything against the colliders, and the highest
##                            drawn surface there: [{x, z, hit, colliderY, drawn, drawnY, material, gapM}]
##   watch {on}               starts ({on: true}) or stops ({on: false}) a per-tick record of the player against the drawn
##                            surface: each wheel contact (driving) or the feet (on foot, grounded) to the nearest drawn
##                            height there; {} answers the numbers so far. Driving, it also tests the vehicle's body
##                            box (2 cm skin) against the world's colliders each tick (P2-032, a wall or a ceiling; touches under 0.35 m over
##                            the wheels are the road or a kerb and do not count, nor does a touch on an upward face,
##                            counted in groundTicks):
##                            bodyTicks, body (the first touch: where, and the contact height over the wheels);
##                            materials: contacts by the material of the nearest drawn surface (P2-191)
extends Node

const DrawnSurface := preload("res://debug/drawn_surface.gd")
const LandmarkSlots := preload("res://world/landmark_slots.gd")
## A watched point farther than this from every drawn height counts in `over`.
const LIMIT_M := 0.05
## Cell size of the count of contacts off the carriageway (watch `offCells`, m).
const OFF_CELL_M := 50.0
## The player is under the drawn surface (fell through) when its feet are this far below the highest drawn surface
## within FALL_UP of them.
const FALL_M := 0.5
const FALL_UP := 3.0
## A body touch lower than this over the wheel contacts is the road or a kerb (P2-032 watch `bodyTicks`).
const BODY_LOW_M := 0.35

var _ds: RefCounted = null
var _ds_index: RefCounted = null
var _on := false
var _w := {}
var _cells := {}
var _box_q: PhysicsShapeQueryParameters3D = null


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	get_node("/root/SimClock").sim_tick.connect(_tick)


func hook(a: Array) -> Dictionary:
	var city := get_tree().get_first_node_in_group("world_stream")
	var cmd := str(a[0]) if a.size() > 0 else "pins"
	var o: Dictionary = a[1] if a.size() > 1 and a[1] is Dictionary else {}
	if cmd == "mirror":
		return {"ok": true, "result": _mirror(city)}
	if cmd == "screen":
		return _screen(o)
	if cmd == "pixels":
		return await _pixels(o)
	if cmd == "sky":
		return _sky(o)
	if cmd == "heat":
		# the heat shimmer and vehicle glass checks (P2-356, heat_probe.gd), in any scene
		return await _child("HeatProbe", "res://debug/heat_probe.gd").run(o)
	# P2-155: the material audit of the view also runs in a scene with no streamed city (the props test street)
	if city == null and cmd == "materials":
		return await _materials(o)
	# P2-333: the flicker scan of the current view in any scene (the car bay's close views of a body)
	if city == null and cmd == "shimmer":
		return await _child("ShimmerProbe", "res://debug/shimmer_probe.gd").run(o)
	if city == null:
		return {"ok": false, "error": "city: no streamed city in this scene (the city scene, or --tiles=test|full)"}
	match cmd:
		"pins":
			return {"ok": true, "result": city.live_pins()}
		"studs":
			# the road studs (P2-640): counts by grade, the blink override (blink -1 clock, 0 off, 1 on), the glint proof
			# (glint 1 all lit, 2 one glint ahead of the camera, 3 all lit and big, -1 the beams) and the studs
			# within r metres of `at` [x, z] as [x, y, z, colour, state, active]
			var sd: Node = city.get("studs")
			if sd == null:
				return {"ok": false, "error": "city: the road studs are off (--style-off=studs)"}
			if o.has("blink"):
				sd.set("blink_force", int(o.blink))
			if o.has("glint"):
				# the glint draw proof: 1 every stud within reach lit, -1 back to the beams
				(sd.get("glint") as Object).set("force", int(o.glint))
			var res: Dictionary = sd.call("info")
			if o.get("debug", false):
				res["glintDebug"] = (sd.get("glint") as Object).call("debug")
				var cam := get_viewport().get_camera_3d()
				res["cam"] = [str(cam.global_position), cam.name, cam.cull_mask] if cam != null else null
			if o.get("at") is Array:
				res["near"] = sd.call("near", float(o.at[0]), float(o.at[1]), float(o.get("r", 60.0)))
			if o.get("glints", false):
				# the glints drawn now on the screen (P2-652): [px x, px y, metres, r, g, b] for the colour sampling
				res["glintList"] = (sd.get("glint") as Object).call("listed", get_viewport().get_camera_3d())
			return {"ok": true, "result": res}
		"beacons":
			# the aviation lamps (P2-442): {force: -1 the clock, 0 all off, 1 all on}, the sites within r of `at` [x, z],
			# `listed` the lamps drawn now on the screen [px x, px y, metres, size m]
			var bc: Node = city.get("beacons")
			if bc == null:
				return {"ok": false, "error": "city: the beacons are off (--style-off=beacons or no landmarks)"}
			if o.has("force"):
				bc.set("force", int(o.force))
			var br: Dictionary = bc.call("info")
			br["t"] = float(SimClock.t)
			if o.get("at") is Array:
				br["near"] = bc.call("near", float(o.at[0]), float(o.at[1]), float(o.get("r", 300.0)))
			if o.get("listed", false):
				br["listed"] = bc.call("listed", get_viewport().get_camera_3d())
			return {"ok": true, "result": br}
		"landmarks":
			# the landmark file of the tile folder and the LOD plan from a point (the camera when none is given)
			var eye := Vector3.ZERO
			var cam := get_viewport().get_camera_3d()
			if o.get("at") is Array and (o.at as Array).size() >= 2:
				eye = Vector3(float(o.at[0]), 0.0, float(o.at[1]))
			elif cam != null:
				eye = cam.global_position
			var plan: Array = LandmarkSlots.plan(city.index.landmarks, city.index.landmark_limits, eye)
			var far := []
			for f: Dictionary in city.index.far_landmarks:
				far.append({"id": f.id, "pos": f.pos, "bearing": f.bearing, "distance": f.distance, "reachable": f.reachable, "nav": f.nav})
			return {"ok": true, "result": {
				"limits": city.index.landmark_limits, "placed": city.index.landmarks.size(), "silhouettes": city.index.silhouettes.size(), "far": far,
				"heroesAtFullDetail": LandmarkSlots.heroes_at_full_detail(plan), "plan": plan.slice(0, int(o.get("limit", 24))),
			}}
		"kit":
			# the parts kit landmarks (P2-007): built heights, triangles, levels; {visible: bool} shows or hides them all
			if o.has("visible"):
				city.landmarks.set_shown(bool(o.visible))
			var eye2 := Vector3.ZERO
			var cam2 := get_viewport().get_camera_3d()
			if o.get("at") is Array and (o.at as Array).size() >= 2:
				eye2 = Vector3(float(o.at[0]), 0.0, float(o.at[1]))
			elif cam2 != null:
				eye2 = cam2.global_position
			var rep: Dictionary = city.landmarks.report(eye2)
			if o.get("hazeAt") is Array:
				rep["haze"] = city.landmarks.haze_report(o.hazeAt)
			return {"ok": true, "result": rep}
		"framemarks":
			# (P2-476) the frame's far landmark stand-ins and the far silhouettes still drawn, from the camera or {at: [x, z]}
			var cam3 := get_viewport().get_camera_3d()
			var eye3: Variant = cam3.global_position if cam3 != null else null
			if o.get("at") is Array and (o.at as Array).size() >= 3:
				eye3 = Vector3(float(o.at[0]), float(o.at[1]), float(o.at[2]))
			var fm: Node = city.get("frame_marks")
			var silh := []
			for mi: Node3D in city.landmarks.far_nodes:
				silh.append(str(mi.get_meta("landmark", "")))
			return {"ok": true, "result": {"marks": fm.report(eye3) if fm != null else {}, "farSilhouettes": silh}}
		"geo":
			var out := []
			for p: Variant in o.get("places", []):
				if not (p is Dictionary) or not ((p as Dictionary).get("lat") is float or (p as Dictionary).get("lat") is int):
					return {"ok": false, "error": "city(geo, {places: [{id, lat, lon}]}): every place needs lat and lon"}
				var w: Dictionary = city.frame.geo_to_world(float(p.lat), float(p.lon))
				out.append({"id": str(p.get("id", "")), "x": w.x, "z": w.z})
			return {"ok": true, "result": out}
		"edges":
			# the grey world's edge layer (P2-193, game/world/systems/grey_edges.gd)
			var ge: Node = city.get("grey_edges")
			if ge == null:
				# the composite city's frame edge layer (P2-468, city_edges.gd)
				ge = city.get_meta("city_edges", null)
			if ge == null:
				return {"ok": false, "error": "city(edges): no edge layer (the grey world, --grey, or the composite city)"}
			if o.has("sets"):
				ge.open_sets(bool(o.sets))
			return {"ok": true, "result": {"info": ge.info(), "sites": ge.find(str(o.get("kind", "")), o.get("near", null), int(o.get("limit", 0)))}}
		"surface":
			var res := []
			var ds := _surface(city)
			for q: Variant in o.get("points", []):
				if not (q is Array) or (q as Array).size() < 2:
					return {"ok": false, "error": "city(surface, {points: [[x, z]]}): every point is [x, z] in world metres"}
				var x := float(q[0])
				var z := float(q[1])
				var ray: Dictionary = city.ground_at(x, z, NAN, true)
				var top: Dictionary = ds.top(x, z)
				var drawn := not top.is_empty()
				res.append({
					"x": x, "z": z, "hit": ray.hit, "colliderY": ray.y, "drawn": drawn, "drawnY": top.get("y", 0.0),
					"material": top.get("material", ""), "gapM": absf(float(ray.y) - float(top.y)) if ray.hit and drawn else -1.0,
				})
			return {"ok": true, "result": res}
		"materials":
			return await _materials(o)
		"shimmer":
			# the flicker scan of the current view (P2-076, shimmer_probe.gd): code frames with tiny camera nudges
			return await _child("ShimmerProbe", "res://debug/shimmer_probe.gd").run(o)
		"tris":
			# the triangle dump for the coplanar overlap audit (P2-076, shimmer_tris.gd)
			return _child("ShimmerTris", "res://debug/shimmer_tris.gd").dump(o)
		"lod":
			# (P2-012) the far rings: what they hold, triangles drawn against the no-LOD estimate, {far: bool} the A/B
			return load("res://debug/far_probe.gd").run(city, o)
		"vram":
			# (P2-510) video memory by owner: kit textures per kit, landmarks, props, script images; the kit residency
			return load("res://debug/vram_probe.gd").run(city, o)
		"boards":
			# (P2-362) the shop board census: every front board of the live tiles against its bay's room (board_census.gd)
			return load("res://debug/board_census.gd").run(city, o)
		"shops":
			# (P2-435) the shop census by hour: open and shut fronts of the live tiles at each hour (shop_census.gd)
			return load("res://debug/shop_census.gd").run(city, o)
		"tunnel_tex":
			# the owner's images in the tunnel materials (P2-074): {on: false} shows the procedural surfaces (the A/B)
			if city.infra == null:
				return {"ok": false, "error": "city(tunnel_tex): this tile folder has no infra.json"}
			if o.has("on"):
				city.infra.set_images(bool(o.on))
			return {"ok": true, "result": city.infra.image_info()}
		"watch":
			if o.has("on"):
				if bool(o.on):
					_on = true
					_w = {"ticks": 0, "samples": 0, "over": 0, "maxGapM": 0.0, "worst": {}, "undrawn": 0, "undrawnAt": {}, "airTicks": 0, "fallTicks": 0,
						"fall": {}, "foot": 0, "vehicle": 0, "bodyTicks": 0, "body": {}, "groundTicks": 0, "materials": {}}
					_cells = {}
					_surface(city)
					return {"ok": true, "result": {"watching": true}}
				_on = false
			var out := _w.duplicate(true)
			out["readMs"] = _ds.read_ms if _ds != null else 0.0
			out["offCells"] = _off_cells()
			return {"ok": true, "result": out}
	return {"ok": false, "error": "city(cmd, opts): unknown cmd '%s' (pins, landmarks, kit, geo, screen, mirror, surface, boards, shops, tunnel_tex, watch)" % cmd}


## The named debug child node, made from `script` on first use.
func _child(n: String, script: String) -> Node:
	var c := get_node_or_null(n)
	if c == null:
		c = load(script).new()
		c.name = n
		add_child(c)
	return c


## The cells with the most contacts on a surface that is not `road`, fullest first: [{x, z (the cell's middle), n,
## materials}], at most 12.
func _off_cells() -> Array:
	var out := []
	for ck: Vector2i in _cells:
		var n := 0
		for m: String in _cells[ck]:
			n += int(_cells[ck][m])
		out.append({"x": (float(ck.x) + 0.5) * OFF_CELL_M, "z": (float(ck.y) + 0.5) * OFF_CELL_M, "n": n, "materials": _cells[ck]})
	out.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return int(a.n) > int(b.n))
	return out.slice(0, 12)


func _surface(city: Node) -> RefCounted:
	if _ds == null or _ds_index != city.index:
		_ds = DrawnSurface.new(city.index)
		_ds_index = city.index
	return _ds


func _tick(_dt: float) -> void:
	if not _on:
		return
	var city := get_tree().get_first_node_in_group("world_stream")
	var p := get_tree().get_first_node_in_group("player") as Node3D
	if city == null or p == null or _ds == null:
		return
	_w.ticks += 1
	var points := PackedVector3Array()
	var feet: Vector3
	if p.has_method("wheel_contacts"):
		_w.vehicle += 1
		points = p.wheel_contacts()
		feet = p.foot_position()
		if points.is_empty():
			_w.airTicks += 1
		_body(p, feet)
	else:
		_w.foot += 1
		feet = p.global_position
		if p.has_method("is_grounded") and p.is_grounded():
			points.append(feet)
		else:
			_w.airTicks += 1
	for q in points:
		var n: Dictionary = _ds.nearest(q.x, q.z, q.y)
		_w.samples += 1
		if n.is_empty():
			_w.undrawn += 1
			if (_w.undrawnAt as Dictionary).is_empty():
				_w.undrawnAt = {"x": q.x, "y": q.y, "z": q.z, "tick": _w.ticks}
			continue
		# what each contact stands on (P2-191: the grey drive counts contacts off the road surfaces)
		_w.materials[str(n.material)] = int(_w.materials.get(str(n.material), 0)) + 1
		if str(n.material) != "road":
			# where the contacts off the carriageway are (P2-191): counted in OFF_CELL_M cells, the fullest are reported
			var ck := Vector2i(floori(q.x / OFF_CELL_M), floori(q.z / OFF_CELL_M))
			if not _cells.has(ck):
				_cells[ck] = {}
			(_cells[ck] as Dictionary)[str(n.material)] = int((_cells[ck] as Dictionary).get(str(n.material), 0)) + 1
		if float(n.gap) > LIMIT_M:
			_w.over += 1
		if float(n.gap) > float(_w.maxGapM):
			_w.maxGapM = float(n.gap)
			_w.worst = {"x": q.x, "y": q.y, "z": q.z, "drawnY": n.y, "material": n.material, "tick": _w.ticks}
	var top: Dictionary = _ds.top(feet.x, feet.z, feet.y + FALL_UP)
	if not top.is_empty() and feet.y < float(top.y) - FALL_M:
		_w.fallTicks += 1
		if _w.fall.is_empty():
			_w.fall = {"x": feet.x, "y": feet.y, "z": feet.z, "drawnY": top.y, "tick": _w.ticks}


## The vehicle's body box with a 2 cm skin against the world's colliders (layer 1): a touch is a wall, a ceiling or a
## kerb face the body (not a wheel) meets. Counts the ticks and keeps the first.
func _body(p: Node3D, feet: Vector3) -> void:
	if not ("tune" in p) or p.tune == null:
		return
	if _box_q == null:
		_box_q = PhysicsShapeQueryParameters3D.new()
		var shape := BoxShape3D.new()
		shape.size = p.tune.box_half * 2.0 + Vector3.ONE * 0.04
		_box_q.shape = shape
		_box_q.collision_mask = 1
	_box_q.exclude = [(p as CollisionObject3D).get_rid()]
	var xf := p.global_transform
	_box_q.transform = Transform3D(xf.basis, xf * Vector3(0, p.tune.box_y, 0))
	var hits := p.get_world_3d().direct_space_state.collide_shape(_box_q, 8)
	# a touch low down is the road or a kerb under the skin (the wheels' business); a wall or a ceiling is higher
	var top := -INF
	var at := Vector3.ZERO
	for q: Vector3 in hits:
		if q.y > top:
			top = q.y
			at = q
	if hits.is_empty() or top < feet.y + BODY_LOW_M:
		return
	var rest := p.get_world_3d().direct_space_state.get_rest_info(_box_q)
	if not rest.is_empty() and float(rest.normal.y) > 0.7:
		# an upward face (the body grounding on a crest or a kerb top): not a wall or a ceiling
		_w.groundTicks += 1
		return
	_w.bodyTicks += 1
	if (_w.body as Dictionary).is_empty():
		# where on the body: x to the right, y up, z back from the vehicle's origin (its own frame)
		var loc := xf.affine_inverse() * at
		_w.body = {"x": feet.x, "y": feet.y, "z": feet.z, "tick": _w.ticks, "contactY": top, "overWheelsM": top - feet.y,
			"local": [snappedf(loc.x, 0.01), snappedf(loc.y, 0.01), snappedf(loc.z, 0.01)], "point": [at.x, at.y, at.z],
			"normal": [snappedf(rest.normal.x, 0.01), snappedf(rest.normal.y, 0.01), snappedf(rest.normal.z, 0.01)] if not rest.is_empty() else []}


func _screen(o: Dictionary) -> Dictionary:
	var cam := get_viewport().get_camera_3d()
	if cam == null:
		return {"ok": false, "error": "city(screen): no camera"}
	var size := get_viewport().get_visible_rect().size
	var out := []
	for q: Variant in o.get("points", []):
		if not (q is Array) or (q as Array).size() != 3:
			return {"ok": false, "error": "city(screen, {points: [[x, y, z]]}): every point is [x, y, z] in world metres"}
		var w := Vector3(float(q[0]), float(q[1]), float(q[2]))
		var s := cam.unproject_position(w)
		out.append({"x": s.x, "y": s.y, "front": not cam.is_position_behind(w)})
	return {"ok": true, "result": {"size": [size.x, size.y], "points": out}}


## The mean colour of screen rectangles in the next drawn frame (P2-312): {size, rects: [{rect, rgb (sRGB 0..1), luma}]}.
func _pixels(o: Dictionary) -> Dictionary:
	await RenderingServer.frame_post_draw
	var img := get_viewport().get_texture().get_image()
	if img == null or img.is_empty():
		return {"ok": false, "error": "city(pixels): the viewport gave no image (headless?)"}
	var out := []
	for q: Variant in o.get("rects", []):
		if not (q is Array) or (q as Array).size() != 4:
			return {"ok": false, "error": "city(pixels, {rects: [[x, y, w, h]]}): every rect is four pixel numbers"}
		var r := Rect2i(int(q[0]), int(q[1]), maxi(int(q[2]), 1), maxi(int(q[3]), 1)).intersection(Rect2i(0, 0, img.get_width(), img.get_height()))
		var sum := Vector3.ZERO
		for y in range(r.position.y, r.end.y):
			for x in range(r.position.x, r.end.x):
				var c := img.get_pixel(x, y)
				sum += Vector3(c.r, c.g, c.b)
		var n := maxf(float(r.get_area()), 1.0)
		var m := sum / n
		out.append({"rect": [r.position.x, r.position.y, r.size.x, r.size.y], "rgb": [snappedf(m.x, 0.0001), snappedf(m.y, 0.0001), snappedf(m.z, 0.0001)],
			"luma": snappedf(0.2126 * m.x + 0.7152 * m.y + 0.0722 * m.z, 0.0001)})
	return {"ok": true, "result": {"size": [img.get_width(), img.get_height()], "rects": out}}


## (P2-688) city('sky', {params: {name: value}}): sets uniforms of the drawn sky's material (sky_b.gdshader) for a
## calibration sweep in one game run, and reads back the horizon fog's (hf_*, horizon_fog). Debug only: the look's next
## relight sets its own uniforms again.
func _sky(o: Dictionary) -> Dictionary:
	var env: Environment = get_viewport().world_3d.environment if get_viewport().world_3d != null else null
	if env == null:
		var found := get_tree().root.find_children("*", "WorldEnvironment", true, false)
		env = (found[0] as WorldEnvironment).environment if not found.is_empty() else null
	if env == null or env.sky == null or not (env.sky.sky_material is ShaderMaterial):
		return {"ok": false, "error": "city(sky): no shader sky"}
	var sm := env.sky.sky_material as ShaderMaterial
	var params: Dictionary = o.get("params", {})
	for k: Variant in params:
		var v: Variant = params[k]
		sm.set_shader_parameter(str(k), Color(v[0], v[1], v[2]) if v is Array else v)
	var out := {}
	for k: String in ["horizon_fog", "hf_fog", "hf_aerial", "hf_sky_affect", "hf_scatter", "hf_aerial_k", "hf_top", "hf_gain", "hf_invert", "hf_from_deg", "hf_to_deg"]:
		var v: Variant = sm.get_shader_parameter(k)
		out[k] = [v.r, v.g, v.b] if v is Color else v
	return {"ok": true, "result": out}


func _mirror(city: Node) -> Dictionary:
	var scene := get_tree().current_scene
	var world := scene.get_node_or_null("World") if scene != null else null
	var out := {"nodes": 0, "instances": 0, "bodies": 0, "bad": []}
	if city != null:
		# the tile colliders are PhysicsServer3D bodies with no node (colliders.gd): read their transforms from the server
		for key: Vector2i in city.core.tiles:
			var parts: Variant = city.core.tiles[key].get("parts")
			if not (parts is Dictionary) or not (parts as Dictionary).has("colliders"):
				continue
			for body: RID in parts.colliders.get("bodies", []):
				out.bodies += 1
				var xf: Transform3D = PhysicsServer3D.body_get_state(body, PhysicsServer3D.BODY_STATE_TRANSFORM)
				if xf.basis.determinant() < 0.0 and (out.bad as Array).size() < 20:
					(out.bad as Array).append("collider body of tile %d_%d: mirrored basis" % [key.x, key.y])
	if world == null:
		out["error"] = "no World node in the scene"
		return out
	var stack: Array[Node] = [world]
	while not stack.is_empty():
		var n: Node = stack.pop_back()
		for c in n.get_children():
			stack.append(c)
		var n3 := n as Node3D
		if n3 == null:
			continue
		out.nodes += 1
		var s := n3.scale
		var why := ""
		if s.x < 0.0 or s.y < 0.0 or s.z < 0.0:
			why = "negative scale %s" % s
		elif n3.transform.basis.determinant() < 0.0:
			why = "mirrored local basis"
		elif n3.is_inside_tree() and n3.global_transform.basis.determinant() < 0.0:
			why = "mirrored global basis"
		var mmi := n3 as MultiMeshInstance3D
		if why == "" and mmi != null and mmi.multimesh != null and mmi.multimesh.transform_format == MultiMesh.TRANSFORM_3D:
			var mm := mmi.multimesh
			var count := mm.visible_instance_count if mm.visible_instance_count >= 0 else mm.instance_count
			for i in count:
				out.instances += 1
				if mm.get_instance_transform(i).basis.determinant() < 0.0:
					why = "MultiMesh instance %d mirrored" % i
					break
		if why != "" and (out.bad as Array).size() < 20:
			(out.bad as Array).append("%s: %s" % [world.get_path_to(n3), why])
		elif why != "":
			out["more"] = int(out.get("more", 0)) + 1
	return out


## The material audit of the current view (P2-083, material_probe.gd); {detail: 0|1} first sets the library surfaces'
## A/B (0 draws the plain tone each replaced).
func _materials(o: Dictionary) -> Dictionary:
	if o.has("detail"):
		load("res://render/materials/material_library.gd").set_detail(float(o.detail))
		if o.get("only", "") == "detail":
			return {"ok": true, "result": {"detail": float(o.detail)}}
	var mp := get_node_or_null("MaterialProbe")
	if mp == null:
		mp = load("res://debug/material_probe.gd").new()
		mp.name = "MaterialProbe"
		add_child(mp)
	return await mp.run(o)
