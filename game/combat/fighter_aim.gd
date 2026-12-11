## The aim rolls of the fighter brain (P2-1146, game/combat/fighter_brain.gd), split out to keep the brain under the
## 600 line limit. Pure, static; `brain` is combat.json "brain".
extends RefCounted

const ZONES := ["head", "torso", "limbs"]


## The chance one shot at distance d metres hits: pistol.hit.near at nearM, far at farM, a straight line between,
## clamped outside.
static func hit_chance(brain: Dictionary, d: float) -> float:
	var h: Dictionary = (brain.get("pistol", {}) as Dictionary).get("hit", {})
	var near_m := float(h.get("nearM", 8.0))
	var far_m := float(h.get("farM", 20.0))
	var k := clampf((d - near_m) / maxf(0.01, far_m - near_m), 0.0, 1.0)
	return lerpf(float(h.get("near", 0.6)), float(h.get("far", 0.2)), k)


## The zone a hit lands in, rolled by pistol.zones weights (one roll of rng).
static func roll_zone(brain: Dictionary, rng: RandomNumberGenerator) -> String:
	var w: Dictionary = (brain.get("pistol", {}) as Dictionary).get("zones", {})
	var total := 0.0
	for z: String in ZONES:
		total += float(w.get(z, 0.0))
	var r := rng.randf() * total
	for z: String in ZONES:
		r -= float(w.get(z, 0.0))
		if r < 0.0:
			return z
	return "torso"
