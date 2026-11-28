## High-voltage lines, telecom towers and rooftop poles of the city (P2-658), from game/data/power_telecom.json
## (node tools/infra/power.mjs: the OSM lines and masts through the layout warp, stood on the composite tiles).
## Per kind one MultiMesh of near lattices (a box per member, within NEAR_M of the eye) and one of far cards (the same
## lattice drawn into a mipmapped image on two crossed cards, so a tower far off is a soft silhouette that never
## shimmers); the split is made on the CPU every few frames, so each tower keeps the level of its own distance. Every
## conductor and earth wire of the city is one mesh (power_wire.gdshader: a ribbon facing the eye, at least a pixel
## wide, its sag a parabola from insulator end to insulator end). The tower legs are solid (one static body, a box per
## leg foot). Beacons on the tall tops go to render/beacons.gd (the sites the tool picked, within the owner's limit).
extends Node3D

const Meshes := preload("res://world/infra/power_meshes.gd")
const DATA := "res://data/power_telecom.json"
const WIRE_SHADER := preload("res://world/infra/power_wire.gdshader")
## a lattice nearer than this (m) is the full mesh, else its card
const NEAR_M := 170.0
## rooftop poles show within this (m)
const ROOF_M := 750.0
## wire points per span
const WIRE_SEG := 18
## the conductor radius by kind (m), the earth wire's
const WIRE_R := {"hv400": 0.016, "hv220": 0.014, "hv132": 0.012}
const EARTH_R := 0.006
## the solid foot of a leg: a box this high (m)
const LEG_BOX_H := 5.0
const STEP := 6

## kind -> {near: MultiMesh, far: MultiMesh, xf: Array[Transform3D], pos: PackedVector3Array}
var kinds := {}
var roof_mm: MultiMesh = null
var roof_xf: Array[Transform3D] = []
var wires: MeshInstance3D = null
var body := RID()
var counts := {}
var file_hash := ""
var wire_points := 0
var near_now := 0
var far_now := 0
var roof_now := 0
var build_ms := 0
var _frame := 0
var _towers: Array = []
var _telecom: Array = []


## The city's power node (world_stream.gd setup): only with the landmarks built, on the composite city (the data
## stands on its tiles) and without `--style-off=power`; null otherwise. state().world.power reads its info().
static func city(stream: Node3D, beacons: Node, index: RefCounted, build_landmarks: bool, off: String) -> Node3D:
	var composite := str(index.get("composite_hash"))
	if not build_landmarks or composite == "" or "power" in off.split(","):
		return null
	return attach(stream, beacons, composite)


## A power node under `parent`, its beacon sites given to `beacons` (may be null). Null when the data file is missing.
static func attach(parent: Node3D, beacons: Node, composite_hash := "") -> Node3D:
	if not FileAccess.file_exists(DATA):
		return null
	var p: Node3D = load("res://world/infra/power_lines.gd").new()
	p.name = "PowerLines"
	parent.add_child(p)
	p.call("setup", beacons, composite_hash)
	return p


func setup(beacons: Node, composite_hash: String) -> void:
	var t0 := Time.get_ticks_msec()
	var d: Variant = JSON.parse_string(FileAccess.get_file_as_string(DATA))
	if not (d is Dictionary):
		push_warning("power: %s does not parse" % DATA)
		return
	var data: Dictionary = d
	file_hash = str(data.get("compositeHash", ""))
	if composite_hash != "" and file_hash != composite_hash:
		push_warning("power: %s was made on composite %s, the city is %s (node tools/infra/power.mjs)" % [DATA, file_hash, composite_hash])
	counts = data.get("counts", {})
	var pylons: Dictionary = data.get("pylons", {})
	var tel: Dictionary = data.get("telecomKinds", {})
	_towers = data.get("towers", [])
	_telecom = data.get("telecom", [])
	var used := {}
	for t: Array in _towers + _telecom:
		used[str(t[0])] = true
	for kid: String in used:
		var members: Array
		var dishes := []
		var h := 0.0
		var half := 0.0
		var base := 0.0
		if pylons.has(kid):
			var k: Dictionary = pylons[kid]
			members = Meshes.pylon_members(k)
			h = float(k.h)
			for a: Array in k.arms:
				half = maxf(half, float(a[1]) + 0.3)
			base = float(k.base)
		elif tel.has(kid):
			var k: Dictionary = tel[kid]
			var md := Meshes.telecom_members(k)
			members = md[0]
			dishes = md[1]
			h = float(k.h) + 3.2
			half = float(k.base) * 0.5 + 0.3
			base = float(k.base)
		else:
			continue
		var card: Array = Meshes.far_card(members, h, half)
		kinds[kid] = {"near": _mm(Meshes.near_mesh(members, dishes), _steel(), true), "far": _mm(card[0], _card(card[1]), false),
			"xf": [], "pos": PackedVector3Array(), "base": base, "pylon": pylons.has(kid), "attach": Meshes.pylon_attach(pylons[kid]) if pylons.has(kid) else PackedVector3Array(),
			"k": pylons.get(kid, {})}
	for t: Array in _towers + _telecom:
		var row: Dictionary = kinds.get(str(t[0]), {})
		if row.is_empty():
			continue
		var xf := Transform3D(Basis(Vector3.UP, float(t[4])), Vector3(float(t[1]), float(t[2]), float(t[3])))
		(row.xf as Array).append(xf)
		# a packed array read out of a dictionary is a copy: write it back
		var ps: PackedVector3Array = row.pos
		ps.append(xf.origin)
		row.pos = ps
	_wires(data.get("spans", []))
	_roofs(data.get("roof", []), float(data.get("roofPoleH", 6.5)))
	_solid()
	if beacons != null and beacons.has_method("add_site"):
		for b: Dictionary in data.get("beacons", []):
			var ls := PackedVector3Array()
			for p: Array in b.lamps:
				ls.append(Vector3(float(p[0]), float(p[1]), float(p[2])))
			beacons.call("add_site", str(b.kind), ls, str(b.mode) == "steady", float(b.phase))
	build_ms = Time.get_ticks_msec() - t0


func _steel() -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.resource_name = "power_steel"
	m.vertex_color_use_as_albedo = true
	m.roughness = 0.55
	m.metallic = 0.35
	return m


func _card(tex: Texture2D) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.resource_name = "power_card"
	m.albedo_texture = tex
	m.albedo_color = Color(0.8, 0.82, 0.83)
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	m.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	m.roughness = 0.7
	m.disable_receive_shadows = true
	return m


func _mm(mesh: Mesh, mat: Material, shadows: bool) -> MultiMesh:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = mesh
	var inst := MultiMeshInstance3D.new()
	inst.multimesh = mm
	inst.material_override = mat
	inst.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if shadows else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	inst.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
	add_child(inst)
	return mm


## Every wire of every span in one mesh: per span the conductor ends of both towers (the arm sides matched, so no two
## phases cross), a parabola of the span's sag share under the chord.
func _wires(spans: Array) -> void:
	var verts := PackedVector3Array()
	var tans := PackedFloat32Array()
	var uvs := PackedVector2Array()
	var idx := PackedInt32Array()
	for s: Array in spans:
		var a: Array = _towers[int(s[0])]
		var b: Array = _towers[int(s[1])]
		var row: Dictionary = kinds.get(str(a[0]), {})
		if row.is_empty():
			continue
		var at: PackedVector3Array = row.attach
		var k: Dictionary = row.k
		var xa := Transform3D(Basis(Vector3.UP, float(a[4])), Vector3(float(a[1]), float(a[2]), float(a[3])))
		var xb := Transform3D(Basis(Vector3.UP, float(b[4])), Vector3(float(b[1]), float(b[2]), float(b[3])))
		var flip := xa.basis.x.dot(xb.basis.x) < 0.0
		var L := Vector2(xb.origin.x - xa.origin.x, xb.origin.z - xa.origin.z).length()
		var sag := float(s[2]) * L if s.size() > 2 else 0.03 * L
		var n_earth := (k.earth as Array).size()
		for i in at.size():
			var la := at[i]
			var lb := Vector3(-la.x, la.y, la.z) if flip else la
			var pa := xa * la
			var pb := xb * lb
			var earth := i >= at.size() - n_earth
			var r := EARTH_R if earth else float(WIRE_R.get(str(a[0]), 0.014))
			var ws := sag * (0.8 if earth else 1.0)
			var base := verts.size()
			for j in WIRE_SEG + 1:
				var t := float(j) / WIRE_SEG
				var p := pa.lerp(pb, t) - Vector3(0.0, 4.0 * ws * t * (1.0 - t), 0.0)
				var tg := (pb - pa) - Vector3(0.0, 4.0 * ws * (1.0 - 2.0 * t), 0.0)
				for sd: float in [-1.0, 1.0]:
					verts.append(p)
					var tn := tg.normalized()
					tans.append_array([tn.x, tn.y, tn.z])
					uvs.append(Vector2(sd, r))
			for j in WIRE_SEG:
				var q := base + j * 2
				idx.append_array([q, q + 1, q + 2, q + 1, q + 3, q + 2])
	wire_points = verts.size() / 2
	if verts.is_empty():
		return
	var arr := []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = verts
	arr[Mesh.ARRAY_TEX_UV] = uvs
	# the wire direction in CUSTOM0 at full float (a compressed NORMAL turned some ribbon quads into bow ties far off)
	arr[Mesh.ARRAY_CUSTOM0] = tans
	arr[Mesh.ARRAY_INDEX] = idx
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr, [], {}, Mesh.ARRAY_CUSTOM_RGB_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT)
	var mat := ShaderMaterial.new()
	mat.shader = WIRE_SHADER
	wires = MeshInstance3D.new()
	wires.name = "PowerWires"
	wires.mesh = mesh
	wires.material_override = mat
	wires.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	wires.extra_cull_margin = 16.0
	add_child(wires)


func _roofs(list: Array, h: float) -> void:
	if list.is_empty():
		return
	var md := Meshes.roof_members(h)
	roof_mm = _mm(Meshes.near_mesh(md[0], md[1]), _steel(), true)
	for r: Array in list:
		roof_xf.append(Transform3D(Basis(Vector3.UP, float(r[3])), Vector3(float(r[0]), float(r[1]), float(r[2]))))


## The legs: one static body, a box per leg foot of every lattice (pylon and telecom).
func _solid() -> void:
	body = PhysicsServer3D.body_create()
	PhysicsServer3D.body_set_mode(body, PhysicsServer3D.BODY_MODE_STATIC)
	PhysicsServer3D.body_set_collision_layer(body, 1)
	PhysicsServer3D.body_set_collision_mask(body, 0)
	var shapes := {}
	for kid: String in kinds:
		var row: Dictionary = kinds[kid]
		var leg := 0.6 if bool(row.pylon) else 0.4
		var box := BoxShape3D.new()
		box.size = Vector3(leg, LEG_BOX_H, leg)
		shapes[kid] = box
		var hb := float(row.base) * 0.5
		for xf: Transform3D in row.xf:
			for c: Vector3 in [Vector3(-hb, 0, -hb), Vector3(hb, 0, -hb), Vector3(hb, 0, hb), Vector3(-hb, 0, hb)]:
				# the leg leans in: the box stands a little inside the foot, its middle half way up
				var at: Vector3 = c * 0.95 + Vector3(0.0, LEG_BOX_H * 0.5, 0.0)
				PhysicsServer3D.body_add_shape(body, box.get_rid(), xf * Transform3D(Basis.IDENTITY, at))
	set_meta("shapes", shapes)  # keeps the shapes alive with the node
	if is_inside_tree():
		PhysicsServer3D.body_set_space(body, get_world_3d().space)


func _exit_tree() -> void:
	if body.is_valid():
		PhysicsServer3D.free_rid(body)
		body = RID()


func _process(_delta: float) -> void:
	_frame += 1
	if _frame % STEP != 1:
		return
	var cam := get_viewport().get_camera_3d()
	if cam == null:
		return
	split(cam.global_position)


## Near lattices within NEAR_M of the eye, cards beyond; rooftop poles within ROOF_M.
func split(eye: Vector3) -> void:
	near_now = 0
	far_now = 0
	for kid: String in kinds:
		var row: Dictionary = kinds[kid]
		var nb := PackedFloat32Array()
		var fb := PackedFloat32Array()
		var xs: Array = row.xf
		var ps: PackedVector3Array = row.pos
		for i in ps.size():
			var xf: Transform3D = xs[i]
			(nb if ps[i].distance_to(eye) < NEAR_M else fb).append_array(_row(xf))
		_fill(row.near, nb)
		_fill(row.far, fb)
		near_now += nb.size() / 12
		far_now += fb.size() / 12
	if roof_mm != null:
		var rb := PackedFloat32Array()
		for xf in roof_xf:
			if xf.origin.distance_to(eye) < ROOF_M:
				rb.append_array(_row(xf))
		_fill(roof_mm, rb)
		roof_now = rb.size() / 12


static func _row(xf: Transform3D) -> PackedFloat32Array:
	var b := xf.basis
	return PackedFloat32Array([b.x.x, b.y.x, b.z.x, xf.origin.x, b.x.y, b.y.y, b.z.y, xf.origin.y, b.x.z, b.y.z, b.z.z, xf.origin.z])


static func _fill(mm: MultiMesh, buf: PackedFloat32Array) -> void:
	var n := buf.size() / 12
	if mm.instance_count != n:
		mm.instance_count = n
	if n > 0:
		mm.buffer = buf


## The report (state().world.power): the placement counts, what is drawn now, the build cost.
func info() -> Dictionary:
	var by := {}
	for kid: String in kinds:
		by[kid] = (kinds[kid].pos as PackedVector3Array).size()
	return {"file": DATA, "compositeHash": file_hash, "kinds": by, "towers": _towers.size(), "telecom": _telecom.size(), "roof": roof_xf.size(),
		"wirePoints": wire_points, "near": near_now, "far": far_now, "roofNear": roof_now, "buildMs": build_ms,
		"hvTowers": counts.get("hvTowers", 0), "lineKm": counts.get("lineKm", 0), "beacons": counts.get("beacons", 0)}


## The lattices within r of [x, z] (the support check and the shots): [kind, foot [x, y, z], yaw].
func near(x: float, z: float, r: float) -> Array:
	var out := []
	for t: Array in _towers + _telecom:
		if Vector2(float(t[1]) - x, float(t[3]) - z).length() <= r:
			out.append([t[0], [t[1], t[2], t[3]], t[4]])
	return out
