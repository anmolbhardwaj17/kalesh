## The string lights on a landmark at night (P2-675; night photos lal_mandir_2023-09-22 and _b, harness/design/
## reference/night/: warm white bulb chains on every pillar, in rows along each ledge of the red shikharas and up their
## ribs, the spires read as red paint between the dotted lines). A recipe notes runs of bulbs on its KitMesh (note_run,
## meta "bulbs": [a, b, out] in the landmark's frame); kit_build.gd hands them on as the build's "bulbs"; attach() draws
## every bulb of a landmark in one MultiMesh of camera-facing dots (string_bulb.gdshader), additive, at least a couple
## of pixels across far off so a row reads as a dotted line, lit by kit_night and shown only at night (flood_light.gd
## Night). The bulbs light nothing round them (a 5 W chain): the spires' light is the floods' (flood_light.gd). Pure but
## for attach().
extends RefCounted

const SHADER := preload("res://world/landmarks/string_bulb.gdshader")
## The bulbs' spacing along a chain (m; the photos: about a hand apart, read as dots at 10 m and lines from 40 m), how
## far a bulb stands off its face (m: the chain's clip), its size near (m) and its least size on screen (pixels at
## 720 rows; P2-640: a lone point under about 4 px is lost, a row of 2 px dots reads as a dotted line).
const STEP_M := 0.4
const OFF_M := 0.05
const SIZE_M := 0.11
const MIN_PX := 2.0
## The bulbs' colour (warm white, about 3000 K, a touch warmer than the floods) and strength.
const TINT := Color(1.0, 0.86, 0.66)
const STRENGTH := 1.6

static var _mat: ShaderMaterial = null


## Notes a chain of bulbs from `a` to `b` (the landmark's frame), standing OFF_M out along `out` (unit, the face's
## outward normal), one every `step` m, both ends included.
static func note_run(m: Object, a: Vector3, b: Vector3, out: Vector3, step := STEP_M) -> void:
	if not m.has_meta("bulbs"):
		m.set_meta("bulbs", PackedVector3Array())
	var pts: PackedVector3Array = m.get_meta("bulbs")
	var n := maxi(1, int(round(a.distance_to(b) / step)))
	var o := out.normalized() * OFF_M
	for i in n + 1:
		pts.append(a.lerp(b, float(i) / n) + o)
	m.set_meta("bulbs", pts)


## Notes a closed chain round `poly` (x, z outline) at height `y`, each side's bulbs standing out from its own face.
static func note_ring(m: Object, poly: PackedVector2Array, y: float, step := STEP_M) -> void:
	var c := Vector2.ZERO
	for q in poly:
		c += q
	c /= float(poly.size())
	for k in poly.size():
		var a := poly[k]
		var b := poly[(k + 1) % poly.size()]
		var mid := (a + b) * 0.5
		var n := Vector2(-(b - a).y, (b - a).x).normalized()
		if n.dot(mid - c) < 0.0:
			n = -n
		# (each corner once: a side runs from its start to a step short of its end)
		var len := a.distance_to(b)
		var cnt := maxi(1, int(round(len / step)))
		var o := Vector3(n.x, 0.0, n.y) * OFF_M
		if not m.has_meta("bulbs"):
			m.set_meta("bulbs", PackedVector3Array())
		var pts: PackedVector3Array = m.get_meta("bulbs")
		for i in cnt:
			var p := a.lerp(b, float(i) / cnt)
			pts.append(Vector3(p.x, y, p.y) + o)
		m.set_meta("bulbs", pts)


## The chains of a shikhara as Parts.shikhara draws it at level 0 (c the foot's middle, w its width, h its height,
## `tiers` its tiers, `body` the tiered body's share of h): a ring along the outer edge of every ledge, and a chain up
## each of the rathas' eight corners from the foot to the top tier (the photos: the ribs dotted to the amalaka).
static func shikhara(m: Object, c: Vector3, w: float, h: float, tiers := 7, body_share := 0.82) -> void:
	var body := h * body_share
	for k in tiers:
		var t1 := float(k + 1) / tiers
		var hw1 := w * 0.5 * (1.0 - 0.62 * pow(t1, 1.6))
		# the ledge: a slab hw1 * 1.05 out, its top at body * t1 (the chain along its face, under its top edge)
		note_ring(m, _square(c, hw1 * 1.05), c.y + body * t1 - 0.06, STEP_M)
	# the ribs: the rathas' corners of each tier, tier by tier up the steps (each tier's faces stand at its own width)
	for k in tiers:
		var t0 := float(k) / tiers
		var t1 := float(k + 1) / tiers
		var hw0 := w * 0.5 * (1.0 - 0.62 * pow(t0, 1.6))
		var y0 := c.y + body * t0 + 0.12
		var y1 := c.y + body * t1 - 0.2
		if y1 - y0 < 0.3:
			continue
		for q in [Vector2(-1, -1), Vector2(1, -1), Vector2(1, 1), Vector2(-1, 1)]:
			for p: Vector2 in [Vector2(q.x * hw0 * 0.75, q.y * hw0), Vector2(q.x * hw0, q.y * hw0 * 0.75)]:
				var out := Vector3(q.x, 0.0, q.y).normalized()
				note_run(m, Vector3(c.x + p.x, y0, c.z + p.y), Vector3(c.x + p.x, y1, c.z + p.y), out, STEP_M)


static func _square(c: Vector3, hw: float) -> PackedVector2Array:
	return PackedVector2Array([Vector2(c.x - hw, c.z - hw), Vector2(c.x + hw, c.z - hw), Vector2(c.x + hw, c.z + hw), Vector2(c.x - hw, c.z + hw)])


## The bulbs of a built landmark (the build's "bulbs") under `root` as one MultiMesh, or null when it has none.
static func attach(root: Node3D, r: Dictionary) -> MultiMeshInstance3D:
	var pts: Variant = r.get("bulbs", PackedVector3Array())
	if not (pts is PackedVector3Array or pts is Array) or (pts as Variant).size() == 0:
		return null
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	var q := QuadMesh.new()
	q.size = Vector2(1, 1)
	mm.mesh = q
	mm.instance_count = (pts as Variant).size()
	var aabb := AABB()
	for i in mm.instance_count:
		var p: Vector3 = pts[i]
		mm.set_instance_transform(i, Transform3D(Basis(), p))
		aabb = AABB(p, Vector3.ZERO) if i == 0 else aabb.expand(p)
	mm.custom_aabb = aabb.grow(1.0)
	var mi := MultiMeshInstance3D.new()
	mi.name = "StringLights"
	mi.multimesh = mm
	mi.material_override = material()
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mi.extra_cull_margin = 2.0
	mi.visible = false
	mi.add_to_group("night_light_extras")
	root.add_child(mi)
	return mi


## The bulbs' material (shared by every landmark).
static func material() -> ShaderMaterial:
	if _mat == null:
		_mat = ShaderMaterial.new()
		_mat.shader = SHADER
		_mat.render_priority = 1
		var t := TINT.srgb_to_linear()
		_mat.set_shader_parameter("tint", Vector3(t.r, t.g, t.b))
		_mat.set_shader_parameter("strength", STRENGTH)
		_mat.set_shader_parameter("size_m", SIZE_M)
		_mat.set_shader_parameter("min_px", MIN_PX)
	return _mat
