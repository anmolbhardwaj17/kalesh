## Screen maths for the route ribbon and the mission marker (P2-1149, closes R-049): where a body (the player's auto, a
## mission actor, a car) covers the screen, the screen box of a ribbon chevron, and whether something on the ground
## ahead sits behind a body. gps.gd starts its ribbon at the first chevron the player's own vehicle does not cover at
## the camera in use (at the close chase camera, 1.65 m up and below the auto's roof, the lane straight ahead is hidden
## by the auto for about the first 16 m); the debug hook mission('frame') (game/debug/mission_frame.gd) reads the same
## boxes for every actor in the frame. Pure statics over a Camera3D; no node is changed.
extends RefCounted

## Mesh parts larger than this on any axis (m) are left out of a body's box (a light cone, a shadow quad).
const PART_MAX_M := 9.0


## The box of a body in its own frame: every visible MeshInstance3D under it (the node's own mesh too), merged.
## AABB() with no size when it has none.
static func body_box(node: Node3D) -> AABB:
	var out := AABB()
	var first := true
	var inv := node.global_transform.affine_inverse()
	var stack: Array[Node] = [node]
	while not stack.is_empty():
		var n: Node = stack.pop_back()
		for c in n.get_children():
			stack.append(c)
		var mi := n as MeshInstance3D
		if mi == null or mi.mesh == null or not mi.is_visible_in_tree():
			continue
		var a := mi.get_aabb()
		if a.size.x > PART_MAX_M or a.size.y > PART_MAX_M or a.size.z > PART_MAX_M:
			continue
		var b := (inv * mi.global_transform) * a
		out = b if first else out.merge(b)
		first = false
	return out


## The 8 corners of a box placed by xf.
static func corners(xf: Transform3D, box: AABB) -> PackedVector3Array:
	var out := PackedVector3Array()
	for i in 8:
		out.append(xf * box.get_endpoint(i))
	return out


## The screen box of world points: {ok, rect: Rect2, near: the nearest depth along the camera's view (m)}; ok false
## when every point is behind the camera. Points behind it are left out.
static func screen_box(cam: Camera3D, pts: PackedVector3Array) -> Dictionary:
	var fwd := -cam.global_transform.basis.z
	var origin := cam.global_position
	var r := Rect2()
	var any := false
	var near := INF
	for q in pts:
		var depth := (q - origin).dot(fwd)
		if depth <= 0.05:
			continue
		var s := cam.unproject_position(q)
		r = Rect2(s, Vector2.ZERO) if not any else r.expand(s)
		any = true
		near = minf(near, depth)
	return {"ok": any, "rect": r, "near": near}


## The screen box of a body (node with its own-frame box from body_box()). ok false with no box, or when the camera
## is inside the box (a bonnet or cockpit view: the body frames the view, it covers nothing ahead).
static func body_screen(cam: Camera3D, node: Node3D, box: AABB) -> Dictionary:
	if box.size == Vector3.ZERO or box.grow(0.05).has_point(node.global_transform.affine_inverse() * cam.global_position):
		return {"ok": false, "rect": Rect2(), "near": INF}
	return screen_box(cam, corners(node.global_transform, box))


## The outline points of a ribbon chevron at centre c pointing along dir (gps.gd _chevron shape at `scale`: x across,
## y along the route): the tip, the two arm ends and the back of the tip.
static func chevron_points(c: Vector3, dir: Vector3, scale: Vector2) -> PackedVector3Array:
	var f := Vector3(dir.x, 0.0, dir.z).normalized()
	if f == Vector3.ZERO:
		f = Vector3.FORWARD
	var r := Vector3(-f.z, 0.0, f.x)
	var back := 1.25 * scale.y
	var half_w := 1.05 * scale.x
	var thick := 0.6 * scale.y
	var out := PackedVector3Array()
	for q: Vector3 in [c, c - f * thick, c - f * (back + thick) + r * half_w, c - f * (back + thick) - r * half_w]:
		out.append(q)
	return out


## True when an item's screen box (rect at depth near) is behind a body's box: they overlap on screen (the body's
## grown by pad px across and up and down) and the item is farther from the camera than the body's nearest point.
static func behind(item: Dictionary, body: Dictionary, pad := Vector2.ZERO) -> bool:
	if not bool(item.get("ok", false)) or not bool(body.get("ok", false)):
		return false
	var br: Rect2 = (body.rect as Rect2).grow_individual(pad.x, pad.y, pad.x, pad.y)
	return br.intersects(item.rect as Rect2) and float(item.near) > float(body.near)


## The share (0 to 1) of an item's screen box under a body's screen box when the item lies farther than the body, else 0.
## The body's box rect is a superset of its silhouette, so a small share at its corner still shows on screen.
static func covered(item: Dictionary, body: Dictionary) -> float:
	if not behind(item, body):
		return 0.0
	var ir: Rect2 = item.rect
	var area := ir.get_area()
	if area <= 0.0:
		return 1.0
	return clampf((body.rect as Rect2).intersection(ir).get_area() / area, 0.0, 1.0)


## True when an item's screen box lies wholly inside the viewport of `size` (px).
static func inside(item: Dictionary, size: Vector2) -> bool:
	if not bool(item.get("ok", false)):
		return false
	return Rect2(Vector2.ZERO, size).encloses(item.rect as Rect2)


## A rect as [x, y, w, h] rounded to px, for the hooks.
static func rect_list(r: Rect2) -> Array:
	return [roundi(r.position.x), roundi(r.position.y), roundi(r.size.x), roundi(r.size.y)]
