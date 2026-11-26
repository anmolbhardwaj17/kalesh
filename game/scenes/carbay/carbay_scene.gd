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
const Loft := preload("res://vehicles/platform/body/loft.gd")
const Curve2 := preload("res://vehicles/platform/body/loft_curve.gd")
const STRIPE := preload("res://vehicles/platform/body/stripe.gdshader")
const BODY_SHADER := preload("res://vehicles/shaders/vehicle_p.gdshader")
const Row := preload("res://scenes/carbay/carbay_row.gd")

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
	# P2-333, P2-334: the tail lamp close (1 to 3 m), the head lamps' pool on the pad ahead, the left mirror close
	"bay_lamp_rl": [Vector3(-1.6, 0.95, 3.6), Vector3(-0.65, 0.8, 2.2), 45.0],
	"bay_pool": [Vector3(0.0, 2.6, 2.0), Vector3(0.0, 0.0, -9.0), 55.0],
	"bay_mirror_l": [Vector3(-1.75, 1.35, -1.75), Vector3(-0.95, 1.0, -0.85), 45.0],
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
## The lofted skin on show (show_loft), in place of the car, on four axle stands.
var loft_node: Node3D
## The test row of a platform car's versions (P2-330, carbay_row.gd), made by make_row.
var row: Node3D


func _ready() -> void:
	_environment()
	_ground()
	_figure()
	_yard_lamp()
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


## Poses the bay camera for a fixed view (or makes the chase camera current for bay_chase); opts {eye, target, fov} in
## the car's frame pose it anywhere (the close views). Answers the pose.
func view(name: String, opts := {}) -> Dictionary:
	if opts.has("body"):
		set_body(bool(opts.body))
	if loft_node != null:
		var mi := loft_node.get_node("Skin") as MeshInstance3D
		var zebra := name.begins_with("bay_zebra_") or bool(opts.get("zebra", false))
		mi.material_override = _loft_mat(zebra)
	var v := player()
	view_name = name
	# the pit's work lamp only for the view from the pit (P2-460): lit for every view, it lit the bumpers and the pad
	# round the car from below at night (the milky smear under the rear bumper, p2341_tail_close_night)
	var pit := get_node_or_null("PitLamp") as Light3D
	if pit != null:
		pit.visible = name.begins_with("bay_under")
	if name.begins_with("bay_row") or name.begins_with("bay_lod_"):
		if row == null:
			return {"error": "no row: car('row') first"}
		(row as Node3D).visible = true
		return row.view(name, cam)
	if row != null:
		(row as Node3D).visible = false
	var kit: RefCounted = v.get("body_kit")
	if kit != null:
		kit.set_zebra(name.begins_with("bay_zebra_"))
	if name == "bay_chase":
		chase.current = true
		return {"view": name, "camera": "chase"}
	# a body pack's camera hint for this view (P2-332: the close views of a body's own shut line and arch)
	if kit != null and (kit.pack.mounts as Dictionary).has("view_" + name):
		var hm: Dictionary = kit.pack.mounts["view_" + name]
		var lx: Transform3D = (v.get_node("Lean") as Node3D).global_transform
		var e: Vector3 = lx * ((hm.pos as Vector3) + kit.offset)
		var tg: Vector3 = lx * ((hm.at as Vector3) + kit.offset)
		cam.fov = float(hm.get("fov", 45.0))
		cam.global_position = e
		cam.look_at(tg, Vector3.UP)
		cam.current = true
		return {"view": name, "eye": [e.x, e.y, e.z], "target": [tg.x, tg.y, tg.z], "fov": cam.fov, "hint": true}
	if not VIEWS.has(name):
		return {"error": "unknown view %s (%s, bay_chase)" % [name, ", ".join(VIEWS.keys())]}
	var spec: Array = VIEWS[name]
	# a custom pose in the car's frame (P2-335: the close views for brand marks), {eye, target, fov}
	if opts.get("eye") is Array and opts.get("target") is Array:
		var oe: Array = opts.eye
		var ot: Array = opts.target
		spec = [Vector3(float(oe[0]), float(oe[1]), float(oe[2])), Vector3(float(ot[0]), float(ot[1]), float(ot[2])), float(opts.get("fov", spec[2]))]
	var foot: Vector3 = v.foot_position()
	var h: float = v.heading
	var frame := Transform3D(Basis(Vector3.UP, -h), foot)
	var eye: Vector3 = frame * (spec[0] as Vector3)
	var at: Vector3 = frame * (spec[1] as Vector3)
	cam.fov = float(spec[2])
	cam.global_position = eye
	cam.look_at(at, Vector3.UP if absf((at - eye).normalized().y) < 0.995 else Vector3.FORWARD)
	cam.current = true
	return {"view": name, "eye": [eye.x, eye.y, eye.z], "target": [at.x, at.y, at.z], "fov": spec[2], "custom": opts.get("eye") is Array}


## The test row of a platform car's versions on the strip (carbay_row.gd): `parked` in MultiMesh bands, `traffic`
## bodies with their mesh LODs. Answers the row's build report or {error}.
func make_row(car: String, parked: int, traffic: int, copies := 0) -> Dictionary:
	if row == null:
		row = Row.new()
		row.name = "Row"
		add_child(row)
	row.visible = true
	return row.build(car, parked, traffic, copies)


## Shows the lofted skin of a body (P2-331, game/vehicles/platform/body/loft.gd) where the car stands, at a level
## (0 player, 1 traffic, 2 level 1, 3 level 2), on four axle stands under its sills; the car itself is hidden. The
## stripe material in the bay_zebra_* views (or with zebra), the paint (vehicle_p) otherwise. An empty id puts the car
## back. Answers the build {id, ok, errors, level, tris, stations, points, buildMs, levelMs, cached} or {error}.
func show_loft(id: String, level := 0, zebra := false) -> Dictionary:
	if loft_node != null:
		remove_child(loft_node)
		loft_node.free()
		loft_node = null
	var v := player()
	v.visible = id == ""
	if id == "":
		return {"id": "", "shown": false}
	var was_cached := Loft._cache.has(id)
	var r := Loft.load_id(id)
	if not r.ok:
		v.visible = true
		return {"error": "loft %s: %s" % [id, r.errors]}
	var lv := clampi(level, 0, (r.levels as Array).size() - 1)
	var a: Dictionary = r.levels[lv]
	loft_node = Node3D.new()
	loft_node.name = "Loft"
	loft_node.transform = Transform3D(Basis(Vector3.UP, -float(v.heading)), v.foot_position())
	var mi := MeshInstance3D.new()
	mi.name = "Skin"
	mi.mesh = Loft.mesh(a, null)
	mi.material_override = _loft_mat(zebra or view_name.begins_with("bay_zebra_"))
	loft_node.add_child(mi)
	_stands(loft_node, r.prof)
	add_child(loft_node)
	return {"id": id, "ok": true, "level": Loft.LEVELS[lv].name, "tris": a.tris, "stations": a.stations, "points": a.points,
		"buildMs": snappedf(float(r.ms), 0.01), "levelMs": snappedf(float(a.ms), 0.01), "cached": was_cached,
		"levels": (r.levels as Array).map(func(l: Dictionary) -> int: return int(l.tris))}


func _loft_mat(zebra: bool) -> ShaderMaterial:
	var m := ShaderMaterial.new()
	if zebra:
		m.shader = STRIPE
		return m
	m.shader = BODY_SHADER
	m.set_shader_parameter("paint", Color("#8e9aa6"))
	m.set_shader_parameter("paint_ref", Loft.PAINT_REF)
	m.set_shader_parameter("wear", 0.0)
	return m


## Four axle stands under the skin's sills, a quarter of the length in from each end, their tops on the underside lip.
func _stands(n: Node3D, prof: Dictionary) -> void:
	var zf: float = prof.zf
	var zr: float = prof.zr
	var zs := PackedFloat32Array([lerpf(zf, zr, 0.22), lerpf(zf, zr, 0.78)])
	var yb := Curve2.values_at(prof.lines.bottom, zs)
	var ws := Curve2.values_at(prof.lines.w_sill, zs)
	var m := PM.new()
	m.use("metal_painted")
	for i in 2:
		for sx: float in [-1.0, 1.0]:
			var x := sx * (ws[i] - 0.06)
			m.box(Vector3(x - 0.07, 0.0, zs[i] - 0.09), Vector3(x + 0.07, 0.02, zs[i] + 0.09), 0.004, false, true)
			m.box(Vector3(x - 0.025, 0.02, zs[i] - 0.025), Vector3(x + 0.025, yb[i] - 0.012, zs[i] + 0.025), 0.004, false, true)
			m.box(Vector3(x - 0.05, yb[i] - 0.012, zs[i] - 0.04), Vector3(x + 0.05, yb[i] - 0.001, zs[i] + 0.04), 0.003, false, true)
	var mesh := m.mesh()
	mesh.surface_set_material(0, Lib.surface("metal_painted", {"tone": Color("#b8412c"), "wear": 0.5}))
	var mi := MeshInstance3D.new()
	mi.name = "Stands"
	mi.mesh = mesh
	n.add_child(mi)


## A backdrop standing beside the car on its right (x m out in the car's frame), unshaded magenta (a colour nothing in
## the bay has, so a light paint highlight is never taken for it) and casting no shadow: what shows through a wheel
## arch from the left side (car('liner'), P2-332). on false removes it.
func backdrop(on: bool, x := 2.4) -> Dictionary:
	var old := get_node_or_null("Backdrop")
	if old != null:
		remove_child(old)
		old.free()
	if not on:
		return {"backdrop": false}
	var v := player()
	var mi := MeshInstance3D.new()
	mi.name = "Backdrop"
	var q := QuadMesh.new()
	q.size = Vector2(9.0, 4.0)
	mi.mesh = q
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.albedo_color = Color(1, 0, 1)
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	mi.material_override = m
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var foot: Vector3 = v.foot_position()
	var b := Basis(Vector3.UP, -float(v.heading))
	mi.transform = Transform3D(b * Basis(Vector3.UP, PI * 0.5), foot + b * Vector3(x, 2.0, 0.0))
	add_child(mi)
	return {"backdrop": true, "x": x}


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


## The bay's yard lamp (P2-460 round 2): an LED street lamp on a pole off the car's left rear, lit with the night (the
## style's night share, polled). Without it the car stood in the dark sky's fill alone at night and its side read near
## black at 1 m (bichhoo_close_side_night); a car in the street stands under lamps like this one. The light has its
## source: the lamp head's panel glows with it.
const YARD_LAMP := Vector3(-7.5, 0.0, 2.5)
var _yard_light: SpotLight3D
var _yard_panel: StandardMaterial3D
var _yard_poll := 0.0


func _yard_lamp() -> void:
	var m := PM.new()
	m.use("metal_painted")
	var top := YARD_LAMP + Vector3(0.0, 6.2, 0.0)
	var head := YARD_LAMP + Vector3(1.4, 6.35, -0.5)
	m.tube(PackedVector3Array([YARD_LAMP, top]), 0.075, 16)
	m.tube(PackedVector3Array([top + Vector3(0.0, -0.1, 0.0), top + Vector3(0.7, 0.15, -0.25), head]), 0.035, 10)
	m.box(head + Vector3(-0.32, -0.08, -0.16), head + Vector3(0.32, 0.04, 0.16), 0.01, true, true)
	var mesh := m.mesh()
	mesh.surface_set_material(0, Lib.surface("metal_painted", {"tone": Color("#8a8c88"), "wear": 0.55}))
	var mi := MeshInstance3D.new()
	mi.name = "YardLamp"
	mi.mesh = mesh
	add_child(mi)
	# the LED panel under the head
	var panel := MeshInstance3D.new()
	panel.name = "YardLampPanel"
	var pm := BoxMesh.new()
	pm.size = Vector3(0.56, 0.01, 0.26)
	panel.mesh = pm
	panel.position = head + Vector3(0.0, -0.085, 0.0)
	_yard_panel = StandardMaterial3D.new()
	_yard_panel.albedo_color = Color(0.55, 0.55, 0.52)
	_yard_panel.emission_enabled = true
	_yard_panel.emission = Color(1.0, 0.9, 0.76)
	_yard_panel.emission_energy_multiplier = 0.0
	panel.material_override = _yard_panel
	add_child(panel)
	_yard_light = SpotLight3D.new()
	_yard_light.name = "YardLight"
	_yard_light.light_color = Color(1.0, 0.9, 0.76)
	_yard_light.spot_range = 16.0
	_yard_light.spot_angle = 58.0
	_yard_light.spot_angle_attenuation = 0.8
	_yard_light.shadow_enabled = true
	# a street lamp is a broad panel, not a point: a softer glint in the glass and the paint
	_yard_light.light_specular = 0.5
	_yard_light.light_energy = 0.0
	add_child(_yard_light)
	_yard_light.global_position = head + Vector3(0.0, -0.12, 0.0)
	_yard_light.look_at(Vector3(0.0, 0.0, 0.6), Vector3.UP)
	_light_yard()


func _process(delta: float) -> void:
	_yard_poll -= delta
	if _yard_poll <= 0.0:
		_yard_poll = 0.5
		_light_yard()


func _light_yard() -> void:
	if _yard_light == null:
		return
	var on := smoothstep(0.4, 0.6, _night())
	_yard_light.light_energy = 3.2 * on
	_yard_light.visible = on > 0.001
	_yard_panel.emission_energy_multiplier = 3.0 * on


## The look's night share (the style runner's light, as the car's lamps read it: assembler.gd), 0 with no style.
func _night() -> float:
	var ga := get_node_or_null("/root/GameArgs")
	if ga == null:
		return 0.0
	var sr: Variant = ga.get("_style_runner")
	if not (sr is Object) or (sr as Object).get("style") == null:
		return 0.0
	var l: Variant = (sr.style as Object).get("light")
	if l is Dictionary:
		return clampf(float((l as Dictionary).get("night", 0.0)), 0.0, 1.0)
	if l is Object:
		return clampf(float((l as Object).get("night")), 0.0, 1.0)
	return 0.0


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
