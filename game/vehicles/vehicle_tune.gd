## The tuning data of one vehicle (TECH.md "Vehicles (V2)"): body, wheels, suspension, tyres, steering, engine, gears,
## brakes and health. One file per vehicle in game/data/vehicles/<id>.tres. Axes: front is -Z, right is +X, up is +Y
## (no mirroring); the body origin is the centre of mass. The defaults are the KEEP numbers from the old game
## (decisions.md "KEEP from delhi-drive: car handling numbers"); the .tres files hold the retuned values. No class_name:
## loaded by path.
extends Resource

@export var id := "car"
@export var mass := 1730.0
@export var inertia := Vector3(3600.0, 3820.0, 814.0)
## Half extents of the collision box and the height of its centre above the origin.
@export var box_half := Vector3(0.95, 0.6575, 2.395)
@export var box_y := 0.5575
@export var linear_damp := 0.05
@export var angular_damp := 0.6
@export var friction := 0.5
@export var bounce := 0.05
## One entry per wheel: [x, y, z, steers, drives]. Front is -Z. Any count: 3 for the auto, 4 for a car.
@export var wheels: Array = [
	[-0.78, 0.2, -1.43, true, false], [0.78, 0.2, -1.43, true, false],
	[-0.78, 0.2, 1.43, false, true], [0.78, 0.2, 1.43, false, true],
]
@export var radius := 0.34
@export var wheel_width := 0.22
## The stand-in body drawn over the collision box: "box" (a plain body and cabin in `paint`), "auto", "scooter", "hatch"
## or "sedan" (the stand-in kit parts, game/scenes/standin/kit.gd, without their own wheels; the vehicle draws the
## wheels it steps). The look stand-in scenes drive the car tune with the "hatch" body (P1-044).
@export var body := "box"
## The owner's game-ready model drawn instead of the stand-in body when it is delivered (P2-054, an asset id in
## public/assets/manifest.json, game/vehicles/vehicle_models.gd): the body over the Lean node, its own wheels at its own
## axles. Visual only: the collision box and the wheel hardpoints stay the tune's.
@export var model := ""
## Repaint the model's paint with `paint` (false keeps the model's own colour).
@export var model_paint := true
@export var paint := Color(0.95, 0.76, 0.0)
## How far above the collision box bottom the plain "box" body starts, so the wheels show under it (a platform car's
## fitted box body sits on its sill: 0, P2-324).
@export var body_lift := 0.12
## The chase camera view this vehicle starts in ("wide" or "close", GAME.md: the auto uses the close chase).
@export var camera_view := "wide"

@export_group("Suspension")
## Spring and damper per unit mass (the old controller's numbers): force = mass * (stiffness * compression_m - damper * v).
@export var rest := 0.32
@export var stiffness := 28.0
@export var compression := 0.82
@export var relaxation := 0.88
@export var travel := 0.3
@export var max_force := 6000.0
## Share of the side impulse that acts at the contact point height (the rest acts at the centre of mass): less lean.
@export var roll_influence := 0.1

@export_group("Suspension per axle")
## The platform suspension (P2-325, game/vehicles/platform/suspension.gd), one entry per wheel in wheel order. Empty
## (every hand written tune) steps the spring per unit mass above, exactly as before. With it: preloaded springs whose
## travel counts from the loaded ride position (`rest` is then the hardpoint to wheel centre length at ride for every
## wheel), a progressive bump stop, dampers in N s/m and anti-roll bars.
## Spring rate at the wheel (N/m) and the spring force at the ride position (N, the static load of that corner).
@export var spring_rate: Array = []
@export var spring_preload: Array = []
## Damper rates in bump and rebound (N s/m).
@export var damp_bump: Array = []
@export var damp_rebound: Array = []
## Travel up to full bump and down to full droop from the ride position (m).
@export var travel_up: Array = []
@export var travel_down: Array = []
## The bump stop: over its last `stop_last` metres of bump its rate climbs to stop_rate_x times the spring rate.
@export var stop_last := 0.025
@export var stop_rate_x := 4.0
## The tyre's radial rate (N/m, P2-549): past full bump the stop is solid and only the tyre gives, so the corner's rate
## there is this. 0 keeps the solid stop of P2-325 ((stop_rate_x + SOLID_X) times the spring rate more).
@export var tyre_rate := 0.0
## Anti-roll bars: [left wheel index, right wheel index, rate N/m] per bar.
@export var anti_roll: Array = []
## Share of the drive and brake pitch moment that reaches the body (1: the forward impulse acts at the contact point,
## as before; 1 - anti-dive: the suspension links carry the rest, so the nose dives and squats less).
@export var pitch_influence := 1.0
## Share of full Ackermann on the steered wheels (0: both turn by the steer angle, as before).
@export var ackermann := 0.0
## One wheel's spin inertia (kg m2) for its spin state; 0 takes a 20 kg wheel at the tyre radius.
@export var wheel_inertia := 0.0

@export_group("Stability")
## The hidden stabiliser (the scooter's, TECH.md "Vehicles (V2)"): while a wheel touches, a roll spring and damper about
## the forward axis keeps the body upright. Angular acceleration per radian of roll and per rad/s of roll rate; 0 is off.
@export var roll_stiffness := 0.0
@export var roll_damping := 0.0
## Visual lean of the drawn body into a turn (the physics body stays upright): at most lean_max radians, toward
## atan(lateral acceleration / g), followed at lean_rate per second. 0 is off.
@export var lean_max := 0.0
@export var lean_rate := 6.0

@export_group("Tyres")
@export var grip_front := 3.1
@export var grip_rear := 2.2
@export var grip_handbrake := 0.9
@export var side_front := 1.2
@export var side_rear := 1.1
## Share of the side slip one wheel cancels per step (the old controller's contact damping).
@export var side_damp := 0.2

@export_group("Steering")
@export var max_steer := 0.64
@export var steer_rate := 1.10
@export var steer_return := 1.85
## Steer lock falls with speed: by kmh / steer_cut_kmh, at most steer_cut_max.
@export var steer_cut_max := 0.6
@export var steer_cut_kmh := 170.0
## Quadratic yaw damping against a spin (off on the handbrake, so a drift stays free).
@export var yaw_damp := 5200.0

@export_group("Engine and brakes")
## Newtons per driven wheel in first gear.
@export var engine := 5200.0
## Engine force share per gear (1 = `engine`). Missing entries count as 1.
@export var gear_force: Array = [1.0, 1.0, 1.0, 1.0, 1.0, 1.0]
## Top speed of each gear in km/h; the engine force fades over the last `fade_share` of a gear (to 0 at its top).
@export var gears: Array = [34.0, 60.0, 84.0, 100.0, 106.0, 110.0]
@export var fade_share := 0.15
## Shift up at this share of the gear's top speed (with the throttle down).
@export var shift_at := 0.92
@export var shift_pause := 0.3
@export var reverse_share := 0.6
@export var reverse_kmh := 30.0
## Brake and handbrake are impulse caps per wheel and step (N s).
@export var brake := 90.0
@export var handbrake := 60.0
## With no pedal below this speed the brakes hold the car (it does not roll away on a slope).
@export var park_kmh := 2.0
## The platform drivetrain (P2-327, game/vehicles/platform/drivetrain.gd: the torque curve, ratios, clutch slip, shifts
## by rpm, engine braking, real drag), written by the fit; empty (every hand written tune) drives the gear table above.
## Its keys: idle_rpm, redline_rpm, launch_rpm, torque_nm, engine_brake_nm, ratios, reverse, final_drive, efficiency,
## shift_up_rpm, shift_down_rpm, shift_time_s, layout, front_share, radius_m, drag_area_m2, rolling.
@export var drivetrain: Dictionary = {}

@export_group("Health")
## Data only for now (GAME.md "Vehicles and driving"): smoke under smoke_at, disabled at 0.
@export var health := 1000.0
@export var smoke_at := 300.0


func half_track() -> float:
	var m := 0.0
	for w in wheels:
		m = maxf(m, absf(float(w[0])))
	return m


func wheelbase() -> float:
	var lo := 0.0
	var hi := 0.0
	for w in wheels:
		lo = minf(lo, float(w[2]))
		hi = maxf(hi, float(w[2]))
	return hi - lo


## Height of the origin over flat ground at rest (the suspension loaded by gravity). The mean sag of the wheels is
## g / (stiffness x wheels) whatever the load on each, so it uses the mean hardpoint height (a platform car sets each
## axle's hardpoints apart so its body sits level, P2-324; the hand written tunes have all wheels at one height).
func ride_height(gravity: float = 9.8) -> float:
	# preloaded springs (P2-325) sit at the ride position at rest: no sag
	var sag := 0.0 if axle_springs() else gravity / (stiffness * wheels.size())
	var y := 0.0
	for w in wheels:
		y += float(w[1])
	return radius + (rest - sag) - y / wheels.size()


## True when the tune has the platform suspension per wheel (P2-325).
func axle_springs() -> bool:
	return not spring_rate.is_empty() and spring_rate.size() == wheels.size()


func force_share(gear: int) -> float:
	return float(gear_force[gear - 1]) if gear >= 1 and gear <= gear_force.size() else 1.0


func to_dict() -> Dictionary:
	return {
		"id": id, "massKg": mass, "rideHeightM": snappedf(ride_height(), 0.0001), "wheels": wheels.size(), "radius": radius,
		"stiffness": stiffness, "compression": compression, "relaxation": relaxation, "gripFront": grip_front, "gripRear": grip_rear,
		"maxSteer": max_steer, "engineN": engine, "gearForce": gear_force, "gearTopKmh": gears, "brake": brake, "health": health,
		"body": body, "cameraView": camera_view, "rollStiffness": roll_stiffness, "leanMaxDeg": snappedf(rad_to_deg(lean_max), 0.1),
		"axleSprings": axle_springs(), "ackermann": ackermann, "drivetrain": not drivetrain.is_empty(), "linearDamp": linear_damp,
	}
