## The openings and upper floors of the area kit modules (split from kit_modules.gd, P2-056): the shared bits every
## design uses (bands, ledges, grilles, railings, openings, the room seen through an opening by interior mapping, the
## frame bars of glass fronts) and the upper floor designs (window, balcony, jharokha, blank, office strip, glass wall,
## parapet). kit_modules.gd keeps the recipes, the dispatch and the ground floor designs.
extends RefCounted

const M := preload("res://world/kits/module_mesh.gd")
const P := preload("res://world/kits/kit_pieces.gd")

const A_JALI := Rect2(0.75, 0.5, 0.25, 0.25)
const WHITE := Color(1, 1, 1)
const SHADE := Color(0.86, 0.86, 0.86)
const COPING := Color(0.62, 0.6, 0.56)
const BLACK := Color(0.11, 0.11, 0.12)
## the anodised aluminium of shop front frames and door bars (P2-056: painted black they read as black bars across the
## lit room behind)
const ALU := Color(0.68, 0.69, 0.7)

# ------------------------------------------------------------------ shared bits


static func _band(m: M, y0: float, y1: float, z: float) -> void:
	m.paint(M.RENDER, M.WALL, SHADE)
	# (P2-076: at least a layer proud of the skin; a band 5 cm deep lay in the skin's plane and the two fought)
	m.box(Vector3(-1.5, y0, 0.0), Vector3(1.5, y1, maxf(z, M.SKIN + M.LAYER.STEP)), false, true)


static func _chhajja(m: M, y: float, depth: float) -> void:
	m.paint(M.CONCRETE, M.WALL, Color(0.82, 0.82, 0.82))
	# (a layer in from the bay's ends, P2-076: its end faces lay in the pier's and lintel's and fought at a row's end)
	m.box(Vector3(-1.5 + M.LAYER.STEP, y, 0.0), Vector3(1.5 - M.LAYER.STEP, y + 0.1, depth), false, true)


static func _grille(m: M, r: Rect2, z: float, step := 0.17) -> void:
	m.paint(M.IRON, M.ACCENT, WHITE)
	m.fine = true
	var x := r.position.x + step * 0.5
	while x < r.end.x:
		m.front(x - 0.012, r.position.y, x + 0.012, r.end.y, z)
		x += step
	for f in [0.08, 0.5, 0.92]:
		var y: float = r.position.y + r.size.y * f
		m.front(r.position.x, y - 0.015, r.end.x, y + 0.015, z + 0.005)
	m.fine = false


## Front-only bars of a railing (module_mesh.gd railing).
static func _railing(m: M, x0: float, x1: float, y: float, h: float, z: float, step := 0.16) -> void:
	m.railing(x0, x1, y, h, z, step)


## A railing along x (constant x) from z0 to z1 (the side of a balcony), facing +x or -x.
static func _side_railing(m: M, x: float, z0: float, z1: float, y: float, h: float, facing: float) -> void:
	m.paint(M.IRON, M.ACCENT, WHITE)
	m.bar(Vector3(x, y + h, z0), Vector3(x, y + h, z1), 0.04 - 2.0 * M.LAYER.STEP)  # inside the front rail's faces where they cross (P2-076)
	var z := z0 + 0.12
	m.fine = true
	while z < z1:
		var a := Vector3(x, y, z - 0.01)
		var b := Vector3(x, y, z + 0.01)
		if facing < 0.0:
			m.quad(a, b, b + Vector3(0, h, 0), a + Vector3(0, h, 0))
		else:
			m.quad(b, a, a + Vector3(0, h, 0), b + Vector3(0, h, 0))
		z += 0.16
	m.fine = false


static func _opening(m: M, r: Rect2, depth: float, inner_code: int, inner_mode: int, inner: Color, atlas := Rect2()) -> void:
	m.paint(M.RENDER, M.WALL, Color(0.9, 0.9, 0.9))
	m.reveal(r, depth)
	m.paint(inner_code, inner_mode, inner)
	m.face = true
	m.front(r.position.x, r.position.y, r.end.x, r.end.y, M.SKIN + 0.004, atlas)
	m.face = false


## A bar of a glass front's frame from (x0, y0) to (x1, y1) standing out of the room to `z`: a box with sides, so it
## catches the light from the street and the room (P2-056: flat front quads read as black bars across the glass).
static func _frame(m: M, x0: float, y0: float, x1: float, y1: float, z: float) -> void:
	m.paint(M.IRON, M.OWN, ALU)
	m.box(Vector3(x0, y0, M.SKIN + 0.01), Vector3(x1, y1, z), false, false)


## A room seen through the opening `r` (P2-056, interior mapping in the kit shader): `room` is the room's open front in
## the bay frame, `depth` its depth in metres; the quad's UV is where the opening lies on that front (v down), its
## colour carries the depth over the width / 4, the class over 2 (interior_rooms.gd SHOP 0, WINDOW 1; 2 a window
## across the whole bay, an office strip or glass wall) and the glass (0..1).
## The room a bay shows is picked per bay on the placements (interior_rooms.gd assign, buildings.gd).
static func _room(m: M, r: Rect2, room: Rect2, depth: float, cls: int, glass: float, z := M.SKIN + 0.004) -> void:
	m.paint(M.ROOM, M.OWN, Color(depth / room.size.x / 4.0, float(cls) * 0.5, glass))
	var atlas := Rect2((r.position.x - room.position.x) / room.size.x, (room.end.y - r.end.y) / room.size.y,
		r.size.x / room.size.x, r.size.y / room.size.y)
	m.face = true
	m.front(r.position.x, r.position.y, r.end.x, r.end.y, z, atlas)
	m.face = false


## Columns as eight-sided shafts with a base block and a capital.


static func _arch_fill(m: M, x0: float, x1: float, spring: float, top: float, z: float) -> void:
	var n := 8
	var cx := (x0 + x1) * 0.5
	var rx := (x1 - x0) * 0.5
	var ry := minf(rx, top - spring)
	for i in n:
		var a0 := PI * float(i) / n
		var a1 := PI * float(i + 1) / n
		var p0 := Vector2(cx - cos(a0) * rx, spring + sin(a0) * ry)
		var p1 := Vector2(cx - cos(a1) * rx, spring + sin(a1) * ry)
		m.quad(Vector3(p0.x, p0.y, z), Vector3(p1.x, p1.y, z), Vector3(p1.x, top, z), Vector3(p0.x, top, z))


# ------------------------------------------------------------------ upper floors


static func _window(m: M, o: Dictionary) -> void:
	var tall: bool = o.get("tall", false)
	var r := Rect2(-0.6, 0.8, 1.2, 1.6) if not tall else Rect2(-0.6, 0.35, 1.2, 2.35)
	m.paint(M.RENDER, M.WALL, WHITE)
	m.skin(0.0, M.MODULE_H, [r])
	# the room behind the pane (P2-056): a home or an office about 3.5 m deep across the whole bay, or dark
	m.paint(M.RENDER, M.WALL, Color(0.9, 0.9, 0.9))
	m.reveal(r, 0.12)
	_room(m, r, Rect2(-1.5, 0.25, 3.0, 2.75), 3.5, 1, 1.0)
	# frame: a mullion and a transom
	m.paint(M.WOOD, M.ACCENT, WHITE)
	m.front(-0.03, r.position.y, 0.03, r.end.y, M.SKIN + 0.01)
	m.front(r.position.x, r.end.y - 0.5, r.end.x, r.end.y - 0.45, M.SKIN + 0.01 + M.LAYER.STEP)
	if o.get("arch", false):
		m.paint(M.RENDER, M.WALL, Color(0.88, 0.88, 0.88))
		_arch_fill(m, r.position.x, r.end.x, r.end.y - 0.45, r.end.y, M.SKIN + 0.02)
	# sill
	m.paint(M.STONE, M.OWN, Color(0.7, 0.68, 0.64))
	# (its top a layer over the reveal's sill, which it hides: P2-076, the two in one plane fought)
	m.bevel_box(Vector3(r.position.x - 0.12, r.position.y - 0.08, 0.0), Vector3(r.end.x + 0.12, r.position.y + M.LAYER.STEP, 0.2), 0.012, 0.0, true)
	if o.get("shutters", false):
		m.paint(M.WOOD, M.ACCENT, WHITE)
		m.front(r.position.x - 0.62, r.position.y, r.position.x - 0.04, r.end.y, M.SKIN + 0.03)
		m.front(r.end.x + 0.04, r.position.y, r.end.x + 0.62, r.end.y, M.SKIN + 0.03)
	if o.get("grille", false):
		_grille(m, r, M.SKIN + 0.16)
		m.paint(M.IRON, M.ACCENT, WHITE)
		m.box(Vector3(r.position.x, r.position.y, M.SKIN), Vector3(r.end.x, r.position.y + 0.03, M.SKIN + 0.17), false, false)
	if o.get("chhajja", false):
		_chhajja(m, r.end.y + 0.12, 0.5)
	if o.get("fins", false):
		m.paint(M.CONCRETE, M.WALL, Color(0.85, 0.85, 0.85))
		m.box(Vector3(-1.5, r.end.y + 0.1, 0.0), Vector3(1.5, r.end.y + 0.2, 0.55), false, true)
		m.box(Vector3(-0.85, r.position.y, 0.0), Vector3(-0.75, r.end.y + 0.1, 0.45), false, true)
		m.box(Vector3(0.75, r.position.y, 0.0), Vector3(0.85, r.end.y + 0.1, 0.45), false, true)
	if o.get("cornice", false):
		_band(m, M.MODULE_H - 0.22, M.MODULE_H, 0.16)
	else:
		_band(m, M.MODULE_H - 0.1, M.MODULE_H, 0.05)
	if o.get("fence", false):
		P._fence(m, false)


static func _balcony(m: M, o: Dictionary) -> void:
	# (the door's sill a layer over the slab's top, P2-076: at the slab's height the two lay in one plane)
	var door := Rect2(-0.55, 0.12 + M.LAYER.STEP, 1.1, 2.25 - M.LAYER.STEP)
	m.paint(M.RENDER, M.WALL, WHITE)
	m.skin(0.0, M.MODULE_H, [door])
	_opening(m, door, 0.08, M.WOOD, M.ACCENT, WHITE)
	# the glazed top of the balcony door with the room behind it (P2-056)
	_room(m, Rect2(-0.45, 1.2, 0.9, 1.0), Rect2(-1.5, 0.12, 3.0, 2.75), 3.5, 1, 1.0, M.SKIN + 0.09)
	var d := 0.95
	# the slab, cantilevered out of the floor
	m.paint(M.CONCRETE, M.WALL, Color(0.86, 0.86, 0.86))
	m.box(Vector3(-1.45, 0.0, 0.0), Vector3(1.45, 0.12, d), false, true)
	if o.get("solid", false):
		m.paint(M.RENDER, M.WALL, Color(0.93, 0.93, 0.93))
		m.box(Vector3(-1.45, 0.12, d - 0.12), Vector3(1.45, 1.0, d), false, false)
		m.box(Vector3(-1.45, 0.12, 0.0), Vector3(-1.33, 1.0, d - 0.12), false, false)
		m.box(Vector3(1.33, 0.12, 0.0), Vector3(1.45, 1.0, d - 0.12), false, false)
	else:
		_railing(m, -1.45, 1.45, 0.12, 0.95, d - 0.02)
		_side_railing(m, -1.44, 0.05, d, 0.12, 0.95, -1.0)
		_side_railing(m, 1.44, 0.05, d, 0.12, 0.95, 1.0)
		if o.get("cage", false):
			# a full-height grille cage (lodges and flats keep pigeons and thieves out)
			m.paint(M.IRON, M.ACCENT, WHITE)
			var x := -1.4
			m.fine = true
			while x < 1.45:
				m.front(x - 0.01, 1.07, x + 0.01, 2.7, d - 0.02)
				x += 0.15
			m.fine = false
			m.bar(Vector3(-1.45, 2.7, d - 0.02), Vector3(1.45, 2.7, d - 0.02), 0.04)
	_chhajja(m, 2.75, d + 0.1)


static func _jharokha(m: M, _o: Dictionary) -> void:
	m.paint(M.RENDER, M.WALL, WHITE)
	m.skin(0.0, M.MODULE_H, [])
	var d := 0.7
	# a closed balcony on stone brackets, three small openings and a curved hood (the haveli jharokha)
	m.paint(M.STONE, M.OWN, Color(0.82, 0.76, 0.66))
	for x in [-0.95, 0.0, 0.95]:
		m.box(Vector3(x - 0.08, 0.15, 0.0), Vector3(x + 0.08, 0.55, d * 0.8), false, true)
	m.paint(M.RENDER, M.WALL, Color(0.95, 0.95, 0.95))
	m.box(Vector3(-1.2, 0.55, 0.0), Vector3(1.2, 2.55, d), false, true)
	for x in [-0.75, 0.0, 0.75]:
		# the room behind the jharokha's panes (P2-056), seen through the closed balcony
		_room(m, Rect2(x - 0.25, 1.15, 0.5, 1.05), Rect2(-1.2, 0.55, 2.4, 2.0), 3.0, 1, 0.7, d + 0.005)
		m.paint(M.ATLAS, M.OWN, WHITE)
		m.front(x - 0.25, 0.7, x + 0.25, 1.1, d + 0.005, A_JALI)
		m.paint(M.WOOD, M.ACCENT, WHITE)
		m.front(x - 0.02, 1.15, x + 0.02, 2.2, d + 0.01)
	m.paint(M.STONE, M.OWN, Color(0.85, 0.79, 0.69))
	m.box(Vector3(-1.4, 2.55, -0.0), Vector3(1.4, 2.7, d + 0.25), false, true)
	m.box(Vector3(-1.2, 2.7, 0.0), Vector3(1.2, 2.85, d + 0.05), false, false)
	_band(m, M.MODULE_H - 0.1, M.MODULE_H, 0.05)


static func _blank(m: M, o: Dictionary) -> void:
	m.paint(M.CONCRETE if o.get("concrete", false) else M.RENDER, M.WALL, WHITE)
	m.skin(0.0, M.MODULE_H, [Rect2(-0.25, 2.15, 0.5, 0.4)])
	_opening(m, Rect2(-0.25, 2.15, 0.5, 0.4), 0.06, M.INTERIOR, M.OWN, Color(0.15, 0.14, 0.13))
	if o.get("pipe", false):
		m.paint(M.CONCRETE, M.OWN, Color(0.4, 0.4, 0.38))
		m.box(Vector3(1.1, 0.0, 0.05), Vector3(1.18, M.MODULE_H, 0.13), false, false)
	if o.get("wires", false):
		# a bunch of cables along the bay (old city facades carry their wiring outside)
		m.paint(M.IRON, M.OWN, BLACK)
		m.box(Vector3(-1.5, 2.85, 0.1), Vector3(1.5, 2.88, 0.14), false, true)
		m.box(Vector3(-1.5, 2.92, 0.16), Vector3(1.5, 2.94, 0.19), false, true)
	if o.get("cornice", false):
		_band(m, M.MODULE_H - 0.22, M.MODULE_H, 0.16)
	else:
		_band(m, M.MODULE_H - 0.1, M.MODULE_H, 0.05)


static func _strip(m: M, _o: Dictionary) -> void:
	var r := Rect2(-1.5, 0.9, 3.0, 1.55)
	m.paint(M.CONCRETE, M.WALL, WHITE)
	m.skin(0.0, M.MODULE_H, [r])
	# an office behind the strip window (P2-056)
	_room(m, r, Rect2(-1.5, 0.25, 3.0, 2.75), 4.0, 2, 1.0, M.SKIN + 0.002)
	m.paint(M.IRON, M.OWN, Color(0.3, 0.3, 0.32))
	for x in [-1.5, -0.5, 0.5]:
		m.box(Vector3(x - 0.03, 0.9, M.SKIN), Vector3(x + 0.03, 2.45, M.SKIN + 0.08), false, false)
	m.paint(M.CONCRETE, M.WALL, Color(0.88, 0.88, 0.88))
	m.box(Vector3(-1.5, 2.45, 0.0), Vector3(1.5, 2.6, 0.6), false, true)


static func _glass(m: M, _o: Dictionary) -> void:
	# a tinted glass wall with the office floor behind it (P2-056)
	_room(m, Rect2(-1.5, 0.0, 3.0, M.MODULE_H), Rect2(-1.5, 0.0, 3.0, M.MODULE_H), 4.5, 2, 1.0, M.SKIN)
	m.paint(M.IRON, M.OWN, Color(0.55, 0.57, 0.6))
	for x in [-1.5, 0.0]:
		m.box(Vector3(x - 0.03, 0.0, M.SKIN), Vector3(x + 0.03, M.MODULE_H, M.SKIN + 0.07), false, false)
	m.box(Vector3(-1.5, 0.0, M.SKIN), Vector3(1.5, 0.35, M.SKIN + 0.04), false, true)


static func _parapet(m: M, o: Dictionary) -> void:
	var h := M.PARAPET_H
	if o.get("balustrade", false):
		# a balustrade between plinth and coping (Connaught Place, Lutyens)
		m.paint(M.RENDER, M.WALL, WHITE)
		m.box(Vector3(-1.5, 0.0, 0.0), Vector3(1.5, 0.25, 0.22), true, false)
		m.box(Vector3(-1.5, 0.25, 0.0), Vector3(-1.32, h, 0.22), true, false)
		m.paint(M.INTERIOR, M.OWN, Color(0.35, 0.36, 0.38))
		m.front(-1.32, 0.25, 1.5, h - 0.1, 0.02)
		m.paint(M.RENDER, M.WALL, Color(0.96, 0.96, 0.96))
		var x := -1.15
		while x < 1.45:
			m.box(Vector3(x - 0.06, 0.25, 0.04), Vector3(x + 0.06, h - 0.1, 0.18), false, false)
			x += 0.3
	elif o.get("jali", false):
		m.paint(M.RENDER, M.WALL, WHITE)
		m.skin(0.0, h, [Rect2(-1.2, 0.25, 2.4, 0.55)])
		m.paint(M.ATLAS, M.WALL, WHITE)
		m.front(-1.2, 0.25, 1.2, 0.8, M.SKIN + 0.004, A_JALI)
	else:
		m.paint(M.CONCRETE if o.get("concrete", false) else M.RENDER, M.WALL, WHITE)
		m.skin(0.0, h, [])
	m.paint(M.CONCRETE, M.OWN, COPING)
	# (the coping starts on the wall plane: its top is the roof line, and reaching 8 cm back over the shell's roof it lay
	# in the roof's plane and fought along every parapet, P2-076)
	m.box(Vector3(-1.5, h - 0.1, 0.0), Vector3(1.5, h, 0.28), true, true)
