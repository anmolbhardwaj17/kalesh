## A princely house of the C-Hexagon (P2-121): Hyderabad, Baroda, Patiala, Jaipur and Bikaner House, named by the
## owner as landmark-tier buildings at their real sites. One recipe builds each on its own footprint of the map (the
## butterfly plans: two wings that meet at a hall and open toward the hexagon): two tall storeys in bands of stone and
## plaster, tall windows in stone surrounds, a low dome on a drum over the hall, a columned portico on the entrance
## front. The colours and the dome of each house are in STYLES (read from the dated photos of the reference sheets,
## harness/reports/map/zoning/; a house with no entry takes the plain one). The height is the registry's where a
## source gives one (the parapet; the dome rises over it), else two tall storeys.
## A stand-in in the signed stylised look until a model arrives: real plan, real proportions, no ornament guessed.
extends RefCounted

const KitMesh := preload("res://world/landmarks/kit_mesh.gd")
const Parts := preload("res://world/landmarks/parts.gd")

## Two tall storeys to the parapet where no source gives a height (m): an estimate until one is read.
const DEFAULT_HEIGHT_M := 11.5
const CREAM := Color("#e6dcc3")
const GLASS := Color("#2f3a3c")
const SHUTTER := Color("#3f5a48")
## id -> wall, base (plinth and bands), dome colour, dome (the house has one), columns of the portico
const STYLES := {
	# 2022-06-03 photo: cream walls on a buff base, a pale dome with a small lantern, a round lawn in the forecourt
	"hyderabad_house": {"wall": CREAM, "base": Parts.BUFF, "dome_col": Parts.PLASTER, "dome": true, "columns": 8, "stripes": false},
	# 2016-06-02 photo: pink-buff sandstone all over, the dome in the same stone on a tall drum
	"baroda_house": {"wall": Color("#d8b392"), "base": Color("#c39a76"), "dome_col": Color("#d2a784"), "dome": true, "columns": 6, "stripes": false},
	# 2022-08-27 photo: a white house with red trim
	"patiala_house": {"wall": Parts.WHITE, "base": Color("#b5604a"), "dome_col": Parts.WHITE, "dome": true, "columns": 6, "stripes": false},
	# 2019-09-05 photos: buff sandstone over a ground storey in red and buff bands, a buff dome on a drum
	"jaipur_house": {"wall": Parts.BUFF, "base": Parts.RED, "dome_col": Parts.BUFF_LIGHT, "dome": true, "columns": 6, "stripes": true},
	# no photo of the house itself yet (2019-09-07: the gate and rooms): white plaster, no dome, until one is read
	"bikaner_house": {"wall": Parts.PLASTER, "base": Parts.BUFF, "dome_col": Parts.PLASTER, "dome": false, "columns": 4, "stripes": false},
}
const PLAIN := {"wall": CREAM, "base": Parts.BUFF, "dome_col": Parts.PLASTER, "dome": true, "columns": 6, "stripes": false}


static func build(m: KitMesh, kit: Dictionary, lm: Dictionary, lod: int) -> Dictionary:
	var ring := _ring(kit)
	var st: Dictionary = STYLES.get(str(lm.get("id", "")), PLAIN)
	var H := float(lm.get("height")) if lm.get("height") != null else DEFAULT_HEIGHT_M
	var house: Dictionary = kit.get("house", {}) if kit.get("house") is Dictionary else {}
	var hall_a: Array = house.get("hall", [0.0, 0.0])
	var hall := Vector2(float(hall_a[0]), float(hall_a[1]))
	var hall_r := float(house.get("hallR", 6.0))
	var front_deg := float(house.get("frontDeg", lm.get("yaw") if lm.get("yaw") != null else 180.0))
	var front_m := float(house.get("frontM", hall_r))
	var has_dome: bool = st.dome
	# the registry height is the parapet of the house: the dome on its drum rises over it
	var wall_h := H
	var wall: Color = st.wall
	var base: Color = st.base
	m.use("house")
	if ring.size() < 3:
		return {"heightM": 0.0, "heightPart": "no footprint"}
	# the walls: a plinth, the ground storey, a string course, the upper storey, a cornice band and the parapet
	var plinth := 1.0
	var storey := (wall_h - plinth - 1.0) * 0.5
	var y1 := plinth + storey
	var roof := Color("#b8b2a4")
	if lod >= 3:
		m.prism(ring, 0.0, wall_h, wall, roof, false)
	elif lod == 2:
		m.prism(ring, 0.0, plinth, base, Color(0, 0, 0, 0), false)
		m.prism(ring, plinth, wall_h, wall, roof, false)
	elif lod == 1:
		# the level past 180 m (1,500 triangles): the plinth, the wall and the cornice band
		m.prism(ring, 0.0, plinth, base, Color(0, 0, 0, 0), false)
		m.prism(ring, plinth, wall_h - 1.0, wall, Color(0, 0, 0, 0), false)
		m.prism(ring, wall_h - 1.0, wall_h, base.lightened(0.12), roof, false)
	else:
		m.prism(ring, 0.0, plinth, base, Color(0, 0, 0, 0), false)
		if st.stripes:
			# a ground storey in bands of two stones (Jaipur House: red and buff sandstone)
			var n_bands := 7
			var bh := (y1 - 0.15 - plinth) / n_bands
			for i in n_bands:
				m.prism(ring, plinth + i * bh, plinth + (i + 1) * bh, wall if i % 2 == 0 else base.lightened(0.05), Color(0, 0, 0, 0), false)
		else:
			m.prism(ring, plinth, y1 - 0.15, wall, Color(0, 0, 0, 0), false)
		m.prism(ring, y1 - 0.15, y1 + 0.2, base, Color(0, 0, 0, 0), false)
		m.prism(ring, y1 + 0.2, wall_h - 1.0, wall, Color(0, 0, 0, 0), false)
		m.prism(ring, wall_h - 1.0, wall_h - 0.6, base.lightened(0.12), Color(0, 0, 0, 0), false)
		m.prism(ring, wall_h - 0.6, wall_h, wall, roof, false)
	_colliders(m, ring, wall_h)
	# tall windows, bay by bay on every wall long enough to carry one
	if lod <= 1:
		_windows(m, ring, plinth, storey, y1, lod, base)
	# the dome on its drum over the hall: a low hemisphere, seen over the parapet from the road
	var a := deg_to_rad(front_deg)
	var f := Vector2(sin(a), -cos(a))
	if has_dome:
		# over the entrance hall: a little behind the front wall (the photos: the dome stands over the centre of the
		# entrance front, not over the middle of the plan, which in a butterfly plan is a court), its drum and lip
		# inside the walls (a drum past the parapet hangs over the street, P2-121 verifier round 1)
		var spot := dome_spot(ring, hall, f, hall_r, front_m)
		var r: float = spot.r
		var drum := r * 0.38
		var dc: Vector2 = spot.c
		var c := Vector3(dc.x, wall_h, dc.y)
		m.cyl(c, r, drum, Parts.seg(lod, 28), st.dome_col.darkened(0.06), 1.0, false)
		if lod <= 1:
			m.cyl(c + Vector3(0, drum, 0), r * 1.06, 0.3, Parts.seg(lod, 28), base.lightened(0.1), 1.0, true)
		Parts.shallow_dome(m, c + Vector3(0, drum + (0.3 if lod <= 1 else 0.0), 0), r * 0.98, r * 0.72, lod, st.dome_col)
		if lod == 0:
			m.cyl(c + Vector3(0, drum + 0.3 + r * 0.72 - 0.05, 0), 0.22, 1.1, 8, base.lightened(0.1), 0.4, true)
	# the portico on the entrance front: columns, an entablature, steps. It stands square on the wall the front
	# bearing meets and no wider than that wall, its back let into it, so no beam or column stands free of the house
	var pd := 4.2
	var ph := y1 + storey * 0.45
	var po := portico_frame(ring, hall, f, hall_r, front_m, pd)
	var pw: float = po.w
	var pn: Vector2 = po.n
	var pc: Vector2 = po.c
	m.push(Transform3D(Basis(Vector3.UP, atan2(pn.x, pn.y)), Vector3(pc.x, 0.0, pc.y)))
	if lod >= 2:
		m.box(Vector3(0, ph * 0.5, 0), Vector3(pw, ph, pd), wall, 0.0, false, false)
	else:
		# columns 2 m apart or more, an even count so the door stands between two
		var n: int = mini(int(st.columns), int((pw - 1.4) / 2.0) + 1)
		n = maxi(2, n - n % 2)
		m.box(Vector3(0, plinth * 0.5, 0), Vector3(pw + 0.6, plinth, pd + 0.6), base)
		for i in (3 if lod == 0 else 1):
			m.box(Vector3(0, plinth * (2 - i) / 6.0, pd * 0.5 + 0.3 + (i + 0.5) * 0.4), Vector3(pw * 0.7, plinth * (2 - i) / 3.0 + 0.02, 0.4), base.lightened(0.06), 0.0, false, false)
		var col_h := ph - plinth - 0.9
		for i in n:
			var x := -pw * 0.5 + 0.7 + (pw - 1.4) * i / float(n - 1)
			if lod == 0:
				Parts.tuscan_column(m, Vector3(x, plinth, pd * 0.5 - 0.6), col_h, 0.34, lod, wall.lightened(0.1))
			else:
				m.box(Vector3(x, plinth + col_h * 0.5, pd * 0.5 - 0.6), Vector3(0.66, col_h, 0.66), wall.lightened(0.1), 0.0, false, false)
		m.box(Vector3(0, ph - 0.45, 0), Vector3(pw + 0.4, 0.9, pd + 0.4), wall.lightened(0.05))
		m.box(Vector3(0, ph + 0.14, 0), Vector3(pw + 0.9, 0.28, pd + 0.9), wall.lightened(0.14), 0.0, false, false)
		# the door in the shade of the porch
		m.box(Vector3(0, plinth + 1.6, -pd * 0.5 + 0.26), Vector3(2.2, 3.2, 0.12), SHUTTER.darkened(0.2), 0.0, false, false)
	m.solid(Vector3(0, plinth * 0.5, 0), Vector3(pw + 0.6, plinth, pd + 0.6))
	m.pop()
	return {"heightM": wall_h, "heightPart": "the parapet (the dome rises over it)" if has_dome else "the parapet"}


## Where the portico stands: square on the wall of `ring` that the ray from the hall along the front bearing `f`
## leaves the plan through, centred on that ray as far as the wall allows, at most as wide as the wall less 0.3 m a side
## (and 15 m), its back face 0.3 m into the wall. `c` is the middle of its plan, `n` the way it faces (out of the wall),
## `w` its width, `back` the two back corners on the wall line. A plan the ray does not leave: the old front distance.
static func portico_frame(ring: PackedVector2Array, hall: Vector2, f: Vector2, hall_r: float, front_m: float, pd: float) -> Dictionary:
	var want := clampf(hall_r * 1.1, 8.0, 15.0)
	var best_t := INF
	var ea := Vector2.ZERO
	var eb := Vector2.ZERO
	var nn := ring.size()
	for k in nn:
		var p := ring[k]
		var q := ring[(k + 1) % nn]
		var hit: Variant = Geometry2D.segment_intersects_segment(hall, hall + f * 1000.0, p, q)
		if hit is Vector2:
			var t := ((hit as Vector2) - hall).length()
			if t > 0.01 and t < best_t:
				best_t = t
				ea = p
				eb = q
	if best_t == INF:
		var w0 := want
		return {"c": hall + f * (front_m + pd * 0.5 - 0.3), "n": f, "w": w0, "back": [hall + f * front_m - Vector2(f.y, -f.x) * w0 * 0.5, hall + f * front_m + Vector2(f.y, -f.x) * w0 * 0.5]}
	var e := eb - ea
	var len := e.length()
	var ed := e / len
	var n := Vector2(ed.y, -ed.x)
	if n.dot(f) < 0.0:
		n = -n
	var w := clampf(minf(want, len - 0.6), minf(3.0, len), 15.0)
	var u := (hall + f * best_t - ea).dot(ed)
	u = clampf(u, w * 0.5 + 0.3, len - w * 0.5 - 0.3) if len - w - 0.6 >= 0.0 else len * 0.5
	var mid := ea + ed * u
	return {"c": mid + n * (pd * 0.5 - 0.3), "n": n, "w": w, "back": [mid - ed * w * 0.5, mid + ed * w * 0.5]}


## Where the dome stands: its radius (55 percent of the hall's, 4 to 9 m, less than the hall's) and its middle on the
## front bearing from the hall, as near the front as leaves the drum and its lip 0.5 m inside every wall.
static func dome_spot(ring: PackedVector2Array, hall: Vector2, f: Vector2, hall_r: float, front_m: float) -> Dictionary:
	var r := minf(clampf(hall_r * 0.55, 4.0, 9.0), maxf(1.0, (hall_r - 0.5) / 1.06))
	var t := maxf(0.0, front_m - r - 4.0)
	while t > 0.0 and _clearance(ring, hall + f * t) < r * 1.06 + 0.5:
		t = maxf(0.0, t - 0.5)
	return {"c": hall + f * t, "r": r}


## How far a point stands inside a ring: the distance to its outline, negative outside.
static func _clearance(ring: PackedVector2Array, c: Vector2) -> float:
	var d := INF
	var nn := ring.size()
	for k in nn:
		var q := Geometry2D.get_closest_point_to_segment(c, ring[k], ring[(k + 1) % nn])
		d = minf(d, c.distance_to(q))
	return d if Geometry2D.is_point_in_polygon(c, ring) else -d


## The footprint as the recipe builds it: the body off the roads, else the registry footprint (m from the foot, x east, z south).
static func _ring(kit: Dictionary) -> PackedVector2Array:
	var src: Array = []
	if kit.get("body") is Array and (kit.body as Array).size() > 0 and kit.body[0] is Array:
		src = kit.body[0]
	elif kit.get("footprint") is Array:
		src = kit.footprint
	var out := PackedVector2Array()
	for p in src:
		out.append(Vector2(float(p[0]), float(p[1])))
	if out.size() > 1 and out[0].is_equal_approx(out[out.size() - 1]):
		out.remove_at(out.size() - 1)
	return out


## Collision: the plan cut into convex pieces, so the forecourt between two wings stays open to walk into.
static func _colliders(m: KitMesh, ring: PackedVector2Array, h: float) -> void:
	if not m.collide:
		return
	var pieces := Geometry2D.decompose_polygon_in_convex(ring)
	if pieces.is_empty():
		pieces = [ring]
	for piece: PackedVector2Array in pieces:
		var pts := PackedVector3Array()
		for q in piece:
			pts.append(m.xf * Vector3(q.x, 0.0, q.y))
			pts.append(m.xf * Vector3(q.x, h, q.y))
		m.colliders.append({"kind": "hull", "points": pts})


## Windows on both storeys: a stone surround and a dark opening with shutters, on every wall of 3.4 m or more.
static func _windows(m: KitMesh, ring: PackedVector2Array, plinth: float, storey: float, y1: float, lod: int, stone: Color) -> void:
	var n := ring.size()
	var win_h := minf(2.6, storey * 0.62)
	var surround := stone.lightened(0.18)
	for k in n:
		var a := ring[k]
		var b := ring[(k + 1) % n]
		var d := b - a
		var len := d.length()
		if len < 3.4:
			continue
		var dir := d / len
		# the side of the wall that looks out of the plan
		var out := Vector2(dir.y, -dir.x)
		var mid := (a + b) * 0.5
		if Geometry2D.is_point_in_polygon(mid + out * 0.4, ring):
			out = -out
		# a bay every 3.6 m up close; past 180 m fewer, wider openings read the same
		var bays := maxi(1, int(len / (3.6 if lod == 0 else 5.6)))
		var bw := len / bays
		m.push(Transform3D(Basis(Vector3.UP, atan2(out.x, out.y)), Vector3(mid.x, 0.0, mid.y)))
		# in this frame +z looks out of the wall and +x runs to the right seen from outside
		for i in bays:
			var x := -len * 0.5 + (i + 0.5) * bw
			for fl in 2:
				var y0 := (plinth if fl == 0 else y1 + 0.2) + storey * 0.16
				if lod == 0:
					_pane(m, x, y0 - 0.18, 1.7, win_h + 0.36, 0.04, surround)
					_pane(m, x - 0.36, y0, 0.62, win_h, 0.08, SHUTTER)
					_pane(m, x + 0.36, y0, 0.62, win_h, 0.08, SHUTTER)
				_pane(m, x, y0, 1.7 if lod > 0 else 0.1, win_h, 0.07 if lod > 0 else 0.085, GLASS)
		m.pop()


## A flat rectangle standing `off` m proud of the wall plane, facing out (+z of the wall frame).
static func _pane(m: KitMesh, x: float, y: float, w: float, h: float, off: float, col: Color) -> void:
	m.quad(Vector3(x - w * 0.5, y, off), Vector3(x + w * 0.5, y, off), Vector3(x + w * 0.5, y + h, off), Vector3(x - w * 0.5, y + h, off), col)
