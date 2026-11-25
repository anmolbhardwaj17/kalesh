## The drawn body and wheels of the V2 vehicle (moved out of vehicle.gd in P2-325, the same nodes and meshes as before):
## the stand-in body, a delivered model's body and wheels, and one wheel pivot per hardpoint under the Lean node.
## Visual only: the collision box and the wheel hardpoints stay the tune's. No class_name: loaded by path.
extends RefCounted

const Tune := preload("res://vehicles/vehicle_tune.gd")
const Kit := preload("res://scenes/standin/kit.gd")
const KitGeo := preload("res://scenes/standin/geo.gd")
const VehicleModels := preload("res://vehicles/vehicle_models.gd")
const Rig := preload("res://vehicles/platform/rig/rig.gd")
## Where the kit car bodies (Kit.car, width 1.74 m) put a wheel centre across: the drawn wheel sits there.
const KIT_WHEEL_X := 0.81


## The visible running gear of a platform car (P2-326, platform/rig/rig.gd) under lean, its hubs the wheel nodes; null
## for any other tune. model_axle gets NAN per wheel (no model wheels).
static func rig_for(lean: Node3D, t: Tune, model_axle: Array[Vector3]) -> RefCounted:
	if not Rig.wants(t):
		return null
	var r := Rig.new()
	r.build(lean, t)
	for i in t.wheels.size():
		model_axle.append(Vector3(NAN, NAN, NAN))
	return r


## One wheel pivot per hardpoint under lean (named Wheel<i>): a delivered model's own wheel at its own axle, a bare
## pivot when the model's wheels are part of its body, else a stand-in tyre and hub. model_axle gets each model
## wheel's axle centre in Lean space (NAN for a stand-in wheel). Answers the pivots in wheel order.
static func wheels(lean: Node3D, t: Tune, hard: PackedVector3Array, model_wheels: Array, model_id: String, model_axle: Array[Vector3]) -> Array[Node3D]:
	var nodes: Array[Node3D] = []
	var tyre := StandardMaterial3D.new()
	tyre.albedo_color = Color(0.08, 0.08, 0.09)
	tyre.roughness = 0.9
	var hub := StandardMaterial3D.new()
	hub.albedo_color = Color(0.62, 0.63, 0.66)
	hub.metallic = 0.6
	hub.roughness = 0.4
	for i in hard.size():
		var pivot := Node3D.new()
		pivot.name = "Wheel%d" % i
		pivot.position = hard[i] - Vector3(0, t.rest, 0) - lean.position
		var mw := match_wheel(model_wheels, hard[i])
		if not mw.is_empty():
			# the model's own wheel at its own axle (in Lean space: Lean sits on the ground); the suspension moves it
			model_axle.append(mw.pos)
			pivot.position = mw.pos
			var wmi := MeshInstance3D.new()
			wmi.name = "ModelWheel"
			wmi.mesh = mw.mesh
			pivot.add_child(wmi)
			lean.add_child(pivot)
			nodes.append(pivot)
			continue
		model_axle.append(Vector3(NAN, NAN, NAN))
		if model_id != "":
			# the model's wheels are part of its body: the pivot only (no stand-in cylinder)
			lean.add_child(pivot)
			nodes.append(pivot)
			continue
		# the drawn wheel stands just proud of the body side (the physics hardpoint stays where the tune puts it); under
		# a kit car body, where the kit draws its own wheels (their centre KIT_WHEEL_X out)
		var side_x := KIT_WHEEL_X if kit_car(t) else t.box_half.x - t.wheel_width * 0.5 + 0.025
		var outward := signf(hard[i].x) * maxf(0.0, side_x - absf(hard[i].x))
		var wm := MeshInstance3D.new()
		var cyl := CylinderMesh.new()
		cyl.top_radius = t.radius
		cyl.bottom_radius = t.radius
		cyl.height = t.wheel_width
		cyl.radial_segments = 20
		cyl.material = tyre
		wm.mesh = cyl
		wm.rotation = Vector3(0, 0, PI / 2.0)
		wm.position = Vector3(outward, 0, 0)
		pivot.add_child(wm)
		# a hub plate on the outer face, so the wheel reads as turning
		var hm := MeshInstance3D.new()
		var hb := BoxMesh.new()
		hb.size = Vector3(0.02, t.radius * 1.1, t.radius * 0.35)
		hb.material = hub
		hm.mesh = hb
		hm.position = Vector3(outward + signf(hard[i].x) * (t.wheel_width * 0.5 + 0.005), 0, 0)
		pivot.add_child(hm)
		lean.add_child(pivot)
		nodes.append(pivot)
	return nodes


## The stand-in body: the kit's auto, scooter, hatch or sedan (origin on the ground, so it sits on the Lean node; the
## cars without their own wheels), or a plain body over the collision box with a cabin set back from the bonnet.
## With a delivered model (tune.model) it draws that and answers {wheels: [{pos, mesh}], model_id} (wheels empty when
## the model's wheel count differs from the tune's: the model's wheels then stay in its body and the stand-in wheels
## are hidden).
static func build(lean: Node3D, t: Tune, body_color: Color) -> Dictionary:
	var mid := ""
	var col := body_color if body_color.a > 0.0 else t.paint
	# a platform car whose body has a pack: the assembler draws it, its hulls replace the box (P2-329, the vehicle's
	# body_kit, platform/assembler.gd)
	# (loaded only then: a street with no platform car never loads the platform shaders)
	if str(t.get_meta("body_pack", "")) != "":
		var asm: GDScript = load("res://vehicles/platform/assembler.gd")
		lean.get_parent().set("body_kit", asm.attach(lean.get_parent(), lean, t, col))
		return {"wheels": [], "model_id": mid}
	if t.model != "":
		var m := VehicleModels.model(t.model)
		if not m.is_empty():
			var km := MeshInstance3D.new()
			km.name = "Body"
			var paint := col if (t.model_paint or body_color.a > 0.0) else Color(0, 0, 0, 0)
			var wheels: Array = m.wheels
			var mesh_kind := "body" if wheels.size() == t.wheels.size() else "traffic"
			km.mesh = VehicleModels.painted(m, mesh_kind, paint, 0.0)
			lean.add_child(km)
			mid = t.model
			if mesh_kind == "traffic":
				return {"wheels": [], "model_id": mid}
			var out := []
			for w: Dictionary in wheels:
				var wm: ArrayMesh = (w.mesh as ArrayMesh).duplicate()
				for s in wm.get_surface_count():
					wm.surface_set_material(s, VehicleModels.material(m, paint, 0.0))
				out.append({"pos": w.pos, "mesh": wm})
			return {"wheels": out, "model_id": mid}
	if t.body == "auto" or t.body == "scooter" or kit_car(t):
		var sink := KitGeo.Sink.new()
		if t.body == "auto":
			Kit.driven_auto(sink)
		elif t.body == "scooter":
			Kit.ridden_scooter(sink, col)
		else:
			Kit.car(sink, col, t.body, false)
		var km := MeshInstance3D.new()
		km.name = "Body"
		km.mesh = sink.to_mesh(Kit.materials())
		lean.add_child(km)
		return {"wheels": [], "model_id": mid}
	var paint := StandardMaterial3D.new()
	paint.albedo_color = col
	paint.roughness = 0.45
	var glass := StandardMaterial3D.new()
	glass.albedo_color = Color(0.13, 0.16, 0.19)
	glass.roughness = 0.25
	var h := t.box_half
	# the drawn body starts a little above the collision box bottom, so the wheels show under it
	var bottom := t.box_y - h.y + t.body_lift
	var lower_h := (h.y * 2.0 - t.body_lift) * 0.55
	var body := MeshInstance3D.new()
	body.name = "Body"
	var bm := BoxMesh.new()
	bm.size = Vector3(h.x * 2.0, lower_h, h.z * 2.0)
	bm.material = paint
	body.mesh = bm if not Rig.wants(t) else notched(t, lower_h, bottom, paint)
	body.position = Vector3(0, bottom + lower_h * 0.5, 0) - lean.position
	lean.add_child(body)
	var cabin := MeshInstance3D.new()
	cabin.name = "Cabin"
	var cm := BoxMesh.new()
	var cab_h := h.y * 2.0 - t.body_lift - lower_h
	cm.size = Vector3(h.x * 2.0 * 0.9, cab_h, h.z * 2.0 * 0.5)
	cm.material = glass
	cabin.mesh = cm
	cabin.position = Vector3(0, bottom + lower_h + cab_h * 0.5, h.z * 0.12) - lean.position
	lean.add_child(cabin)
	return {"wheels": [], "model_id": mid}


## The plain box body of a platform car (P2-326) with its wheel openings cut, so the running gear shows: the lower body
## as boxes between the arches and one full length slab over them. Centred on the body node (lower_h tall from bottom).
static func notched(t: Tune, lower_h: float, bottom: float, mat: Material) -> ArrayMesh:
	var h := t.box_half
	var half_w := t.radius + 0.07
	var top := bottom + lower_h
	var arch_top := bottom
	var cuts := []
	for w: Array in t.wheels:
		var z := float(w[2])
		if not cuts.has(z):
			cuts.append(z)
		var up := float(t.travel_up[0]) if not t.travel_up.is_empty() else t.travel
		arch_top = maxf(arch_top, float(w[1]) - t.rest + t.radius + up + 0.03)
	cuts.sort()
	arch_top = minf(arch_top, top - 0.05)
	var boxes := []
	var z0 := -h.z
	for z: float in cuts:
		if z - half_w > z0:
			boxes.append([Vector3(-h.x, bottom, z0), Vector3(h.x, arch_top, z - half_w)])
		z0 = z + half_w
	if z0 < h.z:
		boxes.append([Vector3(-h.x, bottom, z0), Vector3(h.x, arch_top, h.z)])
	boxes.append([Vector3(-h.x, arch_top, -h.z), Vector3(h.x, top, h.z)])
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var mid := Vector3(0, bottom + lower_h * 0.5, 0)
	for b: Array in boxes:
		var lo: Vector3 = b[0]
		var hi: Vector3 = b[1]
		var bm := BoxMesh.new()
		bm.size = hi - lo
		st.append_from(bm, 0, Transform3D(Basis.IDENTITY, (lo + hi) * 0.5 - mid))
	st.set_material(mat)
	return st.commit()


## The model wheel nearest a tune hardpoint on the same side ({} when there is none).
static func match_wheel(wheels: Array, hard: Vector3) -> Dictionary:
	var best := {}
	var bd := INF
	for w: Dictionary in wheels:
		var p: Vector3 = w.pos
		if absf(hard.x) > 0.05 and signf(p.x) != signf(hard.x):
			continue
		var d := absf(p.z - hard.z) + absf(p.x - hard.x) * 0.5
		if d < bd:
			bd = d
			best = w
	return best


static func kit_car(t: Tune) -> bool:
	return t.body == "hatch" or t.body == "sedan"
