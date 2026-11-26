## The paint of a platform car (P2-341, owner 2026-11-25: "i hoep these car can chnage colros as we need that so it
## looks random"): a build sheet may name a paint list of the vehicle set (`paints`: a list name of
## game/data/vehicles/vehicle_set.json `paints`, read here and never written) in place of one fixed `paint`. The car then
## takes one colour of that list by a seed: the vehicle's meta `paint_seed` when a caller sets it (the car bay, a
## spawner), else the place it stands (so a car keeps its colour where it was put, and two cars side by side differ).
## The paint goes on the body's paint class only (vehicle_p class 0); glass, lamps, cladding, trim and tyres keep the
## file's own materials. A colour the caller sets (the vehicle's body_color) always wins.
## A sheet may weight the list (`paint_weights`, one number a colour, P2-460): the suv list holds two near whites and a
## silver, so half the Bichhoos came out near white (the P2-341 verifier's paint sheet); the weights are the car's own,
## the list stays the vehicle set's.
##   pick(list, seed, weights = []) -> Color (alpha 0 when the list is empty or unknown)
##   colours(list) -> Array[Color]
##   seed_of(v) -> int
## No class_name: loaded by path.
extends RefCounted

const VehicleSet := preload("res://vehicles/vehicle_set.gd")


## The colours of a paint list of the vehicle set (empty when there is no such list).
static func colours(list: String) -> Array[Color]:
	var out: Array[Color] = []
	var paints: Variant = (VehicleSet.data() as Dictionary).get("paints", {})
	if not (paints is Dictionary):
		return out
	for h: Variant in (paints as Dictionary).get(list, []):
		if str(h).is_valid_html_color():
			out.append(Color.html(str(h)))
	return out


## One colour of the list by the seed (the same seed always gives the same colour).
## With weights (one a colour, the list's length) a colour comes up by its share of their sum.
static func pick(list: String, seed: int, weights: Array = []) -> Color:
	var cs := colours(list)
	if cs.is_empty():
		return Color(0.0, 0.0, 0.0, 0.0)
	var rng := RandomNumberGenerator.new()
	rng.seed = hash([list, seed])
	if weights.size() != cs.size():
		return cs[rng.randi_range(0, cs.size() - 1)]
	var total := 0.0
	for w: Variant in weights:
		total += maxf(0.0, float(w))
	if total <= 0.0:
		return cs[rng.randi_range(0, cs.size() - 1)]
	var r := rng.randf() * total
	for i in cs.size():
		r -= maxf(0.0, float(weights[i]))
		if r < 0.0:
			return cs[i]
	return cs[cs.size() - 1]


## The paint seed of a vehicle: its meta paint_seed, else from where it stands (to 25 cm).
static func seed_of(v: Node3D) -> int:
	if v == null:
		return 0
	if v.has_meta("paint_seed"):
		return int(v.get_meta("paint_seed"))
	var p := v.global_position if v.is_inside_tree() else v.position
	return hash(Vector3i(roundi(p.x * 4.0), roundi(p.y * 4.0), roundi(p.z * 4.0)))
