## The triangle dump of the shimmer check (P2-076; debug hook city('tris', opts)): every drawn triangle near a point,
## in world metres, written to a file for the coplanar overlap audit (tools/shimmer/coplanar.mjs, which finds two
## faces within 1 mm and 1 degree of each other that overlap). Mesh instances and every multimesh instance whose box
## reaches the sphere are written whole (the audit cuts to the radius), each with its source: node, mesh surface,
## material, instance. `local: true` instead writes every mesh not written before in this session once, in its own
## space (one kit piece, one source per surface): the self overlap of every kit piece the ring has loaded.
##   {file, at: [x, y, z] (default the camera), radiusM: 30, local: false}
## Answers {file, sources, records, triangles, ms}. File: "KTRI", u32 version 1, u32 json length, the json
## {sources: [{node, mesh, material, inst, twoSided, push (the material's depth push along the view ray)}], centre}, then records of u32 source, u32 vertices, u32 indices,
## f32 x y z per vertex, u32 per index (0 indices: the vertices are the triangle list).
extends Node

const Edges := preload("res://debug/material_edges.gd")
const Probe := preload("res://debug/shimmer_probe.gd")

var _local_done := {}


func dump(o: Dictionary) -> Dictionary:
	var t0 := Time.get_ticks_msec()
	var file := str(o.get("file", ""))
	if file == "":
		return {"ok": false, "error": "city(tris): give a file"}
	var cam := get_viewport().get_camera_3d()
	var at := cam.global_position if cam != null else Vector3.ZERO
	if o.get("at") is Array and (o.at as Array).size() >= 3:
		at = Vector3(float(o.at[0]), float(o.at[1]), float(o.at[2]))
	var radius := float(o.get("radiusM", 30.0))
	var local := bool(o.get("local", false))
	var gis := []
	_collect(get_tree().root, gis)
	var sources := []
	var body := StreamPeerBuffer.new()
	var records := 0
	var tris := 0
	var arrays := {}
	for gi: GeometryInstance3D in gis:
		var mesh: Mesh = (gi as MeshInstance3D).mesh if gi is MeshInstance3D else (gi as MultiMeshInstance3D).multimesh.mesh
		if local:
			if _local_done.has(mesh):
				continue
			_local_done[mesh] = true
			for s in mesh.get_surface_count():
				var a := _arrays(mesh, s, arrays)
				if a.is_empty():
					continue
				var m := Probe.surface_material(gi, mesh, s)
				if m != null and Probe.overlay(m):
					continue
				sources.append({"node": str(gi.get_path()), "mesh": Probe.mesh_label(gi, mesh, s), "material": Edges.label(m), "inst": -1, "twoSided": m != null and Probe.two_sided(m), "push": float(m.get_meta("depth_push_m", 0.0)) if m != null else 0.0})
				tris += _record(body, sources.size() - 1, a[0], a[1])
				records += 1
			continue
		var cam_d := INF if cam == null else (gi.global_transform * gi.get_aabb()).get_center().distance_to(cam.global_position)
		if not _in_range(gi, cam_d) or (cam != null and Probe.fading_in(gi, cam.global_position)):
			continue
		var xforms := []
		if gi is MeshInstance3D:
			if _reaches(gi.global_transform * mesh.get_aabb(), at, radius):
				xforms.append([-1, gi.global_transform])
		else:
			var mm := (gi as MultiMeshInstance3D).multimesh
			var n := mm.visible_instance_count if mm.visible_instance_count >= 0 else mm.instance_count
			var box := mesh.get_aabb()
			for i in n:
				var t := gi.global_transform * mm.get_instance_transform(i)
				if _reaches(t * box, at, radius):
					xforms.append([i, t])
		if xforms.is_empty():
			continue
		for s in mesh.get_surface_count():
			var a := _arrays(mesh, s, arrays)
			if a.is_empty():
				continue
			var m := Probe.surface_material(gi, mesh, s)
			if m != null and Probe.overlay(m):
				continue
			for x: Array in xforms:
				sources.append({"node": str(gi.get_path()), "mesh": Probe.mesh_label(gi, mesh, s), "material": Edges.label(m), "inst": int(x[0]), "twoSided": m != null and Probe.two_sided(m), "push": float(m.get_meta("depth_push_m", 0.0)) if m != null else 0.0})
				var t: Transform3D = x[1]
				tris += _record(body, sources.size() - 1, t * (a[0] as PackedVector3Array), a[1])
				records += 1
	var head := JSON.stringify({"sources": sources, "centre": [at.x, at.y, at.z], "radiusM": radius, "local": local}).to_utf8_buffer()
	DirAccess.make_dir_recursive_absolute(file.get_base_dir())
	var f := FileAccess.open(file, FileAccess.WRITE)
	if f == null:
		return {"ok": false, "error": "city(tris): cannot write %s" % file}
	f.store_buffer("KTRI".to_ascii_buffer())
	f.store_32(1)
	f.store_32(head.size())
	f.store_buffer(head)
	f.store_buffer(body.data_array)
	f.close()
	return {"ok": true, "result": {"file": file, "sources": sources.size(), "records": records, "triangles": tris, "ms": Time.get_ticks_msec() - t0}}


func _record(body: StreamPeerBuffer, src: int, verts: PackedVector3Array, idx: PackedInt32Array) -> int:
	body.put_u32(src)
	body.put_u32(verts.size())
	body.put_u32(idx.size())
	body.put_data(verts.to_byte_array())
	body.put_data(idx.to_byte_array())
	return (idx.size() if idx.size() > 0 else verts.size()) / 3


## [vertices, indices] of one triangle surface (cached per mesh in one dump), [] for lines and points.
func _arrays(mesh: Mesh, s: int, cache: Dictionary) -> Array:
	var k := "%d:%d" % [mesh.get_instance_id(), s]
	if cache.has(k):
		return cache[k]
	var out := []
	if not (mesh is ArrayMesh) or (mesh as ArrayMesh).surface_get_primitive_type(s) == Mesh.PRIMITIVE_TRIANGLES:
		var arr := mesh.surface_get_arrays(s)
		if arr.size() > Mesh.ARRAY_INDEX and arr[Mesh.ARRAY_VERTEX] is PackedVector3Array:
			var idx: PackedInt32Array = arr[Mesh.ARRAY_INDEX] if arr[Mesh.ARRAY_INDEX] is PackedInt32Array else PackedInt32Array()
			out = [arr[Mesh.ARRAY_VERTEX], idx]
	cache[k] = out
	return out


func _collect(node: Node, out: Array) -> void:
	if node is GeometryInstance3D and (node as GeometryInstance3D).is_visible_in_tree():
		var gi := node as GeometryInstance3D
		if gi.cast_shadow != GeometryInstance3D.SHADOW_CASTING_SETTING_SHADOWS_ONLY:
			if gi is MeshInstance3D and (gi as MeshInstance3D).mesh != null:
				out.append(gi)
			elif gi is MultiMeshInstance3D and (gi as MultiMeshInstance3D).multimesh != null and (gi as MultiMeshInstance3D).multimesh.mesh != null:
				out.append(gi)
	for c in node.get_children():
		_collect(c, out)


## Whether the visibility range of an instance shows it from the camera (with its fade margins, where two LOD levels
## draw together).
static func _in_range(gi: GeometryInstance3D, d: float) -> bool:
	if gi.visibility_range_end > 0.0 and d > gi.visibility_range_end + gi.visibility_range_end_margin:
		return false
	return d >= gi.visibility_range_begin - gi.visibility_range_begin_margin


static func _reaches(box: AABB, c: Vector3, r: float) -> bool:
	var p := Vector3(clampf(c.x, box.position.x, box.end.x), clampf(c.y, box.position.y, box.end.y), clampf(c.z, box.position.z, box.end.z))
	return p.distance_to(c) <= r
