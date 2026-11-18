## The props test street (P2-155): one of each library prop kind on a Chowk walk, drawn from the asset library the way
## the city will draw them (prop_placer.gd: one MultiMesh per kind and level, their collision), so their look, scale and
## cost are judged in one quiet place. The layout is data (game/data/props_street.json, also read by the shot jobs):
## a walk of red sandstone flags raised on a sandstone kerb, the Chowk's sandstone carriageway, a fort-side precinct
## wall, open ground round it,
## and the kit reference figure (1.74 m, game/scenes/standin/kit.gd hero_character) beside each prop. The look is the
## game's (the style runner restyles the environment, the sun and the stand-in road and kerb materials); lamps light at
## night from the day clock. Loaded with debug load('props') or --scene=props (game/core/game_args.gd SCENES).
extends Node3D

const Placer := preload("res://world/props/prop_placer.gd")
const Kinds := preload("res://world/props/prop_kinds.gd")
const PropLib := preload("res://world/props/prop_library.gd")
const Lib := preload("res://render/materials/material_library.gd")
const PM := preload("res://world/props/prop_mesh.gd")
const Kit := preload("res://scenes/standin/kit.gd")
const Geo := preload("res://scenes/standin/geo.gd")
const LAYOUT := "res://data/props_street.json"
## Chowk sandstone flags (paving), the kerb and precinct wall stone, as drawn (sRGB).
const FLAGS := Color("#a7705e")
const FLAGS2 := Color("#956150")

var stats := {}


func _ready() -> void:
	var t0 := Time.get_ticks_msec()
	var d: Variant = JSON.parse_string(FileAccess.get_file_as_string(LAYOUT))
	if not (d is Dictionary):
		push_warning("props street: %s does not parse" % LAYOUT)
		return
	_environment()
	_ground(d)
	var items := []
	var figures := []
	for it: Dictionary in d.items:
		var at: Array = it.at
		var p := Vector3(float(at[0]), float(d.walk.top), float(at[1]))
		var id := str(it.id)
		var basis := Basis(Vector3.UP, deg_to_rad(float(it.yaw)))
		var c := Kinds.script_of(id).get_script_constant_map()
		if c.has("ON"):
			# a plant in its pot: the pot first, the plant on the pot's soil
			items.append({"id": str(c.ON), "xf": Transform3D(basis, p)})
			p.y += float(Kinds.script_of(str(c.ON)).get_script_constant_map().get("SOIL_Y", 0.0))
		if c.has("BED"):
			items.append_array(_bed(p, c.BED, id, float(it.yaw)))
		else:
			items.append({"id": id, "xf": Transform3D(basis, p)})
		var w: float = float((it.size as Array)[0])
		# (east of the prop and a little behind it: in the frame of the front and context views, out of the way of
		# the three quarter and close views, which hide the figures)
		figures.append(Vector3(p.x + w * 0.5 + 0.6, float(d.walk.top), p.z - 0.5))
	var props := Placer.place(self, items)
	stats["props"] = items.size()
	stats["drawn"] = props.get_child_count()
	# the walk's own lamps along its back (context, and every prop's light at night); not in the props A/B
	var ctx := []
	var cd: Dictionary = d.get("context", {})
	if not cd.is_empty():
		var x := float(cd.from)
		while x <= float(d.walk.x[1]) - 4.0:
			ctx.append({"id": str(cd.id), "xf": Transform3D(Basis(Vector3.UP, deg_to_rad(90.0)), Vector3(x, float(d.walk.top), float(cd.z)))})
			x += float(cd.every)
		Placer.place(self, ctx, "Context", "context")
	_figures(figures, float(d.figure.yaw))
	_night_lights(items + ctx)
	print("props street: built %d props in %d ms" % [items.size(), Time.get_ticks_msec() - t0])


# ------------------------------------------------------------------ the place


func _environment() -> void:
	var env := Environment.new()
	var sky := Sky.new()
	sky.sky_material = ProceduralSkyMaterial.new()
	env.background_mode = Environment.BG_SKY
	env.sky = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	var we := WorldEnvironment.new()
	we.name = "Environment"
	we.environment = env
	add_child(we)
	var sun := DirectionalLight3D.new()
	sun.name = "Sun"
	sun.rotation = Vector3(deg_to_rad(-58), deg_to_rad(-35), 0)
	sun.shadow_enabled = true
	sun.directional_shadow_max_distance = 220.0
	add_child(sun)
	var cam := Camera3D.new()
	cam.name = "Camera"
	cam.fov = 65.0
	cam.near = 0.05
	cam.far = 1500.0
	cam.position = Vector3(-6.0, 1.7, 9.0)
	add_child(cam)
	cam.look_at(Vector3(6.0, 0.8, 1.0))
	cam.current = true


## The walk, kerb, carriageway, wall and open ground: library surfaces, one flat collider under all of it.
func _ground(d: Dictionary) -> void:
	var top := float(d.walk.top)
	var x0 := float(d.walk.x[0])
	var x1 := float(d.walk.x[1])
	var m := PM.new()
	m.use("paving_stone_flags")
	m.box(Vector3(x0, -0.2, float(d.walk.z[0])), Vector3(x1, top, float(d.walk.z[1])), 0.0)
	m.use("stone_sandstone_red")
	m.box(Vector3(x0, -0.2, float(d.kerb.z[0])), Vector3(x1, top, float(d.kerb.z[1])), 0.02)
	var wz: Array = d.wall.z
	var wh := float(d.wall.height)
	m.box(Vector3(x0, top, float(wz[0])), Vector3(x1, top + wh, float(wz[1])), 0.0)
	m.box(Vector3(x0, top + wh, float(wz[0]) - 0.08), Vector3(x1, top + wh + 0.18, float(wz[1]) + 0.08), 0.025)
	m.use("ground_earth")
	m.box(Vector3(x0 - 400.0, -0.3, -400.0), Vector3(x1 + 400.0, -0.02, float(wz[0])), 0.0)
	m.box(Vector3(x0 - 400.0, -0.3, float(d.road.z[1])), Vector3(x1 + 400.0, -0.02, 400.0), 0.0)
	m.box(Vector3(x0 - 400.0, -0.3, float(wz[0])), Vector3(x0, -0.02, float(d.road.z[1])), 0.0)
	m.box(Vector3(x1, -0.3, float(wz[0])), Vector3(x1 + 400.0, -0.02, float(d.road.z[1])), 0.0)
	var mesh := m.mesh()
	var opts := {
		"paving_stone_flags": {"tone": FLAGS, "tone2": FLAGS2, "piece": [0.6, 0.45], "wear": 0.45},
		"stone_sandstone_red": {"tone": Color("#9c5a47"), "tone2": Color("#8a4d3c"), "piece": [1.2, 0.45], "wear": 0.5},
	}
	for k in mesh.get_surface_count():
		var id := mesh.surface_get_name(k)
		mesh.surface_set_material(k, Lib.surface(id, opts.get(id, {})))
	var mi := MeshInstance3D.new()
	mi.name = "Ground"
	mi.mesh = mesh
	add_child(mi)
	# the carriageway: the car-free Chowk's own sandstone (OWNER_EYE: Chandni Chowk main road is red sandstone, not
	# asphalt), larger slabs a shade darker than the walk, 15 cm below it
	var road := PM.new()
	road.use("paving_stone_flags")
	road.box(Vector3(x0 - 40.0, -0.2, float(d.road.z[0])), Vector3(x1 + 40.0, 0.0, float(d.road.z[1])), 0.0)
	var rm := road.mesh()
	rm.surface_set_material(0, Lib.surface("paving_stone_flags", {"tone": Color("#9a6656"), "tone2": Color("#8b5a4b"), "piece": [1.2, 0.6], "wear": 0.6}))
	var ri := MeshInstance3D.new()
	ri.name = "Carriageway"
	ri.mesh = rm
	add_child(ri)
	var body := StaticBody3D.new()
	body.name = "GroundBody"
	var cs := CollisionShape3D.new()
	var bx := BoxShape3D.new()
	bx.size = Vector3(x1 - x0 + 80.0, 0.4, 60.0)
	cs.shape = bx
	cs.position = Vector3((x0 + x1) * 0.5, -0.2, 0.0)
	body.add_child(cs)
	add_child(body)


## A planted bed of a kind (its BED: plants per square metre and their scale spread): a soil bed 1.8 by 1.2 m with a
## low sandstone kerb, the plants spread over it by a fixed seed, each turned and scaled on its own.
func _bed(c: Vector3, bed: Dictionary, id: String, yaw_deg: float) -> Array:
	var size := Vector2(1.8, 1.2)
	var m := PM.new()
	m.use("stone_sandstone_red")
	var k := 0.1
	m.box(Vector3(c.x - size.x * 0.5 - k, c.y, c.z - size.y * 0.5 - k), Vector3(c.x + size.x * 0.5 + k, c.y + 0.16, c.z - size.y * 0.5), 0.015)
	m.box(Vector3(c.x - size.x * 0.5 - k, c.y, c.z + size.y * 0.5), Vector3(c.x + size.x * 0.5 + k, c.y + 0.16, c.z + size.y * 0.5 + k), 0.015)
	m.box(Vector3(c.x - size.x * 0.5 - k, c.y, c.z - size.y * 0.5), Vector3(c.x - size.x * 0.5, c.y + 0.16, c.z + size.y * 0.5), 0.015)
	m.box(Vector3(c.x + size.x * 0.5, c.y, c.z - size.y * 0.5), Vector3(c.x + size.x * 0.5 + k, c.y + 0.16, c.z + size.y * 0.5), 0.015)
	m.use("ground_earth")
	m.box(Vector3(c.x - size.x * 0.5, c.y, c.z - size.y * 0.5), Vector3(c.x + size.x * 0.5, c.y + 0.1, c.z + size.y * 0.5), 0.0)
	var mesh := m.mesh()
	for i in mesh.get_surface_count():
		var sid := mesh.surface_get_name(i)
		mesh.surface_set_material(i, Lib.surface(sid, {"tone": Color("#9c5a47"), "tone2": Color("#8a4d3c"), "piece": [1.2, 0.45], "wear": 0.5} if sid == "stone_sandstone_red" else {}))
	var mi := MeshInstance3D.new()
	mi.name = "Bed_%s" % id
	mi.mesh = mesh
	add_child(mi)
	var rng := RandomNumberGenerator.new()
	rng.seed = 155
	var n := maxi(1, roundi(float(bed.per_m2) * size.x * size.y))
	var sc: Array = bed.scale
	var out := []
	for i in n:
		var p := Vector3(c.x + (float(i) + 0.5) / n * size.x - size.x * 0.5 + rng.randf_range(-0.12, 0.12), c.y + 0.1, c.z + rng.randf_range(-0.3, 0.3))
		var s := rng.randf_range(float(sc[0]), float(sc[1]))
		out.append({"id": id, "xf": Transform3D(Basis(Vector3.UP, deg_to_rad(yaw_deg) + rng.randf_range(0.0, TAU)).scaled(Vector3(s, s, s)), p)})
	return out


## The kit reference figure (1.74 m) beside each prop, for scale in every shot.
func _figures(at: Array, yaw_deg: float) -> void:
	var mats := Kit.materials()
	var s := Geo.Sink.new()
	Kit.hero_character(s)
	var mesh: Mesh = s.to_mesh(mats)
	var root := Node3D.new()
	root.name = "Figures"
	add_child(root)
	for k in at.size():
		var mi := MeshInstance3D.new()
		mi.name = "figure_%d" % k
		mi.mesh = mesh
		mi.transform = Kit.at(at[k], deg_to_rad(yaw_deg))
		root.add_child(mi)
	stats["figures"] = at.size()


## Warm lights under the lantern and lamp heads at night (each kind's LIGHTS; the props' own lenses glow through the
## prop library).
func _night_lights(items: Array) -> void:
	var clock := get_node_or_null("/root/DayClock")
	var h: float = float(clock.get("hour")) if clock != null else 15.0
	var night := clampf(maxf(inverse_lerp(18.4, 19.8, h), inverse_lerp(6.2, 4.8, h)), 0.0, 1.0)
	PropLib.set_night(night)
	if night < 0.05:
		return
	for it: Dictionary in items:
		var c := Kinds.script_of(str(it.id)).get_script_constant_map()
		if not c.has("LIGHTS"):
			continue
		var spec: Dictionary = c.get("LIGHT", {"energy": 2.0, "range": 10.0})
		for local: Vector3 in c.LIGHTS:
			var l := OmniLight3D.new()
			l.light_color = Color(1.0, 0.86, 0.66)
			l.light_energy = float(spec.energy) * night
			l.omni_range = float(spec.range)
			l.omni_attenuation = 1.2
			l.shadow_enabled = false
			l.transform = Transform3D(Basis.IDENTITY, (it.xf as Transform3D) * (local + Vector3(0, -0.12, 0)))
			add_child(l)
