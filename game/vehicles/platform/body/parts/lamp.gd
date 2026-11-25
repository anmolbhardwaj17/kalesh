## Lamp units (P2-333, harness/design/VEHICLE_PLATFORM.md section 8 step 6): a clear lens over one or more bowls, each
## with a bulb or a projector, in a recess of an end face (the panel cutter's pocket) or any rect a body gives. Built
## from data, so any body can use it: head, tail, fog and indicator lamps.
## A unit is two parts: the lamp (bowls, bulbs, projectors: the body surface, class 5 head, 6 tail or 7 amber, their
## CUSTOM0 lamp role so the player's lamps light by state) and its lens (`lens_<lamp>`, the glass surface, class 5
## clear, 6 red or 7 amber in UV2 so vehicle_p_glass draws it as a tinted lens, mounted in the lamp).
## spec: {pid, idx, lens_idx, x: [lo, hi], y: [lo, hi] (on the face, pack space), depth (the pocket's), end (nose or
##        tail), face_z, cells: [{type: projector | reflector | bulb, role (1 low, 2 high, 3 tail, 4 reverse,
##        5 indicator, 6 fog), u: [0..1], v: [0..1] (the cell in the rect), lens: clear | red | amber}], shell (optional,
##        with sx and skin: the swept outer shell of lamp_shell.gd, which then carries the lens and the far levels; type
##        led: a shallow stepped cavity with no bulb, for LED tail units)}
## Level 0 fills the pocket: the lens set in LENS_IN with a slight bulge and a dark edge back to its seat; per cell a
## closed reflector bowl (its concave face to the front) and a bulb at its focus, or a projector (a lens dome on a dark
## barrel) in a shallower bowl. Levels 1 to 3 (no pockets in the face there): a thin box per cell (one per unit at
## levels 2 and 3) STAND_OUT proud of the face, no lens. `build(spec)` answers {lamp: [levels], lens: [levels],
## mount: {pos, dir} (the first cell's light centre: the lamp mount the headlight pool and the real lights use), depth
## (lens front to the deepest point), tris: {lamp, lens}}. Pack space: x right, y up, z back. No class_name.
extends RefCounted

const Geo := preload("res://vehicles/platform/pack_geo.gd")
const Shell := preload("res://vehicles/platform/body/parts/lamp_shell.gd")

const LENS_IN := 0.003
const BULGE := 0.0025
const SEAT := 0.006
const LENS_INSET := 0.0028
const BOWL_IN := 0.008
const WALL := 0.002
const STAND_OUT := 0.006
const CLS := {"head": 5, "tail": 6, "amber": 7}
## Colours (sRGB): the bowls are bright metallised plastic, tinted under a coloured lens.
const COL_BOWL := {"clear": Color(0.62, 0.63, 0.65), "red": Color(0.55, 0.07, 0.05), "amber": Color(0.8, 0.45, 0.08)}
## The bowls at the player level are bright metal (class 3: they mirror the light); the lamp role still lights them
## (the player's car's lamps_live); the far levels keep the lamp classes, which glow at night with no lamp state.
const CLS_BOWL := 3
const COL_BULB := Color(0.97, 0.95, 0.88)
const COL_BARREL := Color(0.09, 0.09, 0.1)
const COL_LENS := {"clear": Color(0.9, 0.92, 0.94), "red": Color(0.75, 0.04, 0.03), "amber": Color(0.95, 0.55, 0.05)}
const LENS_CLS := {"clear": 5, "red": 6, "amber": 7}
const SEG := 12


static func build(spec: Dictionary) -> Dictionary:
	var lamp_levels := []
	var lens_levels := []
	var depth := 0.0
	for lv in 4:
		var g := _geo(spec, int(spec.idx))
		var l := _geo(spec, int(spec.lens_idx))
		var shell := spec.has("shell")
		if lv == 0:
			depth = maxf(depth, _units(g, spec))
			if shell:
				# the swept outer shell carries the lens (lamp_shell.gd): its front is LENS_OFF proud of the face
				Shell.build(g, l, spec)
				depth += Shell.LENS_OFF + (LENS_IN - BULGE)
			else:
				_lens(l, spec)
		elif shell:
			Shell.far(g, spec, lv)
		else:
			_flat(g, spec, lv)
		lamp_levels.append(g.arrays())
		lens_levels.append(l.arrays())
	# the mount: the low beam's cell when the unit has one (the headlight pool starts there), else the first
	var c0: Dictionary = (spec.cells as Array)[0]
	for c: Dictionary in spec.cells:
		if int(c.get("role", 0)) == 1:
			c0 = c
	var mid := _cell_mid(spec, c0)
	var nose := str(spec.end) == "nose"
	var pos := _to_pack(spec, Vector3(mid.x, mid.y, SEAT))
	var dir := Vector3(0.0, -0.04, -1.0 if nose else 1.0).normalized()
	return {"lamp": lamp_levels, "lens": lens_levels, "mount": {"pos": pos, "dir": dir}, "depth": depth,
		"tris": {"lamp": (lamp_levels[0].idx as PackedInt32Array).size() / 3, "lens": (lens_levels[0].idx as PackedInt32Array).size() / 3}}


## A builder whose frame is the unit's: x across, y up, z into the body from the face (the tail's flips z and x so the
## faces still wind outward: the builder winds by the hints).
static func _geo(spec: Dictionary, idx: int) -> Geo:
	var g := Geo.new()
	g.set_part(idx, 0.0, 0)
	var nose := str(spec.end) == "nose"
	g.xf = Transform3D(Basis(Vector3.RIGHT, Vector3.UP, Vector3.BACK if nose else Vector3.FORWARD), Vector3(0.0, 0.0, float(spec.face_z)))
	return g


static func _to_pack(spec: Dictionary, p: Vector3) -> Vector3:
	var nose := str(spec.end) == "nose"
	return Vector3(p.x, p.y, float(spec.face_z) + (p.z if nose else -p.z))


static func _cell_mid(spec: Dictionary, c: Dictionary) -> Vector2:
	var r := _cell_rect(spec, c)
	return r.get_center()


## A cell's rect on the face (x, y).
static func _cell_rect(spec: Dictionary, c: Dictionary) -> Rect2:
	var x0 := float(spec.x[0])
	var x1 := float(spec.x[1])
	var y0 := float(spec.y[0])
	var y1 := float(spec.y[1])
	var u: Array = c.get("u", [0.0, 1.0])
	var v: Array = c.get("v", [0.0, 1.0])
	var a := Vector2(lerpf(x0, x1, float(u[0])), lerpf(y0, y1, float(v[0])))
	var b := Vector2(lerpf(x0, x1, float(u[1])), lerpf(y0, y1, float(v[1])))
	return Rect2(a.min(b), (b - a).abs())


static func _cls_of(c: Dictionary) -> int:
	var lens := str(c.get("lens", "clear"))
	return 6 if lens == "red" else (7 if lens == "amber" else 5)


## The bowls, bulbs and projectors of level 0. Answers the unit's depth (lens front to its deepest point).
static func _units(g: Geo, spec: Dictionary) -> float:
	var D := float(spec.depth)
	var deepest := 0.0
	for c: Dictionary in spec.cells:
		var r := _cell_rect(spec, c)
		var role := int(c.get("role", 1))
		var cls := _cls_of(c)
		var lens := str(c.get("lens", "clear"))
		g.set_part(g.part_id, 0.0, role)
		var ctr := r.get_center()
		var clear := float(spec.get("wall_clear", 0.003))
		var R := minf(r.size.x, r.size.y) * 0.5 - clear - 0.0025
		# an oval bowl: stretched along the cell's long side
		var sx := (r.size.x * 0.5 - clear) / maxf(R + 0.0025, 1e-4)
		var sy := (r.size.y * 0.5 - clear) / maxf(R + 0.0025, 1e-4)
		var old := g.xf
		var t := str(c.get("type", "reflector"))
		var bd := D - BOWL_IN - WALL - 0.002
		if t == "projector":
			bd = minf(bd, R * 0.9)
		# the bowl: lathe about X turned onto the unit's z (into the body), stretched to the cell
		g.xf = old * Transform3D(Basis(Vector3(0, 0, 1), Vector3(0, sy, 0), Vector3(-sx, 0, 0)), Vector3(ctr.x, ctr.y, 0.0))
		g.set_paint(COL_BOWL[lens], CLS_BOWL, 0.9)
		if t == "led":
			# an LED cavity: a stepped reflector, no bulb (the light is the bars and strips of the shell)
			g.lathe([Vector2(BOWL_IN + bd, 0.0), Vector2(BOWL_IN + bd * 0.3, R * 0.85), Vector2(BOWL_IN, R + 0.0025),
				Vector2(BOWL_IN + bd + WALL, 0.0)], int(spec.get("seg", SEG)), Vector3.ZERO, 30.0)
			deepest = maxf(deepest, BOWL_IN + bd + WALL)
			g.xf = old
			continue
		g.lathe([Vector2(BOWL_IN + bd, 0.0), Vector2(BOWL_IN + bd * 0.55, R * 0.62), Vector2(BOWL_IN + bd * 0.18, R * 0.9),
			Vector2(BOWL_IN, R), Vector2(BOWL_IN, R + 0.0025), Vector2(BOWL_IN + bd + WALL, 0.0)], int(spec.get("seg", SEG)), Vector3.ZERO, 50.0)
		deepest = maxf(deepest, BOWL_IN + bd + WALL)
		g.xf = old * Transform3D(Basis(Vector3(0, 0, 1), Vector3(0, 1, 0), Vector3(-1, 0, 0)), Vector3(ctr.x, ctr.y, 0.0))
		if t == "projector":
			var rp := R * 0.62
			var a0 := BOWL_IN + 0.001
			var a1 := a0 + rp * 0.75
			var a2 := minf(D - WALL, BOWL_IN + bd + 0.012)
			g.set_paint(COL_BULB, cls, 1.0)
			g.lathe([Vector2(a0, 0.0), Vector2(a0 + rp * 0.18, rp * 0.6), Vector2(a0 + rp * 0.45, rp * 0.92), Vector2(a1, rp)], 8, Vector3.ZERO, 50.0)
			g.set_paint(COL_BARREL, 2, 0.6)
			g.lathe([Vector2(a1, rp), Vector2(a1, rp * 1.12), Vector2(a2, rp * 1.12), Vector2(a2, 0.0)], 8, Vector3.ZERO, 50.0)
			deepest = maxf(deepest, a2)
		else:
			var rb := clampf(R * 0.22, 0.004, 0.007)
			var f0 := BOWL_IN + bd * 0.3
			var f1 := BOWL_IN + bd * 0.78
			g.set_paint(COL_BULB, cls, 1.0)
			g.lathe([Vector2(f0, 0.0), Vector2(f0 + rb * 0.35, rb * 0.8), Vector2((f0 + f1) * 0.5, rb), Vector2(f1, rb * 0.7), Vector2(f1, 0.0)], 6, Vector3.ZERO, 50.0)
		g.xf = old
	return deepest - (LENS_IN - BULGE)


## The lens over the pocket's opening: a slightly bulged sheet set in LENS_IN on one lattice for the whole unit (the
## cells' edges and an even split between them, so cells meet vertex to vertex), each cell its own colour and class
## (its vertices its own), and a dark edge back to its seat on the same lattice.
static func _lens(g: Geo, spec: Dictionary) -> void:
	# inset from the pocket's walls (and from a neighbour unit's lens in a shared pocket) so no two faces lie within
	# the flicker scan's reach
	var x0 := float(spec.x[0]) + LENS_INSET
	var x1 := float(spec.x[1]) - LENS_INSET
	var y0 := float(spec.y[0]) + LENS_INSET
	var y1 := float(spec.y[1]) - LENS_INSET
	var cells: Array = spec.cells
	var us := [0.0, 1.0]
	var vs := [0.0, 1.0]
	for c: Dictionary in cells:
		var u: Array = c.get("u", [0.0, 1.0])
		var v: Array = c.get("v", [0.0, 1.0])
		us.append_array([float(u[0]), float(u[1])])
		vs.append_array([float(v[0]), float(v[1])])
	var tu := ticks(us, 3)
	var tv := ticks(vs, 2)
	for c: Dictionary in cells:
		var u: Array = c.get("u", [0.0, 1.0])
		var v: Array = c.get("v", [0.0, 1.0])
		var lens := str(c.get("lens", "clear"))
		g.set_paint(COL_LENS[lens], LENS_CLS[lens], 1.0)
		# the lens over a cell glows with that cell's lamp (vehicle_p_glass lens_on)
		g.set_part(g.part_id, 0.0, int(c.get("role", 0)))
		var cu := tu.filter(func(q: float) -> bool: return q >= float(u[0]) - 1e-6 and q <= float(u[1]) + 1e-6)
		var cv := tv.filter(func(q: float) -> bool: return q >= float(v[0]) - 1e-6 and q <= float(v[1]) + 1e-6)
		var ids := []
		for j in cv.size():
			var row: Array[int] = []
			for i in cu.size():
				var x := lerpf(x0, x1, float(cu[i]))
				var y := lerpf(y0, y1, float(cv[j]))
				row.append(g.vert(_lens_pt(x, y, x0, x1, y0, y1), _lens_n(x, y, x0, x1, y0, y1)))
			ids.append(row)
		for j in cv.size() - 1:
			for i in cu.size() - 1:
				var a: int = ids[j][i]
				var b: int = ids[j][i + 1]
				var cc: int = ids[j + 1][i + 1]
				var d: int = ids[j + 1][i]
				g.tri(a, b, cc, Vector3.FORWARD)
				g.tri(a, cc, d, Vector3.FORWARD)
	# the edge: round the whole rect on the lattice, dark, back to the seat (the open edge is the dark one)
	g.set_paint(Color(0.04, 0.04, 0.045), 2, 0.5)
	g.set_part(g.part_id, 0.0, 0)
	var ring: Array[Vector2] = []
	for q in tu.size() - 1:
		ring.append(Vector2(lerpf(x0, x1, tu[q]), y0))
	for q in tv.size() - 1:
		ring.append(Vector2(x1, lerpf(y0, y1, tv[q])))
	for q in range(tu.size() - 1, 0, -1):
		ring.append(Vector2(lerpf(x0, x1, tu[q]), y1))
	for q in range(tv.size() - 1, 0, -1):
		ring.append(Vector2(x0, lerpf(y0, y1, tv[q])))
	var ctr := Vector2((x0 + x1) * 0.5, (y0 + y1) * 0.5)
	var n := ring.size()
	for q in n:
		var a := ring[q]
		var b := ring[(q + 1) % n]
		var m := (a + b) * 0.5 - ctr
		var out := Vector3(m.x if absf(a.x - b.x) < 1e-6 else 0.0, m.y if absf(a.y - b.y) < 1e-6 else 0.0, 0.0).normalized()
		var ia := g.vert(_lens_pt(a.x, a.y, x0, x1, y0, y1), out)
		var ib := g.vert(_lens_pt(b.x, b.y, x0, x1, y0, y1), out)
		var ja := g.vert(Vector3(a.x, a.y, SEAT), out)
		var jb := g.vert(Vector3(b.x, b.y, SEAT), out)
		g.tri(ia, ib, jb, out)
		g.tri(ia, jb, ja, out)


## Sorted, merged breaks in 0..1, each interval split evenly so the whole span has about `per` steps.
static func ticks(breaks: Array, per: int) -> Array:
	var b := breaks.duplicate()
	b.sort()
	var uniq := []
	for q: float in b:
		if uniq.is_empty() or q - float(uniq[uniq.size() - 1]) > 1e-4:
			uniq.append(clampf(q, 0.0, 1.0))
	var out := []
	for i in uniq.size() - 1:
		var a: float = uniq[i]
		var c: float = uniq[i + 1]
		var k := maxi(1, roundi((c - a) * per))
		for s in k:
			out.append(lerpf(a, c, float(s) / k))
	out.append(uniq[uniq.size() - 1])
	return out


static func _lens_pt(x: float, y: float, x0: float, x1: float, y0: float, y1: float) -> Vector3:
	var u := (x - x0) / maxf(x1 - x0, 1e-5) * 2.0 - 1.0
	var v := (y - y0) / maxf(y1 - y0, 1e-5) * 2.0 - 1.0
	return Vector3(x, y, LENS_IN - BULGE * (1.0 - u * u) * (1.0 - v * v))


static func _lens_n(x: float, y: float, x0: float, x1: float, y0: float, y1: float) -> Vector3:
	var hx := maxf(x1 - x0, 1e-5) * 0.5
	var hy := maxf(y1 - y0, 1e-5) * 0.5
	var u := (x - x0) / hx - 1.0
	var v := (y - y0) / hy - 1.0
	# dz/dx and dz/dy of the bulge (z into the body): the normal faces out of the body (-z)
	var dzx := BULGE * 2.0 * u * (1.0 - v * v) / hx
	var dzy := BULGE * 2.0 * v * (1.0 - u * u) / hy
	return Vector3(dzx, dzy, -1.0).normalized()


## The far levels: a thin box per cell (level 1) or one for the unit (levels 2 and 3), STAND_OUT proud of the face.
static func _flat(g: Geo, spec: Dictionary, lv: int) -> void:
	var cells: Array = spec.cells
	if lv >= 2:
		cells = [cells[0].duplicate()]
		cells[0]["u"] = [0.0, 1.0]
		cells[0]["v"] = [0.0, 1.0]
	for c: Dictionary in cells:
		var r := _cell_rect(spec, c)
		g.set_part(g.part_id, 0.0, int(c.get("role", 1)))
		g.set_paint(COL_BOWL[str(c.get("lens", "clear"))], _cls_of(c), 1.0)
		g.box(Vector3(r.position.x + 0.002, r.position.y + 0.002, -STAND_OUT), Vector3(r.end.x - 0.002, r.end.y - 0.002, 0.03))
