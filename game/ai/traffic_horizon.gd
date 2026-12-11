## (P2-1133, harness/reports/rootcause/P2-1112_queues.md finding 2) The live ring's route horizon: which piece a ring
## body takes next (next_of, moved here from traffic_live.gd, which keeps its name), judged by how far each way leads on
## (reach) instead of a count of pieces. A way whose chain ends within HORIZON_M is never taken while another leads on
## (at ITO car 106 took s1863.1:0, whose chain ends five pieces on at s4595.1:0 with no next inside the pilot: a look of
## 4 pieces let it on, and it stood 50 s at the piece's end in sight, its body blocking the lane beside). When every way
## after a piece ends within the horizon (the body is already on a chain into a road's end: a long slip road, the lane
## drop at ITO) the body takes the way that leads on farthest (way_out) and is marked doomed (a.doom): it never stands
## short of the road's real end, and traffic_live.gd looked() takes it out the first time it is out of sight.
## Old ring and space ring alike (traffic.gd choose_next, traffic_space_ring.gd _extend). Static, pure over t.lanes.
extends RefCounted

const LaneRouter := preload("res://ai/lane_router.gd")
const TG := preload("res://ai/traffic_geo.gd")

## A way leads on when it runs this far from its piece's start before it ends, metres: past the ring's sight_m (150),
## so a body that chose a way at a fork in view stands at that way's end, if ever, out of the view it chose in.
const HORIZON_M := 200.0
## How many junction paths in a row way_on_built follows to the lane after them.
const DEPTH := 4
## (P2-1013) A vehicle nobody drives this near a piece's start blocks that way on (next_of), metres.
const BLOCK_M := 20.0
## A reach search judges at most this many pieces; past that the way counts as leading on.
const BUDGET := 256


## Metres of way on from the start of piece q for a vehicle of `mode`, at most `need`: q's length plus the longest way
## after it over pieces the mode may use that join (TG.joins). A piece not loaded, a loop back onto the way, or a search
## past BUDGET pieces counts as leading on (need).
static func reach(t: Node, q: Dictionary, mode: String, need: float) -> float:
	return _reach(t, q, mode, need, {}, [0])


static func _reach(t: Node, q: Dictionary, mode: String, need: float, memo: Dictionary, n: Array) -> float:
	var own := float(q.length)
	if own >= need:
		return need
	var id := str(q.id)
	# memo: id -> [need judged at, metres]; metres -1 while judged (a loop back onto the way leads on)
	var m: Array = memo.get(id, [])
	if not m.is_empty():
		if float(m[1]) < 0.0:
			return need
		if float(m[1]) < float(m[0]) - 1e-4:
			return minf(float(m[1]), need)
		if need <= float(m[0]) + 1e-4:
			return need
	n[0] = int(n[0]) + 1
	if int(n[0]) > BUDGET:
		return need
	memo[id] = [need, -1.0]
	var best := 0.0
	for nx: Variant in q.next:
		var r: Dictionary = t.lanes.piece(str(nx))
		if r.is_empty():
			best = need - own
			break
		if not LaneRouter.usable(r, mode) or (r.pts as PackedVector3Array).size() < 2 or not TG.joins(q, r):
			continue
		best = maxf(best, _reach(t, r, mode, need - own, memo, n))
		if best >= need - own - 1e-4:
			break
	var out := minf(need, own + best)
	memo[id] = [need, out]
	return out


## True when q leads on HORIZON_M or more for `mode`: its chain does not end within the ring's route horizon.
static func goes_on(t: Node, q: Dictionary, mode: String) -> bool:
	return reach(t, q, mode, HORIZON_M) >= HORIZON_M - 1e-3


## The piece a ring body takes after p: one its mode may use that leads on HORIZON_M (goes_on), straight ahead three
## times as likely as a turn. (P2-1013) A way whose first BLOCK_M (past a junction path, on the lane it leads into)
## holds a vehicle nobody drives, the player's parked car among them, is taken only when no other is open: a junction
## path leaves no room to go round it (a two-wheeler stood 91 s on one behind the player's car in P2-958).
## (P2-1111) On the space ledger only onto pieces whose conflict table is built (cfb); (P2-1155) a junction path only
## when the way on after it is built too (way_on_built): a path is never the route's last piece (its reservation needs
## the exit after it), so a route that took a path next_of would not leave ended on it and the body stood at its line
## asking with no exit (the frame f:jf4853.13:0, t 39.4). "" when no way leads on (way_out then judges).
static func next_of(t: Node, a: Dictionary, p: Dictionary) -> String:
	var mode := str(a.mode)
	var e := TG.dir(p.pts, true)
	var ids: Array = []
	var weights: Array = []
	var total := 0.0
	var stills := _stills(t)
	for n: Variant in p.next:
		var q: Dictionary = t.lanes.piece(str(n))
		if q.is_empty() or (t.sring and not q.has("cfb")) or not LaneRouter.usable(q, mode) or (q.pts as PackedVector3Array).size() < 2 or not TG.joins(p, q) or not goes_on(t, q, mode):
			continue
		if t.sring and str(q.get("kind", "")) == "path" and not way_on_built(t, q, mode, DEPTH, HORIZON_M - float(q.length)):
			continue
		var w := (3.0 if e.dot(TG.dir(q.pts, false)) > 0.9 else 1.0) * (0.001 if _blocked(t, q, stills) else 1.0)
		ids.append(str(n))
		weights.append(w)
		total += w
	if ids.is_empty():
		return ""
	var r: float = t.rng.randf() * total
	for j in ids.size():
		r -= float(weights[j])
		if r <= 0.0:
			return ids[j]
	return ids[ids.size() - 1]


## The way out of a chain with no way that leads on: "" while a way after p leads on HORIZON_M (next_of takes it, or
## waits for it: a piece not loaded, a table or a path's exit not built yet); else, of the ways next_of's other rules
## allow, the one that leads on farthest (the straighter on a tie), so the body drives on to the road's real end instead
## of standing at this piece's end. "" when there is none (a road's end: Live.lost).
static func way_out(t: Node, a: Dictionary, p: Dictionary) -> String:
	var mode := str(a.mode)
	var e := TG.dir(p.pts, true)
	var best := ""
	var far := -1.0
	for n: Variant in p.next:
		var q: Dictionary = t.lanes.piece(str(n))
		if q.is_empty():
			return ""
		if not LaneRouter.usable(q, mode) or (q.pts as PackedVector3Array).size() < 2 or not TG.joins(p, q):
			continue
		var d := reach(t, q, mode, HORIZON_M)
		if d >= HORIZON_M - 1e-3:
			return ""
		if t.sring and (not q.has("cfb") or (str(q.get("kind", "")) == "path" and not way_on_built(t, q, mode, DEPTH, 0.0))):
			continue
		d += 0.01 * e.dot(TG.dir(q.pts, false))
		if d > far:
			far = d
			best = str(n)
	return best


## The ring's choice after p (traffic.gd choose_next, traffic_space_ring.gd _extend): next_of, else way_out with the
## body marked doomed (a.doom: every way on ends within the horizon; looked() takes it out once out of sight).
static func choose(t: Node, a: Dictionary, p: Dictionary) -> String:
	var nx := next_of(t, a, p)
	if nx != "":
		return nx
	nx = way_out(t, a, p)
	if nx != "":
		a["doom"] = true
	return nx


## (P2-1155) True when junction path q leads on (its `next`) to a piece the ring may take after it on the space ledger:
## loaded, its conflict table built (cfb), usable by the mode, joining q and leading on `need` metres (reach); a path
## after it the same way, `depth` deep at most. need 0: any such piece.
static func way_on_built(t: Node, q: Dictionary, mode: String, depth: int, need: float) -> bool:
	if depth <= 0:
		return false
	for n: Variant in q.next:
		var r: Dictionary = t.lanes.piece(str(n))
		if r.is_empty() or not r.has("cfb") or not LaneRouter.usable(r, mode) or (r.pts as PackedVector3Array).size() < 2 or not TG.joins(q, r):
			continue
		if need > 0.0 and reach(t, r, mode, need) < need - 1e-3:
			continue
		if str(r.get("kind", "")) != "path" or way_on_built(t, r, mode, depth - 1, need - float(r.length)):
			return true
	return false


## The vehicles nobody drives among the traffic's bodies (traffic_player.gd appends them after the agents).
static func _stills(t: Node) -> Array:
	var out := []
	for j in range((t.bodies as Array).size() - 1, -1, -1):
		var b: Dictionary = t.bodies[j]
		if b.has("k"):
			break
		if b.has("still"):
			out.append(b)
	return out


## True when a vehicle nobody drives stands across piece q within BLOCK_M of its start or, q being a junction path, on
## the first BLOCK_M of a lane it leads into.
static func _blocked(t: Node, q: Dictionary, stills: Array) -> bool:
	for b: Dictionary in stills:
		var bp: Vector3 = b.p
		for id: Variant in [q.id] + ((q.next as Array) if str(q.kind) == "path" else []):
			var c: Dictionary = t.lanes.closest_on(str(id), bp.x, bp.y, bp.z, 3.0)
			var r: Dictionary = t.lanes.piece(str(id))
			if not c.is_empty() and float(c.t) < BLOCK_M and float(c.d) < float(r.get("width", 3.0)) * 0.5 + float(b.hw):
				return true
	return false
