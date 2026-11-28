## Framing numbers of a camera pose (P2-489, harness/design/REELS.md "Shot rules"): the subject's screen box from its
## node bounds (landmark, building, vehicle, person), its height in percent of the frame and its margins, the horizon
## tilt, the moving agents in view, and whether ground beyond the streamed tiles or a blockout zone shows (rays across
## the frame). The reel scout (game/debug/reel_scout.gd, `reel.mjs scout`) prints them under every still; the cutscene
## check "every actor in frame" (P3-003) and the photo mode guides use the same box later.
## The maths (projection, box, tilt, frame rays, the edge verdict) is pure and tested by game/tests/test_cine_framing.gd;
## only node_bounds, find_subject, movers and world_rays read the scene.
## Projection follows Camera3D's default keep_aspect KEEP_HEIGHT: `fov` is the vertical field of view, in any shape.
extends RefCounted

const WorldFrame := preload("res://geo/world_frame.gd")


## The world box of every mesh under `root` (all levels of detail, shown or not): AABB() when it has none.
static func node_bounds(root: Node) -> AABB:
	var out := AABB()
	var first := true
	var stack: Array[Node] = [root]
	while not stack.is_empty():
		var n: Node = stack.pop_back()
		if n is MeshInstance3D or n is MultiMeshInstance3D:
			var gi := n as GeometryInstance3D
			var b := gi.global_transform * gi.get_aabb()
			if b.size.length() > 1e-4:
				out = b if first else out.merge(b)
				first = false
		for c in n.get_children():
			stack.append(c)
	return out


## The node a shot's `subject` {kind, id} names: the node whose name starts with id (landmarks are LM_<id>, a bare
## landmark id gets the prefix), nearest to `near`; null when none. Kinds landmark, building, vehicle and person.
static func find_subject(scene: Node, subject: Dictionary, near: Vector3) -> Node3D:
	var id := str(subject.get("id", ""))
	if id == "":
		return null
	var kind := str(subject.get("kind", "landmark"))
	var names: Array[String] = [id]
	if kind == "landmark" and not id.begins_with("LM_"):
		names.append("LM_%s" % id)
	var best: Node3D = null
	var best_d := INF
	for nm: String in names:
		for n: Node in scene.find_children(nm + "*", "Node3D", true, false):
			# the root of a family only (LM_india_gate, not each of its LM_india_gate_arch_l0 parts)
			if n.get_parent() != null and str(n.get_parent().name).begins_with(nm):
				continue
			var d := (n as Node3D).global_position.distance_to(near)
			if d < best_d:
				best_d = d
				best = n as Node3D
	return best


## The landmark root (LM_*) nearest to `near` within `reach` m: the default subject of a shot that names none.
static func nearest_landmark(landmarks: Node, near: Vector3, reach := 400.0) -> Node3D:
	if landmarks == null:
		return null
	var best: Node3D = null
	var best_d := reach
	for c in landmarks.get_children():
		if c is Node3D and str(c.name).begins_with("LM_"):
			var b := node_bounds(c)
			var at: Vector3 = b.get_center() if b.size.length() > 0.0 else (c as Node3D).global_position
			var d := Vector2(at.x - near.x, at.z - near.z).length()
			if d < best_d:
				best_d = d
				best = c as Node3D
	return best


## A world point in pixels of a `size` frame: Vector3(x, y, depth in metres); depth <= 0 is behind the camera.
static func project(cam: Transform3D, fov_deg: float, size: Vector2, p: Vector3) -> Vector3:
	var l := cam.affine_inverse() * p
	var depth := -l.z
	if depth <= 1e-4:
		return Vector3(0, 0, depth)
	var f := size.y * 0.5 / tan(deg_to_rad(fov_deg) * 0.5)
	return Vector3(size.x * 0.5 + f * l.x / depth, size.y * 0.5 - f * l.y / depth, depth)


## The world points of a subject's silhouette: the vertices of every mesh under `root` at its finest level (a mesh
## named *_l1 to *_l9 is a coarser level of a landmark and is left out), at most `cap` per mesh (even stride); a
## MultiMesh adds its box corners. Static: measure once per scout, project per key.
static func node_points(root: Node, cap := 6000) -> PackedVector3Array:
	var out := PackedVector3Array()
	var lod := RegEx.create_from_string("_l[1-9]$")
	var stack: Array[Node] = [root]
	while not stack.is_empty():
		var n: Node = stack.pop_back()
		for c in n.get_children():
			stack.append(c)
		if n is MeshInstance3D and (n as MeshInstance3D).mesh != null and lod.search(str(n.name)) == null:
			var mi := n as MeshInstance3D
			var faces := mi.mesh.get_faces()
			var step := maxi(1, int(ceil(faces.size() / float(cap))))
			var xf := mi.global_transform
			for i in range(0, faces.size(), step):
				out.append(xf * faces[i])
		elif n is MultiMeshInstance3D:
			var b := (n as GeometryInstance3D).global_transform * (n as GeometryInstance3D).get_aabb()
			for i in 8:
				out.append(b.get_endpoint(i))
	return out


## The screen box of a world box: its 8 corners, or a 5 x 5 x 5 lattice of its points when part of it is behind the
## camera. An axis-aligned box overstates a deep subject seen end on (its near face stands in front of the subject):
## pass the silhouette's points (node_points) to screen_box_points when the subject is a node.
static func screen_box(cam: Transform3D, fov_deg: float, size: Vector2, box: AABB) -> Dictionary:
	var pts := PackedVector3Array()
	var behind := false
	for i in 8:
		pts.append(box.get_endpoint(i))
		if project(cam, fov_deg, size, box.get_endpoint(i)).z <= 1e-4:
			behind = true
	if behind:
		pts = PackedVector3Array()
		for i in 5:
			for j in 5:
				for k in 5:
					pts.append(box.position + box.size * Vector3(i / 4.0, j / 4.0, k / 4.0))
	return screen_box_points(cam, fov_deg, size, pts, box.get_center())


## The screen box of world points (the points in front of the camera count): {inFrame, heightPct (the part inside
## the frame), fullHeightPct (uncut), widthPct, box [x0, y0, x1, y1] in percent of the frame (uncut), margins {left,
## right, top, bottom} in percent (negative: the frame cuts it), cut (an edge cuts it), behind (some points are behind
## the camera), distM (camera to `centre`)}.
static func screen_box_points(cam: Transform3D, fov_deg: float, size: Vector2, points: PackedVector3Array, centre: Vector3) -> Dictionary:
	var x0 := INF
	var y0 := INF
	var x1 := -INF
	var y1 := -INF
	var behind := false
	var seen := 0
	for w: Vector3 in points:
		var q := project(cam, fov_deg, size, w)
		if q.z <= 0.05:
			behind = true
			continue
		seen += 1
		x0 = minf(x0, q.x)
		y0 = minf(y0, q.y)
		x1 = maxf(x1, q.x)
		y1 = maxf(y1, q.y)
	var dist := cam.origin.distance_to(centre)
	if seen == 0:
		return {"inFrame": false, "heightPct": 0.0, "fullHeightPct": 0.0, "widthPct": 0.0, "box": [], "margins": {}, "cut": false, "behind": true, "distM": snappedf(dist, 0.1)}
	var vis_h := maxf(0.0, minf(y1, size.y) - maxf(y0, 0.0))
	var vis_w := maxf(0.0, minf(x1, size.x) - maxf(x0, 0.0))
	var in_frame := vis_h > 0.0 and vis_w > 0.0
	var m := {"left": _pct(x0, size.x), "right": _pct(size.x - x1, size.x), "top": _pct(y0, size.y), "bottom": _pct(size.y - y1, size.y)}
	var cut := in_frame and (x0 < 0.0 or y0 < 0.0 or x1 > size.x or y1 > size.y)
	return {"inFrame": in_frame, "heightPct": _pct(vis_h, size.y), "fullHeightPct": _pct(y1 - y0, size.y), "widthPct": _pct(vis_w, size.x),
		"box": [_pct(x0, size.x), _pct(y0, size.y), _pct(x1, size.x), _pct(y1, size.y)], "margins": m, "cut": cut, "behind": behind, "distM": snappedf(dist, 0.1)}


## Degrees the horizon leans in the frame (the camera's right axis against level; positive: the right side is up).
## NAN when the camera looks within about 11 degrees of straight down or up: a top view has no horizon.
static func horizon_tilt(cam: Transform3D) -> float:
	var fwd := -cam.basis.z.normalized()
	if absf(fwd.y) > 0.98:
		return NAN
	var right := cam.basis.x.normalized()
	# the roll about the view axis: the right axis's rise, measured in the plane across the view
	var level := fwd.cross(Vector3.UP).normalized()
	var up_in_view := level.cross(fwd)
	return rad_to_deg(atan2(right.dot(up_in_view), right.dot(level)))


## Rays from the camera through a cols x rows grid of the frame (cell middles): [{dir, u, v}] (u, v in 0..1).
static func frame_rays(cam: Transform3D, fov_deg: float, size: Vector2, cols: int, rows: int) -> Array:
	var out := []
	var th := tan(deg_to_rad(fov_deg) * 0.5)
	var aspect := size.x / size.y
	for r in rows:
		for c in cols:
			var u := (c + 0.5) / cols
			var v := (r + 0.5) / rows
			var l := Vector3((u * 2.0 - 1.0) * th * aspect, (1.0 - v * 2.0) * th, -1.0)
			out.append({"dir": (cam.basis * l).normalized(), "u": u, "v": v})
	return out


## Where a ray meets the level plane y = plane_y within `reach` m, or null (it looks up or the plane is too far).
static func plane_hit(origin: Vector3, dir: Vector3, plane_y: float, reach: float) -> Variant:
	if dir.y > -1e-4:
		return null
	var d := (plane_y - origin.y) / dir.y
	if d < 0.0 or d > reach:
		return null
	return origin + dir * d


## The edge verdict of ground points (null: sky): {worldEdge, edgeRays, blockout, blockoutRays, blockoutZones,
## groundRays}. A point is past the world edge when its tile is not in the baked tile set (`has_tile`) or not
## streamed in (`is_live`). It is in a blockout zone when `blockout` is a Dictionary and its tile id is a key (tile id:
## zone id), or when `blockout` is an Array of regions (regions_of, P2-682: the zone map's block rings on the baked
## world) and a region holds it.
static func edge_verdict(points: Array, has_tile: Callable, is_live: Callable, blockout: Variant) -> Dictionary:
	var edge := 0
	var block := 0
	var ground := 0
	var zones := {}
	var tiles: Dictionary = blockout if blockout is Dictionary else {}
	var regions: Array = blockout if blockout is Array else []
	for p: Variant in points:
		if not (p is Vector3):
			continue
		ground += 1
		var key: Vector2i = WorldFrame.tile_of(p.x, p.z)
		if not bool(has_tile.call(key)) or not bool(is_live.call(key)):
			edge += 1
			continue
		var zone := ""
		if not regions.is_empty():
			zone = zone_at(regions, p.x, p.z)
		else:
			zone = str(tiles.get(WorldFrame.tile_id(key), ""))
		if zone != "":
			block += 1
			zones[zone] = true
	return {"worldEdge": edge > 0, "edgeRays": edge, "blockout": block > 0, "blockoutRays": block, "blockoutZones": zones.keys(), "groundRays": ground}


## Regions from their JSON form [{zone, box [x0, z0, x1, z1], rings [[[x, z], ...], ...]}] (harness/cine/scout.mjs
## blockoutRegions, world metres): [{zone, box Rect2, rings [PackedVector2Array]}].
static func regions_of(raw: Array) -> Array:
	var out := []
	for r: Variant in raw:
		if not (r is Dictionary) or not ((r as Dictionary).get("box") is Array):
			continue
		var b: Array = r.box
		var rings := []
		for ring: Variant in r.get("rings", []):
			var pts := PackedVector2Array()
			for q: Variant in ring:
				pts.append(Vector2(float(q[0]), float(q[1])))
			if pts.size() >= 3:
				rings.append(pts)
		out.append({"zone": str(r.get("zone", "")), "box": Rect2(float(b[0]), float(b[1]), float(b[2]) - float(b[0]), float(b[3]) - float(b[1])), "rings": rings})
	return out


## The zone of the first region holding world point (x, z) (even-odd over its rings, so a hole ring is a hole), or "".
static func zone_at(regions: Array, x: float, z: float) -> String:
	var p := Vector2(x, z)
	for r: Dictionary in regions:
		if not (r.box as Rect2).grow(0.01).has_point(p):
			continue
		var inside := false
		for ring: PackedVector2Array in r.rings:
			if Geometry2D.is_point_in_polygon(p, ring):
				inside = not inside
		if inside:
			return str(r.zone)
	return ""


## The ground points of the frame rays in the running world: the first collider hit, else the level plane of the
## ground under the camera (nothing is built there), else null (sky). `space` may be null (plane only).
static func world_points(space: PhysicsDirectSpaceState3D, cam: Transform3D, fov_deg: float, size: Vector2, ground_y: float,
		reach := 2500.0, cols := 0, rows := 0) -> Array:
	if cols <= 0 or rows <= 0:
		cols = 16 if size.x > size.y else 9
		rows = 9 if size.x > size.y else 16
	var out := []
	for r: Dictionary in frame_rays(cam, fov_deg, size, cols, rows):
		var dir: Vector3 = r.dir
		var p: Variant = null
		if space != null:
			var q := PhysicsRayQueryParameters3D.create(cam.origin, cam.origin + dir * reach, 1)
			var hit := space.intersect_ray(q)
			if not hit.is_empty():
				p = hit.position
		if p == null:
			p = plane_hit(cam.origin, dir, ground_y, reach)
		out.append(p)
	return out


## Moving agents in view: traffic agents shown and rolling (over 0.5 m/s) within `reach_v` m, and walking people within
## `reach_p` m (people.gd in_view, the counting rule of the life checks), each unhidden by the world colliders.
## {vehicles, rolling, people, walking, movers}.
static func movers(cam_node: Camera3D, city: Node, reach_v := 120.0, reach_p := 80.0) -> Dictionary:
	var out := {"vehicles": 0, "rolling": 0, "people": 0, "walking": 0, "movers": 0}
	if city == null or cam_node == null:
		return out
	var from := cam_node.global_position
	var traffic: Variant = city.get("traffic")
	if traffic != null:
		var space := (city as Node3D).get_world_3d().direct_space_state
		for a: Dictionary in traffic.agents:
			if not bool(a.get("vis", false)):
				continue
			var mid: Vector3 = (a.p as Vector3) + Vector3.UP
			if from.distance_to(mid) > reach_v or not cam_node.is_position_in_frustum(mid):
				continue
			if space != null and not space.intersect_ray(PhysicsRayQueryParameters3D.create(from, mid, 1)).is_empty():
				continue
			out.vehicles += 1
			if float(a.get("speed", 0.0)) > 0.5:
				out.rolling += 1
	var people: Node = city.get_node_or_null("People")
	if people != null and people.has_method("in_view") and str(people.get("state")) != "off":
		var pv: Dictionary = people.in_view(reach_p)
		out.people = int(pv.get("count", 0))
		out.walking = int(pv.get("walking", 0))
	out.movers = int(out.rolling) + int(out.walking)
	return out


## How far two frames of one pose differ (P2-682, the scout's settle check): both scaled to `w` px wide, {meanDiff
## (mean absolute difference of the RGB channels, 0 to 255), changedPct (pixels whose largest channel moved over
## `step`)}. Box-averaged to 24 px wide the leaf sway of the trees and their shadows fades (pd01_market_fp_n, 9:16:
## 0.2 to 2 % over three runs, 16:9 0) while a still taken before the near props were banded in reads 17 %. Sizes that
## differ compare at the first one's shape.
static func image_diff(a: Image, b: Image, w := 24, step := 32) -> Dictionary:
	if a == null or b == null or a.is_empty() or b.is_empty():
		return {"meanDiff": -1.0, "changedPct": -1.0}
	var h := maxi(1, int(round(w * float(a.get_height()) / float(a.get_width()))))
	var ia := a.duplicate() as Image
	var ib := b.duplicate() as Image
	for im: Image in [ia, ib]:
		if im.is_compressed():
			im.decompress()
		im.convert(Image.FORMAT_RGB8)
		# box-average down by halves first (a plain bilinear resize from 1080 px samples a few pixels and aliases)
		while im.get_width() >= w * 2 and im.get_height() >= h * 2:
			im.shrink_x2()
		im.resize(w, h, Image.INTERPOLATE_BILINEAR)
	var da := ia.get_data()
	var db := ib.get_data()
	var total := 0
	var changed := 0
	for i in range(0, da.size(), 3):
		var m := 0
		for c in 3:
			var d := absi(int(da[i + c]) - int(db[i + c]))
			total += d
			m = maxi(m, d)
		if m > step:
			changed += 1
	var px := da.size() / 3
	return {"meanDiff": snappedf(total / float(da.size()), 0.01), "changedPct": snappedf(changed * 100.0 / px, 0.01)}


static func _pct(v: float, of: float) -> float:
	return snappedf(v / of * 100.0, 0.1)
