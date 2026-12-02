## The mesh sink of the landmark parts kit (P2-007): geometry per part and material key under a local frame, with
## the collision shapes and the measured top, safe to fill on a worker thread (no shared caches, no nodes, no
## resources: only packed arrays). The material keys are the stand-in kit's (game/scenes/standin/kit.gd materials():
## "matte" is the shared stone and plaster surface the look restyles, "satin", "metal", "glow"), so a landmark takes the
## signed look like every other stand-in. Winding: points are given counter-clockwise seen from the outside and
## written clockwise, Godot's front face. Only rotations, translations and positive scales go in the frame: no mirror.
extends RefCounted


## The mesh finish step (P2-076 round 3, game/world/kits/mesh_finish.gd): every surface arrays_of gives out has no
## two faces in one plane and its equal vertices welded.
const FINISH := preload("res://world/kits/mesh_finish.gd")
const FINISH_MANY := preload("res://world/kits/mesh_finish_many.gd")
## (the weld saves memory, not flicker: left out of the parts built on every visit, where it cost a third of the step)
const NO_WELD := {"weld": false}

## The format flags of the custom channels (both RGBA float), for add_surface_from_arrays.
const CUSTOM_FLAGS := (Mesh.ARRAY_CUSTOM_RGBA_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT) | (Mesh.ARRAY_CUSTOM_RGBA_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM1_SHIFT)


class Surf:
	var v := PackedVector3Array()
	var n := PackedVector3Array()
	var c := PackedColorArray()
	var i := PackedInt32Array()
	## UVs, only on a surface that got a quad_uv (P2-032, the tunnel murals); kept as long as v once started.
	var uv := PackedVector2Array()
	## Two custom channels (4 floats a vertex), only on a surface a post pass filled whole (P2-032: the tunnel's strip
	## light vectors, game/world/infra/kit_tunnel_light.gd); written as ARRAY_CUSTOM0 and 1 in RGBA float.
	var cu0 := PackedFloat32Array()
	var cu1 := PackedFloat32Array()


## part name -> material key -> Surf
var parts := {}
var part := "main"
var mat := "matte"
## The local frame shapes are built in (the landmark's own frame is the identity).
var xf := Transform3D.IDENTITY
var _stack: Array[Transform3D] = []
## Collision shapes in the landmark frame: {kind: "box", xf, size} or {kind: "hull", points}. Recorded while `collide`.
var colliders: Array = []
var collide := false
## Highest point drawn (landmark frame) and the triangle count.
var top := -INF
var triangles := 0
## Softening (P2-083 step 2, FIDELITY_BAR.md "Budgets" row 8). `soft`: a box whose sides are all 12 cm or more gets
## its arrises chamfered (1 to 2.5 cm), so an edge catches a line of light instead of meeting at a bare right angle.
## `seams`: every vertex carries in its UV where the piece it belongs to stands (UV.x 1, UV.y the height of its foot in
## the mesh's frame; UV.x 0: not a standing piece), so a library surface draws contact grime up from the foot
## (lib_surface.gdshader contact_mode 4). A builder sets both for the level the player walks up to.
var soft := false
var seams := false
## Off only for a test that judges the raw recipe (test_mesh_finish.gd).
var finishing := true
## Finish every surface of a part together (mesh_finish_many.gd, P2-076 round 4): on for the infrastructure kits (lane
## lines, petals, mural and lights drawn as surfaces of their own on the tunnel), off for the landmark recipes (the
## join and split cost took boot and stream_teleport over budget; their parts are finished surface by surface).
var across := false
var _foot := NAN
## The height of the piece's top in the mesh's frame (P2-316; NAN: not known). With `seams` and a foot, UV.x carries 1
## plus the piece's height over its foot, so a library surface knows its parapet too (lib_surface.gdshader `weather`:
## runs from the top, the damp band at the foot). A recipe sets it round the faces of a wall it builds.
var _top := NAN


func push(local: Transform3D) -> void:
	_stack.append(xf)
	xf = xf * local


func pop() -> void:
	xf = _stack.pop_back()


func use(part_name: String, material := "matte") -> void:
	part = part_name
	mat = material


func _surf() -> Surf:
	if not parts.has(part):
		parts[part] = {}
	var p: Dictionary = parts[part]
	if not p.has(mat):
		p[mat] = Surf.new()
	return p[mat]


## The seam UV of the piece being drawn (see `seams` and `_top`).
func _seam_uv() -> Vector2:
	if is_nan(_foot):
		return Vector2.ZERO
	return Vector2(1.0 + (maxf(0.0, _top - _foot) if not is_nan(_top) else 0.0), _foot)


## One flat triangle, a b c counter-clockwise seen from the side it faces.
func tri(a: Vector3, b: Vector3, c: Vector3, col: Color) -> void:
	var wa := xf * a
	var wb := xf * b
	var wc := xf * c
	var nrm := (wb - wa).cross(wc - wa)
	if nrm.length_squared() < 1e-12:
		return
	nrm = nrm.normalized()
	var s := _surf()
	var base := s.v.size()
	s.v.append_array([wa, wb, wc])
	s.n.append_array([nrm, nrm, nrm])
	s.c.append_array([col, col, col])
	if seams:
		if s.uv.size() < base:
			s.uv.resize(base)
		var u := _seam_uv()
		s.uv.append_array([u, u, u])
	elif not s.uv.is_empty():
		s.uv.append_array([Vector2.ZERO, Vector2.ZERO, Vector2.ZERO])
	s.i.append_array([base, base + 2, base + 1])
	top = maxf(top, maxf(wa.y, maxf(wb.y, wc.y)))
	triangles += 1


## A flat quad a b c d, counter-clockwise seen from the side it faces.
func quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3, col: Color) -> void:
	var wa := xf * a
	var wb := xf * b
	var wc := xf * c
	var wd := xf * d
	var nrm := (wb - wa).cross(wc - wa) + (wc - wa).cross(wd - wa)
	if nrm.length_squared() < 1e-12:
		return
	nrm = nrm.normalized()
	var s := _surf()
	var base := s.v.size()
	s.v.append_array([wa, wb, wc, wd])
	s.n.append_array([nrm, nrm, nrm, nrm])
	s.c.append_array([col, col, col, col])
	if seams:
		if s.uv.size() < base:
			s.uv.resize(base)
		var u := _seam_uv()
		s.uv.append_array([u, u, u, u])
	elif not s.uv.is_empty():
		s.uv.append_array([Vector2.ZERO, Vector2.ZERO, Vector2.ZERO, Vector2.ZERO])
	s.i.append_array([base, base + 2, base + 1, base, base + 3, base + 2])
	top = maxf(top, maxf(maxf(wa.y, wb.y), maxf(wc.y, wd.y)))
	triangles += 2


## A flat quad with a UV and a colour per corner (P2-032: the tunnel murals' shader reads the run's metres and the
## height in the UV, and a value in the colour). Counter-clockwise seen from the side it faces.
func quad_uv(a: Vector3, b: Vector3, c: Vector3, d: Vector3, ua: Vector2, ub: Vector2, uc: Vector2, ud: Vector2, ca: Color, cb: Color, cc: Color, cd: Color) -> void:
	var wa := xf * a
	var wb := xf * b
	var wc := xf * c
	var wd := xf * d
	var nrm := (wb - wa).cross(wc - wa) + (wc - wa).cross(wd - wa)
	if nrm.length_squared() < 1e-12:
		return
	nrm = nrm.normalized()
	var s := _surf()
	var base := s.v.size()
	if s.uv.size() < base:
		s.uv.resize(base)
	s.v.append_array([wa, wb, wc, wd])
	s.n.append_array([nrm, nrm, nrm, nrm])
	s.c.append_array([ca, cb, cc, cd])
	s.uv.append_array([ua, ub, uc, ud])
	s.i.append_array([base, base + 2, base + 1, base, base + 3, base + 2])
	top = maxf(top, maxf(maxf(wa.y, wb.y), maxf(wc.y, wd.y)))
	triangles += 2


## One flat triangle with a UV per corner (P2-058: the chakra on a flag's cloth moves with the cloth by its place on
## it), a b c counter-clockwise seen from the side it faces.
func tri_uv(a: Vector3, b: Vector3, c: Vector3, ua: Vector2, ub: Vector2, uc: Vector2, col: Color) -> void:
	var wa := xf * a
	var wb := xf * b
	var wc := xf * c
	var nrm := (wb - wa).cross(wc - wa)
	if nrm.length_squared() < 1e-12:
		return
	nrm = nrm.normalized()
	var s := _surf()
	var base := s.v.size()
	if s.uv.size() < base:
		s.uv.resize(base)
	s.v.append_array([wa, wb, wc])
	s.n.append_array([nrm, nrm, nrm])
	s.c.append_array([col, col, col])
	s.uv.append_array([ua, ub, uc])
	s.i.append_array([base, base + 2, base + 1])
	top = maxf(top, maxf(wa.y, maxf(wb.y, wc.y)))
	triangles += 1


## A quad with a normal, a UV and a colour per corner (P2-032: the curve between a tunnel wall and its soffit shades
## smooth). Counter-clockwise seen from the side it faces; the normals are given in the local frame.
func quad_n(a: Vector3, b: Vector3, c: Vector3, d: Vector3, na: Vector3, nb: Vector3, nc: Vector3, nd: Vector3, ua: Vector2, ub: Vector2, uc: Vector2, ud: Vector2, ca: Color, cb: Color, cc: Color, cd: Color) -> void:
	var wa := xf * a
	var wb := xf * b
	var wc := xf * c
	var wd := xf * d
	if ((wb - wa).cross(wc - wa) + (wc - wa).cross(wd - wa)).length_squared() < 1e-12:
		return
	var s := _surf()
	var base := s.v.size()
	if s.uv.size() < base:
		s.uv.resize(base)
	s.v.append_array([wa, wb, wc, wd])
	s.n.append_array([(xf.basis * na).normalized(), (xf.basis * nb).normalized(), (xf.basis * nc).normalized(), (xf.basis * nd).normalized()])
	s.c.append_array([ca, cb, cc, cd])
	s.uv.append_array([ua, ub, uc, ud])
	s.i.append_array([base, base + 2, base + 1, base, base + 3, base + 2])
	top = maxf(top, maxf(maxf(wa.y, wb.y), maxf(wc.y, wd.y)))
	triangles += 2


## A box centred at c, full size sz, turned yaw radians about Y. `bottom` false leaves the underside out.
func box(c: Vector3, sz: Vector3, col: Color, yaw := 0.0, bottom := false, solid := true) -> void:
	push(Transform3D(Basis(Vector3.UP, yaw), c))
	var h := sz * 0.5
	var was := _foot
	if is_nan(_foot):
		_foot = (xf * Vector3(0, -h.y, 0)).y
	var least := minf(sz.x, minf(sz.y, sz.z))
	if soft and least >= SOFT_MIN_M:
		_soft_box(h, clampf(least * 0.06, 0.008, 0.025), col, bottom)
	else:
		var p := [Vector3(-h.x, -h.y, -h.z), Vector3(h.x, -h.y, -h.z), Vector3(h.x, -h.y, h.z), Vector3(-h.x, -h.y, h.z),
			Vector3(-h.x, h.y, -h.z), Vector3(h.x, h.y, -h.z), Vector3(h.x, h.y, h.z), Vector3(-h.x, h.y, h.z)]
		quad(p[4], p[7], p[6], p[5], col) # top
		quad(p[0], p[4], p[5], p[1], col) # -z
		quad(p[2], p[6], p[7], p[3], col) # +z
		quad(p[3], p[7], p[4], p[0], col) # -x
		quad(p[1], p[5], p[6], p[2], col) # +x
		if bottom:
			quad(p[0], p[1], p[2], p[3], col)
	_foot = was
	if collide and solid:
		colliders.append({"kind": "box", "xf": xf, "size": sz})
	pop()


## The least side of a box that `soft` chamfers.
const SOFT_MIN_M := 0.12


## The box of `box` (half size h about the frame's origin) with a chamfer `e` on every edge between two faces it
## draws, and a triangle at each corner where three chamfers meet. The faces keep the box's size.
func _soft_box(h: Vector3, e: float, col: Color, bottom: bool) -> void:
	var ax := [Vector3.RIGHT, Vector3.UP, Vector3.BACK]
	var hv := [h.x, h.y, h.z]
	# is the face of axis i on side sg drawn (the underside only with `bottom`)
	var drawn := func(i: int, sg: float) -> bool: return bottom or i != 1 or sg > 0.0
	for i in 3:
		var j := (i + 1) % 3
		var k := (i + 2) % 3
		for sg: float in [1.0, -1.0]:
			if drawn.call(i, sg):
				# the face, set in by the chamfer wherever its neighbour is drawn
				var o: Vector3 = ax[i] * sg * hv[i]
				var jp: Vector3 = ax[j] * (hv[j] - (e if drawn.call(j, 1.0) else 0.0))
				var jn: Vector3 = ax[j] * (hv[j] - (e if drawn.call(j, -1.0) else 0.0))
				var kp: Vector3 = ax[k] * (hv[k] - (e if drawn.call(k, 1.0) else 0.0))
				var kn: Vector3 = ax[k] * (hv[k] - (e if drawn.call(k, -1.0) else 0.0))
				_oquad(o - jn - kn, o + jp - kn, o + jp + kp, o - jn + kp, ax[i] * sg, col)
		# the chamfers along axis i, between the faces of j and k
		for sj: float in [1.0, -1.0]:
			for sk: float in [1.0, -1.0]:
				if not (drawn.call(j, sj) and drawn.call(k, sk)):
					continue
				var a: Vector3 = ax[j] * sj * hv[j] + ax[k] * sk * (hv[k] - e)
				var d: Vector3 = ax[j] * sj * (hv[j] - e) + ax[k] * sk * hv[k]
				var ip: Vector3 = ax[i] * (hv[i] - (e if drawn.call(i, 1.0) else 0.0))
				var im: Vector3 = ax[i] * (hv[i] - (e if drawn.call(i, -1.0) else 0.0))
				_oquad(a - im, a + ip, d + ip, d - im, ax[j] * sj + ax[k] * sk, col)
	for sx: float in [1.0, -1.0]:
		for sy: float in [1.0, -1.0]:
			if sy < 0.0 and not bottom:
				continue
			for sz: float in [1.0, -1.0]:
				var a := Vector3(sx * h.x, sy * (h.y - e), sz * (h.z - e))
				var b := Vector3(sx * (h.x - e), sy * h.y, sz * (h.z - e))
				var c := Vector3(sx * (h.x - e), sy * (h.y - e), sz * h.z)
				if (b - a).cross(c - a).dot(Vector3(sx, sy, sz)) > 0.0:
					tri(a, b, c, col)
				else:
					tri(a, c, b, col)


## A flat quad facing `want` (the corners in either order round it).
func _oquad(a: Vector3, b: Vector3, c: Vector3, d: Vector3, want: Vector3, col: Color) -> void:
	if (b - a).cross(c - a).dot(want) > 0.0:
		quad(a, b, c, d, col)
	else:
		quad(a, d, c, b, col)


## A collision box only (nothing drawn): centre c, full size sz, turned yaw about Y, in the current frame.
func solid(c: Vector3, sz: Vector3, yaw := 0.0) -> void:
	if collide:
		colliders.append({"kind": "box", "xf": xf * Transform3D(Basis(Vector3.UP, yaw), c), "size": sz})


## A solid over a footprint (x, z points, either winding) from y0 to y1, with its roof. The collider is its hull.
func prism(poly: PackedVector2Array, y0: float, y1: float, col: Color, roof := Color(0, 0, 0, 0), solid := true) -> void:
	if poly.size() < 3 or y1 - y0 < 0.01:
		return
	var ccw := _area(poly) < 0.0 # in x, z with z south, a negative shoelace area runs counter-clockwise seen from above
	var n := poly.size()
	var was := _foot
	if is_nan(_foot):
		_foot = (xf * Vector3(poly[0].x, y0, poly[0].y)).y
	for k in n:
		var a := poly[k]
		var b := poly[(k + 1) % n]
		if ccw:
			quad(Vector3(a.x, y0, a.y), Vector3(b.x, y0, b.y), Vector3(b.x, y1, b.y), Vector3(a.x, y1, a.y), col)
		else:
			quad(Vector3(b.x, y0, b.y), Vector3(a.x, y0, a.y), Vector3(a.x, y1, a.y), Vector3(b.x, y1, b.y), col)
	cap(poly, y1, roof if roof.a > 0.0 else col, true)
	_foot = was
	if collide and solid:
		var pts := PackedVector3Array()
		for q in poly:
			pts.append(xf * Vector3(q.x, y0, q.y))
			pts.append(xf * Vector3(q.x, y1, q.y))
		colliders.append({"kind": "hull", "points": pts})


## A flat polygon (x, z) at height y facing up (or down).
func cap(poly: PackedVector2Array, y: float, col: Color, up := true) -> void:
	var idx := Geometry2D.triangulate_polygon(poly)
	for k in range(0, idx.size(), 3):
		var a := Vector3(poly[idx[k]].x, y, poly[idx[k]].y)
		var b := Vector3(poly[idx[k + 1]].x, y, poly[idx[k + 1]].y)
		var c := Vector3(poly[idx[k + 2]].x, y, poly[idx[k + 2]].y)
		# counter-clockwise from above: (b - a) x (c - a) points up
		var up_n := (b - a).cross(c - a).y > 0.0
		if up_n == up:
			tri(a, b, c, col)
		else:
			tri(a, c, b, col)


## A 2D outline (x right, y up, either winding) extruded from z = 0 to z = depth in the current frame (+z is the back).
func extrude(poly: PackedVector2Array, depth: float, col: Color, caps := true) -> void:
	if poly.size() < 3:
		return
	var n := poly.size()
	var ccw := _area(poly) > 0.0 # x right, y up: positive area is counter-clockwise
	for k in n:
		var a := poly[k]
		var b := poly[(k + 1) % n]
		var pa0 := Vector3(a.x, a.y, 0.0)
		var pb0 := Vector3(b.x, b.y, 0.0)
		var pa1 := Vector3(a.x, a.y, depth)
		var pb1 := Vector3(b.x, b.y, depth)
		# an edge of a counter-clockwise outline faces out on its right: seen from outside a, b run right to left
		if ccw:
			quad(pb0, pb1, pa1, pa0, col)
		else:
			quad(pa0, pa1, pb1, pb0, col)
	if not caps:
		return
	var idx := Geometry2D.triangulate_polygon(poly)
	for k in range(0, idx.size(), 3):
		var a := poly[idx[k]]
		var b := poly[idx[k + 1]]
		var c := poly[idx[k + 2]]
		var tccw := (b - a).cross(c - a) > 0.0
		# front cap at z = 0 faces -z, back cap at z = depth faces +z
		if tccw:
			tri(Vector3(a.x, a.y, 0), Vector3(c.x, c.y, 0), Vector3(b.x, b.y, 0), col)
			tri(Vector3(a.x, a.y, depth), Vector3(b.x, b.y, depth), Vector3(c.x, c.y, depth), col)
		else:
			tri(Vector3(a.x, a.y, 0), Vector3(b.x, b.y, 0), Vector3(c.x, c.y, 0), col)
			tri(Vector3(a.x, a.y, depth), Vector3(c.x, c.y, depth), Vector3(b.x, b.y, depth), col)


## Only the front face of a 2D outline (x right, y up) at z = 0, facing -z: a flat inlay on a wall (blind arches,
## panels), cheap where a plate's edges would never be seen.
func face(poly: PackedVector2Array, col: Color) -> void:
	var idx := Geometry2D.triangulate_polygon(poly)
	for k in range(0, idx.size(), 3):
		var a := poly[idx[k]]
		var b := poly[idx[k + 1]]
		var c := poly[idx[k + 2]]
		if (b - a).cross(c - a) > 0.0:
			tri(Vector3(a.x, a.y, 0), Vector3(c.x, c.y, 0), Vector3(b.x, b.y, 0), col)
		else:
			tri(Vector3(a.x, a.y, 0), Vector3(b.x, b.y, 0), Vector3(c.x, c.y, 0), col)


## A solid of revolution about the local Y axis at c: profile points (radius, height) from the bottom up, smooth
## normals, `seg` sides. A profile point of radius 0 closes it to a tip. `cols` (one per profile point) bands it.
func lathe(prof: PackedVector2Array, seg: int, c: Vector3, col: Color, cols: PackedColorArray = PackedColorArray(), phase := 0.0) -> void:
	var m := prof.size()
	if m < 2:
		return
	# slope normals per profile point (average of the segments that meet there)
	var pn: Array[Vector2] = []
	for k in m:
		# a point given twice is a crease: each copy takes the normal of its own side only
		var d := Vector2.ZERO
		if k > 0 and prof[k] != prof[k - 1]:
			d += (prof[k] - prof[k - 1]).normalized()
		if k < m - 1 and prof[k + 1] != prof[k]:
			d += (prof[k + 1] - prof[k]).normalized()
		d = d.normalized()
		pn.append(Vector2(d.y, -d.x)) # outward: (dy, -dr) in (r, y)
	var s := _surf()
	var nb := xf.basis.inverse().transposed()
	var base := s.v.size()
	for k in m:
		var r := prof[k].x
		var y := prof[k].y
		var kc := cols[k] if k < cols.size() else col
		for j in seg + 1:
			var a := phase + TAU * j / seg
			var dir := Vector3(cos(a), 0.0, sin(a))
			var p := xf * (c + dir * r + Vector3(0, y, 0))
			s.v.append(p)
			s.n.append((nb * (dir * pn[k].x + Vector3(0, pn[k].y, 0))).normalized())
			s.c.append(kc)
			top = maxf(top, p.y)
	for k in m - 1:
		if prof[k + 1] == prof[k]:
			continue
		for j in seg:
			var a0 := base + k * (seg + 1) + j
			var a1 := a0 + 1
			var b0 := a0 + seg + 1
			var b1 := b0 + 1
			# counter-clockwise from outside: (a0, b0, a1) and (a1, b0, b1); written clockwise
			if prof[k].x > 1e-5:
				s.i.append_array([a0, a1, b0])
				triangles += 1
			if prof[k + 1].x > 1e-5:
				s.i.append_array([a1, b1, b0])
				triangles += 1


## A lathe in vertical stripes: segments alternate `col` and `stripe` every `every` sides (Jama Masjid's black and
## white domes). Each stripe has its own vertices, so the colours do not blend.
func striped_lathe(prof: PackedVector2Array, seg: int, c: Vector3, col: Color, stripe: Color, every := 2, wide := 1) -> void:
	# `every` sides of `col`, then `wide` sides of `stripe`, round the whole turn
	var k := 0
	var dark := false
	while k < seg:
		var n := mini(wide if dark else every, seg - k)
		lathe_arc(prof, n, TAU * k / seg, TAU * n / seg, c, stripe if dark else col)
		k += n
		dark = not dark


## Part of a lathe: `n` sides from angle a0 over `span` radians.
func lathe_arc(prof: PackedVector2Array, n: int, a0: float, span: float, c: Vector3, col: Color) -> void:
	var m := prof.size()
	var pn: Array[Vector2] = []
	for k in m:
		var d := Vector2.ZERO
		if k > 0 and prof[k] != prof[k - 1]:
			d += (prof[k] - prof[k - 1]).normalized()
		if k < m - 1 and prof[k + 1] != prof[k]:
			d += (prof[k + 1] - prof[k]).normalized()
		d = d.normalized()
		pn.append(Vector2(d.y, -d.x))
	var s := _surf()
	var nb := xf.basis.inverse().transposed()
	var base := s.v.size()
	for k in m:
		for j in n + 1:
			var a := a0 + span * j / n
			var dir := Vector3(cos(a), 0.0, sin(a))
			var p := xf * (c + dir * prof[k].x + Vector3(0, prof[k].y, 0))
			s.v.append(p)
			s.n.append((nb * (dir * pn[k].x + Vector3(0, pn[k].y, 0))).normalized())
			s.c.append(col)
			top = maxf(top, p.y)
	for k in m - 1:
		if prof[k + 1] == prof[k]:
			continue
		for j in n:
			var i0 := base + k * (n + 1) + j
			var i1 := i0 + 1
			var j0 := i0 + n + 1
			var j1 := j0 + 1
			if prof[k].x > 1e-5:
				s.i.append_array([i0, i1, j0])
				triangles += 1
			if prof[k + 1].x > 1e-5:
				s.i.append_array([i1, j1, j0])
				triangles += 1


## An upright cylinder with its top cap: centre of the base c, radius r, height h; taper = top radius over r.
func cyl(c: Vector3, r: float, h: float, seg: int, col: Color, taper := 1.0, cap_top := true) -> void:
	var prof := PackedVector2Array([Vector2(r, 0), Vector2(r * taper, h)])
	if cap_top:
		prof.append_array([Vector2(r * taper, h), Vector2(0.0, h)])
	lathe(prof, seg, c, col)
	if collide:
		var pts := PackedVector3Array()
		for j in 8:
			var a := TAU * j / 8.0
			pts.append(xf * (c + Vector3(cos(a) * r, 0, sin(a) * r)))
			pts.append(xf * (c + Vector3(cos(a) * r * taper, h, sin(a) * r * taper)))
		colliders.append({"kind": "hull", "points": pts})


## A prism over a regular polygon (n sides) about c: the octagonal towers and chhatri bases.
func ngon(c: Vector3, r: float, n: int, y0: float, y1: float, col: Color, phase := 0.0) -> void:
	prism(ngon_poly(c, r, n, phase), c.y + y0, c.y + y1, col)


static func ngon_poly(c: Vector3, r: float, n: int, phase := 0.0) -> PackedVector2Array:
	var poly := PackedVector2Array()
	for k in n:
		var a := phase + TAU * k / n
		poly.append(Vector2(c.x + cos(a) * r, c.z + sin(a) * r))
	return poly


## A rod from a to b of radius r (flag poles, finial spikes, railings).
func rod(a: Vector3, b: Vector3, r: float, seg: int, col: Color) -> void:
	var d := b - a
	var len := d.length()
	if len < 1e-4:
		return
	var y := d / len
	var x := y.cross(Vector3.FORWARD if absf(y.dot(Vector3.FORWARD)) < 0.9 else Vector3.RIGHT).normalized()
	var z := x.cross(y)
	push(Transform3D(Basis(x, y, z), a))
	lathe(PackedVector2Array([Vector2(r, 0), Vector2(r, len)]), seg, Vector3.ZERO, col)
	pop()


## Shoelace area of a 2D outline (sign by winding).
static func _area(poly: PackedVector2Array) -> float:
	var a := 0.0
	for k in poly.size():
		var p := poly[k]
		var q := poly[(k + 1) % poly.size()]
		a += p.x * q.y - q.x * p.y
	return a * 0.5


## The arrays of one part: material key -> mesh arrays. A surface with the custom channels needs CUSTOM_FLAGS when it
## is added to a mesh.
func arrays_of(part_name: String) -> Dictionary:
	var out := {}
	if not parts.has(part_name):
		return out
	for k: String in parts[part_name]:
		var s: Surf = parts[part_name][k]
		if s.i.is_empty():
			continue
		var a := []
		a.resize(Mesh.ARRAY_MAX)
		a[Mesh.ARRAY_VERTEX] = s.v
		a[Mesh.ARRAY_NORMAL] = s.n
		a[Mesh.ARRAY_COLOR] = s.c
		if seams and not s.uv.is_empty() and s.uv.size() < s.v.size():
			# the pieces drawn last carried no foot (a lathe, a rod): UV.x 0
			s.uv.resize(s.v.size())
		if not s.uv.is_empty() and s.uv.size() == s.v.size():
			a[Mesh.ARRAY_TEX_UV] = s.uv
		if s.cu0.size() == s.v.size() * 4 and s.cu1.size() == s.v.size() * 4:
			a[Mesh.ARRAY_CUSTOM0] = s.cu0
			a[Mesh.ARRAY_CUSTOM1] = s.cu1
		a[Mesh.ARRAY_INDEX] = s.i
		out[k] = FINISH.finish(a, PackedInt32Array(), NO_WELD).arrays if finishing and not across else a
	if finishing and across and not out.is_empty():
		# every surface of the part finished together (P2-076 round 4, mesh_finish_many.gd): a layer drawn as a surface
		# of its own (lane lines, a mural, glow cards) never lies in one plane with the surface under it
		var keys := out.keys()
		var done := FINISH_MANY.finish_many(keys.map(func(k: String) -> Array: return out[k]), NO_WELD)
		for i in keys.size():
			if (done[i][Mesh.ARRAY_INDEX] as PackedInt32Array).is_empty():
				out.erase(keys[i])
			else:
				out[keys[i]] = done[i]
	return out


## The arrays of every part ({part: {material key: arrays}}), finished together when `finishing`: a face of one part
## never lies in one plane with a face of another (P2-076 round 4: the parts of one landmark level are drawn at once).
func arrays_of_parts() -> Dictionary:
	var was := finishing
	finishing = false
	var out := {}
	var flat := []
	var at := []
	for name: String in part_names():
		out[name] = arrays_of(name)
		for k: String in out[name]:
			flat.append(out[name][k])
			at.append([name, k])
	finishing = was
	if was and not flat.is_empty():
		var done := FINISH_MANY.finish_many(flat, NO_WELD)
		for i in at.size():
			if (done[i][Mesh.ARRAY_INDEX] as PackedInt32Array).is_empty():
				(out[at[i][0]] as Dictionary).erase(at[i][1])
			else:
				out[at[i][0]][at[i][1]] = done[i]
	return out


## Triangles drawn so far into a part.
func count(part_name: String) -> int:
	var n := 0
	for k: String in parts.get(part_name, {}):
		n += (parts[part_name][k] as Surf).i.size() / 3
	return n


func part_names() -> Array:
	var names := parts.keys()
	names.sort()
	return names
