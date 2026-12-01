## (P2-762) Where a rest-space point of a crowd person is now drawn: the shader's skinning (crowd_body.gdshaderinc
## pose_rows and sample_pose) done on the CPU for the body's near-level head vertex nearest the point, then the
## person's transform. The skin sheet (harness/verify/scripts/crowd_lineup.js) projects the cheek from it, so the cheek
## point follows the head in a walk (walk_c bobs and leans the head; the rest point read the cheek off the face).
## Debug only: the people sheet (people_probe.gd `restPoints`).
extends RefCounted

const CrowdBodies := preload("res://characters/crowd/crowd_bodies.gd")


## World positions of `pts` (rest space of the body, metres, the model facing +Z) for person `id`.
static func points(bodies: CrowdBodies, id: int, pts: Array) -> Array:
	var body: String = bodies._body[id]
	var b: Dictionary = bodies.bodies[body]
	var mat: ShaderMaterial = b.material
	var tex: Texture2D = mat.get_shader_parameter("bone_tex")
	if tex == null or (b.levels as Array).is_empty():
		return []
	var img: Image = tex.get_image()
	if img.is_compressed():
		img.decompress()
	var quat := float(mat.get_shader_parameter("bone_quat")) > 0.5
	var mesh: Mesh = (b.levels[0].mm as MultiMesh).mesh
	var arr: Array = mesh.surface_get_arrays(0)
	var verts: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
	var rest := _floats(arr[Mesh.ARRAY_CUSTOM0], verts.size())
	var bidx: PackedByteArray = arr[Mesh.ARRAY_CUSTOM1]
	var bw: PackedByteArray = arr[Mesh.ARRAY_CUSTOM2]
	var now: Color = bodies._now[id]
	var k: Dictionary = b.clips[(b.clip_ids as Array)[int(now.r)]]
	var ph := fposmod(now.g + bodies.time * now.b, 1.0)
	var row := float(k.row) + ph * float(k.frames)
	var xf: Transform3D = bodies.transform_of(id)
	var out := []
	for p: Array in pts:
		var want := Vector3(float(p[0]), float(p[1]), float(p[2]))
		var best := -1
		var best_z := -INF
		# the front-most head vertex within 1 cm of the point across the face (its x and y), the face's own surface
		for i in verts.size():
			var region := floori(float(bw[i * 4 + 3]) / 32.0 + 0.5)
			if region != 0:
				continue
			if absf(rest[i * 4] - want.x) > 0.01 or absf(rest[i * 4 + 1] - want.y) > 0.01:
				continue
			if rest[i * 4 + 2] > best_z:
				best_z = rest[i * 4 + 2]
				best = i
		if best < 0:
			out.append(xf * want)
			continue
		var m := Transform3D(Basis(Vector3.ZERO, Vector3.ZERO, Vector3.ZERO), Vector3.ZERO)
		var wsum := 0.0
		for j in 4:
			var w := float(bw[best * 4 + j]) / 255.0 if j < 3 else 0.0
			if j == 3:
				w = maxf(0.0, 1.0 - wsum)
			wsum += w
			if w <= 0.0:
				continue
			var bm := _bind(img, bidx[best * 4 + j], row, quat)
			m.basis = Basis(m.basis.x + bm.basis.x * w, m.basis.y + bm.basis.y * w, m.basis.z + bm.basis.z * w)
			m.origin += bm.origin * w
		out.append(xf * (m * verts[best]))
	return out


## The skinning matrix of bind `bi` at fractional row `row` (the texture's linear filter between two rows).
static func _bind(img: Image, bi: int, row: float, quat: bool) -> Transform3D:
	var r0 := clampi(floori(row), 0, img.get_height() - 1)
	var r1 := clampi(r0 + 1, 0, img.get_height() - 1)
	var f := row - floorf(row)
	if quat:
		var qc := img.get_pixel(bi * 2, r0).lerp(img.get_pixel(bi * 2, r1), f)
		var tc := img.get_pixel(bi * 2 + 1, r0).lerp(img.get_pixel(bi * 2 + 1, r1), f)
		var q := Quaternion(qc.r, qc.g, qc.b, qc.a).normalized()
		return Transform3D(Basis(q).scaled(Vector3.ONE * tc.a), Vector3(tc.r, tc.g, tc.b))
	var rows: Array[Color] = []
	for t in 3:
		rows.append(img.get_pixel(bi * 3 + t, r0).lerp(img.get_pixel(bi * 3 + t, r1), f))
	# texel t is row t of the 3 x 4 matrix
	var bx := Basis(Vector3(rows[0].r, rows[1].r, rows[2].r), Vector3(rows[0].g, rows[1].g, rows[2].g), Vector3(rows[0].b, rows[1].b, rows[2].b))
	return Transform3D(bx, Vector3(rows[0].a, rows[1].a, rows[2].a))


## CUSTOM0 as floats (RGBA float or the lean level's half floats).
static func _floats(v: Variant, n: int) -> PackedFloat32Array:
	if v is PackedFloat32Array:
		return v
	var out := PackedFloat32Array()
	var bytes: PackedByteArray = v
	out.resize(n * 4)
	for i in mini(n * 4, bytes.size() / 2):
		out[i] = bytes.decode_half(i * 2)
	return out
