## One draw call for the running gear's moving parts (P2-535): the rig's parts that hide past HIDE_M (frame, arms,
## struts, knuckles, shafts, tie rods, rack, the twist beam, springs, dampers, a rear hub's caliper) drawn as one skinned
## mesh, a bone per part. Each part's MeshInstance3D stays as a hidden pose proxy (rig.gd poses it as before, the
## tests and probes read its transform and mesh); after each full pose every bone takes its proxy's transform in the
## rig root's frame. The mono_fwd rig drew 25 surfaces (the Dzire 30 draw calls against the 24 budget); merged it
## draws its four wheels and this one. Only VERTEX, NORMAL, COLOR and UV2 are kept, as rig.gd _append does for the
## front calipers (the rig parts carry no atlas UV and no dents). Bone poses carry the parts' length scale (aim_y,
## aim_x: a rotation times an axis scale, which a bone pose holds whole). No class_name: loaded by path.
extends RefCounted


## Builds the merged mesh of `parts` (MeshInstance3D, each a child of root or of a child of root) under root: a
## Skeleton3D with one bone per part and the skinned MeshInstance3D under it. Hides the parts. Answers
## {skeleton, mesh_instance, parts} or {} when no part has a surface.
static func build(root: Node3D, parts: Array, mat: Material, hide_m: float) -> Dictionary:
	var v := PackedVector3Array()
	var n := PackedVector3Array()
	var c := PackedColorArray()
	var u2 := PackedVector2Array()
	var bones := PackedInt32Array()
	var wts := PackedFloat32Array()
	var ix := PackedInt32Array()
	var kept: Array[MeshInstance3D] = []
	for mi: MeshInstance3D in parts:
		var m := mi.mesh
		if m == null or m.get_surface_count() == 0:
			continue
		var b := kept.size()
		for s in m.get_surface_count():
			var a := m.surface_get_arrays(s)
			var pv: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
			var base := v.size()
			v.append_array(pv)
			n.append_array(a[Mesh.ARRAY_NORMAL] as PackedVector3Array)
			var pc: Variant = a[Mesh.ARRAY_COLOR]
			if pc is PackedColorArray and (pc as PackedColorArray).size() == pv.size():
				c.append_array(pc)
			else:
				for k in pv.size():
					c.append(Color(0.5, 0.5, 0.5))
			var pu: Variant = a[Mesh.ARRAY_TEX_UV2]
			if pu is PackedVector2Array and (pu as PackedVector2Array).size() == pv.size():
				u2.append_array(pu)
			else:
				for k in pv.size():
					u2.append(Vector2(3.0, 1.0))
			for k in pv.size():
				bones.append_array([b, 0, 0, 0])
				wts.append_array([1.0, 0.0, 0.0, 0.0])
			var pi: PackedInt32Array = a[Mesh.ARRAY_INDEX]
			if pi.is_empty():
				for k in pv.size():
					ix.append(base + k)
			else:
				for k: int in pi:
					ix.append(base + k)
		kept.append(mi)
	if kept.is_empty():
		return {}
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = v
	arrays[Mesh.ARRAY_NORMAL] = n
	arrays[Mesh.ARRAY_COLOR] = c
	arrays[Mesh.ARRAY_TEX_UV2] = u2
	arrays[Mesh.ARRAY_BONES] = bones
	arrays[Mesh.ARRAY_WEIGHTS] = wts
	arrays[Mesh.ARRAY_INDEX] = ix
	var am := ArrayMesh.new()
	am.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	am.surface_set_material(0, mat)
	am.resource_name = "rig_gear"
	var sk := Skeleton3D.new()
	sk.name = "GearSkeleton"
	var skin := Skin.new()
	for k in kept.size():
		sk.add_bone("p%d_%s" % [k, kept[k].name])
		skin.add_bind(k, Transform3D.IDENTITY)
	root.add_child(sk)
	var gi := MeshInstance3D.new()
	gi.name = "Gear"
	gi.mesh = am
	gi.skin = skin
	gi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	gi.visibility_range_end = hide_m
	sk.add_child(gi)
	gi.skeleton = NodePath("..")
	for mi in kept:
		mi.visible = false
	var out := {"skeleton": sk, "mesh_instance": gi, "parts": kept}
	sync(out, root)
	return out


## Every bone to its proxy's transform in the root's frame.
static func sync(merged: Dictionary, root: Node3D) -> void:
	if merged.is_empty():
		return
	var sk: Skeleton3D = merged.skeleton
	var parts: Array = merged.parts
	for k in parts.size():
		var p: Node3D = parts[k]
		var t := p.transform
		var up := p.get_parent() as Node3D
		while up != null and up != root:
			t = up.transform * t
			up = up.get_parent() as Node3D
		sk.set_bone_pose(k, t)
