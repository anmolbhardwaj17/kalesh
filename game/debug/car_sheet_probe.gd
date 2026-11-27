## The build sheet probe (P2-343, game/vehicles/platform/build_sheet.gd) behind car('sheet', {...}) of docs/GAME_HOOKS.md
## (car('sheet') with no options is still the plate sheet PNG of P2-333). Read only.
##   sheet {car}          a car id's build: the fit's `build` block (the sheet as read, what it applied) and `changed`
##                        (mass, clearance, rates, torque against the stock car), or the fit's refusal and its reasons
##   sheet {check: {...}} a sheet's refusals against the player's body (named sheet_<what>:<detail>; [] when it builds)
##   sheet {state: true}  the player's car as built: its sheet, the drawn body's sill over the ground (the lowest body
##                        point between the axles, inboard of the wheels), the body's lift, the part variants drawn as
##                        their own parts, the paint, second paint, finish and glass tint on the materials, the rim
##                        (code or the body's own wheel) and its tint, the engine note's louder dB, body_pack_check of
##                        the assembled pack
## No class_name: loaded by path.
extends RefCounted

const PlatformCars := preload("res://vehicles/platform/platform_cars.gd")
const BuildSheet := preload("res://vehicles/platform/build_sheet.gd")
const BodyNeeds := preload("res://vehicles/platform/body_needs.gd")
const BodyPack := preload("res://vehicles/platform/body_pack.gd")


static func run(v: Node, o: Dictionary) -> Dictionary:
	if o.has("car"):
		var r := PlatformCars.build(str(o.car))
		if not r.ok:
			return {"car": o.car, "ok": false, "error": r.error, "errors": r.errors}
		return {"car": o.car, "ok": true, "build": r.report.get("build", {}), "massKg": r.report.mass.totalKg,
			"sillClearanceM": r.report.ride.sillClearanceM, "rig": {"rim": r.report.rig.rim, "rimIn": r.report.rig.rimIn,
			"ownWheels": r.report.rig.get("ownWheels", true)}}
	if o.has("check"):
		var tune: Resource = v.get("tune") if v != null else null
		var body_id := str((tune.get_meta("platform_fit", {}) as Dictionary).get("body", "suv_bichhoo")) if tune != null else "suv_bichhoo"
		var b := BodyNeeds.load_id(body_id)
		var n: Dictionary = (b.needs as Dictionary).duplicate()
		if (b.body as Dictionary).get("mods") is Dictionary:
			n["mods"] = b.body.mods
		var s := BuildSheet.read(o.check)
		return {"body": body_id, "sheet": s, "refusals": BuildSheet.validate(s, BuildSheet.ctx_of(n))}
	if bool(o.get("state", false)):
		return state(v)
	return {"error": "sheet takes {car}, {check} or {state} (no options: the plate sheet)"}


static func state(v: Node) -> Dictionary:
	if v == null:
		return {"error": "no player vehicle"}
	var kit: RefCounted = v.get("body_kit")
	var tune: Resource = v.get("tune")
	var rep: Dictionary = tune.get_meta("platform_fit", {})
	var bs: Dictionary = tune.get_meta("build_sheet", {})
	var out := {"car": str(tune.get("id")), "build": bs, "rig": {"rim": rep.get("rig", {}).get("rim", ""),
		"ownWheels": rep.get("rig", {}).get("ownWheels", true), "rimIn": rep.get("rig", {}).get("rimIn", 0.0)}}
	if kit == null:
		out["error"] = "the player's car has no body pack"
		return out
	var lean: Node3D = (v as Node3D).get_node("Lean")
	out["bodyLiftM"] = snappedf((kit.offset as Vector3).y, 0.0001)
	out["drawnSillM"] = drawn_sill(v, kit, rep)
	var parts: Array = kit.pack.get("variant_parts", [])
	out["variantParts"] = parts
	out["partIds"] = {}
	for id: String in parts:
		out.partIds[id] = int(kit.pack.parts[id].idx)
	var mat: ShaderMaterial = (kit.body as MeshInstance3D).mesh.surface_get_material(0) as ShaderMaterial
	var gm: ShaderMaterial = (kit.glass as MeshInstance3D).mesh.surface_get_material(0) as ShaderMaterial if kit.glass != null and (kit.glass as MeshInstance3D).mesh != null else null
	out["paint"] = _c(mat.get_shader_parameter("paint")) if mat != null else ""
	out["paint2"] = _c(mat.get_shader_parameter("paint2")) if mat != null else ""
	out["finish"] = mat.get_shader_parameter("paint_finish") if mat != null else null
	out["glassTint"] = _c(gm.get_shader_parameter("tint")) if gm != null else ""
	if gm != null and gm.get_shader_parameter("tint") is Color:
		out["glassAlpha"] = snappedf((gm.get_shader_parameter("tint") as Color).a, 0.001)
	var rig: RefCounted = v.get("rig")
	if rig != null and rig.get("_mat") != null:
		out["rimTint"] = _c((rig.get("_mat") as ShaderMaterial).get_shader_parameter("rim_tint"))
		out["wheelMesh"] = str((rig.wheels[0] as MeshInstance3D).mesh.resource_name) if not (rig.wheels as Array).is_empty() else ""
	var ex: Variant = v.get("extras")
	if ex != null and ex.get("audio") != null:
		out["louderDb"] = float(ex.audio.louder_db)
	var ck := BodyPack.check(kit.pack)
	out["bodyPackCheck"] = {"ok": ck.ok, "errors": ck.errors}
	out["leanY"] = snappedf(lean.position.y, 0.0001)
	return out


## The drawn body's sill over the ground: the lowest vertex of the merged body between the axles (0.55 m in from each)
## and inboard of the wheels, against the ground straight under the car's centre.
static func drawn_sill(v: Node, kit: RefCounted, rep: Dictionary) -> Variant:
	var hp: Dictionary = rep.get("hardpoints", {})
	var zf := float(hp.get("frontAxleZ", -1.4)) + 0.55
	var zr := float(hp.get("rearAxleZ", 1.4)) - 0.55
	var half := float(hp.get("trackFrontM", 1.5)) * 0.5 - 0.22
	var mesh: ArrayMesh = (kit.body as MeshInstance3D).mesh
	var lean: Node3D = (v as Node3D).get_node("Lean")
	var xf := lean.global_transform * (kit.body as Node3D).transform
	var low := INF
	for si in mesh.get_surface_count():
		var arr := mesh.surface_get_arrays(si)
		for p: Vector3 in arr[Mesh.ARRAY_VERTEX]:
			if p.z > zf and p.z < zr and absf(p.x) < half:
				low = minf(low, (xf * p).y)
	if low == INF:
		return null
	var space := (v as Node3D).get_world_3d().direct_space_state
	var q := PhysicsRayQueryParameters3D.new()
	q.collision_mask = 1
	var c := (v as Node3D).global_position
	q.from = c + Vector3.UP * 0.5
	q.to = c - Vector3.UP * 4.0
	var hit := space.intersect_ray(q)
	return snappedf(low - (hit.position as Vector3).y, 0.0001) if not hit.is_empty() else null


static func _c(c: Variant) -> String:
	return "#" + (c as Color).to_html(true) if c is Color else ""
