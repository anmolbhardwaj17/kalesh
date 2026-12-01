## How a crowd body's bake is packed for crowd_body.gdshader (P2-162; split out of crowd_bake.gd in P2-702): a pose
## row of the bone image (the 3 x 4 matrix rows of every bind, or a quaternion and a translation with the uniform scale:
## 2 texels a bind) and a detail level's mesh with the painter's and the skinning's inputs. Offline only.
extends RefCounted


static func write(data: PackedFloat32Array, width: int, row: int, mats: Array[Transform3D]) -> void:
	var o := row * width * 4
	for k in mats.size():
		var m := mats[k]
		var bx := m.basis.x
		var by := m.basis.y
		var bz := m.basis.z
		data[o] = bx.x
		data[o + 1] = by.x
		data[o + 2] = bz.x
		data[o + 3] = m.origin.x
		data[o + 4] = bx.y
		data[o + 5] = by.y
		data[o + 6] = bz.y
		data[o + 7] = m.origin.y
		data[o + 8] = bx.z
		data[o + 9] = by.z
		data[o + 10] = bz.z
		data[o + 11] = m.origin.z
		o += 12


## P2-702: one pose row in the quaternion format (2 texels a bind: the rotation quaternion, then the translation with
## the uniform scale in w). `last_q` holds each bind's previous quaternion: a sign flip is undone so neighbouring keys
## lerp the short way. Answers how far the matrices are from a rotation with one scale (0 for a rigid pose).
static func write_quat(data: PackedFloat32Array, width: int, row: int, mats: Array[Transform3D], last_q: Array[Quaternion]) -> float:
	var o := row * width * 4
	var err := 0.0
	for k in mats.size():
		var m := mats[k]
		var sc := m.basis.get_scale()
		var s := (sc.x + sc.y + sc.z) / 3.0
		var bx := m.basis.x / s
		var by := m.basis.y / s
		var bz := m.basis.z / s
		err = maxf(err, maxf(absf(sc.x - sc.y), absf(sc.y - sc.z)) / s)
		err = maxf(err, maxf(absf(bx.dot(by)), maxf(absf(by.dot(bz)), absf(bz.dot(bx)))))
		var q := Basis(bx, by, bz).orthonormalized().get_rotation_quaternion()
		if q.dot(last_q[k]) < 0.0:
			q = -q
		last_q[k] = q
		data[o] = q.x
		data[o + 1] = q.y
		data[o + 2] = q.z
		data[o + 3] = q.w
		data[o + 4] = m.origin.x
		data[o + 5] = m.origin.y
		data[o + 6] = m.origin.z
		data[o + 7] = s
		o += 8
	return err


## `lean` (P2-702, a MakeHuman row with no parts): the rest channel in half floats and the position, normal and UV
## compressed (Godot's compressed attributes: 16 bits in the mesh's box), so a mesh file is about two thirds the size.
## P2-706: `hair` (index list, may be empty) becomes a second surface, drawn by crowd_hair.gdshader (crowd_bodies.gd).
static func mesh(merged: Dictionary, idx: PackedInt32Array, lean := false, hair := PackedInt32Array()) -> ArrayMesh:
	var mesh := ArrayMesh.new()
	for part: PackedInt32Array in ([idx, hair] if not hair.is_empty() else [idx]):
		var sa := _surface(merged, part, lean)
		mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, sa[0], [], {}, int(sa[1]))
	return mesh


static func _surface(merged: Dictionary, idx: PackedInt32Array, lean: bool) -> Array:
	var map := {}
	var pos := PackedVector3Array()
	var nrm := PackedVector3Array()
	var uv := PackedVector2Array()
	var rest := PackedFloat32Array()
	var bidx := PackedByteArray()
	var bw := PackedByteArray()
	var ind := PackedInt32Array()
	var src_pos: PackedVector3Array = merged.pos
	var src_nrm: PackedVector3Array = merged.nrm
	var src_uv: PackedVector2Array = merged.uv
	var src_rest: PackedFloat32Array = merged.rest
	var src_bidx: PackedByteArray = merged.bidx
	var src_bw: PackedByteArray = merged.bw
	for i in idx:
		if not map.has(i):
			map[i] = pos.size()
			pos.append(src_pos[i])
			nrm.append(src_nrm[i])
			if not src_uv.is_empty():
				uv.append(src_uv[i])
			for k in 4:
				rest.append(src_rest[i * 4 + k])
				bidx.append(src_bidx[i * 4 + k])
				bw.append(src_bw[i * 4 + k])
		ind.append(int(map[i]))
	var arr := []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = pos
	arr[Mesh.ARRAY_NORMAL] = nrm
	if not uv.is_empty():
		arr[Mesh.ARRAY_TEX_UV] = uv
	arr[Mesh.ARRAY_CUSTOM0] = rest
	arr[Mesh.ARRAY_CUSTOM1] = bidx
	arr[Mesh.ARRAY_CUSTOM2] = bw
	arr[Mesh.ARRAY_INDEX] = ind
	var flags := (Mesh.ARRAY_CUSTOM_RGBA_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT) \
		| (Mesh.ARRAY_CUSTOM_RGBA8_UNORM << Mesh.ARRAY_FORMAT_CUSTOM1_SHIFT) \
		| (Mesh.ARRAY_CUSTOM_RGBA8_UNORM << Mesh.ARRAY_FORMAT_CUSTOM2_SHIFT)
	if lean:
		var half := PackedByteArray()
		half.resize(rest.size() * 2)
		for i in rest.size():
			half.encode_half(i * 2, rest[i])
		arr[Mesh.ARRAY_CUSTOM0] = half
		flags = (Mesh.ARRAY_CUSTOM_RGBA_HALF << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT) \
			| (Mesh.ARRAY_CUSTOM_RGBA8_UNORM << Mesh.ARRAY_FORMAT_CUSTOM1_SHIFT) \
			| (Mesh.ARRAY_CUSTOM_RGBA8_UNORM << Mesh.ARRAY_FORMAT_CUSTOM2_SHIFT) \
			| Mesh.ARRAY_FLAG_COMPRESS_ATTRIBUTES
	return [arr, flags]


## (P2-705) The index list of `merged` split into [the body's triangles, the face parts' triangles]: a face part
## triangle has its first vertex's rest w over `face_w` (crowd_bake.gd SLOT_BASE + FACE_SLOT).
static func face_split(merged: Dictionary, face_w: float) -> Array:
	var body := PackedInt32Array()
	var face := PackedInt32Array()
	var rest: PackedFloat32Array = merged.rest
	var idx: PackedInt32Array = merged.idx
	for t in range(0, idx.size(), 3):
		var into := face if rest[idx[t] * 4 + 3] > face_w else body
		into.append(idx[t])
		into.append(idx[t + 1])
		into.append(idx[t + 2])
	return [body, face]
