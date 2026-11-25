## The car bay (P2-326, harness/design/VEHICLE_PLATFORM.md section 10, scene id `carbay`): where a platform car is
## judged. A cast concrete pad with an inspection pit under the car (the bay_under view looks up from it, by a pit lamp),
## a test strip running north for the drive checks, the game's light (the style runner restyles the environment and the
## sun), a 1.7 m reference figure, and the player's car: suv_mule (the ladder_suv chassis, the mule box body), staged at
## the bay facing north with its wheels either side of the pit. The bare rolling chassis shows by default (the body is
## hidden); view {body: true} shows it.
## - view(name, opts): the fixed views of section 10, posed from the car where it stands (its ground point and heading).
## - block(at, h): a block of h metres under one wheel (fl, fr, rl, rr), a stand across the pit under the frame
##   (frame, h is its top), or none; the car is staged at the bay again and settles by physics.
## The pit cover is a collider only, flush with the pad: the vehicle's staging ray finds the floor there (the wheels
## straddle the pit, they never meet it). Coordinates: east +X, north -Z, up +Y, metres. Loaded with debug
## load('carbay') or --scene=carbay (game/core/game_args.gd SCENES). The hook car(cmd) drives it (game/debug/car_probe.gd).
extends Node3D

const Vehicle := preload("res://vehicles/vehicle.gd")
const PlatformCars := preload("res://vehicles/platform/platform_cars.gd")
const PM := preload("res://world/props/prop_mesh.gd")
const Lib := preload("res://render/materials/material_library.gd")
const Kit := preload("res://scenes/standin/kit.gd")
const Geo := preload("res://scenes/standin/geo.gd")
const ChaseCamera := preload("res://camera/chase_camera.gd")

const CAR := "suv_mule"
## The pit: half width across (the mule's tyres stand 0.61 m out), half length, depth.
const PIT := Vector3(0.52, 1.2, 3.0)
const PAD := 20.0
const STRIP_END := -420.0
const BLOCK_M := 0.42
## The fixed views: [eye, target] in the car's frame (right +X, up +Y, back +Z; from its ground point), vertical fov.
## bay_zebra_* are the stripe views: the assembled body's paint shows the stripe test there (P2-329, vehicle_p zebra).
const VIEWS := {
	"bay_front": [Vector3(0.0, 1.0, -5.4), Vector3(0.0, 0.5, 0.0), 42.0],
	"bay_rear": [Vector3(0.0, 1.0, 5.4), Vector3(0.0, 0.5, 0.0), 42.0],
	"bay_side": [Vector3(-5.8, 0.75, 0.1), Vector3(0.0, 0.5, 0.1), 42.0],
	"bay_top": [Vector3(0.0, 9.0, 0.02), Vector3(0.0, 0.0, 0.0), 40.0],
	"bay_front34": [Vector3(-4.4, 1.7, -4.6), Vector3(0.0, 0.45, 0.0), 45.0],
	"bay_rear34": [Vector3(4.4, 1.7, 4.6), Vector3(0.0, 0.45, 0.0), 45.0],
	"bay_front34_r": [Vector3(4.4, 1.7, -4.6), Vector3(0.0, 0.45, 0.0), 45.0],
	"bay_rear34_l": [Vector3(-4.4, 1.7, 4.6), Vector3(0.0, 0.45, 0.0), 45.0],
	"bay_wheel_fl": [Vector3(-1.85, 0.5, -0.62), Vector3(-0.68, 0.33, -1.25), 50.0],
	"bay_lamp_fl": [Vector3(-1.6, 0.95, -3.6), Vector3(-0.65, 0.8, -2.2), 45.0],
	"bay_gap_door": [Vector3(-1.9, 1.1, -0.3), Vector3(-0.91, 1.0, -0.3), 45.0],
	"bay_cabin": [Vector3(1.45, 1.25, -0.2), Vector3(-0.2, 1.0, 0.0), 60.0],
	"bay_under": [Vector3(-0.2, -0.3, 2.85), Vector3(0.05, 0.9, 0.9), 76.0],
	"bay_zebra_side": [Vector3(-5.8, 0.75, 0.1), Vector3(0.0, 0.5, 0.1), 42.0],
	"bay_zebra_front34": [Vector3(-4.4, 1.7, -4.6), Vector3(0.0, 0.45, 0.0), 45.0],
}

var car: RigidBody3D
var cam: Camera3D
var chase: Camera3D
var view_name := ""
var _block: Node3D


func _ready() -> void:
	_environment()
	_ground()
	_figure()
	car = Vehicle.new()
	car.name = "Car"
	car.tune_path = PlatformCars.path_of(CAR)
	add_child(car)
	cam = Camera3D.new()
	cam.name = "BayCamera"
	cam.near = 0.03
	cam.far = 1500.0
	add_child(cam)
	chase = ChaseCamera.new()
	chase.name = "ChaseCamera"
	chase.fov = 70.0
	chase.near = 0.1
	chase.far = 3000.0
	chase.target_path = NodePath("../Car")
	add_child(chase)
	set_body(false)
	view("bay_front34")


## The ground under x, z (the pad; the pit cover over the pit): the vehicle probes stage on it.
func ground_y(x: float, z: float, from_y: float = 20.0) -> float:
	var q := PhysicsRayQueryParameters3D.create(Vector3(x, from_y, z), Vector3(x, -5.0, z), 1)
	var hit := get_world_3d().direct_space_state.intersect_ray(q)
	return NAN if hit.is_empty() else float(hit.position.y)


## Shows or hides the drawn body (the bare rolling chassis when hidden). Answers whether a body was found.
func set_body(on: bool) -> bool:
	var v := player()
	if v == null:
		return false
	var lean := v.get_node_or_null("Lean")
	var found := false
	for nm in ["Body", "Cabin", "Glass", "BodyParts"]:
		var n := lean.get_node_or_null(nm) if lean != null else null
		if n != null:
			(n as Node3D).visible = on
			found = true
	return found


## The player's vehicle (vehicle('use') may have swapped it).
func player() -> RigidBody3D:
	for p in get_tree().get_nodes_in_group("player"):
		if p is RigidBody3D and p.has_method("foot_position"):
			return p
	return car


## Poses the bay camera for a fixed view (or makes the chase camera current for bay_chase). Answers the pose.
func view(name: String, opts := {}) -> Dictionary:
	if opts.has("body"):
		set_body(bool(opts.body))
	var v := player()
	view_name = name
	var kit: RefCounted = v.get("body_kit")
	if kit != null:
		kit.set_zebra(name.begins_with("bay_zebra_"))
	if name == "bay_chase":
		chase.current = true
		return {"view": name, "camera": "chase"}
	if not VIEWS.has(name):
		return {"error": "unknown view %s (%s, bay_chase)" % [name, ", ".join(VIEWS.keys())]}
	var spec: Array = VIEWS[name]
	var foot: Vector3 = v.foot_position()
	var h: float = v.heading
	var frame := Transform3D(Basis(Vector3.UP, -h), foot)
	var eye: Vector3 = frame * (spec[0] as Vector3)
	var at: Vector3 = frame * (spec[1] as Vector3)
	cam.fov = float(spec[2])
	cam.global_position = eye
	cam.look_at(at, Vector3.UP if absf((at - eye).normalized().y) < 0.995 else Vector3.FORWARD)
	cam.current = true
	return {"view": name, "eye": [eye.x, eye.y, eye.z], "target": [at.x, at.y, at.z], "fov": spec[2]}


## Puts a block under a wheel (fl, fr, rl, rr), a stand across the pit under the frame (frame), or none, and stages
## the car at the bay facing north; the physics settles it. Answers {at, h} or {error}.
func block(at: String, h: float) -> Dictionary:
	if _block != null:
		_block.queue_free()
		remove_child(_block)
		_block = null
	var v := player()
	var t: Resource = v.tune
	var ride: float = t.ride_height()
	var lo := Vector3.ZERO
	var hi := Vector3.ZERO
	var idx := {"fl": 0, "fr": 1, "rl": 2, "rr": 3}
	if idx.has(at):
		var w: Array = t.wheels[idx[at]]
		var c := Vector3(float(w[0]), 0.0, float(w[2]))
		lo = c - Vector3(0.2, 0.0, 0.24)
		hi = c + Vector3(0.2, h, 0.24)
	elif at == "frame":
		# across the pit between the axles, under the collision box bottom (the frame rails' bottom)
		lo = Vector3(-PIT.x - 0.22, 0.0, -BLOCK_M)
		hi = Vector3(PIT.x + 0.22, h, BLOCK_M)
	elif at != "none":
		return {"error": "block(at): at is fl, fr, rl, rr, frame or none, not %s" % at}
	if at != "none":
		_block = Node3D.new()
		_block.name = "Block"
		var m := PM.new()
		m.use("concrete_precast")
		m.box(lo, hi, 0.01, false, true)
		var mesh := m.mesh()
		mesh.surface_set_material(0, Lib.surface("concrete_precast", {"tone": Color("#9a958c"), "wear": 0.6}))
		var mi := MeshInstance3D.new()
		mi.mesh = mesh
		_block.add_child(mi)
		var sb := StaticBody3D.new()
		sb.add_child(_collider(lo, hi))
		_block.add_child(sb)
		add_child(_block)
	v.place(0.0, 0.0, 0.0, 0.0)
	return {"at": at, "h": h, "lo": [lo.x, lo.y, lo.z], "hi": [hi.x, hi.y, hi.z], "rideM": ride}


func _environment() -> void:
	var env := Environment.new()
	var sky := Sky.new()
	sky.sky_material = ProceduralSkyMaterial.new()
	env.background_mode = Environment.BG_SKY
	env.sky = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	var we := WorldEnvironment.new()
	we.name = "Environment"
	we.environment = env
	# no full-screen heat shimmer in the bay (P2-329): that pass redraws the opaque picture over car glass wherever far
	# ground shows through it (stylised_b.gd; the exhaust's own shimmer stays)
	we.set_meta("no_heat_shimmer", true)
	add_child(we)
	var sun := DirectionalLight3D.new()
	sun.name = "Sun"
	sun.rotation = Vector3(deg_to_rad(-52), deg_to_rad(-38), 0)
	sun.shadow_enabled = true
	sun.directional_shadow_max_distance = 120.0
	add_child(sun)
	# the inspection pit's work lamp (the sun never reaches under the car)
	var lamp := OmniLight3D.new()
	lamp.name = "PitLamp"
	lamp.position = Vector3(0.0, -0.75, 0.6)
	lamp.light_color = Color(1.0, 0.93, 0.82)
	lamp.light_energy = 1.6
	lamp.omni_range = 3.2
	add_child(lamp)


## The pad round the pit, the pit's walls and floor, the strip north; one collider per piece and the pit cover.
func _ground() -> void:
	var m := PM.new()
	m.use("concrete_cast")
	var d := -PIT.y - 0.2
	var pieces := [
		[Vector3(-PAD, d, -PAD), Vector3(-PIT.x, 0.0, PAD)], [Vector3(PIT.x, d, -PAD), Vector3(PAD, 0.0, PAD)],
		[Vector3(-PIT.x, d, -PAD), Vector3(PIT.x, 0.0, -PIT.z)], [Vector3(-PIT.x, d, PIT.z), Vector3(PIT.x, 0.0, PAD)],
		[Vector3(-PIT.x, d, -PIT.z), Vector3(PIT.x, -PIT.y, PIT.z)],
		[Vector3(-8.0, -0.2, STRIP_END), Vector3(8.0, 0.0, -PAD)],
	]
	var body := StaticBody3D.new()
	body.name = "GroundBody"
	for p: Array in pieces:
		m.box(p[0], p[1], 0.0, false, true)
		body.add_child(_collider(p[0], p[1]))
	body.add_child(_collider(Vector3(-PIT.x, -0.02, -PIT.z), Vector3(PIT.x, 0.0, PIT.z)))
	add_child(body)
	var mesh := m.mesh()
	mesh.surface_set_material(0, Lib.surface("concrete_cast", {"tone": Color("#a39d92"), "tone2": Color("#958f84"), "wear": 0.45}))
	var mi := MeshInstance3D.new()
	mi.name = "Pad"
	mi.mesh = mesh
	add_child(mi)


## The 1.7 m reference figure beside the car's right side, facing it (behind the car in the left side views).
func _figure() -> void:
	var s := Geo.Sink.new()
	var rng := RandomNumberGenerator.new()
	rng.seed = 326
	Kit.person(s, rng, {"height": 1.70, "skin": Color("#8d5a3b"), "top": Color("#7a8a99"), "bottom": Color("#3b3a36"), "saree": false})
	var mi := MeshInstance3D.new()
	mi.name = "Figure"
	mi.mesh = s.to_mesh(Kit.materials())
	mi.transform = Kit.at(Vector3(1.8, 0.0, 0.9), PI * 0.5)
	add_child(mi)


func _collider(lo: Vector3, hi: Vector3) -> CollisionShape3D:
	var cs := CollisionShape3D.new()
	var bx := BoxShape3D.new()
	bx.size = hi - lo
	cs.shape = bx
	cs.position = (lo + hi) * 0.5
	return cs
