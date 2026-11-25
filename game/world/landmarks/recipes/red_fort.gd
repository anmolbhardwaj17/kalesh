## The Red Fort (hero, P2-007): the red sandstone rampart on the map's wall line (open where a road passes), 18 m on
## the river side to 33 m on the city side (en.wikipedia 'Red Fort', registry edit lm_0003), with its batter, a
## soot-darkened foot, a string course, a row of blind arches under the parapet, merlons (kanguras), round bastions
## along it (a chhatri on the corner ones), and the gates the map draws (the Lahori Gate on Netaji Subhash Marg, the
## Delhi Gate), their barbicans and the lodges out on the open ground, built by red_fort_gate.gd (P2-311: each gate
## on its own footprint, the barbican at its own height, read from the dated photos of the front). The fort's own buildings
## inside its walls (the kit's `interior`, P2-364) are a landmark of their own, red_fort_interior.gd. Parts: the wall in six stretches of about the same length, one per gate with the buildings round it (8 at most).
extends RefCounted

const KitMesh := preload("res://world/landmarks/kit_mesh.gd")
const Parts := preload("res://world/landmarks/parts.gd")
const Fill := preload("res://world/landmarks/parts_fill.gd")
const Gate := preload("res://world/landmarks/recipes/red_fort_gate.gd")
const Ground := preload("res://world/landmarks/recipes/red_fort_ground.gd")
const Barbican := preload("res://world/landmarks/recipes/red_fort_barbican.gd")
## The fort's sandstone (red_fort_gate.gd, P2-311 round 2).
const RED := Gate.RED
const RED_DARK := Gate.RED_DARK
const RED_LIGHT := Gate.RED_LIGHT

const SECTORS := 6
## Two of the fort's buildings closer than this (m) touch: they go into one part (P2-301).
const TOUCH_M := 1.0
## A group of buildings this far (m) past a gate's reach goes into the gate's part (P2-301).
const GATE_REACH_M := 30.0
## The Lal Qila metro lodge's sandstone (P2-298 round 2): a browner, less saturated red than the fort's far walls, read
## at 1.5 m against the street photos of the metro entries (Street View 06): weathered, not fresh-cut orange.
const LODGE := Color("#855246")
const LODGE_DARK := Color("#683b2e")
const LODGE_LIGHT := Color("#956353")
## Wall thickness at the foot and at the top (m): the outer face leans back (the batter), the inner face is upright.
const OUT_FOOT := 4.0
const OUT_TOP := 2.0
const IN_FACE := 2.2
## A bastion every this many metres of wall, and at every turn sharper than CORNER_DEG.
const BASTION_EVERY_M := 95.0
const CORNER_DEG := 25.0
## (P2-164) The city wall is floodlit at night as the real one is (night photo pd01_night_p1: the whole face washed warm
## from its foot, soft in the haze): its parts carry the wash (`flood` of the build, lib_surface `flood`, this
## strength), and a ground flood stands every FLOOD_EVERY_M metres along the outer foot (red_fort_ground.gd wall_flood).
## (P2-364: 2.6 on the darker stone; divided by the stone's lift so the night reads as before; P2-422: and by how much
## redder it was made)
const FLOOD := 2.6 / Gate.LIFT / Gate.RED_UP
const FLOOD_EVERY_M := 30.0


static func build(m: KitMesh, kit: Dictionary, lm: Dictionary, lod: int) -> Dictionary:
	# the gates from their own footprints (red_fort_gate.gd, P2-311)
	var gates := Gate.frames(kit)
	var city_h := 0.0
	# the city wall's runs; a run that stands in front of a gate is its barbican, built from its block at its own
	# height (P2-311: at the wall's 33 m it hid the Lahori Gate from the forecourt)
	var runs := []
	for run: Dictionary in kit.get("walls", []):
		for h in run.h:
			city_h = maxf(city_h, float(h))
		if Gate.barbican_run(run, gates) < 0:
			runs.append(run)
	# the wall goes into SECTORS parts of about the same length (the parts stay under the hero rule's 25,000 triangles)
	var total := 0.0
	for run: Dictionary in runs:
		total += _length(run)
	var walked := {"m": 0.0, "total": maxf(1.0, total), "mids": []}
	for run: Dictionary in runs:
		_run(m, run, gates, lod, walked)
	for k in gates.size():
		m.use("gate%d" % k)
		Gate.gate(m, gates[k], lod)
	# the dry moat's retaining wall, each stretch in the part of the wall beside it (P2-311 round 2); drawn before the
	# buildings, so the lightest part they go into counts it (P2-316: lodge windows took a part over 25,000 triangles)
	var mids: Array = walked.mids
	var part_at := func(p: Vector2) -> String:
		var near := INF
		var name := "wall0"
		for e: Array in mids:
			var d := (e[0] as Vector2).distance_squared_to(p)
			if d < near:
				near = d
				name = e[1]
		return name
	Ground.moat_walls(m, kit, runs, lod, part_at)
	# the fort's own buildings round its gates and outside its wall go into the lightest part so far (each part stays
	# under the hero rule's 25,000 triangles), a group of buildings that touch one another into one part: the mesh
	# finish runs part by part, and two touching buildings in two parts flickered where their walls and roofs meet
	# (P2-301, the Lahori Gate view)
	var names: Array = m.part_names()
	var blocks: Array = kit.get("blocks", [])
	# (the biggest groups first, by the length of their outlines: the parts fill evenly, P2-316)
	var groups := _touching(blocks)
	var size := {}
	for gi in groups.size():
		var len := 0.0
		for k: int in groups[gi]:
			var ring: Array = blocks[k].ring
			for i in ring.size():
				len += Vector2(float(ring[i][0]), float(ring[i][1])).distance_to(Vector2(float(ring[(i + 1) % ring.size()][0]), float(ring[(i + 1) % ring.size()][1])))
		size[gi] = len
	var order := range(groups.size())
	order.sort_custom(func(a: int, b: int) -> bool: return size[a] > size[b] or (size[a] == size[b] and a < b))
	for gi: int in order:
		var group: Array = groups[gi]
		var best := ""
		for n: String in names:
			# (never a gate's part: its box places the gate's floodlights, red_fort_ground.gd `gate_lamps`)
			if not n.begins_with("gate") and (best == "" or m.count(n) < m.count(best)):
				best = n
		# a group round a gate (its barbican, guard rooms) goes in with the gate, whose foot it meets
		var gk := _gate_of(blocks, group, gates)
		if gk >= 0:
			best = "gate%d" % gk
		m.use(best if best != "" else "blocks")
		# touching rooms out on the ground stand as one range: one plinth and one chhajja band round them all, at the
		# level of the highest (P2-316 round 2: each room's own, 13 cm apart, ended in a stub and a wedge at the joint)
		var rooms: Array = []
		for k: int in group:
			var b: Dictionary = blocks[k]
			if Gate.barbican_of(b, gates) < 0 and Gate.outside(b, runs, gates):
				rooms.append(b)
		var room_foot := Ground.lodge_range(m, rooms, lod)
		for k: int in group:
			var b: Dictionary = blocks[k]
			var bk := Gate.barbican_of(b, gates)
			if bk >= 0:
				Barbican.barbican(m, b, gates[bk], lod)
			elif Gate.outside(b, runs, gates):
				# a ticket or security room out on the forecourt or the Lal Qila ground (P2-311: not a rampart block)
				Ground.lodge(m, b, lod, room_foot)
			else:
				_block(m, b, lod)
	var lamps := _lights(m, kit, gates, lod, part_at)
	var flood := {}
	for k in SECTORS:
		flood["wall%d" % k] = FLOOD
	return {"heightM": city_h, "heightPart": "the crest of the city side wall (merlons excluded)", "lamps": lamps, "flood": flood}


## The floodlights of the gates (P2-311 round 2, the verifier: "the wall is a flat red glow with no light source"):
## the look lights a part named gate<k> (game/world/systems/landmarks.gd LIT) from the lamps its recipe draws
## (P2-316: the recipe's `lamps`, stylised_b.gd `_floodlight`). A row of ground floods on the forecourt lights the
## barbican's face, and floods in the courtyard behind it light the gate's face over its crest (night photo
## pd01_night_p1: the barbican lit from its foot, the gate's face and towers lit too; round 2's two lamps on the
## forecourt reached the gate's face 50 m on through the barbican, a glow with no lamp). Where a forecourt lamp would
## stand in the moat the part is renamed fortgate<k>, so it is not floodlit (a light with no lamp). Returns
## {part: [lamp]} for the build's `lamps`.
static func _lights(m: KitMesh, kit: Dictionary, gates: Array, lod: int, part_at: Callable) -> Dictionary:
	var out := {}
	for k in gates.size():
		var name := "gate%d" % k
		if not m.parts.has(name):
			continue
		var lo := Vector3(INF, INF, INF)
		var hi := -lo
		for key: String in m.parts[name]:
			for v: Vector3 in (m.parts[name][key] as KitMesh.Surf).v:
				lo = lo.min(v)
				hi = hi.max(v)
		var ground := float(gates[k].y)
		var lamps := Ground.gate_lamps(lo, hi, ground, gates[k], _barbican_ring(kit, gates, k))
		var ok := true
		for l: Dictionary in lamps:
			if Ground.in_moat(kit, Vector2(l.p.x, l.p.z)):
				ok = false
		if ok:
			var keep := m.part
			if lod == 0:
				# the forecourt's lamps go with the wall beside them, the courtyard's with the gate
				for l: Dictionary in lamps:
					m.use(name if l.court else str(part_at.call(Vector2(lo.x, (lo.z + hi.z) * 0.5))))
					Ground.lamp(m, l)
			m.use(keep)
			out[name] = lamps
		else:
			m.parts["fortgate%d" % k] = m.parts[name]
			m.parts.erase(name)
	return out


## The footprint (x, z) of gate k's barbican, empty when it has none.
static func _barbican_ring(kit: Dictionary, gates: Array, k: int) -> PackedVector2Array:
	for b: Dictionary in kit.get("blocks", []):
		if Gate.barbican_of(b, gates) == k:
			return Gate._poly(b.ring)
	return PackedVector2Array()


## The blocks in groups that touch (footprints within TOUCH_M of each other), each group in the blocks' order.
static func _touching(blocks: Array) -> Array:
	var rings := []
	for b: Dictionary in blocks:
		var r := PackedVector2Array()
		for q: Array in b.get("ring", []):
			r.append(Vector2(float(q[0]), float(q[1])))
		rings.append(r)
	var group := range(blocks.size())
	for i in blocks.size():
		for j in range(i + 1, blocks.size()):
			if group[i] != group[j] and _rings_touch(rings[i], rings[j]):
				var from: int = group[j]
				for k in group.size():
					if group[k] == from:
						group[k] = group[i]
	var out := {}
	for k in group.size():
		if not out.has(group[k]):
			out[group[k]] = []
		(out[group[k]] as Array).append(k)
	return out.values()


## The gate a group of blocks stands round (its barbican, or a block within GATE_REACH_M that meets the gate's own
## footprint), or -1.
static func _gate_of(blocks: Array, group: Array, gates: Array) -> int:
	# (P2-311 round 2: a group goes with the gate only when one of its blocks is the gate's barbican or meets the gate's
	# own footprint; by distance alone the lodges and rooms 100 m out joined the gate's part, and the part's box is what
	# the look floodlights it from: the lamps stood out at the barricade line and the light washed the whole front)
	for k: int in group:
		var b: Dictionary = blocks[k]
		var bk := Gate.barbican_of(b, gates)
		if bk >= 0:
			return bk
		var ring := Gate._poly(b.get("ring", []))
		var c := Vector2.ZERO
		for q in ring:
			c += q
		c /= maxf(1.0, ring.size())
		for g in gates.size():
			if c.distance_to(gates[g].at) < float(gates[g].half) + GATE_REACH_M and _rings_touch(ring, gates[g].ring):
				return g
	return -1


static func _rings_touch(a: PackedVector2Array, b: PackedVector2Array) -> bool:
	if a.is_empty() or b.is_empty():
		return false
	if not Geometry2D.intersect_polygons(a, b).is_empty():
		return true
	for p: Vector2 in a:
		for i in b.size():
			if Geometry2D.get_closest_point_to_segment(p, b[i], b[(i + 1) % b.size()]).distance_to(p) < TOUCH_M:
				return true
	for p: Vector2 in b:
		for i in a.size():
			if Geometry2D.get_closest_point_to_segment(p, a[i], a[(i + 1) % a.size()]).distance_to(p) < TOUCH_M:
				return true
	return false


static func _near_gate(p: Vector2, gates: Array) -> bool:
	for g: Dictionary in gates:
		if p.distance_to(g.at) < float(g.half):
			return true
	return false


## One wall run: pieces from point to point, bastions at turns and along straight stretches.
static func _length(run: Dictionary) -> float:
	var pts: Array = run.pts
	var d := 0.0
	for i in pts.size() - 1:
		d += Vector2(float(pts[i][0]), float(pts[i][2])).distance_to(Vector2(float(pts[i + 1][0]), float(pts[i + 1][2])))
	return d


static func _run(m: KitMesh, run: Dictionary, gates: Array, lod: int, walked: Dictionary) -> void:
	var pts: Array = run.pts
	var hs: Array = run.h
	if lod >= 3:
		# the far silhouette: every third point of the line (60 m pieces), no bastions
		var p2 := []
		var h2 := []
		for k in pts.size():
			if k % 3 == 0 or k == pts.size() - 1:
				p2.append(pts[k])
				h2.append(hs[k])
		pts = p2
		hs = h2
	var n := pts.size()
	var since := BASTION_EVERY_M * 0.5
	for i in n - 1:
		var a3 := Vector3(float(pts[i][0]), float(pts[i][1]), float(pts[i][2]))
		var b3 := Vector3(float(pts[i + 1][0]), float(pts[i + 1][1]), float(pts[i + 1][2]))
		var a := Vector2(a3.x, a3.z)
		var b := Vector2(b3.x, b3.z)
		var mid := (a + b) * 0.5
		walked.m += a.distance_to(b)
		if _near_gate(mid, gates):
			since = 0.0
			continue
		m.use("wall%d" % mini(SECTORS - 1, int(floor(float(walked.m) / float(walked.total) * SECTORS))))
		(walked.mids as Array).append([mid, m.part])
		var dir := (b - a).normalized()
		var out := Vector2(dir.y, -dir.x)
		if out.dot(mid) < 0.0:
			out = -out
		var first := i == 0 or _near_gate((Vector2(float(pts[i - 1][0]), float(pts[i - 1][2])) + a) * 0.5, gates)
		var last := i == n - 2 or _near_gate((Vector2(float(pts[i + 2][0]), float(pts[i + 2][2])) + b) * 0.5, gates)
		_piece(m, a3, b3, float(hs[i]), float(hs[i + 1]), out, first, last, lod)
		if lod == 0:
			_floods(m, a3, b3, float(hs[i]), out, walked)
		since += a.distance_to(b)
		# a bastion at a corner (the turn to the next piece) or after a long straight stretch
		if i < n - 2:
			var c := Vector2(float(pts[i + 2][0]), float(pts[i + 2][2]))
			var turn := rad_to_deg(absf(dir.angle_to((c - b).normalized())))
			if turn > CORNER_DEG or since >= BASTION_EVERY_M:
				if not _near_gate(b, gates):
					var o2 := (out + Vector2((c - b).normalized().y, -(c - b).normalized().x) * signf(out.dot(Vector2(dir.y, -dir.x)))).normalized()
					_bastion(m, Vector3(b.x, b3.y, b.y), float(hs[i + 1]), o2 if o2.length() > 0.1 else out, turn > CORNER_DEG, lod)
				since = 0.0


## (P2-164) The ground floods along one piece of the outer foot (a to b, ground points, `out2` away from the fort), one
## every FLOOD_EVERY_M metres of the walked wall, 1.4 m out from the foot of the batter, aimed at the face 7 m up.
static func _floods(m: KitMesh, a: Vector3, b: Vector3, h: float, out2: Vector2, walked: Dictionary) -> void:
	var o := Vector3(out2.x, 0, out2.y)
	var len := Vector2(a.x, a.z).distance_to(Vector2(b.x, b.z))
	var next: float = walked.get("flood", FLOOD_EVERY_M * 0.5)
	var start := float(walked.m) - len
	# (a stretch left out by a gate walked on without floods)
	while next < start:
		next += FLOOD_EVERY_M
	while next <= float(walked.m):
		var t := (next - start) / maxf(len, 0.01)
		var p := a.lerp(b, t)
		var foot := p + o * (OUT_FOOT + 1.4)
		Ground.wall_flood(m, foot, p + o * (OUT_FOOT * 0.5) + Vector3.UP * minf(7.0, h * 0.4))
		next += FLOOD_EVERY_M
	walked["flood"] = next


## One piece of rampart from a to b (ground points) with heights ha, hb above the ground there.
static func _piece(m: KitMesh, a: Vector3, b: Vector3, ha: float, hb: float, out2: Vector2, first: bool, last: bool, lod: int) -> void:
	var o := Vector3(out2.x, 0, out2.y)
	var sink := 0.6
	var fa := a.y - sink
	var fb := b.y - sink
	var ta := a.y + ha
	var tb := b.y + hb
	var red := RED
	# the outer face: its foot (drawn in two quads: the batter's lean starts over it), then the face leaning back to the top
	var foot := 4.0 if lod <= 1 else 0.0
	var oa0 := a + o * OUT_FOOT
	var ob0 := b + o * OUT_FOOT
	var lean := func(p: Vector3, h: float, t: float) -> Vector3:
		return p + o * (OUT_FOOT + (OUT_TOP - OUT_FOOT) * t / maxf(1.0, h))
	var oa1: Vector3 = lean.call(a, ha, foot)
	var ob1: Vector3 = lean.call(b, hb, foot)
	var oat: Vector3 = lean.call(a, ha, ha)
	var obt: Vector3 = lean.call(b, hb, hb)
	# (P2-316: the face in one stone from foot to crest, its foot and crest given to the stone, which draws the rising
	# damp with a ragged, feathered top and the runs from the merlons: a dark foot band of its own read hard-edged)
	m._foot = minf(a.y, b.y)
	m._top = minf(ta, tb)
	if foot > 0.0:
		_wall_quad(m, Vector3(oa0.x, fa, oa0.z), Vector3(ob0.x, fb, ob0.z), Vector3(ob1.x, b.y + foot, ob1.z), Vector3(oa1.x, a.y + foot, oa1.z), o, Gate.foot_col(lod))
		_wall_quad(m, Vector3(oa1.x, a.y + foot, oa1.z), Vector3(ob1.x, b.y + foot, ob1.z), Vector3(obt.x, tb, obt.z), Vector3(oat.x, ta, oat.z), o, red)
	else:
		# levels 2 and 3 in one quad from the sunk foot to the crest (P2-360: with no foot band the face was only its
		# 0.6 m sunk strip, so from afar the fort's walls drew their crest and foot lines with nothing between them)
		_wall_quad(m, Vector3(oa0.x, fa, oa0.z), Vector3(ob0.x, fb, ob0.z), Vector3(obt.x, tb, obt.z), Vector3(oat.x, ta, oat.z), o, red)
	m._foot = NAN
	m._top = NAN
	# inner face, top walk, the ends where the run stops at a road
	var ia := a - o * IN_FACE
	var ib := b - o * IN_FACE
	var top_a := Vector3(oat.x, ta, oat.z)
	var top_b := Vector3(obt.x, tb, obt.z)
	var in_ta := Vector3(ia.x, ta, ia.z)
	var in_tb := Vector3(ib.x, tb, ib.z)
	_wall_quad(m, Vector3(ia.x, fa, ia.z), Vector3(ib.x, fb, ib.z), in_tb, in_ta, -o, RED_LIGHT.darkened(0.08))
	_wall_quad(m, in_ta, in_tb, top_b, top_a, Vector3.UP, RED_LIGHT.darkened(0.12))
	var along := (b - a).normalized()
	if first:
		_wall_quad(m, Vector3(ia.x, fa, ia.z), Vector3(oa0.x, fa, oa0.z), top_a, in_ta, -along, red)
	if last:
		_wall_quad(m, Vector3(ob0.x, fb, ob0.z), Vector3(ib.x, fb, ib.z), in_tb, top_b, along, red)
	if m.collide:
		var len := Vector2(b.x - a.x, b.z - a.z).length()
		var c := (a + b) * 0.5
		var h := maxf(ha, hb)
		var yaw := atan2(-(b.z - a.z), b.x - a.x)
		m.solid(Vector3(c.x, minf(fa, fb) + (h + sink) * 0.5, c.z) + o * ((OUT_FOOT - IN_FACE) * 0.25), Vector3(len + 1.0, h + sink, (OUT_FOOT + IN_FACE) * 0.85), yaw)
	if lod >= 3:
		return
	# merlons on the outer edge, a low parapet on the inner one
	var inset := o * 0.5
	Parts.merlons(m, top_a - inset, top_b - inset, o, 1.5, 2.2, 0.9, lod, red)
	if lod <= 1:
		var ya := ta + 0.5
		var yb := tb + 0.5
		_wall_quad(m, Vector3(ia.x, ta, ia.z), Vector3(ib.x, tb, ib.z), Vector3(ib.x, yb, ib.z), Vector3(ia.x, ya, ia.z), -o, RED_LIGHT)
	if lod <= 1:
		# the string course two thirds up the face
		var t := 0.66
		var sa: Vector3 = lean.call(a, ha, ha * t) + Vector3(0, a.y + ha * t, 0) - Vector3(0, a.y, 0)
		var sb: Vector3 = lean.call(b, hb, hb * t) + Vector3(0, b.y + hb * t, 0) - Vector3(0, b.y, 0)
		var yaw2 := atan2(-(b.z - a.z), b.x - a.x)
		var len2 := Vector2(b.x - a.x, b.z - a.z).length()
		# (exactly the piece long, P2-076: 30 cm longer, each piece's course lay in its neighbour's plane at the joint)
		# (in the plain dressed trim, round 2: in the wall's coursed stone its joints ran on through it, a ghost band)
		# (and 2 cm short of a free end of the wall: in another material its end lay in the plane of the wall's end face)
		var cut_a := 0.02 if first else 0.0
		var cut_b := 0.02 if last else 0.0
		var dir3 := (b - a) / maxf(0.001, (b - a).length())
		var mid3 := (sa + sb) * 0.5 + Vector3(dir3.x, 0, dir3.z).normalized() * (cut_a - cut_b) * 0.5
		m.use(m.part, "lodge")
		m.box(mid3 + o * 0.15, Vector3(len2 - cut_a - cut_b, 0.45, 0.4), RED_LIGHT, yaw2, false, false)
		m.use(m.part)
	if lod == 0:
		# blind arches in a row under the parapet
		var len3 := Vector2(b.x - a.x, b.z - a.z).length()
		var count := int(floor(len3 / 6.5))
		var yaw3 := atan2(-(b.z - a.z), b.x - a.x)
		var face_basis := Basis(Vector3.UP, yaw3)
		# the panel frame faces -z: turn it so -z is the outward normal
		if (face_basis * Vector3(0, 0, -1)).dot(o) < 0.0:
			face_basis = Basis(Vector3.UP, yaw3 + PI)
		for k in count:
			var t0 := (k + 0.5) / float(count)
			var hh := lerpf(ha, hb, t0)
			var base: Vector3 = a.lerp(b, t0)
			var y := base.y + hh - 6.2
			var p: Vector3 = lean.call(base, hh, hh - 6.2)
			m.push(Transform3D(face_basis, Vector3(p.x, y, p.z)))
			Parts.blind_arch(m, 0.0, 0.0, 2.6, 2.2, 1.4, lod, RED_LIGHT, RED_DARK, 0.1)
			m.pop()


## A quad a b c d whose facing must be `n`: the order is flipped when the corners run the other way.
static func _wall_quad(m: KitMesh, a: Vector3, b: Vector3, c: Vector3, d: Vector3, n: Vector3, col: Color) -> void:
	if (b - a).cross(c - a).dot(n) >= 0.0:
		m.quad(a, b, c, d, col)
	else:
		m.quad(d, c, b, a, col)


## A round bastion standing out from the wall at p, a little higher than the wall, merlons round its top; a corner one
## carries a chhatri.
static func _bastion(m: KitMesh, p: Vector3, h: float, out2: Vector2, corner: bool, lod: int) -> void:
	var r := 9.0 if corner else 7.0
	var c := p + Vector3(out2.x, 0, out2.y) * (OUT_FOOT - 0.5)
	var top := h + 1.2
	if lod >= 3:
		return
	var s := Parts.seg(lod, 24)
	# a faceted drum (round 2: the smooth one showed fine vertical stripes, the stone's frame turning with its normal)
	Ground.drum(m, c, r, 3.4, top, 0.9, lod, RED, RED_DARK, RED_LIGHT.darkened(0.12))
	if m.collide:
		m.solid(c + Vector3(0, top * 0.5 - 0.3, 0), Vector3(r * 1.6, top + 0.6, r * 1.6))
	if lod >= 3:
		return
	if lod <= 1:
		m.use(m.part, "lodge")
		m.ngon(c + Vector3(0, top * 0.62, 0), r * 0.97, s, 0.0, 0.45, RED_LIGHT)
		m.use(m.part)
	var count := 18 if corner else 14
	for k in count:
		var a0 := TAU * k / count
		var a1 := TAU * (k + 0.55) / count
		var pa := c + Vector3(cos(a0) * r * 0.86, top, sin(a0) * r * 0.86)
		var pb := c + Vector3(cos(a1) * r * 0.86, top, sin(a1) * r * 0.86)
		var o := Vector3(cos((a0 + a1) * 0.5), 0, sin((a0 + a1) * 0.5))
		Parts.merlons(m, pa, pb, o, minf(1.4, pa.distance_to(pb)), 2.0, 0.8, maxi(lod, 1), RED)
	if corner:
		Parts.chhatri(m, c + Vector3(0, top, 0), 3.8, 8.5, lod, RED, RED_LIGHT, 8, true)


## A building of the fort round a gate (the barbican, a guard room): its footprint in the fort's stone to its height,
## the soot-dark foot, a string course, merlons along the top edges and blind arches on the long faces.
static func _block(m: KitMesh, b: Dictionary, lod: int) -> void:
	var poly := PackedVector2Array()
	for q: Array in b.ring:
		poly.append(Vector2(float(q[0]), float(q[1])))
	if poly.size() < 3:
		return
	# the far silhouette keeps the large ones only
	if lod >= 3 and absf(KitMesh._area(poly)) < 1500.0:
		return
	# (P2-298: a lodge's plinth goes a metre into the ground: on the sloping open ground its corner stood over the grass)
	var y0 := float(b.base) - (1.2 if str(b.get("kind", "")) == "lodge" else 0.6)
	# a lodge (P2-275: a low building of its own on the open ground before the fort, the metro entry clad in the
	# fort's stone) keeps its own height over a plinth; a rampart block is at least 8 m
	var lodge := str(b.get("kind", "")) == "lodge"
	var top := float(b.top) + (clampf(float(b.get("height", 6.0)), 4.0, 9.0) if lodge else maxf(8.0, float(b.get("height", 10.0))))
	var foot := float(b.base) + (0.9 if lodge else 3.0)
	if lodge and lod <= 1:
		# (P2-298 round 2, the critic: "flat saturated orange blocks, almost no wear; toy-like at 1.5 m") the lodge in its
		# own worn sandstone ("lodge": material_library.gd LANDMARK_LODGE) and a browner, weathered red
		m.use(m.part, "lodge")
		# the plinth a hand proud of the walls with a lighter top; the walls start on it
		var plinth := Geometry2D.offset_polygon(poly, 0.25, Geometry2D.JOIN_MITER)
		if plinth.size() == 1:
			m.prism(plinth[0], y0, foot, LODGE_DARK, LODGE_LIGHT.darkened(0.05))
		else:
			m.prism(poly, y0, foot, LODGE_DARK, Color(0, 0, 0, 0), false)
		m.prism(poly, foot, top, LODGE, LODGE_LIGHT.darkened(0.12))
	elif lod <= 1:
		# (the face's contact grime from the ground, not from the dark foot's top: red_fort_barbican.gd)
		m._foot = (m.xf * Vector3(0, float(b.base), 0)).y
		m._top = (m.xf * Vector3(0, top, 0)).y
		if lod == 0:
			# (one prism: the lower one's cap met the face in its plane at the seam and drew a dotted joint at 2 m)
			m.prism(poly, y0, top, RED, RED_LIGHT.darkened(0.12))
		else:
			m.prism(poly, y0, foot, Gate.foot_col(lod), Color(0, 0, 0, 0), false)
			m.prism(poly, foot, top, RED, RED_LIGHT.darkened(0.12))
		m._foot = NAN
		m._top = NAN
	else:
		m.prism(poly, y0, top, RED, RED_LIGHT.darkened(0.12))
	if lod >= 3:
		return
	var area := KitMesh._area(poly)
	for k in poly.size():
		var a2 := poly[k]
		var b2 := poly[(k + 1) % poly.size()]
		var len := a2.distance_to(b2)
		if len < 3.0:
			continue
		var d := (b2 - a2) / len
		# outward: a positive shoelace area in x, z runs clockwise seen from above (z south)
		var o2 := Vector2(d.y, -d.x) if area > 0.0 else Vector2(-d.y, d.x)
		var o := Vector3(o2.x, 0, o2.y)
		if lodge:
			# a low parapet with small kanguras over a chhajja band
			Parts.merlons(m, Vector3(a2.x, top, a2.y) - o * 0.2, Vector3(b2.x, top, b2.y) - o * 0.2, o, 0.7, 0.9, 0.3, lod, LODGE)
		else:
			Parts.merlons(m, Vector3(a2.x, top, a2.y) - o * 0.45, Vector3(b2.x, top, b2.y) - o * 0.45, o, 1.4, 2.0, 0.8, lod, RED)
		if lod <= 1:
			var yaw := atan2(-d.y, d.x)
			if lodge:
				m.box(Vector3((a2.x + b2.x) * 0.5, top - 1.0, (a2.y + b2.y) * 0.5) + o * 0.3, Vector3(len, 0.22, 0.6), LODGE_LIGHT, yaw, false, false)
			else:
				m.box(Vector3((a2.x + b2.x) * 0.5, top - 4.0, (a2.y + b2.y) * 0.5) + o * 0.12, Vector3(len, 0.4, 0.3), RED_LIGHT, yaw, false, false)
		if lodge:
			if lod == 0 and len > 4.0:
				var lb := Basis(Vector3.UP, atan2(-d.y, d.x))
				if (lb * Vector3(0, 0, -1)).dot(o) < 0.0:
					lb = Basis(Vector3.UP, atan2(-d.y, d.x) + PI)
				# cusped blind arches on the plinth, one every 3.2 m (the door and window bays of the entry)
				var na := maxi(1, int(len / 3.2))
				var ah := clampf(top - foot - 2.2, 1.2, 2.6)
				# (each face's bays and their fills go into the fort's lightest part: a lodge with its screens tipped one
				# part over the hero rule's 25,000 triangles, P2-298)
				var keep := m.part
				m.use(_lightest(m), "lodge")
				for i in na:
					var pa := a2.lerp(b2, (i + 0.5) / float(na))
					m.push(Transform3D(lb, Vector3(pa.x, foot + 0.15, pa.y)))
					Parts.blind_arch(m, 0.0, 0.0, 1.9, ah, 0.9, lod, LODGE_LIGHT, Parts.SHADOW, 0.07)
					# (P2-298: the bays were flat dark panels) the middle bay of a long face is the way in, a pair of
					# painted iron doors under a jali fanlight; the others a red stone jali over a low sill, each carved in
					# its own pattern (round 2: "a coarse jali grid")
					var pat := (k * 3 + i) % 4
					if i == na / 2 and len > 6.0:
						Fill.doors(m, 1.9, ah, 0.9, lod, Color("#3f4a3c"), LODGE_LIGHT, Color("#8c8a80"), "paint", true, pat)
					else:
						Fill.jali(m, 1.9, ah, 0.9, 0.5, lod, LODGE_LIGHT.darkened(0.04), pat)
						m.box(Vector3(0.0, 0.25, -0.04), Vector3(1.84, 0.5, 0.06), LODGE, 0.0, false, false)
					m.pop()
				# the wear of the face, each from its cause: runs from the chhajja down the piers between the bays, damp
				# and road splash rising at the plinth's foot (Fill.blob, on the face 6 mm out; the plinth 0.25 m out)
				var mid := (a2 + b2) * 0.5
				m.push(Transform3D(lb, Vector3(mid.x, 0.0, mid.y)))
				# (the bays are symmetric about the face's middle: the piers between them at the same x either way)
				for i in range(1, na):
					var px := -len * 0.5 + len * i / float(na)
					var hh := fposmod(sin(px * 12.9898 + float(k) * 4.1) * 43758.5453, 1.0)
					Fill.blob(m, Vector2(px, top - 1.45), 0.22 + 0.08 * hh, 0.4, -0.006, LODGE.darkened(0.38), LODGE, hh, 2.0 + 1.5 * hh)
				var at := -len * 0.5 + 0.9
				while at < len * 0.5 - 0.9:
					var hh := fposmod(sin(at * 7.31 + float(k) * 2.3) * 43758.5453, 1.0)
					var rx := minf(0.7 + 0.7 * hh, (len * 0.5 - absf(at)) / 1.4)
					if rx > 0.3:
						# (from about the ground up: on the sloping open ground the plinth shows its top half metre)
						Fill.blob(m, Vector2(at, foot - 0.62), rx, 0.28 + 0.1 * hh, -0.256, LODGE_DARK.darkened(0.42).lerp(Color("#3e3a2c"), 0.3), LODGE_DARK, hh + 7.0)
					at += 1.8 + 2.0 * hh
				m.pop()
				m.use(keep, "lodge")
			continue
		if lod == 0 and len > 8.0:
			var basis := Basis(Vector3.UP, atan2(-d.y, d.x))
			if (basis * Vector3(0, 0, -1)).dot(o) < 0.0:
				basis = Basis(Vector3.UP, atan2(-d.y, d.x) + PI)
			var n := int(len / 5.0)
			for i in n:
				var t := (i + 0.5) / float(n)
				var p := a2.lerp(b2, t)
				m.push(Transform3D(basis, Vector3(p.x, top - 8.0, p.y)))
				Parts.blind_arch(m, 0.0, 0.0, 2.4, 2.4, 1.4, lod, RED_LIGHT, RED_DARK, 0.08)
				m.pop()


## The part with the fewest triangles so far (P2-298).
static func _lightest(m: KitMesh) -> String:
	var best := m.part
	for n: String in m.part_names():
		# (never a gate's part: its box places the gate's floodlights, P2-311 round 2)
		if not n.begins_with("gate") and (best.begins_with("gate") or m.count(n) < m.count(best)):
			best = n
	return best
