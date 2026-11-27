## The assembler's reports (P2-651, split from assembler.gd): the hinge check of an opened part and the drawn body's
## triangle and draw call counts. Static helpers that read an assembler (assembler.gd); no state. No class_name.
extends RefCounted

const BodyPack := preload("res://vehicles/platform/body_pack.gd")
## A vertex this close to its hinge line counts as the hinge edge (the open report).
const HINGE_EDGE_M := 0.001


## The report of an opened hinged part: {part, amount, angleDeg, hingeEdgeMm, hingeEdgeVerts, hingeEndsMm, hingeLenM, apart, withParts}.
static func hinge_report(asm: RefCounted, id: String, a: float, deg: float) -> Dictionary:
	var n: Node3D = asm.nodes[id]
	var m: Dictionary = asm.pack.parts[id].mount
	var piv: Vector3 = asm.pivot_of(id)
	var ax: Vector3 = m.axis
	# the drawn node in the Lean frame (its real transform, not the one asked for)
	var lean: Node3D = asm.lean
	var off: Vector3 = asm.offset
	var xf: Transform3D = lean.global_transform.affine_inverse() * n.global_transform
	var worst := 0.0
	var count := 0
	var lo := INF
	var hi := -INF
	for p: Vector3 in (asm.pack.parts[id].levels[0] as Dictionary).verts:
		var q: Vector3 = p + off
		var d: Vector3 = q - piv
		var t: float = d.dot(ax)
		lo = minf(lo, t)
		hi = maxf(hi, t)
		if (d - ax * t).length() <= HINGE_EDGE_M:
			count += 1
			worst = maxf(worst, (xf * (q - piv)).distance_to(q))
	var ends := 0.0
	for t: float in [lo, hi]:
		var e: Vector3 = piv + ax * t
		ends = maxf(ends, (xf * (e - piv)).distance_to(e))
	return {"part": id, "amount": a, "angleDeg": snappedf(deg, 0.01), "hingeEdgeMm": snappedf(worst * 1000.0, 0.001),
		"hingeEdgeVerts": count, "hingeEndsMm": snappedf(ends * 1000.0, 0.001), "hingeLenM": snappedf(hi - lo, 0.001), "apart": true,
		"withParts": BodyPack.children(asm.pack, id)}


## Triangles and draw calls of the drawn body: the merged meshes and every part apart.
static func stats(asm: RefCounted) -> Dictionary:
	var calls := 0
	var tris := 0
	var meshes := 0
	var glass: MeshInstance3D = asm.glass
	for mi: MeshInstance3D in [asm.body, glass] + part_meshes(asm):
		if mi.mesh == null:
			continue
		tris += BodyPack.tris({"idx": mi.mesh.surface_get_arrays(0)[Mesh.ARRAY_INDEX]}) if mi.mesh.get_surface_count() > 0 else 0
		meshes += 1
		if mi.is_visible_in_tree():
			calls += mi.mesh.get_surface_count()
	return {"bodyTris": tris, "bodyDrawCalls": calls, "bodyMeshes": meshes, "apart": asm.nodes.keys(), "hidden": asm.hidden_ids(), "mask": asm.mask(),
		"glass": {"visible": glass.is_visible_in_tree(), "aabb": str(glass.get_aabb()), "verts": glass.mesh.surface_get_array_len(0) if glass.mesh != null else 0,
			"format": glass.mesh.surface_get_format(0) if glass.mesh != null else 0, "shader": str((asm._mats[1] as ShaderMaterial).shader.resource_path),
			"transparency": glass.transparency, "layers": glass.layers}}


static func part_meshes(asm: RefCounted) -> Array[MeshInstance3D]:
	var out: Array[MeshInstance3D] = []
	for n in (asm.parts_root as Node3D).find_children("*", "MeshInstance3D", true, false):
		out.append(n as MeshInstance3D)
	return out
