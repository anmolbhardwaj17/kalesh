## The turn choice of the traffic (game/ai/traffic.gd, moved out in P2-1015): the piece a body takes after the one it
## is on, from the pieces it leads into that its mode may use. In a zone by the zone's turn weights (straight on, unless
## its data says more); in the ring straight ahead three times as likely as a turn. Static: the traffic node `t` holds
## the lanes, the zone and the seeded rng.
extends RefCounted

const LaneRouter := preload("res://ai/lane_router.gd")
const TG := preload("res://ai/traffic_geo.gd")


## The piece a body of kind k takes after piece p ("" when none is loaded and open to its mode).
static func next_for(t: Node, k: Dictionary, p: Dictionary, mode := "") -> String:
	if mode == "":
		mode = str(k.get("mode", "car"))
	var zone: RefCounted = t.zone
	var ids: Array = []
	var weights: Array = []
	var dots: Array = []
	var e := TG.dir(p.pts, true)
	var best := -2.0
	for n: Variant in p.next:
		var q: Dictionary = t.lanes.piece(str(n))
		if q.is_empty() or not LaneRouter.usable(q, mode) or (q.pts as PackedVector3Array).size() < 2:
			continue
		# a zone judges a junction path by where it leaves (every path starts along its approach)
		var dot := e.dot(TG.dir(q.pts, zone != null and str(q.kind) == "path"))
		ids.append(str(n))
		dots.append(dot)
		best = maxf(best, dot)
	var total := 0.0
	for j in ids.size():
		var w := (3.0 if float(dots[j]) > 0.9 else 1.0) if zone == null else float(zone.turn_weight(ids[j], is_equal_approx(float(dots[j]), best)))
		weights.append(w)
		total += w
	if ids.is_empty() or total <= 0.0:
		return ""
	var rng: RandomNumberGenerator = t.rng
	var r := rng.randf() * total
	for j in ids.size():
		r -= float(weights[j])
		if r <= 0.0:
			return ids[j]
	return ids[ids.size() - 1]
