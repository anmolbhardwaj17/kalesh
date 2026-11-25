## The fittings of the buildings inside the Red Fort (P2-364 round 2, the critic: "arches are bare dark caves, no
## verandah rails, shutters or glazing", "no jali", "stalls are brown boxes"): a verandah or hall room behind an arch
## (floor, ceiling, back and side walls, so the arch is only as deep as its wall), glazed windows with their shutters,
## panelled doors, pierced jali screens clipped to an arch's outline, iron verandah rails, painted boards on posts and
## wall lanterns. Every face frame as red_fort_facade.gd: x along the side, y up, the side's plane at z = 0 and the
## outside towards -z, so the inside of an opening is +z. A layer sits a 4 mm step off the face it is on
## (game/world/kits/layers.gd). Called by fort_barrack.gd, fort_marble_palace.gd, fort_naubat_khana.gd,
## fort_chhatta_chowk.gd and fort_workshop.gd at level 0.
extends RefCounted

const KitMesh := preload("res://world/landmarks/kit_mesh.gd")
const F := preload("res://world/landmarks/recipes/red_fort_facade.gd")

## A layer's step off the face it lies on (m).
const STEP := 0.004
## Glass of a window by day: a dark blue grey with the sky in it (the "glass" key, glossy).
const GLASS := Color("#3c4650")
const IRON := Color("#26292b")
const WOOD := Color("#5b3a26")
const WOOD_DARK := Color("#43291b")


## A room behind an opening (frame: the opening's face at z = 0): from x0 to x1 across, its floor at y0 and its
## ceiling at y1, from z0 (the back of the wall the arch is cut in) to z1 (its back wall). Every face looks inward.
static func room(m: KitMesh, x0: float, x1: float, y0: float, y1: float, z0: float, z1: float, wall: Color, floor_col: Color, ceil_col: Color, back: Color) -> void:
	F._quad(m, Vector3(x0, y0, z0), Vector3(x1, y0, z0), Vector3(x1, y0, z1), Vector3(x0, y0, z1), floor_col, Vector3.UP)
	F._quad(m, Vector3(x0, y1, z0), Vector3(x1, y1, z0), Vector3(x1, y1, z1), Vector3(x0, y1, z1), ceil_col, Vector3.DOWN)
	F._quad(m, Vector3(x0, y0, z1), Vector3(x1, y0, z1), Vector3(x1, y1, z1), Vector3(x0, y1, z1), back, Vector3(0, 0, -1))
	F._quad(m, Vector3(x0, y0, z0), Vector3(x0, y0, z1), Vector3(x0, y1, z1), Vector3(x0, y1, z0), wall.darkened(0.08), Vector3.RIGHT)
	F._quad(m, Vector3(x1, y0, z0), Vector3(x1, y0, z1), Vector3(x1, y1, z1), Vector3(x1, y1, z0), wall.darkened(0.08), Vector3.LEFT)


## A flat rectangle facing -z at depth z (a layer on a wall that faces out).
static func rect(m: KitMesh, x0: float, y0: float, x1: float, y1: float, z: float, col: Color) -> void:
	F._quad(m, Vector3(x0, y0, z), Vector3(x1, y0, z), Vector3(x1, y1, z), Vector3(x0, y1, z), col, Vector3(0, 0, -1))


## A glazed window on a wall face at depth z (its middle at x, sill at y): a painted frame, four panes of glass with a
## mullion and a transom, and its two louvred shutters folded back against the wall either side (the British barracks'
## green shutters, lm_fort_barrack 2014 and 2019). `frame` the paint of the frame and shutters. 16 triangles.
static func window(m: KitMesh, x: float, y: float, w: float, h: float, z: float, frame: Color, shutters := true) -> void:
	var keep := m.mat
	var part := m.part
	m.use(part, "satin")
	rect(m, x - w * 0.5 - 0.08, y - 0.06, x + w * 0.5 + 0.08, y + h + 0.08, z - STEP, frame)
	m.use(part, "glass")
	rect(m, x - w * 0.5 + 0.02, y + 0.02, x + w * 0.5 - 0.02, y + h - 0.02, z - STEP * 2.0, GLASS)
	m.use(part, "satin")
	rect(m, x - 0.035, y, x + 0.035, y + h, z - STEP * 3.0, frame)
	rect(m, x - w * 0.5, y + h * 0.62, x + w * 0.5, y + h * 0.62 + 0.06, z - STEP * 3.0, frame)
	if shutters:
		for sx: float in [-1.0, 1.0]:
			var a := x + sx * (w * 0.5 + 0.1)
			var b := x + sx * (w * 0.5 + 0.1 + w * 0.5)
			rect(m, minf(a, b), y, maxf(a, b), y + h, z - STEP, frame.darkened(0.08))
			# the louvred field of each leaf, darker inside its stiles
			rect(m, minf(a, b) + 0.06, y + 0.1, maxf(a, b) - 0.06, y + h - 0.1, z - STEP * 2.0, frame.darkened(0.3))
	m.use(part, keep)


## A panelled double door on a wall face at depth z (its middle at x, foot at y), with a glazed fanlight over it.
## 20 triangles.
static func door(m: KitMesh, x: float, y: float, w: float, h: float, z: float, col: Color) -> void:
	var keep := m.mat
	var part := m.part
	m.use(part, "wood")
	rect(m, x - w * 0.5 - 0.1, y, x + w * 0.5 + 0.1, y + h + 0.55, z - STEP, col.darkened(0.25))
	for sx: float in [-1.0, 1.0]:
		var a := x + sx * 0.02
		var b := x + sx * w * 0.5
		rect(m, minf(a, b), y, maxf(a, b), y + h, z - STEP * 2.0, col)
		# two sunk panels a leaf
		for k in 2:
			var py := y + 0.25 + k * h * 0.48
			rect(m, minf(a, b) + 0.1, py, maxf(a, b) - 0.1, py + h * 0.36, z - STEP * 3.0, col.darkened(0.18))
	m.use(part, "glass")
	rect(m, x - w * 0.5, y + h + 0.08, x + w * 0.5, y + h + 0.47, z - STEP * 2.0, GLASS)
	m.use(part, keep)


## Where the line p + d t crosses the outline `shape`: the least and the greatest t (or [] when it misses).
static func _span(shape: PackedVector2Array, p: Vector2, d: Vector2) -> Array:
	var ts := []
	var nrm := Vector2(-d.y, d.x)
	for k in shape.size():
		var a := shape[k]
		var b := shape[(k + 1) % shape.size()]
		var da := (a - p).dot(nrm)
		var db := (b - p).dot(nrm)
		if da * db > 0.0 or absf(da - db) < 1e-6:
			continue
		var q := a.lerp(b, da / (da - db))
		ts.append((q - p).dot(d))
	if ts.size() < 2:
		return []
	ts.sort()
	return [float(ts[0]), float(ts[ts.size() - 1])]


## A carved jali screen filling the outline `shape` (x across, y up, at the frame's origin) from its foot `y0` up, at
## depth z: one flat screen cut in vertical strips to the outline a hand in from it, drawn by jali.gdshader (the
## "jali" key: pierced per pixel, the stone `col`) with its carved `pattern` (0 stars, 1 cusped quatrefoils, 2
## hexagrams, 3 interlaced circles, parts_fill.gd `jali`), and its sill. 2 triangles a strip.
static func jali(m: KitMesh, shape: PackedVector2Array, y0: float, z: float, col: Color, pattern := 0, strips := 10) -> void:
	if shape.size() < 3:
		return
	var lo := INF
	var hi := -INF
	for q in shape:
		lo = minf(lo, q.x)
		hi = maxf(hi, q.x)
	var inset := 0.04
	lo += inset
	hi -= inset
	var keep := m.mat
	var part := m.part
	m.use(part, "jali")
	var off := 100.0 * float(posmod(pattern, 4))
	var tops := []
	for i in strips + 1:
		var x := lo + (hi - lo) * i / float(strips)
		var s := _span(shape, Vector2(x, -1.0), Vector2(0.0, 1.0))
		tops.append(maxf(y0, (float(s[1]) - 1.0 - inset) if not s.is_empty() else y0))
	for i in strips:
		var x0 := lo + (hi - lo) * i / float(strips)
		var x1 := lo + (hi - lo) * (i + 1) / float(strips)
		var t0: float = tops[i]
		var t1: float = tops[i + 1]
		if t0 - y0 < 0.02 and t1 - y0 < 0.02:
			continue
		m.quad_uv(Vector3(x0, y0, z), Vector3(x0, t0, z), Vector3(x1, t1, z), Vector3(x1, y0, z),
			Vector2(x0 + off, y0), Vector2(x0 + off, t0), Vector2(x1 + off, t1), Vector2(x1 + off, y0), col, col, col, col)
	m.use(part, "matte" if keep == "jali" else keep)
	m.box(Vector3((lo + hi) * 0.5, y0 + 0.03, z), Vector3(hi - lo, 0.06, 0.07), col.darkened(0.06), 0.0, false, false)
	m.use(part, keep)


## An iron verandah rail across an opening `w` wide (its middle at x, the floor at y) at depth z: its top rail (a
## front and a top face), a bottom rail and plain square balusters about every 22 cm, its top 0.95 m up. Faces seen
## from outside only (the verandah is not walked); 6 triangles and two a baluster.
static func rail(m: KitMesh, x: float, y: float, w: float, z: float, col := IRON) -> void:
	var keep := m.mat
	var part := m.part
	m.use(part, "metal")
	var x0 := x - w * 0.5
	var x1 := x + w * 0.5
	rect(m, x0, y + 0.9, x1, y + 0.96, z - 0.03, col)
	F._quad(m, Vector3(x0, y + 0.96, z - 0.03), Vector3(x1, y + 0.96, z - 0.03), Vector3(x1, y + 0.96, z + 0.03), Vector3(x0, y + 0.96, z + 0.03), col.lightened(0.1), Vector3.UP)
	rect(m, x0, y + 0.08, x1, y + 0.12, z - 0.02, col)
	var n := maxi(2, int(w / 0.22))
	for k in n:
		var bx := x0 + w * (k + 0.5) / float(n)
		rect(m, bx - 0.012, y + 0.12, bx + 0.012, y + 0.9, z - 0.01, col)
	m.use(part, keep)


## A painted board on two posts standing on the ground at `foot` (world frame of the part), facing `o` (x z): its
## field `col`, a border, and its lines of lettering as pale strips of varied length (the ASI's museum and notice
## boards, a canteen's menu). `w` by `h`, its foot `lift` up. `seed` varies the lines.
static func board(m: KitMesh, foot: Vector3, o: Vector2, w: float, h: float, lift: float, col: Color, ink: Color, seed: int) -> void:
	var keep := m.mat
	var part := m.part
	var d := Vector2(-o.y, o.x)
	var yaw := atan2(-d.y, d.x)
	m.use(part, "metal")
	for sx: float in [-1.0, 1.0]:
		var c := Vector2(foot.x, foot.z) + d * sx * (w * 0.5 - 0.08)
		m.box(Vector3(c.x, foot.y + (lift + h) * 0.5, c.y), Vector3(0.06, lift + h, 0.06), Color("#2c2f31"), yaw, false, true)
	# the board's frame: its face towards o (the frame's -z)
	var basis := Basis(Vector3.UP, yaw)
	if (basis * Vector3(0, 0, -1)).dot(Vector3(o.x, 0, o.y)) < 0.0:
		basis = Basis(Vector3.UP, yaw + PI)
	m.push(Transform3D(basis, foot + Vector3(0, lift, 0) + Vector3(o.x, 0, o.y) * 0.05))
	m.use(part, "paint")
	m.box(Vector3(0, h * 0.5, 0.02), Vector3(w, h, 0.04), col.darkened(0.3), 0.0, false, false)
	rect(m, -w * 0.5 + 0.05, 0.05, w * 0.5 - 0.05, h - 0.05, -STEP, col)
	var lines := maxi(2, int((h - 0.2) / 0.13))
	for k in lines:
		var ly := h - 0.16 - k * (h - 0.25) / float(lines)
		var big := k == 0
		var lw := (w - 0.3) * (0.95 if big else 0.45 + 0.45 * fmod(float(seed * 7 + k * 3) * 0.37, 1.0))
		rect(m, -lw * 0.5 if big else -w * 0.5 + 0.15, ly - (0.07 if big else 0.035), (lw * 0.5) if big else (-w * 0.5 + 0.15 + lw), ly, -STEP * 2.0, ink)
	m.pop()
	m.use(part, keep)


## A wall lantern at (x, y) on a wall face at depth z: a bracket, a dark iron box and its lit pane (the glow key).
static func lantern(m: KitMesh, x: float, y: float, z: float) -> void:
	var keep := m.mat
	var part := m.part
	m.use(part, "metal")
	m.box(Vector3(x, y + 0.28, z - 0.12), Vector3(0.04, 0.04, 0.24), IRON, 0.0, false, false)
	m.box(Vector3(x, y + 0.12, z - 0.24), Vector3(0.2, 0.32, 0.2), IRON, 0.0, false, false)
	m.use(part, "glow")
	rect(m, x - 0.075, y + 0.0, x + 0.075, y + 0.24, z - 0.341, Color("#ffd9a0"))
	m.use(part, keep)


## A garden lamp post at `foot` (the fort's black cast iron posts with a lantern head, lm_fort_marble_palace 2019 and
## 2023): its base, its fluted shaft and the lit lantern.
static func lamp_post(m: KitMesh, foot: Vector3) -> void:
	var keep := m.mat
	var part := m.part
	m.use(part, "metal")
	m.box(foot + Vector3(0, 0.25, 0), Vector3(0.32, 0.5, 0.32), IRON, 0.0, false, true)
	m.cyl(foot + Vector3(0, 0.5, 0), 0.06, 2.9, 6, IRON, 0.7, false)
	m.box(foot + Vector3(0, 3.42, 0), Vector3(0.36, 0.06, 0.36), IRON, 0.0, false, false)
	m.use(part, "glow")
	m.box(foot + Vector3(0, 3.66, 0), Vector3(0.26, 0.42, 0.26), Color("#ffdcaa"), 0.0, false, false)
	m.use(part, "metal")
	m.box(foot + Vector3(0, 3.91, 0), Vector3(0.38, 0.08, 0.38), IRON, 0.0, false, false)
	m.use(part, keep)
