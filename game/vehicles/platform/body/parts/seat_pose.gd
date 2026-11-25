## A seated 1.7 m figure's joints at a seat (P2-334, the interior check of harness/design/VEHICLE_PLATFORM.md section
## 7 mounts): from the seat's hip point, the backrest angle, the steering wheel and the pedals. Pure maths, no nodes:
## the car probe draws a reference figure from it and measures the head under the roof and the hands on the wheel; the
## interior builder takes the driver's eye mount from it.
## pose({hip, back_deg, stature, wheel: {c, r, n (its face's normal, toward the driver)} or null, floor_y, pedal_z})
## answers {hip, chest, shoulders [l, r], elbows, hands, neck, head (centre), head_top, eye, knees, ankles, reach_m,
## grip [l, r] (the rim points the hands reach for), hands_on (both reach)}. Pack space: x right, y up, z back; the
## figure faces -z. Proportions of a 1.7 m adult (scaled by stature), from standard seated anthropometry.
## No class_name: loaded by path.
extends RefCounted

const H_TO_SHOULDER := 0.47
const SHOULDER_HALF := 0.19
const H_TO_NECK := 0.52
const NECK_TO_TOP := 0.25
const HEAD_R := 0.1
const UPPER_ARM := 0.29
const FOREARM := 0.33
const THIGH := 0.43
const SHIN := 0.45
const HIP_HALF := 0.09
## The grips: this far round the rim from its top (10 and 2 o'clock).
const GRIP_DEG := 60.0


static func pose(o: Dictionary) -> Dictionary:
	var s := float(o.get("stature", 1.7)) / 1.7
	var hip: Vector3 = o.hip
	var back := deg_to_rad(float(o.get("back_deg", 21.0)))
	# the torso leans back (+z) from the vertical
	var tor := Vector3(0.0, cos(back), sin(back))
	var chest := hip + tor * H_TO_SHOULDER * s
	var neck := hip + tor * H_TO_NECK * s
	var head_top := neck + Vector3.UP * NECK_TO_TOP * s
	var head := head_top - Vector3.UP * HEAD_R * s
	var eye := head + Vector3(0.0, 0.01, -0.08) * s
	var sh := [chest + Vector3(-SHOULDER_HALF * s, 0.0, 0.0), chest + Vector3(SHOULDER_HALF * s, 0.0, 0.0)]
	var out := {"hip": hip, "chest": chest, "shoulders": sh, "neck": neck, "head": head, "head_top": head_top, "eye": eye}
	var reach := (UPPER_ARM + FOREARM) * s
	var w: Variant = o.get("wheel")
	var hands := []
	var elbows := []
	var grips := []
	var on := true
	for i in 2:
		var shp: Vector3 = sh[i]
		var tgt: Vector3
		if w is Dictionary:
			var n: Vector3 = (w.n as Vector3).normalized()
			var up_w := (Vector3.UP - n * Vector3.UP.dot(n)).normalized()
			var x_w := up_w.cross(n).normalized()
			var a := deg_to_rad(GRIP_DEG) * (-1.0 if i == 0 else 1.0)
			tgt = (w.c as Vector3) + (up_w * cos(a) + x_w * sin(a)) * float(w.r)
			if x_w.x * sin(a) * (shp.x - hip.x) < 0.0:
				tgt = (w.c as Vector3) + (up_w * cos(a) - x_w * sin(a)) * float(w.r)
		else:
			tgt = shp + Vector3(0.0, -0.25, -0.35) * s
		grips.append(tgt)
		var d := tgt - shp
		var hand := tgt
		if d.length() > reach:
			hand = shp + d.normalized() * reach
			on = false
		hands.append(hand)
		elbows.append(_ik(shp, hand, UPPER_ARM * s, FOREARM * s, Vector3(signf(shp.x - hip.x) * 0.6, -1.0, 0.2)))
	out["hands"] = hands
	out["elbows"] = elbows
	out["grip"] = grips
	out["hands_on"] = on
	out["reach_m"] = reach
	var fy := float(o.get("floor_y", hip.y - 0.27))
	var pz := float(o.get("pedal_z", hip.z - 0.85))
	var knees := []
	var ankles := []
	for i in 2:
		var hx := hip + Vector3((-1.0 if i == 0 else 1.0) * HIP_HALF * s, 0.0, 0.0)
		var ank := Vector3(hx.x, fy + 0.09 * s, pz)
		var d := ank - hx
		if d.length() > (THIGH + SHIN) * s * 0.995:
			ank = hx + d.normalized() * (THIGH + SHIN) * s * 0.995
		ankles.append(ank)
		knees.append(_ik(hx, ank, THIGH * s, SHIN * s, Vector3(0.0, 1.0, -0.3)))
	out["knees"] = knees
	out["ankles"] = ankles
	return out


## The middle joint of a two bone chain from a to c (lengths la, lb), bent toward `pole`.
static func _ik(a: Vector3, c: Vector3, la: float, lb: float, pole: Vector3) -> Vector3:
	var d := c - a
	var L := clampf(d.length(), 1e-4, la + lb - 1e-4)
	var dir := d.normalized()
	var x := (la * la - lb * lb + L * L) / (2.0 * L)
	var h := sqrt(maxf(la * la - x * x, 0.0))
	var p := (pole - dir * pole.dot(dir))
	if p.length() < 1e-5:
		p = Vector3.UP - dir * dir.y
	return a + dir * x + p.normalized() * h


## The distance from a point to a steering wheel's rim (its tube's surface; negative inside the tube).
static func rim_dist(p: Vector3, w: Dictionary, tube_r: float) -> float:
	var n: Vector3 = (w.n as Vector3).normalized()
	var q: Vector3 = p - (w.c as Vector3)
	var along := q.dot(n)
	var flat := q - n * along
	var radial := flat.length() - float(w.r)
	return sqrt(radial * radial + along * along) - tube_r
