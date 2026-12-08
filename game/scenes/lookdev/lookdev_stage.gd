## The look-dev stage (P2-825, OWNER_EYE.md "How assets are made"): one asset library prop on a neutral stage, lit by
## the game's own day cycle, so every asset is judged in the same four lights before it is placed. Loaded with
## --scene=lookdev --asset=<id>[,<old id>] (game/core/game_args.gd); tools/look/lookdev.mjs runs it and draws the sheet,
## harness/verify/scripts/lookdev.js shoots it. Data: game/data/lookdev.json (the lights, the stage sizes).
## Per asset one stage, `compareStep` m apart along x: a mid grey floor (18 percent card), a strip of real street ground
## (library footpath pavers raised on the grey, a concrete kerb on the road side), the asset at the origin facing south
## (+Z), the grey and chrome balls and the 24 patch chart west of it, the 1.75 m figure east of it, one road lamp mast
## behind on the west. The light: the style runner restyles the Environment and the Sun from the day clock (the debug
## hook timeOfDay sets the hour); the shadow-only roof `lookdevshade_roof` (hidden but for the open shade light, shown
## by the stream layers hook) takes the sun off the stage and leaves the sky; the lamp is lit by the clock's night
## share each frame, as the props street lights its lamps.
## Light calibration (P2-831, game/render/light_cal.gd): the stage draws whatever the day curve gives at each hour; the
## calibration (--light-cal=on) moves the curve itself (sun, sky fill, exposure), and the stage reports its rig as
## `calibrated` then (the data's `rig`, `day_cycle`, otherwise).
extends Node3D

const Placer := preload("res://world/props/prop_placer.gd")
const Kinds := preload("res://world/props/prop_kinds.gd")
const PropLib := preload("res://world/props/prop_library.gd")
const Lib := preload("res://render/materials/material_library.gd")
const PM := preload("res://world/props/prop_mesh.gd")
const Refs := preload("res://scenes/lookdev/lookdev_refs.gd")
const LightCal := preload("res://render/light_cal.gd")
const Baked := preload("res://scenes/lookdev/lookdev_baked.gd")
const Kitrun := preload("res://scenes/lookdev/lookdev_kitrun.gd")
const Strip := preload("res://scenes/lookdev/lookdev_strip.gd")
const Stack := preload("res://scenes/lookdev/lookdev_stack.gd")
const DATA := "res://data/lookdev.json"
## The asset with no --asset arg.
const DEFAULT_ASSET := "handcart"
## (P2-1034) cp_colonnade_bay: its ceiling's height over the model's origin (4.95 - 4.10 m) and the fitting's place out
## from the shop face, midway to the beam's back (tools/assets/blender_models/cp_colonnade_bay.py AXIS - BEAM_D)
const BAY_FOOT := 0.85
const BAY_MID := 1.56
## The least distance (m) from the asset's middle to the inner edge of the refs' and the figure's gap.
const REF_MIN_X := 1.35

## What was built, for the log and the tests: {assets: [{id, at, aabb}], rig}.
var stats := {}
var _lamps: Array[SpotLight3D] = []
var _lamp_energy := 0.0
var _night := -1.0


func _ready() -> void:
	var d: Variant = JSON.parse_string(FileAccess.get_file_as_string(DATA))
	if not (d is Dictionary):
		push_warning("lookdev: %s does not parse" % DATA)
		return
	var st: Dictionary = d.stage
	_environment()
	_floor(st, ids().size(), float(d.compareStep))
	# (P2-831) the light calibration on (--light-cal=on): the sheet's rig is `calibrated`
	stats = {"rig": "calibrated" if LightCal.on else str(d.get("rig", "day_cycle")), "assets": []}
	var k := 0
	for id: String in ids():
		var at := Vector3(float(k) * float(d.compareStep), 0.0, 0.0)
		(stats.assets as Array).append(_stage(id, at, st))
		k += 1
	_shade_roof(st.shadeRoof, ids().size(), float(d.compareStep))
	for a: Dictionary in stats.assets:
		print("lookdev: %s at x %.0f, size %s (rig %s)" % [a.id, a.at[0], a.size, stats.rig])


## The asset ids from --asset (comma separated), else DEFAULT_ASSET.
static func ids() -> Array[String]:
	var out: Array[String] = []
	var tree := Engine.get_main_loop() as SceneTree
	var args: Node = tree.root.get_node_or_null("GameArgs") if tree != null else null
	var raw := str(args.get("asset")) if args != null else ""
	for s in raw.split(",", false):
		if s.strip_edges() != "":
			out.append(s.strip_edges())
	if out.is_empty():
		out.append(DEFAULT_ASSET)
	return out


func _process(_dt: float) -> void:
	var clock := get_node_or_null("/root/DayClock")
	var h: float = float(clock.get("hour")) if clock != null else 12.0
	var night := clampf(maxf(inverse_lerp(18.4, 19.8, h), inverse_lerp(6.2, 4.8, h)), 0.0, 1.0)
	if absf(night - _night) < 0.001:
		return
	_night = night
	PropLib.set_night(night)
	for l in _lamps:
		l.light_energy = _lamp_energy * night
		l.visible = night > 0.01


# ------------------------------------------------------------------ the place


func _environment() -> void:
	var env := Environment.new()
	var sky := Sky.new()
	sky.sky_material = ProceduralSkyMaterial.new()
	env.background_mode = Environment.BG_SKY
	env.sky = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	env.reflected_light_source = Environment.REFLECTION_SOURCE_SKY
	var we := WorldEnvironment.new()
	we.name = "Environment"
	we.environment = env
	add_child(we)
	var sun := DirectionalLight3D.new()
	sun.name = "Sun"
	sun.rotation = Vector3(deg_to_rad(-58), deg_to_rad(-35), 0)
	sun.shadow_enabled = true
	sun.directional_shadow_max_distance = 120.0
	add_child(sun)
	var cam := Camera3D.new()
	cam.name = "Camera"
	cam.fov = 50.0
	cam.near = 0.05
	cam.far = 1500.0
	cam.position = Vector3(0.0, 1.6, 3.0)
	add_child(cam)
	cam.look_at(Vector3(0.0, 0.6, 0.0))
	cam.current = true


## The mid grey floor under every stage, one flat collider under all of it.
func _floor(st: Dictionary, n: int, step: float) -> void:
	var half := float(st.floorHalf)
	var g := float(st.floorSrgb) / 255.0
	var plane := PlaneMesh.new()
	plane.size = Vector2(half * 2.0 + step * float(n - 1), half * 2.0)
	var mi := MeshInstance3D.new()
	mi.name = "lookdev_floor"
	mi.mesh = plane
	mi.material_override = Refs.matte(Color(g, g, g), 0.92)
	mi.position = Vector3(step * float(n - 1) * 0.5, 0.0, 0.0)
	add_child(mi)
	var body := StaticBody3D.new()
	body.name = "FloorBody"
	var cs := CollisionShape3D.new()
	var bx := BoxShape3D.new()
	bx.size = Vector3(plane.size.x, 0.4, plane.size.y)
	cs.shape = bx
	cs.position = Vector3(mi.position.x, -0.2, 0.0)
	body.add_child(cs)
	add_child(body)


## One stage at `o`: the street strip, the asset on it, the references and the lamp. Returns {id, at, size, aabb}.
func _stage(id: String, o: Vector3, st: Dictionary) -> Dictionary:
	var sp: Dictionary = st.strip
	var top := float(sp.top)
	_strip(o, sp)
	var xf := Transform3D(Basis(Vector3.UP, PI), o + Vector3(0.0, top, 0.0))
	var bake := Baked.parse(id)
	var run := Kitrun.parse(id)
	var stack := Stack.parse(id)
	# (P2-1011) a fitting that hangs under a ceiling (Kinds.CEILING_PIVOT) hangs at its MOUNT_Y under a slab
	var hung := _ceiling(id, o + Vector3(0.0, top, 0.0))
	if hung > 0.0:
		xf.origin.y += hung
	var root: Node3D
	# (P2-1039) the wire mass street strip: framed by its middle pole (the refs and the figure beside it)
	var strip := Strip.parse(id)
	var framed := AABB()
	if strip != "":
		root = Node3D.new()
		root.name = "Asset_%s" % id
		add_child(root)
		var built := Strip.build(strip, o)
		if not built.is_empty():
			root.add_child(built.node)
			framed = AABB((built.middle as Vector3) + Vector3(-0.6, 0.0, -0.6), Vector3(1.2, 9.0, 1.2))
	elif not run.is_empty():
		# (P2-836) a run of the piece kit that holds the kind, each piece its Blender bake
		root = Node3D.new()
		root.name = "Asset_%s" % id
		add_child(root)
		var kit_run := Kitrun.build(str(run.kind), str(run.state))
		if kit_run != null:
			kit_run.transform = xf
			root.add_child(kit_run)
	elif not stack.is_empty():
		# (P2-1060) a storey bay's bake stacked into a facade, bays across by storeys
		root = Node3D.new()
		root.name = "Asset_%s" % id
		add_child(root)
		var stacked := Stack.build(str(stack.kind), str(stack.state))
		if stacked != null:
			stacked.transform = xf
			root.add_child(stacked)
	elif not bake.is_empty():
		# (P2-830) a Blender bake of a kind, from its bake folder
		root = Node3D.new()
		root.name = "Asset_%s" % id
		add_child(root)
		var model := Baked.load_node(str(bake.kind), str(bake.state))
		if model != null:
			model.transform = xf
			root.add_child(model)
	else:
		# (P2-1004) `<kind>__wear_<state>`: a library kind whose model is Blender-made, drawn in that wear state
		var kid := id
		var wear := ""
		var w := id.find("__wear_")
		if w > 0:
			kid = id.substr(0, w)
			wear = id.substr(w + "__wear_".length())
		var known := Kinds.script_of(kid) != null
		if not known:
			push_warning("lookdev: '%s' is not an asset library prop kind (game/world/props/kinds/)" % kid)
		root = Placer.place(self, [{"id": kid, "xf": xf, "wear": wear}] if known else [], "Asset_%s" % id, "asset")
	var box := framed if framed.size != Vector3.ZERO else _aabb(root)
	if box.size == Vector3.ZERO:
		box = AABB(o + Vector3(-0.5, top, -0.5), Vector3(1.0, 1.0, 1.0))
	var gap := float(st.refGap)
	# (at least REF_MIN_X out from the middle: nearer, a small asset's refs and figure stand in the 3 m cameras' path)
	var west := minf(box.position.x, o.x - REF_MIN_X) - gap
	var east := maxf(box.end.x, o.x + REF_MIN_X) + gap
	# the balls and the chart west of the asset, the figure east, both a little behind its middle (`refZ`): in the
	# front, back and 10 m cells, in the background of the three quarter cells, never between a 3 m camera and the asset
	var rz := o.z + float(st.refZ)
	var balls := Refs.balls(float(st.ballD), float(st.ballY), int(st.floorSrgb))
	balls.position = Vector3(west - 0.2, top, rz)
	add_child(balls)
	var chart := Refs.chart(float(st.ballY))
	chart.position = Vector3(west - 0.8, top, rz)
	add_child(chart)
	var fig := Refs.figure(float(st.figureM), deg_to_rad(200.0))
	fig.position = Vector3(east + 0.3, top, rz)
	add_child(fig)
	# (P2-1039) on the strip the mast stands mid bay, off the poles (a pole never stands beside a lamp)
	var lamp_x := o.x - 13.0 if strip != "" else minf(o.x + float(st.lamp.at[0]), west - 1.0)
	_lamp(st.lamp, Vector3(lamp_x, top, o.z + float(st.lamp.at[1])))
	var size := box.size
	return {"id": id, "at": [o.x, o.y, o.z], "size": [snappedf(size.x, 0.01), snappedf(size.y, 0.01), snappedf(size.z, 0.01)],
		"aabb": [box.position.x, box.position.y, box.position.z, box.end.x, box.end.y, box.end.z]}


## (P2-1011) The mount height of a ceiling fitting's kind (0 for any other asset), with a stand-in of the ceiling it
## hangs from over `at`: a 2.3 by 3.5 m slab of the colonnade walk's whitewashed ceiling (cp_colonnade_bay's interval).
func _ceiling(id: String, at: Vector3) -> float:
	var kid := id
	for sep: String in ["__bake", "__wear_", "__kitrun_", "__strip_", "__stack_"]:
		var i := kid.find(sep)
		if i > 0:
			kid = kid.substr(0, i)
	var sc := Kinds.script_of(kid)
	if sc == null:
		return 0.0
	var c := sc.get_script_constant_map()
	if str(c.get("PIVOT", "")) != Kinds.CEILING_PIVOT:
		return 0.0
	var y := float(c.get("MOUNT_Y", 3.0))
	# (P2-1034) a CP fitting hangs under the CP kit's own ceiling: one colonnade bay (cp_colonnade_bay's Blender bake,
	# its old wear: the walk's whitewash stained and knocked through), the lamp midway between the shop face and the
	# beam, its road side toward -Z; the plain slab only when the bay has no model
	if kid.begins_with("cp_") and _bay(at, y):
		return y
	var slab := MeshInstance3D.new()
	slab.name = "Ceiling"
	var bm := BoxMesh.new()
	bm.size = Vector3(2.3, 0.25, 3.5)
	var m := StandardMaterial3D.new()
	m.albedo_color = Color("#c8c3be")
	m.roughness = 0.92
	bm.material = m
	slab.mesh = bm
	slab.position = at + Vector3(0.0, y + 0.125, 0.0)
	add_child(slab)
	return y


## (P2-1034) One colonnade bay over `at` with its ceiling face at `y` (its origin on the shop face, BAY_FOOT under the
## ceiling, the fitting BAY_MID out from the shop face). False when the bay has no model.
func _bay(at: Vector3, y: float) -> bool:
	var bay := PropLib.kind("cp_colonnade_bay", true)
	if bay.is_empty():
		return false
	var mi := MeshInstance3D.new()
	mi.name = "Ceiling"
	mi.mesh = bay.lods[0]
	mi.position = at + Vector3(0.0, y - BAY_FOOT, BAY_MID)
	add_child(mi)
	mi.set_instance_shader_parameter("state", 2)
	return true


## The street strip: library footpath pavers raised `top` on the grey, a concrete kerb along its road (south) edge.
func _strip(o: Vector3, sp: Dictionary) -> void:
	var top := float(sp.top)
	var x: Array = sp.x
	var z: Array = sp.z
	var kz: Array = sp.kerbZ
	var m := PM.new()
	m.use(str(sp.surface))
	m.box(o + Vector3(float(x[0]), -0.1, float(z[0])), o + Vector3(float(x[1]), top, float(z[1])), 0.0)
	m.use(str(sp.kerb))
	m.box(o + Vector3(float(x[0]), -0.1, float(kz[0])), o + Vector3(float(x[1]), top, float(kz[1])), 0.02)
	var mesh := m.mesh()
	for k in mesh.get_surface_count():
		var sid := mesh.surface_get_name(k)
		if Lib.entry(sid).has("surface"):
			mesh.surface_set_material(k, Lib.surface(sid))
		else:
			mesh.surface_set_material(k, Refs.matte(Color(0.55, 0.55, 0.53)))
	var mi := MeshInstance3D.new()
	mi.name = "lookdev_strip"
	mi.mesh = mesh
	add_child(mi)


## The road mast (a library lamp kind) and one SpotLight under the head named by `head`, lit by the night share.
func _lamp(lp: Dictionary, at: Vector3) -> void:
	var id := str(lp.id)
	Placer.place(self, [{"id": id, "xf": Transform3D(Basis.IDENTITY, at)}], "Lamp", "lamp")
	var c := Kinds.script_of(id).get_script_constant_map() if Kinds.script_of(id) != null else {}
	var heads: Array = c.get("LIGHTS", [Vector3(0.0, 6.0, 0.0)])
	var local: Vector3 = heads[clampi(int(lp.get("head", 0)), 0, heads.size() - 1)]
	var col: Array = lp.colour
	var l := SpotLight3D.new()
	l.name = "LookdevLamp"
	l.light_color = Color(float(col[0]), float(col[1]), float(col[2]))
	l.spot_range = float(lp.range)
	l.spot_angle = float(lp.angle)
	l.spot_attenuation = 1.0
	l.shadow_enabled = true
	l.visible = false
	# pointing straight down from just under the lens
	l.transform = Transform3D(Basis(Vector3.RIGHT, -PI * 0.5), at + local + Vector3(0.0, -0.12, 0.0))
	_lamp_energy = float(lp.energy)
	add_child(l)
	_lamps.append(l)


## A shadow-only roof over every stage (never drawn in a camera): hidden, shown for the open shade light.
func _shade_roof(r: Dictionary, n: int, step: float) -> void:
	var half := float(r.half)
	var b := BoxMesh.new()
	b.size = Vector3(half * 2.0 + step * float(n - 1), 0.2, half * 2.0)
	var mi := MeshInstance3D.new()
	mi.name = "lookdevshade_roof"
	mi.mesh = b
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_SHADOWS_ONLY
	mi.position = Vector3(step * float(n - 1) * 0.5, float(r.y), float(r.z))
	mi.visible = false
	add_child(mi)


## The world box round every drawn level under `root` ({} size when nothing was drawn).
static func _aabb(root: Node) -> AABB:
	var out := AABB()
	var first := true
	for n: Node in root.find_children("*", "GeometryInstance3D", true, false):
		var g := n as GeometryInstance3D
		var b := g.global_transform * g.get_aabb()
		out = b if first else out.merge(b)
		first = false
	return out
