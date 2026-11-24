## Red water-filled road barrier of the Delhi Traffic Police (P2-155, plan PD-01 no. 12; Street View 03 of Netaji
## Subhash Marg, 2025-10, the two barriers at the kerb): a roto-moulded plastic barrier 1.0 m long and 1.15 m tall.
## The base (0.5 m) is the water tank: 0.46 m deep at the foot leaning in to 0.3 m at its top, standing on four feet
## with shallow arches between them, a raised label panel in the middle of each long face with two moulded chevrons
## either side pointing the traffic on, a filler cap on its shoulder. Over it the frame, 0.13 m deep leaning in to
## 0.09 m: two side posts and an arched crown (taller in the middle) round five long slots with rounded ends between
## four bars, a white reflective band round every bar at 0.85 m, the force's white sticker on the crown, and the lugs
## at the ends that lock one barrier to the next. Sun-faded red plastic, dusty and splashed from the road at the foot,
## scuffed and grimy where hands and bumpers meet it (library moulded plastic with its age).
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const PF := preload("res://world/props/prop_finish.gd")
const SOURCE := "code_model"
const LOD_M := [25.0, 70.0, 160.0]
const SHADOW := [true, true, false]
const OPTS := {
	"plastic_moulded": {"wear": 0.75, "tone2": Color("#b6584a"), "contact": 1, "age": [4.0, 0.32, 0.5, 0.8]},
	"print_sign": {"wear": 0.6, "fade": 0.35, "tone2": Color("#9a4a3e")},
}
const IMAGES := {"print_sign": "water_barrier_face.png"}
const COLLISION := {"shape": "box", "size": [1.04, 1.15, 0.46], "centre": [0.0, 0.575, 0.0]}
const RED := Color("#c4372a")
const TAPE := Color("#e8e4da")
const L := 0.5
## The base: its top, the half depth at the foot and how it leans in (metres of half depth per metre up).
const BASE_Y := 0.5
const BASE_Z := 0.23
const BASE_K := -0.16
## The frame: half depth where it would meet the ground and its lean.
const FRAME_Z := 0.0958
const FRAME_K := -0.0615
const SIDE_W := 0.09
const BAR_W := 0.06


## The crown's top at x (an arch, 1.15 m in the middle, 1.056 m at the ends) and the slots' tops under it.
static func crown_top(x: float) -> float:
	return 1.04 + 0.11 * cos(PI * x / 1.1)


static func slot_top(x: float) -> float:
	return crown_top(x) - 0.085


static func build(lod: int) -> PM:
	var m := PM.new()
	m.use("plastic_moulded", RED)
	var e := 0.02 if lod == 0 else (0.01 if lod == 1 else 0.0)
	# the base: the front outline (four feet and the arches between them) leaning in on both long faces
	var base := PackedVector2Array([Vector2(-L, 0.0)])
	if lod == 0:
		for a: Vector2 in [Vector2(-0.42, -0.16), Vector2(-0.12, 0.12), Vector2(0.16, 0.42)]:
			for k in 7:
				var t := float(k) / 6.0
				base.append(Vector2(lerpf(a.x, a.y, t), sin(PI * t) * 0.062))
	base.append_array(PackedVector2Array([Vector2(L, 0.0), Vector2(L, BASE_Y - 0.03), Vector2(L - 0.03, BASE_Y), Vector2(-L + 0.03, BASE_Y), Vector2(-L, BASE_Y - 0.03)]))
	m.slab(base, -BASE_Z, BASE_Z, e, true, true, -BASE_K, BASE_K)
	# the frame: two side posts and the arched crown as one outline round the slot field, then the bars
	var n := 12 if lod == 0 else 6
	var x_in := L - SIDE_W
	if lod < 2:
		var u := PackedVector2Array([Vector2(-L, BASE_Y - 0.02), Vector2(-x_in, BASE_Y - 0.02)])
		for k in n + 1:
			var x := lerpf(-x_in, x_in, float(k) / n)
			u.append(Vector2(x, slot_top(x)))
		u.append_array(PackedVector2Array([Vector2(x_in, BASE_Y - 0.02), Vector2(L, BASE_Y - 0.02)]))
		for k in n + 1:
			var x := lerpf(L, -L, float(k) / n)
			u.append(Vector2(x, crown_top(x) - (0.012 if absf(x) > L - 0.02 else 0.0)))
		m.slab(_ccw(u), -FRAME_Z, FRAME_Z, e * 0.5, true, true, -FRAME_K, FRAME_K)
		# the four bars, their ends flared into the base and the crown (the slots' rounded ends)
		var slot := (2.0 * x_in - 4.0 * BAR_W) / 5.0
		for b in 4:
			var cx := -x_in + slot * (b + 1) + BAR_W * (b + 0.5)
			var top := slot_top(cx) + 0.04
			var hw := BAR_W * 0.5
			var f := slot * 0.3 if lod == 0 else 0.0
			var bar := PackedVector2Array([Vector2(cx - hw - f, BASE_Y - 0.02), Vector2(cx + hw + f, BASE_Y - 0.02)])
			if lod == 0:
				bar.append_array(PackedVector2Array([Vector2(cx + hw + f * 0.35, BASE_Y + f * 0.25), Vector2(cx + hw + f * 0.08, BASE_Y + f * 0.7)]))
				bar.append_array(PackedVector2Array([Vector2(cx + hw + f * 0.08, top - f * 0.7), Vector2(cx + hw + f * 0.35, top - f * 0.25), Vector2(cx + hw + f, top), Vector2(cx - hw - f, top)]))
				bar.append_array(PackedVector2Array([Vector2(cx - hw - f * 0.35, top - f * 0.25), Vector2(cx - hw - f * 0.08, top - f * 0.7)]))
				bar.append_array(PackedVector2Array([Vector2(cx - hw - f * 0.08, BASE_Y + f * 0.7), Vector2(cx - hw - f * 0.35, BASE_Y + f * 0.25)]))
			else:
				bar.append_array(PackedVector2Array([Vector2(cx + hw, top), Vector2(cx - hw, top)]))
			# (a layer step inside the frame's faces, so the two never fight where they overlap; P2-301: 2 mm flickered)
			m.slab(bar, -FRAME_Z + PF.LIFT, FRAME_Z - PF.LIFT, e * 0.4, true, true, -FRAME_K, FRAME_K)
	else:
		var plate := PackedVector2Array([Vector2(-L, BASE_Y - 0.02), Vector2(L, BASE_Y - 0.02)])
		for k in 5:
			var x := lerpf(L, -L, float(k) / 4.0)
			plate.append(Vector2(x, crown_top(x)))
		m.slab(plate, -FRAME_Z, FRAME_Z, 0.0, true, true, -FRAME_K, FRAME_K)
	if lod == 0:
		for sz: float in [-1.0, 1.0]:
			# each long face seen from outside: x to the reader's right, the face leaning back
			m.push(Transform3D(Basis(Vector3.UP, 0.0 if sz > 0.0 else PI), Vector3.ZERO))
			# the raised label panel and the chevrons, 6 mm proud of the leaning face
			m.slab(PackedVector2Array([Vector2(-0.13, 0.15), Vector2(0.13, 0.15), Vector2(0.13, 0.39), Vector2(-0.13, 0.39)]), BASE_Z - 0.003, BASE_Z + 0.005, 0.004, false, true, BASE_K, BASE_K)
			for cx: float in [-0.36, -0.24, 0.24, 0.36]:
				m.slab(_chevron(cx, 0.27, 0.085, 0.1, 0.035), BASE_Z - 0.003, BASE_Z + 0.006, 0.004, false, true, BASE_K, BASE_K)
			m.pop()
		# the lugs: a male pin at +X, a female socket ring at -X, both at the base and under the crown
		for y: float in [0.25, 0.9]:
			m.push(Transform3D(Basis(Vector3(0, -1, 0), Vector3(1, 0, 0), Vector3(0, 0, 1)), Vector3(L, y, 0.0)))
			m.prism(8, 0.035, 0.03, 0.0, 0.05, 0.008, true)
			m.pop()
			m.push(Transform3D(Basis(Vector3(0, 1, 0), Vector3(-1, 0, 0), Vector3(0, 0, 1)), Vector3(-L, y, 0.0)))
			m.prism(8, 0.045, 0.045, 0.0, 0.03, 0.008, true)
			m.pop()
		# the filler cap on the base's shoulder (front left)
		m.push(Transform3D(Basis.IDENTITY, Vector3(-0.32, BASE_Y, 0.11)))
		m.lathe(PackedVector2Array([Vector2(0.032, -0.005), Vector2(0.032, 0.014), Vector2(0.026, 0.02), Vector2(0.0, 0.021)]), 10, true)
		m.pop()
	if lod < 2:
		# the force's sticker on the crown, both faces, a layer step proud of it (P2-301: at 1.2 mm it flickered, 32 px
		# over the golden views)
		m.use("print_sign")
		for sz: float in [-1.0, 1.0]:
			var y0 := 1.076
			var y1 := 1.106
			var z0 := FRAME_Z + FRAME_K * y0 + PF.LIFT
			var z1 := FRAME_Z + FRAME_K * y1 + PF.LIFT
			var r := 0.19 * sz
			m.picture(Vector3(-r, y0, sz * z0), Vector3(r, y0, sz * z0), Vector3(r, y1, sz * z1), Vector3(-r, y1, sz * z1), Vector3(0, -FRAME_K, sz).normalized())
		# white reflective bands round the posts and the bars at 0.85 m, both faces
		# (white moulded-in reflective strips: the barrier's own plastic, tinted white, so they age with it)
		m.use("plastic_moulded", TAPE)
		var slot2 := (2.0 * x_in - 4.0 * BAR_W) / 5.0
		# (x from, x to, how far the face is set in: the bars stand a layer step behind the frame's faces)
		var xs: Array[Vector3] = [Vector3(-L + 0.012, -x_in - 0.004, 0.0), Vector3(x_in + 0.004, L - 0.012, 0.0)]
		for b in 4:
			var cx := -x_in + slot2 * (b + 1) + BAR_W * (b + 0.5)
			xs.append(Vector3(cx - BAR_W * 0.5 + 0.004, cx + BAR_W * 0.5 - 0.004, PF.LIFT))
		for sz: float in [-1.0, 1.0]:
			for x: Vector3 in xs:
				var ya := 0.82
				var yb := 0.88
				var za := sz * (FRAME_Z - x.z + FRAME_K * ya + PF.LIFT)
				var zb := sz * (FRAME_Z - x.z + FRAME_K * yb + PF.LIFT)
				m.face([Vector3(x.x, ya, za), Vector3(x.y, ya, za), Vector3(x.y, yb, zb), Vector3(x.x, yb, zb)], Vector3(0, -FRAME_K, sz).normalized())
	return m


## A chevron pointing +X (a '>' of arm width `w` and height `h`, `t` thick across its arms) centred on (cx, cy).
static func _chevron(cx: float, cy: float, w: float, h: float, t: float) -> PackedVector2Array:
	var hw := w * 0.5
	var hh := h * 0.5
	return _ccw(PackedVector2Array([Vector2(cx - hw, cy - hh), Vector2(cx - hw + t, cy - hh), Vector2(cx + hw, cy), Vector2(cx - hw + t, cy + hh), Vector2(cx - hw, cy + hh), Vector2(cx + hw - t, cy)]))


## The outline counter-clockwise (the slab's winding).
static func _ccw(p: PackedVector2Array) -> PackedVector2Array:
	if Geometry2D.is_polygon_clockwise(p):
		p.reverse()
	return p
