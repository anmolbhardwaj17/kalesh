## The exhaust picture of the player's platform car (P2-328, reworked by P2-545 after the owner's "It looks so fake";
## harness/design/VEHICLE_PLATFORM.md section 5, STYLE_BIBLE "Weapons, combat and effects"): at the tip of the drawn
## exhaust (rig/rig_exhaust.gd), under the vehicle's Lean node. Every smoke is the lit, soft-edged smoke of
## exhaust_smoke.gdshader (noise broken, faded into what is behind it, no card edge), shared with damage/engine_smoke.gd.
## - Haze: a thin, mostly clear haze while the engine idles (hard to see by day), fading as the rpm rises; thicker and
##   whiter while the engine is cold (COLD_S of running after a start: the condensation of a cold pipe).
## - Puff: a soft grey puff on a hard throttle from low rpm (the load jumps over PUFF_LOAD from under PUFF_FROM inside
##   PUFF_WINDOW_S, under PUFF_RPM) and on a start: grey for a diesel, a faint pale one for a petrol engine. A one shot of
##   PUFF_N particles that is gone within PUFF_LIFE_S plus its emission.
## - Drift: the particles live in world space (left behind as the car pulls away, a trail that stretches with the speed),
##   spread as they slow and are carried by the wind (WIND, a world acceleration) and rise a little.
## - Heat shimmer: a small quad behind the tip that bends the picture behind it (exhaust_shimmer.gdshader), only in the
##   afternoon and golden light (heat_weight of the day clock's hour).
## Each casts no shadow; 24 particles at most together; each hides past HIDE_M. Only the player's car makes one, and it
## steps only from the vehicle's sim tick while the car is drawn.
## The pure parts (heat_weight, haze_ratio, haze_alpha, the puff gate) are unit tested (game/tests/test_exhaust.gd).
extends Node3D

const SHIMMER := preload("res://vehicles/platform/exhaust_shimmer.gdshader")
const SMOKE := preload("res://vehicles/platform/exhaust_smoke.gdshader")
const HAZE_N := 10
const PUFF_N := 12
const HAZE_LIFE_S := 2.2
const PUFF_LIFE_S := 1.4
const PUFF_LOAD := 0.6
const PUFF_FROM := 0.3
const PUFF_WINDOW_S := 0.3
const PUFF_RPM := 2000.0
const PUFF_COOLDOWN_S := 2.5
const HIDE_M := 45.0
## A cold engine's haze: thick and white at the start, warm (thin) after COLD_S of running.
const COLD_S := 45.0
## The haze's density (the alpha of its colour) at a warm idle and at a cold start: faint by day, as a real tailpipe.
const HAZE_WARM_A := 0.07
const HAZE_COLD_A := 0.2
const HAZE_WARM := Color(0.6, 0.62, 0.64)
const HAZE_COLD := Color(0.86, 0.87, 0.88)
## A puff by fuel: a diesel's soft mid grey, a petrol engine's faint pale one (no black: the owner's "solid" puffs).
const PUFF_DIESEL := Color(0.27, 0.27, 0.28, 0.4)
const PUFF_PETROL := Color(0.58, 0.59, 0.61, 0.11)
## The start puff (a cold start's cough): whiter, it is mostly vapour.
const PUFF_START := Color(0.68, 0.69, 0.71, 0.26)
## The day clock's hour is read once every this many ticks (the shimmer fades over minutes of game time).
const HOUR_EVERY := 30
## The share of a smoke quad that shows (exhaust_smoke.gdshader: the falloff reaches a tenth by 0.55 of its size).
const VISIBLE_CORE := 0.55
## The wind's push on the smoke (a world acceleration, m/s2; a weather system may set it): a light breeze along the
## city's one wind direction (WORLD_LOGIC 4: the trees' wind_dir (0.82, 0.57) in x and z, foliage.gdshader).
static var WIND := Vector3(0.82, 0.0, 0.57) * 0.28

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
var haze_now := 0.0
## Seconds of cold running left (COLD_S at a start, 0 warm); a start puff fires on the first step after a build.
var cold := COLD_S
var _started := false
## Fixes the effects for the cost probe: "" as the engine says, "off" none, "all" haze, a puff each second and the
## shimmer at full heat; "haze", "puff" or "shimmer" that one alone at its fullest.
var force := ""
var _tick := 0


## The shimmer's strength at an hour of the day: the afternoon and golden light (12:00 to 18:30), faded in from 11:00
## and out by 19:00; 0 at dawn and at night.
static func heat_weight(hour: float) -> float:
	var h := fposmod(hour, 24.0)
	return clampf((h - 11.0) / 1.0, 0.0, 1.0) * clampf((19.0 - h) / 0.5, 0.0, 1.0)


## The haze's share (0..1) at an rpm and load: full at idle off load, gone by twice the idle rpm or on load.
static func haze_ratio(rpm: float, idle: float, eng_load: float) -> float:
	return clampf(1.0 - (rpm - idle) / maxf(1.0, idle), 0.0, 1.0) * clampf(1.0 - eng_load * 1.5, 0.25, 1.0)


## The haze's colour (rgb) and density (alpha) at a haze share and cold seconds left: faint and grey warm, thicker and
## whiter cold.
static func haze_colour(ratio: float, cold_s: float) -> Color:
	var k := clampf(cold_s / COLD_S, 0.0, 1.0)
	var c := HAZE_WARM.lerp(HAZE_COLD, k)
	c.a = lerpf(HAZE_WARM_A, HAZE_COLD_A, k) * ratio
	return c


## The puff gate, one tick: true when this tick starts a puff (the load over PUFF_LOAD within PUFF_WINDOW_S of being
## under PUFF_FROM, the rpm under PUFF_RPM, not within PUFF_COOLDOWN_S of the last one).
func gate(eng_load: float, rpm: float, dt: float) -> bool:
	_cool = maxf(0.0, _cool - dt)
	puff_age += dt
	if eng_load < PUFF_FROM:
		_low_age = 0.0
		return false
	_low_age += dt
	if eng_load < PUFF_LOAD or rpm > PUFF_RPM or _low_age > PUFF_WINDOW_S or _cool > 0.0:
		return false
	_cool = PUFF_COOLDOWN_S
	puffs += 1
	puff_age = 0.0
	return true


## The throttle puff's colour by fuel.
static func puff_colour(fuel_kind: String) -> Color:
	return PUFF_DIESEL if fuel_kind == "diesel" else PUFF_PETROL


## Builds the three effects at the tip (this node's origin; its +Z is the way the tip points, back out of the car).
func build(fuel_kind: String, idle: float, tip_r: float) -> void:
	fuel = fuel_kind
	idle_rpm = idle
	# the haze leaves the pipe slowly and lingers low, spreading to about half a metre
	haze = _particles("Haze", HAZE_N, HAZE_LIFE_S, 0.08, 0.6, 0.45, 0.2, 18.0, 0.65)
	haze.emitting = true
	haze.color = haze_colour(1.0, cold)
	# a puff is pushed out harder and opens to a metre before it thins away
	puff = _particles("Puff", PUFF_N, PUFF_LIFE_S, 0.16, 0.85, 1.3, 0.45, 24.0)
	puff.one_shot = true
	puff.explosiveness = 0.75
	puff.emitting = false
	puff.color = puff_colour(fuel)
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
## damp: the speed taken off a second as a share of speed (Godot's damping is a fixed deceleration, so a smoke damped
## harder than its gravity (the rise and the wind) stops dead; the haze is damped less, and drifts on with the wind).
func _particles(nm: String, n: int, life: float, size0: float, size1: float, speed: float, rise: float, spread: float, damp := 1.1) -> CPUParticles3D:
	var p := CPUParticles3D.new()
	p.name = nm
	p.amount = n
	p.lifetime = life
	p.lifetime_randomness = 0.25
	p.local_coords = false
	p.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	p.visibility_range_end = HIDE_M
	# out and a little up: a smoke that sinks into the road shows the road's depth steps (a kerb, a drain) as cut lines
	p.direction = Vector3(0, 0.3, 1)
	p.spread = spread
	p.initial_velocity_min = speed * 0.6
	p.initial_velocity_max = speed
	p.gravity = Vector3(WIND.x, rise, WIND.z)
	p.damping_min = speed * damp
	p.damping_max = speed * damp * 1.3
	p.emission_shape = CPUParticles3D.EMISSION_SHAPE_SPHERE
	p.emission_sphere_radius = 0.02
	p.angle_min = -180.0
	p.angle_max = 180.0
	# a slow turn as it spreads: the wisps change, nothing reads as a fixed sprite
	p.angular_velocity_min = -25.0
	p.angular_velocity_max = 25.0
	var sc := Curve.new()
	sc.add_point(Vector2(0, size0 / size1))
	sc.add_point(Vector2(0.35, 0.7))
	sc.add_point(Vector2(1, 1))
	p.scale_amount_min = size1 * 0.8
	p.scale_amount_max = size1 * 1.15
	p.scale_amount_curve = sc
	p.color_ramp = density_ramp()
	p.mesh = smoke_quad()
	add_child(p)
	return p


## The density over a particle's life (white: the emitter's colour gives the smoke its grey and its density): a quick
## fade in at the pipe (no pop), then thinning as it spreads.
static func density_ramp() -> Gradient:
	var g := Gradient.new()
	g.set_color(0, Color(1, 1, 1, 0.0))
	g.set_color(1, Color(1, 1, 1, 0.0))
	g.add_point(0.1, Color(1, 1, 1, 0.85))
	g.add_point(0.4, Color(1, 1, 1, 0.5))
	return g


## The smoke's tiling noise image (one 128 px seamless image, made once; the shader reads two octaves of it). Only the
## Image is kept in a static: a static texture, shader or material outlives the renderer at exit and the engine prints a
## leak error (a console error) when the game quits.
static var _noise_img: Image = null


static func smoke_noise() -> Texture2D:
	if _noise_img == null:
		var fn := FastNoiseLite.new()
		fn.noise_type = FastNoiseLite.TYPE_SIMPLEX_SMOOTH
		fn.seed = 545
		fn.frequency = 0.035
		fn.fractal_type = FastNoiseLite.FRACTAL_FBM
		fn.fractal_octaves = 3
		var img: Image = fn.get_seamless_image(128, 128, false, false, 0.15, true)
		img.convert(Image.FORMAT_L8)
		img.generate_mipmaps()
		_noise_img = img
	return ImageTexture.create_from_image(_noise_img)


## The quad a smoke emitter draws (its own material: exhaust_smoke.gdshader, lit by the scene, soft into the depth and
## the ground; one per emitter, never a static, see smoke_noise).
static func smoke_quad() -> QuadMesh:
	var mat := ShaderMaterial.new()
	mat.shader = SMOKE
	mat.set_shader_parameter("noise_tex", smoke_noise())
	var quad := QuadMesh.new()
	quad.size = Vector2(1, 1)
	quad.material = mat
	return quad


## One sim tick: the engine's rpm and load, whether it runs.
func step(rpm: float, eng_load: float, dt: float) -> void:
	if haze == null:
		return
	if _tick % HOUR_EVERY == 0:
		var dc := get_node_or_null("/root/DayClock")
		heat = heat_weight(float(dc.hour)) if dc != null else 0.0
	_tick += 1
	_ground()
	var fire := gate(eng_load, rpm, dt)
	cold = maxf(0.0, cold - dt)
	# the cost probe's fixed modes: "off" hides what is still alive too (the A/B's off frames draw none of it); "all"
	# keeps every effect at its fullest; "haze", "puff" or "shimmer" keeps that one at its fullest and hides the others
	if force != "":
		var all := force == "all"
		haze.visible = all or force == "haze"
		puff.visible = all or force == "puff"
		haze.emitting = haze.visible
		haze.color = haze_colour(1.0, COLD_S)
		puff.color = PUFF_DIESEL
		if puff.visible and (puff_age > 1.0 or not puff.emitting):
			puff.restart()
			puff_age = 0.0
		_set_heat(1.0 if all or force == "shimmer" else 0.0)
		return
	haze.visible = true
	puff.visible = true
	haze_now = haze_ratio(rpm, idle_rpm, eng_load)
	haze.emitting = haze_now > 0.05
	haze.color = haze_colour(maxf(0.05, haze_now), cold)
	if not _started:
		# the start: a whiter cough of a cold engine (only when it starts cold)
		_started = true
		if cold > COLD_S * 0.5:
			puff.color = PUFF_START
			puff.restart()
			puff_age = 0.0
	elif fire:
		puff.color = puff_colour(fuel)
		puff.restart()
	_set_heat(heat)


## The ground under the car (its foot) for the smoke's fade by height (exhaust_smoke.gdshader ground_y).
func _ground() -> void:
	var v := get_parent().get_parent() if get_parent() != null else null
	if v != null and v.has_method("foot_position"):
		var gy: float = (v.foot_position() as Vector3).y
		haze.set_instance_shader_parameter("ground_y", gy)
		puff.set_instance_shader_parameter("ground_y", gy)


func _set_heat(h: float) -> void:
	shimmer.visible = h > 0.01
	if shimmer.visible:
		_shimmer_mat.set_shader_parameter("strength", h)


## The effects now (car('exhaust')): what emits, the puff's count and age, the heat, and each effect's screen share.
func info() -> Dictionary:
	var out := {"fuel": fuel, "cold": snappedf(cold, 0.1), "haze": {"emitting": haze.emitting, "ratio": snappedf(haze_now, 0.01), "alpha": snappedf(haze.color.a, 0.001), "amount": haze.amount},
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
	# the damping takes off more speed a second than the gravity (the rise and the wind) adds, so the smoke drifts only
	# by what is left over (P2-545); the rise of its push out is reach times the direction's lift
	var drift := maxf(0.0, p.gravity.length() - p.damping_min)
	var rise := 0.5 * drift * life * life + reach * p.direction.normalized().y
	# the visible part of a particle: exhaust_smoke.gdshader's falloff leaves under a tenth of the density past 0.55 of
	# the quad's size (P2-545), so the quad's empty margin is not counted as smoke on screen
	var sz := p.scale_amount_max * VISIBLE_CORE
	var side := 0.5 * drift * life * life
	return AABB(Vector3(-sz * 0.5 - side, -sz * 0.5, -sz * 0.25), Vector3(sz + 2.0 * side, sz + rise, reach + sz * 0.75 + side))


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
