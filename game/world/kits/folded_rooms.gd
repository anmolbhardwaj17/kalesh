## (P2-350) The Chandni Chowk shops as real folded rooms (owner 2026-11-25: "fold into a cube with an open top"). A shop
## bay of a folded kit (interior_rooms.gd FOLDED) gets a recess: its opening is cut out of the tile's building shell
## (shell_cut.gd) and a box room stands behind it, five panels (back, left, right, ceiling, floor; ten triangles) facing
## in, each drawn from its own cell of the trade's unfolded box net image (room_nets.gd: the owner's net, a plus-shaped
## cross on a 3 x 3 grid, or a stand-in unfolded from the old room photo), so no wall ever stretches and the room is
## right from any angle. Real light: the sun comes in through the cut opening with the shell's shadow round it, the
## street lamps light it, and the shop's own tubes are its emission (game/render/shaders/room_b.gdshader). While a
## trade's net is the stand-in, the solid things of its old photo (interior_rooms.gd PROPS: counters, a gaddi, sacks)
## stand in the room as boxes drawn from the photo through its pinhole. One mesh per tile (all its folded shops), built
## from CPU arrays on the worker that builds the tile (buildings.gd prepare). Pure: safe on any thread.
extends RefCounted

const M := preload("res://world/kits/module_mesh.gd")
const Modules := preload("res://world/kits/kit_modules.gd")
const Rooms := preload("res://world/kits/interior_rooms.gd")

## the room's depth behind the shell wall (metres; the owner's net prompt draws 2.5 m, Chowk shops run 3 to 6 m)
const DEPTH := 3.0
## the shop floor: level with the top of the threshold step (kit_modules.gd _shop bevel_box to 0.18)
const FLOOR_Y := 0.18
## the opening's top (kit_modules.gd _shop `top`): the ceiling meets the lintel there
const TOP := 2.55
## the room's open front: the wall skin's plane, where the module's reveal starts (module_mesh.gd SKIN)
const FRONT := M.SKIN
## the floor runs over the step's bevelled back edge (kit_modules.gd _shop step bevel 0.03)
const FLOOR_FRONT := 0.03
## panel ids (CUSTOM0.w = face + 8 * room)
const BACK := 0
const LEFT := 1
const RIGHT := 2
const CEIL := 3
const FLOOR := 4
const PROP := 5
## the chamfer on a prop box's street edges (metres; a third of its smallest side at most)
const PROP_CHAMFER := 0.03
## a hole must lose at least this share of its area from the shell, or its wall is not where the module says
const CUT_MIN := 0.5


## The half width of a folded kit's shop opening (kit_modules.gd _shop `w`).
static func half_width(kit: String, part: String) -> float:
	var r: Array = Modules.RECIPES.get(kit, {}).get(part, Modules.DEFAULT.get(part, ["", {}]))
	return 1.15 if (r[1] as Dictionary).get("narrow", false) else 1.3


## A MultiMesh instance's 12 floats (rows of a 3 x 4 matrix) at `b` as a transform.
static func xform(xf: PackedFloat32Array, b := 0) -> Transform3D:
	return Transform3D(Basis(Vector3(xf[b], xf[b + 4], xf[b + 8]), Vector3(xf[b + 1], xf[b + 5], xf[b + 9]),
		Vector3(xf[b + 2], xf[b + 6], xf[b + 10])), Vector3(xf[b + 3], xf[b + 7], xf[b + 11]))


## The shell hole of a fold ({xf, w}) for shell_cut.gd: the opening from the shop floor to the lintel on the shell wall
## (the module frame's z 0), with its area (m2).
static func hole(f: Dictionary) -> Dictionary:
	var t := xform(f.xf)
	var w := float(f.w)
	var sx := t.basis.x.length()
	var sy := t.basis.y.length()
	var h := {"o": t.origin, "ex": t.basis.x / sx, "ey": t.basis.y / sy, "n": t.basis.z.normalized(),
		"x0": -w * sx, "x1": w * sx, "y0": FLOOR_Y * sy, "y1": TOP * sy}
	h["area"] = (float(h.x1) - float(h.x0)) * (float(h.y1) - float(h.y0))
	return h


## The holes of a tile's folds, in order.
static func holes(folds: Array) -> Array:
	var out := []
	for f: Dictionary in folds:
		out.append(hole(f))
	return out


## The room mesh arrays of a tile's folds (each {xf, room, w}; `props` true draws the stand-in props of rooms that
## have them): one surface of VERTEX, NORMAL, UV (the room's width and height in metres), UV2 (its depth in metres, 0),
## CUSTOM0 (the point over the room box: x 0 left to 1 right, y 0 ceiling to 1 floor, z 0 front to 1 back; w the
## panel + 8 * room) and INDEX. Empty when there are no folds.
static func arrays(folds: Array, props := true) -> Array:
	var s := Sink.new()
	for f: Dictionary in folds:
		s.room(xform(f.xf), int(f.room), float(f.w), props)
	return s.arrays()


## The mesh of a tile's folded rooms (null when it has none), with the room material.
static func mesh(folds: Array, material: Material, props := true) -> ArrayMesh:
	var a := arrays(folds, props)
	if a.is_empty():
		return null
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a, [], {}, Mesh.ARRAY_CUSTOM_RGBA_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT)
	m.surface_set_material(0, material)
	m.surface_set_name(0, "folded_rooms")
	return m


class Sink:
	var v := PackedVector3Array()
	var n := PackedVector3Array()
	var uv := PackedVector2Array()
	var uv2 := PackedVector2Array()
	var cu := PackedFloat32Array()
	var idx := PackedInt32Array()
	var _t := Transform3D()
	var _nb := Basis()
	var _w := 1.3
	var _room := 0
	var _dims := Vector2.ONE
	var _depth := DEPTH

	func arrays() -> Array:
		if idx.is_empty():
			return []
		var a := []
		a.resize(Mesh.ARRAY_MAX)
		a[Mesh.ARRAY_VERTEX] = v
		a[Mesh.ARRAY_NORMAL] = n
		a[Mesh.ARRAY_TEX_UV] = uv
		a[Mesh.ARRAY_TEX_UV2] = uv2
		a[Mesh.ARRAY_CUSTOM0] = cu
		a[Mesh.ARRAY_INDEX] = idx
		return a

	## The box room behind one shop opening, in the module frame of its instance `t`.
	func room(t: Transform3D, code: int, w: float, props: bool) -> void:
		_t = t
		_nb = t.basis.inverse().transposed()
		_w = w
		_room = code
		_dims = Vector2(2.0 * w * t.basis.x.length(), (TOP - FLOOR_Y) * t.basis.y.length())
		_depth = (FRONT + DEPTH) * t.basis.z.length()
		var x0 := -w
		var x1 := w
		var zb := -DEPTH
		# (each face's corners counter-clockwise seen from inside the room, the side it faces)
		quad(BACK, [Vector3(x0, FLOOR_Y, zb), Vector3(x1, FLOOR_Y, zb), Vector3(x1, TOP, zb), Vector3(x0, TOP, zb)])
		quad(LEFT, [Vector3(x0, FLOOR_Y, FRONT), Vector3(x0, FLOOR_Y, zb), Vector3(x0, TOP, zb), Vector3(x0, TOP, FRONT)])
		quad(RIGHT, [Vector3(x1, FLOOR_Y, zb), Vector3(x1, FLOOR_Y, FRONT), Vector3(x1, TOP, FRONT), Vector3(x1, TOP, zb)])
		quad(CEIL, [Vector3(x0, TOP, zb), Vector3(x1, TOP, zb), Vector3(x1, TOP, FRONT), Vector3(x0, TOP, FRONT)])
		quad(FLOOR, [Vector3(x0, FLOOR_Y, FLOOR_FRONT), Vector3(x1, FLOOR_Y, FLOOR_FRONT), Vector3(x1, FLOOR_Y, zb), Vector3(x0, FLOOR_Y, zb)])
		if not props or code < 0 or code >= Rooms.ROOMS.size():
			return
		for p: Array in Rooms.PROPS.get(Rooms.ROOMS[code], []):
			prop(p)

	## A prop box of interior_rooms.gd PROPS ([x0, x1, z0, z1, top y] over the room box): its top, its front and the
	## sides that do not stand against a wall (its back faces the back wall: never seen from the street). Every edge
	## the street sees is chamfered by PROP_CHAMFER (P2-521: a counter's top front edge is worn round, never a bare
	## right angle), with a corner triangle where three chamfers meet.
	func prop(p: Array) -> void:
		var a := at(Vector3(float(p[0]), float(p[4]), float(p[2])))
		var b := at(Vector3(float(p[1]), 1.0, float(p[3])))
		var lo := a.min(b)
		var hi := a.max(b)
		var size := hi - lo
		var c := minf(PROP_CHAMFER, minf(size.x, minf(size.y, size.z)) / 3.0)
		var sides := [float(p[0]) > 0.01, float(p[1]) < 0.99]
		var cl := c if sides[0] else 0.0
		var cr := c if sides[1] else 0.0
		var x0 := lo.x
		var x1 := hi.x
		var y0 := lo.y
		var y1 := hi.y
		var z0 := lo.z
		var z1 := hi.z
		# the top, the front and the open sides, each shrunk off its chamfered edges
		face(Vector3.UP, [Vector3(x0 + cl, y1, z1 - c), Vector3(x1 - cr, y1, z1 - c), Vector3(x1 - cr, y1, z0), Vector3(x0 + cl, y1, z0)])
		face(Vector3.BACK, [Vector3(x0 + cl, y0, z1), Vector3(x1 - cr, y0, z1), Vector3(x1 - cr, y1 - c, z1), Vector3(x0 + cl, y1 - c, z1)])
		# the top front chamfer
		face(Vector3(0, 1, 1), [Vector3(x0 + cl, y1 - c, z1), Vector3(x1 - cr, y1 - c, z1), Vector3(x1 - cr, y1, z1 - c), Vector3(x0 + cl, y1, z1 - c)])
		for i in 2:
			if not sides[i]:
				continue
			var s := -1.0 if i == 0 else 1.0
			var xo := x0 if i == 0 else x1
			var xi := xo - s * c
			var out := Vector3(s, 0, 0)
			face(out, [Vector3(xo, y0, z0), Vector3(xo, y0, z1 - c), Vector3(xo, y1 - c, z1 - c), Vector3(xo, y1 - c, z0)])
			# the top side chamfer, the front side chamfer and their corner
			face(out + Vector3.UP, [Vector3(xo, y1 - c, z0), Vector3(xo, y1 - c, z1 - c), Vector3(xi, y1, z1 - c), Vector3(xi, y1, z0)])
			face(out + Vector3.BACK, [Vector3(xo, y0, z1 - c), Vector3(xi, y0, z1), Vector3(xi, y1 - c, z1), Vector3(xo, y1 - c, z1 - c)])
			face(out + Vector3(0, 1, 1), [Vector3(xo, y1 - c, z1 - c), Vector3(xi, y1 - c, z1), Vector3(xi, y1, z1 - c)])

	## A prop polygon (3 or 4 corners of the module frame) facing `out`: wound so its normal points there.
	func face(out: Vector3, c: Array) -> void:
		var nm: Vector3 = ((c[1] as Vector3) - (c[0] as Vector3)).cross((c[2] as Vector3) - (c[0] as Vector3))
		if nm.dot(out) < 0.0:
			c.reverse()
		quad(PROP, c)

	## A point of the room box over its size (x 0 left to 1 right, y 0 ceiling to 1 floor, z 0 front to 1 back) in the
	## module frame, and back.
	func at(h: Vector3) -> Vector3:
		return Vector3(-_w + h.x * 2.0 * _w, TOP - h.y * (TOP - FLOOR_Y), FRONT - h.z * (FRONT + DEPTH))

	func over(p: Vector3) -> Vector3:
		return Vector3((p.x + _w) / (2.0 * _w), (TOP - p.y) / (TOP - FLOOR_Y), (FRONT - p.z) / (FRONT + DEPTH))

	## A quad (or a triangle) of the module frame (corners counter-clockwise seen from the side it faces), drawn in the
	## tile frame.
	func quad(face: int, c: Array) -> void:
		var c0: Vector3 = c[0]
		var nm: Vector3 = ((c[1] as Vector3) - c0).cross((c[2] as Vector3) - c0)
		var nw: Vector3 = (_nb * nm).normalized()
		var base := v.size()
		for p: Vector3 in c:
			v.append(_t * p)
			n.append(nw)
			uv.append(_dims)
			uv2.append(Vector2(_depth, 0.0))
			var h := over(p)
			cu.append_array([h.x, h.y, h.z, float(face + 8 * _room)])
		idx.append_array([base, base + 2, base + 1])
		if c.size() == 4:
			idx.append_array([base, base + 3, base + 2])
