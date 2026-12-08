## A stacked facade of one bay piece on the look-dev stage (P2-1060): the asset id `<kind>__stack_<state>` draws the
## Blender bake of a storey bay (lookdev_baked.gd, from harness/reports/blender_bake/<kind>/, in that wear state) as
## COLS bays across by ROWS storeys, each bay stepped by its own LOD0 width and height, so a piece that only reads as
## part of a building (the K3 office bay: its floor band carried at its head, band over window ribbon over band) is
## judged as it stands on a slab front. Look-dev only.
extends RefCounted

const Baked := preload("res://scenes/lookdev/lookdev_baked.gd")
const SUFFIX := "__stack_"
const COLS := 3
const ROWS := 3


## {kind, state} of a stack id, or {} when `id` is not one.
static func parse(id: String) -> Dictionary:
	var i := id.find(SUFFIX)
	if i <= 0:
		return {}
	var state := id.substr(i + SUFFIX.length())
	if not state in Baked.STATES:
		return {}
	return {"kind": id.substr(0, i), "state": state}


## The merged local box of a loaded bake's meshes (its LOD0: the loader frees the other levels).
static func _box(n: Node3D) -> AABB:
	var box := AABB()
	var first := true
	for v: Node in n.find_children("*", "MeshInstance3D", true, false):
		var mi := v as MeshInstance3D
		# (not in the tree yet: the transform up to n by hand)
		var xf := Transform3D.IDENTITY
		var p: Node = mi
		while p != n and p is Node3D:
			xf = (p as Node3D).transform * xf
			p = p.get_parent()
		var b := xf * mi.get_aabb()
		box = b if first else box.merge(b)
		first = false
	return box


## The stack as one node, the bottom row on the origin, centred on x (null with a warning when the bake is missing).
static func build(kind: String, state: String) -> Node3D:
	var probe := Baked.load_node(kind, state)
	if probe == null:
		push_warning("lookdev: no bake of %s to stack" % kind)
		return null
	var box := _box(probe)
	probe.free()
	var step := Vector2(box.size.x, box.size.y)
	if step.x <= 0.01 or step.y <= 0.01:
		push_warning("lookdev: the bake of %s has no size to stack by" % kind)
		return null
	var root := Node3D.new()
	root.name = "Stack_%s" % kind
	for r in ROWS:
		for c in COLS:
			var n := Baked.load_node(kind, state)
			if n == null:
				continue
			n.position = Vector3((float(c) - float(COLS - 1) * 0.5) * step.x, float(r) * step.y, 0.0)
			root.add_child(n)
	return root
