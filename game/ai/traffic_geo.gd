## The geometry of the lane followers (game/ai/traffic.gd): where a body stands on a lane piece, the footprint scan
## that says how much room it has ahead of any other body, and the overlap test of two footprints. A footprint is a
## Dictionary {p (centre), f (forward, flat, unit), l (left), hl, hw (half length and width), vis (drawn)}; the
## traffic's agents carry those fields themselves, so the scan reads them with no copy. Pure and static: no state.
## World metres (east +X, north -Z); the left of a heading t is (t.z, 0, -t.x).
extends RefCounted

## Sideways clearance two bodies keep (a body this far off the path ahead is not in the way), metres.
const SIDE_M := 0.3
## The bumper to bumper gap kept to a body ahead when stopped, metres.
const GAP_M := 1.6
## (P2-576) Extra room kept behind a vehicle nobody drives, metres: from there a stopped agent's steered pull-out
## (traffic_habits.gd _clears) gets its turned corner past the car's side; at GAP_M alone a body that stood off its
## lane's middle could not, and stood nosed out for ever.
const STILL_GAP_M := 2.0
## A body farther ahead than this is not looked at, metres.
const LOOK_M := 24.0
## (P2-1013) Headings closer than this cosine (about 14 degrees) are one way, never a meeting of paths (free_ahead merge).
const MERGE_C := 0.97
## Lanes narrower than this are shared by both directions: a body keeps left in them.
const NARROW_M := 4.0
## (P2-1085) A `next` piece starting further than this from a piece's end is no way on (joins()), metres.
const JOIN_M := 2.0


## (P2-1015) True when a ring body (no zone) keeps left on piece p (frame keep_left): a narrow lane with no piece of
## its own kind beside it (`.n±1` of its strip, loaded), a gali shared by both ways; a junction path as the piece it leads
## into. The 3.5 m lanes of a main road were kept left too: a body moving over measured its shift from a kept-left
## place to the new lane's middle and was kept left again there, a 1 to 1.2 m sideways jump into a bus beside it
## (traffic_ring_frame). Kept on the piece (kl) once worked out; `lanes` is the lane system (piece(id)).
static func keeps_left(lanes: RefCounted, p: Dictionary) -> bool:
	if p.has("kl"):
		return bool(p.kl)
	var w := float(p.get("width", 0.0))
	var keep := w > 0.0 and w < NARROW_M
	if keep and str(p.get("kind", "")) == "path":
		var nx: Array = p.get("next", [])
		var q: Dictionary = lanes.piece(str(nx[0])) if not nx.is_empty() else {}
		keep = q.is_empty() or (str(q.get("kind", "")) != "path" and keeps_left(lanes, q))
	elif keep:
		var id := str(p.get("id", ""))
		var colon := id.rfind(":")
		var dot := id.rfind(".", colon)
		var n := id.substr(dot + 1, colon - dot - 1) if colon > 0 and dot >= 0 else ""
		if n.is_valid_int():
			for by: int in [1, -1]:
				var q: Dictionary = lanes.piece("%s.%d%s" % [id.substr(0, dot), int(n) + by, id.substr(colon)])
				if not q.is_empty() and str(q.get("kind", "")) == str(p.get("kind", "")):
					keep = false
	p["kl"] = keep
	return keep


## [position, direction] at distance s along a piece. `keep_left` (the ring's agents): kept left in a narrow lane
## (shared by both directions) by enough that two bodies of half width hw coming the other way pass.
static func frame(p: Dictionary, s: float, hw: float, keep_left := true) -> Array:
	var pts: PackedVector3Array = p.pts
	# the distance of every point along the piece, worked out once and kept on the piece (main thread only)
	if not p.has("acc"):
		var runs := PackedFloat32Array([0.0])
		for k in range(1, pts.size()):
			runs.append(runs[k - 1] + pts[k - 1].distance_to(pts[k]))
		p["acc"] = runs
	var acc: PackedFloat32Array = p.acc
	# the last point at or before s (a point doubled by the bake has a zero segment: step back past it)
	var i := clampi(acc.bsearch(s, false) - 1, 0, maxi(0, pts.size() - 2))
	while i > 0 and acc[i + 1] - acc[i] < 1e-4:
		i -= 1
	while i < pts.size() - 2 and acc[i + 1] - acc[i] < 1e-4:
		i += 1
	var seg := acc[i + 1] - acc[i] if pts.size() > 1 else 0.0
	var at := pts[0]
	var dir := Vector3.FORWARD
	if seg >= 1e-4:
		dir = (pts[i + 1] - pts[i]) / seg
		var f := clampf((s - acc[i]) / seg, 0.0, 1.0)
		at = pts[i].lerp(pts[i + 1], f)
		dir = _smooth_dir(pts, i, dir, f)
	var w := float(p.width)
	if keep_left and w > 0.0 and w < NARROW_M:
		var left := Vector3(dir.z, 0.0, -dir.x).normalized()
		# far enough for two to pass, but the body never more than 0.15 m over the lane's edge
		at += left * maxf(0.0, minf(w * 0.5 - hw * 0.6 - 0.1, w * 0.5 - hw + 0.15))
	return [at, dir]


## (P2-769) The room A has to the front corners of a long body B going its way (half length 3 m or more, headings
## within 45 degrees), when a corner lies ahead of A's middle within A's half width and SIDE_M of its path: the scan
## from B's middle misses a nose that a bend of the lanes puts over A's lane. INF otherwise.
## (P2-1015) `sides` (the live ring): every point of B's long sides counts, not only its nose: a two-wheeler or an
## e-rickshaw on a path that meets a standing bus's side at 20 degrees drove into its middle (traffic_ring_frame).
static func _nose_room(A: Dictionary, B: Dictionary, r: Vector3, af: Vector3, al: Vector3, c: float, sides := false) -> float:
	if c < 0.7 or float(B.hl) < 3.0 or B.has("still"):
		return INF
	var bf: Vector3 = B.get("hd", B.f)
	var bl := Vector3(bf.z, 0.0, -bf.x)
	var best := INF
	for n in (9 if sides else 1):
		var along := 1.0 - 0.25 * float(n)
		for sgn: float in [-1.0, 1.0]:
			var corner := r + bf * float(B.hl) * along + bl * float(B.hw) * sgn
			var fwd := corner.dot(af)
			# only a corner still ahead of A's front: one A's front has passed is beside it already, and stopping there
			# would hold A for good beside a bus that stands (a stuck agent, golden_pd01_life)
			if fwd > float(A.hl) and absf(corner.dot(al)) < float(A.hw) + SIDE_M:
				best = minf(best, fwd - float(A.hl))
	return best


## (P2-769) The direction at fraction f of segment i, turned smoothly through its corners: from the bisector of the
## corner at its start to the bisector at its end. A body stands lat metres beside the line along this direction's left,
## so a corner of the polyline no longer moves it sideways at once (lat times the corner's angle: 0.1 m a corner for a
## body 3.3 m off its new lane's line just after it moved over, s5150.3:1). On the line itself nothing moves.
static func _smooth_dir(pts: PackedVector3Array, i: int, d: Vector3, f: float) -> Vector3:
	var b0 := d
	var b1 := d
	for k in range(i - 1, -1, -1):
		var e := pts[k + 1] - pts[k]
		if e.length_squared() > 1e-8:
			b0 = (e.normalized() + d)
			break
	for k in range(i + 1, pts.size() - 1):
		var e := pts[k + 1] - pts[k]
		if e.length_squared() > 1e-8:
			b1 = (e.normalized() + d)
			break
	if b0.length_squared() < 1e-6 or b1.length_squared() < 1e-6:
		return d
	var m := b0.normalized().lerp(b1.normalized(), f)
	return m.normalized() if m.length_squared() > 1e-6 else d


## (P2-1085) True when piece q starts where piece p ends (within JOIN_M): a `next` link a body can drive on. About
## one link in eleven round CP (319 of 3467) leads a junction path into a lane that runs the other way (the lane ENDS
## where the path ends, 6 to 90 m from its start): a body that took one jumped there in one tick, into whatever stood
## at the lane's start (the CP leak of P2-1085, 0.95 m). A bake fault; the traffic never takes such a link.
static func joins(p: Dictionary, q: Dictionary) -> bool:
	var a: PackedVector3Array = p.pts
	var b: PackedVector3Array = q.pts
	return a.size() > 0 and b.size() > 0 and a[a.size() - 1].distance_squared_to(b[0]) <= JOIN_M * JOIN_M


## The flat unit direction of a piece at its end (`at_end`) or its start.
static func dir(pts: PackedVector3Array, at_end: bool) -> Vector2:
	var a := pts[maxi(0, pts.size() - 2)] if at_end else pts[0]
	var b := pts[pts.size() - 1] if at_end else pts[mini(1, pts.size() - 1)]
	return Vector2(b.x - a.x, b.z - a.z).normalized()


## Grid cells of `cell` metres -> the indices of the drawn bodies in them.
static func grid(bodies: Array, cell: float) -> Dictionary:
	var g := {}
	for i in bodies.size():
		var b: Dictionary = bodies[i]
		if not bool(b.vis):
			continue
		var p: Vector3 = b.p
		var k := Vector2i(floori(p.x / cell), floori(p.z / cell))
		if g.has(k):
			(g[k] as Array).append(i)
		else:
			g[k] = [i]
	return g


## The bumper to bumper room ahead of body i to any body in its way, and that body: Vector2(room, index), room INF
## and index -1 when none. A body is in the way when its footprint reaches within SIDE_M of i's path. Where the
## paths cross (headings over about 45 degrees apart), the one with farther to go to the crossing gives way and stops
## before the other's path; the nearer one goes on. Bodies coming the other way pass by (keep left does the rest).
## `shift` scans from that many metres to i's left (P2-546: where a body moving over is headed). (P2-1013) `merge`
## (the live ring, whose junctions have no signals): two bodies going nearly the same way (under 45 degrees apart,
## over MERGE_DEG) whose paths meet, one of them on a junction path, also give way by the crossing rule (the
## nearer goes first), each body's own width counted along the shallow cut; before it two such paths met side by
## side (a bus and a two-wheeler 0.5 m inside each other on the frame, an auto and a two-wheeler 0.85 m at CP).
static func free_ahead(i: int, bodies: Array, g: Dictionary, cell: float, shift := 0.0, merge := false, skip := -1) -> Vector2:
	var A: Dictionary = bodies[i]
	if not bool(A.vis):
		return Vector2(INF, -1.0)
	var best := INF
	var lead := -1
	var af: Vector3 = A.f
	var al: Vector3 = A.l
	var ap: Vector3 = (A.p as Vector3) + al * shift
	var ahl := float(A.hl)
	var ahw := float(A.hw)
	var nb := bodies.size()
	var k := Vector2i(floori(ap.x / cell), floori(ap.z / cell))
	for dx in [-1, 0, 1]:
		for dz in [-1, 0, 1]:
			# a cell wholly behind the body holds nothing ahead of it
			if af.x * dx + af.z * dz < -0.75:
				continue
			var bucket: Variant = g.get(k + Vector2i(dx, dz))
			if bucket == null:
				continue
			for j: int in bucket:
				# (P2-786) a grid made from more bodies than there are now (one was taken out since): not looked at
				if j == i or j >= nb or j == skip:
					continue
				var B: Dictionary = bodies[j]
				# (P2-546) another body as drawn: turned on its curve across the lane, its middle at dp facing hd
				var r: Vector3 = (B.get("dp", B.p) as Vector3) - ap
				if absf(r.y) > 3.0:
					continue
				r.y = 0.0
				var fwd := r.dot(af)
				if fwd > LOOK_M:
					continue
				var bf: Vector3 = B.get("hd", B.f)
				var c := af.dot(bf)
				if fwd <= 0.0:
					# (P2-769) a long body going A's way whose middle A has passed still limits the room by its front: a
					# 12 m bus standing on a bend of the kerb lane has its nose over the next lane, and a two-wheeler
					# that had passed its middle rode through the nose (s3815, golden_pd01_life t 46)
					var nr := _nose_room(A, B, r, af, al, c, merge)
					if nr < best:
						best = nr
						lead = j
					continue
				# (P2-576) a vehicle nobody drives is in the way by its footprint alone, whichever way it faces
				var still := B.has("still")
				if c < -0.7 and not still:
					continue
				var ca := absf(c)
				var sa := sqrt(maxf(0.0, 1.0 - ca * ca))
				var bhl := float(B.hl)
				var bhw := float(B.hw)
				var ext_side := bhw * ca + bhl * sa
				var ext_fwd := bhl * ca + bhw * sa
				var side := r.dot(al)
				var room := INF
				# (P2-1013) a shallow meeting of two paths (merge): judged as a crossing while the bodies are apart
				var shallow := merge and not still and c >= 0.7 and c < MERGE_C and absf(side) >= ahw + ext_side + SIDE_M \
					and (bool(A.get("jx", false)) or bool(B.get("jx", false)))
				if (ca < 0.7 or shallow) and not still:
					# crossing paths: distances along each heading to where the centre lines meet
					var den := af.x * bf.z - af.z * bf.x
					if absf(den) < 1e-4:
						continue
					var ta := (r.x * bf.z - r.z * bf.x) / den
					var tb := (r.x * af.z - r.z * af.x) / den
					# room before A's front reaches B's path, and before B's front reaches A's path
					var ra := ta - ahl - (bhw / maxf(sa, 0.3)) - SIDE_M
					var rb := tb - bhl - (ahw / maxf(sa, 0.3)) - SIDE_M
					# a shallow cut: each body's corner reaches the other's path its own half width / tan earlier, and
					# the one past the meeting holds its path until its tail is clear of the other's band
					var past := -bhl - ahw - SIDE_M
					if shallow:
						ra -= ahw * ca / maxf(sa, 0.3)
						rb -= bhw * ca / maxf(sa, 0.3)
						past = -bhl - (ahw + bhw) * ca / maxf(sa, 0.3) - SIDE_M
					if absf(side) < ahw + ext_side + SIDE_M:
						room = fwd - ahl - ext_fwd
					elif ta > 0.0 and ta < 20.0 and tb > past and tb < 20.0:
						# both headed for the crossing: whoever is farther from it (in its own room) gives way;
						# one already over the line goes on
						var a_first := ra <= 0.0 and rb > 0.0
						var b_first := rb <= 0.0 and ra > 0.0
						# (P2-1094) the live ring's right of way order (traffic_way.gd, a.rwgo) lets A go first: it does
						var ordered := merge and (A.get("rwgo", {}) as Dictionary).has(int(B.get("id", -2)))
						if not ordered and (b_first or (not a_first and (rb < ra or (is_equal_approx(rb, ra) and j < i)))):
							room = ra + GAP_M
				# (P2-790) an agent edging round a vehicle nobody drives with too little lane for SIDE_M passes it by its
				# own margin (a.still_m, at least traffic_habits CLEAR_M)
				elif absf(side) < ahw + ext_side + (float(A.get("still_m", SIDE_M)) if still else SIDE_M):
					room = fwd - ahl - ext_fwd - (STILL_GAP_M if still else 0.0)
					# (P2-788) a driven body beside A's front (its rear behind A's front) and clear of A's side, inside
					# only the SIDE_M margin, is beside A, not ahead of it: driving on takes A past it. Counting it held a
					# 12 m bus for good beside a two-wheeler that waited on the bus's own nose (s3815, golden_pd01_life)
					if room < 0.0 and not still and absf(side) >= ahw + ext_side:
						room = _nose_room(A, B, r, af, al, c)
				else:
					room = minf(room, _nose_room(A, B, r, af, al, c, merge))
				if room < best:
					best = room
					lead = j
	return Vector2(best, float(lead))


## True when the lane beside body i, `shift` metres to its left (negative: right), is free for it to move over: no
## body whose middle lies in that lane within `back` metres behind or `front` metres ahead of i's middle (a turned
## body by its drawn middle and corner). `yielding` (P2-546: i is already nosed out) lets a body behind i's middle
## that stands or crawls (under 1 m/s) wait for i.
static func side_free(i: int, bodies: Array, g: Dictionary, cell: float, shift: float, back: float, front: float, yielding := false) -> bool:
	var A: Dictionary = bodies[i]
	var ap: Vector3 = A.p
	var af: Vector3 = A.f
	var al: Vector3 = A.l
	var k := Vector2i(floori(ap.x / cell), floori(ap.z / cell))
	for dx in [-1, 0, 1]:
		for dz in [-1, 0, 1]:
			var bucket: Variant = g.get(k + Vector2i(dx, dz))
			if bucket == null:
				continue
			for j: int in bucket:
				if j == i or j >= bodies.size():
					continue
				var B: Dictionary = bodies[j]
				var r: Vector3 = (B.get("dp", B.p) as Vector3) - ap
				if absf(r.y) > 3.0:
					continue
				var fwd := r.dot(af)
				var reach := float(A.hl) + float(B.hl)
				if fwd < -back - reach or fwd > front + reach:
					continue
				if yielding and fwd < 0.0 and float(B.get("speed", 0.0)) < 1.0:
					continue
				# anywhere in the band i sweeps counts (a body already moving over is in the way too), but not a body
				# in line with i in its own lane: its leader and its follower stay where they are
				var side := r.dot(al)
				var clear := float(A.hw) + side_reach(A, B) + SIDE_M
				if side > minf(0.0, shift) - clear and side < maxf(0.0, shift) + clear and absf(side) > clear - SIDE_M * 0.5:
					return false
	return true


## (P2-635) True when a vehicle nobody drives (`still`) stands within `look` metres ahead of body i in its path (its
## footprint within SIDE_M of i's), whatever stands between them: the queue behind an empty car. Those bodies are the
## player's, appended after the agents (traffic_player.gd), so the walk from the end stops at the first agent (`k`).
static func still_ahead(i: int, bodies: Array, look: float) -> bool:
	return still_index(i, bodies, look) >= 0


## (P2-790) The index of the nearest vehicle nobody drives that still_ahead finds (-1 none). (P2-791) `driven`: the car
## the player sits in (`drv`) counts too.
static func still_index(i: int, bodies: Array, look: float, driven := false) -> int:
	var A: Dictionary = bodies[i]
	var best := -1
	var near := INF
	var af: Vector3 = A.f
	var al: Vector3 = A.l
	for j in range(bodies.size() - 1, -1, -1):
		var B: Dictionary = bodies[j]
		if B.has("k"):
			break
		if j == i or not (B.has("still") or (driven and B.has("drv"))):
			continue
		var r: Vector3 = (B.p as Vector3) - (A.p as Vector3)
		if absf(r.y) > 3.0:
			continue
		var fwd := r.dot(af)
		if fwd > 0.0 and fwd <= look and absf(r.dot(al)) < float(A.hw) + side_reach(A, B) + SIDE_M and fwd < near:
			near = fwd
			best = j
	return best


## How far body B's footprint reaches to either side of its middle across A's heading: a turned agent by its turn off
## its lane (P2-546), a vehicle nobody drives (`still`, P2-576) by its own heading against A's, whichever way it faces;
## (P2-792) so is the car the player sits in (`drv`): it has no yaw off a lane, and turned 4 degrees off it the car's
## rear corner reached 0.17 m past its half width.
static func side_reach(A: Dictionary, B: Dictionary) -> float:
	if B.has("still") or B.has("drv"):
		var ca := absf((A.f as Vector3).dot(B.f))
		return float(B.hw) * ca + float(B.hl) * sqrt(maxf(0.0, 1.0 - ca * ca))
	return float(B.hw) + float(B.hl) * absf(sin(float(B.get("yaw", 0.0))))


## Overlap depth of two footprints (separating axis test on the four box axes), each shrunk by `inset` a side; 0 when
## they do not overlap. Agents are tested as drawn (P2-546: dp and hd, turned on a curve across the lane).
static func box_overlap(A: Dictionary, B: Dictionary, inset: float) -> float:
	# (P2-546) the boxes as drawn: an agent turned on its curve across the lane stands at its drawn middle (dp) facing
	# its drawn heading (hd)
	var d: Vector3 = (B.get("dp", B.p) as Vector3) - (A.get("dp", A.p) as Vector3)
	d.y = 0.0
	var depth := INF
	var af: Vector3 = A.get("hd", A.f)
	var bf: Vector3 = B.get("hd", B.f)
	var al := Vector3(af.z, 0.0, -af.x)
	var bl := Vector3(bf.z, 0.0, -bf.x)
	for ax: Vector3 in [af, al, bf, bl]:
		var ra := float(A.hl) * absf(af.dot(ax)) + float(A.hw) * absf(al.dot(ax)) - inset
		var rb := float(B.hl) * absf(bf.dot(ax)) + float(B.hw) * absf(bl.dot(ax)) - inset
		var o := ra + rb - absf(d.dot(ax))
		if o <= 0.0:
			return 0.0
		depth = minf(depth, o)
	return depth


static func half_on(P: Dictionary, ax: Vector3) -> float:
	return float(P.hl) * absf((P.f as Vector3).dot(ax)) + float(P.hw) * absf((P.l as Vector3).dot(ax))


## The pairs of drawn bodies among the first `n` whose footprints overlap (boxes shrunk by `inset` a side), as
## [index, index, depth metres], found through the grid (each body against the 3 x 3 cells around it).
static func overlaps(bodies: Array, n: int, g: Dictionary, cell: float, inset: float) -> Array:
	var out := []
	n = mini(n, bodies.size())
	for i in n:
		var A: Dictionary = bodies[i]
		if not bool(A.vis):
			continue
		var ap: Vector3 = A.p
		var k := Vector2i(floori(ap.x / cell), floori(ap.z / cell))
		for dx in [-1, 0, 1]:
			for dz in [-1, 0, 1]:
				var bucket: Variant = g.get(k + Vector2i(dx, dz))
				if bucket == null:
					continue
				for j: int in bucket:
					if j <= i or j >= n:
						continue
					var B: Dictionary = bodies[j]
					var bp: Vector3 = B.p
					if absf(bp.y - ap.y) > 3.0:
						continue
					# two bodies farther apart than their long sides reach cannot touch (most of a cell's bodies)
					var reach := float(A.hl) + float(A.hw) + float(B.hl) + float(B.hw)
					if absf(bp.x - ap.x) > reach or absf(bp.z - ap.z) > reach:
						continue
					var depth := box_overlap(A, B, inset)
					if depth > 0.0:
						out.append([i, j, snappedf(depth, 0.01)])
	return out
