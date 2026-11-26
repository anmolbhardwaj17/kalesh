## The Red Fort's own blocks round its gates and the lodges built as blocks (split out of red_fort.gd, P2-456, no change
## in what is drawn): a rampart block in the fort's stone with its foot, string course, merlons and blind arches, and a
## lodge (the metro entry clad in the fort's stone) in its own weathered sandstone with its bays, doors, jalis and wear.
extends RefCounted

const KitMesh := preload("res://world/landmarks/kit_mesh.gd")
const Parts := preload("res://world/landmarks/parts.gd")
const Fill := preload("res://world/landmarks/parts_fill.gd")
const Gate := preload("res://world/landmarks/recipes/red_fort_gate.gd")
## The fort's sandstone (red_fort_gate.gd, P2-311 round 2).
const RED := Gate.RED
const RED_DARK := Gate.RED_DARK
const RED_LIGHT := Gate.RED_LIGHT
## The Lal Qila metro lodge's sandstone (P2-298 round 2): a browner, less saturated red than the fort's far walls, read
## at 1.5 m against the street photos of the metro entries (Street View 06): weathered, not fresh-cut orange.
const LODGE := Color("#855246")
const LODGE_DARK := Color("#683b2e")
const LODGE_LIGHT := Color("#956353")


## A building of the fort round a gate (the barbican, a guard room): its footprint in the fort's stone to its height,
## the soot-dark foot, a string course, merlons along the top edges and blind arches on the long faces.
static func block(m: KitMesh, b: Dictionary, lod: int) -> void:
	var poly := PackedVector2Array()
	for q: Array in b.ring:
		poly.append(Vector2(float(q[0]), float(q[1])))
	if poly.size() < 3:
		return
	# the far silhouette keeps the large ones only
	if lod >= 3 and absf(KitMesh._area(poly)) < 1500.0:
		return
	# (P2-298: a lodge's plinth goes a metre into the ground: on the sloping open ground its corner stood over the grass)
	var y0 := float(b.base) - (1.2 if str(b.get("kind", "")) == "lodge" else 0.6)
	# a lodge (P2-275: a low building of its own on the open ground before the fort, the metro entry clad in the
	# fort's stone) keeps its own height over a plinth; a rampart block is at least 8 m
	var lodge := str(b.get("kind", "")) == "lodge"
	var top := float(b.top) + (clampf(float(b.get("height", 6.0)), 4.0, 9.0) if lodge else maxf(8.0, float(b.get("height", 10.0))))
	var foot := float(b.base) + (0.9 if lodge else 3.0)
	if lodge and lod <= 1:
		# (P2-298 round 2, the critic: "flat saturated orange blocks, almost no wear; toy-like at 1.5 m") the lodge in its
		# own worn sandstone ("lodge": material_library.gd LANDMARK_LODGE) and a browner, weathered red
		m.use(m.part, "lodge")
		# the plinth a hand proud of the walls with a lighter top; the walls start on it
		var plinth := Geometry2D.offset_polygon(poly, 0.25, Geometry2D.JOIN_MITER)
		if plinth.size() == 1:
			m.prism(plinth[0], y0, foot, LODGE_DARK, LODGE_LIGHT.darkened(0.05))
		else:
			m.prism(poly, y0, foot, LODGE_DARK, Color(0, 0, 0, 0), false)
		m.prism(poly, foot, top, LODGE, LODGE_LIGHT.darkened(0.12))
	elif lod <= 1:
		# (the face's contact grime from the ground, not from the dark foot's top: red_fort_barbican.gd)
		m._foot = (m.xf * Vector3(0, float(b.base), 0)).y
		m._top = (m.xf * Vector3(0, top, 0)).y
		if lod == 0:
			# (one prism: the lower one's cap met the face in its plane at the seam and drew a dotted joint at 2 m)
			m.prism(poly, y0, top, RED, RED_LIGHT.darkened(0.12))
		else:
			m.prism(poly, y0, foot, Gate.foot_col(lod), Color(0, 0, 0, 0), false)
			m.prism(poly, foot, top, RED, RED_LIGHT.darkened(0.12))
		m._foot = NAN
		m._top = NAN
	else:
		m.prism(poly, y0, top, RED, RED_LIGHT.darkened(0.12))
	if lod >= 3:
		return
	var area := KitMesh._area(poly)
	for k in poly.size():
		var a2 := poly[k]
		var b2 := poly[(k + 1) % poly.size()]
		var len := a2.distance_to(b2)
		if len < 3.0:
			continue
		var d := (b2 - a2) / len
		# outward: a positive shoelace area in x, z runs clockwise seen from above (z south)
		var o2 := Vector2(d.y, -d.x) if area > 0.0 else Vector2(-d.y, d.x)
		var o := Vector3(o2.x, 0, o2.y)
		if lodge:
			# a low parapet with small kanguras over a chhajja band
			Parts.merlons(m, Vector3(a2.x, top, a2.y) - o * 0.2, Vector3(b2.x, top, b2.y) - o * 0.2, o, 0.7, 0.9, 0.3, lod, LODGE)
		else:
			Parts.merlons(m, Vector3(a2.x, top, a2.y) - o * 0.45, Vector3(b2.x, top, b2.y) - o * 0.45, o, 1.4, 2.0, 0.8, lod, RED)
		if lod <= 1:
			var yaw := atan2(-d.y, d.x)
			if lodge:
				m.box(Vector3((a2.x + b2.x) * 0.5, top - 1.0, (a2.y + b2.y) * 0.5) + o * 0.3, Vector3(len, 0.22, 0.6), LODGE_LIGHT, yaw, false, false)
			else:
				m.box(Vector3((a2.x + b2.x) * 0.5, top - 4.0, (a2.y + b2.y) * 0.5) + o * 0.12, Vector3(len, 0.4, 0.3), RED_LIGHT, yaw, false, false)
		if lodge:
			if lod == 0 and len > 4.0:
				var lb := Basis(Vector3.UP, atan2(-d.y, d.x))
				if (lb * Vector3(0, 0, -1)).dot(o) < 0.0:
					lb = Basis(Vector3.UP, atan2(-d.y, d.x) + PI)
				# cusped blind arches on the plinth, one every 3.2 m (the door and window bays of the entry)
				var na := maxi(1, int(len / 3.2))
				var ah := clampf(top - foot - 2.2, 1.2, 2.6)
				# (each face's bays and their fills go into the fort's lightest part: a lodge with its screens tipped one
				# part over the hero rule's 25,000 triangles, P2-298)
				var keep := m.part
				m.use(lightest(m), "lodge")
				for i in na:
					var pa := a2.lerp(b2, (i + 0.5) / float(na))
					m.push(Transform3D(lb, Vector3(pa.x, foot + 0.15, pa.y)))
					Parts.blind_arch(m, 0.0, 0.0, 1.9, ah, 0.9, lod, LODGE_LIGHT, Parts.SHADOW, 0.07)
					# (P2-298: the bays were flat dark panels) the middle bay of a long face is the way in, a pair of
					# painted iron doors under a jali fanlight; the others a red stone jali over a low sill, each carved in
					# its own pattern (round 2: "a coarse jali grid")
					var pat := (k * 3 + i) % 4
					if i == na / 2 and len > 6.0:
						Fill.doors(m, 1.9, ah, 0.9, lod, Color("#3f4a3c"), LODGE_LIGHT, Color("#8c8a80"), "paint", true, pat)
					else:
						Fill.jali(m, 1.9, ah, 0.9, 0.5, lod, LODGE_LIGHT.darkened(0.04), pat)
						m.box(Vector3(0.0, 0.25, -0.04), Vector3(1.84, 0.5, 0.06), LODGE, 0.0, false, false)
					m.pop()
				# the wear of the face, each from its cause: runs from the chhajja down the piers between the bays, damp
				# and road splash rising at the plinth's foot (Fill.blob, on the face 6 mm out; the plinth 0.25 m out)
				var mid := (a2 + b2) * 0.5
				m.push(Transform3D(lb, Vector3(mid.x, 0.0, mid.y)))
				# (the bays are symmetric about the face's middle: the piers between them at the same x either way)
				for i in range(1, na):
					var px := -len * 0.5 + len * i / float(na)
					var hh := fposmod(sin(px * 12.9898 + float(k) * 4.1) * 43758.5453, 1.0)
					Fill.blob(m, Vector2(px, top - 1.45), 0.22 + 0.08 * hh, 0.4, -0.006, LODGE.darkened(0.38), LODGE, hh, 2.0 + 1.5 * hh)
				var at := -len * 0.5 + 0.9
				while at < len * 0.5 - 0.9:
					var hh := fposmod(sin(at * 7.31 + float(k) * 2.3) * 43758.5453, 1.0)
					var rx := minf(0.7 + 0.7 * hh, (len * 0.5 - absf(at)) / 1.4)
					if rx > 0.3:
						# (from about the ground up: on the sloping open ground the plinth shows its top half metre)
						Fill.blob(m, Vector2(at, foot - 0.62), rx, 0.28 + 0.1 * hh, -0.256, LODGE_DARK.darkened(0.42).lerp(Color("#3e3a2c"), 0.3), LODGE_DARK, hh + 7.0)
					at += 1.8 + 2.0 * hh
				m.pop()
				m.use(keep, "lodge")
			continue
		if lod == 0 and len > 8.0:
			var basis := Basis(Vector3.UP, atan2(-d.y, d.x))
			if (basis * Vector3(0, 0, -1)).dot(o) < 0.0:
				basis = Basis(Vector3.UP, atan2(-d.y, d.x) + PI)
			var n := int(len / 5.0)
			for i in n:
				var t := (i + 0.5) / float(n)
				var p := a2.lerp(b2, t)
				m.push(Transform3D(basis, Vector3(p.x, top - 8.0, p.y)))
				Parts.blind_arch(m, 0.0, 0.0, 2.4, 2.4, 1.4, lod, RED_LIGHT, RED_DARK, 0.08)
				m.pop()


## The part with the fewest triangles so far (P2-298).
static func lightest(m: KitMesh) -> String:
	var best := m.part
	for n: String in m.part_names():
		# (never a gate's part: its box places the gate's floodlights, P2-311 round 2)
		if not n.begins_with("gate") and (best.begins_with("gate") or m.count(n) < m.count(best)):
			best = n
	return best
