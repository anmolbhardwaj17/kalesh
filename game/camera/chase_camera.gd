## The vehicle chase camera (GAME.md "Movement and camera feel"). P2-543 lowered the old game's rig toward a GTA V or
## Watch Dogs 2 chase (STYLE_BIBLE "Vehicle camera"): far chase 6.8 m behind and 1.9 m up, near chase 4.8 m and 1.65 m,
## look-ahead 4.0 and 3.2 m at 1 m over the vehicle origin (about 4.5 degrees down, was 8); with speed it pulls back,
## drops a little, looks further ahead and widens the FOV from 70 by up to 21 degrees.
## Position and look follow with frame-rate independent lerps, the horizontal lag is capped, the camera never goes under
## 0.5 m above the vehicle, and a ray from a pivot over the roof pulls it in front of walls (it never sits inside
## geometry) and lifts it over the roof when that brings it close. C (pad Back) cycles the views: near chase ("close"),
## far chase ("wide"), bonnet and cockpit (P2-543, mount_views.gd: on the body, inside the vehicle's own hull, never in
## the world's); the two chase views blend over 0.6 s on an arc over the roof, a cut to or from a mounted view is
## instant. V looks back while held (from the near chase rig in a mounted view). The choice is kept per vehicle kind
## (car, suv, auto, scooter: `by_kind`) on this node, so it survives getting out and back in. A sudden stop above
## 16 km/h shakes the chase a little. Follows on _physics_process after the vehicle (process_physics_priority 10).
## A new target (another vehicle) snaps the camera to it in the view kept for its kind, else the view its tune names
## (`camera_view`: the auto starts close).
## A platform car's body may carry camera hints (P2-342: the tune's meta `camera_rigs`, platform_cars.gd camera_rigs):
## its own [back, up, look-ahead] of each chase view, so a tall body gets the same view over its roof; other vehicles
## keep the exported rigs.
extends Camera3D

const MountViews := preload("res://camera/mount_views.gd")
## The C cycle (P2-543): near chase, far chase, bonnet, cockpit.
const CYCLE: Array[String] = ["close", "wide", "bonnet", "cockpit"]
const CHASE: Array[String] = ["close", "wide"]
const ALL_LAYERS := 0xFFFFF

@export var target_path: NodePath
## [back, up, look-ahead] of each chase view.
@export var wide := Vector3(6.8, 1.9, 4.0)
@export var close := Vector3(4.8, 1.65, 3.2)
## At full speed: added distance, height change, added look-ahead.
@export var at_speed := Vector3(0.3, -0.2, 3.0)
## The mounted views' FOV at rest and its widening at full speed.
@export var mount_fov := 72.0
@export var mount_fov_gain := 8.0
## Speed (km/h) at which the speed effects reach full strength.
@export var full_kmh := 130.0
@export var base_fov := 70.0
@export var fov_gain := 21.0
## Per 1/60 s frame.
@export var pos_lerp := 0.16
@export var look_lerp := 0.22
@export var max_horizontal := 9.3
@export var floor_above := 0.5
@export var blend_s := 0.6
@export var blend_lift := 0.8
## The pivot the wall ray starts from, above the vehicle origin, and the gap kept to a wall.
@export var pivot_up := 1.4
@export var wall_margin := 0.35
## When a wall pulls the camera closer than wall_keep to the pivot, it rises by the shortfall (at most wall_lift_max).
@export var wall_keep := 4.0
@export var wall_lift_max := 3.0
@export var shake_kmh := 16.0
@export var shake_max := 0.2

var view := "wide"
var looking_back := false
## The view kept per vehicle kind (mount_views.gd kind_of): the player's last choice in that kind of vehicle.
var by_kind := {}
## The kind of the vehicle followed now.
var kind := ""
## The last pull-in by a wall: 1 when free, smaller when a wall moved the camera in.
var wall_free := 1.0

var _look := Vector3.ZERO
var _blend := 1.0
var _from := Vector3.ZERO
var _last_kmh := 0.0
var _shake := 0.0
var _shake_t := 0.0
var _fresh := true
var _sphere := PhysicsShapeQueryParameters3D.new()
var _target_id := 0
var _wide := Vector3.ZERO
var _close := Vector3.ZERO


func _ready() -> void:
	process_physics_priority = 10
	fov = base_fov
	var s := SphereShape3D.new()
	s.radius = 0.2
	_sphere.shape = s
	_sphere.collision_mask = 1
	follow(1.0 / 60.0)


func _physics_process(delta: float) -> void:
	_read_keys()
	follow(delta)


func target() -> Node3D:
	return get_node_or_null(target_path) as Node3D


## Switches to a view of CYCLE and keeps it for the vehicle kind followed now.
func set_view(v: String) -> void:
	if not (v in CYCLE):
		return
	if kind != "":
		by_kind[kind] = v
	if v == view:
		return
	var both_chase := view in CHASE and v in CHASE
	view = v
	if both_chase:
		_blend = 0.0
		_from = global_position
	else:
		_blend = 1.0
		_fresh = true


## The next view of the C cycle.
func cycle_view() -> void:
	set_view(CYCLE[(CYCLE.find(view) + 1) % CYCLE.size()])


func is_mounted() -> bool:
	return not (view in CHASE)


## C is read per drawn frame (a tap held for a frame or two may span no physics tick under load); on foot C crouches,
## so only the camera that draws reads it.
func _process(_delta: float) -> void:
	if current and InputMap.has_action("camera_view") and Input.is_action_just_pressed("camera_view"):
		cycle_view()


func _read_keys() -> void:
	looking_back = current and InputMap.has_action("look_back") and Input.is_action_pressed("look_back")


## Snaps to the rig at once on the next follow (after a teleport or a scene start).
func snap() -> void:
	_fresh = true


func follow(dt: float) -> void:
	var car := target()
	if car == null:
		return
	if car.get_instance_id() != _target_id:
		_target_id = car.get_instance_id()
		_fresh = true
		_blend = 1.0
		var t = car.get("tune")
		kind = MountViews.kind_of(car)
		if by_kind.has(kind):
			view = str(by_kind[kind])
		elif t != null and "camera_view" in t and str(t.camera_view) in CYCLE:
			view = str(t.camera_view)
		_wide = wide
		_close = close
		if t is Resource and (t as Resource).has_meta("camera_rigs"):
			var rigs: Dictionary = (t as Resource).get_meta("camera_rigs")
			_wide = rigs.get("wide", wide)
			_close = rigs.get("close", close)
	var b := car.global_transform.basis
	var p := car.global_position
	var flat := -b.z
	flat.y = 0.0
	if flat.length_squared() < 1e-6:
		flat = Vector3.FORWARD
	flat = flat.normalized()
	var kmh: float = absf(float(car.speed)) * 3.6 if "speed" in car else 0.0
	var s := smoothstep(0.0, 1.0, clampf(kmh / full_kmh, 0.0, 1.0))
	if is_mounted() and not looking_back:
		_last_kmh = kmh
		_shake = 0.0
		wall_free = 1.0
		_fresh = true
		global_transform = MountViews.view_xform(car, view)
		fov = mount_fov + mount_fov_gain * s
		var clear := view == "cockpit" and MountViews.tag_glass(car)
		cull_mask = ALL_LAYERS & ~MountViews.GLASS_LAYER if clear else ALL_LAYERS
		return
	cull_mask = ALL_LAYERS
	var rig := (_wide if view == "wide" else _close) + at_speed * s
	var dir := -flat if looking_back else flat
	var want := p - dir * rig.x + Vector3.UP * rig.y
	# pulled in by a wall (last frame), the look point comes back toward the vehicle so it stays in the frame
	var look_at_pt := p + dir * (rig.z * wall_free) + Vector3.UP * 1.0
	var k_pos := 1.0 - pow(1.0 - pos_lerp, dt * 60.0)
	var k_look := 1.0 - pow(1.0 - look_lerp, dt * 60.0)
	var pos := want
	if _fresh or looking_back:
		_look = look_at_pt
		_fresh = false
	else:
		pos = global_position.lerp(want, k_pos)
		_look = _look.lerp(look_at_pt, k_look)
	# view change: an arc from where the camera was, lifted over the roof
	if _blend < 1.0:
		_blend = minf(1.0, _blend + dt / blend_s)
		var e := smoothstep(0.0, 1.0, _blend)
		pos = _from.lerp(pos, e) + Vector3.UP * (sin(e * PI) * blend_lift)
	# horizontal lag cap
	var off := pos - p
	var h := Vector2(off.x, off.z)
	if h.length() > max_horizontal:
		h = h.normalized() * max_horizontal
		pos = Vector3(p.x + h.x, pos.y, p.z + h.y)
	# never under the floor over the vehicle
	pos.y = maxf(pos.y, p.y + floor_above)
	# impact shake on a sudden stop
	if _last_kmh - kmh > shake_kmh * dt * 60.0 and _last_kmh > shake_kmh:
		_shake = minf(shake_max, (_last_kmh - kmh) * 0.01)
		_shake_t = 0.0
	_last_kmh = kmh
	if _shake > 0.001:
		_shake_t += dt
		pos += Vector3(sin(_shake_t * 61.0), sin(_shake_t * 47.0 + 1.0), 0.0) * _shake
		_shake *= pow(0.02, dt)
		pos.y = maxf(pos.y, p.y + floor_above)
	pos = _clear_of_walls(p, pos)
	global_position = pos
	if pos.distance_squared_to(_look) > 0.01:
		look_at(_look, Vector3.UP)
	fov = base_fov + fov_gain * s


## Pulls the camera in toward a pivot over the roof when anything is between them: a 0.2 m sphere is swept from the
## pivot to the wanted spot (so a ray grazing a wall top cannot pass), and the camera stops short of the first contact.
## Pulled in close it rises over the vehicle (swept again). A start inside geometry leaves it just over the pivot.
func _clear_of_walls(car_pos: Vector3, want: Vector3) -> Vector3:
	var world := get_world_3d()
	if world == null:
		return want
	var space := world.direct_space_state
	if space == null:
		return want
	var pivot := car_pos + Vector3.UP * pivot_up
	wall_free = 1.0
	var d := pivot.distance_to(want)
	var safe := _sweep(space, pivot, want)
	if safe >= 1.0:
		return want
	var keep := maxf(0.0, safe * d - wall_margin)
	wall_free = keep / maxf(0.001, d)
	var out := pivot + (want - pivot) / maxf(0.001, d) * keep
	out.y = maxf(out.y, car_pos.y + floor_above)
	# pulled in close: rise over the vehicle and look down at it rather than hug the roof
	var lift := clampf(wall_keep - keep, 0.0, wall_lift_max)
	if lift > 0.01:
		var up_to := out + Vector3.UP * lift
		var up_safe := _sweep(space, pivot, up_to)
		out = pivot.lerp(up_to, maxf(0.0, up_safe - wall_margin / maxf(0.001, pivot.distance_to(up_to))))
		out.y = maxf(out.y, car_pos.y + floor_above)
	return out


## Share (0..1) of the way from a to b a 0.2 m sphere can move before it touches the world (layer 1).
func _sweep(space: PhysicsDirectSpaceState3D, a: Vector3, b: Vector3) -> float:
	_sphere.transform = Transform3D(Basis.IDENTITY, a)
	_sphere.motion = b - a
	var r := space.cast_motion(_sphere)
	if r.size() < 2:
		return 1.0
	return clampf(r[0], 0.0, 1.0)
