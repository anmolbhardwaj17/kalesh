## Which map labels show, and how big and how strong (P2-226, the grey test's place labels in fly mode). Labels of a
## fixed screen size do not get smaller with distance, so from the air every far place stacks up in a band at the
## horizon. The rule: a label shrinks from full size at near_m to min_scale at far_m and fades out over the last part
## (fade_from of far_m to far_m); labels are taken nearest first and one whose screen box overlaps a box already taken
## (with pad_px around it) is left out; at most cap labels show. Pure logic: the caller projects the labels.
extends RefCounted

const DEFAULTS := {"near_m": 600.0, "far_m": 2200.0, "min_scale": 0.55, "fade_from": 0.7, "cap": 28, "pad_px": 6.0}


## Size factor at distance d (1 at or under near_m, min_scale at or past far_m, linear between).
static func scale_at(d: float, o: Dictionary = DEFAULTS) -> float:
	var near: float = o.near_m
	var far: float = o.far_m
	if d <= near:
		return 1.0
	if d >= far:
		return float(o.min_scale)
	return lerpf(1.0, float(o.min_scale), (d - near) / (far - near))


## Opacity at distance d (1 under fade_from * far_m, 0 at or past far_m, linear between).
static func alpha_at(d: float, o: Dictionary = DEFAULTS) -> float:
	var far: float = o.far_m
	var from: float = far * float(o.fade_from)
	if d <= from:
		return 1.0
	if d >= far:
		return 0.0
	return 1.0 - (d - from) / (far - from)


## cands: [{i, dist, screen: Vector2 (the label's centre in pixels), size: Vector2 (its box in pixels at scale 1)}],
## only labels in front of the camera and on screen. Answers [{i, scale, alpha}] of the labels to show, nearest first.
static func plan(cands: Array, o: Dictionary = DEFAULTS) -> Array[Dictionary]:
	var order := cands.duplicate()
	order.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return float(a.dist) < float(b.dist))
	var taken: Array[Rect2] = []
	var out: Array[Dictionary] = []
	var pad: float = o.pad_px
	for c: Dictionary in order:
		if out.size() >= int(o.cap):
			break
		var d: float = c.dist
		var a := alpha_at(d, o)
		if a <= 0.02:
			continue
		var s := scale_at(d, o)
		var sz: Vector2 = (c.size as Vector2) * s
		var box := Rect2((c.screen as Vector2) - sz * 0.5, sz).grow(pad)
		var free := true
		for r in taken:
			if r.intersects(box):
				free = false
				break
		if not free:
			continue
		taken.append(box)
		out.append({"i": c.i, "scale": s, "alpha": a})
	return out
