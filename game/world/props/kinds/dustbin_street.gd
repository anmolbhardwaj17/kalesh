## Street dustbin, the Delhi twin bin (P2-156, plan PD-01 no. 25; "Delhi Purana Kila - bin", Wikimedia Commons,
## 2015-11-07, the moulded Swachh Bharat bin of Delhi's streets; owner 2026-11-20: Delhi photos only, the Necklace Road
## photo was Hyderabad): two moulded plastic bins, green for wet waste and blue for dry, each a rounded box 0.34 by
## 0.28 m at its foot widening to 0.40 by 0.32 m under a thick moulded rim at 0.86 m, closed by an overhanging lid with
## two hinge plates on its front; a printed panel on each front (the corporation's name, the Swachh Bharat spectacles,
## the waste in Hindi and English, tools/assets/prop_faces_street.mjs). Both are strapped to two steel bars bolted to
## one square post 1.0 m tall in a small concrete pad: a steel strap round each bin at two heights, the upper strap's
## ends bolted through the bar, and U-clamps holding each bar to the post, so nothing hangs in the air (WORLD_LOGIC 2).
## Litter at the foot (a cup, wrappers).
## Wear recipe (the painted metal of the striped bollard and the barricade, which passed, and the baked method of P2-264):
## the post, bars and straps black paint peeled to rust at their edges and bolts with rust running down (runs), the post
## rubbed at hand height and splashed at its foot; the plastic sun faded on top with stains running from the lid and
## grime kicked up its lower part (kick band); the panels faded and scuffed; the pad stained dark round its foot; the bake
## darkens the joints of the straps, the rim and the lid.
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const PH := preload("res://world/props/prop_high.gd")
const PP := preload("res://world/props/prop_parts.gd")
const SOURCE := "code_model"
const LOD_M := [22.0, 60.0, 160.0]
const SHADOW := [true, true, false]
const OPTS := {
	"metal_painted": {"wear": 0.95, "contact": 1, "age": [4.0, 0.4, 1.0, 0.8], "marks": [0.3, 0.0, 0.95, 0.0]},
	"concrete_precast": {"piece": [3.0, 3.0], "wear": 0.8, "contact": 1, "age": [3.0, 0.3, 0.5, 0.85]},
	"print_sign": {"wear": 0.8, "fade": 0.5, "sheen": 0.3, "tone2": Color("#7f7b70")},
	"plastic_moulded": {"tone2": Color("#8c8a80"), "wear": 0.8, "contact": 1, "age": [4.0, 0.45, 1.0, 0.95], "marks": [0.5, 0.0, 0.0, 0.0]},
}
const COLLISION := {"shape": "box", "size": [0.96, 1.0, 0.45], "centre": [0.0, 0.5, -0.14]}
const BAKE := {"lods": [0], "texel": 0.01, "scale": [3], "cage": 0.008, "ao": 0.15, "height": 0.004, "crease": 40, "ground": true}
const IMAGES := {"print_sign": "dustbin_labels.png"}
## A bin: its foot and the top of its body (under the rim), the plan at each [width, depth], its back on the bars at ZB.
const Y0 := 0.3
const Y1 := 0.86
const RIM := 0.045
const FOOT := Vector2(0.34, 0.28)
const TOP := Vector2(0.4, 0.32)
const ZB := 0.0
const BIN_X := 0.23
## The two bins: [x of the centre, tint, uv row of its panel].
const BINS := [[-BIN_X, Color("#2f7a3e"), 0.0], [BIN_X, Color("#2a62a8"), 0.5]]
const BLACK := Color("#262626")
## The bars (foot, head) the bins are strapped to, and the straps round each bin.
## (the strap runs over the panel, never across the print; the lower bar holds the bins' backs)
const BARS := [[0.355, 0.385], [0.76, 0.795]]
const STRAPS := [[0.765, 0.795]]


static func build(lod: int) -> PM:
	return _draw(PM.new(), lod)


## The high build for the bake (BAKE): the game level itself, so the bake gives it its occlusion (the ground, the
## crevices and the parts on each other), its curvature (chips on the arrises) and smooth normals across the chamfers.
static func high() -> PH:
	return _draw(PH.new(), 0) as PH


static func _draw(m: PM, lod: int) -> PM:
	if lod == 2:
		# far: the post and two blocks
		m.use("metal_painted", BLACK)
		m.box(Vector3(-0.025, 0.0, 0.035), Vector3(0.025, 1.0, 0.085))
		for b: Array in BINS:
			m.use("plastic_moulded", b[1])
			m.box(Vector3(float(b[0]) - TOP.x * 0.5, Y0, ZB - TOP.y), Vector3(float(b[0]) + TOP.x * 0.5, Y1 + 0.06, ZB))
		return m
	m.use("concrete_precast")
	m.box(Vector3(-0.14, 0.0, -0.06), Vector3(0.14, 0.06, 0.18), 0.012)
	m.use("metal_painted", BLACK)
	var e := 0.004 if lod == 0 else 0.0
	m.box(Vector3(-0.025, 0.06, 0.035), Vector3(0.025, 1.0, 0.085), e)
	# the bars behind the bins, held to the post by U-clamps
	for k in BARS.size():
		var bar: Array = BARS[k]
		if lod == 1 and k == 0:
			continue
		m.box(Vector3(-0.47, float(bar[0]), ZB), Vector3(0.47, float(bar[1]), 0.035), e if k == 1 else 0.0, true)
		if lod == 0 and k == 1:
			m.box(Vector3(-0.035, float(bar[0]) - 0.01, 0.03), Vector3(0.035, float(bar[1]) + 0.01, 0.092), 0.0, true)
	for b: Array in BINS:
		m.use("plastic_moulded", b[1])
		_bin(m, float(b[0]), lod)
		m.use("print_sign")
		_panel(m, float(b[0]), float(b[2]))
		if lod == 0:
			_straps(m, float(b[0]))
	if lod == 0:
		m.use("plastic_moulded")
		for l: Array in [[Vector3(-0.32, 0.005, -0.3), 0.05, Color("#e9e4d6")], [Vector3(0.2, 0.005, -0.31), 0.04, Color("#c63c2f")], [Vector3(0.36, 0.005, 0.05), 0.035, Color("#d8b13a")]]:
			m.tint(l[2])
			var c: Vector3 = l[0]
			var s: float = l[1]
			m.face([c + Vector3(-s, 0, -s * 0.6), c + Vector3(s, 0, -s * 0.4), c + Vector3(s * 0.8, 0.004, s * 0.6), c + Vector3(-s * 0.7, 0.003, s * 0.5)], Vector3.UP)
	return m


## The plan of a bin at x: a rectangle w by d (its back on ZB) with all four corners cut by `c` (a moulded bin has no
## sharp corner: material audit hard_edge), from the back right corner (+X) round the front and the back; points 5 to
## 0 are the back's (BACK_SEGS).
static func _plan(cx: float, size: Vector2, c: float) -> PackedVector2Array:
	var hw := size.x * 0.5
	var z1 := ZB - size.y
	return PackedVector2Array([Vector2(cx + hw, ZB - c), Vector2(cx + hw, z1 + c), Vector2(cx + hw - c, z1), Vector2(cx - hw + c, z1),
		Vector2(cx - hw, z1 + c), Vector2(cx - hw, ZB - c), Vector2(cx - hw + c, ZB), Vector2(cx + hw - c, ZB)])


## A ring of side quads between two plans (the same number of points) at y0 and y1, facing out from the bin's middle;
## the back (its two corners and the back face, segments 5 to 7) only when `back`.
static func _sides(m: PM, cx: float, p0: PackedVector2Array, y0: float, p1: PackedVector2Array, y1: float, back: bool) -> void:
	var n := p0.size()
	for i in n:
		var j := (i + 1) % n
		if i >= 5 and not back:
			continue
		var a := Vector3(p0[i].x, y0, p0[i].y)
		var b := Vector3(p0[j].x, y0, p0[j].y)
		var c := Vector3(p1[j].x, y1, p1[j].y)
		var d := Vector3(p1[i].x, y1, p1[i].y)
		var nrm := (b - a).cross(d - a).normalized()
		var em := (p0[i] + p0[j]) * 0.5 - Vector2(cx, ZB - 0.15)
		if nrm.dot(Vector3(em.x, 0.0, em.y)) < 0.0:
			nrm = -nrm
		m.face([a, b, c, d], nrm)


## A bin at x: the tapered body, its floor, the moulded rim and the overhanging lid with its hinge plates.
static func _bin(m: PM, cx: float, lod: int) -> void:
	var foot := _plan(cx, FOOT, 0.03)
	var top := _plan(cx, TOP, 0.035)
	_sides(m, cx, foot, Y0, top, Y1 - RIM, true)
	# the moulded foot: a 2.5 cm round-over in to the floor (near level; the middle level's floor is flat)
	var sole := _plan(cx, FOOT - Vector2(0.05, 0.025), 0.03) if lod == 0 else foot
	var fy := Y0 - 0.025 if lod == 0 else Y0
	if lod == 0:
		_sides(m, cx, sole, fy, foot, Y0, true)
	var fl := []
	for i in range(sole.size() - 1, -1, -1):
		fl.append(Vector3(sole[i].x, fy, sole[i].y))
	m.face(fl, Vector3.DOWN)
	# the rim: a band standing 1.5 cm proud round the sides and front (near level)
	var rim := _plan(cx, TOP + Vector2(0.03, 0.015), 0.04)
	if lod == 0:
		_sides(m, cx, rim, Y1 - RIM, rim, Y1, false)
	# the lid: overhanging the rim by 1 cm, a low dome up to 7 cm
	var lid0 := _plan(cx, TOP + Vector2(0.05, 0.025), 0.045)
	var lid1 := _plan(cx, TOP - Vector2(0.02, 0.03), 0.05)
	_sides(m, cx, lid0, Y1, lid1, Y1 + 0.07, true)
	var cap := []
	for i in lid1.size():
		cap.append(Vector3(lid1[i].x, Y1 + 0.07, lid1[i].y))
	m.face(cap, Vector3.UP)
	if lod == 0:
		# the hinge plates on the lid's front, as the photo
		# (plates a layer step off the rim's front and the lid's edge)
		m.use("metal_painted", Color("#9a9a96"))
		var zr: float = rim[2].y - 0.004
		var zl: float = lid0[2].y - 0.004
		for sx: float in [-1.0, 1.0]:
			var x0 := cx + sx * 0.12 - 0.03
			var x1 := cx + sx * 0.12 + 0.03
			m.face([Vector3(x0, Y1 - 0.03, zr), Vector3(x1, Y1 - 0.03, zr), Vector3(x1, Y1, zr), Vector3(x0, Y1, zr)], Vector3.FORWARD)
			# on the lid's front, which leans back as the lid domes
			var zt: float = lerpf(lid0[2].y, lid1[2].y, 0.03 / 0.07) - 0.004
			var ln := Vector3(0.0, zl - zt, -0.028).normalized()
			m.face([Vector3(x0, Y1 + 0.002, zl), Vector3(x1, Y1 + 0.002, zl), Vector3(x1, Y1 + 0.03, zt), Vector3(x0, Y1 + 0.03, zt)], ln)


## The printed panel on a bin's front: 0.3 by 0.3 m, a layer step (4 mm) off the front face, which leans back with the
## taper.
static func _panel(m: PM, cx: float, row: float) -> void:
	var y0 := 0.42
	var y1 := 0.72
	var h := Y1 - RIM - Y0
	var zf0 := lerpf(ZB - FOOT.y, ZB - TOP.y, (y0 - Y0) / h)
	var zf1 := lerpf(ZB - FOOT.y, ZB - TOP.y, (y1 - Y0) / h)
	var nrm := Vector3(0.0, (TOP.y - FOOT.y) / h, -1.0).normalized()
	var off := nrm * 0.004
	var hw := 0.15
	# +X is the reader's left (the front faces -Z)
	m.picture(Vector3(cx + hw, y0, zf0) + off, Vector3(cx - hw, y0, zf0) + off, Vector3(cx - hw, y1, zf1) + off, Vector3(cx + hw, y1, zf1) + off,
		nrm, Rect2(0.0, row, 1.0, 0.5))


## The two steel straps round a bin (a flat band a layer step off its body, round its sides and front) with the upper
## strap's ends bolted through the bar; the lower strap's ends are hooked round the lower bar.
static func _straps(m: PM, cx: float) -> void:
	m.use("metal_painted", BLACK)
	var foot := _plan(cx, FOOT, 0.03)
	var top := _plan(cx, TOP, 0.035)
	var h := Y1 - RIM - Y0
	var mid := Vector2(cx, ZB - 0.15)
	for s: Array in STRAPS:
		var y0: float = s[0]
		var y1: float = s[1]
		var p0 := PackedVector2Array()
		var p1 := PackedVector2Array()
		for i in foot.size():
			var a := foot[i].lerp(top[i], (y0 - Y0) / h)
			var b := foot[i].lerp(top[i], (y1 - Y0) / h)
			p0.append(a + (a - mid).normalized() * 0.004)
			p1.append(b + (b - mid).normalized() * 0.004)
		_sides(m, cx, p0, y0, p1, y1, false)
		if y0 > 0.6:
			for i: int in [0, foot.size() - 1]:
				PP.bolt(m, Vector3(p1[i].x + (0.012 if i == 0 else -0.012), (y0 + y1) * 0.5, ZB), Vector3.FORWARD, 0.014, 0.008)
