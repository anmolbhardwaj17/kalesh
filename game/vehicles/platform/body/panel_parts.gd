## The panel cutter's openings (P2-332, harness/design/VEHICLE_PLATFORM.md section 8 step 5): the glass parts over the
## glass rects' openings (the grid's cells between the glass side lines of their cuts, set in along the normals, the
## rims the roof's rubber edges end on) and the arch liners (the lip's flange ends round each arch extruded in to a wall
## across the opening, so no light passes an arch). Called by panels.gd per level. No class_name: loaded by path.
extends RefCounted

const Grid := preload("res://vehicles/platform/body/panel_grid.gd")
const PMesh := preload("res://vehicles/platform/body/panel_mesh.gd")

const GLASS_COL := Color(0.1, 0.12, 0.14)


static func mesh_of(meshes: Dictionary, name: String) -> PMesh:
	if not meshes.has(name):
		var m := PMesh.new()
		m.id = name
		meshes[name] = m
	return meshes[name]


## The glass rim point a rubber edge of the roof ends on: the glass vertex across the cut pair from v.
static func _rubber_target(m: PMesh, v: int, g: Grid, glass: Dictionary) -> Variant:
	var gi: int = m.gid[v]
	if gi < 0:
		return null
	var i := gi / g.K
	var k := gi % g.K
	var best: Variant = null
	for di in [-1, 0, 1]:
		for dk in [-1, 0, 1]:
			if di == 0 and dk == 0:
				continue
			var ii: int = i + di
			var kk: int = k + dk
			if ii < 0 or ii >= g.zs.size() or kk < 0 or kk >= g.K:
				continue
			var key := (ii * g.K + kk) * 2 + int(m.mir[v])
			if glass.has(key):
				# straight across the cut first; the diagonal only at an opening's corner
				if di == 0 or dk == 0:
					return glass[key]
				if best == null:
					best = glass[key]
	return best


## A glass part over its rect's opening: the grid's cells between the glass side lines of its cuts, set in along the
## normals, a dark edge at the player level. {rims: {grid key: rim point}, errors}.
static func _glass(g: Grid, r: Dictionary, L: Dictionary, meshes: Dictionary) -> Dictionary:
	var errs := []
	var side := 1 if bool(L.pairs) else 0
	var i0 := _col_of(g, float(r.z[0]), side)
	var i1 := _col_of(g, float(r.z[1]), -side)
	var k0 := _row_of(g, float(r.w[0]), side)
	var centre := float(r.w[1]) >= 6.0 - 1e-6
	var k1: int = g.K - 1 if centre else _row_of(g, float(r.w[1]), -side)
	if i0 < 0 or i1 < 0 or k0 < 0 or k1 < 0 or i1 <= i0 or k1 <= k0:
		errs.append("panels_glass_bounds:%s" % r.part)
		return {"rims": {}, "errors": errs}
	var setin := float(L.setin)
	var halves := [[str(r.part), 0]] if centre else [[str(r.part), 0], [str(r.left), 1]]
	if centre:
		halves.append([str(r.part), 1])
	var rims := {}
	for h: Array in halves:
		var m := mesh_of(meshes, h[0])
		var mi: int = h[1]
		var loc := {}
		for i in range(i0, i1 + 1):
			for k in range(k0, k1 + 1):
				var id: int = i * g.K + k
				var key := id * 2 + mi
				var lk := id * 2 + (0 if centre and k == g.K - 1 else mi)
				if m.by_gid.has(lk):
					loc[key] = m.by_gid[lk]
					continue
				var p: Vector3 = g.pos[id]
				var n: Vector3 = g.nrm[id]
				if mi == 1:
					p.x = -p.x
					n.x = -n.x
				var u: Vector2 = g.uv[id]
				var v: int = m.vert(p - n * setin, n, Vector2(u.x, u.y if mi == 0 else 2.0 - u.y), PMesh.PAINT, GLASS_COL, 1.0, id, mi)
				m.by_gid[lk] = v
				loc[key] = v
				if i == i0 or i == i1 or k == k0 or (k == k1 and not centre):
					rims[key] = p - n * setin
		for i in range(i0, i1):
			for k in range(k0, k1):
				var a: int = loc[(i * g.K + k) * 2 + mi]
				var b: int = loc[(i * g.K + k + 1) * 2 + mi]
				var c: int = loc[((i + 1) * g.K + k + 1) * 2 + mi]
				var d: int = loc[((i + 1) * g.K + k) * 2 + mi]
				var tl := [[a, c, b], [a, d, c]]
				for t: Array in tl:
					if mi == 0:
						m.tris.append_array(t)
					else:
						m.tris.append_array([t[0], t[2], t[1]])
					m.strip.append(0)
	return {"rims": rims, "errors": errs}


## The column of a cut's side (a far level that merged the cut: the column nearest it).
static func _col_of(g: Grid, z: float, side: int) -> int:
	var best := -1
	for i in g.zs.size():
		var p: Dictionary = g.col_pair[i]
		if not p.is_empty() and absf(float(p.z) - z) < 1e-4 and int(p.side) == side:
			return i
		if best < 0 or absf(g.zs[i] - z) < absf(g.zs[best] - z):
			best = i
	return best if side == 0 else -1


static func _row_of(g: Grid, w: float, side: int) -> int:
	var best := -1
	var bw := INF
	for i in g.fixed.size():
		var r: Dictionary = g.fixed[i]
		if absf(float(r.pair) - w) < 1e-4 and int(r.side) == side:
			return g.fixed_k[i]
		var fw := float(r.s) + float(r.f)
		if absf(fw - w) < bw:
			bw = absf(fw - w)
			best = g.fixed_k[i]
	return best if side == 0 else -1


## The arch liners of one arch (both sides): the ring of the lip's flange ends (the arch's skin edge where there are
## no borders) round the arch, extruded in to x_in, and a wall there across the opening.
static func _liner(meshes: Dictionary, g: Grid, ai: int, A: Dictionary, x_in: float, borders: bool) -> Dictionary:
	var pts := []
	for name: String in meshes:
		var m: PMesh = meshes[name]
		if name.begins_with("glass_") or name.begins_with("arch_liner"):
			continue
		if borders:
			for ch: Dictionary in m.chains:
				if str(ch.kind) == "lip" and int(ch.arch) == ai and int(ch.side) == 0:
					pts.append(m.pos[(ch.pts as Array)[4]])
		else:
			for v in m.pos.size():
				var gi: int = m.gid[v]
				if gi >= 0 and m.mir[v] == 0 and g.flag[gi] == Grid.ON and g.on_arch[gi] == ai:
					pts.append(m.pos[v])
	var zc := float(A.z)
	var yc := float(A.y)
	var keyed := []
	for p: Vector3 in pts:
		var k: float
		if p.y >= yc:
			k = PI - atan2(p.y - yc, p.z - zc)
		elif p.z < zc:
			k = -(yc - p.y)
		else:
			k = PI + (yc - p.y)
		keyed.append([k, p])
	keyed.sort_custom(func(a: Array, b: Array) -> bool: return float(a[0]) < float(b[0]))
	var ring: Array[Vector3] = []
	for e: Array in keyed:
		if ring.is_empty() or (e[1] as Vector3).distance_to(ring[ring.size() - 1]) > 1e-4:
			ring.append(e[1])
	var out := {}
	if ring.size() < 4:
		return out
	var names := ["arch_liner_fr", "arch_liner_rr"]
	for side in 2:
		var nm: String = names[ai]
		if side == 1:
			nm = nm.substr(0, nm.length() - 1) + "l"
		var m: PMesh = PMesh.new()
		m.id = nm
		var sx := 1.0 if side == 0 else -1.0
		var outer := []
		var inner := []
		for p: Vector3 in ring:
			var q := Vector3(p.x * sx, p.y, p.z)
			var n := Vector3(0.0, yc - p.y, zc - p.z).normalized() if p.y >= yc else Vector3(0.0, 0.0, signf(zc - p.z))
			outer.append(m.vert(q, n, Vector2.ZERO, PMesh.DARK, PMesh.COL_DARK, 0.35))
			inner.append(m.vert(Vector3(sx * minf(x_in, p.x - 0.01), p.y, p.z), n, Vector2.ZERO, PMesh.DARK, PMesh.COL_DARK, 0.25))
		for j in ring.size() - 1:
			var want: Vector3 = (m.nrm[outer[j]] as Vector3) + m.nrm[outer[j + 1]]
			m.tri(outer[j], outer[j + 1], inner[j + 1], want, 2)
			m.tri(outer[j], inner[j + 1], inner[j], want, 2)
		var poly := PackedVector2Array()
		for k: int in inner:
			poly.append(Vector2((m.pos[k] as Vector3).z, (m.pos[k] as Vector3).y))
		var tt := Geometry2D.triangulate_polygon(poly)
		var wall := []
		for k: int in inner:
			var p: Vector3 = m.pos[k]
			wall.append(m.vert(p, Vector3(sx, 0.0, 0.0), Vector2.ZERO, PMesh.DARK, PMesh.COL_DARK, 0.2))
		for t in tt.size() / 3:
			m.tri(wall[tt[t * 3]], wall[tt[t * 3 + 1]], wall[tt[t * 3 + 2]], Vector3(sx, 0.0, 0.0), 2)
		out[nm] = m
	return out
