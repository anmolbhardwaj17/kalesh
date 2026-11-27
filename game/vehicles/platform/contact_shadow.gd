## The player's car's contact shadow (P2-630): a soft dark decal on the ground under the car, darkest under each tyre,
## so the car sits on the road at a 0.6 m eye even where the sun shadow falls to the side or a tree's shade covers it
## (the tyres read as floating without it). One Decal on the car's Lean node (it rides with the body), its box from the
## body's footprint and the wheels' hubs; the texture is made once and shared. Drawn only on layer 1 (the ground and the
## street), soft on steep faces, so it never paints the car's own sides.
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
