## A damaged engine's smoke (P2-338, harness/design/VEHICLE_PLATFORM.md section 11, GAME.md "Vehicles and driving"):
## grey under 300 engine health, black under 150 and once it has stopped, rising from the bonnet's front shut line and
## running back over it (from
## the engine bay when the bonnet is gone). One CPUParticles3D of N particles in world space (a trail when moving), no
## shadow, lit by the scene. At most MAX_DRAWN cars
## draw theirs (the first to smoke; a car that stops smoking gives its place up).
## No class_name: loaded by path.
extends Node3D

const ExhaustFx := preload("res://vehicles/platform/exhaust_fx.gd")

const N := 24
const MAX_DRAWN := 3
const LIFE_S := 2.0
const HIDE_M := 80.0
const GREY := Color(0.55, 0.55, 0.55, 0.5)
const BLACK := Color(0.04, 0.04, 0.045, 0.78)

## Up off the bonnet and a little back over it, the way the air runs over it, in the car's frame (turned with the car
## each tick: the emitter itself is unturned at the world's origin).
const DIR := Vector3(0.0, 1.0, 0.25)

static var drawn: Array[Node3D] = []

var level := 0
## Fixes the level for the cost probe (-1: as the engine says).
var force := -1
var p: CPUParticles3D
var _tick := 0
var _half_w := 0.2


## Built over the bonnet's front edge: centre (this node's origin), half width across the car.
func build(half_w: float) -> void:
	p = CPUParticles3D.new()
	p.name = "Smoke"
	p.amount = N
	p.lifetime = LIFE_S
	p.local_coords = false
	p.emitting = false
	p.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	# the emitter stands at the world's origin, unturned, and emits in world space from points set each tick across the
	# bonnet where this node is: the column stays where it rose as the car drives on (a trail), and the direction is
	# turned with the car
	p.top_level = true
	p.emission_shape = CPUParticles3D.EMISSION_SHAPE_POINTS
	_half_w = half_w
	p.direction = DIR
	p.spread = 30.0
	p.initial_velocity_min = 0.35
	p.initial_velocity_max = 0.8
	p.gravity = Vector3(0, 0.6, 0)
	p.damping_min = 0.4
	p.damping_max = 0.7
	p.angle_min = -180.0
	p.angle_max = 180.0
	var sc := Curve.new()
	sc.add_point(Vector2(0, 0.25))
	sc.add_point(Vector2(1, 1))
	p.scale_amount_min = 0.45
	p.scale_amount_max = 0.7
	p.scale_amount_curve = sc
	var g := Gradient.new()
	g.set_color(0, Color(1, 1, 1, 0.0))
	g.set_color(1, Color(1, 1, 1, 0.0))
	g.add_point(0.12, Color(1, 1, 1, 1.0))
	g.add_point(0.55, Color(1.05, 1.05, 1.05, 0.6))
	p.color_ramp = g
	var quad := QuadMesh.new()
	quad.size = Vector2(1, 1)
	var mat := StandardMaterial3D.new()
	# lit by the scene (per vertex: four a quad), so it is grey by day and dark at night by the light that falls on it;
	# unshaded, it stood out pale against the night sky whatever its colour
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_PER_VERTEX
	mat.roughness = 1.0
	mat.metallic_specular = 0.0
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.vertex_color_use_as_albedo = true
	mat.billboard_mode = BaseMaterial3D.BILLBOARD_PARTICLES
	mat.albedo_texture = ExhaustFx._soft_dot()
	mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	mat.disable_receive_shadows = true
	# the scene's fog lifted the smoke toward its own colour: at night black smoke read paler than the sky
	mat.disable_fog = true
	quad.material = mat
	p.mesh = quad
	add_child(p)


## The engine's smoke level now (0 none, 1 grey, 2 black), each sim tick.
func step(lv: int) -> void:
	if p == null:
		return
	_tick += 1
	var want := force if force >= 0 else lv
	if want != level:
		level = want
		if level > 0 and not drawn.has(self):
			_trim()
			if drawn.size() < MAX_DRAWN:
				drawn.append(self)
		elif level == 0:
			drawn.erase(self)
	var on := level > 0 and drawn.has(self)
	if on and is_inside_tree():
		var g := global_transform
		p.global_transform = Transform3D.IDENTITY
		var pts := PackedVector3Array()
		for k in 5:
			pts.append(g * Vector3(_half_w * (float(k) / 2.0 - 1.0), 0.0, 0.0))
		p.emission_points = pts
		p.direction = (g.basis * DIR).normalized()
		# out of sight past HIDE_M from the camera
		var cam := get_viewport().get_camera_3d()
		on = cam == null or cam.global_position.distance_squared_to(g.origin) < HIDE_M * HIDE_M
	if p.emitting != on:
		p.emitting = on
	p.visible = on or p.emitting
	if on:
		var c := BLACK if level == 2 else GREY
		p.color = c


static func _trim() -> void:
	var keep: Array[Node3D] = []
	for d in drawn:
		if is_instance_valid(d) and d.is_inside_tree():
			keep.append(d)
	drawn = keep


func _exit_tree() -> void:
	drawn.erase(self)


func info() -> Dictionary:
	return {"level": ["none", "grey", "black"][level], "emitting": p.emitting if p != null else false, "particles": p.amount if p != null else 0,
		"shadow": p.cast_shadow if p != null else 0, "drawn": drawn.has(self), "drawnCars": drawn.size(), "force": force}
