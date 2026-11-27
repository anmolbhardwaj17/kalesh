## The mesh sink of the area kit modules (P2-010): one surface of flat quads and boxes in the module frame (x along
## the wall to the right seen from outside, y up, z out of the wall; a bay is authored MODULE_W wide and MODULE_H high
## and the instance scales it, tools/bake/areas/facade.ts). Every vertex carries its part: COLOR (an sRGB colour, or a
## shade when the colour comes from elsewhere), UV2 = (part code, colour mode) and UV (atlas coordinates for the atlas
## and board codes), read by the kit shader (game/render/shaders/kit_b.gdshader). Pure arrays: safe on any thread.
## Winding as the landmark kit: points counter-clockwise seen from the side they face, written clockwise.
extends RefCounted

const MODULE_W := 3.0
const MODULE_H := 3.2
const PARAPET_H := 1.0
## the wall skin sits this far in front of the shell wall, so the two never fight for depth
const SKIN := 0.05
## The coplanar layer table (P2-076): every layer laid on a face sits at least LAYER.STEP (4 mm) off it.
const LAYER := preload("res://world/kits/layers.gd")
## The mesh finish step (P2-076 round 3): every module goes through it before it becomes a surface, judged at the
## smallest scale an instance gives it (a 1.3 m bay across, a low storey up).
const FINISH := preload("res://world/kits/mesh_finish.gd")
const SCALE_MIN := Vector3(1.3 / 3.0, 0.7, 1.0)

## part codes (kit_b.gdshader): tiling layers 0 to 7, then painted iron, atlas, sign board, dark interior, and a room
## seen through an opening by interior mapping (P2-056: UV is the opening's place on the room's front, v down; COLOR r
## the room depth over its width / 4, g the class (0 shop, 1 window), b glass)
const RENDER := 0
const BRICK := 1
const STONE := 2
const CONCRETE := 3
const SHUTTER := 4
const WOOD := 5
const GLASS := 6
const CLOTH := 7
const IRON := 8
const ATLAS := 9
const BOARD := 10
const INTERIOR := 11
const ROOM := 12
## one of the owner's close range surface images (P2-082, kit_surfaces.gd): COLOR is data (Surf.paint), UV runs over
## the image (v down)
const SURF := 13
## colour modes: the vertex colour, the wall colour of the building times it, a kit accent per bay, a second accent
const OWN := 0
const WALL := 1
const ACCENT := 2
const ACCENT2 := 3
## detail levels of a quad (P2-010 perf, mesh LOD index buffers): FINE quads (balusters, grille, cage and gate bars,
## rails, reveals) draw in LOD 0 only; RELIEF (slabs, sills, ledges, awnings, boxes) in LODs 0 and 1; FACE (the wall
## skin, openings, boards) in every LOD. A MultiMesh picks its LOD by the distance of its cell (Godot mesh LOD).
const FACE := 0
const RELIEF := 1
const FINE := 2
## LOD switch distances in metres at a 1280 px wide view (FOV 70): LOD 1 past LOD1_M, LOD 2 past LOD2_M (P2-104: 66
## and 125, were 80 and 150; a FINE bar of 2 to 4 cm is under half a pixel past 66 m; the switch goes by the distance
## of the 125 m cell's box, so most modules switch later still; measured the largest single cut of the buildings cost)
const LOD1_M := 66.0
const LOD2_M := 125.0

var v := PackedVector3Array()
var n := PackedVector3Array()
var c := PackedColorArray()
var uv := PackedVector2Array()
var uv2 := PackedVector2Array()
var idx := PackedInt32Array()
var triangles := 0
## current paint
var code := RENDER
var mode := WALL
var col := Color(1, 1, 1)
## true while fine detail is drawn (FINE); `face` true while flat wall faces are drawn (FACE); otherwise RELIEF
var fine := false
var face := false
## the detail level of each quad, in order
var levels := PackedByteArray()
## contact grime (P2-082, kit shader): while true, quads no taller than GROUND_SPAN darken toward the street level (the
## vertex alpha, 1 clean), so a wall foot, a step or a counter base sits in the dirt it collects
var ground := false
## chamfered boxes (P2-083, `box`): off for a piece that must keep square corners
var soft := true
const SOFT_MIN := 0.15
const SOFT_E := 0.018
const GROUND_H := 0.5
const GROUND_SPAN := 0.75
## (P2-313) goods a shop puts out at its step (kit_goods.gd): while true, quads carry SPILL_FLAG on their colour mode
## (UV2.y), and the kit shader's vertex() takes them in when the shop's shutter is down (surface_b.gdshaderinc)
var spill := false
const SPILL_FLAG := 8.0


## (P2-104) a part's roughness rides in the fraction of UV2: x = code + its wear share * ROUGH_PACK, y = mode + its
## roughness * ROUGH_PACK (both under 0.5, so roundi still reads the code and mode), and the kit shader's vertex() reads
## it with one attribute instead of working it out from the code, flags and glass (the depth prepass runs vertex() too)
const ROUGH_PACK := 0.45


## The roughness of a part and the share of the wear that raises it, (roughness, share), from its code and vertex
## colour (the flags of a board in b, a room's glass in b). The close range surfaces (SURF) pick their layer per bay:
## the shader works theirs out itself. Pure; the same table as the kit shader's part_rough.
static func part_rough(part_code: int, colour: Color) -> Vector2:
	if part_code <= GLASS or part_code == CLOTH:
		match part_code:
			GLASS:
				return Vector2(0.1, 0.25)
			SHUTTER:
				return Vector2(0.55, 1.0)
			WOOD:
				return Vector2(0.75, 1.0)
			STONE:
				return Vector2(0.82, 1.0)
		return Vector2(0.92, 1.0)
	if part_code == IRON:
		return Vector2(0.5, 0.5)
	if part_code == ATLAS:
		return Vector2(0.8, 0.5)
	if part_code == BOARD:
		var f := roundi(colour.b * 255.0)
		var kr := 0.65
		if f & 64:
			kr = 0.25
		elif f & 8:
			kr = 0.4
		elif f & 32:
			kr = 0.3
		elif f & 2:
			kr = 0.25
		elif (f & 17) == 1:
			kr = 0.92
		elif f & 16:
			kr = 0.55
		return Vector2(kr, 1.0 if ((f & 16) != 0 or (f & 17) == 1) else 0.2)
	if part_code == ROOM:
		return Vector2(lerpf(0.85, 0.08, colour.b), 0.0)
	if part_code == SURF:
		return Vector2(0.82, 0.35)
	return Vector2(1.0, 0.3)


func paint(part_code: int, colour_mode: int, colour := Color(1, 1, 1)) -> void:
	code = part_code
	mode = colour_mode
	col = colour


## A flat quad a b c d, counter-clockwise seen from the side it faces; atlas UVs for its corners (optional).
func quad(a: Vector3, b: Vector3, cc: Vector3, d: Vector3, uvs: PackedVector2Array = PackedVector2Array(), ao := PackedFloat32Array()) -> void:
	var nrm := (b - a).cross(cc - a) + (cc - a).cross(d - a)
	if nrm.length_squared() < 1e-12:
		return
	nrm = nrm.normalized()
	var base := v.size()
	v.append_array([a, b, cc, d])
	n.append_array([nrm, nrm, nrm, nrm])
	if ao.size() == 4 or (ground and code < BOARD):
		var span := maxf(maxf(a.y, b.y), maxf(cc.y, d.y)) - minf(minf(a.y, b.y), minf(cc.y, d.y))
		var pts := [a, b, cc, d]
		for i in 4:
			var k := ao[i] if ao.size() == 4 else 1.0
			if ground and code < BOARD and span <= GROUND_SPAN:
				k = minf(k, lerpf(0.45, 1.0, clampf(pts[i].y / GROUND_H, 0.0, 1.0)))
			c.append(Color(col.r, col.g, col.b, k))
	else:
		c.append_array([col, col, col, col])
	if uvs.size() == 4:
		uv.append_array(uvs)
	else:
		uv.append_array([Vector2.ZERO, Vector2.ZERO, Vector2.ZERO, Vector2.ZERO])
	var r := part_rough(code, col)
	var p := Vector2(code + r.y * ROUGH_PACK, mode + r.x * ROUGH_PACK + (SPILL_FLAG if spill else 0.0))
	levels.append(FINE if fine else (FACE if face else RELIEF))
	uv2.append_array([p, p, p, p])
	idx.append_array([base, base + 2, base + 1, base, base + 3, base + 2])
	triangles += 2


## A rectangle facing +z at depth z, x0..x1 by y0..y1; `atlas` (x, y, w, h in 0..1) maps it onto the atlas, or a
## board (0..1 across the whole board).
func front(x0: float, y0: float, x1: float, y1: float, z: float, atlas := Rect2()) -> void:
	var uvs := PackedVector2Array()
	if atlas.size != Vector2.ZERO:
		var p := atlas.position
		var s := atlas.size
		uvs = PackedVector2Array([Vector2(p.x, p.y + s.y), Vector2(p.x + s.x, p.y + s.y), Vector2(p.x + s.x, p.y), Vector2(p.x, p.y)])
	quad(Vector3(x0, y0, z), Vector3(x1, y0, z), Vector3(x1, y1, z), Vector3(x0, y1, z), uvs)


## A box from lo to hi. `back` false leaves out the face against the wall (-z), `bottom` false the underside.
## A solid box (every side SOFT_MIN, 15 cm, or more: piers, plinths, beams, steps, tanks; not bars, sills or thin slabs)
## gets its arrises chamfered (P2-083, `soft`): the owner's "too
## clean and sharp" was every slab, pier, plinth and beam meeting at a bare right angle; a chamfer catches a line of
## light. The chamfers are FINE quads (LOD 0 only, within 66 m), so they add nothing to the far levels.
func box(lo: Vector3, hi: Vector3, back := false, bottom := true) -> void:
	var d := hi - lo
	if soft and not fine and minf(d.x, minf(d.y, d.z)) >= SOFT_MIN:
		_soft_box(lo, hi, back, bottom, minf(SOFT_E, minf(d.x, minf(d.y, d.z)) * 0.2))
		return
	var p := [Vector3(lo.x, lo.y, lo.z), Vector3(hi.x, lo.y, lo.z), Vector3(hi.x, lo.y, hi.z), Vector3(lo.x, lo.y, hi.z),
		Vector3(lo.x, hi.y, lo.z), Vector3(hi.x, hi.y, lo.z), Vector3(hi.x, hi.y, hi.z), Vector3(lo.x, hi.y, hi.z)]
	quad(p[4], p[7], p[6], p[5]) # top
	quad(p[2], p[6], p[7], p[3]) # +z
	quad(p[3], p[7], p[4], p[0]) # -x
	quad(p[1], p[5], p[6], p[2]) # +x
	if back:
		quad(p[0], p[4], p[5], p[1])
	if bottom:
		quad(p[0], p[1], p[2], p[3])


## The box of `box` with a chamfer `e` on every edge between two faces it draws (an edge against a face left out,
## the wall behind or the ground below, stays square: the box stands against something there), and a small
## triangle at each corner where three chamfers meet. The faces keep the box's level; the chamfers are FINE.
func _soft_box(lo: Vector3, hi: Vector3, back: bool, bottom: bool, e: float) -> void:
	var c := (lo + hi) * 0.5
	# which of the six faces are drawn: [axis][0 the low side, 1 the high side]
	var has := [[true, true], [bottom, true], [back, true]]
	var was := fine
	for i in 3:
		var j := (i + 1) % 3
		var k := (i + 2) % 3
		for si in 2:
			if not has[i][si]:
				continue
			# the face, set in by the chamfer wherever its neighbour is drawn
			var p := Vector3.ZERO
			p[i] = hi[i] if si == 1 else lo[i]
			var j0: float = lo[j] + (e if has[j][0] else 0.0)
			var j1: float = hi[j] - (e if has[j][1] else 0.0)
			var k0: float = lo[k] + (e if has[k][0] else 0.0)
			var k1: float = hi[k] - (e if has[k][1] else 0.0)
			var q := [p, p, p, p]
			for n in 4:
				var v: Vector3 = p
				v[j] = j0 if n == 0 or n == 3 else j1
				v[k] = k0 if n < 2 else k1
				q[n] = v
			outq(q[0], q[1], q[2], q[3], c)
			# the chamfers to the faces of the next axis (each pair once)
			fine = true
			for sj in 2:
				if not has[j][sj]:
					continue
				var a := Vector3.ZERO
				var b := Vector3.ZERO
				a[i] = p[i]
				a[j] = (hi[j] - e) if sj == 1 else (lo[j] + e)
				b[i] = (hi[i] - e) if si == 1 else (lo[i] + e)
				b[j] = hi[j] if sj == 1 else lo[j]
				var a0 := a
				var a1 := a
				var b0 := b
				var b1 := b
				a0[k] = k0
				b0[k] = k0
				a1[k] = k1
				b1[k] = k1
				outq(a0, a1, b1, b0, c)
				# the corner triangles at both ends of this chamfer, once per corner (from the pair of axes 0 and 1)
				if i == 0:
					for sk in 2:
						if not has[k][sk]:
							continue
						var t := Vector3.ZERO
						t[i] = b[i]
						t[j] = a[j]
						t[k] = hi[k] if sk == 1 else lo[k]
						var ea: Vector3 = a1 if sk == 1 else a0
						var eb: Vector3 = b1 if sk == 1 else b0
						outq(ea, eb, t, t, c)
			fine = was


## A face of a solid whose centre is `ctr`: wound so it faces away from the centre (P2-082 bevelled boxes). With
## `planar` > 0 its UV is the face's planar projection in units of `planar` metres (v down), for tiling surfaces.
func outq(a: Vector3, b: Vector3, cc: Vector3, d: Vector3, ctr: Vector3, planar := 0.0) -> void:
	var nrm := (b - a).cross(cc - a) + (cc - a).cross(d - a)
	var pts := [a, b, cc, d]
	if nrm.dot((a + b + cc + d) * 0.25 - ctr) < 0.0:
		pts = [a, d, cc, b]
		nrm = -nrm
	var uvs := PackedVector2Array()
	if planar > 0.0:
		var an := nrm.abs()
		for p: Vector3 in pts:
			if an.y >= an.x and an.y >= an.z:
				uvs.append(Vector2(p.x, p.z) / planar)
			elif an.z >= an.x:
				uvs.append(Vector2(p.x, -p.y) / planar)
			else:
				uvs.append(Vector2(p.z, -p.y) / planar)
	quad(pts[0], pts[1], pts[2], pts[3], uvs)


## A box from lo to hi with its three front edges (top, left, right, toward +z) and its two top side edges chamfered by
## `e` (P2-082: hard 90 degree edges read as cardboard up close; a chamfer catches a line of light). The back face is
## left out unless `back` (it stands against the wall), the bottom too unless `bottom`.
## `sides` false keeps the left and right edges square (a run of boxes laid end to end, a walk floor a bay at a time:
## chamfered ends met in a V groove that read as a black crack at 2 m, P2-083 step 2).
func bevel_box(lo: Vector3, hi: Vector3, e: float, planar := 0.0, bottom := false, back := false, top := true, sides := true) -> void:
	e = minf(e, minf((hi.x - lo.x) * 0.45, minf((hi.y - lo.y) * 0.45, (hi.z - lo.z) * 0.45)))
	var c := (lo + hi) * 0.5
	var x0 := lo.x
	var x1 := hi.x
	var y0 := lo.y
	var y1 := hi.y
	var z0 := lo.z
	var z1 := hi.z
	if not sides:
		# front, top (unless the caller lays it), the two ends square, and only the front top edge chamfered
		outq(Vector3(x0, y0, z1), Vector3(x1, y0, z1), Vector3(x1, y1 - e, z1), Vector3(x0, y1 - e, z1), c, planar)
		if top:
			outq(Vector3(x0, y1, z0), Vector3(x1, y1, z0), Vector3(x1, y1, z1 - e), Vector3(x0, y1, z1 - e), c, planar)
		outq(Vector3(x0, y0, z0), Vector3(x0, y0, z1), Vector3(x0, y1 - e, z1), Vector3(x0, y1, z0), c, planar)
		outq(Vector3(x0, y1 - e, z1), Vector3(x0, y1, z1 - e), Vector3(x0, y1, z0), Vector3(x0, y1, z0), c, planar)
		outq(Vector3(x1, y0, z0), Vector3(x1, y0, z1), Vector3(x1, y1 - e, z1), Vector3(x1, y1, z0), c, planar)
		outq(Vector3(x1, y1 - e, z1), Vector3(x1, y1, z1 - e), Vector3(x1, y1, z0), Vector3(x1, y1, z0), c, planar)
		outq(Vector3(x0, y1 - e, z1), Vector3(x1, y1 - e, z1), Vector3(x1, y1, z1 - e), Vector3(x0, y1, z1 - e), c, planar)
		if bottom:
			outq(Vector3(x0, y0, z0), Vector3(x1, y0, z0), Vector3(x1, y0, z1), Vector3(x0, y0, z1), c, planar)
		if back:
			outq(Vector3(x0, y0, z0), Vector3(x1, y0, z0), Vector3(x1, y1, z0), Vector3(x0, y1, z0), c, planar)
		return
	# front, top, sides
	outq(Vector3(x0 + e, y0, z1), Vector3(x1 - e, y0, z1), Vector3(x1 - e, y1 - e, z1), Vector3(x0 + e, y1 - e, z1), c, planar)
	# (`top` false: the caller lays the top itself, a walk floor with its dirt, kit_modules.gd _walk_top)
	if top:
		outq(Vector3(x0 + e, y1, z0), Vector3(x1 - e, y1, z0), Vector3(x1 - e, y1, z1 - e), Vector3(x0 + e, y1, z1 - e), c, planar)
	outq(Vector3(x0, y0, z0), Vector3(x0, y0, z1 - e), Vector3(x0, y1 - e, z1 - e), Vector3(x0, y1 - e, z0), c, planar)
	outq(Vector3(x1, y0, z0), Vector3(x1, y0, z1 - e), Vector3(x1, y1 - e, z1 - e), Vector3(x1, y1 - e, z0), c, planar)
	# chamfers: top front, left front, right front, top left, top right, and the two front top corners
	outq(Vector3(x0 + e, y1 - e, z1), Vector3(x1 - e, y1 - e, z1), Vector3(x1 - e, y1, z1 - e), Vector3(x0 + e, y1, z1 - e), c, planar)
	outq(Vector3(x0, y0, z1 - e), Vector3(x0 + e, y0, z1), Vector3(x0 + e, y1 - e, z1), Vector3(x0, y1 - e, z1 - e), c, planar)
	outq(Vector3(x1, y0, z1 - e), Vector3(x1 - e, y0, z1), Vector3(x1 - e, y1 - e, z1), Vector3(x1, y1 - e, z1 - e), c, planar)
	outq(Vector3(x0, y1 - e, z0), Vector3(x0, y1 - e, z1 - e), Vector3(x0 + e, y1, z1 - e), Vector3(x0 + e, y1, z0), c, planar)
	outq(Vector3(x1, y1 - e, z0), Vector3(x1, y1 - e, z1 - e), Vector3(x1 - e, y1, z1 - e), Vector3(x1 - e, y1, z0), c, planar)
	outq(Vector3(x0, y1 - e, z1 - e), Vector3(x0 + e, y1 - e, z1), Vector3(x0 + e, y1, z1 - e), Vector3(x0 + e, y1, z1 - e), c, planar)
	outq(Vector3(x1, y1 - e, z1 - e), Vector3(x1 - e, y1 - e, z1), Vector3(x1 - e, y1, z1 - e), Vector3(x1 - e, y1, z1 - e), c, planar)
	if bottom:
		outq(Vector3(x0, y0, z0), Vector3(x1, y0, z0), Vector3(x1, y0, z1), Vector3(x0, y0, z1), c, planar)
	if back:
		outq(Vector3(x0, y0, z0), Vector3(x1, y0, z0), Vector3(x1, y1 - e, z0), Vector3(x0, y1 - e, z0), c, planar)
		outq(Vector3(x0, y1 - e, z0), Vector3(x1, y1 - e, z0), Vector3(x1 - e, y1, z0), Vector3(x0 + e, y1, z0), c, planar)


## A thin bar from a to b (points in the frame), square section `t`; for railings, grilles and posts.
## (P2-320) A sloped bar (an awning arm, a stall brace) is a square tube along its line: it was the box round both ends,
## so a 3 cm arm from the wall down to an awning's front bar stood as a 0.45 m by 0.86 m plate through the cloth, the
## owner's black wedges over every awning.
func bar(a: Vector3, b: Vector3, t: float) -> void:
	var h := t * 0.5
	var was := fine
	fine = true
	var d := b - a
	var ad := d.abs()
	var axes := int(ad.x > 1e-4) + int(ad.y > 1e-4) + int(ad.z > 1e-4)
	if axes <= 1:
		box(Vector3(minf(a.x, b.x) - h, minf(a.y, b.y) - h, minf(a.z, b.z) - h), Vector3(maxf(a.x, b.x) + h, maxf(a.y, b.y) + h, maxf(a.z, b.z) + h), false, true)
	else:
		var dn := d.normalized()
		# one side across the bar and level where it can be (an arm in a plane square to the wall keeps its sides
		# upright), the other square to both
		var s := dn.cross(Vector3.UP)
		if s.length_squared() < 1e-6:
			s = dn.cross(Vector3.RIGHT)
		s = s.normalized() * h
		var u := s.cross(dn).normalized() * h
		var ctr := (a + b) * 0.5
		var ring := [-s - u, s - u, s + u, -s + u]
		for i in 4:
			var p: Vector3 = ring[i]
			var q: Vector3 = ring[(i + 1) % 4]
			outq(a + p, a + q, b + q, b + p, ctr)
		outq(a + ring[0], a + ring[1], a + ring[2], a + ring[3], ctr)
		outq(b + ring[0], b + ring[1], b + ring[2], b + ring[3], ctr)
	fine = was


## A sloped flat strip (stair flight, awning): four corners, both sides drawn.
func both(a: Vector3, b: Vector3, cc: Vector3, d: Vector3, uvs := PackedVector2Array()) -> void:
	quad(a, b, cc, d, uvs)
	var r := PackedVector2Array()
	if uvs.size() == 4:
		r = PackedVector2Array([uvs[0], uvs[3], uvs[2], uvs[1]])
	quad(a, d, cc, b, r)


## The wall skin of a bay from y0 to y1 with rectangular openings (x0, y0, x1, y1 each), at z SKIN.
func skin(y0: float, y1: float, holes: Array, x0 := -MODULE_W * 0.5, x1 := MODULE_W * 0.5) -> void:
	# split into horizontal bands at every hole edge, then fill each band between the holes it crosses
	var was := face
	face = true
	var ys := [y0, y1]
	if ground and y0 < GROUND_H and y1 > GROUND_H:
		ys.append(GROUND_H)
	for h: Rect2 in holes:
		ys.append(clampf(h.position.y, y0, y1))
		ys.append(clampf(h.end.y, y0, y1))
	ys.sort()
	for k in ys.size() - 1:
		var a: float = ys[k]
		var b: float = ys[k + 1]
		if b - a < 1e-4:
			continue
		var mid := (a + b) * 0.5
		var xs := []
		for h: Rect2 in holes:
			if mid > h.position.y and mid < h.end.y:
				xs.append([h.position.x, h.end.x])
		xs.sort_custom(func(p, q): return p[0] < q[0])
		var x := x0
		for s: Array in xs:
			if s[0] > x + 1e-4:
				front(x, a, s[0], b, SKIN)
			x = maxf(x, s[1])
		if x < x1 - 1e-4:
			front(x, a, x1, b, SKIN)
	face = was


## Front-only bars of a painted iron railing from x0 to x1 at depth z, height h above y; posts every `step`.
func railing(x0: float, x1: float, y: float, h: float, z: float, step := 0.16) -> void:
	paint(IRON, ACCENT)
	bar(Vector3(x0, y + h, z), Vector3(x1, y + h, z), 0.04)
	# (the low rail a layer proud of the balusters it crosses, P2-076)
	front(x0, y + 0.1, x1, y + 0.13, z + LAYER.STEP)
	var x := x0 + step * 0.5
	fine = true
	while x < x1:
		front(x - 0.01, y, x + 0.01, y + h, z)
		x += step
	fine = false


## The four reveal sides of an opening (depth d into the wall is not possible: the reveal stands out from the skin).
func reveal(r: Rect2, d: float, z := SKIN) -> void:
	var was := fine
	fine = true
	var x0 := r.position.x
	var x1 := r.end.x
	var y0 := r.position.y
	var y1 := r.end.y
	# (contact grime, P2-082: the reveal darkens into its inner corner, where it meets the door, shutter or pane)
	var o1 := PackedFloat32Array([0.55, 0.55, 1.0, 1.0])
	var o2 := PackedFloat32Array([1.0, 1.0, 0.55, 0.55])
	quad(Vector3(x0, y0, z), Vector3(x0, y1, z), Vector3(x0, y1, z + d), Vector3(x0, y0, z + d), PackedVector2Array(), o1) # left side faces +x
	quad(Vector3(x1, y0, z + d), Vector3(x1, y1, z + d), Vector3(x1, y1, z), Vector3(x1, y0, z), PackedVector2Array(), o2) # right side faces -x
	quad(Vector3(x0, y1, z), Vector3(x1, y1, z), Vector3(x1, y1, z + d), Vector3(x0, y1, z + d), PackedVector2Array(), o1) # head faces -y
	quad(Vector3(x0, y0, z + d), Vector3(x1, y0, z + d), Vector3(x1, y0, z), Vector3(x0, y0, z), PackedVector2Array(), o2) # sill faces +y
	fine = was


## The arrays of one surface (ARRAY_MAX long) after the finish step, or an empty array when nothing was drawn.
func arrays() -> Array:
	if idx.is_empty():
		return []
	return finished().arrays


## The drawn quads through the mesh finish step (mesh_finish.gd: no two faces in one plane, equal vertices welded):
## {arrays, tags (the LOD level of each triangle), cut, dropped, lifted, welded}. Built once per state of the sink.
var _done := {}


func finished() -> Dictionary:
	if not _done.is_empty() and int(_done.get("n", -1)) == idx.size():
		return _done
	var a := []
	a.resize(Mesh.ARRAY_MAX)
	a[Mesh.ARRAY_VERTEX] = v
	a[Mesh.ARRAY_NORMAL] = n
	a[Mesh.ARRAY_COLOR] = c
	a[Mesh.ARRAY_TEX_UV] = uv
	a[Mesh.ARRAY_TEX_UV2] = uv2
	a[Mesh.ARRAY_INDEX] = idx
	var tags := PackedInt32Array()
	for q in levels.size():
		tags.append_array([levels[q], levels[q]])
	# (a module repeats along the wall: where its faces reach past its bay into its copy's plane, the copy draws them)
	_done = FINISH.finish(a, tags, {"scale_min": SCALE_MIN, "repeat_x": MODULE_W})
	_done["n"] = idx.size()
	return _done


func mesh() -> ArrayMesh:
	var m := ArrayMesh.new()
	var a := arrays()
	if not a.is_empty():
		m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a, [], lods())
	return m


## The mesh as the city draws it (P2-103): the SURF quads (the owner's close range door, shutter, gate, step and wall
## images) on a surface of their own named "surf", for the kit shader's KIT_SURF variant, and every other quad on a
## surface named "kit" before it. Both share the vertex arrays (an indexed draw only runs the vertices it uses) and keep
## their LOD levels. Why: the SURF relief writes NORMAL, and with SSAO on Godot runs a shader that writes NORMAL a
## second time in its depth prepass; on one surface every kit pixel paid that.
func mesh_split() -> ArrayMesh:
	return mesh_of(split_surfaces())


## The surfaces of mesh_split() as plain data (P2-509, what the baked store keeps): [[name, arrays, lods]].
func split_surfaces() -> Array:
	var out := []
	var a := arrays()
	if a.is_empty():
		return out
	var fi: PackedInt32Array = a[Mesh.ARRAY_INDEX]
	var tags: PackedInt32Array = finished().tags
	var fuv2: PackedVector2Array = a[Mesh.ARRAY_TEX_UV2]
	for surf: bool in [false, true]:
		var keep := PackedInt32Array()
		var lv := PackedInt32Array()
		for k in tags.size():
			if (roundi(fuv2[fi[k * 3]].x) == SURF) == surf:
				keep.append_array([fi[k * 3], fi[k * 3 + 1], fi[k * 3 + 2]])
				lv.append(tags[k])
		if keep.is_empty():
			continue
		var sa := a.duplicate()
		sa[Mesh.ARRAY_INDEX] = keep
		out.append(["surf" if surf else "kit", sa, _lods(keep, lv)])
	return out


## A mesh from surfaces as split_surfaces() gives them, each named.
static func mesh_of(surfaces: Array) -> ArrayMesh:
	var m := ArrayMesh.new()
	for s: Array in surfaces:
		m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, s[1], [], s[2])
		m.surface_set_name(m.get_surface_count() - 1, s[0])
	return m


## The LOD index buffers {edge length: indices}: LOD 1 leaves out the FINE quads, LOD 2 keeps the FACE quads only; a
## level that drops nothing is left out. Godot draws LOD i once edge * view width / (distance * 2 tan(hfov / 2)) is
## under the mesh LOD threshold (1 px), so the key for a switch at d metres is d * 2 tan(hfov / 2) / 1280.
func lods() -> Dictionary:
	var a := arrays()
	return {} if a.is_empty() else _lods(a[Mesh.ARRAY_INDEX], finished().tags)


## The LOD index buffers of the triangles `ix` (3 indices a triangle) with their levels `lvs`.
func _lods(ix: PackedInt32Array, lvs: PackedInt32Array) -> Dictionary:
	var out := {}
	var k := 2.0 * tan(deg_to_rad(35.0)) * (16.0 / 9.0) / 1280.0
	var last := ix.size()
	for lv: Array in [[LOD1_M, RELIEF], [LOD2_M, FACE]]:
		var keep := PackedInt32Array()
		for q in lvs.size():
			if lvs[q] <= int(lv[1]):
				keep.append_array([ix[q * 3], ix[q * 3 + 1], ix[q * 3 + 2]])
		if keep.is_empty():
			# nothing left (a rail is bars only): one triangle with no area
			keep = PackedInt32Array([0, 0, 0])
		if keep.size() < last:
			out[float(lv[0]) * k] = keep
			last = keep.size()
	return out
