## The framing read of a mission (P2-1149; debug hook mission('frame'), docs/GAME_HOOKS.md "Mission"): read only.
## At the camera in use: the screen box of the player's body or vehicle, of every actor in the frame (each vehicle of
## the group "vehicles" within ACTOR_M of the camera, the mission's passengers), the nearest `n` chevrons of the
## route ribbon (game/ui/gps.gd) and the mission marker (mission_marker.gd: its floating diamond), whether each
## lies inside the viewport and which bodies cover it (route_view.gd behind(): the boxes overlap on screen and it is
## farther than the body's nearest point; behindPlayer: a quarter or more of it under the player's box, coverPlayer), plus the HUD's world pin (world_pin.gd info()). Play scripts sample it every
## frame of a drive to show the ribbon and the marker are never behind the player's auto (R-049).
extends RefCounted

const RouteView := preload("res://ui/hud/route_view.gd")
const Marker := preload("res://missions/mission_marker.gd")
const ACTOR_M := 150.0
## An item counts as behind the player's body when this share of its screen box lies under the body's box (that box
## is a superset of the silhouette: a chevron grazing its corner still shows whole).
const HIDDEN_SHARE := 0.25
## A standing person's box (m): half width and height.
const PERSON := Vector2(0.3, 1.7)

static var _boxes := {}


static func _box(n: Node3D) -> AABB:
	var id := n.get_instance_id()
	if not _boxes.has(id):
		if _boxes.size() > 400:
			_boxes.clear()
		_boxes[id] = RouteView.body_box(n)
	return _boxes[id]


static func report(tree: SceneTree, n_chevrons := 2) -> Dictionary:
	var vp := tree.root.get_viewport()
	var cam := vp.get_camera_3d()
	var size := vp.get_visible_rect().size
	if cam == null:
		return {"ok": false, "error": "no camera"}
	var player := tree.get_first_node_in_group("player") as Node3D
	var out := {"ok": true, "viewport": [roundi(size.x), roundi(size.y)], "view": str(cam.get("view")) if "view" in cam else "",
		"camera": _v3(cam.global_position)}
	var pbody := {"ok": false, "rect": Rect2(), "near": INF}
	if player != null:
		pbody = RouteView.body_screen(cam, player, _box(player))
		out["player"] = {"kind": "vehicle" if player.has_method("foot_position") else "foot", "rect": RouteView.rect_list(pbody.rect), "near": _r(pbody.near), "ok": pbody.ok}
	var actors := []
	for v in tree.get_nodes_in_group("vehicles"):
		var vn := v as Node3D
		if vn == null or vn == player or not vn.is_visible_in_tree() or vn.global_position.distance_to(cam.global_position) > ACTOR_M:
			continue
		var b := RouteView.body_screen(cam, vn, _box(vn))
		if bool(b.ok) and Rect2(Vector2.ZERO, size).intersects(b.rect as Rect2):
			actors.append({"id": str(vn.name), "kind": "vehicle", "box": b})
	for n in tree.get_nodes_in_group("mission_passengers"):
		if not n.has_method("info"):
			continue
		var inf: Dictionary = n.info()
		var i := 0
		for p: Dictionary in inf.get("people", []):
			i += 1
			if str(p.get("state", "")) in ["gone", "seated"] or not (p.get("pos") is Array):
				continue
			var at := Vector3(p.pos[0], p.pos[1], p.pos[2])
			var pts := PackedVector3Array()
			for c: Vector3 in [Vector3(-1, 0, -1), Vector3(1, 0, 1), Vector3(-1, 1, 1), Vector3(1, 1, -1)]:
				pts.append(at + Vector3(c.x * PERSON.x, c.y * PERSON.y, c.z * PERSON.x))
			var pb := RouteView.screen_box(cam, pts)
			if bool(pb.ok):
				actors.append({"id": "%s.%d" % [str(n.get("actor")), i], "kind": "person", "box": pb})
	out["actors"] = actors.map(func(a: Dictionary) -> Dictionary: return {"id": a.id, "kind": a.kind, "rect": RouteView.rect_list(a.box.rect), "near": _r(a.box.near)})
	var world := tree.get_first_node_in_group("world_stream")
	var g: Variant = world.get("gps") if world != null and "gps" in world else null
	var chev := []
	if g is Node and is_instance_valid(g):
		var rib: PackedVector3Array = g.get("ribbon")
		var dirs: PackedVector3Array = g.get("ribbon_dirs")
		var sc: Vector2 = g.get("ribbon_scale")
		out["ribbon"] = {"count": rib.size(), "startM": _r(float(g.get("start_m"))), "scale": [sc.x, sc.y]}
		for k in mini(n_chevrons, mini(rib.size(), dirs.size())):
			var item := RouteView.screen_box(cam, RouteView.chevron_points(rib[k], dirs[k], sc))
			var d := {"at": _v3(rib[k]), "onScreen": RouteView.inside(item, size), "rect": RouteView.rect_list(item.rect), "near": _r(item.near),
				"coverPlayer": _r(RouteView.covered(item, pbody)), "behindPlayer": RouteView.covered(item, pbody) >= HIDDEN_SHARE, "behind": _covers(item, actors)}
			if player != null:
				d["fromPlayerM"] = _r(Vector2(rib[k].x - player.global_position.x, rib[k].z - player.global_position.z).length())
			chev.append(d)
	out["chevrons"] = chev
	var ms := tree.root.get_node_or_null("Missions")
	var mk: Variant = ms.get("_marker") if ms != null else null
	if mk is Node3D and is_instance_valid(mk):
		var m := mk as Node3D
		# the diamond (what reads from the car; the ring lies on the road like the ribbon)
		var dw := Marker.DIAMOND_HALF.x
		var dy := Marker.DIAMOND_Y
		var dh := Marker.DIAMOND_HALF.y + Marker.BOB_M
		var pts := PackedVector3Array()
		for c: Vector3 in [Vector3(dw, dy, 0), Vector3(-dw, dy, 0), Vector3(0, dy, dw), Vector3(0, dy, -dw), Vector3(0, dy + dh, 0), Vector3(0, dy - dh, 0)]:
			pts.append(m.global_position + c)
		var item := RouteView.screen_box(cam, pts)
		out["marker"] = {"at": _v3(m.global_position), "inFront": bool(item.ok), "inView": bool(item.ok) and Rect2(Vector2.ZERO, size).intersects(item.rect as Rect2),
			"onScreen": RouteView.inside(item, size), "rect": RouteView.rect_list(item.rect), "near": _r(item.near),
			"coverPlayer": _r(RouteView.covered(item, pbody)), "behindPlayer": RouteView.covered(item, pbody) >= HIDDEN_SHARE, "behind": _covers(item, actors)}
	else:
		out["marker"] = null
	var hud := tree.root.get_node_or_null("Hud")
	var pin: Variant = hud.get("pin") if hud != null else null
	out["pin"] = pin.info() if pin is Control and is_instance_valid(pin) else null
	return out


## The ids of the actors whose box covers the item.
static func _covers(item: Dictionary, actors: Array) -> Array:
	var out := []
	for a: Dictionary in actors:
		if RouteView.behind(item, a.box):
			out.append(a.id)
	return out


static func _r(f: float) -> Variant:
	return snappedf(f, 0.01) if is_finite(f) else null


static func _v3(v: Vector3) -> Array:
	return [snappedf(v.x, 0.01), snappedf(v.y, 0.01), snappedf(v.z, 0.01)]
