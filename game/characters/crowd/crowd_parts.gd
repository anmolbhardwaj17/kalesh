## Near detail of a crowd stand-in body (P2-650, offline: called by crowd_bake.gd for bodies painted from looks). The
## library mannequin is an athlete with a smooth egg of a head and painted clothes, so at 1.5 to 3 m a person read as a
## faceless block. This adds skinned geometry that crowd_body.gdshader shows or hides per look:
##   1 skirt   the part of a long top below the waist (a kurta, a kurti, a kameez; hem under 0.83 m): an open ring from
##             the hips to the knee with side slits, two sided, skinned from the hips into the thighs; the shader
##             shortens it to the look's hem and hides it for a top worn tucked in or short
##   2 bun     a low bun at the nape (women's looks with hairDo 1)
##   3 braid   a plait down the back (hairDo 2), shortened to the look's hairLong
##   4 nose    a nose on the face (every person)
##   5 ears    two ears (men's body; women's hair covers them)
## Every part vertex is body region 7 and keeps its part code and its share along the part in CUSTOM0.w
## (code + share * 0.9). The parts go to the near level and, without the face, to the middle one; the far level has none.
## Positions are measured from the body itself (the head's front and back, the hips' and thighs' sections), so a
## second mannequin or a rebuilt one fits without numbers here.
extends RefCounted

const REGION := 7
const SKIRT := 1
const BUN := 2
const BRAID := 3
const NOSE := 4
const EARS := 5
const SKIRT_IN := 6
## The skirt's top ring and its longest hem (rest metres): the shader moves the hem up to the look's.
const SKIRT_TOP := 0.99
const SKIRT_LOW := 0.48
const SLIT_FROM := 0.66


## Adds the parts to `merged` (crowd_bake._merge's arrays) and their triangles to `levels` (index lists, near first).
## `sk` the skeleton, `bind_bone` bind index -> bone, `opts` {eye (m, the eye line of the looks), sex}.
## Answers {parts: {name: triangles}}.
static func add(merged: Dictionary, levels: Array, sk: Skeleton3D, bind_bone: PackedInt32Array, opts: Dictionary) -> Dictionary:
	var ctx := {"m": merged, "sk": sk, "bind": bind_bone, "front": _winding(merged)}
	var eye := float(opts.get("eye", 1.69))
	var sex := str(opts.get("sex", "m"))
	var out := {}
	var near: PackedInt32Array = levels[0]
	var mid: PackedInt32Array = levels[1] if levels.size() > 1 else PackedInt32Array()
	var t := _skirt(ctx, 18, 6, true)
	near.append_array(t)
	out["skirt"] = t.size() / 3
	if levels.size() > 1:
		mid.append_array(_skirt(ctx, 10, 3, false))
	if sex == "f":
		t = _bun(ctx, eye, 8, 5)
		near.append_array(t)
		out["bun"] = t.size() / 3
		t = _braid(ctx, eye, 6, 10)
		near.append_array(t)
		out["braid"] = t.size() / 3
		if levels.size() > 1:
			mid.append_array(_bun(ctx, eye, 5, 3))
			mid.append_array(_braid(ctx, eye, 4, 4))
	t = _nose(ctx, eye)
	near.append_array(t)
	out["nose"] = t.size() / 3
	if sex == "m":
		t = _ears(ctx, eye)
		near.append_array(t)
		out["ears"] = t.size() / 3
	levels[0] = near
	if levels.size() > 1:
		levels[1] = mid
	return {"parts": out}


## +1 when the model's front faces have (b - a) x (c - a) along their normal, -1 when against it (read off the model).
static func _winding(m: Dictionary) -> float:
	var pos: PackedVector3Array = m.pos
	var nrm: PackedVector3Array = m.nrm
	var idx: PackedInt32Array = m.idx
	var votes := 0.0
	for i in range(0, mini(idx.size(), 3000), 3):
		var a := pos[idx[i]]
		var n := (pos[idx[i + 1]] - a).cross(pos[idx[i + 2]] - a)
		votes += signf(n.dot(nrm[idx[i]] + nrm[idx[i + 1]] + nrm[idx[i + 2]]))
	return 1.0 if votes >= 0.0 else -1.0


static func _bind_of(ctx: Dictionary, bone: String) -> int:
	var b: int = (ctx.sk as Skeleton3D).find_bone(bone)
	var bind: PackedInt32Array = ctx.bind
	for k in bind.size():
		if bind[k] == b:
			return k
	return -1


## One vertex: `w` [[bone name, weight], ...] (missing bones are dropped, the rest scaled to 1).
static func _vert(ctx: Dictionary, p: Vector3, n: Vector3, w: Array, code: int, share: float) -> int:
	var m: Dictionary = ctx.m
	var pick := []
	var sum := 0.0
	for e: Array in w:
		var k := _bind_of(ctx, str(e[0]))
		if k >= 0 and float(e[1]) > 0.0:
			pick.append([float(e[1]), k])
			sum += float(e[1])
	if pick.is_empty():
		pick = [[1.0, maxi(0, _bind_of(ctx, "Hips"))]]
		sum = 1.0
	pick.sort_custom(func(x: Array, y: Array) -> bool: return float(x[0]) > float(y[0]))
	var pos: PackedVector3Array = m.pos
	var at := pos.size()
	pos.append(p)
	m.pos = pos
	var nrm: PackedVector3Array = m.nrm
	nrm.append(n.normalized())
	m.nrm = nrm
	var uv: PackedVector2Array = m.uv
	if not uv.is_empty():
		uv.append(Vector2.ZERO)
		m.uv = uv
	var rest: PackedFloat32Array = m.rest
	rest.append_array(PackedFloat32Array([p.x, p.y, p.z, float(code) + clampf(share, 0.0, 1.0) * 0.9]))
	m.rest = rest
	var bidx: PackedByteArray = m.bidx
	var bw: PackedByteArray = m.bw
	var bytes := [0, 0, 0]
	for k in 4:
		var wk := float(pick[k][0]) / sum if k < pick.size() else 0.0
		bidx.append(int(pick[k][1]) if k < pick.size() else 0)
		if k < 3:
			bytes[k] = roundi(wk * 255.0)
	while bytes[0] + bytes[1] + bytes[2] > 255:
		bytes[0] -= 1
	bw.append(bytes[0])
	bw.append(bytes[1])
	bw.append(bytes[2])
	bw.append(roundi(float(REGION) / 8.0 * 255.0))
	m.bidx = bidx
	m.bw = bw
	return at


## A triangle facing `out`.
static func _tri(ctx: Dictionary, idx: PackedInt32Array, a: int, b: int, c: int, out: Vector3) -> void:
	var pos: PackedVector3Array = (ctx.m as Dictionary).pos
	var n := (pos[b] - pos[a]).cross(pos[c] - pos[a])
	if n.dot(out) * float(ctx.front) >= 0.0:
		idx.append_array(PackedInt32Array([a, b, c]))
	else:
		idx.append_array(PackedInt32Array([a, c, b]))


## The body's section at height `y` (rest): [half width, back z, front z] of the trunk and legs (arms and hands left out).
static func _section(ctx: Dictionary, y: float) -> Vector3:
	var m: Dictionary = ctx.m
	var pos: PackedVector3Array = m.pos
	var bw: PackedByteArray = m.bw
	var hx := 0.0
	var zb := INF
	var zf := -INF
	for v in pos.size():
		var p := pos[v]
		if absf(p.y - y) > 0.02 or absf(p.x) > 0.3:
			continue
		var r := roundi(float(bw[v * 4 + 3]) * 8.0 / 255.0)
		if r in [0, 3, 4, REGION]:
			continue
		hx = maxf(hx, absf(p.x))
		zb = minf(zb, p.z)
		zf = maxf(zf, p.z)
	if zb == INF:
		return Vector3(0.16, -0.12, 0.11)
	return Vector3(hx, zb, zf)


## The nearest hit along a ray on the triangles of `regions` (crowd_bake REGIONS), INF when it misses. The male
## mannequin's head has 268 vertices: a band of vertices misses the middle line, a ray does not.
static func _ray(ctx: Dictionary, o: Vector3, d: Vector3, regions: Array) -> float:
	var m: Dictionary = ctx.m
	var pos: PackedVector3Array = m.pos
	var bw: PackedByteArray = m.bw
	var idx: PackedInt32Array = m.idx
	var best := INF
	for i in range(0, idx.size(), 3):
		var r := roundi(float(bw[idx[i] * 4 + 3]) * 8.0 / 255.0)
		if not regions.has(r):
			continue
		var a := pos[idx[i]]
		var e1 := pos[idx[i + 1]] - a
		var e2 := pos[idx[i + 2]] - a
		var h := d.cross(e2)
		var det := e1.dot(h)
		if absf(det) < 1e-9:
			continue
		var f := 1.0 / det
		var sv := o - a
		var u := f * sv.dot(h)
		if u < 0.0 or u > 1.0:
			continue
		var q := sv.cross(e1)
		var v := f * d.dot(q)
		if v < 0.0 or u + v > 1.0:
			continue
		var t := f * e2.dot(q)
		if t > 0.0 and t < best:
			best = t
	return best


## The head's front (the face) or back on the middle line at height `y` (`x` off it).
static func _head_z(ctx: Dictionary, y: float, front: bool, x := 0.0) -> float:
	var t := _ray(ctx, Vector3(x, y, 1.0 if front else -1.0), Vector3(0, 0, -1.0 if front else 1.0), [0])
	if t == INF:
		return 0.11 if front else -0.1
	return 1.0 - t if front else -1.0 + t


## The head's side at height `y` and depth `z`.
static func _head_x(ctx: Dictionary, y: float, z: float) -> float:
	var t := _ray(ctx, Vector3(1.0, y, z), Vector3(-1, 0, 0), [0])
	return 1.0 - t if t != INF else 0.075


## The back of the head, neck or trunk on the middle line at height `y`.
static func _back_z(ctx: Dictionary, y: float) -> float:
	var t := _ray(ctx, Vector3(0.0, y, -1.0), Vector3(0, 0, 1), [0, 1, 2])
	return -1.0 + t if t != INF else -0.12


## How far the trunk and legs reach from (0, y, cz) in the direction of each of `seg` angles (0 the front, +X the
## model's left), over a band of `band` m round `y`: the support of the section, so a skirt ring at that distance
## clears both thighs and never dips between them.
static func _support(ctx: Dictionary, y: float, cz: float, seg: int, band: float) -> PackedFloat32Array:
	var m: Dictionary = ctx.m
	var pos: PackedVector3Array = m.pos
	var bw: PackedByteArray = m.bw
	var out := PackedFloat32Array()
	out.resize(seg)
	out.fill(0.08)
	for v in pos.size():
		var p := pos[v]
		if absf(p.y - y) > band or absf(p.x) > 0.35:
			continue
		var r := roundi(float(bw[v * 4 + 3]) * 8.0 / 255.0)
		if not r in [1, 2, 5]:
			continue
		for j in seg:
			var ph := TAU * float(j) / float(seg)
			out[j] = maxf(out[j], p.x * sin(ph) + (p.z - cz) * cos(ph))
	return out


## The skirt: `seg` segments round (18: a segment centred on each side, cut for the slits), `rows` rows down. Near
## (`near`): an outer and an inner shell (the inside shows at the slits); the middle level is the outer shell, closed.
static func _skirt(ctx: Dictionary, seg: int, rows: int, near: bool) -> PackedInt32Array:
	var idx := PackedInt32Array()
	var s0 := _section(ctx, SKIRT_TOP)
	var cz := (s0.y + s0.z) * 0.5
	var rings := []
	var prev := PackedFloat32Array()
	for i in rows + 1:
		var t := float(i) / float(rows)
		var y := lerpf(SKIRT_TOP, SKIRT_LOW, t)
		var sup := _support(ctx, y, cz, seg, 0.05)
		# the cloth stands 2 cm off the hips and flares to 5 cm at the knee (a loose salwar under it stands 3 cm out);
		# it never narrows going down
		var room := lerpf(0.02, 0.052, t)
		for j in seg:
			sup[j] = maxf(sup[j] + room, prev[j] if not prev.is_empty() else 0.0)
		prev = sup
		rings.append([y, sup, t])
	for shell: int in ([SKIRT, SKIRT_IN] if near else [SKIRT]):
		var inner: bool = shell == SKIRT_IN
		var ids := []
		for r: Array in rings:
			var row := PackedInt32Array()
			var t := float(r[2])
			var sup: PackedFloat32Array = r[1]
			for j in seg:
				var ph := TAU * float(j) / float(seg)
				var d := sup[j] - (0.003 if inner else 0.0)
				var p := Vector3(d * sin(ph), float(r[0]), cz + d * cos(ph))
				var n := Vector3(sin(ph), 0.12, cos(ph))
				if inner:
					n = -n
				# the hips hold the top; below, each side follows its own thigh, the middle both
				var share := clampf(0.5 + 4.0 * p.x, 0.0, 1.0)
				var k := 0.92 * smoothstep(0.05, 0.7, t)
				row.append(_vert(ctx, p, n, [["Hips", 1.0 - k], ["LeftUpperLeg", k * share], ["RightUpperLeg", k * (1.0 - share)]], shell, t))
			ids.append(row)
		for i in rows:
			var t := float(i + 0.5) / float(rows)
			for j in seg:
				var ph := TAU * (float(j) + 0.5) / float(seg)
				# side slits over the lower part: no cloth within 7 degrees of either side
				if near and t > SLIT_FROM and absf(cos(ph)) < 0.12:
					continue
				var j2 := (j + 1) % seg
				var a0: int = (ids[i] as PackedInt32Array)[j]
				var a1: int = (ids[i] as PackedInt32Array)[j2]
				var b0: int = (ids[i + 1] as PackedInt32Array)[j]
				var b1: int = (ids[i + 1] as PackedInt32Array)[j2]
				var out: Vector3 = Vector3(sin(ph), 0.0, cos(ph)) * (-1.0 if inner else 1.0)
				_tri(ctx, idx, a0, a1, b0, out)
				_tri(ctx, idx, a1, b1, b0, out)
	return idx


## An ellipsoid of `rings` x `seg` on `bone` (a bun, a braid's plait end).
static func _blob(ctx: Dictionary, idx: PackedInt32Array, c: Vector3, rad: Vector3, seg: int, rings: int, w: Array, code: int, share: float) -> void:
	var ids := []
	for i in rings + 1:
		var th := PI * float(i) / float(rings)
		var row := PackedInt32Array()
		for j in seg:
			var ph := TAU * float(j) / float(seg)
			var d := Vector3(sin(th) * sin(ph), cos(th), sin(th) * cos(ph))
			row.append(_vert(ctx, c + d * rad, d / rad, w, code, share))
		ids.append(row)
	for i in rings:
		for j in seg:
			var j2 := (j + 1) % seg
			var th := PI * (float(i) + 0.5) / float(rings)
			var ph := TAU * (float(j) + 0.5) / float(seg)
			var out := Vector3(sin(th) * sin(ph), cos(th), sin(th) * cos(ph))
			_tri(ctx, idx, (ids[i] as PackedInt32Array)[j], (ids[i] as PackedInt32Array)[j2], (ids[i + 1] as PackedInt32Array)[j], out)
			_tri(ctx, idx, (ids[i] as PackedInt32Array)[j2], (ids[i + 1] as PackedInt32Array)[j2], (ids[i + 1] as PackedInt32Array)[j], out)


static func _bun(ctx: Dictionary, eye: float, seg: int, rings: int) -> PackedInt32Array:
	var idx := PackedInt32Array()
	var y := eye - 0.085
	var zb := _head_z(ctx, y, false)
	_blob(ctx, idx, Vector3(0.0, y, zb - 0.022), Vector3(0.042, 0.034, 0.03), seg, rings, [["Head", 1.0]], BUN, 0.0)
	return idx


## A plait from the nape down the back to SKIRT-free 1.2 m: a tube with a lump a crossing, on the head, the neck and
## the chest; the shader shortens it to the look's hairLong.
static func _braid(ctx: Dictionary, eye: float, seg: int, rows: int) -> PackedInt32Array:
	var idx := PackedInt32Array()
	var y0 := eye - 0.07
	var y1 := 1.2
	var ids := []
	for i in rows + 1:
		var t := float(i) / float(rows)
		var y := lerpf(y0, y1, t)
		var zb := _back_z(ctx, y)
		var r := lerpf(0.022, 0.011, t) * (1.0 + 0.18 * absf(sin(t * float(rows) * PI * 0.5)))
		var cz := zb - r - 0.012
		var w: Array
		if y > 1.55:
			w = [["Head", 1.0]]
		elif y > 1.45:
			w = [["Neck", 0.6], ["UpperChest", 0.4]]
		else:
			w = [["UpperChest", 0.7], ["Chest", 0.3]]
		var row := PackedInt32Array()
		for j in seg:
			var ph := TAU * float(j) / float(seg)
			var d := Vector3(sin(ph), 0.0, cos(ph))
			row.append(_vert(ctx, Vector3(0.0, y, cz) + d * Vector3(r * 1.15, 0.0, r * 0.8), d, w, BRAID, t))
		ids.append(row)
	for i in rows:
		for j in seg:
			var j2 := (j + 1) % seg
			var ph := TAU * (float(j) + 0.5) / float(seg)
			var out := Vector3(sin(ph), 0.0, cos(ph))
			_tri(ctx, idx, (ids[i] as PackedInt32Array)[j], (ids[i] as PackedInt32Array)[j2], (ids[i + 1] as PackedInt32Array)[j], out)
			_tri(ctx, idx, (ids[i] as PackedInt32Array)[j2], (ids[i + 1] as PackedInt32Array)[j2], (ids[i + 1] as PackedInt32Array)[j], out)
	# the tassel end
	var last: PackedInt32Array = ids[rows]
	var tip := _vert(ctx, Vector3(0.0, y1 - 0.02, _back_z(ctx, y1) - 0.023), Vector3(0, -1, 0), [["UpperChest", 0.7], ["Chest", 0.3]], BRAID, 1.0)
	for j in seg:
		_tri(ctx, idx, last[j], last[(j + 1) % seg], tip, Vector3(0, -1, 0))
	return idx


## The nose: a bridge from between the eyes to a tip 1.7 cm off the face, wings and a base, on the head.
static func _nose(ctx: Dictionary, eye: float) -> PackedInt32Array:
	var idx := PackedInt32Array()
	var w := [["Head", 1.0]]
	var zf := func(y: float) -> float: return _head_z(ctx, y, true)
	var top := _vert(ctx, Vector3(0.0, eye + 0.004, zf.call(eye) - 0.003), Vector3(0, 0.3, 1), w, NOSE, 0.0)
	var bl := _vert(ctx, Vector3(0.008, eye - 0.008, zf.call(eye - 0.008) - 0.004), Vector3(1, 0, 0.6), w, NOSE, 0.2)
	var br := _vert(ctx, Vector3(-0.008, eye - 0.008, zf.call(eye - 0.008) - 0.004), Vector3(-1, 0, 0.6), w, NOSE, 0.2)
	var ridge := _vert(ctx, Vector3(0.0, eye - 0.024, zf.call(eye - 0.024) + 0.009), Vector3(0, 0.25, 1), w, NOSE, 0.5)
	var tip := _vert(ctx, Vector3(0.0, eye - 0.043, zf.call(eye - 0.043) + 0.017), Vector3(0, -0.1, 1), w, NOSE, 0.8)
	var wl := _vert(ctx, Vector3(0.016, eye - 0.047, zf.call(eye - 0.047) + 0.001), Vector3(1, -0.2, 0.4), w, NOSE, 0.85)
	var wr := _vert(ctx, Vector3(-0.016, eye - 0.047, zf.call(eye - 0.047) + 0.001), Vector3(-1, -0.2, 0.4), w, NOSE, 0.85)
	var base := _vert(ctx, Vector3(0.0, eye - 0.053, zf.call(eye - 0.053) + 0.004), Vector3(0, -1, 0.3), w, NOSE, 1.0)
	var sl := _vert(ctx, Vector3(0.012, eye - 0.03, zf.call(eye - 0.03) - 0.003), Vector3(1, 0, 0.5), w, NOSE, 0.6)
	var sr := _vert(ctx, Vector3(-0.012, eye - 0.03, zf.call(eye - 0.03) - 0.003), Vector3(-1, 0, 0.5), w, NOSE, 0.6)
	_tri(ctx, idx, top, bl, ridge, Vector3(0.5, 0, 1))
	_tri(ctx, idx, top, ridge, br, Vector3(-0.5, 0, 1))
	_tri(ctx, idx, bl, sl, ridge, Vector3(1, 0, 0.6))
	_tri(ctx, idx, br, ridge, sr, Vector3(-1, 0, 0.6))
	_tri(ctx, idx, ridge, sl, tip, Vector3(0.6, 0, 1))
	_tri(ctx, idx, ridge, tip, sr, Vector3(-0.6, 0, 1))
	_tri(ctx, idx, sl, wl, tip, Vector3(1, 0, 0.6))
	_tri(ctx, idx, sr, tip, wr, Vector3(-1, 0, 0.6))
	_tri(ctx, idx, tip, wl, base, Vector3(0.3, -1, 0.3))
	_tri(ctx, idx, tip, base, wr, Vector3(-0.3, -1, 0.3))
	return idx


## Two ears: a cupped oval on each side of the head at the eye line, standing out at the rim, two sided.
static func _ears(ctx: Dictionary, eye: float) -> PackedInt32Array:
	var idx := PackedInt32Array()
	var w := [["Head", 1.0]]
	var yc := eye - 0.016
	var zc := (_head_z(ctx, yc, true) + _head_z(ctx, yc, false)) * 0.5 - 0.012
	var hx := _head_x(ctx, yc, zc)
	for side: float in [1.0, -1.0]:
		for face: float in [1.0, -1.0]:
			var out := Vector3(side, 0.0, 0.0) * face
			var off := 0.0 if face > 0.0 else -0.002
			var c := _vert(ctx, Vector3(side * (hx - 0.004 + off), yc, zc), out, w, EARS, 0.0)
			var rim := PackedInt32Array()
			for j in 10:
				var ph := TAU * float(j) / 10.0
				var dz := 0.017 * sin(ph)
				var dy := 0.029 * cos(ph)
				# the top leans back; the rim stands out more behind (an ear lies back against the head at the front)
				var stand := 0.004 + 0.01 * clampf(0.5 - sin(ph) * 0.7, 0.0, 1.0)
				var p := Vector3(side * (hx + stand + off), yc + dy, zc + dz - dy * 0.25)
				rim.append(_vert(ctx, p, Vector3(side, 0.0, 0.0) * face + Vector3(0, cos(ph), sin(ph)) * 0.3 * face, w, EARS, 1.0))
			for j in 10:
				_tri(ctx, idx, c, rim[j], rim[(j + 1) % 10], out)
	return idx
