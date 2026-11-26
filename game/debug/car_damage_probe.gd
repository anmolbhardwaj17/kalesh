## The damage probes of the hook car(cmd, opts) (P2-336, game/vehicles/platform/damage/; docs/GAME_HOOKS.md): static
## helpers car_probe.gd calls for the player's platform car with a body pack.
##   damage {measure}          the damage report (health, dents, the last hits, the impacts going on, the packed size,
##                             the script cost); measure true adds the drawn move of the body's vertices (dent_field
##                             offset, as the shader moves them): per part the most mm and its cap, glass and lamps
##   hit {at, dir, kmh, slideKmh, slideDir, spread}   one hit in the car's Lean frame (unit shots), the same path as a
##                             contact
##   repair                    clears the damage (the workshop hook)
##   dstate / dapply {state}   damage_state() (dents as base64) / apply_damage_state()
##   dents {on, copies, fill, view, check}  the cost A/B: on false sets dent_n 0 on the materials (the field stays), view the
##                             shader's probe switch (vehicle_p dent_view), copies n draws
##                             n more copies of the body mesh on the same material, fill n lays n deep dents round the
##                             body (a worst case), check true reads the baked dent texture back against the field's
##                             CPU sum (dent_bake.gd check: maxErrMm, moved, covered, cellsUsed)
##   frame {keep | diff}       keeps the frame drawn now under a name, or compares the frame now with a kept one:
##                             {pixels, diff2 (pixels with a channel over 2/255 apart), diff8, pct2, pct8}
## No class_name: loaded by path.
extends RefCounted

const DentField := preload("res://vehicles/platform/damage/dent_field.gd")
const BodyPack := preload("res://vehicles/platform/body_pack.gd")

static var _copies: Array[MeshInstance3D] = []
static var _frames := {}


static func run(v: Node, cmd: String, o: Dictionary) -> Dictionary:
	if cmd == "frame":
		return frame(v, o)
	var d: RefCounted = v.get("damage") if v != null else null
	if d == null:
		return {"error": "the player's vehicle has no damage (a platform car with a body pack: vehicle('use', {id: 'suv_bichhoo'}))"}
	match cmd:
		"damage":
			var r: Dictionary = d.report()
			if bool(o.get("measure", false)):
				r["measure"] = measure(d)
			return r
		"hit":
			var at: Array = o.get("at", [0.0, 0.6, -2.0])
			var dr: Array = o.get("dir", [0.0, 0.0, 1.0])
			var sd: Array = o.get("slideDir", [0.0, 0.0, 0.0])
			var row: Dictionary = d.hit({"local": true, "point": _vec(at), "normal": _vec(dr).normalized(), "kmh": float(o.get("kmh", 30.0)),
				"slideKmh": float(o.get("slideKmh", 0.0)), "slideDir": _vec(sd), "spread": float(o.get("spread", 0.0)), "event": -1})
			d.flush()
			return {"hit": row, "health": d.report().health, "count": d.field.size()}
		"repair":
			d.repair()
			return d.report()
		"dstate":
			var st: Dictionary = d.damage_state()
			return {"state": {"v": st.v, "health": st.health, "dents": Marshalls.raw_to_base64(st.dents)}, "packedBytes": var_to_bytes(st).size()}
		"dapply":
			var s: Variant = o.get("state")
			if not (s is Dictionary) or not d.apply_damage_state(s):
				return {"error": "dapply needs a state from dstate"}
			return d.report()
		"dents":
			return dents(v, d, o)
	return {"error": "unknown damage cmd %s" % cmd}


## The drawn move of the body's level 0 vertices: per part {mm (most), capMm (its dent weight x 0.12), verts moved},
## the nose (vertices within 0.5 m of the front), glass and lamps.
static func measure(d: RefCounted) -> Dictionary:
	var kit: RefCounted = d.kit
	var pack: Dictionary = kit.pack
	var off: Vector3 = kit.offset
	var parts := {}
	var front := INF
	for id: String in pack.order:
		var l: Dictionary = pack.parts[id].levels[0]
		for p: Vector3 in l.verts:
			front = minf(front, p.z + off.z)
	var nose := 0.0
	var nose_cap := 0.0
	var over := 0
	var glass_mm := 0.0
	var lamp_mm := 0.0
	var worst_ratio := 0.0
	var t0 := Time.get_ticks_msec()
	# the normals the bake moves the vertices along (P2-465 round 2: the creases and the tent; out of the body, welded)
	var bk: RefCounted = d.get("bake")
	var bases: Dictionary = bk.get("part_base") if bk != null else {}
	for id: String in pack.order:
		var l: Dictionary = pack.parts[id].levels[0]
		var vs: PackedVector3Array = l.verts
		var cu: PackedByteArray = l.custom
		var base := int(bases.get(id, -1))
		var most := 0.0
		var cap := 0.0
		var moved := 0
		var is_glass := bool(pack.parts[id].get("glass", false))
		var is_lamp := id.begins_with("lamp") or id.begins_with("lens") or id.begins_with("ind")
		for i in vs.size():
			var w := float(cu[i * 4 + 1]) / 255.0
			var q := vs[i] + off
			var nq: Vector3 = bk.normal_at(base + i) if base >= 0 else Vector3.ZERO
			var m: float = (d.field.offset(q, maxf(w, 0.0), nq) as Vector3).length()
			if m > 1e-6:
				moved += 1
			most = maxf(most, m)
			cap = maxf(cap, w * DentField.CAP_M)
			if w > 0.0:
				worst_ratio = maxf(worst_ratio, m / (w * DentField.CAP_M))
			if m > w * DentField.CAP_M + 1e-6:
				over += 1
			if q.z < front + 0.5 and m > nose:
				nose = m
				nose_cap = w * DentField.CAP_M
		if is_glass:
			glass_mm = maxf(glass_mm, most * 1000.0)
		if is_lamp:
			lamp_mm = maxf(lamp_mm, most * 1000.0)
		if moved > 0:
			parts[id] = {"mm": snappedf(most * 1000.0, 0.01), "capMm": snappedf(cap * 1000.0, 0.01), "verts": moved, "glass": is_glass}
	return {"parts": parts, "noseMm": snappedf(nose * 1000.0, 0.01), "noseCapMm": snappedf(nose_cap * 1000.0, 0.01), "overCap": over,
		"worstCapRatio": snappedf(worst_ratio, 0.0001), "glassMm": snappedf(glass_mm, 0.001), "lampMm": snappedf(lamp_mm, 0.001),
		"frontZ": snappedf(front, 0.001), "ms": Time.get_ticks_msec() - t0}


static func dents(v: Node, d: RefCounted, o: Dictionary) -> Dictionary:
	var kit: RefCounted = d.kit
	if o.has("fill"):
		d.repair()
		var box := (kit.body as MeshInstance3D).get_aabb()
		var n := int(o.fill)
		for k in n:
			# round the body: the sides, the nose and the tail, at three heights
			var a := TAU * float(k) / float(n)
			var c := box.get_center()
			var dirv := Vector3(sin(a), 0.0, cos(a))
			var p := c + Vector3(dirv.x * box.size.x * 0.5, (0.35 + 0.3 * float(k % 3) / 2.0) * box.size.y - c.y + box.position.y, dirv.z * box.size.z * 0.5)
			# the odd ones scraped, so fill 1 is one plain dent (a crash); no spread (P2-465): a 0.7 m radius as round 2 measured, so 16 hits round the body stay 16 dents (the wider
			# radius a spread now gives merges them)
			d.hit({"local": true, "point": p, "normal": -dirv, "kmh": 60.0, "slideKmh": 30.0 if k % 2 == 1 else 0.0,
				"slideDir": Vector3(-dirv.z, 0.0, dirv.x), "spread": 0.0, "event": -1})
		# the health is not the point of the fill
		d.vehicle.set("health", d.health_max)
		d.flush()
	if o.has("on"):
		var u: Dictionary = d.field.uniforms()
		for m: ShaderMaterial in kit.dent_materials():
			m.set_shader_parameter("dent_n", int(u.n) if bool(o.on) else 0)
	if o.has("view"):
		for m: ShaderMaterial in kit.dent_materials():
			m.set_shader_parameter("dent_view", int(o.view))
	if o.has("copies"):
		for c in _copies:
			if is_instance_valid(c):
				c.queue_free()
		_copies.clear()
		var body: MeshInstance3D = kit.body
		for k in int(o.copies):
			var mi := MeshInstance3D.new()
			mi.name = "DentCostCopy%d" % k
			mi.mesh = body.mesh
			mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			body.get_parent().add_child(mi)
			mi.transform = body.transform
			_copies.append(mi)
	var mat: ShaderMaterial = kit.dent_materials()[0]
	var out_check := {}
	if bool(o.get("check", false)) and d.bake != null:
		out_check = d.bake.check(d.field, int(o.get("step", 7)))
	return {"check": out_check, "bake": {"bakes": d.bake.bakes, "setupMs": d.bake.setup_ms, "slots": d.bake.n_slots} if d.bake != null else {},"dentN": mat.get_shader_parameter("dent_n"), "count": d.field.size(), "copies": _copies.size(),
		"bodyTris": (kit.body as MeshInstance3D).mesh.surface_get_array_index_len(0) / 3}


static func frame(v: Node, o: Dictionary) -> Dictionary:
	var vp := (v as Node).get_viewport() if v != null else null
	if vp == null:
		return {"error": "no viewport"}
	var img := vp.get_texture().get_image()
	if o.has("keep"):
		_frames[str(o.keep)] = img
		return {"kept": str(o.keep), "size": [img.get_width(), img.get_height()]}
	var name := str(o.get("diff", ""))
	if not _frames.has(name):
		return {"error": "no kept frame %s" % name}
	var a: Image = _frames[name]
	if a.get_size() != img.get_size():
		return {"error": "frame sizes differ %s %s" % [a.get_size(), img.get_size()]}
	a.convert(Image.FORMAT_RGB8)
	img.convert(Image.FORMAT_RGB8)
	var da := a.get_data()
	var db := img.get_data()
	var n2 := 0
	var n8 := 0
	var px := da.size() / 3
	for i in px:
		var m := maxi(absi(da[i * 3] - db[i * 3]), maxi(absi(da[i * 3 + 1] - db[i * 3 + 1]), absi(da[i * 3 + 2] - db[i * 3 + 2])))
		if m > 2:
			n2 += 1
		if m > 8:
			n8 += 1
	return {"pixels": px, "diff2": n2, "diff8": n8, "pct2": snappedf(100.0 * n2 / px, 0.0001), "pct8": snappedf(100.0 * n8 / px, 0.0001)}


static func _vec(a: Variant) -> Vector3:
	if a is Vector3:
		return a
	var arr: Array = a
	return Vector3(float(arr[0]), float(arr[1]), float(arr[2]))
