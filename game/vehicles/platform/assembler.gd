## The assembler (P2-329, harness/design/VEHICLE_PLATFORM.md sections 6, 7 and 9): a body pack (body_pack.gd) on a
## fitted chassis gives the player's car. Under the vehicle's Lean node: one merged body mesh (`Body`, vehicle_p) and
## one glass mesh (`Glass`, vehicle_p_glass) from level 0 of every part, beside the running gear the rig already built
## (rig/rig.gd); the pack's two hulls become the collision shapes in place of the tune's box. Pack space sits on the
## chassis by the front axle: the pack's origin is under the front axle's centre, the fit's frontAxleZ moves it.
## - mount(name): a pack mount in the Lean frame {pos, dir, colour}.
## - part_node(id): makes one part (and the parts mounted on it: a door's glass, handle and mirror) its own node about
##   its hinge (`BodyParts/Part_<id>`, two surfaces with unmasked materials) and hides it in the merged meshes through
##   the part mask. A part is its own node only while it is open, hanging or falling (section 9).
## - open(id, amount): a hinged part (doors, bonnet, tailgate) turned to amount 0..1 of its limits; 0 shuts it and
##   frees its node, so the car is back to its merged draw calls. Answers the hinge report.
## - drive(input, kmh): the lamp states of the player's car from the pedals and the gear (player_extras.gd, the
##   player's car only; a traffic car never steps it). set_lamps(opts): the light switches (low, high, hazard, fog).
## - dent_materials(): the body materials the damage (damage/car_damage.gd, P2-336) sets its dent field on.
## - pool: the player's head lamp spots at the lamp mounts (P2-333), lit with the beams.
## No class_name: loaded by path.
extends RefCounted

const BodyPack := preload("res://vehicles/platform/body_pack.gd")
const SlideMount := preload("res://vehicles/platform/body/slide_mount.gd")
const CarPaint := preload("res://vehicles/platform/car_paint.gd")
const BullBar := preload("res://vehicles/platform/body/parts/bull_bar.gd")
## The build sheet's finishes (P2-343, build_sheet.gd) as the shader's paint_finish.
const FINISH := {"solid": 0, "metallic": 1, "matt": 2}
const SHADER := preload("res://vehicles/shaders/vehicle_p.gdshader")
const GLASS_SHADER := preload("res://vehicles/shaders/vehicle_p_glass.gdshader")
## A hull's convex radius (Jolt's margin): small, so the hull's corners stay on the body's.
const HULL_MARGIN := 0.005
## A vertex this close to its hinge line counts as the hinge edge (the open report).
const HINGE_EDGE_M := 0.001

var vehicle: Node3D
var lean: Node3D
var pack: Dictionary
## Pack space to the Lean frame.
var offset := Vector3.ZERO
var body: MeshInstance3D
var glass: MeshInstance3D
var parts_root: Node3D
var hull_shapes: Array[CollisionShape3D] = []
var check: Dictionary = {}
## Top part id -> its node while it is apart; part id -> amount open.
var nodes := {}
var amounts := {}
var _hidden := {}
## Parts gone from the car (P2-337): hidden in the merged and the free meshes.
var gone := {}
## Head lamp spots of dead lamps (P2-337), by node name.
var pool_dead := {}
var _mats: Array[ShaderMaterial] = []
var _free_mats: Array[ShaderMaterial] = []
## The player's dent bake (damage/dent_bake.gd, set by car_damage.gd): a part apart's mesh takes the slots of its
## vertices in the merged body, so the baked dents move it where they move the shut part.
var dent_bake: RefCounted = null
## The body paint's wear 0..1 (the build sheet's `wear`, P2-341) and the paint the car took (a list's pick or the
## sheet's colour).
var wear := 0.0
## The build sheet the car was built from (P2-343, the fit report's `build` block; {} for a car with none).
var sheet := {}
var paint_used := Color(0.0, 0.0, 0.0, 0.0)
var _lamps := {"lamp_low": -1.0, "lamp_high": 0.0, "lamp_brake": 0.0, "lamp_reverse": 0.0, "lamp_hazard": 0.0, "lamp_fog": 0.0, "lamp_ind_l": 0.0, "lamp_ind_r": 0.0}
## The turn indicators and hazards (P2-634, indicators.gd): stepped with the pedals (drive), blinked on the sim clock.
var ind: RefCounted = (load("res://vehicles/platform/indicators.gd") as GDScript).new()
var _switch := {"low": -1.0, "high": 0.0, "hazard": 0.0, "fog": 0.0}
## The head lamps' real lights (P2-333, STYLE_BIBLE "Vehicles": real lights on the player's car at night), one spot at
## each head lamp's mount (its projector), lit with the low and high beam; the night is read from the kit_night global
## at most every POOL_POLL_S of the car's ticks.
var pool: Array[SpotLight3D] = []
var _night := 0.0
var _poll := 0.0
const POOL_POLL_S := 0.5
const POOL_RANGE := 24.0
const POOL_ANGLE := 34.0
const POOL_LOW := 3.0
const POOL_HIGH := 2.2


static func wants(t: Resource) -> bool:
	return t != null and str(t.get_meta("body_pack", "")) != ""


## The assembled body of a platform car whose body has a pack, or null.
static func attach(v: Node3D, lean_node: Node3D, t: Resource, paint: Color) -> RefCounted:
	if not wants(t) or not t.has_meta("platform_fit"):
		return null
	var rep: Dictionary = t.get_meta("platform_fit")
	var ctx := {"frontAxleZ": float(rep.hardpoints.frontAxleZ), "tyreR": float(rep.ride.tyreRadiusM),
		"archUpF": float(rep.arch.front.centreUpM), "archUpR": float(rep.arch.rear.centreUpM)}
	var pk := BodyPack.load_id(str(t.get_meta("body_pack")), ctx)
	if pk.is_empty():
		return null
	# the build sheet (P2-343): its part variants join the pack as their own parts, its ride height lifts the body
	var bs: Dictionary = t.get_meta("build_sheet", {})
	for pv: Dictionary in bs.get("parts", []):
		if str(pv.get("part", "")) == BullBar.ID:
			var with_bar := BullBar.add(pk, pv)
			if not with_bar.is_empty():
				pk = with_bar
	var a: RefCounted = (load("res://vehicles/platform/assembler.gd") as GDScript).new()
	a.set("wear", float(t.get_meta("wear", 0.0)))
	a.set("sheet", bs)
	a.build(v, lean_node, pk, Vector3(0.0, float(bs.get("rideM", 0.0)), ctx.frontAxleZ), paint_of(v, t, paint), bool(v.get("is_player")))
	return a


## The car's paint (P2-341): a colour the caller set on the vehicle (body_color) wins; else a sheet with a paint list
## (tune meta `paints`) gives one colour of it by the vehicle's seed (car_paint.gd); else the sheet's colour.
static func paint_of(v: Node3D, t: Resource, paint: Color) -> Color:
	var own: Variant = v.get("body_color") if v != null else null
	if own is Color and (own as Color).a > 0.0:
		return own
	# a build sheet's main paint (P2-343)
	var bp: Dictionary = (t.get_meta("build_sheet", {}) as Dictionary).get("sheet", {}).get("paint", {}) if t != null else {}
	if str(bp.get("main", "")) != "":
		return Color.html(str(bp.main))
	if t != null and str(t.get_meta("paints", "")) != "":
		var c := CarPaint.pick(str(t.get_meta("paints")), CarPaint.seed_of(v), t.get_meta("paint_weights", []))
		if c.a > 0.0:
			return c
	return paint


func build(v: Node3D, lean_node: Node3D, pk: Dictionary, off: Vector3, paint: Color, player: bool) -> void:
	vehicle = v
	lean = lean_node
	pack = pk
	offset = off
	paint_used = paint
	check = BodyPack.check(pk)
	if not check.ok:
		push_warning("body pack %s fails body_pack_check: %s" % [pk.get("id", ""), check.errors])
	var mat := _material(SHADER, paint, player)
	var gmat := _material(GLASS_SHADER, paint, player)
	_mats = [mat, gmat]
	_free_mats = [_material(SHADER, paint, player), _material(GLASS_SHADER, paint, player)]
	var sp := BodyPack.split(pk)
	body = MeshInstance3D.new()
	body.name = "Body"
	body.mesh = BodyPack.mesh(pk, sp.body, 0, mat, offset, "pack_body")
	lean.add_child(body)
	_shadow_body(pk, sp.body, mat)
	glass = MeshInstance3D.new()
	glass.name = "Glass"
	glass.mesh = BodyPack.mesh(pk, sp.glass, 0, gmat, offset, "pack_glass")
	glass.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	lean.add_child(glass)
	parts_root = Node3D.new()
	parts_root.name = "BodyParts"
	lean.add_child(parts_root)
	_collider()
	if player:
		_make_pool()


func _material(sh: Shader, paint: Color, player: bool) -> ShaderMaterial:
	var m := ShaderMaterial.new()
	m.shader = sh
	m.resource_name = "veh_platform_body" if sh == SHADER else "veh_platform_glass"
	if sh == SHADER:
		m.set_shader_parameter("paint", paint)
		m.set_shader_parameter("paint_ref", float(pack.get("paint_ref", 0.4)))
		m.set_shader_parameter("wear", wear)
		# the plate sheet (P2-333, parts/plate_sheet.gd): the plates and the badge read it near the camera
		if pack.get("atlas") is Texture2D:
			m.set_shader_parameter("atlas", pack.atlas)
			m.set_shader_parameter("use_atlas", true)
	# a pack's own glass tint (an imported body, P2-344: the file's tinted glass; its simplified cabin reads less)
	if sh == GLASS_SHADER and pack.get("glass_tint") is Array and (pack.glass_tint as Array).size() == 4:
		var gt: Array = pack.glass_tint
		m.set_shader_parameter("tint", Color(float(gt[0]), float(gt[1]), float(gt[2]), float(gt[3])))
	# the build sheet's paint (P2-343): the second colour (class 9: cladding, bumpers, a bull bar), the finish, the glass
	var sp: Dictionary = (sheet.get("sheet", {}) as Dictionary).get("paint", {})
	if sh == SHADER and not sp.is_empty():
		if str(sp.get("second", "")) != "":
			m.set_shader_parameter("paint2", Color.html(str(sp.second)))
		m.set_shader_parameter("paint_finish", int(FINISH.get(str(sp.get("finish", "solid")), 0)))
	if sh == GLASS_SHADER and float(sp.get("glass_tint", -1.0)) >= 0.0:
		m.set_shader_parameter("tint", glass_tint(m.get_shader_parameter("tint"), float(sp.glass_tint)))
	m.set_shader_parameter("lamps_live", player)
	# an imported file's lamps light only on their light pieces (P2-341, vehicle_p lamp_mask)
	m.set_shader_parameter("lamp_mask", bool(pack.get("lamp_mask", false)))
	return m


## The glass tint of a build sheet's level 0..1 (P2-343) over the pack's own: darker and less see-through, toward a
## limo film at 1.
static func glass_tint(own: Variant, level: float) -> Color:
	var c: Color = own if own is Color else Color(0.05, 0.065, 0.08, 0.6)
	var k := clampf(level, 0.0, 1.0)
	return Color(c.r * (1.0 - 0.7 * k), c.g * (1.0 - 0.7 * k), c.b * (1.0 - 0.7 * k), lerpf(c.a, 0.94, k))


## A new paint on the body (P2-341: a respray; the car bay's paint sheet), and its wear when w is 0..1: every body
## material of the car, the parts apart included. Glass, lamps, cladding, trim and tyres keep theirs (vehicle_p repaints class 0 only).
func repaint(c: Color, w := -1.0) -> void:
	paint_used = c
	if w >= 0.0:
		wear = clampf(w, 0.0, 1.0)
	for m: ShaderMaterial in _mats + _free_mats:
		if m.shader == SHADER:
			m.set_shader_parameter("paint", c)
			m.set_shader_parameter("wear", wear)


## The hulls in place of the tune's box (in the body frame: the Lean frame less the Lean node's offset).
func _collider() -> void:
	var box := vehicle.get_node_or_null("Box")
	if box != null:
		vehicle.remove_child(box)
		box.free()
	var names := ["HullLower", "HullUpper"]
	for k in (pack.hulls as Array).size():
		var pts := PackedVector3Array()
		for p: Vector3 in pack.hulls[k]:
			pts.append(p + offset + lean.position)
		var sh := ConvexPolygonShape3D.new()
		sh.points = pts
		sh.margin = HULL_MARGIN
		var cs := CollisionShape3D.new()
		cs.name = names[k] if k < names.size() else "Hull%d" % k
		cs.shape = sh
		vehicle.add_child(cs)
		hull_shapes.append(cs)


## A mount in the Lean frame: {pos, dir, colour}; {} when the pack has none of that name.
func mount(name: String) -> Dictionary:
	var m: Variant = (pack.mounts as Dictionary).get(name)
	if not (m is Dictionary):
		return {}
	var out := (m as Dictionary).duplicate()
	out["pos"] = (m.pos as Vector3) + offset
	return out


## The part's hinge pivot (or its box centre) in the Lean frame.
func pivot_of(id: String) -> Vector3:
	var p: Dictionary = pack.parts[id]
	var m: Dictionary = p.mount
	return ((m.pivot as Vector3) if m.has("pivot") else BodyPack.part_aabb(p).get_center()) + offset


## One part (and the parts mounted on it) as its own node about its hinge, hidden in the merged meshes. null for an
## unknown part. `exclude`: parts mounted on it left out of its meshes, with what is mounted on them (P2-337: a hanging
## part on a hanging parent has its own node).
func part_node(id: String, exclude: Array[String] = []) -> Node3D:
	if nodes.has(id):
		return nodes[id]
	if not (pack.parts as Dictionary).has(id):
		return null
	var ids: Array[String] = [id]
	ids.append_array(_mounted(id, exclude))
	for c in ids:
		_hidden[c] = true
	var piv := pivot_of(id)
	var n := Node3D.new()
	n.name = "Part_" + id
	n.position = piv
	for mi: MeshInstance3D in part_meshes(id, ids, _free_mats[0], _free_mats[1]):
		n.add_child(mi)
	parts_root.add_child(n)
	nodes[id] = n
	_apply_mask()
	return n


## The parts mounted on id, less `exclude` and what is mounted on those.
func _mounted(id: String, exclude: Array[String]) -> Array[String]:
	var out: Array[String] = []
	for c: String in pack.order:
		if str((pack.parts[c].mount as Dictionary).get("parent", "")) == id and not exclude.has(c):
			out.append(c)
			out.append_array(_mounted(c, exclude))
	return out


## The meshes of the parts `ids` about id's pivot (a body and a glass surface, on these materials): what part_node
## hangs and a fallen piece carries (P2-337 debris.gd). Both read the dents and cracks where the shut part is
## (`dent_shift`).
func part_meshes(id: String, ids: Array[String], body_mat: Material, glass_mat: Material) -> Array[MeshInstance3D]:
	var out: Array[MeshInstance3D] = []
	var bodies: Array[String] = []
	var glasses: Array[String] = []
	for c in ids:
		(glasses if bool(pack.parts[c].get("glass", false)) else bodies).append(c)
	var piv := pivot_of(id)
	for pair: Array in [[bodies, body_mat, "Body"], [glasses, glass_mat, "Glass"]]:
		var m := BodyPack.mesh(pack, pair[0], 0, pair[1], offset - piv, "pack_part_" + id)
		if m == null:
			continue
		if pair[2] == "Body" and dent_bake != null:
			m = dent_bake.slotted(m, dent_bake.part_slots(pair[0]))
		var mi := MeshInstance3D.new()
		mi.name = pair[2]
		mi.mesh = m
		if pair[2] == "Glass":
			mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		# its vertices are about the pivot: the dents (P2-336) and the cracks (P2-337), Lean frame, read them back where
		# the shut part is
		mi.set_instance_shader_parameter("dent_shift", piv)
		out.append(mi)
	return out


## Puts a part back into the merged meshes (frees its node; a part node hanging under it goes back to the root).
func rejoin(id: String) -> void:
	if not nodes.has(id):
		return
	var n: Node3D = nodes[id]
	nodes.erase(id)
	for c: Node in n.get_children():
		if nodes.values().has(c):
			n.remove_child(c)
			parts_root.add_child(c)
	n.get_parent().remove_child(n)
	n.free()
	_hidden.erase(id)
	for c in BodyPack.children(pack, id):
		if not nodes.has(c):
			_hidden.erase(c)
	_apply_mask()


## A heavy player level (an imported gentle pack, P2-344 round 2: `shadow_level` in the pack) casts its shadow from
## that lower level, pulled SHADOW_IN_M in along its normals: the 250,000 triangle level is not drawn again in every
## shadow cascade, and its thin trims cast no saw-tooth shadow on the panels under them. Same material, so an open
## part is hidden in the shadow too.
const SHADOW_IN_M := 0.015


func _shadow_body(pk: Dictionary, ids: Array, mat: Material) -> void:
	var lv := int(pk.get("shadow_level", 0))
	if lv <= 0:
		return
	var sm := BodyPack.mesh(pk, ids, lv, mat, offset, "pack_body_shadow")
	if sm == null:
		return
	var a := sm.surface_get_arrays(0)
	var v: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
	var n: PackedVector3Array = a[Mesh.ARRAY_NORMAL]
	for i in v.size():
		v[i] -= n[i] * SHADOW_IN_M
	a[Mesh.ARRAY_VERTEX] = v
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a, [], {}, Mesh.ARRAY_CUSTOM_RGBA8_UNORM << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT)
	m.surface_set_material(0, mat)
	m.resource_name = "pack_body_shadow"
	body.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var sh := MeshInstance3D.new()
	sh.name = "BodyShadow"
	sh.mesh = m
	sh.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_SHADOWS_ONLY
	lean.add_child(sh)


func _apply_mask() -> void:
	var v := _words(_hidden.keys() + gone.keys())
	for m in _mats:
		m.set_shader_parameter("part_hide", v)
	# the parts apart keep the gone ones hidden (a shattered pane in a swinging door, P2-337)
	var g := _words(gone.keys())
	for m in _free_mats:
		m.set_shader_parameter("part_hide", g)


func _words(ids: Array) -> Vector4i:
	var w := [0, 0, 0, 0]
	for id: String in ids:
		var ix := int(pack.parts[id].idx)
		w[ix / 30] = int(w[ix / 30]) | (1 << (ix % 30))
	return Vector4i(w[0], w[1], w[2], w[3])


## The parts gone from the car (P2-337: fallen or shattered, damage/breaking_parts.gd): hidden in every body mesh.
func set_gone(ids: Array[String]) -> void:
	gone.clear()
	for id in ids:
		gone[id] = true
	_apply_mask()


## Every body and glass material (merged and apart), the glass ones, the ones parts apart use.
func all_materials() -> Array[ShaderMaterial]:
	return _mats + _free_mats


func glass_materials() -> Array[ShaderMaterial]:
	return [_mats[1], _free_mats[1]]


func free_materials() -> Array[ShaderMaterial]:
	return _free_mats


## The head lamp spots of dead lamps (P2-337): {PoolLight_l: true} stays dark whatever the beams.
func set_pool_dead(d: Dictionary) -> void:
	pool_dead = d
	_light_pool()


## The part mask words as set on the merged materials.
func mask() -> Array:
	var v: Vector4i = _mats[0].get_shader_parameter("part_hide") if _mats[0].get_shader_parameter("part_hide") != null else Vector4i.ZERO
	return [v.x, v.y, v.z, v.w]


func hidden_ids() -> Array:
	return _hidden.keys()


## Opens a hinged part to amount 0..1 of its limits (0 shuts it: back into the merged meshes; a sliding door: slide_mount.gd).
## Answers {part, amount, angleDeg, hingeEdgeMm (the largest move of its vertices on the hinge line), hingeEdgeVerts, hingeEndsMm, nodes} or {error}.
func open(id: String, amount: float) -> Dictionary:
	if not (pack.parts as Dictionary).has(id):
		return {"error": "no part %s" % id}
	var m: Dictionary = pack.parts[id].mount
	if str(m.kind) == "slide": return SlideMount.open(self, id, clampf(amount, 0.0, 1.0))
	if str(m.kind) != "hinge": return {"error": "part %s is not hinged (%s)" % [id, m.kind]}
	var a := clampf(amount, 0.0, 1.0)
	var lim: Array = m.limits_deg
	var deg := lerpf(float(lim[0]), float(lim[1]), a)
	amounts[id] = a
	if a <= 0.0:
		rejoin(id)
		amounts.erase(id)
		return {"part": id, "amount": 0.0, "angleDeg": 0.0, "hingeEdgeMm": 0.0, "hingeEdgeVerts": 0, "hingeEndsMm": 0.0, "apart": false}
	var n := part_node(id)
	n.basis = Basis(m.axis as Vector3, deg_to_rad(deg))
	return _hinge_report(id, a, deg)


func _hinge_report(id: String, a: float, deg: float) -> Dictionary:
	var n: Node3D = nodes[id]
	var m: Dictionary = pack.parts[id].mount
	var piv := pivot_of(id)
	var ax: Vector3 = m.axis
	# the drawn node in the Lean frame (its real transform, not the one asked for)
	var xf := lean.global_transform.affine_inverse() * n.global_transform
	var worst := 0.0
	var count := 0
	var lo := INF
	var hi := -INF
	for p: Vector3 in (pack.parts[id].levels[0] as Dictionary).verts:
		var q := p + offset
		var d := q - piv
		var t := d.dot(ax)
		lo = minf(lo, t)
		hi = maxf(hi, t)
		if (d - ax * t).length() <= HINGE_EDGE_M:
			count += 1
			worst = maxf(worst, (xf * (q - piv)).distance_to(q))
	var ends := 0.0
	for t: float in [lo, hi]:
		var e := piv + ax * t
		ends = maxf(ends, (xf * (e - piv)).distance_to(e))
	return {"part": id, "amount": a, "angleDeg": snappedf(deg, 0.01), "hingeEdgeMm": snappedf(worst * 1000.0, 0.001),
		"hingeEdgeVerts": count, "hingeEndsMm": snappedf(ends * 1000.0, 0.001), "hingeLenM": snappedf(hi - lo, 0.001), "apart": true,
		"withParts": BodyPack.children(pack, id)}


## The head lamps' spots at their mounts (the lamp builder's light centre, parts/lamp.gd), facing the mount's dir.
func _make_pool() -> void:
	for side: String in ["l", "r"]:
		var m := mount("lamp_head_" + side)
		if m.is_empty():
			continue
		var sp := SpotLight3D.new()
		sp.name = "PoolLight_" + side
		sp.light_color = Color(1.0, 0.94, 0.82)
		sp.light_energy = 0.0
		sp.spot_range = POOL_RANGE
		sp.spot_angle = POOL_ANGLE
		sp.spot_attenuation = 0.9
		sp.shadow_enabled = false
		sp.visible = false
		lean.add_child(sp)
		var at: Vector3 = m.pos
		var d: Vector3 = (m.get("dir", Vector3.FORWARD) as Vector3).normalized()
		sp.transform = Transform3D(Basis.looking_at(d, Vector3.UP), at)
		pool.append(sp)


## The spots' energy from the beams (the low beam follows the night unless switched).
func _light_pool() -> void:
	if pool.is_empty():
		return
	var low := float(_lamps.lamp_low)
	if low < 0.0:
		low = smoothstep(0.4, 0.6, _night)
	var e := POOL_LOW * low + POOL_HIGH * float(_lamps.lamp_high)
	for sp in pool:
		var ee := 0.0 if pool_dead.has(str(sp.name)) else e
		sp.light_energy = ee
		sp.visible = ee > 0.01


## The night as the lamps read it (the kit_night global), polled.
func poll_night(dt: float, force := false) -> void:
	_poll -= dt
	if _poll > 0.0 and not force:
		return
	_poll = POOL_POLL_S
	var v := _read_night()
	if v != _night:
		_night = v
		_light_pool()


## The look's night share (the style runner's light, the value it sets as the kit_night global; a global's value is
## not read back at run time), 0 with no style.
func _read_night() -> float:
	var ga := vehicle.get_node_or_null("/root/GameArgs") if vehicle != null and vehicle.is_inside_tree() else null
	if ga == null:
		return 0.0
	var sr: Variant = ga.get("_style_runner")
	if not (sr is Object) or (sr as Object).get("style") == null:
		return 0.0
	var l: Variant = (sr.style as Object).get("light")
	if l is Dictionary:
		return clampf(float((l as Dictionary).get("night", 0.0)), 0.0, 1.0)
	if l is Object:
		return clampf(float((l as Object).get("night")), 0.0, 1.0)
	return 0.0


## The lamp states from the pedals and the gear (each sim tick of the player's car): brake lamps with the brake pedal
## going forward (or the throttle braking a car rolling back), the reverse lamp in reverse; low beam stays on the night
## global unless switched.
func drive(input: RefCounted, kmh: float) -> void:
	poll_night(1.0 / 60.0)
	var rev: bool = int(input.gear) < 0
	var brake: bool = (float(input.brake_in) > 0.05 and not rev) or (float(input.throttle_in) > 0.05 and kmh < -1.0)
	_lamp("lamp_brake", 1.0 if brake else 0.0)
	_lamp("lamp_reverse", 1.0 if rev else 0.0)
	step_indicators(1.0 / 60.0, float(input.steer))


## (P2-634) One tick of the indicators: the self cancel from the front wheels' angle (radians, right positive) and the
## blink onto the role 5 lamps. True when the lit lamps changed (the relay's tick).
func step_indicators(dt: float, steer := NAN) -> bool:
	if not ind.step(dt, steer):
		return false
	_lamp("lamp_ind_l", 1.0 if bool(ind.lit_l) else 0.0)
	_lamp("lamp_ind_r", 1.0 if bool(ind.lit_r) else 0.0)
	return true


## The light switches: low (-1 follows the night, 0 off, 1 on), high, hazard and fog (0 or 1). Answers the states.
func set_lamps(o: Dictionary) -> Dictionary:
	for k: String in _switch:
		if o.has(k):
			_switch[k] = float(o[k])
	# (P2-634) the hazards blink through the indicators (left and right together); `indicator` is the stalk
	if o.has("hazard"):
		ind.set_hazard(float(o.hazard) > 0.5)
	if o.has("indicator"):
		if str(o.indicator) != str(ind.state().side):
			ind.signal_side(str(o.indicator))
	step_indicators(0.0)
	_lamp("lamp_low", float(_switch.low))
	_lamp("lamp_high", float(_switch.high))
	_lamp("lamp_hazard", float(_switch.hazard))
	_lamp("lamp_fog", float(_switch.fog))
	poll_night(0.0, true)
	return lamps()


## The lamp states as set on the body material; lowAuto: the low beam follows the kit_night global (state().time.live
## night tells how much).
func lamps() -> Dictionary:
	var out := _lamps.duplicate()
	out["lowAuto"] = float(_lamps.lamp_low) < 0.0
	out["indicators"] = ind.state()
	out["pool"] = pool.map(func(sp: SpotLight3D) -> Dictionary: return {"name": str(sp.name), "energy": snappedf(sp.light_energy, 0.001), "visible": sp.visible})
	return out


func _lamp(k: String, v: float) -> void:
	if float(_lamps[k]) == v:
		return
	_lamps[k] = v
	for m: ShaderMaterial in _mats + _free_mats:
		m.set_shader_parameter(k, v)
	_light_pool()


## The body materials that draw dents (P2-336, damage/car_damage.gd): the merged body (its shadow mesh too) and the
## parts apart. Glass and lamps never dent.
func dent_materials() -> Array[ShaderMaterial]:
	return [_mats[0], _free_mats[0]]


## The stripe test material on the paint (section 8; the bay_zebra_* views).
func set_zebra(on: bool) -> void:
	for m: ShaderMaterial in [_mats[0], _free_mats[0]]:
		m.set_shader_parameter("zebra", on)


## Triangles and draw calls of the drawn body: the merged meshes and every part apart.
func stats() -> Dictionary:
	var calls := 0
	var tris := 0
	var meshes := 0
	for mi: MeshInstance3D in [body, glass] + _part_meshes():
		if mi.mesh == null:
			continue
		tris += BodyPack.tris({"idx": mi.mesh.surface_get_arrays(0)[Mesh.ARRAY_INDEX]}) if mi.mesh.get_surface_count() > 0 else 0
		meshes += 1
		if mi.is_visible_in_tree():
			calls += mi.mesh.get_surface_count()
	return {"bodyTris": tris, "bodyDrawCalls": calls, "bodyMeshes": meshes, "apart": nodes.keys(), "hidden": hidden_ids(), "mask": mask(),
		"glass": {"visible": glass.is_visible_in_tree(), "aabb": str(glass.get_aabb()), "verts": glass.mesh.surface_get_array_len(0) if glass.mesh != null else 0,
			"format": glass.mesh.surface_get_format(0) if glass.mesh != null else 0, "shader": str((_mats[1] as ShaderMaterial).shader.resource_path),
			"transparency": glass.transparency, "layers": glass.layers}}


func _part_meshes() -> Array[MeshInstance3D]:
	var out: Array[MeshInstance3D] = []
	for n in parts_root.find_children("*", "MeshInstance3D", true, false):
		out.append(n as MeshInstance3D)
	return out
