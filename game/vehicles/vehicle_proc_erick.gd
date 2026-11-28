## The battery e-rickshaw of the traffic (P2-648), built in code to the level of the procedural heavy vehicles
## (vehicle_proc.gd answers it as proc_veh_erickshaw, so the set picks, paints and wears it like any model). The Delhi
## kind from dated photos (harness/design/reference/reality/parked_erick, harness/design/target/ST-01
## day_p1_colonnade-kerb-erickshaws.jpg): a scooter-like front cowl with one round headlamp, a handlebar and a single
## front wheel; a low open tub with the driver's seat, a forward bench and a rear-facing bench back to back on the
## battery box; a flat canopy in the body colour with a valance, on six thin poles, the side curtains rolled up under
## it; a small windscreen; a footboard and grab rail at the rear; two rear wheels in arches with mudguards; green EV
## plates with yellow letters. Paint (class 0) is the body and the canopy; seats are rexine (interior class).
## Faces -Z, origin on the ground at its middle, metres. `big` keeps the shapes the reduced LOD draws, `small` the rest.
extends RefCounted

const Geo := preload("res://scenes/standin/geo.gd")
const Fin := preload("res://vehicles/vehicle_proc_erick_finish.gd")

const L := 2.84
const W := 0.98
const ROOF_W := 1.12
const ROOF_Y := 1.86
const WHEEL_R := 0.24
const REAR_Z := 0.72
const FRONT_Z := -1.12
const TRACK := 0.45
## Maroon rexine (P2-679: the near black read as a grid at 2 m; Delhi e-rickshaw seats are maroon, brown or black).
const REXINE := Color("#4f2622")
const COWL_HW := 0.35
const STEEL := Color("#9a9fa3")
const BLACK := Color("#1c1d1e")
## The rolled side curtain (a dark blue grey tarpaulin) and the rod steps per span of its sag.
const CURTAIN := Color("#3c444a")
const CURTAIN_STEPS := 3
## Word lengths (letters) of the front route sticker and the rear slogan sticker.
const ROUTE_WORDS := [[7, 2, 3, 4], [4, 6, 3]]


## Builds the body into the two sinks; base is the paint class grey, glass the glass colour. Returns the model meta.
static func build(big: Geo.Sink, small: Geo.Sink, base: Color, glass: Color) -> Dictionary:
	var hl := L * 0.5
	var side := Geo.side()
	var panel := _tub(big, small, base, side)
	var cowl := _front(big, small, base, glass, side)
	_seats(big, small)
	_canopy(big, small, base, hl)
	_rear(big, small, base, hl)
	_plates(small, hl)
	# wheels: one at the front in its fork, two at the rear on the axle with the motor
	_wheel(big, small, Vector3(0, WHEEL_R, FRONT_Z), 0.09)
	for sx: float in [-1.0, 1.0]:
		_wheel(big, small, Vector3(sx * TRACK, WHEEL_R, REAR_Z), 0.1)
	big.rod("dark", BLACK, Vector3(-TRACK + 0.05, WHEEL_R, REAR_Z), Vector3(TRACK - 0.05, WHEEL_R, REAR_Z), 0.035, Geo.SEG_SMALL)
	small.box("dark", Color("#2b2d2f"), Vector3(0.08, WHEEL_R, REAR_Z), Vector3(0.24, 0.18, 0.2))
	# (P2-679) the close finish: paint films with grime and fade, a dent, scratches, rust, stickers, the battery box
	Fin.build(small, panel, W, Vector2(REAR_Z, WHEEL_R), WHEEL_R + 0.05, cowl, COWL_HW, hl)
	return {"kind": "erick", "dims": [ROOF_W + 0.04, ROOF_Y + 0.09, L], "parody": {"make": "Chakra", "model": "Sawari E4"}}


## The tub: two side panels (low by the driver, an arch over each rear wheel), the floor, the chassis rail, the
## rear mudguards and a sticker stripe along each side. Returns the side panel's outline (z, y).
static func _tub(big: Geo.Sink, small: Geo.Sink, base: Color, side: Basis) -> PackedVector2Array:
	var panel := PackedVector2Array([Vector2(-0.98, 0.38)])
	var r := WHEEL_R + 0.05
	for deg: float in [151.0, 130.0, 110.0, 90.0, 70.0, 50.0, 29.0]:
		var a := deg_to_rad(deg)
		panel.append(Vector2(REAR_Z + cos(a) * r, WHEEL_R + sin(a) * r))
	panel.append_array([Vector2(1.12, 0.38), Vector2(1.12, 0.8), Vector2(-0.1, 0.8), Vector2(-0.28, 0.62), Vector2(-0.98, 0.56)])
	for sx: float in [-1.0, 1.0]:
		var x0 := W * 0.5 if sx > 0.0 else -W * 0.5 + 0.03
		big.ext("paint", base, panel, 0.03, Transform3D(side, Vector3(x0, 0, 0)))
		# a lip along the top edge (rolled steel) and the sticker stripes
		small.rod("paint", base, Vector3(sx * (W * 0.5 - 0.015), 0.8, -0.1), Vector3(sx * (W * 0.5 - 0.015), 0.8, 1.12), 0.018, Geo.SEG_THIN)
		# the stripes sit over the paint film (Fin.STEP off the panel)
		small.box("trim", Color("#ece7da"), Vector3(sx * (W * 0.5 + 0.008), 0.7, 0.55), Vector3(0.004, 0.035, 1.1))
		small.box("trim", Color("#e0b12a"), Vector3(sx * (W * 0.5 + 0.008), 0.65, 0.55), Vector3(0.004, 0.02, 1.1))
		# the rear mudguard over the wheel, a little proud of the panel
		var guard := Geo.arc_shell(Vector2(REAR_Z, WHEEL_R), r, 0.02, deg_to_rad(24.0), deg_to_rad(156.0), 10)
		var gx := sx * TRACK + 0.075
		big.ext("dark", BLACK, guard, 0.15, Transform3D(side, Vector3(gx, 0, 0)))
	big.box("dark", Color("#2d2f30"), Vector3(0, 0.4, 0.07), Vector3(W - 0.05, 0.04, 2.1))
	big.box("dark", BLACK, Vector3(0, 0.35, 0.1), Vector3(0.5, 0.07, 2.2))
	return panel


## The front: the cowl (leg shield and nose) in the paint, the fork and front mudguard, the headlamp and
## indicators, the handlebar with grips and two mirrors, the windscreen between the front poles with a wiper.
## The cowl's sides round into its front (P2-679, Fin.pillow); returns the outline of its flat sides (z, y).
static func _front(big: Geo.Sink, small: Geo.Sink, base: Color, glass: Color, side: Basis) -> PackedVector2Array:
	var cowl := PackedVector2Array([Vector2(-0.9, 0.38), Vector2(-0.9, 0.62), Vector2(-0.96, 1.12), Vector2(-1.1, 1.2),
		Vector2(-1.28, 1.17), Vector2(-1.38, 1.02), Vector2(-1.38, 0.7), Vector2(-1.32, 0.62), Vector2(-1.04, 0.6), Vector2(-0.98, 0.38)])
	var flat := Fin.pillow(big, "paint", base, Fin.chaikin(cowl), COWL_HW, 0.06)
	# the side stripes carried on along the cowl, over its paint film
	for sx: float in [-1.0, 1.0]:
		small.box("trim", Color("#ece7da"), Vector3(sx * (COWL_HW + 0.008), 0.9, -1.15), Vector3(0.004, 0.035, 0.3))
		small.box("trim", Color("#e0b12a"), Vector3(sx * (COWL_HW + 0.008), 0.85, -1.15), Vector3(0.004, 0.02, 0.3))
	# a dark dash top under the screen
	small.box("dark", Color("#232425"), Vector3(0, 1.185, -1.08), Vector3(0.64, 0.03, 0.2))
	for sx: float in [-1.0, 1.0]:
		big.rod("metal", STEEL, Vector3(sx * 0.07, WHEEL_R, FRONT_Z), Vector3(sx * 0.07, 0.66, -1.07), 0.022, Geo.SEG_SMALL)
	var guard := Geo.arc_shell(Vector2(FRONT_Z, WHEEL_R), WHEEL_R + 0.05, 0.02, deg_to_rad(15.0), deg_to_rad(165.0), 10)
	big.ext("paint", base, guard, 0.12, Transform3D(side, Vector3(0.06, 0, 0)))
	# headlamp: a chrome ring round a round lens, set into the nose
	var face := Basis(Vector3.RIGHT, PI * 0.5)
	small.put("metal", Geo.unit_cyl(Geo.SEG_MID), Transform3D(face * Basis.from_scale(Vector3(0.085, 0.05, 0.085)), Vector3(0, 0.935, -1.39)), STEEL)
	small.put("head", Geo.unit_cyl(Geo.SEG_MID), Transform3D(face * Basis.from_scale(Vector3(0.07, 0.05, 0.07)), Vector3(0, 0.935, -1.397)), Color("#fff4dc"))
	for sx: float in [-1.0, 1.0]:
		small.box("amber", Color("#f2a33a"), Vector3(sx * 0.27, 1.06, -1.355), Vector3(0.07, 0.05, 0.05))
		# grips and the mirror on a stalk
		small.rod("dark", BLACK, Vector3(sx * 0.21, 1.22, -0.97), Vector3(sx * 0.33, 1.22, -0.97), 0.018, Geo.SEG_SMALL)
		small.rod("metal", STEEL, Vector3(sx * 0.25, 1.22, -0.98), Vector3(sx * 0.36, 1.46, -1.02), 0.008, Geo.SEG_THIN)
		small.ball("dark", BLACK, Vector3(sx * 0.37, 1.5, -1.03), Vector3(0.065, 0.045, 0.016), 8)
		# the front poles frame the screen
		big.rod("metal", STEEL, Vector3(sx * 0.33, 1.1, -1.06), Vector3(sx * 0.45, ROOF_Y + 0.005, -1.14), 0.017, Geo.SEG_SMALL)
	small.rod("metal", STEEL, Vector3(0, 1.1, -1.02), Vector3(0, 1.22, -0.98), 0.02, Geo.SEG_SMALL)
	small.rod("metal", STEEL, Vector3(-0.22, 1.22, -0.97), Vector3(0.22, 1.22, -0.97), 0.012, Geo.SEG_SMALL)
	# windscreen in a black rubber frame, a wiper parked along its foot
	var screen := PackedVector2Array([Vector2(-0.33, 1.2), Vector2(0.33, 1.2), Vector2(0.435, 1.83), Vector2(-0.435, 1.83)])
	big.ext("glass", glass, screen, 0.012, Transform3D(Basis.IDENTITY, Vector3(0, 0, -1.116)))
	small.box("dark", BLACK, Vector3(0, 1.2, -1.11), Vector3(0.7, 0.03, 0.03))
	small.box("dark", BLACK, Vector3(0, 1.835, -1.11), Vector3(0.9, 0.03, 0.03))
	small.rod("dark", BLACK, Vector3(-0.3, 1.24, -1.122), Vector3(0.12, 1.3, -1.122), 0.006, Geo.SEG_THIN)
	# the nose takes the knocks: two scratches to bare steel low on its front
	small.box("metal", Fin.BARE, Vector3(-0.12, 0.66, -1.371), Vector3(0.14, 0.004, 0.0015))
	small.box("metal", Fin.BARE, Vector3(0.16, 0.7, -1.383), Vector3(0.08, 0.003, 0.0015))
	return flat


## Seats in rexine on their bases (P2-679: padded, rounded cushions instead of slabs): the driver's cushion and a
## small reclined back pad on its brackets, then the forward bench and the rear-facing bench back to back over the
## battery box, their shared back a steel partition with two padded rolls on each face (one sewn seam, not a grid),
## a grab tube along its top; cream piping on the cushion fronts, a rubbed patch and a taped tear.
static func _seats(big: Geo.Sink, small: Geo.Sink) -> void:
	big.box("dark", Color("#26282a"), Vector3(0, 0.6, -0.55), Vector3(0.5, 0.38, 0.3))
	_pad(big, Vector3(0, 0.83, -0.55), Vector3(0.6, 0.1, 0.38), 0.035)
	_pad(big, Vector3(0, 1.05, -0.35), Vector3(0.52, 0.28, 0.08), 0.03, 0.14)
	for sx: float in [-1.0, 1.0]:
		small.rod("metal", STEEL, Vector3(sx * 0.2, 0.75, -0.42), Vector3(sx * 0.2, 0.95, -0.33), 0.012, Geo.SEG_THIN)
	big.box("dark", Color("#26282a"), Vector3(0, 0.58, 0.4), Vector3(0.86, 0.34, 0.96))
	_pad(big, Vector3(0, 0.8, 0.12), Vector3(0.88, 0.11, 0.42), 0.035)
	_pad(big, Vector3(0, 0.8, 0.68), Vector3(0.88, 0.11, 0.42), 0.035)
	big.box("dark", Color("#2b2d2f"), Vector3(0, 1.1, 0.4), Vector3(0.86, 0.5, 0.03))
	for sz: float in [-1.0, 1.0]:
		for y: float in [0.99, 1.23]:
			_pad(big, Vector3(0, y, 0.4 + sz * 0.0475), Vector3(0.82, 0.235, 0.065), 0.028)
	small.rod("metal", STEEL, Vector3(-0.44, 1.37, 0.4), Vector3(0.44, 1.37, 0.4), 0.014, Geo.SEG_SMALL)
	for sx: float in [-1.0, 1.0]:
		small.rod("metal", STEEL, Vector3(sx * 0.44, 0.86, 0.4), Vector3(sx * 0.44, 1.37, 0.4), 0.012, Geo.SEG_SMALL)
	# piping along the cushions' fronts
	for z: float in [-0.091, 0.891]:
		small.box("trim", Color("#b9a582"), Vector3(0, 0.8, z), Vector3(0.8, 0.018, 0.006))
	small.box("trim", Color("#b9a582"), Vector3(0, 0.83, -0.741), Vector3(0.52, 0.018, 0.006))
	# rexine rubbed pale at the front of the forward bench, a tear taped over on the rear bench
	small.box("trim", Color("#7a4a40"), Vector3(-0.15, 0.857, -0.02), Vector3(0.3, 0.002, 0.05))
	small.box("trim", Color("#5d5f60"), Vector3(0.28, 0.8565, 0.8), Vector3(0.12, 0.003, 0.06))


## A rexine pad: a box with rounded (chamfered) edges, tilted back by tilt radians about X.
static func _pad(s: Geo.Sink, c: Vector3, sz: Vector3, e: float, tilt := 0.0) -> void:
	s.put("trim", Geo.soft_box_arrays(sz, e), Transform3D(Basis(Vector3.RIGHT, tilt), c), REXINE)


## The canopy: the roof in the paint with a darker valance all round and a cream piping, the middle and rear poles,
## the side bars of the rear seat and the curtains rolled up under the roof edge with their straps.
static func _canopy(big: Geo.Sink, small: Geo.Sink, base: Color, hl: float) -> void:
	var z0 := -1.2
	var z1 := hl - 0.015
	var zc := (z0 + z1) * 0.5
	var zl := z1 - z0
	big.box("paint", base, Vector3(0, ROOF_Y + 0.03, zc), Vector3(ROOF_W, 0.06, zl))
	var val := Color("#7c7c7c")
	for sx: float in [-1.0, 1.0]:
		big.box("paint", val, Vector3(sx * (ROOF_W * 0.5 + 0.005), ROOF_Y - 0.03, zc), Vector3(0.012, 0.08, zl + 0.022))
		small.box("trim", Color("#ece7da"), Vector3(sx * (ROOF_W * 0.5 + 0.0135), ROOF_Y - 0.045, zc), Vector3(0.006, 0.014, zl + 0.03))
	for zs: float in [z0 - 0.005, z1 + 0.005]:
		big.box("paint", val, Vector3(0, ROOF_Y - 0.03, zs), Vector3(ROOF_W, 0.08, 0.012))
	for sx: float in [-1.0, 1.0]:
		for z: float in [0.4, 1.1]:
			big.rod("metal", STEEL, Vector3(sx * 0.475, 0.79, z), Vector3(sx * 0.5, ROOF_Y + 0.005, z), 0.017, Geo.SEG_SMALL)
		small.rod("metal", STEEL, Vector3(sx * 0.48, 1.12, 0.4), Vector3(sx * 0.49, 1.12, 1.1), 0.013, Geo.SEG_THIN)
		# the side curtain rolled up, tied with two straps; the roll sags between the straps and the ends (P2-653)
		_curtain(small, sx)
		for z: float in [-0.2, 0.85]:
			small.box("dark", BLACK, Vector3(sx * 0.525, ROOF_Y - 0.035, z), Vector3(0.075, 0.08, 0.025))
	_route_stickers(small, z0, z1)


## The rolled curtain of one side (sx): a chain of short rods from the front end through the two straps to the rear
## end, each span hanging a few cm in its middle (a parabola), the rolled cloth heavier than a straight bar.
static func _curtain(small: Geo.Sink, sx: float) -> void:
	var y := ROOF_Y - 0.035
	var holds: Array[float] = [-0.75, -0.2, 0.85, 1.3]
	var sags: Array[float] = [0.03, 0.045, 0.025]
	for i in 3:
		var za := holds[i]
		var zb := holds[i + 1]
		var prev := Vector3(sx * 0.525, y, za)
		for k in range(1, CURTAIN_STEPS + 1):
			var t := float(k) / CURTAIN_STEPS
			# the roll swings out a little as it sags (it hangs off the roof edge, outboard of the poles)
			var drop := 4.0 * t * (1.0 - t) * sags[i]
			var p := Vector3(sx * (0.525 + drop * 0.25), y - drop, lerpf(za, zb, t))
			small.rod("trim", CURTAIN, prev, p, 0.032, 8)
			prev = p


## Route stickers (P2-653; Delhi e-rickshaws carry the route and the owner's slogans as printed vinyl): a long white
## strip with red lettering on the front valance (the route), a yellow one with dark lettering on the rear valance,
## each with its face a 4 mm step proud of the valance, the letters a further 4 mm. Words are blocks of letter width (no real names).
static func _route_stickers(small: Geo.Sink, z0: float, z1: float) -> void:
	var y := ROOF_Y - 0.03
	for front: bool in [true, false]:
		var out := -1.0 if front else 1.0
		var face := (z0 - 0.011) if front else (z1 + 0.011)
		var base := Color("#eeeadf") if front else Color("#e6c234")
		var ink := Color("#b3221c") if front else Color("#1d1e22")
		var zs := face + out * 0.003
		Fin.quad(small, "trim", base, Vector3(0, y, zs), Vector2(0.86, 0.055), Vector3.RIGHT * out, Vector3.UP)
		var words: Array = ROUTE_WORDS[0 if front else 1]
		var total := 0.0
		for w: int in words:
			total += w * 0.034 + 0.03
		var x := -total * 0.5 + 0.015
		for w: int in words:
			for k in w:
				var lw := 0.024 if (k + w) % 3 != 0 else 0.016
				Fin.quad(small, "trim", ink, Vector3(x + 0.017, y, zs + out * 0.004), Vector2(lw, 0.034), Vector3.RIGHT * out, Vector3.UP)
				x += 0.034
			x += 0.03
	# the dealer's sticker on each side of the cowl, above the stripes, its badge 3 mm off it
	for sx: float in [-1.0, 1.0]:
		small.box("trim", Color("#ece7da"), Vector3(sx * (COWL_HW + 0.0075), 1.0, -1.2), Vector3(0.002, 0.07, 0.11))
		small.box("trim", Color("#2c5aa0"), Vector3(sx * (COWL_HW + 0.0105), 1.0, -1.2), Vector3(0.002, 0.04, 0.08))


## The rear: the footboard (chequer plate), the grab rail round it, the tail lamps, a red reflector and the bumper bar.
static func _rear(big: Geo.Sink, small: Geo.Sink, base: Color, hl: float) -> void:
	# the rear wall under the rear-facing bench (the riders' legs hang over it onto the footboard)
	big.box("paint", base, Vector3(0, 0.58, 1.1), Vector3(W - 0.06, 0.4, 0.03))
	big.box("metal", Color("#62666a"), Vector3(0, 0.46, 1.24), Vector3(0.9, 0.035, 0.28))
	var rz := hl - 0.06
	for sx: float in [-1.0, 1.0]:
		big.rod("metal", STEEL, Vector3(sx * 0.45, 0.31, rz), Vector3(sx * 0.45, 0.96, rz), 0.016, Geo.SEG_SMALL)
		big.rod("metal", STEEL, Vector3(sx * 0.45, 0.96, rz), Vector3(sx * 0.48, 0.96, 1.1), 0.014, Geo.SEG_SMALL)
		small.box("tail", Color("#c81e1e"), Vector3(sx * 0.42, 0.7, 1.125), Vector3(0.07, 0.12, 0.03))
		small.box("amber", Color("#f2a33a"), Vector3(sx * 0.42, 0.6, 1.125), Vector3(0.07, 0.05, 0.03))
	big.rod("metal", STEEL, Vector3(-0.45, 0.96, rz), Vector3(0.45, 0.96, rz), 0.016, Geo.SEG_SMALL)
	small.rod("metal", STEEL, Vector3(-0.45, 0.7, rz), Vector3(0.45, 0.7, rz), 0.013, Geo.SEG_THIN)
	small.box("tail", Color("#b3221c"), Vector3(0, 0.45, hl - 0.03), Vector3(0.5, 0.025, 0.01))
	small.rod("dark", BLACK, Vector3(-0.45, 0.32, hl - 0.06), Vector3(0.45, 0.32, hl - 0.06), 0.022, Geo.SEG_SMALL)


## Green EV plates with yellow letters: under the headlamp and hung under the rear footboard.
static func _plates(small: Geo.Sink, hl: float) -> void:
	var plate := Color("#1f6e3a")
	var ink := Color("#e8c22a")
	for front: bool in [true, false]:
		var z := -1.383 if front else hl - 0.08
		var y := 0.765 if front else 0.39
		var out := -1.0 if front else 1.0
		small.box("plate", plate, Vector3(0, y, z), Vector3(0.3, 0.1, 0.015))
		for k in 7:
			var x := -0.115 + k * 0.038
			Fin.quad(small, "plate", ink, Vector3(x, y, z + out * 0.0085), Vector2(0.022 if k != 2 else 0.012, 0.055), Vector3.RIGHT * out, Vector3.UP)


## A wheel at c (axle along X): the tyre, the steel rim and the hub.
static func _wheel(big: Geo.Sink, small: Geo.Sink, c: Vector3, w: float) -> void:
	var b := Basis(Vector3.BACK, PI * 0.5)
	big.put("tyre", Geo.unit_cyl(Geo.SEG_MID), Transform3D(b * Basis.from_scale(Vector3(WHEEL_R, w, WHEEL_R)), c), Color("#1c1c1c"))
	small.put("metal", Geo.unit_cyl(Geo.SEG_MID), Transform3D(b * Basis.from_scale(Vector3(WHEEL_R * 0.6, w + 0.012, WHEEL_R * 0.6)), c), Color("#b4b8bb"))
	small.put("dark", Geo.unit_cyl(Geo.SEG_SMALL), Transform3D(b * Basis.from_scale(Vector3(WHEEL_R * 0.2, w + 0.03, WHEEL_R * 0.2)), c), Color("#3a3c3e"))
	# (P2-679) the sidewall greyed by road dust, and the tread: worn grey rubber cut by dark grooves in two staggered rows
	small.put("tyre", Geo.unit_cyl(Geo.SEG_MID), Transform3D(b * Basis.from_scale(Vector3(WHEEL_R * 0.92, w + 0.006, WHEEL_R * 0.92)), c), Color("#36322d"))
	const GROOVES := 18
	for k in GROOVES:
		var a := TAU * (k + 0.5) / GROOVES
		var xs := w * 0.24 * (1.0 if k % 2 == 0 else -1.0)
		var rad := Vector3(0, sin(a), cos(a))
		var tan := Vector3(0, cos(a), -sin(a))
		Fin.quad(small, "tyre", Color("#0d0d0d"), c + Vector3(xs, 0, 0) + rad * (WHEEL_R + 0.0015), Vector2(w * 0.46, 0.012), Vector3.RIGHT, tan)
