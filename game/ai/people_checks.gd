## The numbers of the people system for the harness and the dashboard (P2-162; docs/GAME_HOOKS.md `people`):
## info (who is alive and where), in_view (the counting rule of GOLDEN_STREET.md section 6 row 10: inside the
## camera's frustum, within 80 m, with a clear ray to the head) and check (nobody in a live lane, inside geometry,
## off the ground or inside another person). Static functions over game/ai/people.gd; read only.
extends RefCounted

const Scan := preload("res://ai/people_scan.gd")
const Spots := preload("res://ai/people_spots.gd")
const Looks := preload("res://characters/crowd/crowd_looks.gd")
## Two people with the same look in the same colours this close are clones side by side (m); the picker keeps them
## 8 m apart.
const NEIGHBOUR_M := 3.0
const CLONE_M := 8.0
## Centre to centre under this is two people inside each other (m).
const OVERLAP_M := 0.35


static func _head(p: Dictionary) -> Vector3:
	var h := float(p.height) * (0.93 if not str(p.pose) in ["sit", "squat"] else 0.62)
	return (p.pos as Vector3) + Vector3(0.0, h, 0.0)


static func info(pp: Node, list := false) -> Dictionary:
	var hour: float = DayClock.hour
	var out := {"zone": pp.zone_id, "state": pp.state, "ready": pp.awake, "hour": hour, "light": Spots.light_name(hour), "error": pp.error,
		"alive": pp.people.size(), "walking": 0, "standing": 0, "sitting": 0, "waiting": 0, "corridor": 0, "sellers": 0, "corridorSellers": 0,
		"byPose": {}, "byStand": {}, "byPath": {}, "sex": {"m": 0, "f": 0}, "age": {}, "looks": {}, "standIns": true, "byKind": {}, "byOutfit": {}}
	if bool(pp.ring.on):
		out["ring"] = preload("res://ai/people_ring_run.gd").numbers(pp)
	if pp.bodies == null:
		return out
	var keys := {}
	for id: int in pp.people:
		var p: Dictionary = pp.people[id]
		var pose := str(p.pose)
		out.byPose[pose] = int(out.byPose.get(pose, 0)) + 1
		if str(p.kind) == "walk":
			out.walking += 1
			var path := str(pp.path_defs[int(p.home)].def.id)
			out.byPath[path] = int(out.byPath.get(path, 0)) + 1
			if str(p.clip) != str(p.walk_clip):
				out.waiting += 1
		else:
			if pose in ["sit", "squat"]:
				out.sitting += 1
			else:
				out.standing += 1
			var stand := str(pp.stands[int(p.stand)].def.id)
			out.byStand[stand] = int(out.byStand.get(stand, 0)) + 1
		out.sex[str(p.sex)] = int(out.sex.get(str(p.sex), 0)) + 1
		out.age[str(p.age)] = int(out.age.get(str(p.age), 0)) + 1
		out.looks[str(p.look)] = int(out.looks.get(str(p.look), 0)) + 1
		var kind := body_kind(pp, str(p.body))
		out.byKind[kind] = int(out.byKind.get(kind, 0)) + 1
		# P2-712 run 3: the outfit each person wears (the dressed row's suffix, mh_<body>_<outfit>)
		var row := str(p.body)
		var outfit := row.substr(row.rfind("_") + 1) if row.begins_with("mh_") else "standIn"
		out.byOutfit[outfit] = int(out.byOutfit.get(outfit, 0)) + 1
		keys[str(p.key)] = true
		var at: Vector3 = p.pos
		var sells := is_seller(pp, p)
		if sells:
			out.sellers += 1
		if pp._corridor.size() >= 3 and Geometry2D.is_point_in_polygon(Vector2(at.x, at.z), pp._corridor):
			out.corridor += 1
			if sells:
				out.corridorSellers += 1
	out["distinct"] = keys.size()
	out["clones"] = clones(pp)
	out["want"] = wants(pp, hour)
	out["skipped"] = pp.skipped
	out["wakeMs"] = pp.wake
	out["bodies"] = pp.bodies.info()
	out["animals"] = pp.animals.info() if pp.animals != null else {}
	var us: PackedInt32Array = pp.tick_us
	if not us.is_empty():
		var sorted := us.duplicate()
		sorted.sort()
		var sum := 0
		for v in us:
			sum += v
		out["tickUs"] = {"avg": sum / us.size(), "p95": sorted[mini(sorted.size() - 1, int(sorted.size() * 0.95))], "max": sorted[sorted.size() - 1], "ticks": us.size(),
			"walkAvg": pp.walk_us / maxi(1, int(pp.walk.ticks))}
	if list:
		var rows := []
		var styles: Array = Looks.hair_data().get("styles", [])
		for id: int in pp.people:
			var p: Dictionary = pp.people[id]
			var at: Vector3 = p.pos
			rows.append({"id": id, "kind": p.kind, "pose": p.pose, "clip": p.clip, "look": p.look, "body": p.body, "key": p.key, "sex": p.sex, "age": p.age, "hair": int(p.get("hair", -1)), "hairReads": _reads(styles, int(p.get("hair", -1))),
				"pos": [snappedf(at.x, 0.01), snappedf(at.y, 0.01), snappedf(at.z, 0.01)], "height": snappedf(float(p.height), 0.01),
				"where": str(pp.stands[int(p.stand)].def.id) if str(p.kind) == "stand" else str(pp.path_defs[int(p.home)].def.id),
				"heading": snappedf(float(p.get("heading", 0.0)) if str(p.kind) == "stand" else float(pp.walk.w_head[int(p.walker)]), 0.001),
				"headYaw": snappedf(float(p.get("gz", 0.0)), 0.001), "gazeAt": str(p.get("gk", ""))})
		out["people"] = rows
	return out


## (P2-787) The sex hair.json style `i` reads as (its `reads`, else its sex), "" for no style.
static func _reads(styles: Array, i: int) -> String:
	if i < 0 or i >= styles.size():
		return ""
	var st: Dictionary = styles[i]
	return str(st.get("reads", st.get("sex", "")))


## What each stand and path wants at `hour`: {stands: n, walkers: n, total}.
## (P2-709) What a person's body is: "standIn" (a stand-in mannequin, man_a or woman_a), "grey" (a plain MakeHuman row,
## no outfit), "gap" (a dressed row wearing a v1 look v2 cannot dress yet) or "dressed".
static func body_kind(pp: Node, body: String) -> String:
	var b: Dictionary = (pp.bodies.bodies as Dictionary).get(body, {})
	if bool(b.get("stand_in", false)):
		return "standIn"
	if body.begins_with("mh_") and not RegEx.create_from_string("_o\\d+[mf]$").search(body):
		return "grey"
	return "dressed"


static func wants(pp: Node, hour: float) -> Dictionary:
	var st := 0
	for s: Dictionary in pp.stands:
		st += mini(Spots.want(s.def, float(s.night), hour), (s.slots as Array).size())
	var wk := 0
	for pd: Dictionary in pp.path_defs:
		wk += Spots.want(pd.def, float(pp.zone.get("night_share", 0.1)), hour)
	return {"stands": st, "walkers": wk, "total": st + wk}


## Pairs of people who look alike (the same look in the same colours): side by side (within NEIGHBOUR_M) and
## within CLONE_M. Both should be 0.
static func clones(pp: Node) -> Dictionary:
	var by := {}
	for id: int in pp.people:
		var k := str(pp.people[id].key)
		if not by.has(k):
			by[k] = []
		(by[k] as Array).append(pp.people[id].pos)
	var near := 0
	var within := 0
	for k: String in by:
		var list: Array = by[k]
		for i in list.size():
			for j in range(i + 1, list.size()):
				var d := (list[i] as Vector3).distance_to(list[j])
				if d < NEIGHBOUR_M:
					near += 1
				if d < CLONE_M:
					within += 1
	return {"sideBySide": near, "within8m": within}


## What a ray hit, for the reports: "dress:<kind>" for a street prop, else the collider's node name (or "body").
static func _what(pp: Node, hit: Dictionary) -> String:
	var dressing: RefCounted = pp.city.get("dressing") if pp.city != null else null
	if dressing != null:
		var k: String = dressing.kind_at(hit.get("rid", RID()), int(hit.get("shape", -1)))
		if k != "":
			return "dress:" + k
	var c: Variant = hit.get("collider")
	return str((c as Node).name) if c is Node else "body"


## (P2-768) What one person the camera sees wears and how it is drawn, for the crowd at street distance
## (harness/verify/scripts/crowd_distance.js): distance to the eye, detail level (0 near, 1 mid, 2 far, -1 hidden),
## the dressed row and outfit, the hair style (hair.json index, -1 none) and whether the level draws hair cards (the far
## level paints the scalp in the hair colour instead), the body kind (dressed, grey, standIn) and the look key
## (look/top/bottom colours, sRGB hex), position.
static func _look_row(pp: Node, id: int, p: Dictionary, from: Vector3, kind: String, outfit: String) -> Dictionary:
	var at: Vector3 = p.pos
	var lv := -1
	var cards := false
	var b: Dictionary = (pp.bodies.bodies as Dictionary).get(str(p.body), {})
	if id < (pp.bodies._level as PackedInt32Array).size():
		lv = pp.bodies._level[id]
	if lv >= 0 and not b.is_empty() and lv < (b.levels as Array).size():
		cards = ((b.levels[lv].mm as MultiMesh).mesh as Mesh).get_surface_count() > 1
	var parts := str(p.key).split("/")
	return {"id": id, "d": snappedf(at.distance_to(from), 0.01), "level": lv, "row": str(p.body), "outfit": outfit, "kind": kind,
		"hair": int(p.get("hair", -1)), "cards": cards, "look": str(p.look), "key": str(p.key), "sex": str(p.sex), "age": str(p.age),
		"top": parts[1] if parts.size() > 2 else "", "bottom": parts[2] if parts.size() > 2 else "", "walk": str(p.kind) == "walk",
		"pos": [snappedf(at.x, 0.01), snappedf(at.y, 0.01), snappedf(at.z, 0.01)]}


## (P2-792) True for a stall's seller (people_layout.gd _stall: a stand of one with the id stall_<n>), one per open stall
## of the street dressing: the stall market's own people, counted apart from the street's crowd in the view ranges.
static func is_seller(pp: Node, p: Dictionary) -> bool:
	return str(p.kind) == "stand" and str(pp.stands[int(p.stand)].def.id).begins_with("stall_")


## People the camera sees by the counting rule: {count, sellers, walking, standing, sitting, reach, byStand, byPath, camera}.
## `sellers` (P2-792): of `count`, the stall sellers (is_seller), which the view ranges count apart from the crowd.
## `looks` (P2-768): also `looks`, a _look_row for each person counted.
static func in_view(pp: Node, reach := 80.0, list := false, looks := false) -> Dictionary:
	var out := {"count": 0, "sellers": 0, "walking": 0, "standing": 0, "sitting": 0, "reach": reach, "hidden": 0, "hiddenBy": {}, "hiddenAt": [], "far": 0, "byStand": {}, "byPath": {},
		"light": Spots.light_name(DayClock.hour), "alive": pp.people.size(), "byKind": {}, "byOutfit": {}, "gap": 0, "looks": []}
	var cam: Camera3D = pp.get_viewport().get_camera_3d()
	if cam == null or pp.bodies == null:
		return out
	var from: Vector3 = cam.global_position
	out["camera"] = [snappedf(from.x, 0.1), snappedf(from.y, 0.1), snappedf(from.z, 0.1)]
	var space: PhysicsDirectSpaceState3D = pp.get_world_3d().direct_space_state
	# the street props the eye sees through (a stall's open frame) hide nobody (P2-299)
	var dressing: RefCounted = pp.city.get("dressing") if pp.city != null else null
	var skip: Array[RID] = []
	if dressing != null:
		skip = dressing.sight_skip_rids()
	for id: int in pp.people:
		var p: Dictionary = pp.people[id]
		var head := _head(p)
		if not cam.is_position_in_frustum(head):
			continue
		if head.distance_to(from) > reach:
			out.far += 1
			continue
		var sight := PhysicsRayQueryParameters3D.create(from, head, 1)
		sight.exclude = skip
		var hit: Dictionary = space.intersect_ray(sight)
		if not hit.is_empty() and (hit.position as Vector3).distance_to(head) > 0.3:
			out.hidden += 1
			var by := _what(pp, hit)
			out.hiddenBy[by] = int(out.hiddenBy.get(by, 0)) + 1
			if list:
				var hp: Vector3 = hit.position
				out.hiddenAt.append({"id": id, "by": by, "head": [snappedf(head.x, 0.01), snappedf(head.y, 0.01), snappedf(head.z, 0.01)],
					"hit": [snappedf(hp.x, 0.01), snappedf(hp.y, 0.01), snappedf(hp.z, 0.01)]})
			continue
		out.count += 1
		if is_seller(pp, p):
			out.sellers += 1
		var kind := body_kind(pp, str(p.body))
		out.byKind[kind] = int(out.byKind.get(kind, 0)) + 1
		# P2-712 run 3: the outfit each person in view wears (the dressed row's suffix, mh_<body>_<outfit>)
		var row := str(p.body)
		var outfit := row.substr(row.rfind("_") + 1) if row.begins_with("mh_") else "standIn"
		out.byOutfit[outfit] = int(out.byOutfit.get(outfit, 0)) + 1
		if bool(p.get("gap", false)):
			out.gap += 1
		if looks:
			out.looks.append(_look_row(pp, id, p, from, kind, outfit))
		if str(p.kind) == "walk":
			out.walking += 1
			var path := str(pp.path_defs[int(p.home)].def.id)
			out.byPath[path] = int(out.byPath.get(path, 0)) + 1
		else:
			if str(p.pose) in ["sit", "squat"]:
				out.sitting += 1
			else:
				out.standing += 1
			var stand := str(pp.stands[int(p.stand)].def.id)
			out.byStand[stand] = int(out.byStand.get(stand, 0)) + 1
	return out


## Where nobody may be: {people, inLane, inGeometry, offGround, overlaps, bad: [first 12: {id, kind, pose, why, pos}]}.
## offMax: the most any person who walks or stands is off the ground under it (m), offMaxAt: who and where (P2-659).
## A sitting person rests on its seat, so only its lane is checked.
static func check(pp: Node) -> Dictionary:
	var out := {"people": pp.people.size(), "inLane": 0, "inGeometry": 0, "offGround": 0, "overlaps": 0, "bad": [], "closest": -1.0, "offMax": 0.0, "offMaxAt": {}}
	if pp.bodies == null or pp.city == null:
		return out
	var space: PhysicsDirectSpaceState3D = pp.get_world_3d().direct_space_state
	var ids: Array = pp.people.keys()
	var closest := INF
	for a in ids.size():
		var p: Dictionary = pp.people[ids[a]]
		var at: Vector3 = p.pos
		var why := ""
		var lane: String = pp.scan.lane_near(at.x, at.y, at.z, 0.0)
		if lane != "":
			out.inLane += 1
			why = "lane " + lane
		elif str(p.pose) != "sit":
			var pr: Dictionary = pp.scan.probe(space, null, at.x, at.z, at.y)
			if str(pr.why) != "no ground" and str(pr.why) != "step" and absf(float(pr.y) - at.y) > float(out.offMax):
				out.offMax = snappedf(absf(float(pr.y) - at.y), 0.001)
				out.offMaxAt = {"id": ids[a], "kind": p.kind, "off": snappedf(at.y - float(pr.y), 0.001), "pos": [snappedf(at.x, 0.01), snappedf(at.y, 0.01), snappedf(at.z, 0.01)],
					"where": str(pp.stands[int(p.stand)].def.id) if str(p.kind) == "stand" else str(pp.path_defs[int(p.home)].def.id)}
				if str(p.kind) == "walk":
					var ww := int(p.walker)
					var wk2: RefCounted = pp.walk
					out.offMaxAt["s"] = snappedf(wk2.w_s[ww], 0.01)
					out.offMaxAt["lat"] = snappedf(wk2.w_lat[ww], 0.01)
					out.offMaxAt["lagM"] = snappedf((wk2.w_true[ww] as Vector3).distance_to(wk2.w_pos[ww]), 0.01)
					out.offMaxAt["cells"] = wk2.ground_cells(wk2.w_path[ww], wk2.w_s[ww], wk2.w_lat[ww])
			if not pr.ok:
				out.inGeometry += 1
				why = str(pr.why)
			elif absf(float(pr.y) - at.y) > 0.12:
				out.offGround += 1
				why = "off the ground by %.2f m" % (at.y - float(pr.y))
		if why != "" and (out.bad as Array).size() < 12:
			var row := {"id": ids[a], "kind": p.kind, "pose": p.pose, "why": why, "pos": [snappedf(at.x, 0.01), snappedf(at.y, 0.01), snappedf(at.z, 0.01)],
				"where": str(pp.stands[int(p.stand)].def.id) if str(p.kind) == "stand" else str(pp.path_defs[int(p.home)].def.id)}
			if str(p.kind) == "walk":
				# a walker: where its path's frame has it, how far the drawn point is from there, and its cell
				var w := int(p.walker)
				var wk: RefCounted = pp.walk
				row["path"] = str(wk.paths[wk.w_path[w]].id)
				row["s"] = snappedf(wk.w_s[w], 0.01)
				row["lat"] = snappedf(wk.w_lat[w], 0.01)
				row["lagM"] = snappedf((wk.w_true[w] as Vector3).distance_to(wk.w_pos[w]), 0.01)
				row["cellFree"] = wk.is_free(wk.w_path[w], wk.w_s[w], wk.w_lat[w])
				row["v"] = snappedf(wk.w_v[w], 0.01)
				# the walk grid's own question again, at the cell's middle: "free" then and taken now means the world
				# changed after the zone woke
				var pi := int(wk.w_path[w])
				var k := int(wk.cell(pi, wk.w_s[w], wk.w_lat[w]))
				var nl := int(wk.paths[pi].nl)
				var mid: Vector3 = wk.point(pi, minf(float(k / nl) * 0.5, float(wk.paths[pi].len)), wk.lat_of(pi, k % nl))
				var again: Dictionary = pp.scan.probe(space, pp.city.lanes, mid.x, mid.z, mid.y, 0.25, pp.GRID_ROOM)
				row["cell"] = {"mid": [snappedf(mid.x, 0.01), snappedf(mid.y, 0.01), snappedf(mid.z, 0.01)], "again": again}
			(out.bad as Array).append(row)
		for b in range(a + 1, ids.size()):
			var q: Vector3 = pp.people[ids[b]].pos
			var d := Vector2(at.x - q.x, at.z - q.z).length()
			closest = minf(closest, d)
			if d < OVERLAP_M:
				out.overlaps += 1
				if (out.bad as Array).size() < 12:
					(out.bad as Array).append({"id": ids[a], "with": ids[b], "why": "overlap %.2f m" % d, "kind": p.kind, "pose": p.pose, "other": pp.people[ids[b]].kind,
						"pos": [snappedf(at.x, 0.01), snappedf(at.y, 0.01), snappedf(at.z, 0.01)]})
	out.closest = snappedf(closest, 0.01) if closest < INF else -1.0
	return out
