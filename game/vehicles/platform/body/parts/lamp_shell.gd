## The swept outer shell of a lamp unit (P2-333 round 2, harness/design/VEHICLE_PLATFORM.md section 8 step 6): the lamp
## as the photos show it (harness/design/reference/reality/veh_lamp_head, veh_lamp_tail), a swept outline that follows
## the body round its corner, not a box of bowls. Laid on the skin by a sampler, so any body can use it:
## - the housing: a dark backing BACK_OFF proud of the skin over the whole outline, open over the pocket (the bowls and
##   projector of lamp.gd stay in it and give the unit its depth) with a skirt down into the pocket, and a dark wall
##   round the outline from just under the skin to just over the lens;
## - strips: closed ribbons STRIP_OFF proud of the skin along a polyline (a light signature, a light bar, a chrome
##   line), walls and end caps down to dark feet on the housing so they read thick; `chevrons` make a row of slanted
##   LED bars the same way;
## - the lens: one clear or tinted sheet LENS_OFF proud of the skin (a slight bulge), LENS_INSET inside the wall, the
##   glass part of the unit, closed by a short dark rim; it touches no body surface (glass and body are two meshes).
## spec.shell: {cols: [[x, y_bot, y_top], ...] (the outline as columns, right side x, inner end first), hole: {x, y}
##   (the pocket's rect, right side), backing: "#rrggbb", tint: clear | red | amber, step: [flat, corner] (column
##   spacing on the flat face and past `corner_x`), corner_x, strips: [{pts: [[x, y], ...], w, colour, cls, role,
##   seg_m}], chevrons: {x: [lo, hi], n, slant, w, inset, colour, cls, role}}.
## spec.sx: 1 right, -1 left (x is mirrored here); spec.end: nose | tail; spec.skin: Callable(x, y) -> Vector3, the
## skin's point at (x, y) seen along z from outside (z NAN when it misses; fit.gd samples the parent part and the
## shell's `skin` parts, `{s}` the side letter, so a unit wraps over the panel gap onto a wing). Pack space: x right, y up, z back.
## No class_name: loaded by path.
extends RefCounted

const Geo := preload("res://vehicles/platform/pack_geo.gd")

const BACK_OFF := 0.006
const STRIP_OFF := 0.009
const LENS_OFF := 0.0145
## The lens sits this far inside the housing wall, and its dark rim goes this far down from it (3 mm clear of the
## strips); the wall stands WALL_UP over the lens.
const LENS_INSET := 0.0035
const LENS_RIM := 0.0025
const WALL_UP := 0.0008
## The skirt round the pocket goes this far into it.
const SKIRT := 0.008
const LENS_BULGE := 0.003
const SINK := 0.002
## The lens sheet's rows across the outline (bottom to top): one row, the lens follows the skin.
const LENS_TV := [0.0, 1.0]
const NORMAL_STEP := 0.008
const COL_BEZEL := Color(0.035, 0.037, 0.04)
const LENS_CLS := {"clear": 5, "red": 6, "amber": 7}
const COL_LENS := {"clear": Color(0.9, 0.92, 0.94), "red": Color(0.75, 0.04, 0.03), "amber": Color(0.95, 0.55, 0.05)}


## A skin sample with its outward normal: {p, n}, or {} when the skin is missed.
class SkinSampler:
	var fn: Callable
	var want := -1.0
	var sx := 1.0
	var cache := {}

	func at(x: float, y: float) -> Dictionary:
		var k := Vector2(snappedf(x, 1e-5), snappedf(y, 1e-5))
		if cache.has(k):
			return cache[k]
		var p: Vector3 = fn.call(x, y)
		var out := {}
		if not is_nan(p.z):
			var e: float = 0.008
			var px: Vector3 = fn.call(x + e, y)
			var mx: Vector3 = fn.call(x - e, y)
			var py: Vector3 = fn.call(x, y + e)
			var my: Vector3 = fn.call(x, y - e)
			var dx := (px - mx) if not (is_nan(px.z) or is_nan(mx.z)) else ((px - p) if not is_nan(px.z) else (p - mx))
			var dy := (py - my) if not (is_nan(py.z) or is_nan(my.z)) else ((py - p) if not is_nan(py.z) else (p - my))
			var n := dx.cross(dy).normalized()
			if is_nan(n.x) or n.length_squared() < 0.5:
				n = Vector3(0.0, 0.0, want)
			if n.z * want < 0.0:
				n = -n
			out = {"p": p, "n": n}
		cache[k] = out
		return out

	## The point `off` proud of the skin at (x, y) (right side x, mirrored by sx).
	func up(x: float, y: float, off: float) -> Vector3:
		var s := at(x * sx, y)
		if s.is_empty():
			return Vector3(x * sx, y, NAN)
		return (s.p as Vector3) + (s.n as Vector3) * off

	func normal(x: float, y: float) -> Vector3:
		var s := at(x * sx, y)
		return Vector3(0.0, 0.0, want) if s.is_empty() else s.n


static func skin_of(spec: Dictionary) -> SkinSampler:
	var s := SkinSampler.new()
	s.fn = spec.skin
	s.want = -1.0 if str(spec.end) == "nose" else 1.0
	s.sx = float(spec.get("sx", 1.0))
	return s


## The outline's columns resampled: spacing step[0] on the flat face, step[1] past corner_x, corner_x and the hole's
## x edges kept as columns.
static func columns(sh: Dictionary) -> Array:
	var src: Array = sh.cols
	var step: Array = sh.get("step", [0.06, 0.03])
	var cx := float(sh.get("corner_x", 0.5))
	var xs := []
	for c: Array in src:
		xs.append(float(c[0]))
	var out := []
	for i in src.size() - 1:
		var a: Array = src[i]
		var b: Array = src[i + 1]
		var x0 := float(a[0])
		var x1 := float(b[0])
		var cuts := [x0]
		var inner := [cx]
		if sh.has("hole"):
			inner.append_array(sh.hole.x)
		inner.sort()
		for hx: float in inner:
			if hx > x0 + 1e-4 and hx < x1 - 1e-4:
				cuts.append(hx)
		cuts.append(x1)
		for k in cuts.size() - 1:
			var u0: float = cuts[k]
			var u1: float = cuts[k + 1]
			var st := float(step[1]) if (u0 + u1) * 0.5 > cx else float(step[0])
			var n := maxi(1, ceili((u1 - u0) / st - 1e-3))
			for s in n:
				var x := lerpf(u0, u1, float(s) / n)
				var t := (x - x0) / maxf(x1 - x0, 1e-6)
				out.append([x, lerpf(float(a[1]), float(b[1]), t), lerpf(float(a[2]), float(b[2]), t)])
	var last: Array = src[src.size() - 1]
	out.append([float(last[0]), float(last[1]), float(last[2])])
	return out


## The four y samples of a column: its bottom, the hole's bottom and top (clamped in), its top; evenly where the
## column is short or there is no hole.
static func rows(c: Array, hole: Variant) -> Array:
	var y0 := float(c[1])
	var y1 := float(c[2])
	var h := y1 - y0
	if hole == null or h < 0.03:
		return [y0, lerpf(y0, y1, 1.0 / 3.0), lerpf(y0, y1, 2.0 / 3.0), y1]
	var a := clampf(float(hole.y[0]), y0 + 0.006, y1 - 0.012)
	var b := clampf(float(hole.y[1]), a + 0.006, y1 - 0.006)
	return [y0, a, b, y1]


static func _in_hole(x: float, hole: Variant) -> bool:
	return hole != null and x >= float(hole.x[0]) - 1e-5 and x <= float(hole.x[1]) + 1e-5


## Level 0: the housing and strips into `g` (the lamp part), the lens into `l` (the lens part).
static func build(g: Geo, l: Geo, spec: Dictionary) -> void:
	var sh: Dictionary = spec.shell
	var sk := skin_of(spec)
	var cols := columns(sh)
	var hole: Variant = sh.get("hole", null)
	var out := Vector3(0.0, 0.0, sk.want)
	var old_xf := g.xf
	g.xf = Transform3D.IDENTITY
	l.xf = Transform3D.IDENTITY
	var pid := g.part_id
	# the backing: dark, open over the pocket
	g.set_part(pid, 0.0, 0)
	g.set_paint(Color(str(sh.get("backing", "#121315"))), 2, 0.55)
	var grid := []
	for c: Array in cols:
		var row := []
		var ys := rows(c, hole)
		ys.append((float(c[1]) + float(c[2])) * 0.5)
		for y: float in ys:
			row.append(g.vert(sk.up(float(c[0]), y, BACK_OFF), sk.normal(float(c[0]), y)))
		grid.append(row)
	for i in cols.size() - 1:
		var open: bool = _in_hole(float(cols[i][0]), hole) and _in_hole(float(cols[i + 1][0]), hole)
		if open:
			_quad(g, grid[i][0], grid[i + 1][0], grid[i + 1][1], grid[i][1], out)
			_quad(g, grid[i][2], grid[i + 1][2], grid[i + 1][3], grid[i][3], out)
		elif float(cols[i + 1][0]) <= float(sh.get("corner_x", 0.5)) + 1e-5:
			# off the pocket on the flat face one quad spans the column (its rows lie on the column's straight line)
			_quad(g, grid[i][0], grid[i + 1][0], grid[i + 1][3], grid[i][3], out)
		else:
			# round the corner the skin curves up and down too: two quads, split at the middle row, so no chord sags
			_quad(g, grid[i][0], grid[i + 1][0], grid[i + 1][4], grid[i][4], out)
			_quad(g, grid[i][4], grid[i + 1][4], grid[i + 1][3], grid[i][3], out)
	# the skirt: from the backing's edge over the pocket down into it, so the pocket's rolled rim never shows
	if hole != null:
		var hr: Array[Vector2] = []
		var hx := []
		for c: Array in cols:
			if _in_hole(float(c[0]), hole):
				hx.append(float(c[0]))
		for x: float in hx:
			hr.append(Vector2(x, float(hole.y[0])))
		for k in range(hx.size() - 1, -1, -1):
			hr.append(Vector2(hx[k], float(hole.y[1])))
		var skirt: Array[Vector2] = hr
		_wall(g, sk, skirt, -SKIRT, BACK_OFF, true)
	# the strips and the LED bars
	for st: Dictionary in sh.get("strips", []):
		var sd := st.duplicate()
		sd["corner_x"] = float(sh.get("corner_x", 0.5))
		_strip(g, sk, pid, sd)
	if sh.has("chevrons"):
		for st: Dictionary in chevrons(sh.chevrons, cols):
			_strip(g, sk, pid, st)
	# the housing wall: dark, round the outline from under the skin to just over the lens's rim (the housing and the
	# skin are one mesh, so they meet without flicker)
	g.set_part(pid, 0.0, 0)
	g.set_paint(COL_BEZEL, 2, 0.4)
	_wall(g, sk, _ring(cols), -SINK, LENS_OFF + WALL_UP)
	g.xf = old_xf
	# the lens: one sheet over the outline inset LENS_INSET inside the housing wall (it touches no body surface: the
	# glass and the body draw as two meshes, so a contact between them would flicker), a slight bulge, closed by its
	# own short dark rim
	var lc := lens_cols(cols)
	var tint := str(sh.get("tint", "clear"))
	l.set_paint(COL_LENS[tint], LENS_CLS[tint], 1.0)
	l.set_part(l.part_id, 0.0, int(sh.get("lens_role", 0)))
	var lg := []
	var nc := lc.size()
	for i in nc:
		var c: Array = lc[i]
		var row := []
		var tu := float(i) / maxf(nc - 1, 1)
		for j in LENS_TV.size():
			var tv: float = LENS_TV[j]
			var y := lerpf(float(c[1]), float(c[2]), tv)
			var bul := LENS_BULGE * sin(PI * tv) * sin(PI * clampf(tu * 1.3, 0.0, 1.0))
			row.append(l.vert(sk.up(float(c[0]), y, LENS_OFF + bul), sk.normal(float(c[0]), y)))
		lg.append(row)
	for i in nc - 1:
		for j in LENS_TV.size() - 1:
			_quad(l, lg[i][j], lg[i + 1][j], lg[i + 1][j + 1], lg[i][j + 1], out)
	l.set_paint(COL_BEZEL, 2, 0.4)
	l.set_part(l.part_id, 0.0, 0)
	_wall(l, sk, _ring(lc), LENS_OFF - LENS_RIM, LENS_OFF)


## The lens's columns: the outline's inset by LENS_INSET (ends and sides), columns too short for it dropped.
static func lens_cols(cols: Array) -> Array:
	var x0 := float(cols[0][0]) + LENS_INSET
	var x1 := float(cols[cols.size() - 1][0]) - LENS_INSET
	var out := []
	var xs := [x0]
	for c: Array in cols:
		if float(c[0]) > x0 + 0.004 and float(c[0]) < x1 - 0.004:
			xs.append(float(c[0]))
	xs.append(x1)
	for x: float in xs:
		var c := _col_at(cols, x)
		var y0 := float(c[1]) + LENS_INSET
		var y1 := float(c[2]) - LENS_INSET
		if y1 - y0 < 0.004:
			var m := (y0 + y1) * 0.5
			y0 = m - 0.002
			y1 = m + 0.002
		out.append([x, y0, y1])
	return out


## A dark wall round a ring of outline points (right side x) from `lo` to `hi` proud of the skin, facing out (in).
static func _wall(g: Geo, sk: SkinSampler, ring: Array[Vector2], lo: float, hi: float, inward := false) -> void:
	var ctr := Vector2.ZERO
	for q: Vector2 in ring:
		ctr += q
	ctr /= ring.size()
	for k in ring.size():
		var a: Vector2 = ring[k]
		var b: Vector2 = ring[(k + 1) % ring.size()]
		if a.distance_to(b) < 1e-4:
			continue
		var m := (a + b) * 0.5
		var hint := Vector3((m.x - ctr.x) * sk.sx, m.y - ctr.y, 0.0).normalized() * (-1.0 if inward else 1.0)
		var ia := g.vert(sk.up(a.x, a.y, lo), hint)
		var ib := g.vert(sk.up(b.x, b.y, lo), hint)
		var ja := g.vert(sk.up(a.x, a.y, hi), hint)
		var jb := g.vert(sk.up(b.x, b.y, hi), hint)
		_quad(g, ia, ib, jb, ja, hint)


## The far levels: one coarse sheet in the lens's colour (the lamp class, so it glows at night on a traffic car) over
## every `every`th column, 6 mm proud.
static func far(g: Geo, spec: Dictionary, lv: int) -> void:
	var sh: Dictionary = spec.shell
	var sk := skin_of(spec)
	var cols := columns(sh)
	var pick := []
	var every := 2 if lv == 1 else 4
	for i in cols.size():
		if i % every == 0 or i == cols.size() - 1:
			pick.append(cols[i])
	if lv >= 3:
		pick = [cols[0], cols[cols.size() - 1]]
	var tint := str(sh.get("tint", "clear"))
	var cls := int(LENS_CLS[tint])
	var old_xf := g.xf
	g.xf = Transform3D.IDENTITY
	g.set_part(g.part_id, 0.0, 3 if tint == "red" else 1)
	g.set_paint(Color(0.6, 0.62, 0.64) if tint == "clear" else Color(COL_LENS[tint]).darkened(0.25), cls, 1.0)
	var out := Vector3(0.0, 0.0, sk.want)
	var prev := []
	for c: Array in pick:
		var row := [g.vert(sk.up(float(c[0]), float(c[1]), 0.006), sk.normal(float(c[0]), float(c[1]))),
			g.vert(sk.up(float(c[0]), float(c[2]), 0.006), sk.normal(float(c[0]), float(c[2])))]
		if not prev.is_empty():
			_quad(g, prev[0], row[0], row[1], prev[1], out)
		prev = row
	g.xf = old_xf


## The slanted LED bars as strips: n bars across x, each from the bottom to the top of the outline, leaning `slant`.
static func chevrons(ch: Dictionary, cols: Array) -> Array:
	var out := []
	var n := int(ch.n)
	var inset := float(ch.get("inset", 0.012))
	for k in n:
		var xc := lerpf(float(ch.x[0]), float(ch.x[1]), (k + 0.5) / n)
		var c := _col_at(cols, xc)
		var y0 := float(c[1]) + inset
		var y1 := float(c[2]) - inset
		if y1 - y0 < 0.01:
			continue
		var s := float(ch.get("slant", 0.02)) * 0.5
		out.append({"pts": [[xc - s, y0], [xc + s, y1]], "w": float(ch.get("w", 0.008)), "colour": ch.get("colour", "#e01a10"),
			"cls": int(ch.get("cls", 6)), "role": int(ch.get("role", 3)), "seg_m": 1.0})
	return out


static func _col_at(cols: Array, x: float) -> Array:
	for i in cols.size() - 1:
		var a: Array = cols[i]
		var b: Array = cols[i + 1]
		if x >= float(a[0]) and x <= float(b[0]):
			var t := (x - float(a[0])) / maxf(float(b[0]) - float(a[0]), 1e-6)
			return [x, lerpf(float(a[1]), float(b[1]), t), lerpf(float(a[2]), float(b[2]), t)]
	return cols[0] if x < float(cols[0][0]) else cols[cols.size() - 1]


## A closed ribbon `w` wide along a polyline, STRIP_OFF proud of the skin: its front, two walls and two end caps down
## to dark feet on the housing; segments seg_m long or less past corner_x, one per polyline leg on the flat face.
static func _strip(g: Geo, sk: SkinSampler, pid: int, st: Dictionary) -> void:
	g.set_part(pid, 0.0, int(st.get("role", 0)))
	var colour := Color(str(st.get("colour", "#f2f0ea")))
	var cls := int(st.get("cls", 5))
	var src: Array = st.pts
	var pts: Array[Vector2] = []
	for i in src.size() - 1:
		var a := Vector2(float(src[i][0]), float(src[i][1]))
		var b := Vector2(float(src[i + 1][0]), float(src[i + 1][1]))
		# short segments only where the skin turns (past corner_x): a straight run on the flat face is one segment
		var sm := float(st.get("seg_m", 0.05))
		if maxf(absf(a.x), absf(b.x)) <= float(st.get("corner_x", 0.5)):
			sm = 1.0
		var n := maxi(1, ceili(a.distance_to(b) / sm))
		for s in n:
			pts.append(a.lerp(b, float(s) / n))
	pts.append(Vector2(float(src[src.size() - 1][0]), float(src[src.size() - 1][1])))
	var hw := float(st.get("w", 0.008)) * 0.5
	var out := Vector3(0.0, 0.0, sk.want)
	var foot := BACK_OFF - 0.001
	# per point: the front pair (lo, hi) and the dark feet under them on the housing
	var rows := []
	for i in pts.size():
		var t := (pts[mini(i + 1, pts.size() - 1)] - pts[maxi(i - 1, 0)]).normalized()
		var side := Vector2(-t.y, t.x)
		if side.y < 0.0 or (absf(side.y) < 1e-6 and side.x < 0.0):
			side = -side
		var lo := pts[i] - side * hw
		var hi := pts[i] + side * hw
		g.set_paint(colour, cls, 1.0)
		var f0 := g.vert(sk.up(lo.x, lo.y, STRIP_OFF), sk.normal(lo.x, lo.y))
		var f1 := g.vert(sk.up(hi.x, hi.y, STRIP_OFF), sk.normal(hi.x, hi.y))
		g.set_paint(COL_BEZEL, 2, 0.3)
		var d0 := g.vert(sk.up(lo.x, lo.y, foot), sk.normal(lo.x, lo.y))
		var d1 := g.vert(sk.up(hi.x, hi.y, foot), sk.normal(hi.x, hi.y))
		rows.append({"f0": f0, "f1": f1, "d0": d0, "d1": d1, "lo": lo, "hi": hi, "side": side})
	for i in rows.size() - 1:
		var a: Dictionary = rows[i]
		var b: Dictionary = rows[i + 1]
		_quad(g, a.f0, b.f0, b.f1, a.f1, out)
		var sd := Vector3((a.side as Vector2).x * sk.sx, (a.side as Vector2).y, 0.0)
		_quad(g, a.d0, b.d0, b.f0, a.f0, -sd)
		_quad(g, a.f1, b.f1, b.d1, a.d1, sd)
	# the end caps
	for e in 2:
		var r: Dictionary = rows[0] if e == 0 else rows[rows.size() - 1]
		var o: Dictionary = rows[1] if e == 0 else rows[rows.size() - 2]
		var dv := ((r.lo as Vector2) + (r.hi as Vector2)) * 0.5 - ((o.lo as Vector2) + (o.hi as Vector2)) * 0.5
		_quad(g, r.d0, r.f0, r.f1, r.d1, Vector3(dv.x * sk.sx, dv.y, 0.0).normalized())


## The outline's perimeter (right side x): along the bottom inner to outer, up the outer end, back along the top.
static func _ring(cols: Array) -> Array[Vector2]:
	var r: Array[Vector2] = []
	for c: Array in cols:
		r.append(Vector2(float(c[0]), float(c[1])))
	var last: Array = cols[cols.size() - 1]
	for j in range(1, LENS_TV.size()):
		r.append(Vector2(float(last[0]), lerpf(float(last[1]), float(last[2]), LENS_TV[j])))
	for i in range(cols.size() - 2, -1, -1):
		r.append(Vector2(float(cols[i][0]), float(cols[i][2])))
	var first: Array = cols[0]
	for j in range(LENS_TV.size() - 2, 0, -1):
		r.append(Vector2(float(first[0]), lerpf(float(first[1]), float(first[2]), LENS_TV[j])))
	return r


static func _quad(g: Geo, a: int, b: int, c: int, d: int, hint: Vector3) -> void:
	var va := g.verts[a]
	var vc := g.verts[c]
	if is_nan(va.z) or is_nan(vc.z) or is_nan(g.verts[b].z) or is_nan(g.verts[d].z):
		return
	if (g.verts[b] - va).cross(vc - va).length() > 1e-9:
		g.tri(a, b, c, hint)
	if (vc - va).cross(g.verts[d] - va).length() > 1e-9:
		g.tri(a, c, d, hint)
