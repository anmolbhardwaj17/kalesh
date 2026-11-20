## What fills an arch of the landmark kit (P2-298, the golden street's Lal Mandir and the Lal Qila metro lodge at 1 to
## 3 m): a stone jali screen over the dark of the opening, a pair of wooden doors with panels and brass studs under a
## jali fanlight, and soft wear blobs on a face (soot over a lamp niche, damp at a foot, a run under a ledge, a sun
## faded patch) whose rim takes the face's own colour, so the blob melts into it with no edge. Same local frame as
## parts.gd blind_arch: x along the face, y up from the opening's sill, the face at z = 0, its outside towards -z.
## The opening is the pointed arch of parts.gd (w wide, straight sides to `spring`, the apex `rise` over it).
extends RefCounted

const KitMesh := preload("res://world/landmarks/kit_mesh.gd")

## The screen of a jali stands this far out of the opening's dark field (the field at z -0.02).
const BAR_Z := -0.05
## Vertical strips the screen's outline is cut in (the arch's curve in straight pieces).
const STRIPS := 14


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


## A carved stone jali over the opening from `y0` to its apex (P2-298 round 2, the critic: "a regular square grid"):
## one flat screen cut to the outline a hand in from it (the frame of the arch covers the edge), drawn by
## jali.gdshader with the carved pattern `pattern` (0 stars, 1 cusped quatrefoils, 2 hexagrams, 3 interlaced circles):
## its UV is metres in the arch's frame, offset 100 m per pattern; 2 triangles a strip, so a long front of screens
## stays far under the hero rule's triangles. Full detail only; the stone's colour is `col`.
static func jali(m: KitMesh, w: float, spring: float, rise: float, y0: float, lod: int, col: Color, pattern := 0) -> void:
	if lod > 0:
		return
	var inset := 0.03
	var hw := w * 0.5 - inset
	var keep := m.mat
	m.use(m.part, "jali")
	var off := 100.0 * float(posmod(pattern, 4))
	for i in STRIPS:
		var x0 := -hw + hw * 2.0 * i / STRIPS
		var x1 := -hw + hw * 2.0 * (i + 1) / STRIPS
		var t0 := maxf(top_at(w, spring, rise, x0) - inset, y0)
		var t1 := maxf(top_at(w, spring, rise, x1) - inset, y0)
		if t0 - y0 < 0.02 and t1 - y0 < 0.02:
			continue
		# (counter-clockwise seen from -z, the side it faces)
		m.quad_uv(Vector3(x0, y0, BAR_Z), Vector3(x0, t0, BAR_Z), Vector3(x1, t1, BAR_Z), Vector3(x1, y0, BAR_Z),
			Vector2(x0 + off, y0), Vector2(x0 + off, t0), Vector2(x1 + off, t1), Vector2(x1 + off, y0), col, col, col, col)
	m.use(m.part, keep)
	# the sill of the screen
	m.box(Vector3(0.0, y0 + 0.03, BAR_Z), Vector3(w - inset * 2.0, 0.06, 0.07), col.darkened(0.06), 0.0, false, false)


## Two leaves under the springing (boarded wood, "wood"; `leaf` "paint" for painted iron), raised panels, a meeting stile and
## rows of brass studs ("metal"), a jali fanlight in the head of the arch. Full detail; at lod 1 only the leaves.
## (Depths, so no two faces of the wood, the brass and the stone lie within 3 mm of one plane, test_mesh_finish.gd:
## leaf -0.025 to -0.075, panels and kick plate to -0.087, stile to -0.095, studs -0.082 to -0.098, hasp to -0.112,
## lintel -0.03 to -0.1; a panel's groove to -0.087, its raised field to -0.093.)
## `flat`: no studs (a building with many bays). `pattern`: the carving of the fanlight's jali (as `jali`).
static func doors(m: KitMesh, w: float, spring: float, rise: float, lod: int, wood: Color, stone: Color, brass: Color, leaf := "wood", flat := false, pattern := 0) -> void:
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
		# three rows of two fielded panels, the stiles and rails between them the leaf's own face (P2-298 round 2, the
		# critic: "plain dark panels"): each panel a raised field 1.8 cm proud in a dark moulded groove, so its edges
		# catch the light and cast a line of shade
		for r in 3:
			var py := 0.18 + (lh - 0.3) * (r + 0.5) / 3.0
			var ph := (lh - 0.3) / 3.0 - 0.14
			for c in 2:
				var px := cx + (c - 0.5) * lw * 0.46
				m.box(Vector3(px, py, -0.081), Vector3(lw * 0.36 + 0.05, ph + 0.05, 0.012), wood.darkened(0.35), 0.0, false, false)
				m.box(Vector3(px, py, -0.084), Vector3(lw * 0.36 - 0.01, ph - 0.01, 0.018), wood.lightened(0.1 + 0.04 * float((r + c) % 2)), 0.0, false, false)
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
	jali(m, w, spring, rise, spring + 0.04, lod, stone, pattern)


## A brass name plaque on a face (P2-298 round 2, the Lal Mandir's gate; the critic: "no carved lettering or plaque"):
## a plate `w` by `h` about c in the local xy plane, facing -z like KitMesh.face (its back on the face at z), a raised
## border and two lines of Devanagari-like words cast in it, each a headline (the shirorekha) with its letters
## hanging under it, darker where the polish never reaches between them. Not a real text: the shapes of one, varied by `seed`.
## Full detail only ("metal").
static func plaque(m: KitMesh, c: Vector2, w: float, h: float, z: float, brass: Color, seed: float, lod: int) -> void:
	if lod > 0:
		return
	var keep := m.mat
	m.use(m.part, "metal")
	m.push(Transform3D(Basis.IDENTITY, Vector3(c.x, c.y, z)))
	# the plate (8 mm) and its border (4 mm more), the letters 4 mm proud of the plate in a darker, dulled brass
	m.box(Vector3(0.0, 0.0, -0.004), Vector3(w, h, 0.008), brass.darkened(0.08), 0.0, false, false)
	for e: Array in [[0.0, h * 0.5 - 0.012, w, 0.024], [0.0, -h * 0.5 + 0.012, w, 0.024], [-w * 0.5 + 0.012, 0.0, 0.024, h], [w * 0.5 - 0.012, 0.0, 0.024, h]]:
		m.box(Vector3(float(e[0]), float(e[1]), -0.01), Vector3(float(e[2]), float(e[3]), 0.004), brass.lightened(0.12), 0.0, false, false)
	var ink := brass.darkened(0.55)
	var lines := 2
	var lh := (h - 0.08) / lines
	for li in lines:
		var y := h * 0.5 - 0.05 - lh * (li + 0.3)
		var x := -w * 0.5 + 0.05 + 0.02 * float(li)
		var k := 0
		while x < w * 0.5 - 0.08:
			var letters := 2 + int(_hash(seed + li * 7.0 + k * 3.1) * 3.0)
			var lw := letters * 0.028
			if x + lw > w * 0.5 - 0.05:
				break
			# the headline over the word, the letters hanging from it: a stem, a bowl or a hook each
			m.box(Vector3(x + lw * 0.5, y, -0.01), Vector3(lw, 0.006, 0.004), ink, 0.0, false, false)
			for j in letters:
				var lx := x + 0.014 + j * 0.028
				var hj := _hash(seed + li * 13.0 + k * 5.3 + j * 1.7)
				m.box(Vector3(lx + 0.008, y - 0.02, -0.01), Vector3(0.005, 0.04, 0.004), ink, 0.0, false, false)
				if hj > 0.35:
					m.box(Vector3(lx - 0.002, y - 0.018 - hj * 0.008, -0.01), Vector3(0.016, 0.005, 0.004), ink, 0.0, false, false)
				if hj > 0.7:
					m.box(Vector3(lx - 0.008, y - 0.03, -0.01), Vector3(0.005, 0.018, 0.004), ink, 0.0, false, false)
			x += lw + 0.024
			k += 1
	m.pop()
	m.use(m.part, keep)


static func _hash(x: float) -> float:
	return fposmod(sin(x * 12.9898 + 78.233) * 43758.5453, 1.0)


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
