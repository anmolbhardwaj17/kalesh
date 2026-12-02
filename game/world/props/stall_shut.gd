## The tarp stall shut for the night (P2-772 round 2; orchestrator read of round 1: "at night the nearest shut stall is a
## flat blue cube"). Drawn by stall_tarp.gd for a `shut` variant over its own frame, bed and roof sheet, so it still
## reads as a stall: owner photo 04 of Netaji Subhash Marg (Street View, October 2025) shows the market's stalls under
## blue tarps; shut, the same sheets are let down and roped (Delhi pavement markets at night: the sheets hang from the
## beams between the poles, roped across, weighted with stones, the stock bundled on the bed under them).
##   the front sheet: hung from under the front beam between the front poles (the bamboo and its lashings stand in front
##     of it), its folds deepening to the hem, the hem sagging between its ties and tucked up on one half, where the
##     legs of the bed and the stock under it show;
##   the side sheets: down inside the side poles, the one on the stall's seeded side rolled up to a roll under the
##     side beam and tied, so the bundled stock on the bed shows;
##   the back sheet down; a rope pole to pole across the front, lashed round each pole; stones on the hem.
## Colour: the sheet's own, bleached at the top, dusty at the hem, each fold a shade by its turn from the light.
## Every face sits 6 mm or more off its neighbours (prop_finish.gd).
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")

const ROPE := Color("#b9a57a")
const DUST := Color("#7d7262")
const JUTE := Color("#8c7350")
const CARTON := Color("#a8845a")
const CARTON_WHITE := Color("#d6d1c4")
## The bundles of stock on the bed: a cream sheet, a maroon bedcover, a blue checked sheet.
const BUNDLE := [Color("#d6ccb4"), Color("#8a3b3b"), Color("#3c5d7a")]


## The shut sheets, ropes, stones and the bundled stock for a stall frame `f`: {hx, zf, zb, hf, hb, bed (the bed's
## top), tarp, faded, seed, patch (a patch colour or none)}. Returns the side rolled up (+1 or -1 on x).
static func draw(m: PM, lod: int, f: Dictionary) -> float:
	var roll := 1.0 if int(f.seed) % 2 == 1 else -1.0
	var base: Color = (f.tarp as Color).lerp(f.faded, 0.15)
	m.use("plastic_moulded", base)
	_front(m, lod, f, roll, base)
	for sx: float in [-1.0, 1.0]:
		_side(m, lod, f, sx, sx == roll, base)
	_back(m, lod, f, base)
	if lod > 0:
		return roll
	_ropes(m, f, roll)
	_stock(m, f, roll)
	return roll


## The front sheet's x reach (inside the poles), its plane and its hem over the paving at x.
static func _xe(f: Dictionary) -> float:
	return float(f.hx) - 0.07


static func _zc(f: Dictionary) -> float:
	return float(f.zf) + 0.075


static func _hem(x: float, f: Dictionary, roll: float) -> float:
	var xe := _xe(f)
	var tuck := smoothstep(-0.1, 0.45, x * roll)
	# the ties every 0.69 m hold the hem up; between them it sags
	var scallop := 0.06 * (1.0 - absf(sin(PI * (x + xe) / 0.69)))
	return lerpf(0.13, 0.5, tuck) + scallop


## The front sheet: columns across, rows from the beam down to the hem; each column's fold out of the plane grows to
## the hem (a sheet hangs straight under its ties and swings at the hem), nothing at the poles.
static func _front(m: PM, lod: int, f: Dictionary, roll: float, base: Color) -> void:
	var nx: int = [12, 6, 1][lod]
	var ny: int = [5, 3, 1][lod]
	var xe := _xe(f)
	var top := float(f.hf) - 0.04
	var ph := float(int(f.seed) % 5) * 0.9
	var pts := []
	for j in ny + 1:
		var row := []
		var t := float(j) / ny
		for i in nx + 1:
			var u := float(i) / nx
			var x := lerpf(-xe, xe, u)
			var env := clampf(minf(u, 1.0 - u) * 7.0, 0.0, 1.0)
			var a := (0.012 + 0.05 * t) * env if lod < 2 else 0.0
			var push := 0.035 * smoothstep(-0.1, 0.45, x * roll) * t
			row.append(Vector3(x, lerpf(top, _hem(x, f, roll), t), _zc(f) + a * sin(x * 13.0 + ph) - push))
		pts.append(row)
	for j in ny:
		for i in nx:
			var t := (float(j) + 0.5) / ny
			var xm := lerpf(-xe, xe, (float(i) + 0.5) / nx)
			var col := _shade(base, f, t, 0.5 + 0.5 * cos(xm * 13.0 + ph), i)
			var patch: Variant = f.get("patch")
			if patch != null and lod == 0 and i >= 3 and i < 5 and j >= 1 and j < 3:
				col = (patch as Color).darkened(0.08 * float(j))
			m.tint(col)
			_sheet(m, pts[j][i], pts[j][i + 1], pts[j + 1][i + 1], pts[j + 1][i], Vector3.FORWARD)


## A side sheet inside the side poles, its top under the sloping side beam; let down to the paving, or (`rolled`)
## rolled up to a roll 0.45 m under the beam and tied there.
static func _side(m: PM, lod: int, f: Dictionary, sx: float, rolled: bool, base: Color) -> void:
	var nz: int = [6, 3, 1][lod]
	var ny: int = ([1, 1, 1] if rolled else [4, 2, 1])[lod]
	var x0 := sx * (float(f.hx) - 0.07)
	var z0 := _zc(f)
	var z1 := float(f.zb) - 0.075
	var pts := []
	for j in ny + 1:
		var row := []
		var t := float(j) / ny
		for i in nz + 1:
			var u := float(i) / nz
			var z := lerpf(z0, z1, u)
			var top := lerpf(float(f.hf), float(f.hb), (z - float(f.zf)) / (float(f.zb) - float(f.zf))) - 0.04
			# (round 2: the hanging side stops at the bed's edge, its legs and the stock under it show: a side drawn to the
			# paving read as a flat blue box)
			var hem := top - 0.45 if rolled else 0.64 + 0.07 * (1.0 - absf(sin(PI * u * 2.0)))
			var env := clampf(minf(u, 1.0 - u) * 7.0, 0.0, 1.0)
			var a := 0.0 if rolled or lod == 2 else (0.015 + 0.045 * t) * env
			row.append(Vector3(x0 + sx * a * sin(z * 12.0 + sx), lerpf(top, hem, t), z))
		pts.append(row)
	for j in ny:
		for i in nz:
			var t := (float(j) + 0.5) / ny
			var zm := lerpf(z0, z1, (float(i) + 0.5) / nz)
			m.tint(_shade(base, f, t, 0.5 + 0.5 * cos(zm * 12.0 + sx), i + 3).darkened(0.05))
			_sheet(m, pts[j][i], pts[j][i + 1], pts[j + 1][i + 1], pts[j + 1][i], Vector3(sx, 0.0, 0.0))
	if not rolled or lod == 2:
		return
	# the roll under the beam: the sheet rolled on itself, a little fatter where it was rolled loose
	var roll_pts := PackedVector3Array()
	var rr := PackedFloat32Array()
	for i in nz + 1:
		var p: Vector3 = pts[ny][i]
		# (its ends 3 cm short of the front and back sheets: a cap in their plane flickers)
		p.z = clampf(p.z, z0 + 0.03, z1 - 0.03)
		roll_pts.append(p + Vector3(sx * 0.03, -0.045, 0.0))
		rr.append(0.05 + 0.012 * sin(float(i) * 2.1))
	m.tint(_shade(base, f, 0.6, 0.6, 7))
	m.tube(roll_pts, 0.05, [7, 5, 4][lod], true, rr)


## The back sheet, let down from the back beam to the paving.
static func _back(m: PM, lod: int, f: Dictionary, base: Color) -> void:
	var xe := _xe(f)
	var z := float(f.zb) - 0.075
	var top := float(f.hb) - 0.04
	var nx: int = [4, 2, 1][lod]
	for i in nx:
		var xa := lerpf(-xe, xe, float(i) / nx)
		var xb := lerpf(-xe, xe, float(i + 1) / nx)
		m.tint(_shade(base, f, 0.5, 0.4 + 0.3 * float(i % 2), i).darkened(0.1))
		_sheet(m, Vector3(xa, top, z), Vector3(xb, top, z), Vector3(xb, 0.14, z + 0.02 * float(i % 2)), Vector3(xa, 0.14, z + 0.02 * float(i % 2)), Vector3.BACK)


## The sheet's colour at row `t` (0 at the beam, 1 at the hem): bleached at the top, dusty at the hem, `turn` (0 to 1)
## how far the fold turns from the light, a grime streak every few columns.
static func _shade(base: Color, f: Dictionary, t: float, turn: float, col: int) -> Color:
	var c := base.lerp(f.faded, 0.5 * (1.0 - t) * (1.0 - t))
	c = c.darkened(0.2 * turn * (0.35 + 0.65 * t))
	c = c.darkened(0.05 * absf(sin(float(col) * 5.3)))
	if t > 0.65:
		c = c.lerp(DUST, (t - 0.65) * 1.1)
	return c


## A quad of a hanging sheet as two triangles, each facing `out`.
static func _sheet(m: PM, a: Vector3, b: Vector3, c: Vector3, d: Vector3, out: Vector3) -> void:
	for tri: Array in [[a, b, c], [a, c, d]]:
		var n := ((tri[1] as Vector3) - (tri[0] as Vector3)).cross((tri[2] as Vector3) - (tri[0] as Vector3))
		if n.length_squared() < 1e-12:
			continue
		n = n.normalized()
		m.face(tri, n if n.dot(out) > 0.0 else -n)


## The rope pole to pole across the front with its lashings, the ties that hold the tucked hem up to its pole, the
## ties of the roll to the side beam, and the stones on the hem of the hanging half.
static func _ropes(m: PM, f: Dictionary, roll: float) -> void:
	var hx := float(f.hx)
	var zf := float(f.zf)
	var zc := _zc(f)
	m.use("plastic_moulded", ROPE)
	var y := 1.3
	# (from lashing to lashing: run into the pole, its ribbon lay along the bamboo's skin, prop_finish.gd)
	cord(m, PackedVector3Array([Vector3(-hx + 0.056, y, zf), Vector3(-hx * 0.5, y - 0.045, zf + 0.002), Vector3(0.0, y - 0.06, zf + 0.003), Vector3(hx * 0.5, y - 0.045, zf + 0.002), Vector3(hx - 0.056, y, zf)]), 0.012)
	for sx: float in [-1.0, 1.0]:
		_lashing(m, f, sx, y - 0.035)
	# the tucked hem gathered and tied up to its pole
	var gx := roll * (hx - 0.4)
	var g := Vector3(gx, _hem(gx, f, roll) + 0.02, zc - 0.075)
	cord(m, PackedVector3Array([g, Vector3(roll * (hx - 0.045), 0.97, zf - 0.038)]), 0.01)
	_lashing(m, f, roll, 0.94)
	# the roll's two ties up round the side beam
	var xs := roll * (hx - 0.07)
	for z: float in [-0.45, 0.45]:
		var top := lerpf(float(f.hf), float(f.hb), (z - zf) / (float(f.zb) - zf))
		var hem := top - 0.04 - 0.45 - 0.045
		cord(m, PackedVector3Array([Vector3(xs - roll * 0.04, hem - 0.03, z), Vector3(xs + roll * 0.11, hem, z), Vector3(xs + roll * 0.11, top - 0.02, z), Vector3(xs + roll * 0.04, top + 0.035, z)]), 0.01)
	# the stones on the hanging half's hem, each with the hem's corner tied down to it
	m.use("concrete_precast")
	for k in 2:
		var x := -roll * (0.35 + 0.6 * float(k))
		m.push(Transform3D(Basis(Vector3.UP, 0.5 + float(k)), Vector3(x, 0.0, zc - 0.2)))
		m.box(Vector3(-0.1, -0.018, -0.08), Vector3(0.1, 0.12, 0.08), 0.015)
		m.pop()
		m.use("plastic_moulded", ROPE)
		cord(m, PackedVector3Array([Vector3(x, _hem(x, f, roll) + 0.03, zc - 0.07), Vector3(x + 0.02, 0.12, zc - 0.17)]), 0.009)
		m.use("concrete_precast")


## A rope lashing round the front pole on side `sx` at height y: on the pole's own centre there (stall_tarp.gd _frame
## bends each pole by `lean` at its middle; off its centre the ring's side lay along the bamboo).
static func _lashing(m: PM, f: Dictionary, sx: float, y: float) -> void:
	var lean := Vector3(0.02 if sx > 0.0 else -0.015, 0.0, 0.01)
	var half := float(f.hf) * 0.5
	var k := y / half if y < half else 2.0 - y / half
	m.push(Transform3D(Basis.IDENTITY, Vector3(sx * float(f.hx), y, float(f.zf)) + lean * k))
	m.prism(6, 0.05, 0.05, 0.0, 0.065, 0.0, true, 0.0, false)
	m.pop()


## The stock bundled for the night: two cloth bundles and a carton on the bed (seen past the rolled side), a jute sack
## and a small bundle under it (seen under the tucked hem).
static func _stock(m: PM, f: Dictionary, roll: float) -> void:
	var y := float(f.bed) + 0.006
	var seed := int(f.seed)
	_bundle(m, Vector3(roll * 0.8, y, -0.22), Vector3(0.55, 0.36, 0.48), BUNDLE[seed % 3], 0.3)
	_bundle(m, Vector3(roll * 0.78, y, 0.36), Vector3(0.5, 0.3, 0.42), BUNDLE[(seed + 1) % 3], -0.2)
	m.use("plastic_moulded", CARTON)
	m.push(Transform3D(Basis(Vector3.UP, 0.12), Vector3(roll * 0.12, y, 0.05)))
	m.box(Vector3(-0.24, 0.0, -0.2), Vector3(0.24, 0.32, 0.2), 0.01)
	m.use("plastic_moulded", CARTON_WHITE)
	m.box(Vector3(-0.17, 0.326, -0.14), Vector3(0.15, 0.52, 0.13), 0.01)
	m.pop()
	# under the bed
	m.use("plastic_moulded", JUTE)
	m.push(Transform3D(Basis(Vector3.UP, 0.4), Vector3(roll * 0.3, 0.0, -0.18)))
	m.lathe(PackedVector2Array([Vector2(0.17, -0.018), Vector2(0.2, 0.12), Vector2(0.19, 0.32), Vector2(0.12, 0.42), Vector2(0.06, 0.47), Vector2(0.0, 0.48)]), 7, true)
	m.pop()
	_bundle(m, Vector3(-roll * 0.18, -0.018, -0.2), Vector3(0.38, 0.28, 0.32), BUNDLE[(seed + 2) % 3], 0.5)


## A cloth bundle (a gathri): stock tied up in a sheet, a soft block with its knot on top and a rope round it.
static func _bundle(m: PM, at: Vector3, size: Vector3, col: Color, turn: float) -> void:
	m.use("plastic_moulded", col)
	m.push(Transform3D(Basis(Vector3.UP, turn), at))
	m.box(Vector3(-size.x * 0.5, 0.0, -size.z * 0.5), Vector3(size.x * 0.5, size.y, size.z * 0.5), minf(size.y, size.z) * 0.3)
	# the knot of the sheet's corners
	m.push(Transform3D(Basis.IDENTITY, Vector3(0.0, size.y - 0.02, 0.0)))
	m.prism(5, 0.07, 0.035, 0.0, 0.09, 0.0, true)
	m.pop()
	m.use("plastic_moulded", ROPE)
	var h := size.y + 0.007
	var hx := size.x * 0.5 + 0.007
	cord(m, PackedVector3Array([Vector3(-hx, 0.05, 0.0), Vector3(-hx * 0.75, h, 0.0), Vector3(hx * 0.75, h, 0.0), Vector3(hx, 0.05, 0.0)]), 0.01)
	m.pop()


## A rope or flex: a thin crossed ribbon through the points.
static func cord(m: PM, pts: PackedVector3Array, w: float) -> void:
	for i in pts.size() - 1:
		var a := pts[i]
		var b := pts[i + 1]
		var d := (b - a).normalized()
		var side := d.cross(Vector3.FORWARD if absf(d.z) < 0.9 else Vector3.UP).normalized()
		for k in 2:
			var o := side.rotated(d, PI * 0.25 + PI * 0.5 * k) * (w * 0.5)
			m.face([a - o, a + o, b + o, b - o])
