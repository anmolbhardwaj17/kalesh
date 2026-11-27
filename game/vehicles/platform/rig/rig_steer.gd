## The steering linkage of the visible running gear (P2-530, harness/design/VEHICLE_PLATFORM.md section 4): a rack and
## pinion across the car, a tie rod each side from the rack's inner ball joint to the steering arm on the knuckle.
## Every rig kind draws it (ladder, strut). Lean frame (x right, y up over the ground at ride, z back), metres.
## - The steering arm is cast on the knuckle (steering_arm(): into the knuckle's builder, right side coordinates), its
##   tie rod end inside the rim's cavity behind the axle (rear steer): on a monocoque the rack sits on the subframe
##   behind the transverse engine, on the ladder rig under the frame rails behind the sump, through the gap of the
##   lower arm's brackets.
## - The rack housing is static (housing(): into the frame's mesh, the pinion on the right: India drives on the left,
##   wheel is on the right). The rack's ends (rack_ends(): the two boots, ribbed bellows from the inner joints over the
##   housing's ends) slide across the car with the steer; the tie rods (tie_rod(), with their inner joints) run from the
##   rack's inner joints to the steering arms. Three draw calls for the whole linkage.
## - pose(): the rack's travel is the one that keeps the tie rods at their ride length (the mean of the two sides'),
##   held at the end stop: the travel at the tune's full lock (max_steer, the physics' own limit) at ride. A rod's drawn
##   length then follows within a few percent (the drawn wheels turn by the physics' Ackermann share, not by the
##   linkage's geometry; test_rig_steer.gd holds it).
## Pure maths plus the part builders; unit tested (game/tests/test_rig_steer.gd). No class_name: loaded by path.
extends RefCounted

const Geo := preload("res://vehicles/platform/rig/rig_geo.gd")
const Parts := preload("res://vehicles/platform/rig/rig_parts.gd")
const Susp := preload("res://vehicles/platform/suspension.gd")

const ROD := Color(0.30, 0.30, 0.31)
const BOOT := Color(0.05, 0.05, 0.055)
const HOUSING := Color(0.36, 0.37, 0.38)
## The tie rod end's room in the rim's cavity: the end this far inside the rim's radius less its barrel ring.
const CAVITY_ROOM := 0.03
## Rod radius, the inner joint's ball, the outer end's housing.
const ROD_R := 0.0095
const INNER_R := 0.021
const OUTER_R := 0.017
## The housing's radius; the boot's ribs.
const HOUSING_R := 0.024
const BOOT_R := 0.036
## From the housing's end to the inner joint at ride (under the boot).
const GAP := 0.03


## Adds the linkage's points to a layout L (rig_layout.gd from_tune, after rig_mono.gd extend): per front wheel the
## tie rod's outer end in the hub's frame ("end"), the rack's inner joint at ride ("joint", Lean) and the rod's ride
## length; the rack's height, z and half width between the joints.
static func extend(L: Dictionary, max_steer: float, ackermann: float) -> void:
	var mono := str((L.get("kinds", {}) as Dictionary).get("frame", "ladder")) == "monocoque"
	var re := float(L.rimR) - 0.012 - CAVITY_ROOM
	var hubs: Array = L.hubs
	var base := absf((hubs[L.rear[0]] as Vector3).z - (hubs[L.front[0]] as Vector3).z)
	var f0: Vector3 = hubs[L.front[0]]
	var ax := absf(f0.x)
	# behind the axle (rear steer): on a monocoque the transverse engine is ahead of it, on the ladder the sump
	var dz := re * 0.78
	var dy := -re * (0.35 if mono else 0.55)
	# the tie rod end just inside the rim's inner edge, so the rod leaves the wheel before its sweep at full lock carries
	# it out to the barrel; on a monocoque at least as far in as the Ackermann share leans the arm toward the rear axle
	var tin := maxf(float(L.rimW) * 0.5 - 0.006, absf(dz) * ackermann * ax / base)
	var rack_z := f0.z + dz
	var rack_y := f0.y + dy
	# the inner joints: on a monocoque over the subframe's side members (the boots clear their tops), on the ladder
	# under the frame rails
	var xj := ax - (0.40 if mono else 0.345)
	var st := {}
	for i: int in L.front:
		var h: Vector3 = hubs[i]
		var s := signf(h.x)
		var end := Vector3(-s * tin, dy, dz)
		var joint := Vector3(s * xj, rack_y, rack_z)
		st[i] = {"side": s, "end": end, "joint": joint, "len": (h + end).distance_to(joint)}
	L["steer"] = {"rackY": rack_y, "rackZ": rack_z, "xj": xj, "front": false, "corners": st}
	# the end stop: the rack's travel at full lock, either way, at ride
	var stop := 0.0
	for sg: float in [1.0, -1.0]:
		var yaw := []
		for i: int in L.front:
			var h: Vector3 = hubs[i]
			yaw.append(-Susp.ackermann(sg * max_steer, h.x, base, ackermann))
		stop = maxf(stop, absf(travel(L, PackedVector3Array([hubs[L.front[0]], hubs[L.front[1]]]), yaw, INF)))
	L.steer["stop"] = stop


## The rack's travel (m, + to the right) for the front hubs' positions and yaws (in L.front order), held at +-stop.
static func travel(L: Dictionary, pos: PackedVector3Array, yaw: Array, stop: float) -> float:
	var S: Dictionary = L.steer
	var sum := 0.0
	var k := 0
	for i: int in L.front:
		var c: Dictionary = S.corners[i]
		var o := outer(pos[k], float(yaw[k]), c.end)
		var j: Vector3 = c.joint
		var dy := o.y - j.y
		var dz := o.z - j.z
		var dx := sqrt(maxf(0.0, float(c.len) * float(c.len) - dy * dy - dz * dz))
		# the joint sits inboard of the outer end, dx across
		sum += o.x - float(c.side) * dx - j.x
		k += 1
	return clampf(sum / float(k), -stop, stop)


## The tie rod's outer end in the Lean frame: the hub's frame (turned by its steer) carries it.
static func outer(hub: Vector3, yaw: float, end: Vector3) -> Vector3:
	return hub + Basis(Vector3.UP, yaw) * end


## The steering arm cast on the knuckle (right side coordinates: inboard is -x; the knuckle's builder mirrors a left
## one): from the upright's foot back (or forward) to the tie rod end's eye, the eye round the end's stud.
static func steering_arm(g: Geo, c: Dictionary) -> void:
	var e: Vector3 = c.end
	var x := -absf(e.x)
	var zs := signf(e.z)
	g.set_paint(Color(0.30, 0.30, 0.31), Geo.CLS_DARK, 0.7)
	var root := Vector3(-0.012, e.y + 0.012, zs * 0.022)
	var tip := Vector3(x, e.y + 0.004, e.z - zs * 0.012)
	g.hexa([root + Vector3(-0.014, -0.016, 0), root + Vector3(0.014, -0.016, 0), root + Vector3(0.014, 0.022, 0), root + Vector3(-0.014, 0.022, 0),
		tip + Vector3(-0.011, -0.009, 0), tip + Vector3(0.011, -0.009, 0), tip + Vector3(0.011, 0.009, 0), tip + Vector3(-0.011, 0.009, 0)])
	# the eye over the tie rod end, the stud's nut on top
	g.tube(Vector3(x, e.y + 0.014, e.z), Vector3(x, e.y - 0.004, e.z), 0.016, 8)


## The rack housing (static, into the frame's mesh): the tube between the boots, its clamps, the pinion housing on the
## right and the column's stub up to the bulkhead.
static func housing(g: Geo, L: Dictionary) -> void:
	var S: Dictionary = L.steer
	var y: float = S.rackY
	var z: float = S.rackZ
	var stop: float = S.stop
	var xe := housing_end(L)
	g.set_paint(HOUSING, Geo.CLS_METAL, 0.7)
	g.tube(Vector3(-xe, y, z), Vector3(xe, y, z), HOUSING_R, 8, false)
	# the clamps and the pinion stay inside the boots' furthest slide (a boot's inner end comes to `reach` from the
	# middle); a short rack (the van's) has room for the pinion only, in the middle
	var reach := float(S.xj) - stop - 0.012 - boot_len(L)
	g.set_paint(Parts.FRAME, Geo.CLS_DARK, 0.75)
	if reach > 0.12:
		for s: float in [-1.0, 1.0]:
			var cx := s * minf(reach - 0.04, xe * 0.5)
			g.box(Vector3(cx - 0.03, y - HOUSING_R - 0.004, z - 0.035), Vector3(cx + 0.03, y + HOUSING_R + 0.012, z + 0.035))
	# the pinion on the right, its column up and toward the bulkhead (into the body's floor)
	g.set_paint(HOUSING, Geo.CLS_METAL, 0.7)
	var px := clampf(reach - 0.045, 0.0, xe * 0.62)
	var zb := -1.0 if bool(S.front) else 1.0
	g.tube(Vector3(px, y - 0.01, z), Vector3(px, y + 0.07, z + zb * 0.025), 0.034, 8)
	g.set_paint(Color(0.2, 0.2, 0.21), Geo.CLS_DARK, 0.6)
	g.tube(Vector3(px, y + 0.07, z + zb * 0.025), Vector3(px - 0.03, y + 0.26, z + zb * 0.16), 0.012, 6, false)


## Where the housing ends (each side, x): the gap and the rack's full travel in from the inner joint.
static func housing_end(L: Dictionary) -> float:
	return float(L.steer.xj) - GAP - float(L.steer.stop)


## The boots' length: from the inner joint in, over the housing's end at the rack's full travel either way.
static func boot_len(L: Dictionary) -> float:
	return float(L.steer.xj) + float(L.steer.stop) - housing_end(L)


## The rack's ends (posed by its travel only: origin at the rack's middle at ride, x across): a ribbed boot each side
## from the inner joint in over the housing's end (it slides along the housing with the travel).
static func rack_ends(L: Dictionary) -> Geo:
	var xj := float(L.steer.xj)
	var bl := boot_len(L)
	var g := Geo.new()
	g.set_paint(BOOT, Geo.CLS_DARK, 0.55)
	for s: float in [-1.0, 1.0]:
		var old := g.xf
		g.xf = old * Transform3D(Basis.IDENTITY if s > 0.0 else Basis(Vector3.UP, PI), Vector3(s * xj, 0, 0))
		# walked from the inner end (-x) to the joint, the outside to the left
		var prof := [Vector2(-0.012 - bl, 0.0), Vector2(-0.012 - bl, HOUSING_R + 0.004)]
		var n := maxi(4, int(round(bl / 0.028)))
		for k in n + 1:
			var u := float(k) / n
			var r := BOOT_R if k % 2 == 1 else BOOT_R - 0.007
			if k == n:
				r = INNER_R + 0.004
			prof.append(Vector2(-0.012 - bl * (1.0 - u) + (0.004 if k == 0 else 0.0), r))
		prof.append(Vector2(-0.006, INNER_R + 0.004))
		prof.append(Vector2(-0.006, 0.0))
		g.lathe(prof, 8, Vector3.ZERO, 60.0)
		g.xf = old
	return g


## A tie rod along +Y from the rack's inner joint (y 0) to the outer end (y len0): the rod, the adjusting sleeve and
## lock nut, the outer end's housing.
static func tie_rod(len0: float) -> Geo:
	var g := Geo.new()
	# the inner joint's housing on the rack's end (inside the boot)
	g.set_paint(Color(0.32, 0.32, 0.33), Geo.CLS_METAL, 0.7)
	g.tube(Vector3(0, -0.016, 0), Vector3(0, 0.02, 0), INNER_R, 8)
	g.set_paint(ROD, Geo.CLS_METAL, 0.75)
	g.tube(Vector3(0, 0.02, 0), Vector3(0, len0 - 0.07, 0), ROD_R, 6, false)
	# the lock nut, the outer end's body and its ball joint housing round the steering arm's stud
	g.set_paint(Color(0.22, 0.22, 0.23), Geo.CLS_DARK, 0.7)
	g.tube(Vector3(0, len0 - 0.085, 0), Vector3(0, len0 - 0.07, 0), ROD_R + 0.005, 6, false)
	g.tube(Vector3(0, len0 - 0.07, 0), Vector3(0, len0 - 0.015, 0), ROD_R + 0.003, 6, false)
	g.tube(Vector3(0, len0 - 0.022, 0), Vector3(0, len0 + 0.012, 0), OUTER_R, 8)
	return g
