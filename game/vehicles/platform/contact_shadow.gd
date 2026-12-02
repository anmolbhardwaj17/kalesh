## The player's car's contact shadow (P2-630): a soft dark decal on the ground under the car, darkest under each tyre,
## so the car sits on the road at a 0.6 m eye even where the sun shadow falls to the side or a tree's shade covers it
## (the tyres read as floating without it). One Decal on the car's Lean node (it rides with the body), its box from the
## body's footprint and the wheels' hubs; the texture is made once and shared. Drawn only on layer 1 (the ground and the
## street), soft on steep faces, so it never paints the car's own sides.
## (P2-639) The traffic and parked vehicles' contact shadow is the second half: a unit box drawn with
## car_contact.gdshader (a screen space decal from the depth buffer) fitted to each delivered or platform model (fit()):
## a child of each traffic body (body_shadow(), traffic_bodies.gd dress) and one MultiMesh a tile for the parked ones
## (parked_node(), plot_dress.gd). Nodes named CarShadow* (stream('layers', {hide: ['CarShadow*']}) for a cost A/B).
## No class_name: loaded by path.
extends RefCounted

const SIZE := Vector2i(64, 128)
## Alpha under the body (the open middle) and under a tyre's contact.
const BODY_A := 0.7
const TYRE_A := 0.92
## The box's height (m), centred a little over the ground: the decal reaches the road through a 15 cm camber or kerb.
const BOX_H := 0.5
const MARGIN_M := 0.12

static var _tex: ImageTexture = null


## The decal under vehicle `v` (a node with a `Lean` child and wheel hubs), or null when it has no body box.
static func attach(v: Node) -> Decal:
	var lean := v.get_node_or_null("Lean") as Node3D
	if lean == null:
		return null
	var box := _footprint(v)
	if box.size.x <= 0.1 or box.size.z <= 0.1:
		return null
	var d := Decal.new()
	d.name = "ContactShadow"
	var hubs: Array[Vector2] = []
	var nodes: Variant = v.get("_wheel_nodes")
	if nodes is Array:
		for w: Variant in nodes:
			if w is Node3D:
				var p := lean.to_local((w as Node3D).global_position)
				hubs.append(Vector2((p.x - box.position.x) / box.size.x, (p.z - box.position.z) / box.size.z))
	d.texture_albedo = _texture(hubs, box.size)
	d.modulate = Color(0, 0, 0, 1)
	d.albedo_mix = 1.0
	d.size = Vector3(box.size.x, BOX_H, box.size.z)
	d.upper_fade = 0.3
	d.lower_fade = 0.3
	d.normal_fade = 0.5
	d.cull_mask = 1
	d.position = Vector3(box.position.x + box.size.x * 0.5, 0.05, box.position.z + box.size.z * 0.5)
	lean.add_child(d)
	return d


## The body's footprint in the Lean frame (x and z; y unused), a margin out.
static func _footprint(v: Node) -> AABB:
	var lean := v.get_node("Lean") as Node3D
	var kit: Variant = v.get("body_kit")
	var ab := AABB()
	if kit != null and kit.get("body") is MeshInstance3D:
		var b := kit.body as MeshInstance3D
		var xf := lean.global_transform.affine_inverse() * b.global_transform
		ab = xf * b.get_aabb()
	else:
		var t: Variant = v.get("tune")
		if t == null:
			return AABB()
		var h: Vector3 = t.box_half
		ab = AABB(Vector3(-h.x, 0, -h.z), Vector3(h.x * 2, 1, h.z * 2))
	return ab.grow(MARGIN_M)


## A soft rounded footprint, darker at each hub's contact (hubs in 0..1 of the box, x across, y along).
static func _texture(hubs: Array[Vector2], size_m: Vector3) -> ImageTexture:
	if _tex != null and hubs.is_empty():
		return _tex
	var img := Image.create(SIZE.x, SIZE.y, false, Image.FORMAT_RGBA8)
	# a tyre's dark patch: about 0.3 m across, 0.45 m along
	var rx := 0.17 / size_m.x
	var rz := 0.26 / size_m.z
	for j in SIZE.y:
		var v := (j + 0.5) / SIZE.y
		for i in SIZE.x:
			var u := (i + 0.5) / SIZE.x
			var ex := absf(u - 0.5) * 2.0
			var ez := absf(v - 0.5) * 2.0
			var body := (1.0 - smoothstep(0.7, 1.0, ex)) * (1.0 - smoothstep(0.8, 1.0, ez))
			var a := BODY_A * body
			for h: Vector2 in hubs:
				var dx := (u - h.x) / rx
				var dz := (v - h.y) / rz
				var r2 := dx * dx + dz * dz
				a = maxf(a, TYRE_A * (1.0 - smoothstep(0.25, 1.0, r2)))
			img.set_pixel(i, j, Color(0, 0, 0, a))
	var tex := ImageTexture.create_from_image(img)
	if hubs.is_empty():
		_tex = tex
	return tex


# ---- (P2-639) the traffic and parked vehicles' contact shadow: a screen space decal box (car_contact.gdshader) ----

const CarContact := preload("res://vehicles/platform/car_contact.gdshader")
## The box reaches this far under the vehicle's ground plane (m; the shader's ground_up) and CAR_BOX_H in all; the
## footprint is CAR_MARGIN wider on each side than the body (the shader's margin).
const BELOW_M := 0.2
const CAR_BOX_H := 0.6
const CAR_MARGIN := 0.18
## A traffic body's shadow is drawn to this distance (m); the shader fades it out before (its `fade`).
const CAR_RANGE_M := 72.0

static var _box: BoxMesh = null
static var _mats := {}
static var _fits := {}


## The unit box every contact shadow draws (shared).
static func box_mesh() -> BoxMesh:
	if _box == null:
		_box = BoxMesh.new()
		_box.size = Vector3.ONE
	return _box


## The contact shadow material: `multimesh` true reads the hubs from INSTANCE_CUSTOM (a parked MultiMesh), else from
## the body's instance uniform `hubs`.
static func car_material(multimesh: bool) -> ShaderMaterial:
	if not _mats.has(multimesh):
		var m := ShaderMaterial.new()
		m.shader = CarContact
		m.set_shader_parameter("from_custom", 1 if multimesh else 0)
		m.set_shader_parameter("ground_up", BELOW_M)
		m.set_shader_parameter("margin", CAR_MARGIN)
		_mats[multimesh] = m
	return _mats[multimesh]


## The box of a vehicle model (a vehicle_models.gd dictionary: its traffic mesh's box, its wheels) in the model's frame
## and its hubs [front x, front z, rear x, rear z] from the box's middle (m); cached per model id. [] when the model
## has no mesh to measure.
static func fit(m: Dictionary) -> Array:
	var id := str(m.get("id", ""))
	if id != "" and _fits.has(id):
		return _fits[id]
	var ab := AABB()
	if m.get("traffic") is Mesh:
		ab = (m.traffic as Mesh).get_aabb()
	else:
		var dims: Array = (m.get("meta", {}) as Dictionary).get("dims", [])
		if dims.size() >= 3:
			ab = AABB(Vector3(-float(dims[0]) * 0.5, 0.0, -float(dims[2]) * 0.5), Vector3(float(dims[0]), float(dims[1]), float(dims[2])))
	if ab.size.x < 0.2 or ab.size.z < 0.5:
		return []
	var c := ab.get_center()
	var ground := ab.position.y
	var wheels: Array = m.get("wheels", [])
	var front := []
	var rear := []
	for w: Variant in wheels:
		if w is Dictionary and (w as Dictionary).get("pos") is Vector3:
			var p: Vector3 = w.pos
			(front if p.z < c.z else rear).append(p)
	if not front.is_empty() and not rear.is_empty():
		ground = INF
		for w: Dictionary in wheels:
			ground = minf(ground, (w.pos as Vector3).y - float(w.get("r", 0.3)))
	var hubs := Vector4(ab.size.x * 0.4, -ab.size.z * 0.33, ab.size.x * 0.4, ab.size.z * 0.33)
	if not front.is_empty() and not rear.is_empty():
		hubs = Vector4(_hub_x(front, c.x), _hub_z(front, c.z), _hub_x(rear, c.x), _hub_z(rear, c.z))
	var size := Vector3(ab.size.x + CAR_MARGIN * 2.0, CAR_BOX_H, ab.size.z + CAR_MARGIN * 2.0)
	var xf := Transform3D(Basis.from_scale(size), Vector3(c.x, ground - BELOW_M + CAR_BOX_H * 0.5, c.z))
	var out := [xf, hubs]
	if id != "":
		_fits[id] = out
	return out


static func _hub_x(ps: Array, cx: float) -> float:
	var x := 0.0
	for p: Vector3 in ps:
		x = maxf(x, absf(p.x - cx))
	return x


static func _hub_z(ps: Array, cz: float) -> float:
	var z := 0.0
	for p: Vector3 in ps:
		z += p.z - cz
	return z / ps.size()


## A traffic body's contact shadow (a child of its node, no shadow of its own), from fit(); null for [].
static func body_shadow(f: Array) -> MeshInstance3D:
	if f.size() < 2:
		return null
	var mi := MeshInstance3D.new()
	mi.name = "CarShadow"
	mi.mesh = box_mesh()
	mi.material_override = car_material(false)
	mi.transform = f[0]
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mi.visibility_range_end = CAR_RANGE_M
	mi.set_instance_shader_parameter("hubs", f[1])
	return mi


## A parked vehicle's row of the shadow MultiMesh (a 3 x 4 transform and the hubs as custom data): its box placed by
## the vehicle's transform `xf`.
static func row(xf: Transform3D, f: Array) -> PackedFloat32Array:
	var t: Transform3D = xf * (f[0] as Transform3D)
	var b := t.basis
	var o := t.origin
	var h: Vector4 = f[1]
	return PackedFloat32Array([b.x.x, b.y.x, b.z.x, o.x, b.x.y, b.y.y, b.z.y, o.y, b.x.z, b.y.z, b.z.z, o.z, h.x, h.y, h.z, h.w])


## The contact shadows of a tile's parked model vehicles in one MultiMesh (plot_dress.gd's groups {id: {model, rows}},
## `stride` floats a vehicle with its 3 x 4 transform first, origins in the tile); null when none fits.
static func parked_node(groups: Dictionary, stride: int) -> MultiMeshInstance3D:
	var buf := PackedFloat32Array()
	for id: String in groups:
		var g: Dictionary = groups[id]
		var f := fit(g.model)
		if f.size() < 2:
			continue
		var rows: PackedFloat32Array = g.rows
		for i in rows.size() / stride:
			var r := rows.slice(i * stride, i * stride + 12)
			var xf := Transform3D(Basis(Vector3(r[0], r[4], r[8]), Vector3(r[1], r[5], r[9]), Vector3(r[2], r[6], r[10])), Vector3(r[3], r[7], r[11]))
			buf.append_array(row(xf, f))
	if buf.is_empty():
		return null
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_custom_data = true
	mm.mesh = box_mesh()
	mm.instance_count = buf.size() / 16
	mm.buffer = buf
	var mi := MultiMeshInstance3D.new()
	mi.multimesh = mm
	mi.material_override = car_material(true)
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	return mi
