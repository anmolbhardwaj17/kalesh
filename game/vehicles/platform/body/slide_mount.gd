## A sliding door's open (P2-451, the Ekko's side doors): the assembler's open() path for a part whose mount is kind
## `slide` {pivot (the track's start at the door's front bottom edge), axis (the track, unit), out_m (how far it steps
## out from the body first), side (-1 left, 1 right), travel_m (how far it runs back)}. The door becomes its own node
## (assembler part_node, as a hinged part) and moves by BodyPack.slide_offset; 0 rejoins the merged meshes.
## Answers {part, amount, kind, outM (across the track), slideM (along it), movedM, apart, withParts}.
## No class_name: loaded by path.
extends RefCounted

const BodyPack := preload("res://vehicles/platform/body_pack.gd")


static func open(kit: RefCounted, id: String, a: float) -> Dictionary:
	var m: Dictionary = kit.pack.parts[id].mount
	kit.amounts[id] = a
	if a <= 0.0:
		kit.rejoin(id)
		kit.amounts.erase(id)
		return {"part": id, "amount": 0.0, "kind": "slide", "outM": 0.0, "slideM": 0.0, "movedM": 0.0, "apart": false}
	var n: Node3D = kit.part_node(id)
	var shut: Vector3 = kit.pivot_of(id)
	n.position = shut + BodyPack.slide_offset(m, a)
	return report(m, n.position - shut, id, a, BodyPack.children(kit.pack, id))


## The numbers of a move `moved` (the pivot from its shut place) along the mount's track.
static func report(m: Dictionary, moved: Vector3, id: String, a: float, with_parts: Array) -> Dictionary:
	var ax: Vector3 = m.axis
	var along := moved.dot(ax)
	return {"part": id, "amount": a, "kind": "slide", "outM": snappedf((moved - ax * along).length(), 0.0001),
		"slideM": snappedf(along, 0.0001), "movedM": snappedf(moved.length(), 0.0001), "apart": true, "withParts": with_parts}
