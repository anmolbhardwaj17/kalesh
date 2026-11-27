## Wheel and engine damage of the player's platform car (P2-338, harness/design/VEHICLE_PLATFORM.md section 11 "Wheels
## and running gear", GAME.md "Vehicles and driving"): pure state plus apply(), which hands it to the vehicle's step
## (vehicle.gd: the damaged branch of the tyres and springs) and the rig (camber, the flat tyre).
## - A strike: a wheel's spring closes by STRIKE_DX or more in one tick at speed (a kerb's face; vehicle susp_x), or a
##   hit lands by a wheel (on_hit). A front wheel (independent corners; the rear is a beam axle and keeps its line)
##   bends toe out by up to TOE_MAX and camber (its top out) by up to CAMBER_MAX: a 50 km/h kerb strike gives about
##   1.8 degrees of toe. A strike past PUNCTURE_KMH, or a hard hit at the wheel, punctures the tyre.
## - The tyre step (vehicle.gd) turns the wheel by its toe plus CAMBER_THRUST of its camber (camber thrust), so the car
##   pulls to the bent side. Hands off (no steer input at all) the free steering lets each bent wheel's aligning moment
##   take back SELF_ALIGN of its bias: the car drifts a few metres over 100 m. A driver holding the wheel keeps all of it
##   and must hold a few percent of steer against it. (Taken per wheel, not as one rack angle on both: this tyre model
##   saturates early, so a rack angle on the healthy wheel against a flat, low grip bent one pulled the car the wrong
##   way.)
## - A flat (puncture): the corner FLAT_M lower (the tyre's radius less, so the spring holds the body lower), FLAT_GRIP
##   of its grip, FLAT_DRAG times the rolling drag at a crawl growing with the square of the speed over FLAT_V0 (a flat
##   cannot run fast: the top speed falls by over a fifth), drawn flat (vehicle_p tyre_flat). A bent spring sags its
##   corner SAG_M (its preload less).
## - Engine health (GAME.md: 1,000; smoke under 300, black smoke and WEAK_POWER of the power under 150, stopped at 0):
##   each hit takes the car's health loss again, NOSE_X times on the nose. The car's own health at 0 stops it too.
## pack() / unpack(): 2 bytes the engine, 4 a damaged wheel (toe, camber in 0.05 degrees, flags). No class_name.
extends RefCounted

const TOE_MAX := 3.0
const CAMBER_MAX := 6.0
const CAMBER_PER_TOE := 2.0
const STRIKE_DX := 0.06
const STRIKE_FROM := 20.0
const STRIKE_FULL := 70.0
const PUNCTURE_KMH := 65.0
const PUNCTURE_DX := 0.08
## A hit by a wheel: within HIT_REACH (m, across the ground) of the hub and below its top.
const HIT_REACH := 0.5
const HIT_FROM := 15.0
const HIT_FULL := 65.0
const HIT_PUNCTURE_KMH := 50.0
## (the body's corner drops about 0.8 of it: the other corners and the anti-roll bar take some of the load back)
const FLAT_M := 0.039
const FLAT_GRIP := 0.55
const FLAT_DRAG := 4.0
const FLAT_V0 := 20.0
const SAG_M := 0.03
const CAMBER_THRUST := 0.1
const SELF_ALIGN := 0.9
const ENGINE_MAX := 1000.0
const NOSE_X := 1.5
const NOSE_M := 0.8
const SMOKE_GREY := 300.0
const SMOKE_BLACK := 150.0
const WEAK_POWER := 0.6

var n := 0
## Per wheel: toe out (deg), camber, top out (deg), flat (0, 1), bent spring (0, 1), left (1), front (1).
var toe := PackedFloat64Array()
var camber := PackedFloat64Array()
var flat := PackedByteArray()
var sag := PackedByteArray()
var left := PackedByteArray()
var front := PackedByteArray()
## Each wheel's hub at rest in the Lean frame (on_hit).
var hubs := PackedVector3Array()
var engine := ENGINE_MAX
## The car's front (Lean z): hits ahead of front + NOSE_M are on the nose.
var front_z := -2.0
var strikes: Array[Dictionary] = []
var version := 0
var _x_prev := PackedFloat32Array()
var _quiet := 0
## event -> {wheel index -> bend applied}
var _events := {}


func setup(wheels: int, hub_pos: PackedVector3Array, fronts: PackedByteArray, nose_z: float) -> void:
	n = wheels
	for a in [toe, camber]:
		a.resize(n)
		a.fill(0.0)
	for a in [flat, sag, left, front]:
		a.resize(n)
		a.fill(0)
	hubs = hub_pos.duplicate()
	for i in n:
		left[i] = 1 if hubs[i].x < 0.0 else 0
		front[i] = fronts[i]
	_x_prev.resize(n)
	_x_prev.fill(0.0)
	front_z = nose_z


## The toe a strike of kmh adds (deg), before the cap; dx: how far the spring closed in the tick (m).
static func strike_toe(kmh: float, dx: float) -> float:
	return TOE_MAX * clampf((kmh - STRIKE_FROM) / (STRIKE_FULL - STRIKE_FROM), 0.0, 1.0) * clampf(dx / 0.12, 0.0, 1.0)


## The engine's power share: 1, WEAK_POWER under SMOKE_BLACK, 0 when it has stopped.
func power(car_health := 1.0) -> float:
	if dead(car_health):
		return 0.0
	return WEAK_POWER if engine < SMOKE_BLACK else 1.0


func dead(car_health := 1.0) -> bool:
	return engine <= 0.0 or car_health <= 0.0


## 0 no smoke, 1 grey, 2 black.
func smoke() -> int:
	return 2 if engine < SMOKE_BLACK else (1 if engine < SMOKE_GREY else 0)


## One tick's spring closings (the vehicle's susp_x, its wheels' forward speed in km/h, which touch): the strikes.
func read(xs: PackedFloat32Array, kmh: PackedFloat64Array, touch: PackedByteArray) -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	if xs.size() != n:
		return out
	for i in n:
		var dx := xs[i] - _x_prev[i]
		_x_prev[i] = xs[i]
		if _quiet > 0 or touch[i] == 0:
			continue
		if dx >= STRIKE_DX and absf(kmh[i]) >= STRIKE_FROM:
			out.append(strike(i, absf(kmh[i]), dx))
	_quiet = maxi(0, _quiet - 1)
	return out


## Holds the strike watch for a few ticks (a staged or placed car's springs jump).
func hush(ticks := 4) -> void:
	_quiet = ticks


func strike(i: int, kmh: float, dx: float) -> Dictionary:
	var t := 0.0
	if front[i] == 1:
		t = strike_toe(kmh, dx)
		_bend(i, t)
	var punct := kmh >= PUNCTURE_KMH and dx >= PUNCTURE_DX
	if punct:
		flat[i] = 1
	version += 1
	var row := {"wheel": i, "kmh": snappedf(kmh, 0.1), "dxM": snappedf(dx, 0.001), "toeAddDeg": snappedf(t, 0.01), "toeDeg": snappedf(toe[i], 0.01),
		"camberDeg": snappedf(camber[i], 0.01), "flat": flat[i] == 1, "by": "strike"}
	_log(row)
	return row


func _bend(i: int, t: float) -> void:
	toe[i] = minf(TOE_MAX, toe[i] + t)
	camber[i] = minf(CAMBER_MAX, camber[i] + t * CAMBER_PER_TOE)


## A hit on the body by a wheel (Lean frame, car_damage.gd hit): bends a front wheel by its speed change (most on the
## wheel's own hub), punctures on a hard one; one impact bends once (its largest).
func on_hit(c: Vector3, kmh: float, event := -1) -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	if kmh < HIT_FROM:
		return out
	var ev: Dictionary = _events.get(event, {}) if event >= 0 else {}
	if event >= 0 and ev.is_empty():
		_events[event] = ev
		if _events.size() > 16:
			var ks := _events.keys()
			ks.sort()
			_events.erase(ks[0])
	for i in n:
		var h := hubs[i]
		var d := Vector2(c.x - h.x, c.z - h.z).length()
		if d > HIT_REACH or c.y > h.y + 0.4:
			continue
		var w := 1.0 - d / HIT_REACH
		var want := TOE_MAX * clampf((kmh - HIT_FROM) / (HIT_FULL - HIT_FROM), 0.0, 1.0) * clampf(w * 1.6, 0.0, 1.0)
		var had := float(ev.get(i, 0.0))
		if want <= had:
			continue
		ev[i] = want
		if front[i] == 1:
			_bend(i, want - had)
		else:
			sag[i] = 1
		if kmh >= HIT_PUNCTURE_KMH and w > 0.5:
			flat[i] = 1
		version += 1
		var row := {"wheel": i, "kmh": snappedf(kmh, 0.1), "toeDeg": snappedf(toe[i], 0.01), "camberDeg": snappedf(camber[i], 0.01), "flat": flat[i] == 1,
			"sag": sag[i] == 1, "by": "hit"}
		_log(row)
		out.append(row)
	return out


## The engine's share of a hit: the car's loss again, NOSE_X times on the nose (c: the hit in the Lean frame).
func engine_hit(loss: float, c: Vector3) -> float:
	if loss <= 0.0:
		return 0.0
	var l := loss * (NOSE_X if c.z < front_z + NOSE_M else 1.0)
	engine = maxf(0.0, engine - l)
	version += 1
	return l


func _log(row: Dictionary) -> void:
	strikes.append(row)
	if strikes.size() > 16:
		strikes.remove_at(0)


func clear() -> void:
	toe.fill(0.0)
	camber.fill(0.0)
	flat.fill(0)
	sag.fill(0)
	engine = ENGINE_MAX
	strikes.clear()
	_events.clear()
	version += 1


## Per wheel the angle the tyre step turns it by (rad, the steer's sign: positive to the right), from its toe and
## camber: a wheel bent out on the left points left.
func toe_rad(i: int) -> float:
	var a := deg_to_rad(toe[i] + camber[i] * CAMBER_THRUST)
	return -a if left[i] == 1 else a


## The drawn lean of a wheel (rad about the car's +Z: the left wheel's top out is positive).
func lean_rad(i: int) -> float:
	var a := deg_to_rad(camber[i])
	return a if left[i] == 1 else -a


func any() -> bool:
	for i in n:
		if toe[i] != 0.0 or camber[i] != 0.0 or flat[i] != 0 or sag[i] != 0:
			return true
	return engine < ENGINE_MAX


## The state onto a vehicle (vehicle_core.gd damage arrays) and its rig. pre0: the springs' stock preloads.
func apply(v: Object, rig: RefCounted) -> void:
	var on := any()
	var tr := PackedFloat64Array()
	var vis := PackedFloat64Array()
	var gk := PackedFloat64Array()
	var fm := PackedFloat64Array()
	var fd := PackedFloat64Array()
	for i in n:
		tr.append(toe_rad(i))
		vis.append(-deg_to_rad(toe[i]) if left[i] == 1 else deg_to_rad(toe[i]))
		gk.append(FLAT_GRIP if flat[i] == 1 else 1.0)
		fm.append(FLAT_M if flat[i] == 1 else 0.0)
		fd.append(FLAT_DRAG - 1.0 if flat[i] == 1 else 0.0)
	v.set("_toe", tr)
	v.set("_toe_vis", vis)
	v.set("_gripk", gk)
	v.set("_flatm", fm)
	v.set("_flatd", fd)
	v.set("_self_align", SELF_ALIGN)
	v.set("_flat_v0", FLAT_V0)
	# the bent springs: the stock preload less SAG_M of the rate
	var pre0: PackedFloat64Array = v.get("_pre0")
	var k: PackedFloat64Array = v.get("_k")
	if pre0.size() == n:
		var pre := pre0.duplicate()
		for i in n:
			if sag[i] == 1:
				pre[i] = pre0[i] - k[i] * SAG_M
		v.set("_pre", pre)
	v.set("_power", power(float(v.get("health"))))
	v.set("engine_dead", dead(float(v.get("health"))))
	v.set("_dmg_on", on)
	if rig != null and rig.has_method("set_damage"):
		var lean := PackedFloat64Array()
		var fl := PackedFloat64Array()
		for i in n:
			lean.append(lean_rad(i))
			fl.append(FLAT_M if flat[i] == 1 else 0.0)
		rig.set_damage(lean, fl)


## [engine (u16, 1/10 points... clamped 0..1000 as is), then per damaged wheel: index | flags << 4 (1 flat, 2 sag),
## toe and camber in 0.05 degrees (u8 each)]
func pack() -> PackedByteArray:
	var out := PackedByteArray()
	out.resize(3)
	out.encode_u16(0, clampi(roundi(engine), 0, 65535))
	var k := 0
	for i in n:
		if toe[i] == 0.0 and camber[i] == 0.0 and flat[i] == 0 and sag[i] == 0:
			continue
		out.append(i | ((flat[i] | (sag[i] << 1)) << 4))
		out.append(clampi(roundi(toe[i] * 20.0), 0, 255))
		out.append(clampi(roundi(camber[i] * 20.0), 0, 255))
		k += 1
	out[2] = k
	return out


func unpack(b: PackedByteArray) -> bool:
	clear()
	if b.is_empty():
		return true
	if b.size() < 3 or b.size() < 3 + int(b[2]) * 3:
		return false
	engine = float(b.decode_u16(0))
	for j in int(b[2]):
		var at := 3 + j * 3
		var i := int(b[at]) & 15
		if i >= n:
			continue
		var f := int(b[at]) >> 4
		flat[i] = f & 1
		sag[i] = (f >> 1) & 1
		toe[i] = float(b[at + 1]) / 20.0
		camber[i] = float(b[at + 2]) / 20.0
	version += 1
	return true


## Snaps toe and camber to the packed steps (what a save gives back is what drives).
func snap() -> void:
	for i in n:
		toe[i] = roundf(toe[i] * 20.0) / 20.0
		camber[i] = roundf(camber[i] * 20.0) / 20.0
	engine = roundf(engine)


func report(car_health := 1.0) -> Dictionary:
	var w := []
	for i in n:
		var h := hubs[i] if i < hubs.size() else Vector3.ZERO
		w.append({"toeDeg": snappedf(toe[i], 0.01), "camberDeg": snappedf(camber[i], 0.01), "flat": flat[i] == 1, "sag": sag[i] == 1,
			"left": left[i] == 1, "front": front[i] == 1, "hub": [snappedf(h.x, 0.001), snappedf(h.y, 0.001), snappedf(h.z, 0.001)]})
	return {"wheels": w, "engine": snappedf(engine, 0.01), "engineMax": ENGINE_MAX, "power": power(car_health), "dead": dead(car_health),
		"smoke": ["none", "grey", "black"][smoke()], "strikes": strikes.duplicate()}
