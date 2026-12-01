## The old city trim sheet on facade pieces (P2-747, from P2-746's test bay, game/world/props/kinds/trim_test_bay.gd):
## mouldings as flat faces mapped onto the sheet's rows (game/assets/trims/old_city/rows.json: v range and real height),
## in metres along the sheet (512 px a metre), the relief from the sheet's normal. In the prop frame: the front is -Z,
## the wall face at z `wall` (negative, in front of the piece's back), x along the bay. Static, build time only.
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const ROWS_JSON := "res://assets/trims/old_city/rows.json"
## the chamfer of a moulding's long arrises (no razor edge; the sheet's normal rounds them further)
const C := 0.012

static var _rows := {}


static func rows() -> Dictionary:
	if not _rows.is_empty():
		return _rows
	var f := FileAccess.open(ROWS_JSON, FileAccess.READ)
	if f == null:
		push_warning("facade_trim: no %s (run node tools/assets/trim_bake.mjs)" % ROWS_JSON)
		return {}
	var d: Dictionary = JSON.parse_string(f.get_as_text())
	for r: Dictionary in d.get("rows", []):
		_rows[str(r.id)] = r
	_rows["_sheet_m"] = float((d.get("sheet", {}) as Dictionary).get("sheet_m", 4.0))
	return _rows


static func _v(r: Dictionary, t: float) -> float:
	var v: Array = r.v
	return float(v[1]) - t / float(r.h_m) * (float(v[1]) - float(v[0]))


## A moulding of row `id` along x from x0 to x1, from t0 to t1 up the row, its foot at y0 + t0, its face at z `zf` and
## its top, soffit and ends back to z `back` (the wall face it stands on). Mapped in metres from u0 (x = u0 is u 0).
static func strip(m: PM, id: String, x0: float, x1: float, y0: float, t0: float, t1: float, zf: float, back: float, u0 := 1.5) -> void:
	var rs := rows()
	if not rs.has(id):
		return
	var r: Dictionary = rs[id]
	var s: float = rs["_sheet_m"]
	var c := minf(C, minf((t1 - t0) * 0.3, (back - zf) * 0.3))
	var ya := y0 + t0
	var yb := y0 + t1
	var va := _v(r, t1)
	var vb := _v(r, t0)
	var vca := _v(r, t1 - c)
	var vcb := _v(r, t0 + c)
	var ua := (u0 - x1) / s
	var ub := (u0 - x0) / s
	var w := ub - ua
	var dv := 0.004
	var zc := zf + c
	m.picture(Vector3(x1, ya + c, zf), Vector3(x0, ya + c, zf), Vector3(x0, yb - c, zf), Vector3(x1, yb - c, zf), Vector3.FORWARD, Rect2(ua, vca, w, vcb - vca))
	var up := Vector3(0.0, 1.0, -1.0).normalized()
	var dn := Vector3(0.0, -1.0, -1.0).normalized()
	m.picture(Vector3(x1, yb - c, zf), Vector3(x0, yb - c, zf), Vector3(x0, yb, zc), Vector3(x1, yb, zc), up, Rect2(ua, va, w, vca - va))
	m.picture(Vector3(x1, ya, zc), Vector3(x0, ya, zc), Vector3(x0, ya + c, zf), Vector3(x1, ya + c, zf), dn, Rect2(ua, vcb, w, vb - vcb))
	m.picture(Vector3(x1, yb, zc), Vector3(x0, yb, zc), Vector3(x0, yb, back), Vector3(x1, yb, back), Vector3.UP, Rect2(ua, maxf(va - dv, 0.0), w, dv))
	m.picture(Vector3(x1, ya, back), Vector3(x0, ya, back), Vector3(x0, ya, zc), Vector3(x1, ya, zc), Vector3.DOWN, Rect2(ua, vb, w, dv))
	for sx: float in [x0, x1]:
		var nrm := Vector3.LEFT if sx == x0 else Vector3.RIGHT
		var uu := (ub if sx == x0 else ua)
		var du := (back - zf) / s
		var pts := [Vector3(sx, ya, back), Vector3(sx, ya, zc), Vector3(sx, ya + c, zf), Vector3(sx, yb - c, zf), Vector3(sx, yb, zc), Vector3(sx, yb, back)]
		var ix := []
		for q: Vector3 in pts:
			ix.append(m.vert(q, nrm, Vector2(uu + (q.z - zf) / (back - zf) * du, _v(r, q.y - y0))))
		for k in range(1, pts.size() - 1):
			if sx == x0:
				m.tri_i(ix[0], ix[k + 1], ix[k])
			else:
				m.tri_i(ix[0], ix[k], ix[k + 1])


## An upright member from row `id` (a jamb): its left edge at x0, from y0 to y1, the row's height across it, its face
## at `zf`, its sides back to `back`.
static func jamb(m: PM, id: String, x0: float, y0: float, y1: float, zf: float, back: float) -> void:
	var rs := rows()
	if not rs.has(id):
		return
	var r: Dictionary = rs[id]
	var s: float = rs["_sheet_m"]
	var w := float(r.h_m)
	var v: Array = r.v
	var ua := y0 / s
	var ub := y1 / s
	var bl := m.vert(Vector3(x0 + w, y0, zf), Vector3.FORWARD, Vector2(ua, float(v[1])))
	var br := m.vert(Vector3(x0, y0, zf), Vector3.FORWARD, Vector2(ua, float(v[0])))
	var tr := m.vert(Vector3(x0, y1, zf), Vector3.FORWARD, Vector2(ub, float(v[0])))
	var tl := m.vert(Vector3(x0 + w, y1, zf), Vector3.FORWARD, Vector2(ub, float(v[1])))
	m.tri_i(bl, br, tr)
	m.tri_i(bl, tr, tl)
	m.picture(Vector3(x0, y0, zf), Vector3(x0, y0, back), Vector3(x0, y1, back), Vector3(x0, y1, zf), Vector3.LEFT, Rect2(ua, float(v[0]), ub - ua, 0.004))
	m.picture(Vector3(x0 + w, y0, back), Vector3(x0 + w, y0, zf), Vector3(x0 + w, y1, zf), Vector3(x0 + w, y1, back), Vector3.RIGHT, Rect2(ua, float(v[1]) - 0.004, ub - ua, 0.004))


## The wall of a bay with one opening: four slabs round the hole (x0..x1, y0..y1), from z `back` to z `face`.
static func wall_round(m: PM, hw: float, h: float, x0: float, x1: float, y0: float, y1: float, face: float, back: float, e := 0.01) -> void:
	m.box(Vector3(-hw, 0.0, face), Vector3(x0, h, back), e)
	m.box(Vector3(x1, 0.0, face), Vector3(hw, h, back), e)
	if y0 > 0.0:
		m.box(Vector3(x0, 0.0, face), Vector3(x1, y0, back), 0.0)
	m.box(Vector3(x0, y1, face), Vector3(x1, h, back), 0.0)
