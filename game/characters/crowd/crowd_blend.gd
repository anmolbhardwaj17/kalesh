## Build-time body blends and row scales of the MakeHuman crowd (P2-702, plan P2-697 step 3; offline: run by
## characters/tools/build_crowd.gd before the bake, never by the game). All 17 delivered MakeHuman bodies share one
## topology and one skeleton (game/data/people/mh_bodies.json topologyHash), so an in-between body is a lerp of two of
## them: the vertex positions in the skeleton's rest space and the bone rests (each bone's global rest interpolated,
## its local rest derived from its parent's), then the skin's binds remade as the inverse of the blended global rests.
## A row `height` (a teen or a kid made Delhi tall) then scales the rest pose about the skeleton's origin (the feet).
## A MultiMesh row has one skeleton rest, so a blend is a body of its own (no run-time morph targets).
extends RefCounted

const Measure := preload("res://characters/crowd/crowd_measure.gd")


## Global rest of every bone of `a` interpolated toward `b` by `w` (rotation slerped, origin lerped), then the origins
## scaled by `s` about the skeleton's origin. Pure maths on arrays of Transform3D (one per bone, the same bone order).
static func blend_globals(a: Array, b: Array, w: float, s := 1.0) -> Array[Transform3D]:
	var out: Array[Transform3D] = []
	for i in a.size():
		var ta: Transform3D = a[i]
		var tb: Transform3D = b[i] if not b.is_empty() else ta
		var q := ta.basis.get_rotation_quaternion().slerp(tb.basis.get_rotation_quaternion(), w)
		var sc := ta.basis.get_scale().lerp(tb.basis.get_scale(), w)
		out.append(Transform3D(Basis(q).scaled_local(sc), ta.origin.lerp(tb.origin, w) * s))
	return out


## Local rests from global ones: parent[i] the parent index (-1 for a root).
static func locals(globals: Array, parent: PackedInt32Array) -> Array[Transform3D]:
	var out: Array[Transform3D] = []
	for i in globals.size():
		var g: Transform3D = globals[i]
		out.append(g if parent[i] < 0 else (globals[parent[i]] as Transform3D).affine_inverse() * g)
	return out


## Vertex positions lerped by `w` and scaled by `s` (the rest-space positions of two bodies of one topology).
static func blend_points(a: PackedVector3Array, b: PackedVector3Array, w: float, s := 1.0) -> PackedVector3Array:
	var out := PackedVector3Array()
	out.resize(a.size())
	for i in a.size():
		out[i] = (a[i].lerp(b[i], w) if not b.is_empty() else a[i]) * s
	return out


## The vertex order of a body B in body A's (one topology, each import its own order): perm[vertex of B] = the vertex
## of A with the same UV. {perm} or {error} when a UV is missing or repeated, or B's triangles mapped are not A's.
## The match key of a surface's vertices: the UV, or (P2-703, a body dressed by mh_dress.mjs, whose garments may repeat
## a UV) the vertex index of the second UV with the UV folded in, the same in every body dressed in one outfit.
static func _key(x: Array) -> PackedVector2Array:
	var uv: PackedVector2Array = x[Mesh.ARRAY_TEX_UV]
	var uv2: Variant = x[Mesh.ARRAY_TEX_UV2]
	if uv2 == null or (uv2 as PackedVector2Array).size() != uv.size():
		return uv
	var out := PackedVector2Array()
	out.resize(uv.size())
	for i in uv.size():
		out[i] = Vector2((uv2 as PackedVector2Array)[i].x, uv[i].x * 1000.0 + uv[i].y)
	return out


static func match_order(uv_a: PackedVector2Array, idx_a: PackedInt32Array, uv_b: PackedVector2Array, idx_b: PackedInt32Array) -> Dictionary:
	if uv_a.size() != uv_b.size() or idx_a.size() != idx_b.size():
		return {"error": "the two meshes do not share one topology (%d and %d vertices, %d and %d indices)" % [uv_a.size(), uv_b.size(), idx_a.size(), idx_b.size()]}
	# P2-703: two bodies dressed by mh_dress.mjs come out of the import in one order (the same triangles and UVs):
	# kept as they are (a garment may repeat a UV on two vertices, which the UV match below cannot take)
	if idx_a == idx_b and uv_a == uv_b:
		var same := PackedInt32Array()
		same.resize(uv_a.size())
		for i in uv_a.size():
			same[i] = i
		return {"perm": same}
	var at := {}
	for i in uv_a.size():
		if at.has(uv_a[i]):
			return {"error": "UV %s is on two vertices of A: the vertices cannot be matched by UV" % str(uv_a[i])}
		at[uv_a[i]] = i
	var perm := PackedInt32Array()
	perm.resize(uv_b.size())
	for i in uv_b.size():
		if not at.has(uv_b[i]):
			return {"error": "vertex %d of B (UV %s) has no vertex of A with its UV" % [i, str(uv_b[i])]}
		perm[i] = int(at[uv_b[i]])
	# the import splits each quad (and n-gon) along a diagonal that depends on the body: a triangle of B that is not one
	# of A must lie in one polygon of A (each pair of its corners in one triangle of A or in two that share an edge);
	# A's triangles are kept
	var tris := {}
	var of_vertex := {}
	for t in range(0, idx_a.size(), 3):
		tris[_tri_key(idx_a[t], idx_a[t + 1], idx_a[t + 2])] = true
		for c in 3:
			if not of_vertex.has(idx_a[t + c]):
				of_vertex[idx_a[t + c]] = []
			(of_vertex[idx_a[t + c]] as Array).append(t)
	var resplit := 0
	for t in range(0, idx_b.size(), 3):
		var a := perm[idx_b[t]]
		var b := perm[idx_b[t + 1]]
		var c := perm[idx_b[t + 2]]
		if tris.has(_tri_key(a, b, c)):
			continue
		for pair: Vector2i in [Vector2i(a, b), Vector2i(b, c), Vector2i(c, a)]:
			if not _near(idx_a, of_vertex, pair.x, pair.y):
				return {"error": "triangle %d of B is not in a polygon of A once its vertices are matched by UV" % (t / 3)}
		resplit += 1
	return {"perm": perm, "resplit": resplit}


## Vertices u and v of a mesh (indices `idx`, triangles by vertex `of_vertex`) are in one triangle or in two that share
## an edge.
static func _near(idx: PackedInt32Array, of_vertex: Dictionary, u: int, v: int) -> bool:
	for t1: int in of_vertex.get(u, []):
		for t2: int in of_vertex.get(v, []):
			if t1 == t2:
				return true
			var shared := 0
			for i in 3:
				for j in 3:
					if idx[t1 + i] == idx[t2 + j]:
						shared += 1
			if shared >= 2:
				return true
	return false


## A triangle's key that does not depend on which corner it starts at (the winding is kept).
static func _tri_key(a: int, b: int, c: int) -> Vector3i:
	if a <= b and a <= c:
		return Vector3i(a, b, c)
	if b <= a and b <= c:
		return Vector3i(b, c, a)
	return Vector3i(c, a, b)


## The scale that makes a body of `height` metres (rest top over rest bottom) `want` metres tall (1 when want is 0).
static func scale_for(height: float, want: float) -> float:
	return want / height if want > 0.0 and height > 0.0 else 1.0


## Blends the body of `scene_a` (an instantiated MakeHuman model, changed in place) toward `scene_b` (null: none) by
## `w`, then scales it to `height` metres (0: kept). Answers {ok, error, scale, height, from: [ha, hb], heads: {bone:
## [blended, mean of the sources]}} with heads of the hands and feet before the scale, for the blend check.
static func apply(scene_a: Node, scene_b: Node, w: float, height := 0.0) -> Dictionary:
	var ra := _rest_body(scene_a)
	if ra.has("error"):
		return {"ok": false, "error": "a: %s" % ra.error}
	var rb := {}
	if scene_b != null:
		rb = _rest_body(scene_b)
		if rb.has("error"):
			return {"ok": false, "error": "b: %s" % rb.error}
		var sa: Skeleton3D = ra.sk
		var sb: Skeleton3D = rb.sk
		if sa.get_bone_count() != sb.get_bone_count():
			return {"ok": false, "error": "the two skeletons differ (%d and %d bones)" % [sa.get_bone_count(), sb.get_bone_count()]}
		for i in sa.get_bone_count():
			if sa.get_bone_name(i) != sb.get_bone_name(i) or sa.get_bone_parent(i) != sb.get_bone_parent(i):
				return {"ok": false, "error": "bone %d differs (%s, %s)" % [i, sa.get_bone_name(i), sb.get_bone_name(i)]}
		if (ra.surfaces as Array).size() != (rb.surfaces as Array).size():
			return {"ok": false, "error": "the two meshes have %d and %d surfaces" % [(ra.surfaces as Array).size(), (rb.surfaces as Array).size()]}
		# Godot's FBX import orders each body's vertices its own way; the UV of a vertex is the same in every body and
		# unique in one (the seams are split), so B is put in A's vertex order by UV, then its triangles must be A's
		for k in (ra.surfaces as Array).size():
			var xa: Array = ra.surfaces[k]
			var xb: Array = rb.surfaces[k]
			var m := match_order(_key(xa), xa[Mesh.ARRAY_INDEX], _key(xb), xb[Mesh.ARRAY_INDEX])
			if m.has("error"):
				return {"ok": false, "error": "surface %d: %s" % [k, m.error]}
			var perm: PackedInt32Array = m.perm
			var pb: PackedVector3Array = xb[Mesh.ARRAY_VERTEX]
			var nb: PackedVector3Array = xb[Mesh.ARRAY_NORMAL]
			var po := PackedVector3Array()
			po.resize(pb.size())
			var no := PackedVector3Array()
			no.resize(nb.size())
			for v in pb.size():
				po[perm[v]] = pb[v]
				if not nb.is_empty():
					no[perm[v]] = nb[v]
			xb[Mesh.ARRAY_VERTEX] = po
			xb[Mesh.ARRAY_NORMAL] = no
	var sk: Skeleton3D = ra.sk
	var n := sk.get_bone_count()
	var ga: Array = []
	var gb: Array = []
	var parent := PackedInt32Array()
	for i in n:
		ga.append(sk.get_bone_global_rest(i))
		parent.append(sk.get_bone_parent(i))
		if scene_b != null:
			gb.append((rb.sk as Skeleton3D).get_bone_global_rest(i))
	var wb := w if scene_b != null else 0.0
	# the height before the scale (rest-space mesh, lowest to highest vertex)
	var lo := INF
	var hi := -INF
	var blended: Array = []
	for k in (ra.surfaces as Array).size():
		var xa: Array = ra.surfaces[k]
		var pb: PackedVector3Array = PackedVector3Array() if scene_b == null else (rb.surfaces[k] as Array)[Mesh.ARRAY_VERTEX]
		var p := blend_points(xa[Mesh.ARRAY_VERTEX], pb, wb)
		for v in p:
			lo = minf(lo, v.y)
			hi = maxf(hi, v.y)
		blended.append(p)
	var s := scale_for(hi - lo, height)
	var g := blend_globals(ga, gb, wb, s)
	var loc := locals(g, parent)
	for i in n:
		sk.set_bone_rest(i, loc[i])
	sk.reset_bone_poses()
	# the blend check reads the skeleton back (its global rest as Godot composes it from the locals), before the scale
	var heads := {}
	for bone: String in ["LeftHand", "RightHand", "LeftFoot", "RightFoot"]:
		var i := sk.find_bone(bone)
		if i >= 0:
			var mean: Vector3 = (ga[i] as Transform3D).origin.lerp((gb[i] as Transform3D).origin if scene_b != null else (ga[i] as Transform3D).origin, wb)
			heads[bone] = [sk.get_bone_global_rest(i).origin / s, mean]
	var mesh := ArrayMesh.new()
	for k in (ra.surfaces as Array).size():
		var xa: Array = (ra.surfaces[k] as Array).duplicate()
		var p: PackedVector3Array = blended[k]
		for v in p.size():
			p[v] *= s
		xa[Mesh.ARRAY_VERTEX] = p
		var na: PackedVector3Array = xa[Mesh.ARRAY_NORMAL]
		if scene_b != null and not na.is_empty():
			var nb: PackedVector3Array = (rb.surfaces[k] as Array)[Mesh.ARRAY_NORMAL]
			var nn := PackedVector3Array()
			nn.resize(na.size())
			for v in na.size():
				nn[v] = na[v].lerp(nb[v], wb).normalized()
			xa[Mesh.ARRAY_NORMAL] = nn
		var per := (xa[Mesh.ARRAY_BONES] as PackedInt32Array).size() / p.size()
		mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, xa, [], {}, Mesh.ARRAY_FLAG_USE_8_BONE_WEIGHTS if per == 8 else 0)
	var mi: MeshInstance3D = ra.mi
	var old: Skin = mi.skin
	var bind_bone: PackedInt32Array = ra.bind_bone
	var skin := Skin.new()
	for k in old.get_bind_count():
		var inv := (g[bind_bone[k]] as Transform3D).affine_inverse() if bind_bone[k] >= 0 else Transform3D.IDENTITY
		if old.get_bind_name(k) != &"":
			skin.add_named_bind(old.get_bind_name(k), inv)
		else:
			skin.add_bind(old.get_bind_bone(k), inv)
	mi.mesh = mesh
	mi.skin = skin
	return {"ok": true, "error": "", "scale": snappedf(s, 0.0001), "height": snappedf((hi - lo) * s, 0.0001),
		"from": [snappedf(float(ra.height), 0.0001), snappedf(float(rb.get("height", 0.0)), 0.0001)], "heads": heads}


## The body of a model in its skeleton's rest space: {sk, mi, bind_bone, surfaces: [arrays], height} or {error}.
static func _rest_body(scene: Node) -> Dictionary:
	var sk: Skeleton3D = scene as Skeleton3D if scene is Skeleton3D else scene.find_child("GeneralSkeleton", true, false) as Skeleton3D
	if sk == null:
		return {"error": "no Skeleton3D named GeneralSkeleton"}
	var mi: MeshInstance3D = null
	for c in sk.get_children():
		if c is MeshInstance3D and (c as MeshInstance3D).skin != null:
			mi = c
			break
	if mi == null or mi.mesh == null:
		return {"error": "no skinned mesh under the skeleton"}
	var bind_bone := PackedInt32Array()
	for k in mi.skin.get_bind_count():
		var b := mi.skin.get_bind_bone(k)
		if mi.skin.get_bind_name(k) != &"":
			b = sk.find_bone(mi.skin.get_bind_name(k))
		bind_bone.append(b)
	var fixed := Measure.rest_space(mi.mesh, mi.skin, sk, bind_bone)
	var mesh: Mesh = fixed.mesh if not fixed.is_empty() else mi.mesh
	var surfaces := []
	var lo := INF
	var hi := -INF
	for s in mesh.get_surface_count():
		var arr := mesh.surface_get_arrays(s)
		# only what the bake reads (rest_space keeps the same; a raw mesh's custom channels need format flags)
		var keep := []
		keep.resize(Mesh.ARRAY_MAX)
		for c: int in [Mesh.ARRAY_VERTEX, Mesh.ARRAY_NORMAL, Mesh.ARRAY_TEX_UV, Mesh.ARRAY_TEX_UV2, Mesh.ARRAY_COLOR, Mesh.ARRAY_BONES, Mesh.ARRAY_WEIGHTS, Mesh.ARRAY_INDEX]:
			keep[c] = arr[c]
		for v: Vector3 in arr[Mesh.ARRAY_VERTEX]:
			lo = minf(lo, v.y)
			hi = maxf(hi, v.y)
		surfaces.append(keep)
	return {"sk": sk, "mi": mi, "bind_bone": bind_bone, "surfaces": surfaces, "height": hi - lo}
