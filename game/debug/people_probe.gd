## The debug hooks people(cmd, opts) and audio(cmd, opts) of docs/GAME_HOOKS.md (P2-162). They read the people system
## (game/ai/people.gd) and the ambient sound (game/audio/ambience.gd) of the streamed city, and can put a still sheet
## of crowd people into any scene for look checks; they never move the player. A child of the debug server, made on
## first use.
##   people info | view {reach} | check | sheet {at, n, cols, spacing, clips, sex, tags, looks, seed, heading, clear, restPoints (P2-762), sway (P2-715),
##          body, phase, stools, plain, skin, turns} (P2-704: skin [[tone, age, tan, blush], ...] per person, turns [deg] per person; P2-701: one body for all, a fixed clip phase 0..1, a stool under each sitter,
##          that body in plain mid grey; P2-727: an empty clip id leaves its slot empty)
##          | survey {rect: [x0, z0, x1, z1], step} | lineup {at, bodies, spacing, count, dir, clear, solo, view} (P2-700, mh_lineup.gd)
##   audio  info | events {reset}
extends Node

const CrowdBodies := preload("res://characters/crowd/crowd_bodies.gd")
const Looks := preload("res://characters/crowd/crowd_looks.gd")
const Scan := preload("res://ai/people_scan.gd")
const DrawnSurface := preload("res://debug/drawn_surface.gd")
const Walk := preload("res://ai/people_walk.gd")
const Lineup := preload("res://debug/mh_lineup.gd")
const SkinProbe := preload("res://debug/people_skin_probe.gd")
const Measure := preload("res://characters/crowd/crowd_measure.gd")
const Spots := preload("res://ai/people_spots.gd")
## Survey letters of the drawn ground by tile material; anything else is '.'.
const SURVEY_MATS := {"footpath": "f", "road": "r", "kerb": "k", "ground": "g", "plot": "p", "chowk": "c", "forecourt": "o", "walkway": "a", "pad": "d", "building": "B", "median": "m"}

var _sheet: Node3D = null
var _lineup: Node3D = null


func hook(method: String, a: Array) -> Dictionary:
	var cmd := str(a[0]) if a.size() > 0 else "info"
	var o: Dictionary = a[1] if a.size() > 1 and a[1] is Dictionary else {}
	if method == "people" and cmd == "sheet":
		return {"ok": true, "result": _make_sheet(o)}
	if method == "people" and cmd == "lineup":
		return _make_lineup(o)
	var city := get_tree().get_first_node_in_group("world_stream")
	if city == null or not city.booted:
		return {"ok": false, "error": "%s: no streamed city ready in this scene" % method}
	if method == "audio":
		var amb: Node = city.get_node_or_null("Ambience")
		if amb == null:
			return {"ok": false, "error": "audio: this city has no ambience node"}
		match cmd:
			"info":
				return {"ok": true, "result": amb.info()}
			"events":
				if bool(o.get("reset", false)):
					amb.restart_counting()
				return {"ok": true, "result": amb.events_info()}
		return {"ok": false, "error": "audio(cmd): unknown cmd %s (info, events)" % cmd}
	if method == "people" and cmd == "survey":
		return {"ok": true, "result": _survey(city, o)}
	if method == "people" and cmd == "probe":
		return {"ok": true, "result": _probe_at(city, o)}
	var people: Node = city.get_node_or_null("People")
	if people == null:
		return {"ok": false, "error": "people: this city has no people node"}
	match cmd:
		"info":
			return {"ok": true, "result": people.info(bool(o.get("list", false)))}
		"view":
			return {"ok": true, "result": people.in_view(float(o.get("reach", 80.0)), bool(o.get("list", false)), bool(o.get("looks", false)))}
		"check":
			return {"ok": true, "result": people.check()}
		"grid":
			return {"ok": true, "result": _grid(people, o)}
		"life":
			# P2-730: the playback life (game/ai/people_life_run.gd numbers)
			people.sync_positions()
			return {"ok": true, "result": people.life.numbers(people, bool(o.get("gaze", false)), people._focus())}
	return {"ok": false, "error": "people(cmd): unknown cmd %s (info, view, check, grid, life, sheet, survey, probe)" % cmd}


## (P2-671) The walk grid against the world: `{path: id, s: [s0, s1], lat, ds}` answers one path's cells there
## (ground_cells rows) and, every ds metres along `lat`, the height a walker stands at (people_paths.gd height_at) beside
## the ground a ray from above finds, and the most they differ. `{path: "*", ds, lanes}` sweeps every path of the zone
## on `lanes` lines across each strip (default 2 nl - 1: every grid line and the middles between) and answers the worst
## of each path {path: {worst, at: [s, lat, x, z, height, ground]}} and of all, over the free cells (where walkers walk).
func _grid(people: Node, o: Dictionary) -> Dictionary:
	var walk: RefCounted = people.walk
	var space: PhysicsDirectSpaceState3D = people.get_world_3d().direct_space_state
	var ds := maxf(0.01, float(o.get("ds", 0.05)))
	if str(o.get("path", "")) == "*":
		var out := {}
		var all := 0.0
		var lines := 0
		for pi in walk.paths.size():
			var nl := int(walk.paths[pi].nl)
			var n := maxi(1, int(o.get("lanes", 2 * nl - 1)))
			var edge := float(nl - 1) * 0.5 * Walk.GRID_L
			var row := {"worst": 0.0, "at": []}
			for q in n:
				var lat := lerpf(-edge, edge, float(q) / float(n - 1)) if n > 1 else 0.0
				var r := _sweep(people, space, pi, 0.0, float(walk.paths[pi].len), lat, ds, false, true)
				lines += 1
				if float(r.worst) > float(row.worst):
					row = {"worst": r.worst, "at": r.at}
			out[str(walk.paths[pi].id)] = row
			all = maxf(all, float(row.worst))
		return {"paths": out, "worst": snappedf(all, 0.001), "lines": lines}
	var pi := -1
	for i in walk.paths.size():
		if str(walk.paths[i].id) == str(o.get("path", "")):
			pi = i
	if pi < 0:
		return {"error": "grid: no path %s" % str(o.get("path", ""))}
	var span: Array = o.get("s", [0.0, float(walk.paths[pi].len)])
	var lat := float(o.get("lat", 0.0))
	var rows := []
	var s := float(span[0])
	while s <= float(span[1]) + 1e-4:
		rows.append([snappedf(s, 0.01), walk.ground_cells(pi, s, lat)])
		s += Walk.GRID_S
	var out := _sweep(people, space, pi, float(span[0]), float(span[1]), lat, ds, true)
	out["path"] = pi
	out["nl"] = walk.paths[pi].nl
	out["len"] = walk.paths[pi].len
	out["rows"] = rows
	return out


## Along one line of a path: the walker's height against the ray's ground every ds metres {worst, at, samples}.
## `uneven`: only where the four cells round the point differ in height or carry a step edge (the grid is exact on
## level ground; a sweep of every path at every point is too many rays for one call).
func _sweep(people: Node, space: PhysicsDirectSpaceState3D, pi: int, s0: float, s1: float, lat: float, ds: float, keep: bool, uneven := false) -> Dictionary:
	var walk: RefCounted = people.walk
	var samples := []
	var worst := 0.0
	var at_worst := []
	var s := s0
	while s <= s1 + 1e-4:
		if uneven and (not _uneven(walk.ground_cells(pi, s, lat)) or int((walk.paths[pi].free as PackedByteArray)[walk.cell(pi, s, lat)]) == 0):
			# level ground, or a taken cell no walker stands in (a plinth, a bollard)
			s += ds
			continue
		var at: Vector3 = walk.point(pi, s, lat)
		var gy: float = walk.height_at(pi, s, lat, at.x, at.z)
		var ry: float = people.scan.ground(space, at.x, at.z, gy + 0.6, gy - 0.6)
		if not is_nan(ry) and absf(gy - ry) > worst:
			worst = absf(gy - ry)
			at_worst = [snappedf(s, 0.01), snappedf(lat, 0.01), snappedf(at.x, 0.01), snappedf(at.z, 0.01), snappedf(gy, 0.001), snappedf(ry, 0.001)]
		if keep:
			samples.append([snappedf(s, 0.01), snappedf(at.x, 0.01), snappedf(at.z, 0.01), snappedf(gy, 0.001), snappedf(ry, 0.001) if not is_nan(ry) else null])
		s += ds
	return {"worst": snappedf(worst, 0.001), "at": at_worst, "samples": samples}


static func _uneven(cells: Array) -> bool:
	var lo := INF
	var hi := -INF
	for c: Array in cells:
		lo = minf(lo, float(c[1]))
		hi = maxf(hi, float(c[1]))
		if float(c[4]) != -1.0 or float(c[5]) != -1.0:
			return true
	return hi - lo > 0.02


## A still sheet of people (a look check, the reality shots): a grid of `n` people from `at`, each on the next clip
## of `clips` and a look drawn for it. {people: [{id, body, look, key, clip, pos, height}], info} or {cleared}.
func _make_sheet(o: Dictionary) -> Dictionary:
	# (P2-738) `layers` with `keep` true: the skin layers of the sheet as it stands switched off or on, nothing rebuilt
	# (the cost probe alternates on and off on one unchanged scene)
	if bool(o.get("keep", false)) and o.has("layers") and _sheet != null and is_instance_valid(_sheet):
		var kept := _sheet as CrowdBodies
		for b: String in kept.body_ids:
			kept.set_param(b, "skin_layers", float(o.layers))
		return {"layers": float(o.layers), "kept": true}
	if _sheet != null and is_instance_valid(_sheet):
		SimClock.sim_tick.disconnect(_tick_sheet)
		_sheet.get_parent().remove_child(_sheet)
		_sheet.free()
	_sheet = null
	if bool(o.get("clear", false)):
		return {"cleared": true}
	var scene := get_tree().current_scene
	var at := Vector3.ZERO
	var v: Variant = o.get("at")
	if v is Array and (v as Array).size() == 3:
		at = Vector3(float(v[0]), float(v[1]), float(v[2]))
	var n := clampi(int(o.get("n", 12)), 1, 200)
	var cols := maxi(1, int(o.get("cols", 6)))
	var spacing := float(o.get("spacing", 1.0))
	var heading := deg_to_rad(float(o.get("heading", 180.0)))
	var bodies := CrowdBodies.new()
	bodies.name = "PeopleSheet"
	bodies.all_bodies = true
	# (P2-737) the dressed outfit rows load only when the sheet names them
	bodies.wanted = (o.get("bodies", []) as Array) + [str(o.get("body", ""))]
	scene.add_child(bodies)
	if not bodies.setup(n, AABB(at - Vector3(200, 20, 200), Vector3(400, 60, 400))):
		var err: String = bodies.error
		scene.remove_child(bodies)
		bodies.free()
		return {"error": err}
	_sheet = bodies
	if bool(o.get("plain", false)) and str(o.get("body", "")) != "":
		bodies.plain_grey(str(o.body))
	# (P2-702) `bodies` [ids]: person i is bodies[i % size] (a lineup of several MakeHuman bodies), each plain grey
	# with `plain`; `rest` true: each person stands at its body's own rest height and build 1 (not a look's)
	var body_list: Array = o.get("bodies", [])
	for b in body_list:
		if not bodies.bodies.has(str(b)):
			return {"error": "sheet: no built body %s" % b}
		if bool(o.get("plain", false)):
			bodies.plain_grey(str(b))
	var data := Looks.data()
	var rng := RandomNumberGenerator.new()
	rng.seed = int(o.get("seed", 7))
	var sexes: Array = ["m", "f"] if str(o.get("sex", "any")) == "any" else [str(o.sex)]
	var clips: Array = o.get("clips", ["idle_a"])
	var tags: Array = o.get("tags", [])
	var want: Array = o.get("looks", [])
	var out := []
	for i in n:
		# (P2-727) an empty clip id leaves its slot empty (a library with no clip for the action)
		if str(clips[i % clips.size()]) == "":
			continue
		var sex := str(sexes[i % sexes.size()])
		var body: String = bodies.bodies_of(sex)[0] if bodies.bodies_of(sex).size() > 0 else ""
		# (P2-701) one body for the whole sheet (a MakeHuman body that the street does not draw yet)
		if str(o.get("body", "")) != "" or not body_list.is_empty():
			body = str(o.body) if body_list.is_empty() else str(body_list[i % body_list.size()])
			if not bodies.bodies.has(body):
				return {"error": "sheet: no built body %s" % body}
			sex = str(bodies.bodies[body].sex)
		if body == "":
			continue
		var list := Looks.choices(data, sex, tags)
		if not want.is_empty():
			list = list.filter(func(c: Array) -> bool: return want.has(str(c[0].id)))
			if list.is_empty():
				for l: Dictionary in data.looks:
					if want.has(str(l.id)) and str(l.sex) == sex:
						list.append([l, 1.0])
		if list.is_empty():
			continue
		var rnd := PackedFloat32Array()
		for k in 16:
			rnd.append(rng.randf())
		var p := Looks.draw(data, Looks.weighted(list, rng.randf()), rnd)
		# (P2-704) `skin` [[tone, age, tan, blush], ...]: person i's skin set by hand (age -1: the body's own)
		var skins: Array = o.get("skin", [])
		if not skins.is_empty() and skins[i % skins.size()] is Array:
			p.texels = Looks.with_skin(data, p.texels, skins[i % skins.size()])
		# (P2-705) `eyes` [index, ...]: person i's eye colour set by hand (looks.json eyeColours index)
		var eyes: Array = o.get("eyes", [])
		if not eyes.is_empty():
			p.texels = Looks.with_eyes(data, p.texels, int(eyes[i % eyes.size()]))
		# (P2-706) `hair` [style, ...] (hair.json index, -1 keeps the drawn one) and `hairCol` [index, ...] (looks.json
		# hairColours, -1 keeps it): person i's hair set by hand
		var hst: Array = o.get("hair", [])
		var hco: Array = o.get("hairCol", [])
		if not hst.is_empty() or not hco.is_empty():
			p.texels = Looks.with_hair(data, p.texels, int(hst[i % hst.size()]) if not hst.is_empty() else -1, int(hco[i % hco.size()]) if not hco.is_empty() else -1)
		var id: int = bodies.add(body, p.texels)
		var clip := str(clips[i % clips.size()])
		var k: Dictionary = bodies.clip(body, clip)
		# east of `at` along a row, the next row behind (north)
		var pos := at + Vector3(float(i % cols) * spacing, 0.0, -float(i / cols) * spacing * 1.6)
		var lift := -float(k.get("seat", 0.0)) if bool(o.get("seated", false)) else 0.0
		if bool(o.get("rest", false)):
			p.height = float(bodies.bodies[body].rest_height)
			p.build = 1.0
		# (P2-704) `turns` [deg, ...]: person i turned by that much from `heading` (a clip that turns the head)
		var turns: Array = o.get("turns", [])
		var hd := heading + (deg_to_rad(float(turns[i % turns.size()])) if not turns.is_empty() else 0.0)
		bodies.place(id, pos, hd, float(p.height), float(p.build), clip, lift)
		bodies.play(id, clip, 1.0, float(o.phase) if o.has("phase") else NAN)
		if bool(o.get("stools", false)) and str(k.get("kind", "")) == "sit" and float(k.get("seat", 0.0)) > 0.0:
			_stool(bodies, pos, float(k.seat) * float(p.height) / float(bodies.bodies[body].rest_height), heading)
		out.append({"id": id, "body": body, "look": p.look, "key": p.key, "age": p.age, "clip": clip, "pos": [pos.x, pos.y, pos.z], "height": snappedf(float(p.height), 0.01),
			"kind": str(k.get("kind", "")), "speed": float(k.get("speed", 0.0)), "slide": float(k.get("slide", 0.0)), "feet": k.get("feet", []),
			"seat": float(k.get("seat", 0.0)), "ground": float(k.get("ground", 0.0))})
		# (P2-715) `sway` true: the dupatta's sway at its hanging ends (its over slot's lowest 3 cm of rest points) over
		# one cycle of the person's clip at its own rate (crowd_measure.gd sway_range, the shader's CPU twin), in cm
		if bool(o.get("sway", false)):
			(out[out.size() - 1] as Dictionary)["sway"] = _sway(bodies, id)
		# (P2-762) `restPoints` [[[x, y, z], ...] per person]: those rest-space points where the person's pose draws them
		var rp: Array = o.get("restPoints", [])
		if not rp.is_empty():
			(out[out.size() - 1] as Dictionary)["points"] = SkinProbe.points(bodies, id, rp[i % rp.size()]).map(func(v: Vector3) -> Array: return [v.x, v.y, v.z])
	# (P2-704) `layers` 0 or 1: the skin layers off or on for every body of the sheet (the cost probe)
	if o.has("layers"):
		for b: String in bodies.body_ids:
			(bodies.bodies[b].material as ShaderMaterial).set_shader_parameter("skin_layers", float(o.layers))
	# (P2-804) the hour's light on the sheet's bodies as the street gives it (people.gd _step: the night cloth and rim
	# gains); with the crowd off nothing else sets it, and a night sheet drew its cloth at day brightness
	bodies.set_night(float(Spots.light_weights(DayClock.hour).night))
	var cam := get_viewport().get_camera_3d()
	bodies.relevel(cam.global_position if cam != null else at)
	bodies.flush_looks()
	SimClock.sim_tick.connect(_tick_sheet)
	# (P2-702) each body's height group and the Delhi height ranges (bodies.json `group`, `heights`)
	var bj: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://data/people/bodies.json"))
	var groups := {}
	var heights := {}
	if bj is Dictionary:
		heights = (bj as Dictionary).get("heights", {})
		for b: Dictionary in (bj as Dictionary).get("bodies", []):
			if b.has("group"):
				groups[str(b.id)] = str(b.group)
	return {"people": out, "info": bodies.info(), "groups": groups, "heights": heights}


## (P2-715) The dupatta's sway at its hanging ends for person `id` of the sheet: {ends, rate, minCm, maxCm} ({} when
## its body wears no over garment).
func _sway(bodies: Node, id: int) -> Dictionary:
	var body: String = bodies._body[id]
	var b: Dictionary = bodies.bodies[body]
	var mesh: Mesh = (b.levels[0].mm as MultiMesh).mesh
	var arr: Array = mesh.surface_get_arrays(0)
	var n: int = (arr[Mesh.ARRAY_VERTEX] as PackedVector3Array).size()
	var rest := SkinProbe._floats(arr[Mesh.ARRAY_CUSTOM0], n)
	var low := INF
	for i in n:
		if rest[i * 4 + 3] > 13.5 and rest[i * 4 + 3] < 14.5:
			low = minf(low, rest[i * 4 + 1])
	if low == INF:
		return {}
	var hb: Variant = (b.material as ShaderMaterial).get_shader_parameter("head_band")
	var h: float = (hb as Vector2).x / 0.815 if hb is Vector2 else 1.6
	var now: Color = bodies._now[id]
	var lo := INF
	var hi := 0.0
	var ends := 0
	for i in n:
		if rest[i * 4 + 3] > 13.5 and rest[i * 4 + 3] < 14.5 and rest[i * 4 + 1] < low + 0.03:
			var s := Measure.sway_range(Vector3(rest[i * 4], rest[i * 4 + 1], rest[i * 4 + 2]), h, now.b, 24)
			lo = minf(lo, s)
			hi = maxf(hi, s)
			ends += 1
	return {"ends": ends, "rate": snappedf(now.b, 0.001), "h": snappedf(h, 0.01), "minCm": snappedf(lo * 100.0, 0.1), "maxCm": snappedf(hi * 100.0, 0.1)}


## (P2-701) A plain stool under a sitter of the sheet: a 0.4 m box whose top is the clip's seat (`seat` m over the
## soles), under the hips (a little ahead of the model's origin; a person faces `heading`).
func _stool(parent: Node3D, feet: Vector3, seat: float, heading: float) -> void:
	var mesh := BoxMesh.new()
	mesh.size = Vector3(0.4, seat, 0.4)
	var m := StandardMaterial3D.new()
	m.albedo_color = Color(0.36, 0.3, 0.24)
	m.roughness = 0.9
	mesh.material = m
	var mi := MeshInstance3D.new()
	mi.mesh = mesh
	mi.name = "Stool"
	var back := -Vector3(sin(heading), 0.0, -cos(heading))
	mi.position = feet - back * 0.12 + Vector3(0.0, seat * 0.5, 0.0)
	mi.rotation.y = PI - heading
	parent.add_child(mi)


## (P2-700) The owner's raw MakeHuman bodies in a row beside 2 m poles (mh_lineup.gd); `clear` removes the row.
func _make_lineup(o: Dictionary) -> Dictionary:
	if o.has("solo"):
		if _lineup == null or not is_instance_valid(_lineup):
			return {"ok": false, "error": "people('lineup', {solo}): no lineup built"}
		return {"ok": true, "result": _lineup.solo(str(o.solo), str(o.get("view", "front")))}
	if _lineup != null and is_instance_valid(_lineup):
		_lineup.get_parent().remove_child(_lineup)
		_lineup.free()
	_lineup = null
	if bool(o.get("clear", false)):
		return {"ok": true, "result": {"cleared": true}}
	var row := Lineup.new()
	row.name = "MhLineup"
	get_tree().current_scene.add_child(row)
	var r: Dictionary = row.build(o)
	if r.has("error"):
		row.get_parent().remove_child(row)
		row.free()
		return {"ok": false, "error": str(r.error)}
	_lineup = row
	return {"ok": true, "result": r}


func _tick_sheet(dt: float) -> void:
	if _sheet == null or not is_instance_valid(_sheet):
		return
	var cam := get_viewport().get_camera_3d()
	_sheet.tick(dt, cam.global_position if cam != null else Vector3.ZERO)


## A plan of what a person may stand on (the tool the zone's paths are drawn from, and a check of them): one letter a
## cell of `step` metres over rect [x0, z0, x1, z1], rows north to south. '#' a collider, 'T' a placed thing or a tree,
## 'L' a live lane, 'w' a lane of a walking street, '?' no ground, else the drawn ground's material (SURVEY_MATS). `y`: a height near the ground.
func _survey(city: Node, o: Dictionary) -> Dictionary:
	var r: Array = o.get("rect", [])
	if r.size() != 4:
		return {"error": "survey: rect must be [x0, z0, x1, z1]"}
	var step := maxf(0.25, float(o.get("step", 0.5)))
	var scan := Scan.new()
	var rect := Rect2(Vector2(minf(r[0], r[2]), minf(r[1], r[3])), Vector2(absf(float(r[2]) - float(r[0])), absf(float(r[3]) - float(r[1]))))
	scan.load_things(city.index, city.index.layers, rect)
	scan.props = city.get("dressing")
	var drawn := DrawnSurface.new(city.index)
	var space: PhysicsDirectSpaceState3D = city.get_world_3d().direct_space_state
	var y0 := float(o.get("y", 216.5))
	var rows := PackedStringArray()
	var z := rect.position.y
	while z <= rect.end.y:
		var line := ""
		var x := rect.position.x
		while x <= rect.end.x:
			# the hint is the drawn ground here (the lowest drawn face that is not a building), so a slope is followed
			var hint := INF
			var mat := ""
			for h: Array in drawn.heights(x, z):
				if str(h[1]) != "building" and float(h[0]) < hint:
					hint = float(h[0])
					mat = str(h[1])
			var pr := scan.probe(space, city.lanes, x, z, hint if hint < INF else y0, 0.0)
			var ch := "."
			if pr.ok:
				ch = str(SURVEY_MATS.get(mat, "."))
				# a lane piece no car or auto may use (a walking street's rickshaw and cycle lanes)
				var any: Dictionary = city.lanes.closest(x, float(pr.y), z, 6.0, Callable(), 4.0)
				if not any.is_empty() and float(any.d) < float((city.lanes.pieces[any.id] as Dictionary).get("width", 3.3)) * 0.5:
					ch = "w"
			elif str(pr.why) == "no ground":
				ch = "?"
			elif str(pr.why) in ["collider", "step", "cover"]:
				ch = "#"
			elif str(pr.why).begins_with("lane"):
				ch = "L"
			else:
				ch = "T"
			line += ch
			x += step
		rows.append(line)
		z += step
	return {"rows": rows, "x0": rect.position.x, "z0": rect.position.y, "step": step, "things": {"boxes": scan.boxes, "walls": scan.walls, "circles": scan.circles}}


## One point of the survey in full: {ok, y, why, material, colliders: [names], heights: [[y, material]]}.
func _probe_at(city: Node, o: Dictionary) -> Dictionary:
	var at: Array = o.get("at", [0, 0])
	var x := float(at[0])
	var z := float(at[1])
	var scan := Scan.new()
	scan.load_things(city.index, city.index.layers, Rect2(x - 5.0, z - 5.0, 10.0, 10.0))
	scan.props = city.get("dressing")
	var space: PhysicsDirectSpaceState3D = city.get_world_3d().direct_space_state
	var out: Dictionary = scan.probe(space, city.lanes, x, z, float(o.get("y", 216.5)), 0.0)
	var drawn := DrawnSurface.new(city.index)
	out["heights"] = drawn.heights(x, z)
	var q := PhysicsShapeQueryParameters3D.new()
	var shape := CapsuleShape3D.new()
	shape.radius = Scan.BODY_R
	shape.height = Scan.BODY_H
	q.shape = shape
	q.collision_mask = 1
	q.transform = Transform3D(Basis.IDENTITY, Vector3(x, float(out.y) + Scan.BODY_LIFT + Scan.BODY_H * 0.5, z))
	var names := []
	for h: Dictionary in space.intersect_shape(q, 4):
		var c: Object = h.get("collider")
		names.append(str(c.get_path()) if c is Node else str(h.get("rid")))
	out["colliders"] = names
	# everything a ray straight down meets from 4 m over to 6 m under the hint, nearest first ([y, what])
	var column := []
	var skip: Array[RID] = []
	var y_from := float(o.get("y", 216.5))
	for i in 8:
		var cq := PhysicsRayQueryParameters3D.create(Vector3(x, y_from + 4.0, z), Vector3(x, y_from - 6.0, z), 1)
		cq.exclude = skip
		var ch := space.intersect_ray(cq)
		if ch.is_empty():
			break
		var c: Object = ch.get("collider")
		var by := "body"
		var dressing: RefCounted = city.get("dressing")
		if dressing != null and dressing.kind_at(ch.rid, int(ch.shape)) != "":
			by = "dress:" + dressing.kind_at(ch.rid, int(ch.shape))
		elif c is Node:
			by = str((c as Node).name)
		column.append([snappedf(float(ch.position.y), 0.001), by])
		skip.append(ch.rid)
	out["column"] = column
	# what stands round the point: rays 1.2 m out and back in, north, south, east and west, at knee and chest height
	if bool(o.get("rays", false)):
		var hits := []
		for h: float in [0.5, 1.1]:
			for d: Vector3 in [Vector3(0, 0, -1), Vector3(0, 0, 1), Vector3(1, 0, 0), Vector3(-1, 0, 0)]:
				var a := Vector3(x, float(out.y) + h, z)
				for pair: Array in [[a, a + d * 1.2, "out"], [a + d * 1.2, a, "in"]]:
					var r := space.intersect_ray(PhysicsRayQueryParameters3D.create(pair[0], pair[1], 1))
					if not r.is_empty():
						hits.append({"h": h, "dir": [d.x, d.z], "way": pair[2], "at": [snappedf(r.position.x, 0.01), snappedf(r.position.z, 0.01)], "n": [snappedf(r.normal.x, 0.01), snappedf(r.normal.y, 0.01), snappedf(r.normal.z, 0.01)]})
		out["rays"] = hits
	return out
