## Measures of a crowd body's bake (P2-162 walk speed; P2-701 the MakeHuman body: rest space, walk slide, palms), split
## from crowd_bake.gd (offline, never run by the game). Pure except rest_space, which builds a mesh and a skin.
extends RefCounted


## A walk's own ground speed (m/s): how fast a planted foot moves back under the body. A foot counts as planted while
## the ball of the foot is within PLANT_M of its lowest height of the cycle (the ankle rolls over the sole and reads
## 14 percent slow on the built walk; the ball stays put from foot flat to push off).
const PLANT_M := 0.012


static func walk_speed(left: PackedVector3Array, right: PackedVector3Array, dt: float) -> float:
	var n := left.size()
	if n < 4:
		return 0.0
	var travel := 0.0
	var time := 0.0
	for foot: PackedVector3Array in [left, right]:
		var low := INF
		for p in foot:
			low = minf(low, p.y)
		for f in n:
			var g := (f + 1) % n
			if foot[f].y > low + PLANT_M or foot[g].y > low + PLANT_M:
				continue
			travel += Vector2(foot[g].x - foot[f].x, foot[g].z - foot[f].z).length()
			time += dt
	return travel / time if time > 0.0 else 0.0


## P2-701: how far a walk's planted ball of the foot slips while the body moves on at `speed` (the walk is baked in
## place, so a planted ball moves back under the body): the distance the ball moves on the ground over the planted
## frames (its in-place step plus the body's travel, along the body's +Z and sideways) over the distance walked in
## those frames. 0 is a foot that holds still on the ground. Pure (tested in test_mh_bodies.gd).
static func walk_slide(left: PackedVector3Array, right: PackedVector3Array, dt: float, speed: float) -> float:
	var n := left.size()
	if n < 4 or speed <= 0.0:
		return 0.0
	var slip := 0.0
	var walked := 0.0
	for foot: PackedVector3Array in [left, right]:
		var low := INF
		for p in foot:
			low = minf(low, p.y)
		for f in n:
			var g := (f + 1) % n
			if foot[f].y > low + PLANT_M or foot[g].y > low + PLANT_M:
				continue
			slip += Vector2(foot[g].x - foot[f].x, foot[g].z - foot[f].z + speed * dt).length()
			walked += speed * dt
	return slip / walked if walked > 0.0 else 0.0


## P2-701: the palm's normal of a hand (model space, out of the palm) in the pose `global` (bone globals): the
## finger direction (hand to the middle finger's root) crossed with the line across the knuckles. ZERO without fingers.
static func palm_normal(sk: Skeleton3D, global: Array, root_xf: Transform3D, side: String) -> Vector3:
	var ids := [sk.find_bone(side + "Hand"), sk.find_bone(side + "MiddleProximal"), sk.find_bone(side + "IndexProximal"), sk.find_bone(side + "LittleProximal")]
	if ids.has(-1):
		return Vector3.ZERO
	var p := []
	for b: int in ids:
		p.append(root_xf * (global[b] as Transform3D).origin)
	return palm_from(p[0], p[1], p[2], p[3], side)


## The palm's normal from the hand's root, the middle, index and little fingers' roots (pure, tested). For both hands
## it points out of the palm.
static func palm_from(hand: Vector3, middle: Vector3, index: Vector3, little: Vector3, side: String) -> Vector3:
	var n := (middle - hand).cross(index - little).normalized()
	return -n if side == "Right" else n


## Degrees between a palm's normal and the level direction to the body's middle line (a left hand, at +X, looks
## along -X): about 0 when a hanging hand's palm faces the thigh, 90 when it faces forward, back or up and down.
static func palm_in_deg(n: Vector3, side: String) -> float:
	if n == Vector3.ZERO:
		return -1.0
	var inward := Vector3(-1, 0, 0) if side == "Left" else Vector3(1, 0, 0)
	return snappedf(rad_to_deg(n.angle_to(inward)), 0.1)


## P2-701: when skinning the mesh in its skeleton's rest moves a vertex more than 1 mm (the vertices are not stored
## in the skeleton's rest space), {mesh, skin}: the mesh's vertices and normals skinned into that space and a skin
## whose bind poses are the inverse global rests, so rest skinning is the identity. {} when it already is.
static func rest_space(mesh: Mesh, skin: Skin, sk: Skeleton3D, bind_bone: PackedInt32Array) -> Dictionary:
	var rest_bind: Array[Transform3D] = []
	for k in skin.get_bind_count():
		rest_bind.append(sk.get_bone_global_rest(bind_bone[k]) * skin.get_bind_pose(k) if bind_bone[k] >= 0 else Transform3D.IDENTITY)
	var off := 0.0
	var out := ArrayMesh.new()
	for s in mesh.get_surface_count():
		var arr := mesh.surface_get_arrays(s)
		var p: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
		var n: PackedVector3Array = arr[Mesh.ARRAY_NORMAL]
		var b: PackedInt32Array = arr[Mesh.ARRAY_BONES]
		var w: PackedFloat32Array = arr[Mesh.ARRAY_WEIGHTS]
		if p.is_empty() or b.is_empty():
			return {}
		var per := b.size() / p.size()
		for v in p.size():
			var bx := Vector3.ZERO
			var by := Vector3.ZERO
			var bz := Vector3.ZERO
			var o := Vector3.ZERO
			var sum := 0.0
			for k in per:
				var wk := w[v * per + k]
				if wk <= 0.0:
					continue
				var m := rest_bind[b[v * per + k]]
				bx += m.basis.x * wk
				by += m.basis.y * wk
				bz += m.basis.z * wk
				o += m.origin * wk
				sum += wk
			if sum <= 0.0:
				continue
			var xf := Transform3D(Basis(bx / sum, by / sum, bz / sum), o / sum)
			var q := xf * p[v]
			off = maxf(off, q.distance_to(p[v]))
			p[v] = q
			if not n.is_empty():
				n[v] = (xf.basis * n[v]).normalized()
		# only what the bake reads (a model's custom channels need their format flags; the bake never reads them)
		var keep := []
		keep.resize(Mesh.ARRAY_MAX)
		keep[Mesh.ARRAY_VERTEX] = p
		keep[Mesh.ARRAY_NORMAL] = n
		keep[Mesh.ARRAY_TEX_UV] = arr[Mesh.ARRAY_TEX_UV]
		# P2-703: a dressed body's wardrobe slot (colour) and vertex index (UV2), read by the bake and crowd_blend.gd
		keep[Mesh.ARRAY_TEX_UV2] = arr[Mesh.ARRAY_TEX_UV2]
		keep[Mesh.ARRAY_COLOR] = arr[Mesh.ARRAY_COLOR]
		keep[Mesh.ARRAY_BONES] = b
		keep[Mesh.ARRAY_WEIGHTS] = w
		keep[Mesh.ARRAY_INDEX] = arr[Mesh.ARRAY_INDEX]
		out.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, keep, [], {}, Mesh.ARRAY_FLAG_USE_8_BONE_WEIGHTS if per == 8 else 0)
	if off <= 0.001:
		return {}
	var sk2 := Skin.new()
	for k in skin.get_bind_count():
		var inv := sk.get_bone_global_rest(bind_bone[k]).affine_inverse() if bind_bone[k] >= 0 else Transform3D.IDENTITY
		if skin.get_bind_name(k) != &"":
			sk2.add_named_bind(skin.get_bind_name(k), inv)
		else:
			sk2.add_bind(skin.get_bind_bone(k), inv)
	return {"mesh": out, "skin": sk2}


## P2-731: a shoulder in the pose `global` (bone globals, skeleton space): `clav` the clavicle's direction (its root to
## the upper arm's head), `elev` its degrees above level, `upper` the upper arm's direction, `rise` the upper arm's
## head above the clavicle's root, `neck` below the neck's root and `hips` above the hips (m). {} without the bones.
static func shoulder(sk: Skeleton3D, global: Array, side: String) -> Dictionary:
	var ids := [sk.find_bone(side + "Shoulder"), sk.find_bone(side + "UpperArm"), sk.find_bone(side + "LowerArm"), sk.find_bone("Neck"), sk.find_bone("Hips")]
	if ids.has(-1):
		return {}
	var c := (global[ids[0]] as Transform3D).origin
	var u := (global[ids[1]] as Transform3D).origin
	var clav := (u - c).normalized()
	return {"clav": clav, "elev": rad_to_deg(asin(clampf(clav.y, -1.0, 1.0))), "upper": ((global[ids[2]] as Transform3D).origin - u).normalized(),
		"rise": u.y - c.y, "neck": (global[ids[3]] as Transform3D).origin.y - u.y, "hips": u.y - (global[ids[4]] as Transform3D).origin.y}



## (P2-715) The CPU twin of crowd_body.gdshaderinc dupatta_sway (same constants): the sway (m, rest axes) of a dupatta's
## rest point `r` on a body `h` m tall walking at `rate` cycles a second, at walk phase `ph`.
const SWAY_RATE := 0.6
const SWAY_TRAIL := 0.035
const SWAY_SIDE := 0.018


static func dupatta_sway(r: Vector3, h: float, rate: float, ph: float) -> Vector3:
	var m := clampf((0.8 * h - r.y) / (0.3 * h), 0.0, 1.0)
	m *= m * (0.33 if r.z > 0.0 else 1.0)
	var walk := smoothstep(SWAY_RATE, SWAY_RATE + 0.25, rate)
	var a := m * walk
	var out_z := a * SWAY_TRAIL * (0.55 + 0.45 * sin(ph * TAU * 2.0))
	return Vector3(a * SWAY_SIDE * sin(ph * TAU), 0.0, out_z if r.z > 0.0 else -out_z)


## (P2-715) How far the point `r` travels over one walk cycle (the largest distance between two of `steps` phases, m).
static func sway_range(r: Vector3, h: float, rate: float, steps: int = 48) -> float:
	var ps: Array[Vector3] = []
	for i in steps:
		ps.append(dupatta_sway(r, h, rate, float(i) / float(steps)))
	var best := 0.0
	for a in ps:
		for b in ps:
			best = maxf(best, a.distance_to(b))
	return best
