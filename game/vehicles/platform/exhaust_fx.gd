## The exhaust picture of the player's platform car (P2-328, harness/design/VEHICLE_PLATFORM.md section 5, STYLE_BIBLE
## "Weapons, combat and effects"): at the tip of the drawn exhaust (rig/rig_exhaust.gd), under the vehicle's Lean node.
## - Haze: a thin pale smoke while the engine idles, fading as the rpm rises (CPU particles, at most HAZE_N).
## - Puff: a dark diesel puff on a hard throttle from low rpm (the load jumps over PUFF_LOAD from under PUFF_FROM inside
##   PUFF_WINDOW_S, under PUFF_RPM): a one shot of PUFF_N particles that is gone within PUFF_LIFE_S plus its emission.
## - Heat shimmer: a small quad behind the tip that bends the picture behind it (exhaust_shimmer.gdshader), only in the
##   afternoon and golden light (heat_weight of the day clock's hour).
## Each casts no shadow; 24 particles at most together; each hides past HIDE_M. Only the player's car makes one, and it
## steps only from the vehicle's sim tick while the car is drawn. The particles are in world space (a trail when moving).
## The pure parts (heat_weight, haze_ratio, the puff gate) are unit tested (game/tests/test_exhaust.gd).
extends Node3D

const SHIMMER := preload("res://vehicles/platform/exhaust_shimmer.gdshader")
const HAZE_N := 6
const PUFF_N := 12
const HAZE_LIFE_S := 1.6
const PUFF_LIFE_S := 1.1
const PUFF_LOAD := 0.8
const PUFF_FROM := 0.3
const PUFF_WINDOW_S := 0.3
const PUFF_RPM := 2000.0
const PUFF_COOLDOWN_S := 2.5
const HIDE_M := 45.0
## The day clock's hour is read once every this many ticks (the shimmer fades over minutes of game time).
const HOUR_EVERY := 30

var fuel := "diesel"
var idle_rpm := 800.0
var haze: CPUParticles3D
var puff: CPUParticles3D
var shimmer: MeshInstance3D
var _shimmer_mat: ShaderMaterial
## The puff gate: sim time since the load was last under PUFF_FROM, the cooldown, the puffs fired and the last one's age.
var _low_age := 99.0
var _cool := 0.0
var puffs := 0
var puff_age := 99.0
var heat := 0.0
## The haze's light by the hour (smoke_light), read with the heat.
var smoke_lit := 1.0
var haze_now := 0.0
## Fixes the effects for the cost probe: "" as the engine says, "off" none, "all" haze, a puff each second and the
## shimmer at full heat; "haze", "puff" or "shimmer" that one alone at its fullest.
var force := ""
var _tick := 0


## The shimmer's strength at an hour of the day: the afternoon and golden light (12:00 to 18:30), faded in from 11:00
## and out by 19:00; 0 at dawn and at night.
static func heat_weight(hour: float) -> float:
	var h := fposmod(hour, 24.0)
	return clampf((h - 11.0) / 1.0, 0.0, 1.0) * clampf((19.0 - h) / 0.5, 0.0, 1.0)


## How much light the pale haze takes by the hour (P2-460 round 2): the haze is drawn unshaded, so at night it glowed as
## a milky smear under the rear bumper with nothing to light it (bichhoo_close_rear_night); full by day, a dim grey at
## night (a street lamp's share), ramped through dusk and dawn.
static func smoke_light(hour: float) -> float:
	var h := fposmod(hour, 24.0)
	var day := clampf((h - 5.0) / 1.5, 0.0, 1.0) * clampf((19.5 - h) / 1.5, 0.0, 1.0)
	return lerpf(0.16, 1.0, day)


## The haze's share (0..1) at an rpm and load: full at idle off load, gone by twice the idle rpm or on load.
static func haze_ratio(rpm: float, idle: float, eng_load: float) -> float:
	return clampf(1.0 - (rpm - idle) / maxf(1.0, idle), 0.0, 1.0) * clampf(1.0 - eng_load * 1.5, 0.25, 1.0)


## The puff gate, one tick: true when this tick starts a puff (a diesel, the load over PUFF_LOAD within PUFF_WINDOW_S of
## being under PUFF_FROM, the rpm under PUFF_RPM, not within PUFF_COOLDOWN_S of the last one).
func gate(eng_load: float, rpm: float, dt: float) -> bool:
	_cool = maxf(0.0, _cool - dt)
	puff_age += dt
	if eng_load < PUFF_FROM:
		_low_age = 0.0
		return false
	_low_age += dt
	if fuel != "diesel" or eng_load < PUFF_LOAD or rpm > PUFF_RPM or _low_age > PUFF_WINDOW_S or _cool > 0.0:
		return false
	_cool = PUFF_COOLDOWN_S
	puffs += 1
	puff_age = 0.0
	return true


## Builds the three effects at the tip (this node's origin; its +Z is the way the tip points, back out of the car).
func build(fuel_kind: String, idle: float, tip_r: float) -> void:
	fuel = fuel_kind
	idle_rpm = idle
	haze = _particles("Haze", HAZE_N, HAZE_LIFE_S, Color(0.7, 0.71, 0.72, 0.06), 0.06, 0.26, 0.4, 0.1)
	haze.emitting = true
	puff = _particles("Puff", PUFF_N, PUFF_LIFE_S, Color(0.06, 0.06, 0.06, 0.6), 0.18, 0.44, 1.3, 0.25)
	puff.one_shot = true
	puff.explosiveness = 0.8
	puff.emitting = false
	shimmer = MeshInstance3D.new()
	shimmer.name = "Shimmer"
	var q := QuadMesh.new()
	q.size = Vector2(0.5, 0.32)
	shimmer.mesh = q
	_shimmer_mat = ShaderMaterial.new()
	_shimmer_mat.shader = SHIMMER
	# first in the transparent pass: the screen copy it bends holds no transparent layer yet, so one drawn before it
	# (a haze box, the smoke) would be painted over by the copy
	_shimmer_mat.render_priority = Material.RENDER_PRIORITY_MIN
	_shimmer_mat.set_shader_parameter("strength", 0.0)
	shimmer.material_override = _shimmer_mat
	shimmer.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	shimmer.visibility_range_end = HIDE_M
	# behind the tip and a little up (hot air rises); the shader faces it to the camera
	shimmer.position = Vector3(0, 0.06 + tip_r, 0.3)
	shimmer.visible = false
	add_child(shimmer)


## CPU particles (P2-328 cost probe: a GPU particle system costs a compute dispatch a frame, about 0.02 ms on the
## Mac's Vulkan, for 8 or 14 particles; these draw as one MultiMesh and update a few dozen numbers on the CPU).
func _particles(nm: String, n: int, life: float, col: Color, size0: float, size1: float, speed: float, rise: float) -> CPUParticles3D:
	var p := CPUParticles3D.new()
	p.name = nm
	p.amount = n
	p.lifetime = life
	p.local_coords = false
	p.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	p.visibility_range_end = HIDE_M
	p.direction = Vector3(0, 0.15, 1)
	p.spread = 14.0
	p.initial_velocity_min = speed * 0.7
	p.initial_velocity_max = speed
	p.gravity = Vector3(0, rise, 0)
	p.damping_min = speed * 1.3
	p.damping_max = speed * 1.6
	p.emission_shape = CPUParticles3D.EMISSION_SHAPE_SPHERE
	p.emission_sphere_radius = 0.015
	p.angle_min = -180.0
	p.angle_max = 180.0
	var sc := Curve.new()
	sc.add_point(Vector2(0, size0 / size1))
	sc.add_point(Vector2(1, 1))
	p.scale_amount_min = size1
	p.scale_amount_max = size1 * 1.15
	p.scale_amount_curve = sc
	var g := Gradient.new()
	g.set_color(0, Color(col.r, col.g, col.b, col.a))
	g.set_color(1, Color(col.r * 1.4, col.g * 1.4, col.b * 1.4, 0.0))
	g.add_point(0.25, Color(col.r * 1.1, col.g * 1.1, col.b * 1.1, col.a * 0.8))
	p.color_ramp = g
	var quad := QuadMesh.new()
	quad.size = Vector2(1, 1)
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.vertex_color_use_as_albedo = true
	mat.billboard_mode = BaseMaterial3D.BILLBOARD_PARTICLES
	mat.albedo_texture = _soft_dot()
	mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	mat.disable_receive_shadows = true
	quad.material = mat
	p.mesh = quad
	add_child(p)
	return p


static var _dot: Texture2D = null


static func _soft_dot() -> Texture2D:
	if _dot != null:
		return _dot
	var g := Gradient.new()
	g.set_color(0, Color(1, 1, 1, 1))
	g.set_color(1, Color(1, 1, 1, 0))
	g.add_point(0.45, Color(1, 1, 1, 0.55))
	var t := GradientTexture2D.new()
	t.gradient = g
	t.fill = GradientTexture2D.FILL_RADIAL
	t.fill_from = Vector2(0.5, 0.5)
	t.fill_to = Vector2(0.5, 0.0)
	t.width = 32
	t.height = 32
	_dot = t
	return t


## One sim tick: the engine's rpm and load, whether it runs.
func step(rpm: float, eng_load: float, dt: float) -> void:
	if haze == null:
		return
	if _tick % HOUR_EVERY == 0:
		var dc := get_node_or_null("/root/DayClock")
		heat = heat_weight(float(dc.hour)) if dc != null else 0.0
		smoke_lit = smoke_light(float(dc.hour)) if dc != null else 1.0
	_tick += 1
	var fire := gate(eng_load, rpm, dt)
	# the cost probe's fixed modes: "off" hides what is still alive too (the A/B's off frames draw none of it); "all"
	# keeps every effect at its fullest; "haze", "puff" or "shimmer" keeps that one at its fullest and hides the others
	if force != "":
		var all := force == "all"
		haze.visible = all or force == "haze"
		puff.visible = all or force == "puff"
		haze.emitting = haze.visible
		haze.color = Color(1, 1, 1, 1)
		if puff.visible and (puff_age > 1.0 or not puff.emitting):
			puff.restart()
			puff_age = 0.0
		_set_heat(1.0 if all or force == "shimmer" else 0.0)
		return
	haze.visible = true
	puff.visible = true
	haze_now = haze_ratio(rpm, idle_rpm, eng_load)
	haze.emitting = haze_now > 0.05
	# a thinner haze as the rpm rises (the colour multiplies the ramp's)
	haze.color = Color(smoke_lit, smoke_lit, smoke_lit, maxf(0.05, haze_now))
	if fire:
		puff.restart()
	_set_heat(heat)


func _set_heat(h: float) -> void:
	shimmer.visible = h > 0.01
	if shimmer.visible:
		_shimmer_mat.set_shader_parameter("strength", h)


## The effects now (car('exhaust')): what emits, the puff's count and age, the heat, and each effect's screen share.
func info() -> Dictionary:
	var out := {"fuel": fuel, "haze": {"emitting": haze.emitting, "ratio": snappedf(haze.color.a, 0.01), "amount": haze.amount},
		"puff": {"emitting": puff.emitting, "amount": puff.amount, "count": puffs, "ageS": snappedf(puff_age, 0.01), "lifeS": PUFF_LIFE_S,
			"goneAfterS": snappedf(PUFF_LIFE_S + puff.lifetime * (1.0 - puff.explosiveness), 0.01)},
		"shimmer": {"visible": shimmer.visible, "heat": snappedf(heat, 0.01)}, "particles": haze.amount + puff.amount, "force": force,
		"shadows": [haze.cast_shadow, puff.cast_shadow, shimmer.cast_shadow].all(func(c: int) -> bool: return c == GeometryInstance3D.SHADOW_CASTING_SETTING_OFF)}
	var cam := get_viewport().get_camera_3d() if is_inside_tree() else null
	if cam != null:
		out["screenShare"] = {"haze": _share(cam, haze.global_transform * _live_box(haze, HAZE_LIFE_S)),
			"puff": _share(cam, puff.global_transform * _live_box(puff, PUFF_LIFE_S)), "shimmer": _share(cam, shimmer.global_transform * shimmer.get_aabb().grow(0.0))}
	return out


## The box the live particles fill in this node's frame: the drift along +Z until the damping stops it (or the life
## ends), the rise, and the size at the end of life.
func _live_box(p: CPUParticles3D, life: float) -> AABB:
	var v := p.initial_velocity_max
	var reach := minf(v * life, v * v / (2.0 * maxf(0.01, p.damping_min)))
	var rise := 0.5 * p.gravity.y * life * life + reach * p.direction.normalized().y
	var sz := p.scale_amount_max
	return AABB(Vector3(-sz * 0.5, -sz * 0.5, -sz * 0.25), Vector3(sz, sz + rise, reach + sz * 0.75))


## The share of the frame (0..1) a world box covers on screen: the area of the convex hull of its projected corners,
## clipped to the frame (0 when a corner is behind the camera: a box round the camera is not judged).
static func _share(cam: Camera3D, box: AABB) -> float:
	var vp := cam.get_viewport().get_visible_rect().size
	var pts := PackedVector2Array()
	for i in 8:
		var c := box.get_endpoint(i)
		if cam.is_position_behind(c):
			return 0.0
		pts.append(cam.unproject_position(c).clamp(Vector2.ZERO, vp))
	var hull := Geometry2D.convex_hull(pts)
	var area := 0.0
	for i in hull.size() - 1:
		area += hull[i].cross(hull[i + 1])
	return snappedf(absf(area) * 0.5 / (vp.x * vp.y), 0.0001)
