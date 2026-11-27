## Number plates and the badge (P2-333, harness/design/VEHICLE_PLATFORM.md section 8 step 6 and "Format"): a plate is
## a thin closed slab whose face reads the plate sheet (parts/plate_sheet.gd) through the atlas UV, class 8 with the
## textured flag (UV2.x + 16: vehicle_p draws the atlas near the camera, the vertex colour, the plate's mean, past
## 16 m); the badge is the sheet's word mark on a 2 mm slab, cut out by the atlas alpha (UV2.x + 48: textured and cut),
## its sides on a clear texel so only the letters show near; class 3 (bright metal).
## spec: {idx, centre (pack space, the face's centre), dir (the face's outward normal, +-Z), size: [w, h] (m),
##        thick (m), kind: plate | badge, cell: the sheet cell of a badge (badge: KHATARA, word: BICHHOO, mark: the
##        Mahabali mark; maroota: the Maroota mark of the imported family cars, P2-535; mark_cap: the Mahabali mark on an opaque disc, a steering hub's cover, P2-638; P2-344 round 2), bend (P2-467: level 0 a 5 cm grid that the dents bend; the imported packs'
##        marks, pack_import.gd: the code-built fixtures keep the slab inside their budgets)}. Answers {levels: [4 level arrays], tris}. Levels 1 and 2 an untextured
## slab, level 3 the same (the far proxy keeps the plate's white). No class_name: loaded by path.
extends RefCounted

const Geo := preload("res://vehicles/platform/pack_geo.gd")
const Sheet := preload("res://vehicles/platform/body/parts/plate_sheet.gd")

const CLS_PLATE := 8
const CLS_METAL := 3
const TEXTURED := 16
const CUT := 32
## A clear texel of the sheet (alpha 0): the badge's sides.
const CLEAR_UV := Vector2(250.5 / Sheet.W, 62.5 / Sheet.H)
const COL_PLATE := Color(0.88, 0.88, 0.85)
## A white texel of the plate cell (under the number, inside the rim).
const PLATE_WHITE_UV := Vector2(104.5 / Sheet.W, 44.5 / Sheet.H)
const COL_RIM := Color(0.12, 0.12, 0.13)
const COL_BADGE := Color(0.8, 0.81, 0.82)
## The face grid's cell at level 0 (m, P2-467: the plate bends with the dents).
const BEND_CELL := 0.05


static func build(spec: Dictionary) -> Dictionary:
	var levels := []
	for lv in 4:
		var g := Geo.new()
		g.set_part(int(spec.idx), 0.0, 0)
		var c: Vector3 = spec.centre
		var out: Vector3 = spec.dir
		# the builder's frame: x across the face (to the car's right seen from behind the face), y up, z out
		var zax := out.normalized()
		var xax := Vector3.UP.cross(zax).normalized() * -1.0
		var yax := xax.cross(zax).normalized()
		g.xf = Transform3D(Basis(xax, yax, zax), c)
		var sz: Array = spec.size
		var hw := float(sz[0]) * 0.5
		var hh := float(sz[1]) * 0.5
		var t := float(spec.get("thick", 0.004))
		var badge := str(spec.get("kind", "plate")) == "badge"
		_slab(g, hw, hh, t, badge, lv == 0, str(spec.get("cell", "badge")), lv == 0 and bool(spec.get("bend", false)))
		levels.append(g.arrays())
	return {"levels": levels, "tris": (levels[0].idx as PackedInt32Array).size() / 3}


## A closed slab from z -t to 0 (the face at z 0, facing +z in the builder's frame), its face mapped onto the sheet's
## cell when `tex`. With `bend` (level 0 of a mark on an imported pack, spec `bend`) the face, the back and the sides are
## a grid of about 5 cm (P2-467): the dents
## move each vertex by the field at its point, so a plate on a crushed bumper bends with it instead of staying a flat
## card over the folds (the sides share the face's edge points, so the slab stays closed when it bends).
static func _slab(g: Geo, hw: float, hh: float, t: float, badge: bool, tex: bool, cell_name := "badge", bend := false) -> void:
	var cells := {"badge": Sheet.BADGE, "word": Sheet.WORD, "mark": Sheet.MARK, "maroota": Sheet.MAROOTA, "mark_cap": Sheet.MARK_CAP}
	var cell := Sheet.uv_rect(cells.get(cell_name, Sheet.BADGE) if badge else Sheet.PLATE)
	var cls := CLS_METAL if badge else CLS_PLATE
	var flag := (TEXTURED + (CUT if badge else 0)) if tex else 0
	var col := COL_BADGE if badge else COL_PLATE
	var nx := clampi(roundi(2.0 * hw / BEND_CELL), 1, 12) if bend else 1
	var ny := clampi(roundi(2.0 * hh / BEND_CELL), 1, 4) if bend else 1
	var pts := []
	for j in ny + 1:
		for i in nx + 1:
			pts.append(Vector2(lerpf(-hw, hw, float(i) / nx), lerpf(-hh, hh, float(j) / ny)))
	# the face
	g.set_paint(col, cls + flag, 1.0)
	var face := []
	for q: Vector2 in pts:
		# u across the face from its left as seen from outside (the builder's -x), v down from the top
		g.uv = Vector2(cell.position.x + cell.size.x * (0.5 - q.x / (2.0 * hw)), cell.position.y + cell.size.y * (0.5 - q.y / (2.0 * hh)))
		face.append(g.vert(Vector3(q.x, q.y, 0.0), Vector3.BACK))
	for j in ny:
		for i in nx:
			var a := j * (nx + 1) + i
			g.tri(face[a], face[a + 1], face[a + nx + 2], Vector3.BACK)
			g.tri(face[a], face[a + nx + 2], face[a + nx + 1], Vector3.BACK)
	# the back and the sides: the badge's on a clear texel, cut; the plate's on a white texel of its own cell with the
	# face's class and flags (one class over the slab: its edges never flicker between two codes)
	g.uv = CLEAR_UV if badge else PLATE_WHITE_UV
	g.set_paint(col if badge else COL_PLATE, cls + flag, 0.8)
	var back := []
	for q: Vector2 in pts:
		back.append(g.vert(Vector3(q.x, q.y, -t), Vector3.FORWARD))
	for j in ny:
		for i in nx:
			var a := j * (nx + 1) + i
			g.tri(back[a], back[a + nx + 2], back[a + 1], Vector3.FORWARD)
			g.tri(back[a], back[a + nx + 1], back[a + nx + 2], Vector3.FORWARD)
	# the rim, round the corners in the old order (bottom left to right, up the right, the top back, down the left)
	var ring := []
	for i in nx:
		ring.append(pts[i])
	for j in ny:
		ring.append(pts[j * (nx + 1) + nx])
	for i in nx:
		ring.append(pts[ny * (nx + 1) + nx - i])
	for j in ny:
		ring.append(pts[(ny - j) * (nx + 1)])
	var rn := ring.size()
	for e in rn:
		var a: Vector2 = ring[e]
		var b: Vector2 = ring[(e + 1) % rn]
		var n := Vector3(0.0, -1.0, 0.0)
		if absf(a.x - b.x) < 1e-6:
			n = Vector3(signf(a.x), 0.0, 0.0)
		elif b.x < a.x:
			n = Vector3(0.0, 1.0, 0.0)
		g.quad(Vector3(a.x, a.y, 0.0), Vector3(b.x, b.y, 0.0), Vector3(b.x, b.y, -t), Vector3(a.x, a.y, -t), n)
	g.uv = Vector2.ZERO
