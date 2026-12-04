## A run of a piece kit on the look-dev stage (P2-836): the asset id `<kind>__kitrun_<state>` draws `RUN` intervals of
## the piece kit of game/world/kits/kits.json `pieces` that holds that kind, every piece the Blender bake of its kind in
## that wear state (lookdev_baked.gd, from harness/reports/blender_bake/<kind>/), laid by the kit's interval frame (x
## along the face, -Z to the road, each piece at its `at`; `end` pieces once per interval and one closing the run). So
## a piece that only reads with its neighbours (a colonnade bay over its columns and floor) is judged as it stands.
## Look-dev only.
extends RefCounted

const Baked := preload("res://scenes/lookdev/lookdev_baked.gd")
const SUFFIX := "__kitrun_"
const KITS := "res://world/kits/kits.json"
const RUN := 3


## {kind, state} of a kit run id, or {} when `id` is not one.
static func parse(id: String) -> Dictionary:
	var i := id.find(SUFFIX)
	if i <= 0:
		return {}
	var state := id.substr(i + SUFFIX.length())
	if not state in Baked.STATES:
		return {}
	return {"kind": id.substr(0, i), "state": state}


## The piece kit (kits.json pieces.<id>) that holds `kind`, or {}.
static func kit_of(kind: String) -> Dictionary:
	var d: Variant = JSON.parse_string(FileAccess.get_file_as_string(KITS))
	if not d is Dictionary:
		return {}
	var pieces: Dictionary = (d as Dictionary).get("pieces", {})
	for k: String in pieces:
		if k.begins_with("_"):
			continue
		for p: Dictionary in (pieces[k].get("pieces", {}) as Dictionary).values():
			if str(p.get("kind", "")) == kind:
				return pieces[k]
	return {}


## The run as one node in the kit's interval frame, centred on x (null with a warning when no kit holds the kind).
static func build(kind: String, state: String) -> Node3D:
	var kit := kit_of(kind)
	if kit.is_empty():
		push_warning("lookdev: no piece kit in kits.json holds %s" % kind)
		return null
	var step := float(kit.get("interval_m", 2.3))
	var root := Node3D.new()
	root.name = "KitRun_%s" % kind
	for name: String in (kit.get("pieces", {}) as Dictionary):
		var p: Dictionary = kit.pieces[name]
		var at: Array = p.get("at", [0, 0, 0])
		var xs := []
		for i in RUN:
			xs.append((float(i) - float(RUN - 1) * 0.5) * step)
		if str(p.get("each", "")) == "end":
			xs.append(xs[-1] + step)
		for x: float in xs:
			var n := Baked.load_node(str(p.kind), state)
			if n == null:
				continue
			n.position = Vector3(x + float(at[0]), float(at[1]), float(at[2]))
			root.add_child(n)
	return root
