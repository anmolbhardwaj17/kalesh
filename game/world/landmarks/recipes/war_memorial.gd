## The National War Memorial in the C-Hexagon east of the canopy (P2-021, layout study mismatch 5): four concentric
## rings round a granite obelisk with the eternal flame at its foot (Amar Jawan Jyoti, merged here in 2022). Radii are
## read from the OSM rings of the memorial (graph_repaired 2026-11-15, centred on the placement): a lawn ring at 7 to
## 10 m, steps from 21 m, the paths at 44, 59, 66 and 71 m, the tree ring 72 to 84 m, the outer walk at 85 m. From the
## inside out (en.wikipedia 'National War Memorial (India)', read 2026-11-15): Amar Chakra (the obelisk, 15.5 m, and
## the flame), Veerta Chakra (a covered gallery with six bronze murals), Tyag Chakra (concentric walls of honour of
## granite tablets), Rakshak Chakra (the ring of trees, planted by the vegetation pass on the OSM lawn). A memorial:
## calm, plain and clean; no combat, no vendors inside (GAME.md "Respect rule").
extends RefCounted

const KitMesh := preload("res://world/landmarks/kit_mesh.gd")
const Parts := preload("res://world/landmarks/parts.gd")

const HEIGHT_M := 15.5
const STONE := Color("#c9c3b8") # light grey granite of the obelisk and the plaza
const PAVING := Color("#b5ab9c")
const WALL := Color("#c9c0ad") # the pale stone of the walls of honour (P2-021 verifier: dark slabs read as blockout)
const WALL_CAP := Color("#ddd5c4")
const BRONZE := Color("#6e5434")
const TABLET := Color("#9c958a") # the polished granite name tablets, a soft grey on the pale wall
const RELIEF := Color("#b8ae9c")
const JOINT := Color("#7d776d")
const ROOF := Color("#77736c")
const FLAME := Color("#ffb347")
## The walls of honour (Tyag Chakra): radii between the OSM path rings, and the gaps of the eight radial walks (deg).
const TYAG_R := [48.0, 53.5, 62.5, 68.5]
const TYAG_H := 1.7
const GAP_DEG := 3.2


static func build(m: KitMesh, kit: Dictionary, _lm: Dictionary, lod: int) -> Dictionary:
	m.use("war_memorial")
	var seg := Parts.seg(lod, 96)
	# the ground by radius as the bake made it (kit.rings: median and lowest of 24 bearings, m from the foot)
	var g: Array = kit.get("rings", []) if kit.get("rings") is Array else []
	# the plaza of the Amar Chakra: granite paving from the lawn ring out to the gallery steps
	_ring(m, 10.0, 21.0, _lo(g, 10.0, 21.0) - 0.3, _hi(g, 10.0, 21.0) + 0.06, seg, PAVING)
	_ring(m, 33.0, 43.0, _lo(g, 33.0, 43.0) - 0.3, _hi(g, 33.0, 43.0) + 0.06, seg, PAVING)
	# the obelisk on its stepped round base
	m.cyl(Vector3(0, -0.3, 0), 6.0, 0.8, Parts.seg(lod, 32), STONE.darkened(0.08))
	m.cyl(Vector3(0, 0.5, 0), 4.4, 0.5, Parts.seg(lod, 32), STONE)
	var y := 1.0
	var b0 := 1.25
	var b1 := 0.72
	var shaft := HEIGHT_M - y - 1.1
	for k in 4:
		m.push(Transform3D(Basis(Vector3.UP, k * PI * 0.5), Vector3.ZERO))
		m.quad(Vector3(-b0, y, b0), Vector3(-b1, y + shaft, b1), Vector3(b1, y + shaft, b1), Vector3(b0, y, b0), STONE.lightened(0.04))
		# the pyramidion
		m.tri(Vector3(-b1, y + shaft, b1), Vector3(0, HEIGHT_M, 0), Vector3(b1, y + shaft, b1), STONE.lightened(0.1))
		m.pop()
	m.solid(Vector3(0, y + shaft * 0.5, 0), Vector3(b0 * 2.0, shaft, b0 * 2.0))
	# the eternal flame at the foot of the obelisk, east side, in a dark bowl
	if lod <= 2:
		var f := Vector3(2.9, 1.0, 0)
		m.cyl(f, 0.55, 0.45, Parts.seg(lod, 12), Parts.BLACK_MARBLE)
		if lod <= 1:
			m.cyl(f + Vector3(0, 0.45, 0), 0.32, 0.75, 8, FLAME, 0.0, false)
	# Veerta Chakra: a covered gallery open on both sides (two rings of columns under a flat roof), the six bronze murals
	# standing in it facing the obelisk, a low parapet on its outer edge
	var gr0 := 24.5
	var gr1 := 30.0
	var gh := 3.6
	var gy := _hi(g, 21.0, gr1 + 0.6)
	_ring(m, 21.0, gr1 + 0.6, _lo(g, 21.0, gr1 + 0.6) - 0.3, gy + 0.45, seg, PAVING.lightened(0.05))
	m.push(Transform3D(Basis.IDENTITY, Vector3(0, gy, 0)))
	_ring(m, gr1 + 0.1, gr1 + 0.6, 0.45, 1.3, seg, STONE.darkened(0.12))
	_ring(m, gr0 - 0.6, gr1 + 0.9, gh, gh + 0.45, seg, ROOF)
	if lod <= 1:
		var cols := 48 if lod == 0 else 24
		for k in cols:
			var a := TAU * k / cols
			m.cyl(Vector3(cos(a) * gr0, 0.45, sin(a) * gr0), 0.26, gh - 0.45, 8, STONE, 1.0, false)
			m.cyl(Vector3(cos(a) * (gr1 - 0.3), 0.45, sin(a) * (gr1 - 0.3)), 0.26, gh - 0.45, 8, STONE, 1.0, false)
		for k in 6:
			var a := TAU * (k + 0.5) / 6.0
			var c := Vector3(cos(a) * (gr1 - 1.2), 0.0, sin(a) * (gr1 - 1.2))
			m.box(c + Vector3(0, 0.7, 0), Vector3(0.5, 0.5, 6.4), STONE.darkened(0.2), -a, false, false)
			m.box(c + Vector3(0, 2.0, 0), Vector3(0.14, 2.1, 6.0), BRONZE, -a, false, false)
	elif lod == 2:
		_ring(m, gr0 - 0.3, gr0 + 0.3, 0.45, gh, seg, STONE)
	# colliders: the parapet and the columns' line on the outer edge
	for k in 40:
		var a := TAU * (k + 0.5) / 40.0
		m.solid(Vector3(cos(a) * (gr1 + 0.35), 0.9, sin(a) * (gr1 + 0.35)), Vector3(0.5, 1.8, gr1 * TAU / 40.0 + 0.2), -a)
	m.pop()
	# Tyag Chakra: the walls of honour, open at the eight radial walks
	if lod <= 2:
		var gap := deg_to_rad(GAP_DEG)
		for r: float in TYAG_R:
			# each wall stands on the median ground at its radius, its foot down to the lowest side
			var wy := _at(g, r, 1)
			var foot := _at(g, r, 2) - wy - 0.4
			m.push(Transform3D(Basis.IDENTITY, Vector3(0, wy, 0)))
			for q in 8:
				var a0 := TAU * q / 8.0 + gap
				var span := TAU / 8.0 - 2.0 * gap
				var n := maxi(3, int(seg / 8.0))
				var t := 0.25
				# outer face up, the top inward, the inner face down (the profile order sets the normals, as in _ring)
				m.lathe_arc(PackedVector2Array([Vector2(r + t, foot), Vector2(r + t, TYAG_H), Vector2(r + t, TYAG_H), Vector2(r - t, TYAG_H), Vector2(r - t, TYAG_H), Vector2(r - t, foot)]), n, a0, span, Vector3.ZERO, WALL)
				if lod <= 1:
					m.lathe_arc(PackedVector2Array([Vector2(r + t + 0.05, TYAG_H), Vector2(r + t + 0.05, TYAG_H + 0.12), Vector2(r + t + 0.05, TYAG_H + 0.12), Vector2(r - t - 0.05, TYAG_H + 0.12), Vector2(r - t - 0.05, TYAG_H + 0.12), Vector2(r - t - 0.05, TYAG_H)]), n, a0, span, Vector3.ZERO, WALL_CAP)
					# the walls of honour: a band of granite name tablets on both faces (darker, a hair proud), and a carved
					# relief band under the cap; the tablet joints every 1.2 m at full detail
					for side in [1.0, -1.0]:
						var rf: float = r + side * (t + 0.012)
						m.lathe_arc(_band(rf, 0.35, 1.3, side), n, a0, span, Vector3.ZERO, TABLET)
						m.lathe_arc(_band(rf, 1.42, 1.62, side), n, a0, span, Vector3.ZERO, RELIEF)
						if lod == 0:
							var nj := int(r * span / 1.2)
							for jj in range(1, nj):
								var aj := a0 + span * float(jj) / float(nj)
								m.lathe_arc(_band(rf + side * 0.003, 0.35, 1.3, side), 1, aj - 0.02 / r, 0.04 / r, Vector3.ZERO, JOINT)
				# colliders every 6 degrees along the arc
				var steps := maxi(1, int(ceil(rad_to_deg(span) / 6.0)))
				for j in steps:
					var a := a0 + span * (j + 0.5) / steps
					m.solid(Vector3(cos(a) * r, TYAG_H * 0.5, sin(a) * r), Vector3(t * 2.0, TYAG_H + 0.8, r * span / steps + 0.1), -a)
			m.pop()
	return {"heightM": HEIGHT_M, "heightPart": "the tip of the obelisk"}


## The ground at radius r from the bake's rings (k 1 the median, 2 the lowest side), linear between them, 0 without.
static func _at(g: Array, r: float, k: int) -> float:
	if g.is_empty():
		return 0.0
	var prev: Variant = g[0]
	if r <= float((prev as Dictionary).r):
		return _v(prev, k)
	for e: Variant in g:
		var er := float((e as Dictionary).r)
		if r <= er:
			var pr := float((prev as Dictionary).r)
			var t := (r - pr) / maxf(er - pr, 1e-3)
			return lerpf(_v(prev, k), _v(e, k), t)
		prev = e
	return _v(prev, k)


static func _v(e: Variant, k: int) -> float:
	var d := e as Dictionary
	return float(d.y) if k == 1 else float(d.lo)


## The highest median and the lowest side over a band of radii (a flat ring sits on the higher, its sides reach the lower).
static func _hi(g: Array, r0: float, r1: float) -> float:
	return maxf(maxf(_at(g, r0, 1), _at(g, r1, 1)), _at(g, (r0 + r1) * 0.5, 1))


static func _lo(g: Array, r0: float, r1: float) -> float:
	return minf(minf(_at(g, r0, 2), _at(g, r1, 2)), _at(g, (r0 + r1) * 0.5, 2))


## A vertical band on a ring wall's face at radius r, from y0 to y1, facing out (side 1) or in (side -1).
static func _band(r: float, y0: float, y1: float, side: float) -> PackedVector2Array:
	return PackedVector2Array([Vector2(r, y0), Vector2(r, y1)]) if side > 0.0 else PackedVector2Array([Vector2(r, y1), Vector2(r, y0)])


## A flat ring of stone from radius r0 to r1, its top at y1, its sides down to y0 (sunk into the ground).
static func _ring(m: KitMesh, r0: float, r1: float, y0: float, y1: float, seg: int, col: Color) -> void:
	m.lathe_arc(PackedVector2Array([Vector2(r1, y0), Vector2(r1, y1), Vector2(r1, y1), Vector2(r0, y1), Vector2(r0, y1), Vector2(r0, y0)]), seg, 0.0, TAU, Vector3.ZERO, col)
