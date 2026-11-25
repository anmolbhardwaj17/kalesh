## The body pack `test_saloon` (P2-332, harness/design/VEHICLE_PLATFORM.md sections 6 to 8): the test saloon's lofted
## skin (body/loft.gd) cut into panels by the panel cutter (body/panels.gd): bumpers, bonnet, wings, doors, sills,
## quarters, roof (with the pillars), boot, glass set in its openings, arch liners. The lamps are stand-ins (a lens box
## in each lamp pocket of the end faces) until the part builders (P2-333) put real lamp units there; the grille pocket
## stays empty. Mounts (section 7) from the layout, plus two camera hints for the car bay's close views
## (view_bay_gap_door, view_bay_wheel_fl: {pos, at, fov}). Two convex hulls from the parts' vertices under and over
## the belt; a far proxy (level 2 of every part, part id 0).
## ctx (assembler.gd): frontAxleZ, tyreR, archUpF, archUpR. Pack space: x right, y up from the ground at ride, z
## back, the origin under the front axle; the loft frame (origin at mid wheelbase) moves back half the wheelbase.
## No class_name: loaded by path (body_pack.gd load_id).
extends RefCounted

const Panels := preload("res://vehicles/platform/body/panels.gd")
const BodyNeeds := preload("res://vehicles/platform/body_needs.gd")
const BodyPack := preload("res://vehicles/platform/body_pack.gd")
const Geo := preload("res://vehicles/platform/pack_geo.gd")
const Mule := preload("res://vehicles/platform/packs/mule_suv.gd")

const BODY := "res://data/vehicles/platform/bodies/test_saloon.json"
const HEAD := 5
const TAIL := 6
const COL_HEAD := Color(0.86, 0.88, 0.9)
const COL_TAIL := Color(0.62, 0.05, 0.04)
## A lens sits this far back in its pocket and this far clear of the pocket's walls.
const LENS_BACK := 0.005
const LENS_CLEAR := 0.002
## The belt height the two hulls split at (a little overlap each way).
const BELT_Y := 0.9


static func build(ctx: Dictionary) -> Dictionary:
	var body: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(BODY))
	var n: Dictionary = BodyNeeds.read(body.needs).needs
	var wb := float(n.wheelbase_m)
	var off := Vector3(0.0, 0.0, wb * 0.5)
	var r := Panels.build(body, ctx, off)
	if not r.ok:
		push_warning("test_saloon panels: %s" % [r.errors])
	var parts: Dictionary = {}
	for id: String in r.order:
		parts[id] = (r.parts[id] as Dictionary).duplicate()
	var order: Array = (r.order as Array).duplicate()
	for id: String in parts:
		var p: Dictionary = parts[id]
		p.hull = "" if id.begins_with("arch_liner") else ("upper" if id == "roof" or id.begins_with("glass") else "lower")
	var prof: Dictionary = r.prof
	var F := float(prof.zf) + off.z
	var Rz := float(prof.zr) + off.z
	_lamps(parts, order, body.panels.recesses, F, Rz)
	var mounts := _mounts(r, n, F, Rz, parts, wb)
	return {"id": "test_saloon", "source": {"kind": "code", "licence": "", "credit": ""}, "needs": n, "parts": parts,
		"order": order, "mounts": mounts, "hulls": _hulls(parts), "paint_ref": 0.4479,
		"far": _far(parts, order), "panels": {"errors": r.errors, "ms": r.ms, "grids": r.grids}}


## The stand-in lamps: a lens box in each lamp pocket (head lamps: outer half low beam, inner half high beam; tail
## lamps: upper two thirds tail and brake, lower third reverse), four levels; at the far levels (no pockets) proud of
## the face by a layer step.
static func _lamps(parts: Dictionary, order: Array, recesses: Array, F: float, Rz: float) -> void:
	for rc: Dictionary in recesses:
		var id := str(rc.id)
		if not id.begins_with("lamp_"):
			continue
		var nose := str(rc.end) == "nose"
		for side in 2:
			var sx := 1.0 if side == 0 else -1.0
			var pid := "%s_%s" % [id, "r" if side == 0 else "l"]
			var x0 := float(rc.x[0]) * sx
			var x1 := float(rc.x[1]) * sx
			var lo := Vector3(minf(x0, x1) + LENS_CLEAR, float(rc.y[0]) + LENS_CLEAR, 0.0)
			var hi := Vector3(maxf(x0, x1) - LENS_CLEAR, float(rc.y[1]) - LENS_CLEAR, 0.0)
			var idx := order.size() + 1
			var levels := []
			for lv in 4:
				var g := Geo.new()
				var z_out := (F + LENS_BACK if nose else Rz - LENS_BACK) if lv == 0 else (F - 0.006 if nose else Rz + 0.006)
				var z_in := F + 0.03 if nose else Rz - 0.03
				var za := minf(z_out, z_in)
				var zb := maxf(z_out, z_in)
				if nose:
					var mid := lerpf(lo.x, hi.x, 0.5)
					var outer_lo := mid if sx > 0.0 else lo.x
					var outer_hi := hi.x if sx > 0.0 else mid
					var inner_lo := lo.x if sx > 0.0 else mid
					var inner_hi := mid if sx > 0.0 else hi.x
					_lens(g, idx, Vector3(outer_lo, lo.y, za), Vector3(outer_hi, hi.y, zb), HEAD, COL_HEAD, 1, lv)
					_lens(g, idx, Vector3(inner_lo, lo.y, za), Vector3(inner_hi, hi.y, zb), HEAD, COL_HEAD, 2, lv)
				else:
					var ys := lerpf(lo.y, hi.y, 0.34)
					_lens(g, idx, Vector3(lo.x, ys, za), Vector3(hi.x, hi.y, zb), TAIL, COL_TAIL, 3, lv)
					_lens(g, idx, Vector3(lo.x, lo.y, za), Vector3(hi.x, ys, zb), HEAD, COL_HEAD, 4, lv)
				levels.append(g.arrays())
			var dm: Array = Mule.DAMAGE.lamp
			parts[pid] = {"idx": idx, "glass": false, "levels": levels, "mount": {"kind": "in", "parent": "bumper_f" if nose else "bumper_r"},
				"hull": "", "kind": "lamp", "damage": {"dent_m": float(dm[0]), "breaks": str(dm[1]), "hold_n": float(dm[2]), "mass_kg": float(dm[3])},
				"standin": "P2-333 lamp units"}
			order.append(pid)


static func _lens(g: Geo, idx: int, lo: Vector3, hi: Vector3, cls: int, col: Color, role: int, lv: int) -> void:
	g.set_paint(col, cls, 1.0)
	g.set_part(idx, 0.0, role)
	if lv == 0:
		g.cbox(lo, hi, 0.003, 0.08)
	else:
		g.box(lo, hi)


static func _mounts(r: Dictionary, n: Dictionary, F: float, Rz: float, parts: Dictionary, wb: float) -> Dictionary:
	var tf := float(n.track_front_m) * 0.5
	var trr := float(n.track_rear_m) * 0.5
	var A: Array = r.arches
	var yf := float((A[0] as Dictionary).y)
	var yr := float((A[1] as Dictionary).y)
	var ex: Array = n.get("exhaust_exit_m", [])
	var exit := Vector3(float(ex[0]), float(ex[1]), Rz + float(ex[2])) if ex.size() == 3 else Vector3(0.5, 0.2, Rz)
	var mid := wb * 0.5
	var m := {
		"arch_fl": {"pos": Vector3(-tf, yf, 0.0)}, "arch_fr": {"pos": Vector3(tf, yf, 0.0)},
		"arch_rl": {"pos": Vector3(-trr, yr, wb)}, "arch_rr": {"pos": Vector3(trr, yr, wb)},
		"frame_f": {"pos": Vector3(0.0, 0.32, 0.3)}, "frame_r": {"pos": Vector3(0.0, 0.32, wb - 0.3)},
		"seat_driver": {"pos": Vector3(0.38, 0.5, mid + 0.02), "dir": Vector3.FORWARD}, "seat_front": {"pos": Vector3(-0.38, 0.5, mid + 0.02), "dir": Vector3.FORWARD},
		"seat_rear_l": {"pos": Vector3(-0.42, 0.52, mid + 0.85), "dir": Vector3.FORWARD}, "seat_rear_c": {"pos": Vector3(0.0, 0.52, mid + 0.85), "dir": Vector3.FORWARD},
		"seat_rear_r": {"pos": Vector3(0.42, 0.52, mid + 0.85), "dir": Vector3.FORWARD},
		"steering_wheel": {"pos": Vector3(0.38, 0.95, mid - 0.42), "dir": Vector3.BACK}, "eye_driver": {"pos": Vector3(0.38, 1.17, mid - 0.02), "dir": Vector3.FORWARD},
		"lamp_head_l": {"pos": Vector3(-0.25, 0.66, F), "dir": Vector3.FORWARD, "colour": Color(1.0, 0.95, 0.85)},
		"lamp_head_r": {"pos": Vector3(0.25, 0.66, F), "dir": Vector3.FORWARD, "colour": Color(1.0, 0.95, 0.85)},
		"lamp_tail_l": {"pos": Vector3(-0.31, 0.75, Rz), "dir": Vector3.BACK, "colour": Color(1.0, 0.08, 0.04)},
		"lamp_tail_r": {"pos": Vector3(0.31, 0.75, Rz), "dir": Vector3.BACK, "colour": Color(1.0, 0.08, 0.04)},
		"plate_f": {"pos": Vector3(0.0, 0.5, F - 0.01), "dir": Vector3.FORWARD}, "plate_r": {"pos": Vector3(0.0, 0.58, Rz + 0.01), "dir": Vector3.BACK},
		"exhaust": {"pos": exit, "dir": Vector3.BACK}, "fuel_filler": {"pos": Vector3(-0.86, 0.82, wb + 0.42), "dir": Vector3.LEFT},
		"tow_f": {"pos": Vector3(0.0, 0.32, F - 0.01)}, "tow_r": {"pos": Vector3(0.0, 0.34, Rz + 0.01)},
		"roof_rack": {"pos": Vector3(0.0, 1.5, mid + 0.25)}, "bull_bar": {"pos": Vector3(0.0, 0.55, F - 0.04)},
		"camera": {"pos": Vector3(0.0, 1.4, mid), "dir": Vector3.FORWARD},
	}
	for d: String in ["door_fl", "door_fr", "door_rl", "door_rr"]:
		var ab := BodyPack.part_aabb(parts[d])
		var x := ab.position.x if d.ends_with("l") else ab.end.x
		m["handle_" + d] = {"pos": Vector3(x, 0.8, ab.end.z - 0.16), "dir": Vector3.LEFT if d.ends_with("l") else Vector3.RIGHT}
	# camera hints for the car bay's close views: 1 m off the left side's door shut line, and 1.4 m off the front left arch
	var dl := BodyPack.part_aabb(parts["door_rl"])
	var shut := Vector3(dl.position.x, 0.6, dl.position.z)
	m["view_bay_gap_door"] = {"pos": shut + Vector3(-0.97, 0.22, 0.12), "at": shut, "fov": 40.0}
	var arch: Vector3 = m.arch_fl.pos
	m["view_bay_wheel_fl"] = {"pos": arch + Vector3(-1.35, 0.25, 0.55), "at": arch + Vector3(-0.1, 0.03, 0.0), "fov": 50.0}
	return m


## The two convex hulls: the body under the belt and the glasshouse over it (liners and lamps left out).
static func _hulls(parts: Dictionary) -> Array:
	var lower := PackedVector3Array()
	var upper := PackedVector3Array()
	for id: String in parts:
		if str(parts[id].hull) == "":
			continue
		for q: Vector3 in (parts[id].levels[0] as Dictionary).verts:
			if q.y <= BELT_Y + 0.03:
				lower.append(q)
			if q.y >= BELT_Y - 0.03:
				upper.append(q)
	return [Mule._reduce(lower), Mule._reduce(upper)]


## The far proxy: every part's last level merged, part id 0 (never masked), no dents.
static func _far(parts: Dictionary, order: Array) -> Dictionary:
	var out := {"verts": PackedVector3Array(), "norms": PackedVector3Array(), "cols": PackedColorArray(), "uv2s": PackedVector2Array(), "custom": PackedByteArray(), "idx": PackedInt32Array()}
	for id: String in order:
		if id.begins_with("arch_liner"):
			continue
		var levels: Array = parts[id].levels
		var l: Dictionary = levels[levels.size() - 1]
		var base: int = (out.verts as PackedVector3Array).size()
		(out.verts as PackedVector3Array).append_array(l.verts)
		(out.norms as PackedVector3Array).append_array(l.norms)
		(out.cols as PackedColorArray).append_array(l.cols)
		(out.uv2s as PackedVector2Array).append_array(l.uv2s)
		var cu: PackedByteArray = l.custom
		for i in cu.size() / 4:
			(out.custom as PackedByteArray).append_array([0, 0, cu[i * 4 + 2], cu[i * 4 + 3]])
		for i: int in l.idx:
			(out.idx as PackedInt32Array).append(base + i)
	return out
