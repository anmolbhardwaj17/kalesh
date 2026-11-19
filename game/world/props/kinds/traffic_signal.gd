## Traffic signal pole (P2-156, plan PD-01 no. 18; Barakhamba Road, Wikimedia Commons, 2022-08-30, and the Delhi
## crossing signals of the corridor): a galvanised pole 114 mm round and 4.2 m tall on a bolted base plate and a
## concrete pedestal, its foot painted in black and yellow bands; at its head, bracketed to its road face, a black
## polycarbonate head of three 300 mm aspects (red, amber, green) under deep visors on a black backboard with a yellow
## reflective border, and under it the red countdown box (two seven segment digits). Only the lit aspect glows: red,
## with 27 on the countdown (prop_glow.gdshader, day and night).
## Wear recipe (the galvanised kinds that passed): dull zinc with rust runs from the bracket bolts, road splash and
## grime to 0.4 m, the paint bands chipped by kicks (kick band), the head's black faded grey on top by the sun, dust in
## the visors.
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const PP := preload("res://world/props/prop_parts.gd")
const SOURCE := "code_model"
const LOD_M := [40.0, 120.0, 320.0]
const SHADOW := [true, true, false]
const OPTS := {
	"metal_galvanised": {"wear": 0.7, "contact": 1, "age": [4.0, 0.4, 0.7, 0.6]},
	"metal_painted": {"wear": 0.6, "contact": 1, "age": [4.0, 0.4, 0.5, 0.5], "marks": [0.35, 0.0, 1.1, 0.0]},
	"concrete_precast": {"piece": [3.0, 3.0], "wear": 0.75, "contact": 1, "age": [3.0, 0.3, 0.5, 0.7]},
	"emit_glow": {"energy": 3.5},
}
const COLLISION := {"shape": "box", "size": [0.3, 4.2, 0.3], "centre": [0.0, 2.1, 0.1]}
const POLE_R := 0.057
const POLE_BACK := 0.1
const TOP := 4.2
## The head: its centre, size and the lenses' heights from its centre (red at the top).
const HEAD_C := Vector3(0.0, 3.55, -0.22)
const HEAD := Vector3(0.38, 1.04, 0.2)
const LENS_R := 0.135
const ASPECTS := [[0.33, Color("#ff2b1c")], [0.0, Color("#3b2c0c")], [-0.33, Color("#0c2c1c")]]
const BLACK := Color("#1d1e1f")
const YELLOW := Color("#d8a922")
const RED_LIT := Color("#ff2b1c")
## The countdown: its box under the head and the digits it shows.
const TIMER_C := Vector3(0.0, 2.8, -0.2)
const DIGITS := [2, 7]
## Seven segments (a to g) of a digit and which are lit for 0 to 9.
const SEG_ON := ["abcdef", "bc", "abdeg", "abcdg", "bcfg", "acdfg", "acdefg", "abc", "abcdefg", "abcdfg"]


static func build(lod: int) -> PM:
	var m := PM.new()
	# the pole stands 10 cm behind the pivot, so the pivot is the middle of the whole (the head hangs over the road)
	m.push(Transform3D(Basis.IDENTITY, Vector3(0.0, 0.0, POLE_BACK)))
	m.use("concrete_precast")
	m.box(Vector3(-0.3, 0.0, -0.3), Vector3(0.3, 0.18, 0.3), 0.02 if lod < 2 else 0.0)
	var n: int = [12, 8, 5][lod]
	m.use("metal_galvanised")
	if lod < 2:
		m.box(Vector3(-0.17, 0.18, -0.17), Vector3(0.17, 0.2, 0.17), 0.004 if lod == 0 else 0.0)
	if lod == 0:
		for c: Vector2 in [Vector2(-0.12, -0.12), Vector2(0.12, -0.12), Vector2(0.12, 0.12), Vector2(-0.12, 0.12)]:
			PP.bolt(m, Vector3(c.x, 0.2, c.y), Vector3.UP, 0.03, 0.022)
	# the painted foot in bands, then bare zinc to the cap
	var y0 := 0.2
	if lod < 2:
		var bands := [[0.2, 0.45, BLACK], [0.45, 0.7, YELLOW], [0.7, 0.95, BLACK], [0.95, 1.2, YELLOW]]
		for b: Array in bands:
			m.use("metal_painted", b[2])
			m.lathe(PackedVector2Array([Vector2(POLE_R + 0.001, b[0]), Vector2(POLE_R + 0.001, b[1])]), n, true)
		y0 = 1.2
	m.use("metal_galvanised")
	m.prism(n, POLE_R, POLE_R, y0, TOP, 0.008 if lod == 0 else 0.0, true)
	_head(m, lod)
	_timer(m, lod)
	m.pop()
	return m


static func _head(m: PM, lod: int) -> void:
	var c := HEAD_C
	m.use("metal_painted", BLACK)
	# the brackets from the pole to the backboard
	if lod < 2:
		for y: float in [c.y - 0.3, c.y + 0.3]:
			m.box(Vector3(-0.03, y - 0.03, -0.13), Vector3(0.03, y + 0.03, -POLE_R + 0.005), 0.004 if lod == 0 else 0.0, true)
	# the backboard and its yellow border (a step proud of the board)
	m.box(Vector3(-0.31, c.y - 0.64, c.z + HEAD.z * 0.5 + 0.0), Vector3(0.31, c.y + 0.64, c.z + HEAD.z * 0.5 + 0.02), 0.004 if lod == 0 else 0.0, true)
	if lod < 2:
		m.tint(YELLOW)
		var zf := c.z + HEAD.z * 0.5 - 0.004
		var bw := 0.05
		m.box(Vector3(-0.31, c.y + 0.64 - bw, zf), Vector3(0.31, c.y + 0.64, zf + 0.004))
		m.box(Vector3(-0.31, c.y - 0.64, zf), Vector3(0.31, c.y - 0.64 + bw, zf + 0.004))
		m.box(Vector3(-0.31, c.y - 0.64 + bw, zf), Vector3(-0.31 + bw, c.y + 0.64 - bw, zf + 0.004))
		m.box(Vector3(0.31 - bw, c.y - 0.64 + bw, zf), Vector3(0.31, c.y + 0.64 - bw, zf + 0.004))
		m.tint(BLACK)
	# the housing
	m.box(c - HEAD * 0.5, c + HEAD * 0.5, 0.025 if lod == 0 else 0.0, true)
	for a: Array in ASPECTS:
		var lc := Vector3(c.x, c.y + float(a[0]), c.z - HEAD.z * 0.5)
		if lod < 2:
			m.use("metal_painted", BLACK)
			_visor(m, lc, lod)
		m.use("emit_glow", a[1])
		m.push(Transform3D(Basis(Vector3.RIGHT, -PI * 0.5), lc))
		var prof := PackedVector2Array([Vector2(LENS_R, 0.0), Vector2(LENS_R * 0.7, 0.012), Vector2(0.0, 0.017)]) if lod == 0 else PackedVector2Array([Vector2(LENS_R, 0.0), Vector2(0.0, 0.012)])
		m.lathe(prof, [16, 8, 4][lod], true)
		m.pop()


## A visor: the upper part of a tube (240 degrees) 0.2 m deep over a lens, open below; outside and inside faces.
static func _visor(m: PM, lc: Vector3, lod: int) -> void:
	var r := LENS_R + 0.02
	var seg := 6 if lod == 0 else 3
	var depth := 0.2 if lod == 0 else 0.16
	for k in seg:
		var a0 := deg_to_rad(-30.0 + 240.0 * float(k) / seg)
		var a1 := deg_to_rad(-30.0 + 240.0 * float(k + 1) / seg)
		var p0 := Vector3(cos(a0) * r, sin(a0) * r, 0.0)
		var p1 := Vector3(cos(a1) * r, sin(a1) * r, 0.0)
		var d := Vector3(0.0, 0.0, -depth)
		# the visor leans down a little at its lip (rain)
		var lip := Vector3(0.0, -0.015, 0.0)
		var nm := (p0 + p1).normalized()
		m.face([lc + p0, lc + p1, lc + p1 + d + lip, lc + p0 + d + lip], nm)
		m.face([lc + p0 * 0.96, lc + p0 * 0.96 + d + lip, lc + p1 * 0.96 + d + lip, lc + p1 * 0.96], -nm)


## The countdown box under the head: a black box with a dark face and two red seven segment digits.
static func _timer(m: PM, lod: int) -> void:
	var c := TIMER_C
	var size := Vector3(0.36, 0.3, 0.16)
	m.use("metal_painted", BLACK)
	m.box(c - size * 0.5, c + size * 0.5, 0.015 if lod == 0 else 0.0, true)
	if lod < 2:
		m.box(Vector3(-0.025, c.y + size.y * 0.5, -0.1), Vector3(0.025, HEAD_C.y - HEAD.y * 0.5, -0.06))
	if lod == 2:
		return
	var zf := c.z - size.z * 0.5 - 0.004
	m.use("emit_glow", Color("#2a0a06"))
	m.face([Vector3(-0.15, c.y - 0.12, zf), Vector3(0.15, c.y - 0.12, zf), Vector3(0.15, c.y + 0.12, zf), Vector3(-0.15, c.y + 0.12, zf)], Vector3.FORWARD)
	m.tint(RED_LIT)
	for i in DIGITS.size():
		# digits read left to right for the reader (facing +Z: their right is world -X)
		var dx := 0.065 - 0.13 * i
		_digit(m, Vector3(dx, c.y, zf - 0.004), str(SEG_ON[DIGITS[i]]))


static func _digit(m: PM, o: Vector3, on: String) -> void:
	var w := 0.05
	var h := 0.085
	var t := 0.014
	# a segment: [name, centre x (reader's right +), centre y, horizontal]
	var segs := [["a", 0.0, h, true], ["b", w * 0.5, h * 0.5, false], ["c", w * 0.5, -h * 0.5, false], ["d", 0.0, -h, true],
		["e", -w * 0.5, -h * 0.5, false], ["f", -w * 0.5, h * 0.5, false], ["g", 0.0, 0.0, true]]
	for s: Array in segs:
		if not on.contains(str(s[0])):
			continue
		var cx: float = -float(s[1])
		var cy: float = float(s[2])
		var hx: float = (w * 0.5 if s[3] else t * 0.5)
		var hy: float = (t * 0.5 if s[3] else h * 0.5 - t * 0.3)
		m.face([o + Vector3(cx + hx, cy - hy, 0.0), o + Vector3(cx - hx, cy - hy, 0.0), o + Vector3(cx - hx, cy + hy, 0.0), o + Vector3(cx + hx, cy + hy, 0.0)], Vector3.FORWARD)
