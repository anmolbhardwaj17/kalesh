## The species crown builds of the streamed trees (P2-436, the look judge PD-01 2026-11-25: "crowns are flat leaf cards in
## one umbrella layer, sky through the gaps, one green, flat on top, not the feathery neem of owner photo 06"). Beside
## plant_meshes.gd's broad crown (peepal, jamun, gulmohar and the rest), two more builds on the same vertex layout and the
## same three levels of detail, so foliage.gdshader draws them unchanged:
## - `neem()`: a short trunk forking at 2.4 m into three leaders, a round topped crown of 25 leaf masses in layers (a
##   drooping skirt, a middle tier, an upper tier, a crown top and a dark core so no sky shows through), every card a
##   spray of pinnate neem leaves (atlas cells 4 and 5);
## - `arjun()`: a buttressed pale trunk to 5 m with a leader on to 9.5 m, branches rising and drooping at the tips, the
##   crown in four shelves of flat sprays with hanging edges (Terminalia arjuna on Delhi avenues), atlas cells 6 and 7.
## Every leaf mass has one draw (CUSTOM0.b) shared by its cards: foliage.gdshader moves whole masses per instance form
## (INSTANCE_CUSTOM.w, the planting's t[7]), so two trees of one species never show the same crown.
## `paint_cells()` paints the four new cells into the right half of the leaf atlas (plant_meshes.gd leaf_image).
extends RefCounted

const Meshes := preload("res://world/vegetation/plant_meshes.gd")

## The crown builds by id (the species table's `build`, tools/vegetation/model.ts): 0 broad, 1 neem, 2 arjun.
const BUILDS := ["broad", "neem", "arjun"]
## The trunk's foot under the planted ground (m): it hides a small slope; the asset intake wants the pivot within about
## 0.25 m of the base.
const FOOT := -0.22


static func build_of(name: String) -> int:
	return maxi(BUILDS.find(name), 0)


## The tree mesh of a build (0 broad, plant_meshes.gd tree()); `shadow` its shadow stand-in.
static func tree(build: int, material: Material, shadow := false) -> ArrayMesh:
	if build == 1:
		return neem(material, shadow)
	if build == 2:
		return arjun(material, shadow)
	return Meshes.tree(material, shadow)


static func _sway(y: float) -> float:
	return clampf(y / Meshes.HEIGHT, 0.0, 1.0)


## One leaf mass: `near` cards round its middle `m` (radius `mr`), `mid` bigger ones for the middle level. `droop` tilts
## the outer cards down and out (hanging sprays), `shelf` lays them flat (arjun's tiers). Cells `c0` and `c0 + 1`.
static func _mass(b: Meshes.Build, r: RandomNumberGenerator, m: Vector3, mr: float, near: int, mid: int, size: float, tone: float, ao: float, c0: int, droop: float, shelf: float) -> void:
	var draw := r.randf()
	var out := Vector3(m.x, 0.0, m.z)
	out = out.normalized() if out.length() > 0.2 else Vector3(r.randf_range(-1, 1), 0.0, r.randf_range(-1, 1)).normalized()
	for q in near:
		var off := Vector3(r.randf_range(-1, 1), r.randf_range(-0.7, 0.8), r.randf_range(-1, 1)) * mr * 0.65
		var p := m + off
		var nrm := ((p - m).normalized() * 0.5 + out * 0.5 + Vector3(r.randf_range(-0.4, 0.4), r.randf_range(-0.3, 0.6), r.randf_range(-0.4, 0.4))).normalized()
		nrm = (nrm + Vector3.DOWN * droop * maxf(0.0, off.dot(out)) / mr).normalized()
		nrm = nrm.lerp(Vector3.UP, shelf * r.randf_range(0.6, 1.0)).normalized()
		# under side of a mass darker, its sun top lighter: each layer reads as its own lit mass
		var top := clampf((p.y - m.y) / mr * 0.5 + 0.5, 0.0, 1.0)
		var t := tone * r.randf_range(0.9, 1.06) * lerpf(0.9, 1.08, top)
		var a := ao * lerpf(0.72, 1.0, top)
		Meshes._card(b, p, nrm, size * r.randf_range(0.85, 1.12), c0 + (q % 2), [0], t, a, draw, _sway(p.y), m, Vector3(mr, mr * 0.8, mr), r.randf() * TAU)
	for q in mid:
		var p := m + Vector3(r.randf_range(-0.4, 0.4), r.randf_range(-0.2, 0.3), r.randf_range(-0.4, 0.4)) * mr
		var nrm := (out * 0.6 + Vector3(r.randf_range(-0.8, 0.8), r.randf_range(-0.2, 0.7), r.randf_range(-0.8, 0.8)) * 0.4).normalized()
		nrm = nrm.lerp(Vector3.UP, shelf * 0.8).normalized()
		Meshes._card(b, p, nrm, size * 1.55, c0 + ((q + 1) % 2), [1], tone, ao * 0.92, draw, _sway(p.y), m, Vector3(mr, mr * 0.8, mr), r.randf() * TAU)


## The far impostor: two crossed vertical cards through the crown and one flat over it (cells c0, c0 + 1), 6 triangles
## with the 3 sided trunk's 6 under the tree budget's 12.
static func _impostor(b: Meshes.Build, c: Vector3, rx: float, c0: int) -> void:
	for k in 2:
		var a := PI * float(k) / 2.0 + 0.3
		Meshes._card(b, c, Vector3(cos(a), 0, sin(a)), rx * 1.02, c0 + k % 2, [2], 0.95, 0.8, 0.5, _sway(c.y), c, Vector3(rx, rx * 0.75, rx), 0.0)
	Meshes._card(b, c + Vector3(0, 1.4, 0), Vector3.UP, rx * 0.92, c0 + 1, [2], 1.0, 0.95, 0.5, _sway(c.y + 1.4), c, Vector3(rx, rx * 0.75, rx), 0.4)


## A ring of `n` masses at height `y`, `rad` from the trunk, starting at angle `a0`.
static func _ring(b: Meshes.Build, r: RandomNumberGenerator, n: int, y: float, rad: float, a0: float, mr: float, near: int, mid: int, size: float, tone: float, ao: float, c0: int, droop: float, shelf: float) -> void:
	for k in n:
		var a := a0 + TAU * (float(k) + r.randf_range(-0.22, 0.22)) / float(n)
		var rr := rad * r.randf_range(0.88, 1.08)
		var m := Vector3(cos(a) * rr, y + r.randf_range(-0.35, 0.35), sin(a) * rr)
		_mass(b, r, m, mr * r.randf_range(0.9, 1.1), near, mid, size, tone * r.randf_range(0.94, 1.05), ao, c0, droop, shelf)


## The neem (Azadirachta indica), 12 m at scale 1: a short dark trunk forking low into three leaders, a dense round crown
## of feathery pinnate sprays in layers, the lowest drooping (owner photo 06, Netaji Subhash Marg, 2025-10).
static func neem(material: Material, shadow := false, level := -1) -> ArrayMesh:
	var b := Meshes.Build.new()
	var r := Meshes._rng(61)
	var fork := Vector3(0.12, 2.4, 0.04)
	# (P2-436 close range) a root flare at the foot, so the trunk stands in the ground instead of a cut post, and 12
	# sides near (8 drew a polygon outline at 2 m)
	Meshes._tube(b, Vector3(0, FOOT, 0), Vector3(0.01, 0.35, 0.0), 0.44, 0.3, 12, [0], 0.0, 0.0, 0.0, 0.0)
	Meshes._tube(b, Vector3(0.01, 0.3, 0.0), fork, 0.3, 0.23, 12, [0], 0.0, _sway(fork.y), 0.0, 0.3)
	# the crotch: the trunk runs on 0.5 m into the leaders, narrowing, so the fork has no open ring at 2.4 m
	Meshes._tube(b, fork, fork + Vector3(0.02, 0.5, 0.0), 0.23, 0.12, 8, [0], _sway(fork.y), _sway(fork.y + 0.5), 0.3, 0.32)
	Meshes._tube(b, Vector3(0, FOOT, 0), fork + Vector3(0, 0.8, 0), 0.3, 0.2, 5, [1], 0.0, _sway(fork.y), 0.0, 0.3)
	Meshes._tube(b, Vector3(0, FOOT, 0), Vector3(0.1, 5.0, 0.05), 0.3, 0.14, 3, [2], 0.0, _sway(5.0), 0.0, 0.6)
	# three leaders out of the fork, each on to two branches into the middle and upper tiers
	for k in 3:
		var a := TAU * (float(k) + r.randf_range(-0.12, 0.12)) / 3.0 + 0.4
		var mid := Vector3(cos(a) * 1.5, r.randf_range(5.6, 6.4), sin(a) * 1.5)
		Meshes._tube(b, fork, mid, 0.2, 0.12, 6, [0, 1], _sway(fork.y), _sway(mid.y), 0.3, 0.8)
		for q in 2:
			var a2 := a + (q - 0.5) * 0.9 + r.randf_range(-0.2, 0.2)
			var tip := Vector3(cos(a2) * r.randf_range(2.2, 2.9), r.randf_range(7.6, 9.4), sin(a2) * r.randf_range(2.2, 2.9))
			Meshes._tube(b, mid, tip, 0.11, 0.05, 5, [0], _sway(mid.y), _sway(tip.y), 0.8, 1.0)
	# the masses: a drooping skirt, a middle and an upper tier, the crown top and a dark core (P2-436 cost round: 3 near
	# cards a mass, 18 percent larger, were 6, and 1 mid card (the shadow's), 1.55 times, were 2 at 1.4; the skirt and top rings keep their old
	# size, so the crown's extent stays inside the broad crown's (test_vegetation): the vegetation
	# layer cost 3.5 to 3.7 ms at the golden views)
	_ring(b, r, 10, 5.6, 3.4, 0.2, 1.5, 3, 1, 1.0, 0.86, 0.84, 4, 0.6, 0.0)
	_ring(b, r, 10, 7.0, 3.6, 0.5, 1.6, 3, 1, 1.18, 0.92, 0.9, 4, 0.3, 0.0)
	_ring(b, r, 9, 8.5, 3.1, 0.1, 1.5, 3, 1, 1.18, 0.98, 0.95, 4, 0.1, 0.0)
	_ring(b, r, 7, 9.8, 2.2, 0.7, 1.4, 3, 1, 1.0, 1.03, 1.0, 4, 0.0, 0.0)
	_ring(b, r, 3, 10.8, 0.8, 0.3, 1.3, 3, 1, 0.95, 1.06, 1.0, 4, 0.0, 0.0)
	_ring(b, r, 6, 7.8, 1.5, 0.4, 1.6, 2, 1, 1.3, 0.82, 0.55, 4, 0.0, 0.0)
	_deadwood(b, r, 3, 2.6, 3.5, 9.0, 10.9)
	_impostor(b, Vector3(0, 8.2, 0), 4.4, 4)
	return b.mesh(material, shadow, level, level < 0)


## The arjun (Terminalia arjuna), 12 m at scale 1 (the species stretches it to 15 to 20 m): a buttressed pale trunk to
## 5.2 m and a leader on to 9.5 m, five branches rising then drooping at the tips, the crown in four shelves.
static func arjun(material: Material, shadow := false, level := -1) -> ArrayMesh:
	var b := Meshes.Build.new()
	var r := Meshes._rng(67)
	Meshes._tube(b, Vector3(0, FOOT, 0), Vector3(0.02, 0.7, 0.0), 0.55, 0.34, 12, [0, 1], 0.0, 0.0, 0.0, 0.0)
	var top := Vector3(0.18, 5.2, 0.06)
	Meshes._tube(b, Vector3(0.02, 0.6, 0.0), top, 0.34, 0.24, 12, [0], 0.0, _sway(top.y), 0.0, 0.35)
	Meshes._tube(b, Vector3(0.02, 0.6, 0.0), top + Vector3(0, 1.0, 0), 0.34, 0.22, 5, [1], 0.0, _sway(top.y), 0.0, 0.35)
	Meshes._tube(b, Vector3(0, FOOT, 0), Vector3(0.15, 6.5, 0.05), 0.4, 0.15, 3, [2], 0.0, _sway(6.5), 0.0, 0.6)
	var lead := Vector3(0.3, 9.5, 0.1)
	Meshes._tube(b, top, lead, 0.22, 0.09, 6, [0, 1], _sway(top.y), _sway(lead.y), 0.35, 0.9)
	for k in 5:
		var a := TAU * (float(k) + r.randf_range(-0.15, 0.15)) / 5.0
		var foot := Vector3(0.15, r.randf_range(4.2, 5.2), 0.05)
		var bend := Vector3(cos(a) * r.randf_range(2.5, 3.1), r.randf_range(7.0, 7.9), sin(a) * r.randf_range(2.5, 3.1))
		var tip := Vector3(cos(a) * r.randf_range(3.5, 3.9), bend.y - r.randf_range(0.5, 0.9), sin(a) * r.randf_range(3.5, 3.9))
		Meshes._tube(b, foot, bend, 0.15, 0.08, 6, [0, 1] if k % 2 == 0 else [0], _sway(foot.y), _sway(bend.y), 0.45, 0.9)
		Meshes._tube(b, bend, tip, 0.08, 0.04, 4, [0], _sway(bend.y), _sway(tip.y), 0.9, 1.0)
	for k in 3:
		var a := TAU * (float(k) + 0.5) / 3.0
		var tip := Vector3(cos(a) * 2.0, 9.6, sin(a) * 2.0)
		Meshes._tube(b, lead + Vector3(0, -1.6, 0), tip, 0.09, 0.04, 4, [0], _sway(lead.y - 1.6), _sway(tip.y), 0.8, 1.0)
	# (P2-436 round 2, critic 6.13: "a few thin leaf clusters with big sky gaps") two mass layers. The inner one: big,
	# darker masses close round the leader and the branch bends, so no sky shows through the crown from the side or
	# from under it. The outer one: the arjun's shelves of flat sprays, hanging at their edges, four smaller cards a
	# mass, so the edge feathers instead of ending in a few torn blobs
	_ring(b, r, 8, 7.2, 1.9, 0.3, 1.5, 3, 1, 1.45, 0.8, 0.6, 6, 0.2, 0.1)
	_ring(b, r, 7, 8.8, 1.7, 0.9, 1.4, 3, 1, 1.4, 0.84, 0.66, 6, 0.1, 0.1)
	_ring(b, r, 4, 10.0, 1.0, 0.5, 1.3, 2, 1, 1.3, 0.9, 0.72, 6, 0.0, 0.1)
	_ring(b, r, 11, 6.4, 3.4, 0.0, 1.3, 4, 1, 1.0, 0.9, 0.84, 6, 0.75, 0.4)
	_ring(b, r, 10, 7.8, 3.1, 0.5, 1.3, 4, 1, 1.0, 0.96, 0.9, 6, 0.45, 0.4)
	_ring(b, r, 8, 9.2, 2.5, 0.2, 1.25, 4, 1, 0.98, 1.0, 0.95, 6, 0.25, 0.35)
	_ring(b, r, 6, 10.4, 1.6, 0.8, 1.15, 3, 1, 0.95, 1.03, 1.0, 6, 0.0, 0.3)
	_ring(b, r, 3, 11.2, 0.6, 0.3, 1.05, 3, 1, 0.92, 1.05, 1.0, 6, 0.0, 0.2)
	_deadwood(b, r, 2, 2.8, 3.6, 9.4, 11.0)
	# (P2-436 round 2, critic: "the foot is bare paving or sand with no tree pit") a lime-washed brick ring round the foot
	# with soil and fallen leaves in it, as round the avenue trees of Delhi's footpaths
	_pit(b, 0.72, 0.82)
	_impostor(b, Vector3(0, 8.4, 0), 4.0, 6)
	return b.mesh(material, shadow, level, level < 0)


## (P2-436 round 2, critic: "the photo has dead twigs, bare branch ends") `n` dead twigs out of the crown's upper
## half, bare and thin, from radius `r0` at `y0` out to `r1` at `y1` (inside the crown's extent).
static func _deadwood(b: Meshes.Build, r: RandomNumberGenerator, n: int, r0: float, r1: float, y0: float, y1: float) -> void:
	for k in n:
		var a := TAU * (float(k) + r.randf_range(-0.2, 0.2)) / float(n) + 1.1
		var foot := Vector3(cos(a) * r0 * 0.7, y0 - 0.6, sin(a) * r0 * 0.7)
		var mid := Vector3(cos(a + 0.15) * r0, y0 + r.randf_range(0.0, 0.4), sin(a + 0.15) * r0)
		var tip := Vector3(cos(a + 0.25) * r1, y1 + r.randf_range(-0.3, 0.1), sin(a + 0.25) * r1)
		Meshes._tube(b, foot, mid, 0.05, 0.032, 4, [0, 1], _sway(foot.y), _sway(mid.y), 1.0, 1.0)
		Meshes._tube(b, mid, tip, 0.032, 0.01, 4, [0], _sway(mid.y), _sway(tip.y), 1.0, 1.0)
		# a forked end
		var side := tip + Vector3(cos(a + 1.2) * 0.5, -0.25, sin(a + 1.2) * 0.5)
		Meshes._tube(b, mid.lerp(tip, 0.6), side, 0.016, 0.006, 3, [0], _sway(mid.y), _sway(side.y), 1.0, 1.0)


## (P2-436 round 2) A tree pit at the foot: a ring kerb (inner radius `ri`, outer `ro`, at tree scale 1) standing 16 cm
## out of the paving and 12 cm into it (the planted height is a few cm off the drawn ground), and the soil in it a
## little under the kerb's top, falling from the trunk. Part 4 (foliage.gdshader: CUSTOM0.r 0 the kerb, 1 the soil);
## the shader keeps its heights in metres on a scaled tree. One ring in the near and mid levels (the per tree pick
## draws both levels' sets near, so a second ring would fight the first).
static func _pit(b: Meshes.Build, ri: float, ro: float) -> void:
	var sides := 24
	# the kerb's profile (radius, height, normal): out of the paving, a rounded lip, the top, the inner face to the soil
	var prof := [[ro, -0.12, Vector2(1, 0)], [ro, 0.125, Vector2(1, 0.2)], [ro - 0.025, 0.16, Vector2(0.4, 1)], [ri + 0.025, 0.16, Vector2(-0.4, 1)], [ri, 0.125, Vector2(-1, 0.2)], [ri, 0.03, Vector2(-1, 0)]]
	for k in sides:
		var a0 := TAU * float(k) / float(sides)
		var a1 := TAU * float(k + 1) / float(sides)
		for q in prof.size() - 1:
			var ids := []
			for c: Array in [[a0, q], [a1, q], [a1, q + 1], [a0, q + 1]]:
				var ang: float = c[0]
				var pr: Array = prof[c[1]]
				var d := Vector3(cos(ang), 0.0, sin(ang))
				var nv: Vector2 = pr[2]
				var nrm := (d * nv.x + Vector3.UP * nv.y).normalized()
				ids.append(b.vert(d * float(pr[0]) + Vector3(0, float(pr[1]), 0), nrm, Vector2(ang, float(pr[1])), 4.0, 0.0, Color(0.0, 0.92 if q < 2 else 1.0, 0.5, 0.0)))
			b.quad(ids[0], ids[3], ids[2], ids[1], [0, 1])
	# the soil: from inside the trunk (0.3) down to the kerb's inner face, a few cm under its top
	var rings := [[0.3, 0.105], [0.5, 0.09], [ri + 0.005, 0.075]]
	for k in sides:
		var a0 := TAU * float(k) / float(sides)
		var a1 := TAU * float(k + 1) / float(sides)
		for q in rings.size() - 1:
			var ids := []
			for c: Array in [[a0, q], [a1, q], [a1, q + 1], [a0, q + 1]]:
				var ang: float = c[0]
				var rr: Array = rings[c[1]]
				var d := Vector3(cos(ang), 0.0, sin(ang))
				ids.append(b.vert(d * float(rr[0]) + Vector3(0, float(rr[1]), 0), (Vector3.UP + d * 0.08).normalized(), Vector2(ang, float(rr[0])), 4.0, 0.0, Color(1.0, 0.85, 0.5, 0.0)))
			# (outward, against the kerb's inward top: the other order faces up)
			b.quad(ids[0], ids[1], ids[2], ids[3], [0, 1])


## Paints atlas cells 4 to 7 into the right half of the leaf atlas `img` (1024 x 512: cells of 256 px, four columns and
## two rows; cells 4 and 5 neem, 6 and 7 arjun). Grey tone in rgb, alpha the leaves, as plant_meshes.gd's cells.
static func paint_cells(img: Image) -> Image:
	var w := img.get_width()
	var h := img.get_height()
	var data := img.get_data()
	var r := Meshes._rng(71)
	var cell := w / 4
	for c in range(4, 8):
		var ox := (c % 2) * cell + w / 2
		var oy := ((c % 4) / 2) * cell
		if c < 6:
			_neem_cell(data, w, h, ox, oy, cell, r)
		else:
			_arjun_cell(data, w, h, ox, oy, cell, r)
	return Image.create_from_data(w, h, false, Image.FORMAT_RGBA8, data)


## (P2-436) The owner's neem leaf cards (asset tex_leaf_card_neem: sprays in their own colours on black) into cells 4
## and 5 in place of the painted sprays: alpha keyed off the black, rgb the grey tone the shader tints (the leaf's
## luminance over a mid neem green's), the sheet shrunk into the cell with a 12 px margin; cell 5 mirrored and turned
## a quarter, so the two cells differ.
static func owner_cells(img: Image, src: Image) -> Image:
	var sheet := src.duplicate() as Image
	sheet.convert(Image.FORMAT_RGBA8)
	sheet.resize(232, 232, Image.INTERPOLATE_LANCZOS)
	var w := img.get_width()
	var cell := w / 4
	for c: int in [4, 5]:
		var s2 := sheet.duplicate() as Image
		if c == 5:
			s2.flip_x()
			s2.rotate_90(CLOCKWISE)
		var ox := (c % 2) * cell + w / 2 + 12
		var oy := 12
		for y in 232:
			for x in 232:
				var p := s2.get_pixel(x, y)
				var hi := maxf(p.r, maxf(p.g, p.b))
				var al := clampf((hi - 0.05) / 0.1, 0.0, 1.0)
				var tone := clampf(p.get_luminance() / 0.36 * 0.82, 0.35, 1.05)
				img.set_pixel(ox + x, oy + y, Color(tone, tone, tone, al))
	return img


## Neem sprays: twig tips round the cell, from each a fan of pinnate leaves (a curved rachis with 9 to 13 pairs of narrow
## sickle leaflets), drooping; a dense middle so the far mips keep their cover.
static func _neem_cell(data: PackedByteArray, w: int, h: int, ox: int, oy: int, cell: int, r: RandomNumberGenerator) -> void:
	var mid := Vector2(ox + cell * 0.5, oy + cell * 0.5)
	var sc := float(cell) / 256.0
	for s in 9:
		var tip := mid + Vector2.from_angle(r.randf() * TAU) * sqrt(r.randf()) * 48.0 * sc
		var base := r.randf() * TAU
		var leaves := r.randi_range(9, 13)
		for k in leaves:
			var ang := base + (float(k) / float(leaves) - 0.5) * 3.6 + r.randf_range(-0.15, 0.15)
			var len := r.randf_range(52.0, 68.0) * sc
			var curl := r.randf_range(-0.5, 0.5) / len
			var tone := r.randf_range(0.62, 1.0)
			var pairs := r.randi_range(8, 11)
			var p := tip
			var dir := Vector2.from_angle(ang)
			var step := len / float(pairs)
			for q in pairs:
				p += dir * step
				dir = dir.rotated(curl * step)
				var lf := r.randf_range(5.6, 7.2) * sc * (1.0 - 0.3 * float(q) / float(pairs))
				for side: float in [-1.0, 1.0]:
					var la := dir.angle() + side * r.randf_range(0.75, 1.05) + side * 0.15
					var c := p + Vector2.from_angle(la) * lf * 0.9
					_leaflet(data, w, h, c, la, lf, lf * 0.3, side * 0.25, tone * r.randf_range(0.9, 1.08), ox, oy, cell)
			# the terminal leaflet
			_leaflet(data, w, h, p + dir * 5.0 * sc, dir.angle(), 5.8 * sc, 1.7 * sc, 0.0, tone, ox, oy, cell)


## Arjun sprays: twigs with oblong leaves in near opposite pairs, the leaves big and simple.
static func _arjun_cell(data: PackedByteArray, w: int, h: int, ox: int, oy: int, cell: int, r: RandomNumberGenerator) -> void:
	var mid := Vector2(ox + cell * 0.5, oy + cell * 0.5)
	var sc := float(cell) / 256.0
	# (P2-436 round 2, critic: "leaves read as torn paper blobs") more sprays of smaller leaves (14 to 17 cm on a 2 m
	# card), so a card reads as many twigs of leaves, its edge broken by leaf tips
	for s in 24:
		var p := mid + Vector2.from_angle(r.randf() * TAU) * sqrt(r.randf()) * 48.0 * sc
		# most sprays reach out from the middle, every third crosses it (no hole in the card's middle)
		var dir := (p - mid).normalized() if p.distance_to(mid) > 4.0 and s % 3 != 0 else Vector2.from_angle(r.randf() * TAU)
		dir = dir.rotated(r.randf_range(-0.8, 0.8))
		var curl := r.randf_range(-0.012, 0.012)
		var tone := r.randf_range(0.62, 1.0)
		for q in r.randi_range(6, 8):
			p += dir * r.randf_range(5.5, 7.0) * sc
			dir = dir.rotated(curl * 10.0)
			var lf := r.randf_range(8.0, 10.5) * sc
			for side: float in [-1.0, 1.0]:
				var la := dir.angle() + side * r.randf_range(0.55, 0.95)
				_leaflet(data, w, h, p + Vector2.from_angle(la) * lf * 0.95, la, lf, lf * r.randf_range(0.34, 0.42), side * 0.08, tone * r.randf_range(0.88, 1.08), ox, oy, cell)
		_leaflet(data, w, h, p + dir * 9.0 * sc, dir.angle(), 9.0 * sc, 3.4 * sc, 0.0, tone, ox, oy, cell)


## One leaf from its middle `c` along angle `ang`: half length `ll`, half width `lw`, bent by `bend` (a sickle leaflet),
## its box tight round the turned leaf (the cells hold thousands). The midrib lighter, the edge darker; kept 6 px inside
## the cell so no mip pulls a neighbour in.
static func _leaflet(data: PackedByteArray, w: int, h: int, c: Vector2, ang: float, ll: float, lw: float, bend: float, tone: float, ox: int, oy: int, cell: int) -> void:
	var ca := cos(ang)
	var sa := sin(ang)
	var ex := absf(ca) * ll + absf(sa) * (lw + absf(bend) * ll) + 1.0
	var ey := absf(sa) * ll + absf(ca) * (lw + absf(bend) * ll) + 1.0
	var x0 := maxi(int(c.x - ex), ox + 6)
	var x1 := mini(int(c.x + ex) + 1, ox + cell - 6)
	var y0 := maxi(int(c.y - ey), oy + 6)
	var y1 := mini(int(c.y + ey) + 1, oy + cell - 6)
	for py in range(y0, y1):
		for px in range(x0, x1):
			var dx := float(px) - c.x
			var dy := float(py) - c.y
			var u := dx * ca + dy * sa
			var t := (u / ll) * 0.5 + 0.5
			if t < 0.0 or t > 1.0:
				continue
			var v := -dx * sa + dy * ca - bend * ll * (t * 2.0 - 1.0) * (t * 2.0 - 1.0)
			var half := lw * sin(t * PI) * (1.0 - 0.2 * t)
			if absf(v) > half:
				continue
			var edge := clampf((half - absf(v)) / 0.9, 0.0, 1.0)
			# a soft round edge to the spray: nothing cut square at the card's border
			var rc := Vector2(float(px - ox) - cell * 0.5, float(py - oy) - cell * 0.5).length() / (cell * 0.5)
			edge *= clampf((0.97 - rc) / 0.12, 0.0, 1.0)
			var shade := tone * (0.8 + 0.2 * edge + (0.1 if absf(v) < 0.5 else 0.0))
			var i := (py * w + px) * 4
			var g := int(clampf(shade, 0.0, 1.0) * 255.0)
			data[i] = g
			data[i + 1] = g
			data[i + 2] = g
			data[i + 3] = maxi(data[i + 3], int(edge * 255.0))
