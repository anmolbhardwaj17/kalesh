## The old city trim sheet's test bay (P2-746, content pilot; tools/assets/trim_bake.mjs): one 3 m bay of an old city
## front, lime washed, standing in the props test street so the sheet is seen on a real piece at 2 m by day. Its
## mouldings are flat faces mapped onto the sheet's rows (rows.json: v range and real height), the relief is the
## sheet's normal: the red sandstone plinth (kursi, 0.6 m, standing 7.5 cm proud), a stone sill and lintel round
## a pair of closed wooden window shutters in their frame, the lime cornice with its brackets over the ground floor
## (0.56 m, its drip slab 0.26 m out), the parapet and its cement coping on top. Every trim face is in metres on its
## row (512 px a metre), so the sheet's density holds on the piece. A test piece: the facade pieces of the pilot
## (P2-747 onward) are built the same way.
## Wear recipe (old city, heavy): soot and dust packed under the cornice and the sill drips, streaks running down from
## them, worn lighter arrises, splash and damp up the plinth from the ground (the sheet's maps; the library plaster's
## contact layer at the foot).
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const SOURCE := "code_model"
## three levels in the medium prop budget (FIDELITY_BAR row 2: 2,000 / 800 / 200 triangles)
const LOD_M := [25.0, 70.0, 180.0]
const SHADOW := [true, true, false]
const SHEET := "old_city"
const ROWS_JSON := "res://assets/trims/old_city/rows.json"
const TRIM_SHEET := {"sheet": SHEET, "slots": ["trim_old_city"]}
const OPTS := {
	"trim_old_city": {"wear": 0.55, "contact": 4},
	"kit_limewash": {"wear": 0.6, "contact": 4, "use_color": 1},
	"wood_plank": {"wear": 0.6, "piece": [1.1, 0.14], "tone": Color("#4f6b4a"), "tone2": Color("#6b4e36")},
}
const COLLISION := {"shape": "box", "size": [3.0, 4.42, 0.52], "centre": [0.0, 2.21, 0.07]}
## Half the bay's width, the wall's thickness, the parapet's top.
const HW := 1.5
const T := 0.23
const TOP := 4.2
const LIME := Color("#d6c6a4")

static var _rows := {}


static func build(lod: int) -> PM:
	var m := PM.new()
	var rows := _load_rows()
	# the wall, lime washed: the ground floor and the first floor in one slab, its parapet over the cornice
	m.use("kit_limewash", LIME)
	m.box(Vector3(-HW, 0.6, 0.0), Vector3(HW, TOP, T), 0.012 if lod < 2 else 0.0)
	m.use("trim_old_city")
	_strip(m, rows, "plinth", -HW, HW, 0.0, 0.0, 0.6, -0.075)
	if lod == 2:
		# far off (70 m on): the cornice as one block, no coping
		_strip(m, rows, "cornice", -HW, HW, 3.0, 0.0, 0.56, -0.2)
		return m
	_strip(m, rows, "cornice", -HW, HW, 3.0, 0.0, 0.24, -0.12)
	_strip(m, rows, "cornice", -HW, HW, 3.0, 0.24, 0.56, -0.26)
	_strip(m, rows, "parapet_coping", -HW - 0.02, HW + 0.02, TOP, 0.0, 0.22, -0.06, T + 0.06)
	if lod < 2:
		_strip(m, rows, "sill", -0.72, 0.72, 1.05, 0.0, 0.14, -0.07)
		_strip(m, rows, "lintel", -0.75, 0.75, 2.3, 0.0, 0.24, -0.045)
	if lod == 0:
		_strip(m, rows, "string_course", -HW, HW, 3.56, 0.0, 0.18, -0.05)
		# the window frame round the shutters: a head, a foot and two jambs (the jambs take the row upright)
		_strip(m, rows, "window_frame", -0.6, 0.6, 2.18, 0.0, 0.12, -0.035)
		_strip(m, rows, "window_frame", -0.6, 0.6, 1.19, 0.0, 0.12, -0.035)
		_jamb(m, rows, "window_frame", -0.6, 1.31, 2.18, -0.035)
		_jamb(m, rows, "window_frame", 0.48, 1.31, 2.18, -0.035)
	if lod < 2:
		# the closed shutters, two leaves of painted planks set 2 cm behind the frame's face
		m.use("wood_plank", Color("#4f6b4a"))
		m.box(Vector3(-0.48, 1.31, -0.015), Vector3(-0.005, 2.18, 0.0), 0.004)
		m.box(Vector3(0.005, 1.31, -0.015), Vector3(0.48, 2.18, 0.0), 0.004)
	return m


static func _load_rows() -> Dictionary:
	if not _rows.is_empty():
		return _rows
	var f := FileAccess.open(ROWS_JSON, FileAccess.READ)
	if f == null:
		push_warning("trim_test_bay: no %s (run node tools/assets/trim_bake.mjs)" % ROWS_JSON)
		return {}
	var d: Dictionary = JSON.parse_string(f.get_as_text())
	for r: Dictionary in d.get("rows", []):
		_rows[str(r.id)] = r
	_rows["_sheet_m"] = float((d.get("sheet", {}) as Dictionary).get("sheet_m", 4.0))
	return _rows


## The sheet's v of a height `t` up a row (the row's foot is its bottom edge, v1).
static func _v(r: Dictionary, t: float) -> float:
	var v: Array = r.v
	return float(v[1]) - t / float(r.h_m) * (float(v[1]) - float(v[0]))


## A moulding along x from x0 to x1: the part of row `id` from t0 to t1 up it, its foot at y0 + t0, its face at z `zf`
## (in front of the wall, -Z), with its top, its soffit and its two ends back to the wall (or to `back`), each mapped
## onto the row in metres (the top and soffit onto a sliver at the row's edge, the ends onto a sliver of the row). The
## face's long arrises are chamfered by C (no razor edge; the sheet's normal rounds them further).
const C := 0.012


static func _strip(m: PM, rows: Dictionary, id: String, x0: float, x1: float, y0: float, t0: float, t1: float, zf: float, back := 0.0) -> void:
	if not rows.has(id):
		return
	var r: Dictionary = rows[id]
	var s: float = rows["_sheet_m"]
	var c := minf(C, minf((t1 - t0) * 0.3, (back - zf) * 0.3))
	var ya := y0 + t0
	var yb := y0 + t1
	var va := _v(r, t1)
	var vb := _v(r, t0)
	var vca := _v(r, t1 - c)
	var vcb := _v(r, t0 + c)
	# u in metres along the sheet from the bay's left (viewer's left is +X), so the sheet runs on across bays
	var ua := (HW - x1) / s
	var ub := (HW - x0) / s
	var w := ub - ua
	var dv := 0.004
	var zc := zf + c
	# the face, its two chamfers (on the row's own edge pixels), the top and the soffit back to the wall
	m.picture(Vector3(x1, ya + c, zf), Vector3(x0, ya + c, zf), Vector3(x0, yb - c, zf), Vector3(x1, yb - c, zf), Vector3.FORWARD, Rect2(ua, vca, w, vcb - vca))
	var up := Vector3(0.0, 1.0, -1.0).normalized()
	var dn := Vector3(0.0, -1.0, -1.0).normalized()
	m.picture(Vector3(x1, yb - c, zf), Vector3(x0, yb - c, zf), Vector3(x0, yb, zc), Vector3(x1, yb, zc), up, Rect2(ua, va, w, vca - va))
	m.picture(Vector3(x1, ya, zc), Vector3(x0, ya, zc), Vector3(x0, ya + c, zf), Vector3(x1, ya + c, zf), dn, Rect2(ua, vcb, w, vb - vcb))
	m.picture(Vector3(x1, yb, zc), Vector3(x0, yb, zc), Vector3(x0, yb, back), Vector3(x1, yb, back), Vector3.UP, Rect2(ua, maxf(va - dv, 0.0), w, dv))
	m.picture(Vector3(x1, ya, back), Vector3(x0, ya, back), Vector3(x0, ya, zc), Vector3(x1, ya, zc), Vector3.DOWN, Rect2(ua, vb, w, dv))
	# the ends: the section (face, chamfers, top and soffit back to the wall) on a sliver of the row
	for sx: float in [x0, x1]:
		var nrm := Vector3.LEFT if sx == x0 else Vector3.RIGHT
		var u0 := (ub if sx == x0 else ua)
		var du := (back - zf) / s
		var pts := [Vector3(sx, ya, back), Vector3(sx, ya, zc), Vector3(sx, ya + c, zf), Vector3(sx, yb - c, zf), Vector3(sx, yb, zc), Vector3(sx, yb, back)]
		var ix := []
		for q: Vector3 in pts:
			ix.append(m.vert(q, nrm, Vector2(u0 + (q.z - zf) / (back - zf) * du, _v(r, q.y - y0))))
		for k in range(1, pts.size() - 1):
			m.tri_i(ix[0], ix[k], ix[k + 1])


## An upright member from row `id` (a jamb): its left edge at x0, from y0 to y1, the row's height across it, its face
## at `zf`. The row runs up the member (u along y), its foot (v1) on the member's left.
static func _jamb(m: PM, rows: Dictionary, id: String, x0: float, y0: float, y1: float, zf: float) -> void:
	if not rows.has(id):
		return
	var r: Dictionary = rows[id]
	var s: float = rows["_sheet_m"]
	var w := float(r.h_m)
	var v: Array = r.v
	var ua := y0 / s
	var ub := y1 / s
	# corners as the viewer sees them (left is +X): the row's head (v0) on the viewer's right (x0), its foot on the left
	var bl := m.vert(Vector3(x0 + w, y0, zf), Vector3.FORWARD, Vector2(ua, float(v[1])))
	var br := m.vert(Vector3(x0, y0, zf), Vector3.FORWARD, Vector2(ua, float(v[0])))
	var tr := m.vert(Vector3(x0, y1, zf), Vector3.FORWARD, Vector2(ub, float(v[0])))
	var tl := m.vert(Vector3(x0 + w, y1, zf), Vector3.FORWARD, Vector2(ub, float(v[1])))
	m.tri_i(bl, br, tr)
	m.tri_i(bl, tr, tl)
	# the jamb's two sides back to the wall
	m.picture(Vector3(x0, y0, zf), Vector3(x0, y0, 0.0), Vector3(x0, y1, 0.0), Vector3(x0, y1, zf), Vector3.LEFT, Rect2(ua, float(v[0]), ub - ua, 0.004))
	m.picture(Vector3(x0 + w, y0, 0.0), Vector3(x0 + w, y0, zf), Vector3(x0 + w, y1, zf), Vector3(x0 + w, y1, 0.0), Vector3.RIGHT, Rect2(ua, float(v[1]) - 0.004, ub - ua, 0.004))
