## The player's side of the traffic's bodies (game/ai/traffic.gd): the player is a body the agents wait for, and so is
## every vehicle nobody drives (P2-576: the car the player got out of and left in a lane). The traffic never steps
## these; it only reads them each tick, so an agent sees them in its footprint scan (traffic_geo.gd), stops GAP_M
## behind one, sounds its horn and moves over to the lane beside it on its steered curve (traffic_habits.gd) when that
## lane is free, or waits in the queue when there is none. Before P2-576 an empty car was no body at all: the agents
## drove into it and their kinematic boxes (traffic_solid.gd) shoved it along the street.
## A vehicle's footprint is its tune's collision box (box_half: x half width, z half length). A vehicle nobody drives
## is `still`: the scan reads it by its footprint alone, whichever way it faces (left across a lane, or facing the
## traffic), never as a body on a path of its own that would give way or pass by.
extends RefCounted

## The person on foot's footprint, half length and half width (m).
const FOOT_HALF := 0.35
## A vehicle with no tune (a stand-in node in a test): the default car's box.
const CAR_HALF := Vector3(0.95, 0.6575, 2.395)


## (P2-1013) Under this speed (m/s) the player's own vehicle stands: in the live ring (`live`) it is then a body
## nobody drives too (`still`), so the traffic behind it goes round it as round a parked car (a bus included) instead
## of queueing behind it for good (a two-wheeler stood 91 s behind it in P2-958). The zones keep the old rule.
const STAND_V := 0.3


## Appends the player and every vehicle in the group "vehicles" that is not the player to `bodies`.
static func append(bodies: Array, tree: SceneTree, live := false) -> void:
	var pl := tree.get_first_node_in_group("player") as Node3D
	if pl != null and pl.is_inside_tree():
		# the player's speed reads 0: an agent behind it eases as behind a body that stands (as before P2-576)
		var veh := pl.has_method("foot_position")
		var half := half_of(pl) if veh else Vector3(FOOT_HALF, 0.0, FOOT_HALF)
		var me := body(pl, half, 0.0, false)
		# (P2-791) the car the player sits in: one moving over past it keeps its place in the new lane clear of it, as
		# of a car nobody drives (the player may stop and get out while it is on its curve)
		if veh:
			me["drv"] = true
			if live and "speed" in pl and absf(float(pl.get("speed"))) < STAND_V:
				me["still"] = true
		bodies.append(me)
	for n: Node in tree.get_nodes_in_group("vehicles"):
		var v := n as Node3D
		if v == null or v == pl or not v.is_inside_tree() or not v.visible:
			continue
		bodies.append(body(v, half_of(v), absf(float(v.get("speed"))) if "speed" in v else 0.0, true))


## A footprint for the scan: middle p, flat forward f and left l, half length and width, drawn.
static func body(node: Node3D, half: Vector3, speed: float, still: bool) -> Dictionary:
	var f := -node.global_transform.basis.z
	f.y = 0.0
	f = f.normalized() if f.length_squared() > 1e-6 else Vector3.FORWARD
	var b := {"p": node.global_position, "f": f, "l": Vector3(f.z, 0.0, -f.x), "hl": half.z, "hw": half.x, "vis": true, "speed": speed}
	if still:
		b["still"] = true
	return b


## A vehicle's collision box half extents (its tune's), or the default car's.
static func half_of(v: Node3D) -> Vector3:
	var tune: Variant = v.get("tune") if "tune" in v else null
	if tune != null and "box_half" in tune:
		return tune.box_half
	return CAR_HALF
