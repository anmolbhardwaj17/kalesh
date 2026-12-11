## The route line (GPS, P2-045; HUD.md "Route guidance"): a route from the player to a target on the lane graph of
## the loaded tiles for the mode the player moves in now (game/ai/lane_router.gd): a car or an auto keeps to the
## pieces its mode may use and a route into a car-free street ends at the nearest point it may reach; a scooter may
## take a two-wheeler gali; on foot the route walks car-free streets and the footpaths of main roads, either way.
## It routes again when the player changes mode (gets out, gets in), strays STRAY_M off the line, or every
## REROUTE_S. Drawn as the road ribbon stand-in: marigold chevrons on the lane to take, from 8 m to 200 m ahead,
## fading at both ends (the full ribbon with scrolling chevrons, the minimap line and the turn card are HUD work).
## Nothing is drawn while no target is set (missions set it later; the debug hook gps() now). Steps on the sim tick.
## P2-1068: a target has a kind, `objective` (a mission marker, marigold) or `waypoint` (a player's own, white); the
## minimap (game/ui/hud/minimap.gd) draws the same route in the same colour. info().ribbon lists the chevrons drawn.
## P2-1149 (closes R-049): in a vehicle the chevrons are 1.4 times as wide and twice as long (they read at the chase
## camera's grazing angle) and the ribbon starts at the first chevron the player's own vehicle does not cover at the camera in use
## (game/ui/hud/route_view.gd; at the close chase camera, its eye just over the auto's roof, 25 to 60 m ahead on a
## straight road and nearer in a bend), plus the
## distance the vehicle covers before the next draw, so the nearest chevrons never sit behind the auto.
## P2-1148: the HUD page's navigation setting (Hud.settings, hud_settings.gd) may hide the chevrons (route line only);
## the route and info().ribbon stay, info().ribbonShown says whether the mesh draws.
extends Node3D

const LaneRouter := preload("res://ai/lane_router.gd")
const RouteView := preload("res://ui/hud/route_view.gd")
const Reach := preload("res://ui/gps_reach.gd")
## Sim seconds between checks of the player against the route.
const CHECK_S := 0.25
## Off the line by more than this (in plan), the route is found again.
const STRAY_M := 20.0
const REROUTE_S := 5.0
## A target farther than this from every lane point the player can reach gets an interim route (gps_reach.gd).
const REACHED_M := 150.0
## The ribbon: chevrons every STEP_M from AHEAD_M to RANGE_M ahead of the player, HUD.md objective marigold.
const AHEAD_M := 8.0
const RANGE_M := 200.0
const STEP_M := 6.0
const LIFT_M := 0.06
const COLOR := Color("#ffb224")
const WAYPOINT_COLOR := Color(0.97, 0.97, 0.95)
const KINDS := ["objective", "waypoint"]
## In a vehicle (P2-1149): the chevron size (x across, y along the route), the farthest start (m ahead) and the screen
## gap kept to the vehicle (px).
const VEHICLE_SCALE := Vector2(1.4, 2.0)
const START_MAX_M := 90.0
## the clearance (px across, px up and down) the first chevron keeps from the vehicle's screen box at a draw: across is
## wider, since a turn pans the view sideways before the next draw (CHECK_S)
const START_PAD_PX := Vector2(40.0, 8.0)

var lanes: RefCounted
var router: RefCounted
var target := Vector3.INF
## objective or waypoint (P2-1068).
var kind := "objective"
## The chevron centres drawn now (world metres), in route order.
var ribbon := PackedVector3Array()
## Their directions along the route, and the chevron size drawn (1, or VEHICLE_SCALE in a vehicle).
var ribbon_dirs := PackedVector3Array()
var ribbon_scale := Vector2.ONE
## Metres ahead of the player the ribbon starts now (AHEAD_M, or past the player's vehicle on screen).
var start_m := AHEAD_M
## The current route (LaneRouter.route_to), {} without a target.
var route := {}
var mode := ""
var reroutes := 0
var _acc := 0.0
var _since := 0.0
## Metres along the route to the point nearest the player (set by _off_route).
var _along := 0.0
## Milliseconds the last reroute took (the cost line, printed with the load).
var reroute_ms := 0.0
## The last reach walk (gps_reach.gd): {bestM, walked, done}, for info().
var last_reach := {}
var _ribbon: MeshInstance3D
var _mat: StandardMaterial3D
## The player's vehicle's own-frame box (route_view.gd body_box), kept per vehicle.
var _box := AABB()
var _box_id := 0


func setup(lanes_system: RefCounted) -> void:
	lanes = lanes_system
	router = LaneRouter.new(lanes)


func _ready() -> void:
	_ribbon = MeshInstance3D.new()
	_ribbon.name = "RouteRibbon"
	_ribbon.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(_ribbon)
	_mat = StandardMaterial3D.new()
	_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	_mat.vertex_color_use_as_albedo = true
	_mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	_mat.albedo_color = Color.WHITE
	var clock := get_node_or_null("/root/SimClock")
	if clock != null:
		clock.sim_tick.connect(_tick)


## Sets the target (world metres) and routes to it now. Answers info().
func set_target(to: Vector3, of_kind := "objective") -> Dictionary:
	target = to
	kind = of_kind if of_kind in KINDS else "objective"
	_reroute()
	return info()


func clear() -> void:
	target = Vector3.INF
	route = {}
	ribbon = PackedVector3Array()
	ribbon_dirs = PackedVector3Array()
	_ribbon.mesh = null


## A route for `mode` between two points without setting anything (the debug hook's `plan`).
func plan(from: Vector3, to: Vector3, for_mode: String, heading := NAN) -> Dictionary:
	return _public(router.route_to(from, to, for_mode, heading))


## {on, target, mode, reroutes, route: {ok, mode, pieces, lengthM, clipped, end, endPiece, targetPiece, targetModes,
## allUsable, closedToCars, reason, points}}
func info() -> Dictionary:
	var rib := []
	for q in ribbon:
		rib.append([snappedf(q.x, 0.01), snappedf(q.z, 0.01)])
	return {"on": target != Vector3.INF, "target": null if target == Vector3.INF else [target.x, target.y, target.z],
		"kind": kind, "mode": mode, "reroutes": reroutes, "rerouteMs": snappedf(reroute_ms, 0.01), "route": _public(route) if not route.is_empty() else null, "ribbon": rib,
		"startM": snappedf(start_m, 0.1), "scale": [ribbon_scale.x, ribbon_scale.y], "reach": last_reach,
		"ribbonShown": _ribbon.visible and _ribbon.mesh != null}


## The HUD page's navigation setting (P2-1148): false when it is the minimap line only.
func chevrons_on() -> bool:
	var hud := get_node_or_null("/root/Hud")
	var st: Variant = hud.get("settings") if hud != null else null
	return st == null or bool(st.nav_parts(str(st.nav)).chevrons)


func _public(r: Dictionary) -> Dictionary:
	var pts := []
	for q: Vector3 in r.points:
		pts.append([snappedf(q.x, 0.01), snappedf(q.y, 0.01), snappedf(q.z, 0.01)])
	var all_ok := true
	var closed := 0
	var cls := []
	for id: String in r.ids:
		var p: Dictionary = lanes.piece(id)
		cls.append(str(p.get("cls", "")))
		all_ok = all_ok and LaneRouter.usable(p, r.mode)
		closed += 0 if "car" in (p.get("modes", []) as Array) else 1
	var e: Vector3 = r.end
	var to_target := Vector2(target.x - e.x, target.z - e.z).length() if target != Vector3.INF else 0.0
	return {"ok": r.ok, "mode": r.mode, "pieces": Array(r.ids), "lengthM": r.lengthM, "clipped": r.clipped,
		"interim": bool(r.get("interim", false)), "endToTargetM": snappedf(to_target, 0.1),
		"end": [e.x, e.y, e.z], "endPiece": r.endPiece, "targetPiece": r.targetPiece, "targetModes": r.targetModes,
		"allUsable": all_ok, "closedToCars": closed, "classes": cls, "reason": r.reason, "points": pts}


func _tick(dt: float) -> void:
	if target == Vector3.INF or lanes == null:
		return
	_acc += dt
	_since += dt
	if _acc + 1e-6 < CHECK_S:
		return
	_acc = 0.0
	var p := get_tree().get_first_node_in_group("player") as Node3D
	if p == null:
		return
	var m := LaneRouter.mode_of_player(p)
	# a failed route is tried again only every REROUTE_S (a search that fails settles the whole loaded graph, P2-1068)
	if m != mode or route.is_empty() or _since >= REROUTE_S or (route.ok and _off_route(_player_pos(p)) > STRAY_M):
		_reroute()
	else:
		_draw(_player_pos(p), p)


func _reroute() -> void:
	var p := get_tree().get_first_node_in_group("player") as Node3D
	if p == null or target == Vector3.INF:
		return
	var t0 := Time.get_ticks_usec()
	mode = LaneRouter.mode_of_player(p)
	var heading: float = float(p.get("heading")) if mode != "foot" and "heading" in p else NAN
	var at := _player_pos(p)
	# what the loaded lanes reach (gps_reach.gd): a target they do not reach gets the route to the reached point nearest
	# it (`interim`), so the router never searches toward a place it cannot reach (P2-1068)
	var reach := Reach.toward(lanes, at, target, mode, heading)
	last_reach = {"bestM": snappedf(float(reach.bestM), 0.1) if is_finite(float(reach.bestM)) else null, "walked": int(reach.walked), "done": bool(reach.done)}
	if reach.ok and reach.done and float(reach.bestM) > REACHED_M:
		route = router.route_to(at, reach.best, mode, heading)
		route["interim"] = route.ok
		if route.ok:
			route.reason = "the loaded lanes do not reach the target yet: the route goes to the reached point nearest it"
	else:
		route = router.route_to(at, target, mode, heading)
		route["interim"] = false
	reroutes += 1
	reroute_ms = (Time.get_ticks_usec() - t0) / 1000.0
	_since = 0.0
	_draw(_player_pos(p), p)


static func _player_pos(p: Node3D) -> Vector3:
	return p.foot_position() if p.has_method("foot_position") else p.global_position


## The plan distance from `at` to the route line; the distance along the line to that point goes in `_along`.
func _off_route(at: Vector3) -> float:
	var pts: PackedVector3Array = route.get("points", PackedVector3Array())
	var best := INF
	var run := 0.0
	_along = 0.0
	var a2 := Vector2(at.x, at.z)
	for i in pts.size() - 1:
		var a := Vector2(pts[i].x, pts[i].z)
		var ab := Vector2(pts[i + 1].x, pts[i + 1].z) - a
		var l2 := ab.length_squared()
		var seg := sqrt(l2)
		var f := clampf((a2 - a).dot(ab) / l2, 0.0, 1.0) if l2 > 1e-6 else 0.0
		var d := a2.distance_to(a + ab * f)
		if d < best:
			best = d
			_along = run + seg * f
		run += seg
	return best


## The ribbon stand-in: one chevron (two quads in a V pointing along the route) every STEP_M.
func _draw(at: Vector3, p: Node3D = null) -> void:
	_ribbon.visible = chevrons_on()
	var pts: PackedVector3Array = route.get("points", PackedVector3Array())
	ribbon = PackedVector3Array()
	ribbon_dirs = PackedVector3Array()
	if pts.size() < 2:
		_ribbon.mesh = null
		return
	_off_route(at)
	var in_vehicle := p != null and mode != "foot"
	ribbon_scale = VEHICLE_SCALE if in_vehicle else Vector2.ONE
	start_m = _start_past(p, pts) if in_vehicle else AHEAD_M
	var base := WAYPOINT_COLOR if kind == "waypoint" else COLOR
	var verts := PackedVector3Array()
	var cols := PackedColorArray()
	var run := 0.0
	var next_d := _along + start_m
	var end_d := _along + RANGE_M
	for i in pts.size() - 1:
		var seg := pts[i].distance_to(pts[i + 1])
		if seg < 1e-4:
			continue
		var dir := (pts[i + 1] - pts[i]) / seg
		while next_d <= run + seg and next_d <= end_d:
			var q := pts[i].lerp(pts[i + 1], (next_d - run) / seg)
			# on foot it fades in from AHEAD_M; in a vehicle the first chevron past the auto is already strong
			var near_fade := clampf((next_d - _along - start_m + 4.0) / 12.0, 0.0, 1.0) if not in_vehicle else clampf(0.6 + (next_d - _along - start_m) / 15.0, 0.0, 1.0)
			var fade := near_fade * clampf((end_d - next_d) / 60.0, 0.0, 1.0)
			_chevron(verts, cols, q + Vector3.UP * LIFT_M, dir, Color(base, 0.92 * fade), ribbon_scale)
			ribbon.append(q)
			ribbon_dirs.append(dir)
			next_d += STEP_M
		run += seg
		if next_d > end_d:
			break
	if verts.is_empty():
		_ribbon.mesh = null
		return
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = verts
	arrays[Mesh.ARRAY_COLOR] = cols
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	mesh.surface_set_material(0, _mat)
	_ribbon.mesh = mesh


## The first distance ahead (m, from AHEAD_M to START_MAX_M) where a chevron is clear of the player's vehicle on screen
## at the camera in use, plus what the vehicle covers before the next draw (CHECK_S at its speed, and 20 percent).
## START_MAX_M (past a short route's end, so none is drawn) when the vehicle hides every point of the rest of the route.
func _start_past(p: Node3D, pts: PackedVector3Array) -> float:
	var cam := get_viewport().get_camera_3d() if is_inside_tree() else null
	if cam == null or p == null:
		return AHEAD_M
	if p.get_instance_id() != _box_id:
		_box_id = p.get_instance_id()
		_box = RouteView.body_box(p)
	var body := RouteView.body_screen(cam, p, _box)
	if not bool(body.ok):
		return AHEAD_M
	var lead := absf(float(p.get("speed")) if "speed" in p else 0.0) * CHECK_S * 1.2
	var d := AHEAD_M
	while d < START_MAX_M:
		var q: Dictionary = _at_along(pts, _along + d)
		if q.is_empty():
			return START_MAX_M  # the vehicle hides the whole rest of the route: no chevrons; the marker and the pin lead
		var item := RouteView.screen_box(cam, RouteView.chevron_points(q.at + Vector3.UP * LIFT_M, q.dir, VEHICLE_SCALE))
		if not RouteView.behind(item, body, START_PAD_PX):
			return minf(START_MAX_M, d + lead)
		d += 1.0 if d < 30.0 else 2.0
	return START_MAX_M


## The point and direction `d` metres along the route line, or {} past its end.
static func _at_along(pts: PackedVector3Array, d: float) -> Dictionary:
	var run := 0.0
	for i in pts.size() - 1:
		var seg := pts[i].distance_to(pts[i + 1])
		if seg < 1e-4:
			continue
		if run + seg >= d:
			return {"at": pts[i].lerp(pts[i + 1], clampf((d - run) / seg, 0.0, 1.0)), "dir": (pts[i + 1] - pts[i]) / seg}
		run += seg
	return {}


static func _chevron(verts: PackedVector3Array, cols: PackedColorArray, c: Vector3, dir: Vector3, col: Color, scale := Vector2.ONE) -> void:
	var f := Vector3(dir.x, 0.0, dir.z).normalized()
	var r := Vector3(-f.z, 0.0, f.x)
	var rise := Vector3(0.0, dir.y, 0.0)
	var half_w := 1.05 * scale.x
	var back := 1.25 * scale.y
	var thick := 0.6 * scale.y
	# the two arms of the V: tip at c, ends back and to each side, each arm `thick` long along the route
	for side: float in [-1.0, 1.0]:
		var tip := c
		var tip2 := c - f * thick
		var end := c - f * back + r * side * half_w + rise * -back
		var end2 := end - f * thick
		for q: Vector3 in [tip, end, end2, tip, end2, tip2]:
			verts.append(q)
			cols.append(col)
