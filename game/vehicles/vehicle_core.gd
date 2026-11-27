## The V2 vehicle's body (P2-357 split from vehicle.gd, one job per file): the tune and the per wheel state, setup()
## from a tune (mass, the collision box, the drawn body and wheels or a platform car's rig, the wheel rays, the
## platform suspension's table), staging (place, carry) and the read-outs. vehicle.gd extends it with the sim step.
## A node faces -Z at rotation 0: heading h has rotation.y = -h (north is -Z, east +X; no negative scale).
extends RigidBody3D

const Tune := preload("res://vehicles/vehicle_tune.gd")
const DriveInput := preload("res://vehicles/drive_input.gd")
const VehicleBody := preload("res://vehicles/vehicle_body.gd")
const Susp := preload("res://vehicles/platform/suspension.gd")
const PlatformCars := preload("res://vehicles/platform/platform_cars.gd")
const PlayerExtras := preload("res://vehicles/platform/player_extras.gd")
const CarDamage := preload("res://vehicles/platform/damage/car_damage.gd")
## What the body collides with: the world (1), vehicles (2) and characters on foot (4).
const MASK := 7
const SETTLE_REACH := 60.0  # how far below the wheel ray a settle looks for ground after place()
const SETTLE_UP := 2.5

@export var tune_path := "res://data/vehicles/car.tres"
## The player's vehicle reads the InputMap actions and joins the group "player"; others take controls().
@export var is_player := true
## Overrides the tune's paint when its alpha is above 0.
@export var body_color := Color(0, 0, 0, 0)

var tune: Tune
var input := DriveInput.new()
## Height of the ground under place() (the debug teleport and the streamed city set it before calling place).
var ground_y := 0.0
## Compass heading (0 north, PI/2 east) and the speed along it in m/s; a carried vehicle reports its path speed.
var heading: float:
	get:
		var f := -global_transform.basis.z
		return atan2(f.x, -f.z)
var speed: float:
	get:
		return _carry_speed if _carried else linear_velocity.dot(-global_transform.basis.z)
var health := 1000.0

## Script time of sim_step, for the cost per vehicle.
var cpu_us := 0
var cpu_ticks := 0
var contacts := 0
## Ticks in which a wheel was pushed to the end of its travel (past full bump with the platform suspension).
var bottomed := 0
## Wheel rays that missed on a mesh edge and hit 1 cm to the side.
var edge_retries := 0
var susp_len := PackedFloat32Array()
var susp_force := PackedFloat32Array()
## Where each wheel ray met the ground in the last step (world metres; unused for a wheel in the air: see wheel_contacts).
var wheel_hits := PackedVector3Array()
## The visual lean of the drawn body in radians, positive to the right (0 unless the tune has lean_max).
var lean := 0.0
## The platform suspension (P2-325, tune.axle_springs()): each wheel's compression from the ride position (m, positive
## in bump; a wheel in the air hangs at full droop), its spin (rad/s, positive rolling forward), the slip of its tread
## over the ground (m/s) and whether it is locked (1: the handbrake, or a brake past the grip). The rig and the sound
## read these. A hand written tune fills only wheel_spin, from the ground speed.
var susp_x := PackedFloat32Array()
var wheel_spin := PackedFloat32Array()
var wheel_slip := PackedFloat32Array()
var wheel_locked := PackedByteArray()
## The drive force each wheel's tyre put on the road this tick (N, after the grip circle; 0 on a wheel the engine does
## not drive). P2-447: the probes read which axle the engine drives.
var wheel_drive := PackedFloat32Array()

var _n := 0
var _hard := PackedVector3Array()
var _steers := PackedByteArray()
var _drives := PackedByteArray()
var _front := PackedByteArray()
var _hit := PackedByteArray()
var _r := PackedVector3Array()
var _nrm := PackedVector3Array()
var _spin := PackedFloat32Array()
var _query := PhysicsRayQueryParameters3D.new()
var _wheel_nodes: Array[Node3D] = []
## The axle centre of each drawn model wheel at rest, in Lean space (NAN when the wheel is the stand-in cylinder).
var _model_axle: Array[Vector3] = []
## The delivered model drawn for this vehicle ("" for the stand-in body).
var model_id := ""
var _lean_node: Node3D
## The visible running gear of a platform car (P2-326, platform/rig/rig.gd); null for a hand written tune.
var rig: RefCounted = null
var body_kit: RefCounted = null  # a platform car's assembled body pack (P2-329, platform/assembler.gd; vehicle_body.gd)
var extras: RefCounted = null  # the player's platform car only: exhaust and engine note (P2-328, platform/player_extras.gd)
var damage: RefCounted = null  # the player's platform car with a body pack only: hits, dents, health (P2-336, platform/damage/car_damage.gd)
var _built := false
var _stepped := false
var _settling := false
var _carried := false
var _carry_speed := 0.0
var _connected := false
## Where place() or carry() last put the body.
var _staged := Transform3D.IDENTITY
## The platform suspension per wheel (copied from the tune at setup): rate, preload, bump and rebound dampers, travel
## up and down, the anti-roll partner (-1 none) and bar rate, and the distance ahead of the rear axle (Ackermann).
var _axle_mode := false
var _k := PackedFloat64Array()
var _pre := PackedFloat64Array()
var _cb := PackedFloat64Array()
var _cr := PackedFloat64Array()
var _up := PackedFloat64Array()
var _down := PackedFloat64Array()
## The rate past full bump per wheel (Susp.solid_rate, P2-549).
var _solid := PackedFloat64Array()
## The tyre's climb over a step (P2-549, on with a tyre rate): per wheel the ground height its ray hit last tick (NAN:
## none yet) and how far the tyre's effective ground sits under the hit (m, < 0 climbing a step) or over it (> 0
## rolling off an edge, P2-563), the distance the centre has rolled past that edge, and the distance the wheels roll
## this tick.
var _env := false
var _gy := PackedFloat64Array()
var _env_e := PackedFloat64Array()
var _env_s := PackedFloat64Array()
var _env_step := 0.0
var _arb_of := PackedInt32Array()
var _arb_k := PackedFloat64Array()
var _ack := PackedFloat64Array()
var _iw := 1.0
## One RayCast3D per wheel at its hardpoint reaching _reach (P2-357: the step reads the hit without a Dictionary a ray),
## the hit of the last _ray in _cp and _cn, and each wheel's steer angle of this tick (its own Ackermann angle, once).
var _rays: Array[RayCast3D] = []
var _reach := PackedFloat64Array()
var _cp := Vector3.ZERO
var _cn := Vector3.UP
var _wsteer := PackedFloat64Array()
var _sj := Vector3.ZERO
var _st := Vector3.ZERO
var _braked := 0
## Wheel and engine damage (P2-338, platform/damage/wheel_damage.gd apply()): off for every car until it is damaged,
## so the undamaged step is the replay fixtures' exactly. Per wheel: the tyre step's extra angle (rad, steer sign), the
## drawn toe, the grip share, the flat's drop (m) and its extra rolling drag share; the share of its bias a bent wheel
## gives back hands off (its aligning moment against the free steering), the stock spring preloads, the engine's power
## share.
var _dmg_on := false
var _toe := PackedFloat64Array()
var _toe_vis := PackedFloat64Array()
var _gripk := PackedFloat64Array()
var _flatm := PackedFloat64Array()
var _flatd := PackedFloat64Array()
var _self_align := 0.0
var _flat_v0 := 20.0
var _align := 1.0
var _pre0 := PackedFloat64Array()
var _power := 1.0
var engine_dead := false


func _init() -> void:
	can_sleep = false


## Builds the body from a tune: mass, damping, the collision box, the body and wheel meshes.
func setup(t: Tune) -> void:
	tune = t
	_built = true
	health = t.health
	mass = t.mass
	center_of_mass_mode = RigidBody3D.CENTER_OF_MASS_MODE_CUSTOM
	center_of_mass = Vector3.ZERO
	inertia = t.inertia
	linear_damp_mode = RigidBody3D.DAMP_MODE_REPLACE
	linear_damp = t.linear_damp
	angular_damp_mode = RigidBody3D.DAMP_MODE_REPLACE
	angular_damp = t.angular_damp
	# static, not kinematic: Jolt moves a kinematic body to a new transform only in the next step, and the node reads the
	# old one back meanwhile (a teleport looked back to where it came from for a frame)
	freeze_mode = RigidBody3D.FREEZE_MODE_STATIC
	var pm := PhysicsMaterial.new()
	pm.friction = t.friction
	pm.bounce = t.bounce
	physics_material_override = pm
	collision_layer = 2
	# the world (1), other vehicles (2) and people on foot (4, on_foot.gd LAYER): a car stops against a person (P1-024)
	collision_mask = MASK
	var cs := CollisionShape3D.new()
	cs.name = "Box"
	var box := BoxShape3D.new()
	box.size = t.box_half * 2.0
	cs.shape = box
	cs.position = Vector3(0, t.box_y, 0)
	add_child(cs)
	_lean_node = Node3D.new()
	_lean_node.name = "Lean"
	_lean_node.position = Vector3(0, -t.ride_height(), 0)
	add_child(_lean_node)
	var built := VehicleBody.build(_lean_node, t, body_color)
	model_id = built.model_id
	var model_wheels: Array = built.wheels
	_n = t.wheels.size()
	for arr in [_hard, _r, _nrm, wheel_hits]:
		arr.resize(_n)
	for arr in [_steers, _drives, _front, _hit]:
		arr.resize(_n)
	for arr in [_spin, susp_len, susp_force, susp_x, wheel_spin, wheel_slip, wheel_drive]:
		arr.resize(_n)
	wheel_locked.resize(_n)
	for i in _n:
		var w: Array = t.wheels[i]
		_hard[i] = Vector3(w[0], w[1], w[2])
		_steers[i] = 1 if w[3] else 0
		_drives[i] = 1 if w[4] else 0
		_front[i] = 1 if float(w[2]) < 0.0 else 0
		susp_len[i] = t.rest
	# a platform car draws its running gear: the rig's hubs are the wheel nodes (P2-326)
	rig = VehicleBody.rig_for(_lean_node, t, _model_axle)
	_wheel_nodes = rig.hubs if rig != null else VehicleBody.wheels(_lean_node, t, _hard, model_wheels, model_id, _model_axle)
	_query.collision_mask = 1
	_setup_axles(t)
	_wsteer.resize(_n)
	_wsteer.fill(0.0)
	_reach.resize(_n)
	for i in _n:
		# the reach as the old query had it: rest + radius, or rest + full droop + radius per axle
		_reach[i] = t.rest + _down[i] + t.radius if _axle_mode else t.rest + t.radius
		# P2-563: with the tyre's envelope the ray reaches a tyre radius further, so a wheel rolling off an edge sees
		# the ground below it (a hit past full droop still hangs the wheel, as a miss did)
		if _env:
			_reach[i] += t.radius
		var ray := RayCast3D.new()
		ray.name = "Ray%d" % i
		ray.enabled = false
		ray.collision_mask = 1
		ray.position = _hard[i]
		ray.target_position = Vector3(0, -_reach[i], 0)
		add_child(ray)
		_rays.append(ray)


## The platform suspension's per wheel numbers (P2-325); a hand written tune keeps the old spring (_axle_mode false).
func _setup_axles(t: Tune) -> void:
	var tb := Susp.wheel_table(t, _hard, _steers)
	_axle_mode = tb.on
	_iw = tb.inertia
	_k = tb.rate
	_pre = tb.preload
	_pre0 = (tb.preload as PackedFloat64Array).duplicate()
	_cb = tb.bump
	_cr = tb.rebound
	_up = tb.up
	_down = tb.down
	_solid = tb.solid
	_env = _axle_mode and t.tyre_rate > 0.0
	_gy.resize(_n)
	_gy.fill(NAN)
	_env_e.resize(_n)
	_env_e.fill(0.0)
	_env_s.resize(_n)
	_env_s.fill(0.0)
	_arb_of = tb.arb_of
	_arb_k = tb.arb_k
	_ack = tb.ack


## Staging: stands the vehicle on the ground at x, z (ground_y, or `y` when given), facing a compass heading, at rest.
## The body is frozen until the next tick finds the ground under it, so it never falls while the ground streams in.
func place(x: float, z: float, h: float = NAN, y: float = NAN) -> void:
	if not is_nan(y):
		ground_y = y
	var hd := heading if is_nan(h) else h
	var ride := tune.ride_height() if tune != null else 0.0
	freeze = true
	_put(Transform3D(Basis(Vector3.UP, -hd), Vector3(x, ground_y + ride, z)))
	input.reset()
	_carried = false
	_carry_speed = 0.0
	_settling = true
	lean = 0.0
	# staging: the next hit is the ground, not a step (P2-549)
	_gy.fill(NAN)
	_env_e.fill(0.0)
	# staging moves the springs at once: no kerb strike read from it (P2-338)
	if damage != null:
		damage.hush()
	reset_physics_interpolation()


## Scripted motion for perf and stream probes (never in a milestone): the ground point, heading and speed of a path.
func carry(ground: Vector3, h: float, speed_ms: float) -> void:
	freeze = true
	_settling = false
	_carried = true
	_carry_speed = speed_ms
	ground_y = ground.y
	_put(Transform3D(Basis(Vector3.UP, -h), ground + Vector3(0, tune.ride_height(), 0)))


## Moves the body at once, node and physics server alike, and stops it (staging only). The server is told directly: a
## node transform set on a rigid body is overwritten by the next state sync when the server did not take it.
func _put(xf: Transform3D) -> void:
	_staged = xf
	global_transform = xf
	linear_velocity = Vector3.ZERO
	angular_velocity = Vector3.ZERO
	if is_inside_tree():
		PhysicsServer3D.body_set_state(get_rid(), PhysicsServer3D.BODY_STATE_TRANSFORM, xf)
		PhysicsServer3D.body_set_state(get_rid(), PhysicsServer3D.BODY_STATE_LINEAR_VELOCITY, Vector3.ZERO)
		PhysicsServer3D.body_set_state(get_rid(), PhysicsServer3D.BODY_STATE_ANGULAR_VELOCITY, Vector3.ZERO)


## Where the vehicle meets the ground at rest (what state().player.pos reports): the origin less the ride height.
func foot_position() -> Vector3:
	return global_position - global_transform.basis.y * tune.ride_height()


func fwd() -> Vector3:
	return -global_transform.basis.z


func kmh() -> float:
	return speed * 3.6


func wheel_count() -> int:
	return _n


## The ground points of the wheels that touched in the last step (world metres).
func wheel_contacts() -> PackedVector3Array:
	var out := PackedVector3Array()
	for i in _n:
		if _hit[i] == 1:
			out.append(wheel_hits[i])
	return out


func contact_count() -> int:
	return contacts


## Roll of the physics body in degrees, positive when the right side is down.
func roll_deg() -> float:
	return rad_to_deg(asin(clampf(-global_transform.basis.x.y, -1.0, 1.0)))


func is_settled() -> bool:
	return not _settling and not freeze


## Controls for a vehicle that is not the player's (AI, probes): pedals 0..1, steer -1..1.
func controls(th: float, br: float, st: float, hb: bool = false) -> void:
	input.throttle_in = th
	input.brake_in = br
	input.steer_in = st
	input.handbrake_in = hb
