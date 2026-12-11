## The missions refine pass (P2-1149): the screen maths of game/ui/hud/route_view.gd (a body's box, the chevron
## outline, an item behind a body only when it overlaps on screen and lies farther, inside the viewport), the route
## ribbon's start past the player's auto at the close chase camera (gps.gd: the first chevron clear of the auto's box,
## the chevrons 1.5 times the size in a vehicle), the world pin's place (world_pin.gd: on the marker inside the safe
## area, else at the left or right edge in the middle band) and distance words, the marker's ring radius and meshes
## (mission_marker.gd), and the mission data: the Pahadi drop on the kerb lane, M02's dark car 50 m back, CHS0's cap.
extends RefCounted

const RouteView := preload("res://ui/hud/route_view.gd")
const Gps := preload("res://ui/gps.gd")
const WorldPin := preload("res://ui/hud/world_pin.gd")
const Marker := preload("res://missions/mission_marker.gd")
const Schema := preload("res://missions/mission_schema.gd")

var t
var tree: SceneTree


## A camera of the close chase rig (4.8 m back, 1.65 m over the vehicle origin, itself 0.3 m up, looking at a point
## 3.2 m ahead and 1 m over the origin) behind an auto box at the origin facing -Z (its roof 0.3 m under the camera, as
## the M02_goal shot shows: the road shows over the roof), in a 1920x1080 SubViewport.
func _rig() -> Dictionary:
	var vp := SubViewport.new()
	vp.size = Vector2i(1920, 1080)
	vp.own_world_3d = true
	tree.root.add_child(vp)
	var cam := Camera3D.new()
	cam.fov = 70.0
	vp.add_child(cam)
	cam.global_position = Vector3(0.0, 1.95, 4.8)
	cam.look_at(Vector3(0.0, 1.3, -3.2), Vector3.UP)
	cam.make_current()
	var auto := Node3D.new()
	vp.add_child(auto)
	var mi := MeshInstance3D.new()
	var bm := BoxMesh.new()
	# an auto: 1.4 m wide, 2.7 m long, from 0.2 m to its roof at 1.65 m
	bm.size = Vector3(1.4, 1.45, 2.7)
	mi.mesh = bm
	mi.position = Vector3(0.0, 0.2 + 0.725, 0.0)
	auto.add_child(mi)
	return {"vp": vp, "cam": cam, "auto": auto}


func test_body_box_and_behind() -> void:
	var r := _rig()
	await tree.process_frame
	var cam: Camera3D = r.cam
	var box := RouteView.body_box(r.auto)
	t.ok(box.size.is_equal_approx(Vector3(1.4, 1.45, 2.7)), "the auto's own box is its mesh (%s)" % box)
	var body := RouteView.body_screen(cam, r.auto, box)
	t.ok(body.ok and (body.rect as Rect2).size.x > 100.0, "the auto covers the screen bottom centre (%s)" % body.rect)
	# a chevron of the vehicle size 10 m ahead on the lane is behind the auto at the close chase camera
	var near := RouteView.screen_box(cam, RouteView.chevron_points(Vector3(0.0, 0.06, -10.0), Vector3.FORWARD, Gps.VEHICLE_SCALE))
	t.ok(RouteView.behind(near, body), "a chevron 10 m ahead is behind the auto (%s vs %s)" % [near.rect, body.rect])
	var far := RouteView.screen_box(cam, RouteView.chevron_points(Vector3(0.0, 0.06, -40.0), Vector3.FORWARD, Gps.VEHICLE_SCALE))
	t.ok(not RouteView.behind(far, body) and RouteView.inside(far, Vector2(1920, 1080)), "a chevron 40 m ahead clears the roof and is on screen (%s)" % far.rect)
	# something nearer than the auto is never behind it, even overlapping
	var front := {"ok": true, "rect": body.rect, "near": float(body.near) - 1.0}
	t.ok(not RouteView.behind(front, body), "nearer than the body is not behind it")
	t.ok(RouteView.covered(near, body) >= 0.25 and RouteView.covered(far, body) == 0.0 and RouteView.covered(front, body) == 0.0,
		"the covered share: most of the 10 m chevron, none of the 40 m one or of a nearer item (%.2f)" % RouteView.covered(near, body))
	var graze := {"ok": true, "rect": Rect2((body.rect as Rect2).position.x - 72.0, (body.rect as Rect2).position.y + 10.0, 73.0, 6.0), "near": 30.0}
	t.ok(RouteView.behind(graze, body) and RouteView.covered(graze, body) < 0.05, "a chevron grazing the box's corner by 1 px is barely covered (%.3f)" % RouteView.covered(graze, body))
	var gone := RouteView.screen_box(cam, PackedVector3Array([Vector3(0, 0, 20)]))
	t.ok(not gone.ok and not RouteView.inside(gone, Vector2(1920, 1080)), "a point behind the camera has no box")
	# a cockpit view: the camera inside the body's box, the body covers nothing
	cam.global_position = Vector3(0.0, 1.2, 0.3)
	t.ok(not RouteView.body_screen(cam, r.auto, box).ok, "from inside the auto (a mounted view) the auto covers nothing")
	(r.vp as Node).queue_free()


func test_ribbon_starts_past_the_auto() -> void:
	var r := _rig()
	await tree.process_frame
	var g := Gps.new()
	(r.vp as Node).add_child(g)
	g.mode = "auto"
	var pts := PackedVector3Array([Vector3(0, 0, 0), Vector3(0, 0, -300)])
	g._along = 0.0
	var d: float = g._start_past(r.auto, pts)
	t.ok(d > 12.0 and d < Gps.START_MAX_M, "the ribbon starts past the auto on screen (%.1f m)" % d)
	var cam: Camera3D = r.cam
	var body := RouteView.body_screen(cam, r.auto, RouteView.body_box(r.auto))
	var q: Dictionary = Gps._at_along(pts, d)
	var first := RouteView.screen_box(cam, RouteView.chevron_points(q.at, q.dir, Gps.VEHICLE_SCALE))
	t.ok(not RouteView.behind(first, body) and RouteView.inside(first, Vector2(1920, 1080)), "the first chevron is clear of the auto and on screen (%s)" % first.rect)
	t.ok(Gps._at_along(pts, 400.0).is_empty() and (Gps._at_along(pts, 50.0).at as Vector3).is_equal_approx(Vector3(0, 0, -50)), "points along the line")
	(r.vp as Node).queue_free()


func test_world_pin_place_and_words() -> void:
	var sc := Vector2(1920, 1080)
	var mg := Vector2(57.6, 54.0)
	var on := WorldPin.place(true, Vector2(900, 400), 1.0, sc, mg, 11.0)
	t.ok(on.mode == "on" and (on.at as Vector2).is_equal_approx(Vector2(900, 400)), "in front and in the safe area: over the marker")
	var right := WorldPin.place(false, Vector2.ZERO, 1.0, sc, mg, 11.0)
	t.ok(right.mode == "edge" and int(right.side) == 1 and (right.at as Vector2).x > 1800.0, "behind and to the right: the right edge (%s)" % right.at)
	var y := float((right.at as Vector2).y)
	t.ok(y >= 1080.0 * WorldPin.BAND.x - 0.5 and y <= 1080.0 * WorldPin.BAND.y + 0.5, "in the middle band of the height (%.0f)" % y)
	var left := WorldPin.place(true, Vector2(-300, 100), -1.0, sc, mg, 11.0)
	t.ok(left.mode == "edge" and int(left.side) == -1 and (left.at as Vector2).x < 120.0 and float((left.at as Vector2).y) >= 1080.0 * WorldPin.BAND.x - 0.5, "off the left: the left edge, held in the band (%s)" % left.at)
	t.ok(WorldPin.distance_text(124.0) == "120 m" and WorldPin.distance_text(1260.0) == "1.26 km" and WorldPin.distance_text(INF) == "" and WorldPin.distance_text(-1.0) == "", "distance words as the compass writes them")


func test_marker_shape() -> void:
	t.ok(is_equal_approx(Marker.ring_radius(6.0), 2.0) and is_equal_approx(Marker.ring_radius(3.0), 1.8) and is_equal_approx(Marker.ring_radius(30.0), 3.2), "the ring follows the objective radius, 1.8 to 3.2 m")
	var m := Marker.new()
	m.setup(10.0)
	tree.root.add_child(m)
	await tree.process_frame
	var names := m.get_children().map(func(c: Node) -> String: return str(c.name))
	t.ok(names == ["Ring", "Wall", "Diamond"], "a ring, a wall of light and a diamond (%s)" % [names])
	var d := m.get_node("Diamond") as MeshInstance3D
	var a := d.mesh.get_aabb()
	t.ok(is_equal_approx(a.size.y, Marker.DIAMOND_HALF.y * 2.0) and d.position.y > 3.0, "the diamond floats over a car roof (%s at %.2f)" % [a.size, d.position.y])
	for c in m.get_children():
		t.ok((c as GeometryInstance3D).cast_shadow == GeometryInstance3D.SHADOW_CASTING_SETTING_OFF, "%s casts no shadow" % c.name)
	m.queue_free()


func test_mission_data() -> void:
	var m01: Dictionary = Schema.read("M01")
	var objs: Array = m01.objectives
	var pahadi: Dictionary = objs.filter(func(o: Dictionary) -> bool: return o.id == "pahadi")[0]
	var nervous: Dictionary = (m01.actors as Array).filter(func(a: Dictionary) -> bool: return a.id == "nervous_man")[0]
	# the kerb lane of Janpath southbound is at block x about -974 (s4215.3); the middle lane was at -977.3
	t.ok(absf(float(pahadi.marker.x) + 974.0) < 0.5 and absf(float(nervous.drop.x) + 974.0) < 0.5, "the Pahadi drop and its marker on the kerb lane (%s, %s)" % [pahadi.marker.x, nervous.drop.x])
	var m02: Dictionary = Schema.read("M02")
	var dark: Dictionary = (m02.actors as Array).filter(func(a: Dictionary) -> bool: return a.id == "dark_car")[0]
	t.ok(int(dark.at.back) == 50, "M02's dark car starts 50 m back, in the mirror (%s)" % dark.at.back)
	var chs0: Dictionary = Schema.read("CHS0")
	t.ok(int(chs0.actors[0].top_kmh) == 30, "CHS0's dark car is capped at 30 km/h (%s)" % chs0.actors[0].top_kmh)
