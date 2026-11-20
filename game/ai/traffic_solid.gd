## Solid traffic (P2-292): the colliders that make the traffic and the parked vehicles of the plot pass something the
## player's vehicle and the player on foot hit. A moving body is a kinematic box (PhysicsServer3D, no node) that
## follows its drawn body, made with it and kept with it on the traffic's shelf; a parked tile's vehicles are one
## static body with a box per vehicle. Both sit on the vehicles layer (2): the player's vehicle (mask 7) and the
## person on foot (mask 3) hit them; the chase camera (mask 1), the wheel and ground rays (mask 1) do not, so a car
## never drives up onto a parked one and the camera does not jump as traffic passes. Kinematic: a traffic body stops
## the player's vehicle and is never pushed by it (waking a struck vehicle into physics is P3). Main thread only.
extends RefCounted

## The vehicles layer (vehicle.gd sets the player's vehicle on it; on_foot.gd and vehicle.gd mask it).
const LAYER := 2
## Bodies stand this much inside their drawn footprint at the sides and ends (mirrors, bumpers and wheel arches do
## not take a person 5 cm early), and leave this gap over the ground (a kerb under a parked wheel does not catch).
const INSET_M := 0.04
const LIFT_M := 0.12
## Height of a body when its kind gives none and no model says (m).
const HEIGHT_BY_MODE := {"car": 1.5, "auto": 1.75, "two_wheeler": 1.15, "cycle": 1.6, "emergency": 2.0}


## The half extents of the box of a body of half length hl, half width hw and height h (metres).
static func half_extents(hl: float, hw: float, h: float) -> Vector3:
	return Vector3(maxf(0.1, hw - INSET_M), maxf(0.2, (h - LIFT_M) * 0.5), maxf(0.2, hl - INSET_M))


## The box's transform for a body standing at xf (origin on the ground at its middle, facing -Z) of height h.
static func box_xf(xf: Transform3D, h: float) -> Transform3D:
	return Transform3D(xf.basis, xf.origin + xf.basis.y.normalized() * (LIFT_M + (h - LIFT_M) * 0.5))


## A body's height: its model's own (a.hh set by traffic_bodies.gd), else the kind's `height`, else by its mode.
static func height_of(a: Dictionary) -> float:
	if float(a.get("hh", 0.0)) > 0.0:
		return float(a.hh)
	var k: Dictionary = a.get("k", {})
	return float(k.get("height", HEIGHT_BY_MODE.get(str(a.get("mode", "car")), 1.5)))


## A kinematic box for a traffic body, out of the space until it is put down ({body, shape, h}).
static func make(hl: float, hw: float, h: float) -> Dictionary:
	var shape := PhysicsServer3D.box_shape_create()
	PhysicsServer3D.shape_set_data(shape, half_extents(hl, hw, h))
	var body := PhysicsServer3D.body_create()
	PhysicsServer3D.body_set_mode(body, PhysicsServer3D.BODY_MODE_KINEMATIC)
	PhysicsServer3D.body_add_shape(body, shape)
	PhysicsServer3D.body_set_collision_layer(body, LAYER)
	PhysicsServer3D.body_set_collision_mask(body, 0)
	return {"body": body, "shape": shape, "h": h, "in": false}


## Gives a traffic body node its collider: it follows the node with put(), leaves the space with off(), and is freed
## when the node leaves the tree (queue_free on the shelf or at stop()).
static func attach(node: Node3D, hl: float, hw: float, h: float) -> void:
	var c := make(hl, hw, h)
	node.set_meta("solid", c)
	node.tree_exiting.connect(func() -> void: release(c), CONNECT_ONE_SHOT)


## Moves a traffic body's collider to where its node now stands (into the node's world space the first time). A body
## that has not moved since is not written again (a queue at a red is most of the street), and a body far from the
## player (`far`, the traffic's FAR_M) has no collider in the space at all: only what the player can reach is solid.
static func put(node: Node3D, far := false) -> void:
	if node == null or not node.has_meta("solid"):
		return
	if far:
		off(node)
		return
	var c: Dictionary = node.get_meta("solid")
	var xf := node.global_transform
	if not bool(c.in):
		if not node.is_inside_tree():
			return
		PhysicsServer3D.body_set_space(c.body, node.get_world_3d().space)
		c.in = true
	elif xf.is_equal_approx(c.get("at", Transform3D())):
		return
	c.at = xf
	PhysicsServer3D.body_set_state(c.body, PhysicsServer3D.BODY_STATE_TRANSFORM, box_xf(xf, float(c.h)))


## Takes a hidden body's collider out of the space (a shelved or waiting body is not there to hit).
static func off(node: Node) -> void:
	if node == null or not node.has_meta("solid"):
		return
	var c: Dictionary = node.get_meta("solid")
	if bool(c.in):
		PhysicsServer3D.body_set_space(c.body, RID())
		c.in = false


static func release(c: Dictionary) -> void:
	if (c.body as RID).is_valid():
		PhysicsServer3D.free_rid(c.body)
	if (c.shape as RID).is_valid():
		PhysicsServer3D.free_rid(c.shape)
	c.body = RID()
	c.shape = RID()
	c.in = false


## Height of a parked stand-in body by plot kind (m); a delivered model has its own (meta.dims).
const STANDIN_H := {"hatch": 1.5, "sedan": 1.45, "suv": 1.75, "taxi": 1.5, "van": 1.9, "auto": 1.75, "erick": 1.95,
	"scooter": 1.15, "moto": 1.1, "scrap": 1.45, "cycle_rick": 1.6, "police_van": 1.95}


## The box of a parked vehicle at tile-local xf with footprint fp ({hl, hw}, plot_dress.gd _footprint) and its model's
## dims ([w, h, l]; empty for a stand-in): [xf, hl, hw, h].
static func parked_box(xf: Transform3D, fp: Dictionary, dims: Array, kind: String) -> Array:
	return [xf, float(fp.hl), float(fp.hw), float(dims[1]) if dims.size() >= 3 else float(STANDIN_H.get(kind, 1.5))]


## One static body with a box per parked vehicle of a tile: `boxes` from parked_box(), moved by the tile's `origin`.
## {body, shapes, n}; empty when there is none.
static func parked_body(space: RID, boxes: Array, origin: Vector3) -> Dictionary:
	if boxes.is_empty() or not space.is_valid():
		return {}
	var body := PhysicsServer3D.body_create()
	PhysicsServer3D.body_set_mode(body, PhysicsServer3D.BODY_MODE_STATIC)
	PhysicsServer3D.body_set_collision_layer(body, LAYER)
	PhysicsServer3D.body_set_collision_mask(body, 0)
	PhysicsServer3D.body_set_state(body, PhysicsServer3D.BODY_STATE_TRANSFORM, Transform3D(Basis.IDENTITY, origin))
	var shapes: Array[RID] = []
	for b: Array in boxes:
		var shape := PhysicsServer3D.box_shape_create()
		PhysicsServer3D.shape_set_data(shape, half_extents(float(b[1]), float(b[2]), float(b[3])))
		PhysicsServer3D.body_add_shape(body, shape, box_xf(b[0], float(b[3])))
		shapes.append(shape)
	PhysicsServer3D.body_set_space(body, space)
	return {"body": body, "shapes": shapes, "n": boxes.size()}


static func free_parked(s: Dictionary) -> void:
	if s.is_empty():
		return
	PhysicsServer3D.free_rid(s.body)
	for shape: RID in s.shapes:
		PhysicsServer3D.free_rid(shape)
	s.clear()


## The vehicle boxes (layer 2, the player's own body left out) within r m of `at`, read from the physics space (a
## debug probe, traffic('solid')): [{moving (a traffic body) or parked, pos: [x, y, z] (the box's middle), yaw
## (compass degrees of its front), half: [x, y, z]}].
static func near(space: PhysicsDirectSpaceState3D, at: Vector3, r: float, exclude: Array[RID]) -> Array:
	var q := PhysicsShapeQueryParameters3D.new()
	var sphere := SphereShape3D.new()
	sphere.radius = r
	q.shape = sphere
	q.transform = Transform3D(Basis.IDENTITY, at)
	q.collision_mask = LAYER
	q.exclude = exclude
	var out := []
	for hit: Dictionary in space.intersect_shape(q, 256):
		var rid: RID = hit.rid
		var xf: Transform3D = PhysicsServer3D.body_get_state(rid, PhysicsServer3D.BODY_STATE_TRANSFORM)
		var sx: Transform3D = xf * PhysicsServer3D.body_get_shape_transform(rid, int(hit.shape))
		var data: Variant = PhysicsServer3D.shape_get_data(PhysicsServer3D.body_get_shape(rid, int(hit.shape)))
		if not (data is Vector3):
			continue
		var h: Vector3 = data
		var f := -sx.basis.z
		out.append({"moving": PhysicsServer3D.body_get_mode(rid) == PhysicsServer3D.BODY_MODE_KINEMATIC,
			"pos": [sx.origin.x, sx.origin.y, sx.origin.z], "yaw": snappedf(rad_to_deg(atan2(f.x, -f.z)), 0.1), "half": [h.x, h.y, h.z]})
	return out
