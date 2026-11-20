## Stand-in bodies of the vehicle kinds that have no delivered model yet (P2-161; the e-rickshaw came here from the
## plot kit): the battery e-rickshaw, the cycle rickshaw and the police van (a PCR). One definition for both users: the
## parked vehicles of the plot pass (game/world/plots/plot_kit.gd vehicle()) and the moving traffic
## (game/ai/traffic_bodies.gd), which adds the puller on the cycle rickshaw. Shapes go into a Geo.Sink with the stand-in
## kit's material keys; every body faces -Z, origin on the ground at its middle. A delivered model replaces a kind
## through the vehicle set (game/data/vehicles/vehicle_set.json: asset ids model_veh_erickshaw,
## model_veh_cycle_rickshaw and model_veh_pcr_van, harness/requests/assets.json) with no change here. Pure geometry, safe on a worker
## thread once the primitive caches are warm (plot_kit.gd warm()).
extends RefCounted

const Geo := preload("res://scenes/standin/geo.gd")
const Kit := preload("res://scenes/standin/kit.gd")

## Footprints (length, width) in metres: tools/plots/model.ts SIZES holds the same numbers (test_plots.gd checks them).
const SIZES := {"erick": [2.85, 1.15], "cycle_rick": [2.4, 1.1], "police_van": [4.5, 1.8]}
const ERICK_PAINTS := [Color("#2f6e9c"), Color("#3a7a4a"), Color("#6b6f73"), Color("#7b3a2a")]
## Cycle rickshaw seats and panels: the reds, blues and greens the pullers' rickshaws are painted in.
const RICK_PAINTS := [Color("#a3262a"), Color("#1f4f8a"), Color("#2f6b3a")]
const FRAME := Color("#2a2a2c")
const STEEL := Color("#8e9396")
## Wheel segments (round at street distance; the primitive caches hold these counts).
const WHEEL_SEG := 10


## The body of `kind` in paint variant `variant`; false for a kind this file does not build.
static func build(s: Geo.Sink, kind: String, variant: int) -> bool:
	match kind:
		"erick":
			erick(s, ERICK_PAINTS[variant % ERICK_PAINTS.size()])
		"cycle_rick":
			cycle_rickshaw(s, RICK_PAINTS[variant % RICK_PAINTS.size()])
		"police_van":
			police_van(s)
		_:
			return false
	return true


## A battery e-rickshaw: a low painted tub, two bench seats, a light canopy on four poles, three small wheels.
static func erick(s: Geo.Sink, col: Color) -> void:
	s.box("paint", col, Vector3(0, 0.55, 0.25), Vector3(1.05, 0.45, 1.9))
	s.box("paint", col, Vector3(0, 0.7, -0.95), Vector3(0.7, 0.75, 0.5))
	s.box("satin", Color("#2b2b2b"), Vector3(0, 0.88, 0.0), Vector3(0.95, 0.12, 0.45))
	s.box("satin", Color("#2b2b2b"), Vector3(0, 0.88, 0.75), Vector3(0.95, 0.12, 0.45))
	for x in [-0.48, 0.48]:
		for z in [-0.8, 1.1]:
			s.rod("metal", STEEL, Vector3(x, 0.75, z), Vector3(x, 1.85, z), 0.02, 6)
	s.box("paint", Color("#e9e7df"), Vector3(0, 1.88, 0.15), Vector3(1.12, 0.06, 2.15))
	s.box("glass", Kit.GLASS, Vector3(0, 1.45, -0.86), Vector3(0.9, 0.7, 0.02))
	_wheel(s, Vector3(0, 0.22, -1.0), 0.22, 0.1)
	for x in [-0.5, 0.5]:
		_wheel(s, Vector3(x, 0.22, 0.85), 0.22, 0.1)


## A cycle rickshaw: a bicycle front (fork, handlebar, saddle, cranks) joined to a two-wheeled passenger bench with
## side panels, a padded seat and its hood folded back on three hoops.
static func cycle_rickshaw(s: Geo.Sink, col: Color) -> void:
	for c: Vector3 in [Vector3(0, 0.34, -0.82), Vector3(-0.47, 0.34, 0.62), Vector3(0.47, 0.34, 0.62)]:
		_cycle_wheel(s, c, 0.34)
	# the cycle: fork and head tube, handlebar, top tube, seat tube, down tube, the stay back to the axle
	s.rod("metal", FRAME, Vector3(0, 0.34, -0.82), Vector3(0, 1.02, -0.62), 0.02, 6)
	s.rod("metal", STEEL, Vector3(-0.26, 1.05, -0.6), Vector3(0.26, 1.05, -0.6), 0.015, 6)
	s.rod("metal", FRAME, Vector3(0, 0.92, -0.64), Vector3(0, 0.82, -0.05), 0.022, 6)
	s.rod("metal", FRAME, Vector3(0, 0.86, -0.05), Vector3(0, 0.3, -0.18), 0.022, 6)
	s.rod("metal", FRAME, Vector3(0, 0.3, -0.18), Vector3(0, 0.66, -0.7), 0.02, 6)
	s.rod("metal", FRAME, Vector3(0, 0.3, -0.18), Vector3(0, 0.34, 0.62), 0.02, 6)
	s.box("satin", Color("#1c1c1e"), Vector3(0, 0.9, -0.02), Vector3(0.2, 0.06, 0.28))
	s.rod("metal", STEEL, Vector3(-0.12, 0.2, -0.18), Vector3(0.12, 0.4, -0.18), 0.015, 6)
	# the axle, the footboard, the padded seat, its back and side panels
	s.rod("metal", FRAME, Vector3(-0.47, 0.34, 0.62), Vector3(0.47, 0.34, 0.62), 0.02, 6)
	s.box("paint", col, Vector3(0, 0.52, 0.5), Vector3(0.82, 0.08, 0.7))
	s.box("satin", Color("#3a2a22"), Vector3(0, 0.74, 0.68), Vector3(0.8, 0.12, 0.42))
	s.box("paint", col, Vector3(0, 1.0, 0.93), Vector3(0.84, 0.5, 0.06))
	for x in [-0.42, 0.42]:
		s.box("paint", col, Vector3(x, 0.8, 0.7), Vector3(0.04, 0.3, 0.5))
	# the hood folded back: three hoops and the cloth bundle on them
	for k in 3:
		var z := 0.98 + 0.06 * k
		var y := 1.5 - 0.12 * k
		for x in [-0.44, 0.44]:
			s.rod("metal", STEEL, Vector3(x, 0.95, 0.9), Vector3(x, y, z), 0.012, 6)
		s.rod("metal", STEEL, Vector3(-0.44, y, z), Vector3(0.44, y, z), 0.012, 6)
	s.box("satin", Color("#22262b"), Vector3(0, 1.3, 1.06), Vector3(0.9, 0.3, 0.1))


## A police van (a PCR): a white utility body with the blue band along its sides, a red and blue light bar on the
## roof and white plates. No lettering: a stand-in of its kind until a model arrives.
static func police_van(s: Geo.Sink) -> void:
	Kit.car(s, Color("#f1f0eb"), "suv", false)
	for zf in [-1.0, 1.0]:
		for xs in [-1.0, 1.0]:
			_wheel(s, Vector3(xs * 0.81, 0.36, zf * (2.1 - 0.82)), 0.36, 0.2)
		s.box("paint", Color("#f4f3ee"), Vector3(0, 0.56, zf * 2.17), Vector3(0.52, 0.12, 0.02))
	for xs in [-1.0, 1.0]:
		s.box("paint", Color("#1f4f9c"), Vector3(xs * 0.875, 0.8, 0.1), Vector3(0.012, 0.16, 3.2))
	s.box("satin", Color("#22262b"), Vector3(0, 1.76, -0.3), Vector3(1.1, 0.05, 0.3))
	s.box("paint", Color("#b3231f"), Vector3(-0.3, 1.83, -0.3), Vector3(0.46, 0.1, 0.22))
	s.box("paint", Color("#2146b0"), Vector3(0.3, 1.83, -0.3), Vector3(0.46, 0.1, 0.22))


static func _wheel(s: Geo.Sink, c: Vector3, r: float, w: float) -> void:
	var b := Basis(Vector3.BACK, PI * 0.5)
	s.put("satin", Geo.unit_cyl(WHEEL_SEG), Transform3D(b * Basis.from_scale(Vector3(r, w, r)), c), Color("#1b1b1b"))
	s.put("metal", Geo.unit_cyl(8), Transform3D(b * Basis.from_scale(Vector3(r * 0.55, w + 0.02, r * 0.55)), c), STEEL)


## A cycle wheel: a thin tyre and the blur of its spokes.
static func _cycle_wheel(s: Geo.Sink, c: Vector3, r: float) -> void:
	var b := Basis(Vector3.BACK, PI * 0.5)
	s.put("satin", Geo.unit_cyl(Geo.SEG_MID), Transform3D(b * Basis.from_scale(Vector3(r, 0.045, r)), c), Color("#1b1b1b"))
	s.put("metal", Geo.unit_cyl(Geo.SEG_MID), Transform3D(b * Basis.from_scale(Vector3(r * 0.9, 0.053, r * 0.9)), c), Color("#6f7477"))
	s.put("metal", Geo.unit_cyl(8), Transform3D(b * Basis.from_scale(Vector3(0.035, 0.09, 0.035)), c), STEEL)
