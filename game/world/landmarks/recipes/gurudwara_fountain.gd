## The fountain chowk before Gurdwara Sis Ganj Sahib (P2-371, blueprint pd02 plot K2: Bhai Mati Das Chowk, Shaheedi Sthal),
## built by the gurudwara's kit (gurudwara.gd) in the Chowk's median. From the dated night photo of the PD-02 sheet
## (harness/design/target/PD-02/night_p1_fountain-chowk-night.jpg, 2024-03-12; chandni_chowk_main.md C3): an enclosure
## of red sandstone with a cream jaali parapet on top, the fountain column inside in red and white pleats, a white shaft
## with a wide bowl and a white spire over it, small kesari pennants on the parapet's corners. The enclosure is about 10
## to 12 m across in the photo; the median here leaves 4.4 m between the walking pieces, so it is an elongated octagon
## about 4.2 m across and 9 m along the median (the study's widthCheck), off both pieces. A memorial: quiet ground
## (respect rule), nothing on it but what the photo shows. The pots of plants round it are the props task's (P2-372).
extends RefCounted

const KitMesh := preload("res://world/landmarks/kit_mesh.gd")
const Parts := preload("res://world/landmarks/parts.gd")
const FloodLight := preload("res://world/landmarks/flood_light.gd")

const SANDSTONE := Color("#8a4536")
const COPING := Color("#e3d2b4")
const JAALI := Color("#e8d8bc")
const FLOOR := Color("#c9a48a")
const WHITE := Color("#f0ece4")
const PLEAT := Color("#b8322a")
const BOWL := Color("#e6cf96")
const KESARI := Color("#f08a1c")
## Half the length along the median, half the width across, the corners cut (m); the plinth and the parapet's heights.
const HALF_L := 4.5
const HALF_W := 2.1
const CUT := 1.3
const PLINTH_Y := 0.85
const COPE_Y := 0.97
const RAIL_Y := 1.7
## (P2-374) The memorial's own light at night (night_p1, 2024-03-12: the enclosure glows warm from inside, the column
## lit white from below, no colour and no show): two ground uplights on the floor inside, at either end, aimed at the
## column's bowl. The part "lamp" is lit by the look from the lamps the kit notes (uplight(), stylised_b.gd _floodlight).
const UP_AT := 2.7
const UP_E := 3.5
const UP_RANGE := 7.0
const UP_ANGLE := 42.0
const HOUSING := Color("#3a3a38")
const LENS := Color("#fff2d6")


## `g` the kit's gurudwara input: fountain [x, ground y, z] m from the landmark's foot, alongDeg the median's bearing.
static func build(m: KitMesh, g: Dictionary, lod: int) -> void:
	if lod >= 2:
		return
	var f: Array = g.fountain
	var b := deg_to_rad(float(g.get("alongDeg", 90.0)))
	var dir := Vector2(sin(b), -cos(b))
	m.use("fountain")
	m.push(Transform3D(Basis(Vector3.UP, atan2(-dir.y, dir.x)), Vector3(float(f[0]), float(f[1]), float(f[2]))))
	var ring := _octagon(HALF_L, HALF_W, CUT)
	# the plinth from a hand under the paving, its coping a little proud, the paved floor inside; dressed red sandstone
	# (round 2: the owner's tex_sandstone_red_dressed, the recipe set's "sandstone", landmarks.gd LANDMARK_EXTRA)
	m.use("fountain", "sandstone")
	m.prism(ring, -0.2, PLINTH_Y, SANDSTONE, FLOOR, true)
	m.use("fountain")
	var cope := Geometry2D.offset_polygon(ring, 0.06)
	m.prism(cope[0] if cope.size() == 1 else ring, PLINTH_Y, COPE_Y, COPING, COPING, false)
	if lod == 0:
		# a darker foot band where the Chowk's wash water reaches
		var foot := Geometry2D.offset_polygon(ring, 0.012)
		m.use("fountain", "sandstone")
		m.prism(foot[0] if foot.size() == 1 else ring, -0.05, 0.22, SANDSTONE.darkened(0.22), Color(0, 0, 0, 0), false)
		m.use("fountain")
		_parapet(m, ring)
		for side: float in [-1.0, 1.0]:
			uplight(m, Vector3(side * UP_AT, PLINTH_Y, 0.0), Vector3(0.0, PLINTH_Y + 2.6, 0.0), UP_RANGE, UP_ANGLE, UP_E)
	_column(m, lod)
	m.pop()


## The ring of an elongated octagon (x along, y across in the plane; z of the 3D frame).
static func _octagon(hl: float, hw: float, cut: float) -> PackedVector2Array:
	return PackedVector2Array([Vector2(hl - cut, -hw), Vector2(hl, -hw + cut), Vector2(hl, hw - cut), Vector2(hl - cut, hw),
		Vector2(-hl + cut, hw), Vector2(-hl, hw - cut), Vector2(-hl, -hw + cut), Vector2(-hl + cut, -hw)])


## The cream jaali parapet on the coping: a carved screen panel on each side (jali.gdshader, both faces), a post at every
## corner with its cap, a rail over the panels, a kesari pennant on a thin staff at each corner (night_p1).
static func _parapet(m: KitMesh, ring: PackedVector2Array) -> void:
	var inner := Geometry2D.offset_polygon(ring, -0.1)
	var r := inner[0] if inner.size() == 1 and inner[0].size() == ring.size() else ring
	var n := r.size()
	for k in n:
		var a := r[k]
		var c := r[(k + 1) % n]
		var a3 := Vector3(a.x, COPE_Y, a.y)
		var c3 := Vector3(c.x, COPE_Y, c.y)
		var up := Vector3(0, RAIL_Y - COPE_Y - 0.08, 0)
		var len := a.distance_to(c)
		m.use("fountain", "jali")
		m.quad_uv(a3, a3 + up, c3 + up, c3, Vector2(0, 0), Vector2(0, up.y), Vector2(len, up.y), Vector2(len, 0), JAALI, JAALI, JAALI, JAALI)
		m.quad_uv(c3, c3 + up, a3 + up, a3, Vector2(len + 200.0, 0), Vector2(len + 200.0, up.y), Vector2(200.0, up.y), Vector2(200.0, 0), JAALI, JAALI, JAALI, JAALI)
		m.use("fountain")
		var mid := (a + c) * 0.5
		var yaw := -atan2(c.y - a.y, c.x - a.x)
		m.box(Vector3(mid.x, RAIL_Y - 0.04, mid.y), Vector3(len, 0.08, 0.14), COPING, yaw, true, false)
		# the corner post and its cap
		m.box(Vector3(a.x, (COPE_Y + RAIL_Y + 0.12) * 0.5, a.y), Vector3(0.2, RAIL_Y + 0.12 - COPE_Y, 0.2), COPING, yaw, false, false)
		m.box(Vector3(a.x, RAIL_Y + 0.17, a.y), Vector3(0.28, 0.1, 0.28), COPING.darkened(0.05), yaw, true, false)
		# the pennant: a thin staff and a small kesari triangle, both faces
		var top := Vector3(a.x, RAIL_Y + 1.5, a.y)
		m.rod(Vector3(a.x, RAIL_Y + 0.22, a.y), top, 0.015, 4, Color("#8a8a86"))
		var out := Vector3(cos(-yaw), 0, sin(-yaw)) * 0.45
		m.tri(top, top + out + Vector3(0, -0.15, 0), top + Vector3(0, -0.3, 0), KESARI)
		m.tri(top, top + Vector3(0, -0.3, 0), top + out + Vector3(0, -0.15, 0), KESARI)


## The fountain column on its pedestal: cream then red octagons, the red and white pleated skirt, a white shaft, the
## wide bowl, the white spire with its knob.
static func _column(m: KitMesh, lod: int) -> void:
	var c := Vector3.ZERO
	m.ngon(c, 0.95, 8, PLINTH_Y, PLINTH_Y + 0.65, COPING, PI / 8.0)
	m.ngon(c, 0.72, 8, PLINTH_Y + 0.65, PLINTH_Y + 1.0, SANDSTONE, PI / 8.0)
	var y := PLINTH_Y + 1.0
	var skirt := PackedVector2Array([Vector2(0.62, y), Vector2(0.5, y + 0.7), Vector2(0.34, y + 1.4), Vector2(0.24, y + 1.7), Vector2(0.0, y + 1.7)])
	if lod == 0:
		m.striped_lathe(skirt, 24, c, WHITE, PLEAT, 1, 1)
	else:
		m.lathe(skirt, 8, c, PLEAT.lerp(WHITE, 0.45))
	y += 1.7
	m.cyl(c + Vector3(0, y, 0), 0.17, 0.45, Parts.seg(lod * 2, 12), WHITE, 1.0, false)
	y += 0.45
	m.lathe(PackedVector2Array([Vector2(0.17, y), Vector2(0.7, y + 0.18), Vector2(1.15, y + 0.4), Vector2(1.18, y + 0.5), Vector2(1.08, y + 0.5), Vector2(0.2, y + 0.42), Vector2(0.0, y + 0.42)]),
		Parts.seg(lod * 2, 24), c, BOWL)
	y += 0.42
	m.lathe(PackedVector2Array([Vector2(0.24, y), Vector2(0.2, y + 0.9), Vector2(0.13, y + 2.0), Vector2(0.2, y + 2.15), Vector2(0.12, y + 2.3), Vector2(0.0, y + 2.75)]),
		Parts.seg(lod * 2, 12), c, WHITE)


## (P2-374) A small ground uplight at `foot` (the current frame) aimed at `target`: a dark housing on a short stem with
## its warm lens in the glow surface, drawn in the part "lamp" (the look lights it, landmarks.gd LIT), its glare noted
## (flood_light.gd, no ground spill: the SpotLight lights the ground itself). The light goes on the kit's meta
## "lamp_list" as {p, at, range, angle, energy} in the landmark's frame (gurudwara.gd build: the recipe's `lamps`).
static func uplight(m: KitMesh, foot: Vector3, target: Vector3, rng: float, angle: float, energy: float) -> void:
	var keep := m.part
	var mat := m.mat
	var lens_at := foot + Vector3(0, 0.22, 0)
	m.use("lamp", "metal")
	m.box(foot + Vector3(0, 0.06, 0), Vector3(0.14, 0.12, 0.14), HOUSING)
	var aim := (target - lens_at).normalized()
	m.push(Transform3D(Basis.looking_at(aim, Vector3.UP if absf(aim.y) < 0.95 else Vector3.FORWARD), lens_at))
	m.box(Vector3(0, 0, 0.06), Vector3(0.2, 0.2, 0.16), HOUSING)
	m.use("lamp", "glow")
	m.box(Vector3(0, 0, -0.025), Vector3(0.15, 0.15, 0.01), LENS)
	FloodLight.note_fitting(m, m.xf * Vector3(0, 0, -0.03), (m.xf.basis * Vector3(0, 0, -1)).normalized(), 0, target.distance_to(foot), 0.0, 0.1)
	m.pop()
	if not m.has_meta("lamp_list"):
		m.set_meta("lamp_list", [])
	(m.get_meta("lamp_list") as Array).append({"p": m.xf * lens_at, "at": m.xf * target, "range": rng, "angle": angle, "energy": energy})
	m.use(keep, mat)
