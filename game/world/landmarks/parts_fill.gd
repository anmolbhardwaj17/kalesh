## What fills an arch of the landmark kit (P2-298, the golden street's Lal Mandir and the Lal Qila metro lodge at 1 to
## 3 m): a stone jali screen over the dark of the opening, a pair of wooden doors with panels and brass studs under a
## jali fanlight, and soft wear blobs on a face (soot over a lamp niche, damp at a foot, a run under a ledge, a sun
## faded patch) whose rim takes the face's own colour, so the blob melts into it with no edge. Same local frame as
## parts.gd blind_arch: x along the face, y up from the opening's sill, the face at z = 0, its outside towards -z.
## The opening is the pointed arch of parts.gd (w wide, straight sides to `spring`, the apex `rise` over it).
extends RefCounted

const KitMesh := preload("res://world/landmarks/kit_mesh.gd")

## The lattice: a bar every CELL m, BAR m wide, standing out from the dark of the opening (the field at z -0.02).
const CELL := 0.15
const BAR := 0.034
const BAR_Z := -0.05
const BAR_D := 0.05


## The height of the arch's outline over x (straight sides, then the two arcs of pointed_arch meeting at the apex).
static func top_at(w: float, spring: float, rise: float, x: float) -> float:
	var hw := w * 0.5
	var ax := absf(x)
	if ax >= hw:
		return 0.0
	var cx := (rise * rise - hw * hw) / (2.0 * hw)
	var r := hw + cx
	var dx := -ax - cx
	return spring + sqrt(maxf(r * r - dx * dx, 0.0))


## The half width of the opening at height y.
static func half_at(w: float, spring: float, rise: float, y: float) -> float:
	var hw := w * 0.5
	if y <= spring:
		return hw
	if y >= spring + rise:
		return 0.0
	var cx := (rise * rise - hw * hw) / (2.0 * hw)
	var r := hw + cx
	var dy := y - spring
	return maxf(sqrt(maxf(r * r - dy * dy, 0.0)) - cx, 0.0)


## A stone jali over the opening from `y0` to its apex: upright and level bars every CELL, each cut to the outline, a
## hand in from it (the frame of the arch covers the edge). Full detail only.
## `flat`: each bar only its front face (2 triangles, not 10), for a building with many bays under the hero rule's
## 25,000 triangles a part (the Lal Qila lodges share the fort's eight parts).
static func jali(m: KitMesh, w: float, spring: float, rise: float, y0: float, lod: int, col: Color, flat := false) -> void:
	if lod > 0:
		return
	var inset := 0.03
	var hw := w * 0.5 - inset
	var nx := int(floor(hw * 2.0 / CELL))
	for i in range(1, nx):
		var x := -hw + i * (hw * 2.0 / nx)
		var y1 := top_at(w, spring, rise, x) - inset
		if y1 - y0 < 0.06:
			continue
		if flat:
			_front(m, x - BAR * 0.5, y0, x + BAR * 0.5, y1, BAR_Z - BAR_D * 0.5, col)
			continue
		m.box(Vector3(x, (y0 + y1) * 0.5, BAR_Z), Vector3(BAR, y1 - y0, BAR_D), col, 0.0, false, false)
	var ny := int(floor((spring + rise - inset - y0) / CELL))
	for j in range(1, ny):
		var y := y0 + j * CELL
		var h := half_at(w, spring, rise, y) - inset
		if h < 0.05:
			continue
		# a shade lighter: the level bars catch the light from above
		if flat:
			_front(m, -h, y - BAR * 0.5, h, y + BAR * 0.5, BAR_Z - BAR_D * 0.5 - 0.004, col.lightened(0.04))
			continue
		m.box(Vector3(0.0, y, BAR_Z - 0.004), Vector3(h * 2.0, BAR, BAR_D), col.lightened(0.04), 0.0, false, false)
	# the sill of the screen
	m.box(Vector3(0.0, y0 + 0.03, BAR_Z), Vector3(w - inset * 2.0, 0.06, BAR_D + 0.02), col.darkened(0.06), 0.0, false, false)


## A rectangle x0..x1 by y0..y1 in the plane z, facing -z (counter-clockwise seen from there).
static func _front(m: KitMesh, x0: float, y0: float, x1: float, y1: float, z: float, col: Color) -> void:
	m.quad(Vector3(x0, y0, z), Vector3(x0, y1, z), Vector3(x1, y1, z), Vector3(x1, y0, z), col)


## Two leaves under the springing (boarded wood, "wood"; `leaf` "paint" for painted iron), raised panels, a meeting stile and
## rows of brass studs ("metal"), a jali fanlight in the head of the arch. Full detail; at lod 1 only the leaves.
## (Depths, so no two faces of the wood, the brass and the stone lie within 3 mm of one plane, test_mesh_finish.gd:
## leaf -0.025 to -0.075, panels and kick plate to -0.087, stile to -0.095, studs -0.082 to -0.098, hasp to -0.112,
## lintel -0.03 to -0.1.)
## `flat`: no studs and a flat fanlight (a building with many bays, as `jali`).
static func doors(m: KitMesh, w: float, spring: float, rise: float, lod: int, wood: Color, stone: Color, brass: Color, leaf := "wood", flat := false) -> void:
	if lod > 1:
		return
	var part := m.part
	var inset := 0.05
	var lw := (w - inset * 2.0) * 0.5
	var lh := spring - 0.02
	m.use(part, leaf)
	for side: float in [-1.0, 1.0]:
		var cx := side * lw * 0.5
		m.box(Vector3(cx, lh * 0.5, -0.05), Vector3(lw - 0.01, lh, 0.05), wood, 0.0, false, false)
		if lod > 0:
			continue
		# three rows of two raised panels, the stiles and rails between them the leaf's own face
		for r in 3:
			var py := 0.18 + (lh - 0.3) * (r + 0.5) / 3.0
			var ph := (lh - 0.3) / 3.0 - 0.14
			for c in 2:
				var px := cx + (c - 0.5) * lw * 0.46
				m.box(Vector3(px, py, -0.081), Vector3(lw * 0.36, ph, 0.012), wood.lightened(0.06), 0.0, false, false)
		# a kick plate dark with hands and feet
		m.box(Vector3(cx, 0.09, -0.081), Vector3(lw - 0.06, 0.14, 0.012), wood.darkened(0.3), 0.0, false, false)
	if lod == 0:
		# the meeting stile and its brass hasp
		m.box(Vector3(0.0, lh * 0.5, -0.085), Vector3(0.07, lh, 0.02), wood.darkened(0.12), 0.0, false, false)
		m.use(part, "metal")
		m.box(Vector3(0.0, lh * 0.52, -0.104), Vector3(0.16, 0.05, 0.016), brass, 0.0, false, false)
		for side: float in ([] if flat else [-1.0, 1.0]):
			for r in 4:
				var sy := 0.25 + (lh - 0.4) * r / 3.0
				for c in 4:
					var sx := side * (0.1 + (lw - 0.2) * c / 3.0)
					m.box(Vector3(sx, sy, -0.09), Vector3(0.035, 0.035, 0.016), brass, 0.0, false, false)
	m.use(part, "matte")
	# the lintel over the leaves and the fanlight in the head
	m.box(Vector3(0.0, spring, -0.065), Vector3(w - inset, 0.08, 0.07), stone.darkened(0.08), 0.0, false, false)
	jali(m, w, spring, rise, spring + 0.04, lod, stone, flat)


## A soft blob on a face (soot, damp, a run, a faded patch): an ellipse rx by ry about c in the local xy plane at z,
## facing -z like KitMesh.face; the centre takes `core`, a ring half way a mix, the rim `rim` (the face's own colour,
## so the blob has no edge). `drop` stretches it downward (a run hangs from its top). Wobbles by `seed`.
static func blob(m: KitMesh, c: Vector2, rx: float, ry: float, z: float, core: Color, rim: Color, seed: float, drop := 0.0, seg := 12) -> void:
	var rings := [0.08, 0.45, 1.0]
	var cols := [core, core.lerp(rim, 0.55), rim]
	var pts: Array = []
	for r in rings.size():
		var ring := PackedVector2Array()
		for k in seg:
			var a := TAU * k / seg
			var wob := 1.0 + 0.22 * sin(a * 3.0 + seed * 7.1) + 0.12 * sin(a * 5.0 + seed * 3.3)
			var s := float(rings[r]) * wob
			var y := sin(a) * ry * s
			if y < 0.0:
				y *= 1.0 + drop
			ring.append(c + Vector2(cos(a) * rx * s, y))
		pts.append(ring)
	# the core: one flat colour
	m.push(Transform3D(Basis.IDENTITY, Vector3(0.0, 0.0, z)))
	m.face(pts[0], core)
	m.pop()
	for r in range(1, rings.size()):
		var inner: PackedVector2Array = pts[r - 1]
		var outer: PackedVector2Array = pts[r]
		for k in seg:
			var k2 := (k + 1) % seg
			var a3 := Vector3(inner[k].x, inner[k].y, z)
			var b3 := Vector3(outer[k].x, outer[k].y, z)
			var c3 := Vector3(outer[k2].x, outer[k2].y, z)
			var d3 := Vector3(inner[k2].x, inner[k2].y, z)
			# (counter-clockwise seen from -z: the outline runs clockwise in x, y)
			m.quad_uv(a3, d3, c3, b3, Vector2.ZERO, Vector2.ZERO, Vector2.ZERO, Vector2.ZERO, cols[r - 1], cols[r - 1], cols[r], cols[r])
