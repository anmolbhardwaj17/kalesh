## The fittings on the Lal Mandir's terrace (P2-433 rounds 1 and 2; the critic on round 1: "no railing, dishes or
## water-tank stand, only about 6 fittings on 1300 m2"; "dusk and night the roof is a dark maroon square ... nothing
## on it is lit"). What a Delhi roof carries, set at the back of the terrace away from the entrance and clear of the
## spires, each with its light where it has one:
## - the stair room (mumty): its door to the terrace under a little chhajja, a bulkhead lamp over the door (the
##   stair-head lamp: a real light in the part "roof_lamp", its glare and spill, flood_light.gd), an iron ladder up its
##   side, a pipe railing round its roof and a dish on it;
## - two black 1,000 litre tanks on a steel stand of angle iron with cross braces, its pipe down to the terrace and
##   over to the stair room, a batten lamp on its corner post, the green-black stain of the overflow under it;
## - the floods at the spires' feet that light them at night (a concrete block and a housing each, as the fort's wall
##   floods, red_fort_ground.gd): the recipe washes the spires' part "shikhara" from them (jain_temple.gd).
## Plain service fittings only (respect rule, GAME.md). Pure.
extends RefCounted

const KitMesh := preload("res://world/landmarks/kit_mesh.gd")
const Parts := preload("res://world/landmarks/parts.gd")
const Geom := preload("res://world/landmarks/recipes/jain_temple_roof_geom.gd")
const FloodLight := preload("res://world/landmarks/flood_light.gd")

## sRGB: the stair room's cement roof, the black tanks (jain_temple_roof.gd TANK), steel angle, galvanised pipe, grey
## PVC, the door's teak, the bulkhead's white body, a lit lens, the flood's concrete block and housing, a dish.
const ROOF_TOP := Color("#8a8079")
const TANK := Color("#26272a")
const STEEL := Color("#5e5b56")
const PIPE := Color("#8f918d")
const PVC := Color("#8d8a84")
const DOOR := Color("#4a3426")
const BODY := Color("#e6e1d6")
const LENS := Color("#fff1d6")
const BLOCK := Color("#8d8a82")
const HOUSING := Color("#3a3a38")
const DISH := Color("#cfcdc6")
## The stains at the fittings' feet: the dust and wear before the stair room's door, the overflow's algae.
const TRODDEN := Color("#7c5649")
const ALGAE := Color("#55503e")
const TERRACE := Geom.TERRACE
## The stains' layer over the terrace (jain_temple_roof_wear.gd L_STAIN).
const L_STAIN := 0.018
## The stair room (m): half its width along the back, half its depth, its height. The tank stand's height.
const MUMTY_HX := 1.7
const MUMTY_HZ := 2.3
const MUMTY_H := 2.7
const STAND_H := 1.6
## The roof lamps' light (stylised_b.gd _floodlight: SpotLight3D energy at full night, range m, cone degrees).
const LAMP_E := 3.0
const LAMP_RANGE := 9.0
const LAMP_ANGLE := 66.0


## The fittings over `ring` with the terrace at y0. Returns {keep_out: [[centre, radius]] the discs the wear must stay
## off, lamps: [{p, at, range, angle, energy}] the roof lamps' lights (landmark frame)}.
static func build(m: KitMesh, ring: PackedVector2Array, y0: float, _y1: float, lod: int, spires: Array, entry: Dictionary, wall: Color, trim: Color) -> Dictionary:
	var out := {"keep_out": [], "lamps": []}
	var c := Vector2.ZERO
	for q in ring:
		c += q
	c /= float(ring.size())
	var along := Vector2(1, 0)
	var inward := Vector2(0, 1)
	if not entry.is_empty():
		along = ((entry.b as Vector2) - (entry.a as Vector2)).normalized()
		inward = -(entry.n as Vector2)
	# the back strip: past the middle, away from the entrance
	var depth := 0.0
	for q in ring:
		depth = maxf(depth, (q - c).dot(inward))
	var back := c + inward * maxf(3.0, depth - 6.5)
	var spots := []
	for sp: Dictionary in spires:
		spots.append([sp.c, float(sp.w) * 0.62 * 1.42 + 1.0])
	var mumty := back - along * 6.0
	var has_mumty := Geom.fits(ring, spots, mumty, 2.9, 0.3 + 1.0)
	if has_mumty:
		_mumty(m, mumty, along, inward, y0, lod, wall, trim, out)
	var tanks := back + along * 6.5
	if Geom.fits(ring, spots, tanks, 2.2, 0.3 + 1.0):
		_tanks(m, tanks, along, inward, y0, lod, (12.5 - MUMTY_HX) if has_mumty else 0.0, out)
	# (the floods' places at every level, so the wear keeps the same layout across the switch; drawn near only)
	_floods(m, ring, y0, spires, inward, along, lod, out)
	return out


## The stair room: the room in the temple's red with a cement roof and coping, its door toward the spires under a
## chhajja, the bulkhead lamp over the door, the ladder up its side, the railing and a dish on its roof.
static func _mumty(m: KitMesh, at: Vector2, along: Vector2, inward: Vector2, y0: float, lod: int, wall: Color, trim: Color, out: Dictionary) -> void:
	var top := y0 + MUMTY_H
	m.prism(Geom.rect(at, along, MUMTY_HX, MUMTY_HZ), y0, top, wall.darkened(0.04), ROOF_TOP, true)
	(out.keep_out as Array).append([at, 3.0])
	var yaw := atan2(-along.y, along.x)
	if lod >= 2:
		return
	m.prism(Geom.rect(at, along, MUMTY_HX + 0.05, MUMTY_HZ + 0.05), top, top + 0.12, ROOF_TOP.darkened(0.08), ROOF_TOP.lightened(0.03), false)
	# the door on the face toward the spires (-inward): a dark leaf 4 mm proud of the wall, a chhajja over it
	var face := at - inward * (MUMTY_HZ + 0.004)
	# (a frame turned by t takes local -z to (-sin t, 0, -cos t): the leaf faces -inward)
	m.push(Transform3D(Basis(Vector3.UP, atan2(inward.x, inward.y)), Vector3(face.x, y0, face.y)))
	m.quad(Vector3(0.45, 0.0, 0.0), Vector3(-0.45, 0.0, 0.0), Vector3(-0.45, 2.05, 0.0), Vector3(0.45, 2.05, 0.0), DOOR)
	m.pop()
	var sh := at - inward * (MUMTY_HZ + 0.25)
	m.box(Vector3(sh.x, y0 + 2.29, sh.y), Vector3(1.4, 0.08, 0.5), trim.darkened(0.1), yaw, true, false)
	# the dust trodden in before the door
	var tr := at - inward * (MUMTY_HZ + 1.15)
	Geom.up_blob(m, tr, 1.0, 0.8, y0 + L_STAIN, TRODDEN, TERRACE, at.x * 0.3, 12 if lod == 0 else 8, yaw)
	(out.keep_out as Array).append([tr, 1.5])
	if lod != 0:
		return
	# the stair-head lamp: a white bulkhead on the wall over the chhajja, its lens down and out (the part "roof_lamp")
	var keep := m.part
	var lamp := at - inward * (MUMTY_HZ + 0.052)
	var lens := Vector3(lamp.x, y0 + 2.46, lamp.y) - Vector3(inward.x, 0.0, inward.y) * 0.054
	m.use("roof_lamp")
	m.box(Vector3(lamp.x, y0 + 2.5, lamp.y), Vector3(0.26, 0.16, 0.1), BODY, yaw, true, false)
	m.use("roof_lamp", "glow")
	m.push(Transform3D(Basis(Vector3.UP, atan2(inward.x, inward.y)), lens))
	m.quad(Vector3(0.1, -0.06, 0.0), Vector3(-0.1, -0.06, 0.0), Vector3(-0.1, 0.06, 0.0), Vector3(0.1, 0.06, 0.0), LENS)
	m.pop()
	var aim := (Vector3(-inward.x, 0.0, -inward.y) * 0.55 + Vector3.DOWN * 0.83).normalized()
	FloodLight.note_fitting(m, lens, aim, 0, 0.3, 0.6)
	var foot := at - inward * (MUMTY_HZ + 2.6)
	(out.lamps as Array).append({"p": lens - Vector3(inward.x, 0.0, inward.y) * 0.08, "at": Vector3(foot.x, y0, foot.y), "range": LAMP_RANGE, "angle": LAMP_ANGLE, "energy": LAMP_E})
	m.use(keep)
	# the iron ladder up the +along side, from the terrace to the railing
	var side := at + along * (MUMTY_HX + 0.14)
	for s: float in [-0.22, 0.22]:
		var p := side + inward * s
		m.box(Vector3(p.x, (y0 + top + 0.9) * 0.5, p.y), Vector3(0.05, top + 0.9 - y0, 0.05), STEEL, yaw, false, false)
		# its two brackets bolted to the wall
		for by: float in [y0 + 0.7, top - 0.35]:
			var bq := at + along * (MUMTY_HX + 0.06) + inward * s
			m.box(Vector3(bq.x, by, bq.y), Vector3(0.14, 0.04, 0.04), STEEL, yaw, false, false)
	var y := y0 + 0.3
	while y < top + 0.8:
		m.box(Vector3(side.x, y, side.y), Vector3(0.03, 0.03, 0.44), STEEL, yaw, false, false)
		y += 0.3
	# the pipe railing round the roof: posts and two rails, open where the ladder comes up
	var r := Geom.rect(at, along, MUMTY_HX - 0.08, MUMTY_HZ - 0.08)
	for k in 4:
		var a := r[k]
		var b := r[(k + 1) % 4]
		var gap := k == 1
		var len := a.distance_to(b)
		var dir := (b - a) / len
		var n := maxi(1, int(ceil(len / 1.3)))
		# (each corner post once: the next side starts with it)
		for i in n:
			var p := a + dir * (len * float(i) / n)
			if gap and absf(float(i) / n - 0.5) < 0.2:
				continue
			m.box(Vector3(p.x, top + 0.12 + 0.45, p.y), Vector3(0.04, 0.9, 0.04), PIPE, 0.0, false, false)
		for ry: float in [0.45, 0.9]:
			var mid := (a + b) * 0.5
			if gap:
				for e: Vector2 in [a, b]:
					var q := (e + a.lerp(b, 0.25 if e == a else 0.75)) * 0.5
					m.box(Vector3(q.x, top + 0.12 + ry, q.y), Vector3(len * 0.25, 0.04, 0.04), PIPE, atan2(-dir.y, dir.x), false, false)
			else:
				m.box(Vector3(mid.x, top + 0.12 + ry, mid.y), Vector3(len, 0.04, 0.04), PIPE, atan2(-dir.y, dir.x), false, false)
	# a dish on the roof's back corner, turned south (+z) and up to the satellites over the equator
	var dc := at + along * (MUMTY_HX - 0.6) + inward * (MUMTY_HZ - 0.7)
	_dish(m, Vector3(dc.x, top + 0.12, dc.y))


## A small dish on a short mast: the mast, the dish turned to the south and 57 degrees up, the arm to its feed.
static func _dish(m: KitMesh, foot: Vector3) -> void:
	m.box(foot + Vector3(0, 0.35, 0), Vector3(0.04, 0.7, 0.04), PIPE, 0.0, false, false)
	m.push(Transform3D(Basis(Vector3.RIGHT, deg_to_rad(33.0)), foot + Vector3(0, 0.72, 0.06)))
	m.lathe(PackedVector2Array([Vector2(0.0, 0.0), Vector2(0.17, 0.015), Vector2(0.31, 0.055), Vector2(0.31, 0.075), Vector2(0.17, 0.035), Vector2(0.0, 0.02)]), 12, Vector3.ZERO, DISH)
	m.box(Vector3(0, 0.24, -0.16), Vector3(0.025, 0.42, 0.025), PIPE, 0.0, false, false)
	m.box(Vector3(0, 0.44, -0.05), Vector3(0.06, 0.06, 0.1), Color("#3b3b3b"), 0.0, false, false)
	m.pop()


## Two black 1,000 litre tanks on a steel stand of angle iron (legs, a frame on top, cross braces), the pipe down to
## the terrace and over to the stair room, a batten lamp on the front corner post, the overflow's stain under it.
static func _tanks(m: KitMesh, at: Vector2, along: Vector2, inward: Vector2, y0: float, lod: int, to_mumty: float, out: Dictionary) -> void:
	var poly := Geom.rect(at, along, 1.9, 0.85)
	# the corner toward the spires (the lamp's post) and the back one toward the stair room (the pipe's)
	var front := poly[0]
	var rear := poly[0]
	for q in poly:
		if (q - at).dot(inward) + 0.1 * (q - at).dot(along) < (front - at).dot(inward) + 0.1 * (front - at).dot(along):
			front = q
		if (q - at).dot(inward) - 0.1 * (q - at).dot(along) > (rear - at).dot(inward) - 0.1 * (rear - at).dot(along):
			rear = q
	(out.keep_out as Array).append([at, 2.9])
	var segs := Parts.seg(lod, 16)
	if lod == 0:
		for q in poly:
			var leg := q + (at - q).normalized() * 0.1
			m.box(Vector3(leg.x, y0 + STAND_H * 0.5, leg.y), Vector3(0.06, STAND_H, 0.06), STEEL, 0.0, false, false)
		m.prism(poly, y0 + STAND_H - 0.06, y0 + STAND_H, STEEL, STEEL.lightened(0.05), false)
		# cross braces on the two long faces
		for k: int in [0, 2]:
			var a := poly[k] + (at - poly[k]).normalized() * 0.1
			var b := poly[(k + 1) % 4] + (at - poly[(k + 1) % 4]).normalized() * 0.1
			m.rod(Vector3(a.x, y0 + 0.15, a.y), Vector3(b.x, y0 + STAND_H - 0.1, b.y), 0.02, 4, STEEL)
			m.rod(Vector3(b.x, y0 + 0.15, b.y), Vector3(a.x, y0 + STAND_H - 0.1, a.y), 0.02, 4, STEEL)
		# the pipe: down the back leg and along the terrace to the stair room (13 m to its -along)
		# (lying on the terrace: its centre a radius up)
		var p0 := rear + (at - rear).normalized() * 0.25
		m.rod(Vector3(p0.x, y0 + STAND_H, p0.y), Vector3(p0.x, y0 + 0.035, p0.y), 0.035, 6, PVC)
		if to_mumty > 0.0:
			var p1 := p0 - along * (to_mumty + (p0 - at).dot(along))
			m.rod(Vector3(p0.x, y0 + 0.035, p0.y), Vector3(p1.x, y0 + 0.035, p1.y), 0.035, 6, PVC)
	else:
		m.prism(poly, y0, y0 + STAND_H, STEEL.darkened(0.2), STEEL, false)
	for s: float in [-0.95, 0.95]:
		var p := at + along * s
		var c3 := Vector3(p.x, y0 + STAND_H, p.y)
		m.cyl(c3, 0.62, 1.05, segs, TANK, 1.0, false)
		# the domed lid and its cap
		m.lathe(PackedVector2Array([Vector2(0.62, 1.05), Vector2(0.45, 1.22), Vector2(0.18, 1.28), Vector2(0.18, 1.34), Vector2(0.0, 1.34)]), segs, c3, TANK.lightened(0.06))
		if lod == 0:
			# the moulded ribs of the tank
			for y: float in [0.3, 0.65]:
				m.cyl(c3 + Vector3(0, y, 0), 0.635, 0.06, segs, TANK.lightened(0.1), 1.0, false)
	if lod >= 2:
		return
	# the overflow's algae, on the side away from the stair room
	var st := at + along * 0.9 - inward * 0.2
	Geom.up_blob(m, st, 1.3, 0.9, y0 + L_STAIN, ALGAE, TERRACE, at.y * 0.21, 12 if lod == 0 else 8, atan2(-along.y, along.x))
	if lod != 0:
		return
	# the batten lamp on the front corner post (toward the spires), lighting the terrace before the stand
	var keep := m.part
	var post := front + (at - front).normalized() * 0.1
	var lens := Vector3(post.x, y0 + 2.1, post.y) - Vector3(inward.x, 0.0, inward.y) * 0.08
	m.box(Vector3(post.x, y0 + (STAND_H + 2.2) * 0.5, post.y), Vector3(0.05, 2.2 - STAND_H, 0.05), STEEL, 0.0, false, false)
	m.use("roof_lamp")
	m.box(lens + Vector3(inward.x, 0.0, inward.y) * 0.04, Vector3(0.6, 0.07, 0.07), BODY, atan2(-along.y, along.x), true, false)
	m.use("roof_lamp", "glow")
	m.push(Transform3D(Basis(Vector3.UP, atan2(inward.x, inward.y)), lens))
	m.quad(Vector3(0.28, -0.03, 0.0), Vector3(-0.28, -0.03, 0.0), Vector3(-0.28, 0.03, 0.0), Vector3(0.28, 0.03, 0.0), LENS)
	m.pop()
	var aim := (Vector3(-inward.x, 0.0, -inward.y) * 0.6 + Vector3.DOWN * 0.8).normalized()
	FloodLight.note_fitting(m, lens, aim, 0, 0.3, 0.6)
	var foot := post - inward * 2.6
	(out.lamps as Array).append({"p": lens - Vector3(inward.x, 0.0, inward.y) * 0.06, "at": Vector3(foot.x, y0, foot.y), "range": LAMP_RANGE, "angle": LAMP_ANGLE, "energy": LAMP_E * 0.8})
	m.use(keep)


## The spires' floods: one before each spire (toward the entrance) and one behind each tall one, on the terrace 1.3 m
## off its plinth, aimed at a third of its height; the face each one washes noted for the probe. The second flood of a
## spire throws no spill of its own (flood_light.gd: one spill a group).
## (P2-661, P2-655's spire view: the faces away from the floods dark, the tops at 0.09) Every side of a spire that has
## room on the terrace gets its block, the sides along the entrance too, and each block a second housing: a narrow spot
## aimed high (TOP_AT of the spire's height) whose throw carries its light to the top (dated night photos: the
## shikharas lit to the kalash from every side).
const TOP_AT := 0.78
## (P2-675: a 24 degree spot's sharp rim drew an egg-shaped bright patch on the small spire) a wider, softer cone
const TOP_EDGE_DEG := 36.0
const TOP_THROW := 0.6
## (P2-675) the closest a spire's flood stands to its plinth (m, the block's half and a hand)
const PLINTH_GAP := 0.45
## (P2-675) a flood on the plinth grazes its face (about a sixth of the light a flood 1.3 m out puts on it): its throw
const PLINTH_THROW := 2.5


static func _floods(m: KitMesh, ring: PackedVector2Array, y0: float, spires: Array, inward: Vector2, along: Vector2, lod: int, out: Dictionary) -> void:
	# (each flood stands before a face of its own spire's plinth, so the plinths keep out by their inscribed circle;
	# the stair room and the tanks keep theirs)
	var discs := (out.keep_out as Array).duplicate()
	for sp: Dictionary in spires:
		discs.append([sp.c, float(sp.w) * 0.62 + 0.2])
	for sp: Dictionary in spires:
		var hw := float(sp.w) * 0.62
		var dirs: Array = [-inward]
		if float(sp.h) > 12.0:
			dirs.append(inward)
		dirs.append_array([along, -along])
		var first := true
		# (P2-675: the spires' sides toward the parapet and toward each other had no flood, so the stand's view saw a dark
		# face) all four sides; a side with no room 1.3 m out takes its flood closer, down to PLINTH_GAP off the plinth
		if float(sp.h) <= 12.0:
			dirs.append(inward)
		for dir: Vector2 in dirs:
			var f := Vector2.INF
			for off: float in [1.3, 0.9, PLINTH_GAP]:
				var q: Vector2 = (sp.c as Vector2) + dir * (hw + off)
				if Geom.fits(ring, discs, q, 0.35, 0.25 if off < 1.3 else 1.0):
					f = q
					break
			# (none: the housing on the spire's own plinth, at its outer edge, its light grazing up the face, PLINTH_THROW)
			var on_plinth := f == Vector2.INF
			if on_plinth:
				f = (sp.c as Vector2) + dir * (hw - 0.3)
			else:
				(out.keep_out as Array).append([f, 0.7])
				discs.append([f, 0.7])
			if lod != 0:
				continue
			var foot := Vector3(f.x, y0 + (1.05 - 0.28 if on_plinth else 0.0), f.y)
			var target := Vector3(sp.c.x, y0 + 1.05 + float(sp.h) * 0.3, sp.c.y)
			_flood(m, foot, target, 0.0 if on_plinth else (0.6 if first else 0.0), PLINTH_THROW if on_plinth else 1.0, 0.0, not on_plinth)
			# the spot for the top, on the same block beside the flood: its throw (strength) the light the near flood
			# gives at its face carried to the top's distance (lib_surface: 36 / (36 + d^2))
			var side := Vector3(dir.y, 0.0, -dir.x) * 0.2
			var top := Vector3(sp.c.x, y0 + 1.05 + float(sp.h) * TOP_AT, sp.c.y)
			var dn := foot.distance_squared_to(target)
			var dt := foot.distance_squared_to(top)
			_flood(m, foot + side, top, 0.0, TOP_THROW * (36.0 + dt) / (36.0 + dn), TOP_EDGE_DEG, false)
			first = false
			var perp := Vector2(-dir.y, dir.x)
			var fa: Vector2 = (sp.c as Vector2) + dir * hw - perp * hw
			var fb: Vector2 = (sp.c as Vector2) + dir * hw + perp * hw
			FloodLight.note_face(m, Vector3(fa.x, y0, fa.y), Vector3(fb.x, y0, fb.y))


## A flood on the terrace: a low concrete block with one housing turned up at `target`, its lens in the glow material,
## its glare and spill noted (flood_light.gd; the fort's wall flood, red_fort_ground.gd wall_flood, with a spill share).
static func _flood(m: KitMesh, foot: Vector3, target: Vector3, spill: float, throw := 1.0, edge_deg := 0.0, block := true) -> void:
	var keep := m.part
	var mat := m.mat
	m.use(keep, "matte")
	if block:
		m.box(foot + Vector3(0, 0.1, 0), Vector3(0.6, 0.32, 0.6), BLOCK, 0.0, false, false)
	m.use(keep, "metal")
	var aim := (target - (foot + Vector3(0, 0.4, 0))).normalized()
	m.push(Transform3D(Basis.looking_at(aim, Vector3.UP), foot + Vector3(0, 0.4, 0)))
	m.box(Vector3(0, 0, 0.05), Vector3(0.46, 0.32, 0.2), HOUSING, 0.0, false, false)
	m.use(keep, "glow")
	m.quad(Vector3(0.19, -0.12, -0.055), Vector3(-0.19, -0.12, -0.055), Vector3(-0.19, 0.12, -0.055), Vector3(0.19, 0.12, -0.055), LENS)
	FloodLight.note_fitting(m, m.xf * Vector3(0, 0, -0.055), (m.xf.basis * Vector3(0, 0, -1)).normalized(), 0, Vector2(target.x - foot.x, target.z - foot.z).length(), spill, 1.0, throw, edge_deg)
	m.pop()
	m.use(keep, mat)
