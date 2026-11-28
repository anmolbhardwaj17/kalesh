## The roof lining of an imported pack's code cabin (P2-680; import_cabin.gd adds it as the part `interior_roof`): the
## headliner follows the underside of the pack's roof (a grid of the roof's own lowest level faces, 2 cm under them),
## from the windscreen's top edge to the tailgate's, out to the door frames, with a turned down lip on its edges; on it
## the overhead console (two map lamp lenses and the switches between them) behind the windscreen, the dome lamp over
## the rear bench, and grab handles over the front passenger's door and both rear doors. Level 1 (traffic) the lining
## alone on a 3 by 4 grid; levels 2 and 3 empty. Class 4 (interior: back faces not drawn), every face toward the cabin.
## Pack space: x right, y up, z back. Units: metres. No class_name: loaded by path.
extends RefCounted

const Geo := preload("res://vehicles/platform/pack_geo.gd")
const BodyPack := preload("res://vehicles/platform/body_pack.gd")
const Sweep := preload("res://vehicles/platform/body/parts/sweep.gd")

const CLS := 4
const COL_LINING := Color(0.6, 0.57, 0.51)
const COL_CONSOLE := Color(0.2, 0.19, 0.18)
const COL_LENS := Color(0.78, 0.77, 0.74)
const COL_SWITCH := Color(0.08, 0.08, 0.085)
## The lining's gap under the roof's skin and its lip (m).
const GAP := 0.02
const LIP := 0.03
const NX := 9
const NZ := 12


## The lining's frame from the pack: {xs, zs, ys (NZ rows of NX heights)} or {} when the pack has no roof to follow.
## x_half: out to the door frames; z: [front, back]; y_min: no face under it counts (the belt and the glass frames);
## y_floor: the lining never hangs under it (the side glass's top edge, so it never covers a window).
static func scan(pack: Dictionary, x_half: float, z: Array, y_min: float, y_floor := -INF) -> Dictionary:
	var parts: Dictionary = pack.parts
	var ids: Array = []
	for id: String in pack.order:
		if id.begins_with("roof") and not id.begins_with("roof_rail"):
			ids.append(id)
	if ids.is_empty():
		return {}
	var xs: Array[float] = []
	var zs: Array[float] = []
	for i in NX:
		xs.append(lerpf(-x_half, x_half, float(i) / (NX - 1)))
	for j in NZ:
		zs.append(lerpf(float(z[0]), float(z[1]), float(j) / (NZ - 1)))
	var hx := x_half / (NX - 1) * 0.75
	var hz := (float(z[1]) - float(z[0])) / (NZ - 1) * 0.75
	var ys := []
	for j in NZ:
		var row: Array[float] = []
		row.resize(NX)
		row.fill(INF)
		ys.append(row)
	for id: String in ids:
		var l0: Dictionary = parts[id].levels[0]
		var vv: PackedVector3Array = l0.verts
		var nn: PackedVector3Array = l0.norms
		for k in vv.size():
			var p := vv[k]
			if p.y < y_min or absf(nn[k].y) < 0.5:
				continue
			var i := roundi((p.x + x_half) / (2.0 * x_half) * (NX - 1))
			var j := roundi((p.z - float(z[0])) / (float(z[1]) - float(z[0])) * (NZ - 1))
			for jj in range(maxi(j - 1, 0), mini(j + 2, NZ)):
				for ii in range(maxi(i - 1, 0), mini(i + 2, NX)):
					if absf(p.x - xs[ii]) <= hx and absf(p.z - zs[jj]) <= hz:
						var row: Array = ys[jj]
						row[ii] = minf(float(row[ii]), p.y)
	# a node no face reached takes its row's nearest, then its column's
	var any := false
	for j in NZ:
		var row: Array = ys[j]
		for i in NX:
			if is_finite(float(row[i])):
				any = true
				continue
			for d in range(1, NX):
				for c: int in [i - d, i + d]:
					if c >= 0 and c < NX and is_finite(float(row[c])) and not is_finite(float(row[i])):
						row[i] = row[c]
	if not any:
		return {}
	for j in NZ:
		for i in NX:
			if is_finite(float(ys[j][i])):
				continue
			for d in range(1, NZ):
				for r: int in [j - d, j + d]:
					if r >= 0 and r < NZ and is_finite(float(ys[r][i])) and not is_finite(float(ys[j][i])):
						ys[j][i] = ys[r][i]
	for j in NZ:
		for i in NX:
			ys[j][i] = maxf(float(ys[j][i]) - GAP, y_floor)
	return {"xs": xs, "zs": zs, "ys": ys}


## The lining's height at (x, z) (bilinear on the scan).
static func y_at(sc: Dictionary, x: float, z: float) -> float:
	var xs: Array = sc.xs
	var zs: Array = sc.zs
	var fx := clampf((x - float(xs[0])) / (float(xs[NX - 1]) - float(xs[0])) * (NX - 1), 0.0, NX - 1.001)
	var fz := clampf((z - float(zs[0])) / (float(zs[NZ - 1]) - float(zs[0])) * (NZ - 1), 0.0, NZ - 1.001)
	var i := int(fx)
	var j := int(fz)
	var u := fx - i
	var v := fz - j
	var a := lerpf(float(sc.ys[j][i]), float(sc.ys[j][i + 1]), u)
	var b := lerpf(float(sc.ys[j + 1][i]), float(sc.ys[j + 1][i + 1]), u)
	return lerpf(a, b, v)


## The part's four levels. sc: scan(); side: the driver's side (+1 right); door_z: {door id: [z0, z1]} of the doors that
## take a grab handle; dome_z: the dome lamp's z.
static func levels(sc: Dictionary, idx: int, side: float, door_z: Dictionary, dome_z: float) -> Array:
	var out := []
	for lv in 4:
		var g := Geo.new()
		g.set_part(idx, 0.0, 0)
		if lv == 0:
			_lining(g, sc, 1)
			_fittings(g, sc, side, door_z, dome_z)
		elif lv == 1:
			_lining(g, sc, 3)
		out.append(g.arrays())
	return out


## The lining sheet (every `step`-th node) facing down, and its lip turned down on all four edges.
static func _lining(g: Geo, sc: Dictionary, step: int) -> void:
	var xs: Array = sc.xs
	var zs: Array = sc.zs
	var ii: Array[int] = []
	var jj: Array[int] = []
	for i in range(0, NX, step):
		ii.append(i)
	if ii[ii.size() - 1] != NX - 1:
		ii.append(NX - 1)
	for j in range(0, NZ, step):
		jj.append(j)
	if jj[jj.size() - 1] != NZ - 1:
		jj.append(NZ - 1)
	var P := func(i: int, j: int) -> Vector3: return Vector3(float(xs[i]), float(sc.ys[j][i]), float(zs[j]))
	g.set_paint(COL_LINING, CLS, 0.85)
	# the sheet, with smooth normals from the grid
	var ids := []
	for b in jj.size():
		var row := []
		for a in ii.size():
			var p: Vector3 = P.call(ii[a], jj[b])
			var px: Vector3 = P.call(ii[mini(a + 1, ii.size() - 1)], jj[b]) - P.call(ii[maxi(a - 1, 0)], jj[b])
			var pz: Vector3 = P.call(ii[a], jj[mini(b + 1, jj.size() - 1)]) - P.call(ii[a], jj[maxi(b - 1, 0)])
			var n := pz.cross(px).normalized()
			if n.y > 0.0:
				n = -n
			row.append(g.vert(p, n))
		ids.append(row)
	for b in jj.size() - 1:
		for a in ii.size() - 1:
			var p00: int = ids[b][a]
			var p10: int = ids[b][a + 1]
			var p11: int = ids[b + 1][a + 1]
			var p01: int = ids[b + 1][a]
			g.tri(p00, p10, p11, Vector3.DOWN)
			g.tri(p00, p11, p01, Vector3.DOWN)
	# the lip: down LIP from every edge node, facing in
	var ring: Array[Vector2i] = []
	for a in ii.size():
		ring.append(Vector2i(ii[a], jj[0]))
	for b in range(1, jj.size()):
		ring.append(Vector2i(ii[ii.size() - 1], jj[b]))
	for a in range(ii.size() - 2, -1, -1):
		ring.append(Vector2i(ii[a], jj[jj.size() - 1]))
	for b in range(jj.size() - 2, 0, -1):
		ring.append(Vector2i(ii[0], jj[b]))
	var mid := Vector3(0.0, 0.0, (float(zs[0]) + float(zs[NZ - 1])) * 0.5)
	for k in ring.size():
		var e0: Vector3 = P.call(ring[k].x, ring[k].y)
		var e1: Vector3 = P.call(ring[(k + 1) % ring.size()].x, ring[(k + 1) % ring.size()].y)
		var inw := mid - (e0 + e1) * 0.5
		inw.y = 0.0
		g.quad(e0, e1, e1 - Vector3(0, LIP, 0), e0 - Vector3(0, LIP, 0), inw.normalized())


## The overhead console, the dome lamp and the grab handles.
static func _fittings(g: Geo, sc: Dictionary, side: float, door_z: Dictionary, dome_z: float) -> void:
	var zs: Array = sc.zs
	var xs: Array = sc.xs
	# the overhead console behind the windscreen's top: a dark pod, two lenses, the switches between them
	var cz := float(zs[0]) + 0.12
	var cy := y_at(sc, 0.0, cz)
	var tilt := Basis(Vector3.RIGHT, deg_to_rad(8.0))
	g.set_paint(COL_CONSOLE, CLS, 0.7)
	g.cbox_in(tilt, Vector3(0.0, cy - 0.016, cz), Vector3(0.32, 0.036, 0.18), 0.012, 0.5)
	for s: float in [-1.0, 1.0]:
		g.set_paint(COL_LENS, CLS, 0.9)
		g.cbox_in(tilt, Vector3(s * 0.095, cy - 0.034, cz + 0.01), Vector3(0.075, 0.004, 0.05), 0.0015, 0.5)
	g.set_paint(COL_SWITCH, CLS, 0.8)
	for b: float in [-0.018, 0.018]:
		g.cbox_in(tilt, Vector3(b, cy - 0.035, cz + 0.02), Vector3(0.026, 0.006, 0.03), 0.002, 0.5)
	# the dome lamp over the rear bench
	var dy := y_at(sc, 0.0, dome_z)
	g.set_paint(COL_LINING.darkened(0.08), CLS, 0.8)
	g.cbox_in(Basis.IDENTITY, Vector3(0.0, dy - 0.006, dome_z), Vector3(0.16, 0.014, 0.08), 0.005, 0.5)
	g.set_paint(COL_LENS, CLS, 0.9)
	g.cbox_in(Basis.IDENTITY, Vector3(0.0, dy - 0.014, dome_z), Vector3(0.12, 0.004, 0.05), 0.0015, 0.5)
	# grab handles: a U of a flat section, its feet in the lining near the door frame
	var xe := float(xs[NX - 1]) - 0.06
	for d: String in door_z:
		var s := -1.0 if d.ends_with("l") else 1.0
		if d.begins_with("door_f") and s == side:
			continue
		var zr: Array = door_z[d]
		var zc := (float(zr[0]) + float(zr[1])) * 0.5
		var x := s * xe
		var yl := y_at(sc, x, zc)
		var pts := [Vector3(x, yl + 0.01, zc - 0.13), Vector3(x - s * 0.012, yl - 0.035, zc - 0.115),
			Vector3(x - s * 0.02, yl - 0.05, zc - 0.07), Vector3(x - s * 0.02, yl - 0.05, zc + 0.07),
			Vector3(x - s * 0.012, yl - 0.035, zc + 0.115), Vector3(x, yl + 0.01, zc + 0.13)]
		var us := []
		var vs := []
		for k in pts.size():
			var t: Vector3 = (pts[mini(k + 1, pts.size() - 1)] as Vector3) - (pts[maxi(k - 1, 0)] as Vector3)
			var u := Vector3.RIGHT
			us.append(u)
			vs.append(t.normalized().cross(u).normalized())
		g.set_paint(COL_CONSOLE, CLS, 0.75)
		Sweep.sweep(g, pts, us, vs, Sweep.rrect(0.024, 0.014, 0.005, 1))
		for e: int in [0, pts.size() - 1]:
			g.cbox_in(Basis.IDENTITY, (pts[e] as Vector3) + Vector3(0, -0.012, 0), Vector3(0.03, 0.02, 0.03), 0.006, 0.5)
