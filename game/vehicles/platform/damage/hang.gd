## The maths of a hanging part (P2-337, harness/design/VEHICLE_PLATFORM.md section 11 "Hanging and falling parts"):
## pure functions, unit tested (game/tests/test_breaking_parts.gd). A part hangs on one axis (its hinge, or its last
## clip) at angle theta (rad, positive the way it opens or drops, Basis(axis, theta) about its pivot), with a damped
## spring toward a rest angle and the car's motion as the drive: the specific force a part feels in the car's frame
## (gravity less the car's acceleration) turns it about the axis by its moment over the part's (point mass) inertia.
## No class_name: loaded by path.
extends RefCounted


## One step: theta'' = k (target - theta) - c theta' + drive, theta held to [lo, hi]; at a stop the part bounces back
## with `bounce` of its speed. Answers Vector2(theta, omega).
static func step(th: float, om: float, target: float, drive: float, k: float, c: float, lo: float, hi: float, dt: float, bounce := 0.25) -> Vector2:
	om += (k * (target - th) - c * om + drive) * dt
	th += om * dt
	if th < lo:
		th = lo
		if om < 0.0:
			om = -om * bounce
	elif th > hi:
		th = hi
		if om > 0.0:
			om = -om * bounce
	return Vector2(th, om)


## The angular acceleration (rad/s2) about a unit axis of a point mass at r (m, from the pivot) under a specific force
## f (m/s2): (r x f) . axis over the square of r's distance from the axis (at least 5 cm).
static func drive(r: Vector3, axis: Vector3, f: Vector3) -> float:
	var rp := r - axis * r.dot(axis)
	return r.cross(f).dot(axis) / maxf(rp.length_squared(), 0.0025)


## The transform of a part turned by theta about axis through pivot, for a node whose rest transform is at `at` (the
## part's own pivot, where assembler.part_node puts it): a point q of the part goes to pivot + R (q - pivot).
static func pose(pivot: Vector3, axis: Vector3, theta: float, at: Vector3) -> Transform3D:
	var b := Basis(axis, theta)
	return Transform3D(b, pivot + b * (at - pivot))


## A bonnet off its latch (flap_fly): its rest angle by the speed (km/h), 0 under FLAP_FROM, rising to FLAP_DEG by
## FLAP_FULL (the wind under its front edge).
const FLAP_FROM := 40.0
const FLAP_FULL := 85.0
const FLAP_DEG := 30.0
static func flap_target(kmh: float) -> float:
	var t := clampf((kmh - FLAP_FROM) / (FLAP_FULL - FLAP_FROM), 0.0, 1.0)
	return deg_to_rad(FLAP_DEG) * t * t * (3.0 - 2.0 * t)


## A clipped part hanging from one end: its rest angle by its hold (6 degrees just under HANG, 18 when nearly off).
static func sag_target(hold: float) -> float:
	return deg_to_rad(lerpf(18.0, 6.0, clampf(hold / 0.5, 0.0, 1.0)))
