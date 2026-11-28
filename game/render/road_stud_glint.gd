## The road studs' night glint (P2-640 round 3): a stud is under a pixel past about 15 m, so what a driver sees of it
## at night is a point of light. One small MultiMesh of round quads on a plain unshaded alpha-mixed StandardMaterial3D
## (one draw call, no custom shader), one quad a lit stud within GLINT_M of the eye. The CPU works out each glint
## every STEP frames: the quad turned to the camera and sized to a few pixels at its distance, its colour the
## stud's reflector (or LED) times its strength; a dark stud is left out of the visible count.
## Passive studs (no light of their own): the retro return of every headlamp near the eye (the player's vehicle and
## the moving traffic, road_stud_draw.gd gathers them): bright when the stud is in a lamp's beam on the face toward
## the lamp and the eye is near the lamp's line (the retro lobe), a softer gleam seen from the side (the spill).
## Solar studs: a slow blink, about 1 s a cycle, 55 percent on, in step along a run of road (the phase is per run).
extends Node3D

## the reach of the glints (m) and the extra the stud list keeps so a rebuild every REBUILD_M still covers it
const GLINT_M := 80.0
const STEP := 2
## the glint's size: at least MIN_M metres, else MIN_PX pixels, up to MAX_PX for the brightest
const MIN_M := 0.05
const MIN_PX := 4.5
const MAX_PX := 7.0
## no glint nearer than NEAR_M (the stud's own face shows there), full from FULL_M
const NEAR_M := 4.0
const FULL_M := 9.0
## the retro return: lobe exponent on the cosine of the eye-lamp angle seen from the stud, the side share, the beam
## cone (cosines of its full and soft edge), the distance of half strength (m)
const LOBE := 120.0
const SPILL := 0.3
const BEAM_IN := 0.95
const BEAM_OUT := 0.8
const BEAM_HALF_M := 45.0
const LAMP_REACH_M := 90.0
## the colour gain of a full return and of an LED on (linear, the quad is additive), the least strength drawn
const RETRO_GAIN := 3.0
const LED_GAIN := 2.2
const LED_DAY := 0.15
const MIN_LIT := 0.04
## the most any channel of a glint may reach (linear, before the filmic tonemap): a coloured glint driven past 1 clips
## its main channel and its weaker ones catch up, so amber and red wash toward white and bloom (glow threshold 1.0);
## the glint is drawn at its lens colour with its brightest channel at GLINT_CAP and its strength as the alpha, so the
## hue and the saturation hold (owner 2026-11-28, P2-652). Strength past 1 shows as size.
const GLINT_CAP := 0.92
const ALPHA_FULL := 0.6
const BLINK_HZ := 0.95
const BLINK_ON := 0.55

var mm: MultiMesh
var inst: MultiMeshInstance3D
## the studs near the eye: [x, y, z, ax_x, ax_z, colour, state, active, phase] per stud (STRIDE floats)
const STRIDE := 9
var studs := PackedFloat32Array()
## the headlamps: [pos, dir] (world, dir flat), nearest first
var lamps: Array = []
var night := 0.0
var blink_t := 0.0
## debug: -1 normal, 1 every glint within reach lit at full, 2 one glint and a box 12 m ahead of the camera, 3 as 1
## with every glint 1.5 m across (the draw proofs)
var force := -1
## the blink override (city('studs', {blink})): -1 the clock, 0 every solar stud off, 1 on
var blink_force := -1
var lit := 0
var _frame := 0
## the CPU time of the last full step and the most of any (microseconds)
var step_us := 0
var step_us_max := 0
var _buf := PackedFloat32Array()


func _ready() -> void:
	name = "Glints"
	var mat := StandardMaterial3D.new()
	mat.resource_name = "road_stud_glint"
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	# a mix, not an add (P2-652): an added glint over a lit warm road or a yellow kerb turned red to orange and amber to
	# pale yellow; mixed, its core is the lens colour whatever lies under it, and a weak glint is a faint one (alpha)
	mat.blend_mode = BaseMaterial3D.BLEND_MODE_MIX
	mat.vertex_color_use_as_albedo = true
	mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	mat.albedo_texture = _dot()
	mat.disable_receive_shadows = true
	var q := QuadMesh.new()
	q.size = Vector2(1.0, 1.0)
	mm = MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = true
	mm.mesh = q
	inst = MultiMeshInstance3D.new()
	inst.name = "GlintQuads"
	inst.multimesh = mm
	inst.material_override = mat
	inst.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	inst.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
	add_child(inst)


## A soft round dot (white middle, falling to nothing at the rim).
static func _dot() -> Texture2D:
	var g := Gradient.new()
	g.set_color(0, Color(1, 1, 1, 1))
	g.set_color(1, Color(0, 0, 0, 0))
	g.add_point(0.45, Color(0.9, 0.9, 0.9, 1))
	var t := GradientTexture2D.new()
	t.gradient = g
	t.fill = GradientTexture2D.FILL_RADIAL
	t.fill_from = Vector2(0.5, 0.5)
	t.fill_to = Vector2(1.0, 0.5)
	t.width = 32
	t.height = 32
	return t


## The studs the draw node keeps near the eye (its rebuild): from its MultiMesh buffer (road_stud_place.gd layout:
## a 3x4 transform, then colour, state, active, phase), those within `reach` of `eye`.
func set_studs(buf: PackedFloat32Array, floats: int, eye: Vector3, reach: float) -> void:
	studs = PackedFloat32Array()
	for o in range(0, buf.size(), floats):
		var x := buf[o + 3]
		var z := buf[o + 11]
		if Vector2(x - eye.x, z - eye.z).length() > reach:
			continue
		var ax := Vector2(buf[o], buf[o + 8]).normalized()
		studs.append_array([x, buf[o + 7], z, ax.x, ax.y, buf[o + 12], buf[o + 13], buf[o + 14], buf[o + 15]])
	inst.custom_aabb = AABB(eye - Vector3(reach, 400.0, reach), Vector3(reach * 2.0, 800.0, reach * 2.0))


## No stud left (the draw's last tile went): drop the studs and the glint buffer (P2-656).
func clear() -> void:
	studs = PackedFloat32Array()
	lit = 0
	if mm != null:
		mm.visible_instance_count = 0
		mm.instance_count = 0


func step(cam: Camera3D) -> void:
	_frame += 1
	if _frame % STEP != 0:
		return
	if night <= 0.02 and force < 0:
		if lit > 0:
			lit = 0
			mm.visible_instance_count = 0
		return
	var t0 := Time.get_ticks_usec()
	_step(cam)
	step_us = Time.get_ticks_usec() - t0
	step_us_max = maxi(step_us_max, step_us)


func _step(cam: Camera3D) -> void:
	var eye := cam.global_position
	var basis := cam.global_transform.basis
	if force == 2:
		_probe(cam)
		return
	var vh := maxf(get_viewport().get_visible_rect().size.y, 1.0)
	var px_k := 2.0 * tan(deg_to_rad(cam.fov) * 0.5) / vh
	var n := studs.size() / STRIDE
	# the lamps that can reach any stud near the eye
	var lp := []
	for l: Array in lamps:
		var p: Vector3 = l[0]
		if Vector2(p.x - eye.x, p.z - eye.z).length() < GLINT_M + LAMP_REACH_M:
			lp.append(l)
	_buf.resize(n * 16)
	var k := 0
	var bphase := blink_t * BLINK_HZ
	for i in n:
		var o := i * STRIDE
		var p := Vector3(studs[o], studs[o + 1] + 0.015, studs[o + 2])
		var d := p.distance_to(eye)
		if d > GLINT_M or d < NEAR_M:
			continue
		var state := int(studs[o + 6] + 0.5)
		var active := studs[o + 7] > 0.5
		var s := 0.0
		var c: Color
		if force == 1 or force == 3:
			s = 1.0
			c = _refl(int(studs[o + 5] + 0.5))
		elif active:
			if state >= 3:
				continue
			var on := fposmod(bphase + studs[o + 8], 1.0) < BLINK_ON if blink_force < 0 else blink_force == 1
			if on:
				s = LED_GAIN * lerpf(LED_DAY, 1.0, night)
			c = _led(int(studs[o + 5] + 0.5))
		else:
			s = _retro(p, Vector3(studs[o + 3], 0.0, studs[o + 4]), eye, lp) * RETRO_GAIN * night
			s *= 0.35 if state == 1 else (0.3 if state == 2 else 1.0)
			c = _refl(int(studs[o + 5] + 0.5))
		s *= smoothstep(NEAR_M, FULL_M, d)
		if s < MIN_LIT:
			continue
		var px := lerpf(MIN_PX, MAX_PX, clampf(s / 2.0, 0.0, 1.0))
		var size := maxf(MIN_M, px * px_k * d)
		if force == 3:
			size = 1.5
		# lifted to sit on the stud and pulled a little toward the eye so the road never covers it
		var at := p + Vector3(0.0, size * 0.5, 0.0) + (eye - p).normalized() * minf(0.2, d * 0.01)
		var b := basis.scaled(Vector3(size, size, size))
		var q := k * 16
		_buf[q] = b.x.x
		_buf[q + 1] = b.y.x
		_buf[q + 2] = b.z.x
		_buf[q + 3] = at.x
		_buf[q + 4] = b.x.y
		_buf[q + 5] = b.y.y
		_buf[q + 6] = b.z.y
		_buf[q + 7] = at.y
		_buf[q + 8] = b.x.z
		_buf[q + 9] = b.y.z
		_buf[q + 10] = b.z.z
		_buf[q + 11] = at.z
		var tc := tint(c, s)
		_buf[q + 12] = tc.r
		_buf[q + 13] = tc.g
		_buf[q + 14] = tc.b
		_buf[q + 15] = tc.a
		k += 1
	lit = k
	if mm.instance_count < k or mm.instance_count > k * 4 + 256:
		mm.instance_count = 0
		mm.instance_count = maxi(k, 64)
	if k == 0:
		mm.visible_instance_count = 0
		return
	var full := _buf.slice(0, k * 16)
	if mm.instance_count > k:
		full.resize(mm.instance_count * 16)
	mm.buffer = full
	mm.visible_instance_count = k


## The retro return at `p` with its reflector faces along `ax` (flat, both ways), seen from `eye`, from the lamps
## [[pos, dir]] (pure: the unit tests call it).
var _box: MeshInstance3D


## The draw proof (force 2): one glint and one plain box 12 m ahead of the camera, 1 m across.
func _probe(cam: Camera3D) -> void:
	var at := cam.global_position - cam.global_transform.basis.z * 12.0
	if _box == null:
		_box = MeshInstance3D.new()
		var bm := BoxMesh.new()
		bm.size = Vector3(0.6, 0.6, 0.6)
		var m := StandardMaterial3D.new()
		m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		m.albedo_color = Color(1, 0, 1)
		bm.material = m
		_box.mesh = bm
		add_child(_box)
	_box.global_position = at + cam.global_transform.basis.x * 1.5
	mm.instance_count = 1
	mm.set_instance_transform(0, Transform3D(cam.global_transform.basis, at))
	mm.set_instance_color(0, Color(1, 1, 1, 1))
	mm.visible_instance_count = 1
	lit = 1


## What the probe reports of the draw (the round 3 draw proof).
func debug() -> Dictionary:
	var first := mm.get_instance_transform(0) if mm.visible_instance_count > 0 else Transform3D()
	return {"visible": inst.is_visible_in_tree(), "global": str(inst.global_transform.origin), "count": mm.instance_count,
		"shown": mm.visible_instance_count, "first": str(first), "firstColour": str(mm.get_instance_color(0)) if mm.visible_instance_count > 0 else "",
		"aabb": str(inst.get_aabb()), "layers": inst.layers, "lamps": str(lamps.slice(0, 4)), "near": _near_dbg()}


## The glints drawn now as seen by `cam` (P2-652, the colour check): [screen x, screen y (viewport pixels), metres from
## the eye, r, g, b (the quad's linear colour)] of each glint in front of the camera.
func listed(cam: Camera3D) -> Array:
	var out := []
	if cam == null:
		return out
	for i in mm.visible_instance_count:
		var xf := mm.get_instance_transform(i)
		var p := xf.origin
		if cam.is_position_behind(p):
			continue
		var sp := cam.unproject_position(p)
		var c := mm.get_instance_color(i)
		out.append([snappedf(sp.x, 0.1), snappedf(sp.y, 0.1), snappedf(p.distance_to(cam.global_position), 0.1),
			snappedf(c.r, 0.001), snappedf(c.g, 0.001), snappedf(c.b, 0.001)])
	return out


func _near_dbg() -> Array:
	var out := []
	var cam := get_viewport().get_camera_3d()
	if cam == null or lamps.is_empty():
		return out
	for i in studs.size() / STRIDE:
		var o := i * STRIDE
		var p := Vector3(studs[o], studs[o + 1] + 0.015, studs[o + 2])
		var lp: Vector3 = lamps[0][0]
		if p.distance_to(lp) > 45.0:
			continue
		var ax := Vector3(studs[o + 3], 0.0, studs[o + 4])
		out.append([snappedf(p.x - lp.x, 0.1), snappedf(p.z - lp.z, 0.1), snappedf(ax.x, 0.01), snappedf(ax.z, 0.01), int(studs[o + 5]),
			snappedf(_retro(p, ax, cam.global_position, lamps), 0.001)])
	return out


static func _retro(p: Vector3, ax: Vector3, eye: Vector3, lp: Array) -> float:
	var to_eye := (eye - p).normalized()
	var ret := 0.0
	for l: Array in lp:
		var to_l: Vector3 = (l[0] as Vector3) - p
		var d := to_l.length()
		if d > LAMP_REACH_M or d < 1.0:
			continue
		var ld := to_l / d
		var cone := smoothstep(BEAM_OUT, BEAM_IN, (l[1] as Vector3).dot(-ld))
		if cone <= 0.0:
			continue
		var fall := 1.0 / (1.0 + (d / BEAM_HALF_M) * (d / BEAM_HALF_M))
		var faces := absf(ax.dot(Vector3(ld.x, 0.0, ld.z).normalized()))
		var lobe := pow(maxf(ld.dot(to_eye), 0.0), LOBE)
		ret += cone * fall * faces * (lobe + SPILL)
	return ret


## A glint's colour: the lens colour `c` with its brightest channel at GLINT_CAP (the hue and saturation of amber and
## red survive the tonemap) and the strength `s` as its alpha, 0..1 (pure: the unit tests call it).
static func tint(c: Color, s: float) -> Color:
	var m := maxf(c.r, maxf(c.g, c.b))
	var k := GLINT_CAP / maxf(m, 1e-4)
	# the alpha rises fast (full from ALPHA_FULL): a mid-strength glint over a lamp-lit warm kerb must still read as its
	# own colour, not a blend that turns red to orange
	return Color(c.r * k, c.g * k, c.b * k, sqrt(clampf(s / ALPHA_FULL, 0.0, 1.0)))


## Prism plastic over a mirror backing: white, amber yellow, red (IRC:35 5.4). Amber sits at a linear hue of about 16
## degrees (about 40 on the screen after the filmic tonemap and the sRGB curve) and red near 1, so neither reads white, lemon or pink.
static func _refl(k: int) -> Color:
	return [Color(0.86, 0.87, 0.84), Color(1.0, 0.27, 0.0), Color(0.95, 0.03, 0.02)][clampi(k, 0, 2)]


static func _led(k: int) -> Color:
	return [Color(0.9, 0.95, 1.0), Color(1.0, 0.27, 0.0), Color(1.0, 0.03, 0.02)][clampi(k, 0, 2)]
