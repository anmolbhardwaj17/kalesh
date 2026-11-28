## The code cabin of an imported pack whose file has no interior (P2-667; the L494 file, pack suv_rangeela, is a shell
## with no seats, dashboard or wheel, so the cabin was empty through the glass at 1 to 3 m and the cockpit view had
## nothing). pack_import.gd calls add() on every imported pack: one with no part `interior` gets the tub of
## body/parts/interior.gd (dashboard, wheel, pedals, five seats, floor, load cover, visors and mirror) and a door card
## on each door, sized to the body: the hips from the pack's seat mounts, the dashboard from the windscreen's foot to
## in front of the driver's knees and under the belt, the width inside the front doors' window frames, the load cover
## under the rear glass, the cards from the floor to the belt. The parts' class is 4 (interior), their mounts fixed (the
## cards `in` their doors), no hull; the pack's seat, steering wheel and eye mounts become the tub's, so the cockpit view
## sits at the seated figure's eye. Built in a frame centred on the body's length (interior.gd's frame: its tunnel and
## console are placed in it). P2-680: with the full cockpit detail (spec `cabin_detail`) and the roof lining, the part
## `interior_roof` (body/parts/cabin_roof.gd) under the pack's roof part, the visors hung under it. No class_name: loaded
## by path.
extends RefCounted

const BodyPack := preload("res://vehicles/platform/body_pack.gd")
const Geo := preload("res://vehicles/platform/pack_geo.gd")
const Interior := preload("res://vehicles/platform/body/parts/interior.gd")
const Sweep := preload("res://vehicles/platform/body/parts/sweep.gd")
const Roof := preload("res://vehicles/platform/body/parts/cabin_roof.gd")

const DOORS := ["door_fl", "door_fr", "door_rl", "door_rr"]
## The tub's damage block (as mule_suv.gd DAMAGE "interior": it never breaks off).
const DAMAGE := {"dent_m": 0.0, "breaks": "none", "hold_n": 9000.0, "mass_kg": 40.0}
const CARD_DAMAGE := {"dent_m": 0.0, "breaks": "none", "hold_n": 9000.0, "mass_kg": 2.0}
## Hip to floor, hip to the cushion's top, and how far ahead of the hip the wheel, the dashboard's rear face and the
## pedals stand (m; the test saloon's proportions, which seat_pose.gd puts both hands on the wheel with).
const HIP_FLOOR := 0.3
const HIP_CUSHION := 0.08
const WHEEL_AHEAD := 0.32
const DASH_AHEAD := 0.58
const PEDAL_AHEAD := 0.8
const WHEEL_R := 0.19
## The rim's points round the wheel (P2-693: 24 read as a polygon at the cockpit view's 0.5 m; 32 with the smooth
## section keep the cabin under its 3,500 triangles).
const RIM_SIDES := 32
const WHEEL_TILT := 24.0


## Adds the cabin when the pack has none. Answers the ids added ([] when it had one or lacks what to size it from).
static func add(pack: Dictionary) -> Array[String]:
	var out: Array[String] = []
	var parts: Dictionary = pack.parts
	var mounts: Dictionary = pack.get("mounts", {})
	if parts.has("interior") or not (mounts.get("seat_driver") is Dictionary) or not parts.has("glass_screen"):
		return out
	var spec := spec_of(pack)
	if spec.is_empty():
		return out
	var cz := float(spec.cz)
	var order: Array = pack.order
	# the roof lining under the pack's roof (P2-680); the visors hang under it, one before each front seat
	var sc := lining_scan(pack, spec)
	if not sc.is_empty():
		var V: Dictionary = spec.visors
		var sx := absf(float(spec.seats.front_x)) - 0.05
		V["x"] = sx
		V["y"] = minf(Roof.y_at(sc, sx, float(V.z) + cz), Roof.y_at(sc, -sx, float(V.z) + cz)) - 0.022
		V["col"] = Roof.COL_LINING
	var r := Interior.build(spec, order.size() + 1, Vector3(0.0, 0.0, cz))
	_add(pack, "interior", r.levels, {"kind": "fixed"}, DAMAGE)
	out.append("interior")
	for k: String in r.mounts:
		mounts[k] = r.mounts[k]
	if not sc.is_empty():
		var door_z := {}
		for d: String in DOORS:
			if parts.has(d):
				var ab := BodyPack.part_aabb(parts[d])
				door_z[d] = [ab.position.z, ab.end.z]
		var sd: Vector3 = mounts.seat_driver.pos
		var dome := (float(spec.seats.front_z) + float(spec.seats.rear_z)) * 0.5 + cz + 0.15
		_add(pack, "interior_roof", Roof.levels(sc, order.size() + 1, 1.0 if sd.x >= 0.0 else -1.0, door_z, dome), {"kind": "fixed"}, DAMAGE)
		out.append("interior_roof")
	var cd: Dictionary = spec.door_cards
	var ylo := float(cd.y[0])
	var yhi := float(cd.y[1])
	for d: String in DOORS:
		if not parts.has(d):
			continue
		var side := -1.0 if d.ends_with("l") else 1.0
		var ab := BodyPack.part_aabb(parts[d])
		# a door that is only its window frame (the L494's rear doors: their lower skin is in the quarter) takes its card
		# under its own lowest point, at the belt
		var top := clampf(yhi, ab.position.y + 0.02, ab.end.y - 0.02)
		var a := Sweep.side_point(parts[d], ab.position.z + 0.06, top, side)
		var b := Sweep.side_point(parts[d], ab.end.z - 0.06, top, side)
		if a.is_empty() or b.is_empty():
			continue
		var xa := minf(absf((a.pos as Vector3).x), absf((b.pos as Vector3).x)) - float(cd.in_m)
		var ym := (ylo + yhi) * 0.5
		var pa := Vector3(xa * side, ym, (a.pos as Vector3).z)
		var pb := Vector3(xa * side, ym, (b.pos as Vector3).z)
		var cidx := order.size() + 1
		var levels := []
		for lv in 4:
			var g := Geo.new()
			g.set_part(cidx, 0.0, 0)
			Interior.card(g, pa, pb, ylo, yhi, side, lv)
			levels.append(g.arrays())
		_add(pack, "interior_" + d, levels, {"kind": "in", "parent": d}, CARD_DAMAGE)
		out.append("interior_" + d)
	return out


## interior.gd's spec for a pack, in the frame centred on the body's length (key `cz`: that centre's pack z), or {}.
static func spec_of(pack: Dictionary) -> Dictionary:
	var parts: Dictionary = pack.parts
	var mounts: Dictionary = pack.mounts
	var sd: Vector3 = mounts.seat_driver.pos
	var sr: Vector3 = (mounts.get("seat_rear_r", {}) as Dictionary).get("pos", sd + Vector3(0.0, 0.0, 0.9))
	var lo := INF
	var hi := -INF
	for id: String in pack.order:
		var ab := BodyPack.part_aabb(parts[id])
		if ab.size == Vector3.ZERO:
			continue
		lo = minf(lo, ab.position.z)
		hi = maxf(hi, ab.end.z)
	if not is_finite(lo) or not is_finite(hi):
		return {}
	var cz := (lo + hi) * 0.5
	var belt := float(pack.get("belt_y", sd.y + 0.5))
	var scr := BodyPack.part_aabb(parts.glass_screen)
	# inside the front doors' window frames (where the cabin is narrowest, at the belt)
	var wi := 0.7
	if parts.has("door_fl") and parts.has("door_fr"):
		wi = minf(absf(BodyPack.part_aabb(parts.door_fl).end.x), absf(BodyPack.part_aabb(parts.door_fr).position.x))
	wi = clampf(wi, 0.55, 0.8)
	var hy := sd.y
	var fz := sd.z - cz
	var rz := sr.z - cz
	var floor_y := hy - HIP_FLOOR
	# the dashboard: from under the windscreen's foot to DASH_AHEAD in front of the hip, its top under the belt and the
	# windscreen's foot
	var dz0 := scr.position.z + 0.04 - cz
	var dz1 := maxf(fz - DASH_AHEAD, dz0 + 0.25)
	var dy1 := minf(hy + 0.38, minf(belt - 0.07, scr.position.y - 0.05))
	var dy0 := minf(hy + 0.03, dy1 - 0.2)
	# the load cover (an SUV's parcel shelf) behind the reclined rear backrest, under the rear glass
	var back_z := hi - 0.12
	if parts.has("glass_rear"):
		back_z = BodyPack.part_aabb(parts.glass_rear).end.z - 0.12
	var shelf_z0 := rz + 0.55
	var shelf_z1 := maxf(back_z - cz, shelf_z0 + 0.2)
	return {
		"cz": cz,
		"seats": {"front_z": fz, "front_x": sd.x, "rear_z": rz, "rear_x": absf(sr.x), "hip_y": hy,
			"cushion_top_y": hy - HIP_CUSHION, "back_deg": 21.0},
		"floor": {"y": floor_y, "x": wi, "z": [dz0, rz + 0.45]},
		"dash": {"z": [dz0, dz1], "y": [dy0, dy1], "x": wi},
		"wheel": {"x": sd.x, "y": dy1, "z": fz - WHEEL_AHEAD, "r": WHEEL_R, "tilt_deg": WHEEL_TILT, "sides": RIM_SIDES},
		"pedal_z": fz - PEDAL_AHEAD,
		"shelf": {"z": [shelf_z0, shelf_z1], "y": belt - 0.1, "x": wi - 0.04},
		"visors": {"y": scr.end.y - 0.035, "z": scr.end.z + 0.06 - cz},
		"door_cards": {"in_m": 0.07, "y": [floor_y + 0.08, belt - 0.03]},
		# the cockpit view's detail (P2-680: stitches, dial rings and ticks, vanes, knobs, stalks, visor fittings)
		"cabin_detail": true,
	}


## The roof lining's scan (cabin_roof.gd): out to the front doors' window frames, from the windscreen's top edge to the
## tailgate's (or the rear glass's) front, over the belt. {} when the pack has no roof part.
static func lining_scan(pack: Dictionary, spec: Dictionary) -> Dictionary:
	var parts: Dictionary = pack.parts
	var scr := BodyPack.part_aabb(parts.glass_screen)
	var back := INF
	for id: String in ["tailgate", "glass_rear"]:
		if parts.has(id):
			back = minf(back, BodyPack.part_aabb(parts[id]).position.z)
	if not is_finite(back):
		back = float(spec.cz) + float((spec.shelf.z as Array)[1])
	var xh := float(spec.floor.x) + 0.02
	var belt := float(pack.get("belt_y", float(spec.seats.hip_y) + 0.5))
	# never under the front door glass's top edge (at the A pillars the roof's skin runs down past the side windows)
	var gt := -INF
	for id: String in ["glass_door_fl", "glass_door_fr"]:
		if parts.has(id):
			gt = maxf(gt, BodyPack.part_aabb(parts[id]).end.y - 0.02)
	return Roof.scan(pack, xh, [scr.end.z + 0.02, back - 0.02], belt + 0.15, gt)


static func _add(pack: Dictionary, id: String, levels: Array, mount: Dictionary, damage: Dictionary) -> void:
	var order: Array = pack.order
	(pack.parts as Dictionary)[id] = {"idx": order.size() + 1, "glass": false, "levels": levels, "mount": mount, "hull": "",
		"kind": "interior", "damage": damage.duplicate(), "budget": 3500}
	order.append(id)
