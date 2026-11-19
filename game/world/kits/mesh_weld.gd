## The weld of the mesh finish step (P2-076 round 3, mesh_finish.gd): one vertex for every set of vertices equal in
## every channel, so repeats and cut pieces share their edges. Pure arrays: safe on a worker thread.
extends RefCounted


## Welds vertices equal in every channel and drops the ones no face uses: {arrays, saved}.
static func weld(a: Array, channels: Array) -> Dictionary:
	var v: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
	var idx: PackedInt32Array = a[Mesh.ARRAY_INDEX]
	var chans := []
	for ch: int in channels:
		if ch != Mesh.ARRAY_VERTEX and a[ch] != null:
			chans.append(ch)
	var nv := v.size()
	var map := PackedInt32Array()
	map.resize(nv)
	map.fill(-1)
	var keys := {}
	var keep := PackedInt32Array()
	var used := PackedByteArray()
	used.resize(nv)
	for i in idx:
		used[i] = 1
	for i in nv:
		if used[i] == 0:
			continue
		var key := [v[i]]
		for ch: int in chans:
			var s: Variant = a[ch]
			if s is PackedFloat32Array:
				var st := (s as PackedFloat32Array).size() / maxi(1, nv)
				key.append((s as PackedFloat32Array).slice(i * st, i * st + st))
			else:
				key.append(s[i])
		var k := hash(key)
		var hit := -1
		if keys.has(k):
			for j: int in keys[k]:
				if _same(a, chans, nv, i, keep[j]):
					hit = j
					break
		if hit < 0:
			hit = keep.size()
			keep.append(i)
			if not keys.has(k):
				keys[k] = PackedInt32Array()
			var l: PackedInt32Array = keys[k]
			l.append(hit)
			keys[k] = l
		map[i] = hit
	var out := []
	out.resize(Mesh.ARRAY_MAX)
	for ch in Mesh.ARRAY_MAX:
		out[ch] = a[ch]
	for ch: int in channels:
		var s: Variant = a[ch]
		if s == null:
			continue
		if s is PackedFloat32Array:
			var st := (s as PackedFloat32Array).size() / maxi(1, nv)
			var d := PackedFloat32Array()
			for i in keep:
				d.append_array((s as PackedFloat32Array).slice(i * st, i * st + st))
			out[ch] = d
		else:
			var d: Variant = s.duplicate()
			d.resize(keep.size())
			for j in keep.size():
				d[j] = s[keep[j]]
			out[ch] = d
	var ni := PackedInt32Array()
	ni.resize(idx.size())
	for k in idx.size():
		ni[k] = map[idx[k]]
	out[Mesh.ARRAY_INDEX] = ni
	return {"arrays": out, "saved": nv - keep.size()}


static func _same(a: Array, chans: Array, nv: int, i: int, j: int) -> bool:
	if (a[Mesh.ARRAY_VERTEX] as PackedVector3Array)[i] != (a[Mesh.ARRAY_VERTEX] as PackedVector3Array)[j]:
		return false
	for ch: int in chans:
		var s: Variant = a[ch]
		if s is PackedFloat32Array:
			var st := (s as PackedFloat32Array).size() / maxi(1, nv)
			for k in st:
				if s[i * st + k] != s[j * st + k]:
					return false
		elif s[i] != s[j]:
			return false
	return true
