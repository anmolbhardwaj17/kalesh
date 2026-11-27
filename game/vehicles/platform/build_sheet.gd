## The build sheet's mod hooks (P2-343, harness/design/VEHICLE_PLATFORM.md section 12): what a player may change on a
## platform car, as data only (no shop and no screen: GAME.md keeps customising LATER, DEFERRED.md has the row). A car
## file's `build` block (game/data/vehicles/platform/cars/<id>.json) holds it; a preset names its `base` car and its
## own build. The chassis fit (chassis_fit.gd) reads it after the body; the assembler (assembler.gd) and the rig
## (rig/rig.gd) draw it; the engine note (engine_audio.gd) plays it.
## The sheet: paint {main, second (a colour, "" keeps the car's own), finish (solid, metallic, matt), glass_tint (0 to
## 1, -1 keeps the body's)}; rims {design (stock: the body's own wheel; alloy_6, steel_8: the platform's code wheel),
## colour, size_in (0: the car's own)}; tyres {profile, width_mm (0: the car's own)}; parts {slot: variant} (a body's
## `mods.variants`); ride_height_mm (-60 to 60); springs (soft, stock, firm); engine_stage (0 to 3: torque times 1.0,
## 1.12, 1.25, 1.4, a louder exhaust, more wear); exhaust {tip}; plate (the number plate's text).
## - read(raw): the sheet with every field (defaults filled, numbers typed); `validate(sheet, ctx)` its refusals, each
##   named `sheet_<what>:<detail>`; ctx is the body's `mods` block plus its arch (ctx_of).
## - effects(sheet, ctx): what the fit applies (ride lift, spring and torque factors, exhaust dB, tyre, parts' mass).
## - to_json / from_json and to_save / from_save: the round trips (the save dictionary is short keys, plain values).
## Pure logic, unit tested (game/tests/test_build_sheet.gd). No class_name: loaded by path.
extends RefCounted

const FINISHES := ["solid", "metallic", "matt"]
const SPRINGS := {"soft": 0.88, "stock": 1.0, "firm": 1.15}
const STAGE_TORQUE := [1.0, 1.12, 1.25, 1.4]
## The exhaust over stock per stage (dB) and the engine's wear rate (section 12: louder, more wear).
const STAGE_DB := [0.0, 2.0, 3.5, 5.0]
const STAGE_WEAR := [1.0, 1.15, 1.35, 1.6]
const RIDE_MM := 60
## `stock` is the body's own wheel (an imported body's file wheel); the others the platform's code wheel (rig_wheel.gd).
const RIMS := ["stock", "alloy_6", "steel_8"]
## Exhaust tips: the tip's diameter over the chassis's.
const TIPS := {"stock": 1.0, "wide": 1.35, "slash": 1.15}
const RIM_IN := [14, 22]
const PROFILE := [30, 85]
const WIDTH_MM := [165, 325]
const PLATE_MAX := 14
## The tyre keeps this much room under the arch at rest (the fit's ARCH_SPARE_M: less and no bump travel is left).
const ARCH_SPARE_M := 0.025
const SAVE_V := 1


static func defaults() -> Dictionary:
	return {
		"paint": {"main": "", "second": "", "finish": "solid", "glass_tint": -1.0},
		"rims": {"design": "stock", "colour": "", "size_in": 0},
		"tyres": {"profile": 0, "width_mm": 0},
		"parts": {},
		"ride_height_mm": 0, "springs": "stock", "engine_stage": 0,
		"exhaust": {"tip": "stock"}, "plate": "",
	}


## The sheet with every field: missing fields from defaults(), numbers typed (JSON gives floats), unknown keys kept so
## validate() can name them.
static func read(raw: Variant) -> Dictionary:
	var s := defaults()
	if not (raw is Dictionary):
		return s
	for k: String in raw:
		var v: Variant = raw[k]
		if s.get(k) is Dictionary and v is Dictionary:
			var d: Dictionary = (s[k] as Dictionary).duplicate()
			for kk: String in v:
				d[kk] = v[kk]
			s[k] = d
		else:
			s[k] = v
	for p: Array in [["rims", "size_in"], ["tyres", "profile"], ["tyres", "width_mm"]]:
		if _num(s[p[0]].get(p[1])):
			s[p[0]][p[1]] = int(roundf(float(s[p[0]][p[1]])))
	for k: String in ["ride_height_mm", "engine_stage"]:
		if _num(s[k]) and is_equal_approx(float(s[k]), roundf(float(s[k]))):
			s[k] = int(s[k])
	if _num(s.paint.get("glass_tint")):
		s.paint.glass_tint = float(s.paint.glass_tint)
	var parts := {}
	if s.parts is Dictionary:
		for slot: String in s.parts:
			parts[slot] = str(s.parts[slot])
		s.parts = parts
	return s


## The body's context of a sheet: its `mods` block (tyre "255/60 R18", rim "18 x 7.5", variants {slot: {variant: {kg,
## part, at}}}) and its arch, ride and tyre numbers from the needs (body_needs.gd read).
static func ctx_of(needs: Dictionary) -> Dictionary:
	var mods: Dictionary = needs.get("mods", {}) if needs.get("mods") is Dictionary else {}
	var tyre := parse_tyre(str(mods.get("tyre", "")))
	return {"variants": mods.get("variants", {}), "tyre": tyre, "arch_radius_m": float(needs.get("arch_radius_m", NAN)),
		"arch_centre_up_m": float(needs.get("arch_centre_up_m", 0.0)) if not is_nan(float(needs.get("arch_centre_up_m", NAN))) else 0.0,
		"tyre_radius_m": float(needs.get("tyre_radius_m", NAN))}


## A tyre size "255/60 R18" as {width_mm, profile, rim_in}; {} when it does not read.
static func parse_tyre(s: String) -> Dictionary:
	var m := RegEx.create_from_string("^\\s*(\\d+)\\s*/\\s*(\\d+)\\s*R\\s*(\\d+)\\s*$").search(s.to_upper())
	if m == null:
		return {}
	return {"width_mm": int(m.get_string(1)), "profile": int(m.get_string(2)), "rim_in": int(m.get_string(3))}


## A tyre's radius (m) from its size.
static func tyre_radius(width_mm: int, profile: int, rim_in: int) -> float:
	return float(rim_in) * 0.0254 * 0.5 + float(width_mm) * 0.001 * float(profile) * 0.01


## The refusals of a sheet, [] when it builds. Each is `sheet_<what>:<detail>`.
static func validate(sheet: Dictionary, ctx: Dictionary = {}) -> Array[String]:
	var e: Array[String] = []
	for k: String in sheet:
		if not defaults().has(k):
			e.append("sheet_unknown_field:%s" % k)
	var pa: Variant = sheet.get("paint")
	if not (pa is Dictionary):
		e.append("sheet_paint_not_colour:paint")
	else:
		for k: String in ["main", "second"]:
			if str(pa.get(k, "")) != "" and not is_colour(pa.get(k)):
				e.append("sheet_paint_not_colour:%s=%s" % [k, pa.get(k)])
		if not (str(pa.get("finish", "")) in FINISHES):
			e.append("sheet_finish_unknown:%s" % pa.get("finish"))
		var gt: Variant = pa.get("glass_tint", -1.0)
		if not _num(gt) or (float(gt) != -1.0 and (float(gt) < 0.0 or float(gt) > 1.0)):
			e.append("sheet_glass_tint_out_of_range:%s" % gt)
	var ri: Variant = sheet.get("rims")
	var tyre := _tyre_of(sheet, ctx)
	if not (ri is Dictionary):
		e.append("sheet_rim_unknown:rims")
	else:
		if not (str(ri.get("design", "")) in RIMS):
			e.append("sheet_rim_unknown:%s" % ri.get("design"))
		if str(ri.get("colour", "")) != "" and not is_colour(ri.get("colour")):
			e.append("sheet_paint_not_colour:rims.colour=%s" % ri.get("colour"))
		if str(ri.get("design", "")) == "stock" and int(ri.get("size_in", 0)) != 0 and not tyre.is_empty() and int(ri.size_in) != int((ctx.get("tyre", {}) as Dictionary).get("rim_in", 0)):
			e.append("sheet_rim_size_not_stock:%s (the body's own wheel is one size)" % ri.size_in)
	if not tyre.is_empty():
		if tyre.rim_in < RIM_IN[0] or tyre.rim_in > RIM_IN[1]:
			e.append("sheet_rim_size_out_of_range:%d in" % tyre.rim_in)
		if tyre.profile < PROFILE[0] or tyre.profile > PROFILE[1] or tyre.width_mm < WIDTH_MM[0] or tyre.width_mm > WIDTH_MM[1]:
			e.append("sheet_tyre_out_of_range:%d/%d R%d" % [tyre.width_mm, tyre.profile, tyre.rim_in])
	var parts: Variant = sheet.get("parts")
	var variants: Dictionary = ctx.get("variants", {}) if ctx.get("variants") is Dictionary else {}
	if not (parts is Dictionary):
		e.append("sheet_part_variant_unknown:parts")
	else:
		for slot: String in parts:
			var vs: Variant = variants.get(slot)
			if not (vs is Dictionary):
				e.append("sheet_part_slot_unknown:%s" % slot)
			elif not (vs as Dictionary).has(str(parts[slot])) and str(parts[slot]) != "stock":
				e.append("sheet_part_variant_unknown:%s=%s (the body has %s)" % [slot, parts[slot], ", ".join((vs as Dictionary).keys())])
	var rh: Variant = sheet.get("ride_height_mm")
	if not _num(rh) or absf(float(rh)) > RIDE_MM:
		e.append("sheet_ride_height_out_of_range:%s mm (-%d to %d)" % [rh, RIDE_MM, RIDE_MM])
	if not (str(sheet.get("springs", "")) in SPRINGS):
		e.append("sheet_springs_unknown:%s" % sheet.get("springs"))
	var st: Variant = sheet.get("engine_stage")
	if not _num(st) or float(st) != roundf(float(st)) or int(st) < 0 or int(st) >= STAGE_TORQUE.size():
		e.append("sheet_engine_stage_out_of_range:%s (0 to %d)" % [st, STAGE_TORQUE.size() - 1])
	var ex: Variant = sheet.get("exhaust")
	if not (ex is Dictionary) or not TIPS.has(str(ex.get("tip", ""))):
		e.append("sheet_exhaust_tip_unknown:%s" % (ex.get("tip") if ex is Dictionary else ex))
	var pl := str(sheet.get("plate", ""))
	if pl.length() > PLATE_MAX or not RegEx.create_from_string("^[A-Z0-9 ]*$").search(pl):
		e.append("sheet_plate_bad:%s (up to %d of A to Z, 0 to 9 and spaces)" % [pl, PLATE_MAX])
	# the tyre in the arch at rest: the body's arch moves with the ride height, the tyre's radius with its size
	if not tyre.is_empty() and _num(rh) and not is_nan(float(ctx.get("arch_radius_m", NAN))):
		var r := tyre_r(sheet, ctx)
		var up := float(ctx.get("arch_centre_up_m", 0.0)) + float(rh) * 0.001
		var spare := float(ctx.arch_radius_m) - (r - up)
		if spare <= ARCH_SPARE_M:
			e.append("sheet_tyre_too_big_for_arch:%d/%d R%d at %+d mm (radius %.3f m leaves %.3f m under the arch, %.3f needed)" % [
				tyre.width_mm, tyre.profile, tyre.rim_in, int(rh), r, spare, ARCH_SPARE_M])
	return e


## The tyre a sheet runs: its own size where set, else the body's ({} when the body states none).
static func _tyre_of(sheet: Dictionary, ctx: Dictionary) -> Dictionary:
	var base: Dictionary = ctx.get("tyre", {})
	var ri: Dictionary = sheet.get("rims", {}) if sheet.get("rims") is Dictionary else {}
	var ty: Dictionary = sheet.get("tyres", {}) if sheet.get("tyres") is Dictionary else {}
	if base.is_empty():
		return {}
	var out := base.duplicate()
	if _num(ri.get("size_in")) and int(ri.size_in) > 0:
		out.rim_in = int(ri.size_in)
	if _num(ty.get("profile")) and int(ty.profile) > 0:
		out.profile = int(ty.profile)
	if _num(ty.get("width_mm")) and int(ty.width_mm) > 0:
		out.width_mm = int(ty.width_mm)
	return out


## The tyre radius a sheet gives (m): the body's measured radius moved by the size change (a stock sheet keeps the
## measured radius to the millimetre).
static func tyre_r(sheet: Dictionary, ctx: Dictionary) -> float:
	var base: Dictionary = ctx.get("tyre", {})
	var r0 := float(ctx.get("tyre_radius_m", NAN))
	var t := _tyre_of(sheet, ctx)
	if base.is_empty():
		return r0
	var d := tyre_radius(t.width_mm, t.profile, t.rim_in) - tyre_radius(base.width_mm, base.profile, base.rim_in)
	return (tyre_radius(base.width_mm, base.profile, base.rim_in) if is_nan(r0) else r0) + d


## What the fit applies: {ride_m, spring_x, torque_x, exhaust_db, wear_x, tip_x, tyre {width_mm, profile, rim_in,
## radius_m, width_m} ({} keeps the body's), parts [{slot, variant, kg, part, at}], parts_kg}.
static func effects(sheet: Dictionary, ctx: Dictionary) -> Dictionary:
	var st := clampi(int(sheet.get("engine_stage", 0)), 0, STAGE_TORQUE.size() - 1)
	var out := {"ride_m": float(sheet.get("ride_height_mm", 0)) * 0.001, "spring_x": float(SPRINGS.get(str(sheet.get("springs", "stock")), 1.0)),
		"torque_x": STAGE_TORQUE[st], "exhaust_db": STAGE_DB[st], "wear_x": STAGE_WEAR[st], "stage": st,
		"tip_x": float(TIPS.get(str((sheet.get("exhaust", {}) as Dictionary).get("tip", "stock")), 1.0))}
	var t := _tyre_of(sheet, ctx)
	var base: Dictionary = ctx.get("tyre", {})
	if not t.is_empty() and t != base:
		out["tyre"] = {"width_mm": t.width_mm, "profile": t.profile, "rim_in": t.rim_in, "radius_m": snappedf(tyre_r(sheet, ctx), 0.0001), "width_m": t.width_mm * 0.001}
	else:
		out["tyre"] = {}
	var list := []
	var kg := 0.0
	var variants: Dictionary = ctx.get("variants", {}) if ctx.get("variants") is Dictionary else {}
	for slot: String in (sheet.get("parts", {}) as Dictionary):
		var vid := str(sheet.parts[slot])
		var v: Dictionary = (variants.get(slot, {}) as Dictionary).get(vid, {}) if variants.get(slot) is Dictionary else {}
		if vid == "stock" or v.is_empty():
			continue
		list.append({"slot": slot, "variant": vid, "kg": float(v.get("kg", 0.0)), "part": str(v.get("part", "")), "at": v.get("at", [])})
		kg += float(v.get("kg", 0.0))
	out["parts"] = list
	out["parts_kg"] = kg
	return out


## A colour a sheet may name: "#rrggbb" (or a name Godot reads), never an empty or a number.
static func is_colour(v: Variant) -> bool:
	if not (v is String) or (v as String) == "":
		return false
	var s := v as String
	if s.begins_with("#"):
		return s.length() in [7, 9] and Color.html_is_valid(s)
	return Color.from_string(s, Color(0, 0, 0, 0)).a > 0.0 and Color.from_string(s, Color(1, 1, 1, 0)).a > 0.0


## The sheet as JSON text (keys sorted, so the text of one sheet is always the same).
static func to_json(sheet: Dictionary) -> String:
	return JSON.stringify(read(sheet), "", true)


static func from_json(text: String) -> Dictionary:
	return read(JSON.parse_string(text))


## The save dictionary of a sheet (short keys, plain values: what a save file stores; the game's save, LATER, keeps it
## under the car's id).
static func to_save(sheet: Dictionary) -> Dictionary:
	var s := read(sheet)
	return {"v": SAVE_V, "pm": s.paint.main, "p2": s.paint.second, "pf": s.paint.finish, "gt": s.paint.glass_tint,
		"rd": s.rims.design, "rc": s.rims.colour, "rs": s.rims.size_in, "tp": s.tyres.profile, "tw": s.tyres.width_mm,
		"pt": (s.parts as Dictionary).duplicate(), "rh": s.ride_height_mm, "sp": s.springs, "es": s.engine_stage,
		"ex": s.exhaust.tip, "pl": s.plate}


static func from_save(d: Dictionary) -> Dictionary:
	var g := func(k: String, dv: Variant) -> Variant: return d.get(k, dv)
	return read({"paint": {"main": g.call("pm", ""), "second": g.call("p2", ""), "finish": g.call("pf", "solid"), "glass_tint": g.call("gt", -1.0)},
		"rims": {"design": g.call("rd", "stock"), "colour": g.call("rc", ""), "size_in": g.call("rs", 0)},
		"tyres": {"profile": g.call("tp", 0), "width_mm": g.call("tw", 0)}, "parts": g.call("pt", {}),
		"ride_height_mm": g.call("rh", 0), "springs": g.call("sp", "stock"), "engine_stage": g.call("es", 0),
		"exhaust": {"tip": g.call("ex", "stock")}, "plate": g.call("pl", "")})


## Two sheets the same (the round trip's test): their JSON texts match.
static func same(a: Dictionary, b: Dictionary) -> bool:
	return to_json(a) == to_json(b)


static func _num(v: Variant) -> bool:
	return v is float or v is int
