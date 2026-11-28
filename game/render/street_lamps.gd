## Street lamps of the streamed city (P2-052, owner 2026-11-14: "street lamps on at night with warm pools"; WORLD_LOGIC.md
## 1: every pool has a visible source). A stand-in until the street furniture kit (P2-036) places lamps from the bake:
## galvanised poles on the kerb side of the outermost lane of every car road at grade (Delhi keeps left), with an arm
## and a head over the carriageway, and bracket lamps on the walls of galis. street_lamp_place.gd says where they stand
## (from the lane graph of the loaded tiles round the camera); placed again when the camera has moved.
## Night rig (P2-075, owner 2026-11-14: "street light bloom and spread look fake"; OWNER_EYE.md street light line):
## - real SpotLights (no shadows, Forward+ clustered) on the MAX_LIGHTS heads nearest the camera within LIGHT_M, from
##   the head, aimed down and a little toward the road, so road, kerb, poles, walls and cars take real falloff; they fade
##   out over FADE_M at the edge of that set (Light3D distance fade);
## - beyond it, projected Decals (emission only) on the real surfaces under the heads, crossfading in over the same
##   band and fading out far away (Decal distance fade): no painted quads;
## - emissive lenses (lamp_head.gdshader) that bloom, and a soft haze halo per head (lamp_halo.gdshader, depth faded);
## - the colour by area (lamp_colour): warm white LED (about 3500 to 4000 K) on the arterials, CP and Lutyens, old
##   sodium orange on part of the old city poles and warm bulbs in its galis;
## - StreetGlow, one soft warm light over the camera, the readability floor between pools (P2-052 round 2).
## Round 3: short ranged lights but for the few whose sheen the camera sees; a lit pole keeps part of its long decal;
## in the old city the glow and fill drop. P2-164: a zone's blueprint lamps (masts) and the debug probe file.
## Made by stylised_b.gd decorate_environment; it calls set_night() on every relight. No world stream: nothing is made.
extends Node3D

const Lib := preload("res://render/materials/material_library.gd")
const Meshes := preload("res://render/street_lamp_meshes.gd")
const Place := preload("res://render/street_lamp_place.gd")
const PropLib := preload("res://world/props/prop_library.gd")
const Probe := preload("res://render/street_lamp_probe.gd")
const FloodLight := preload("res://world/landmarks/flood_light.gd")
const HEAD_SHADER := preload("res://render/shaders/lamp_head.gdshader")
const HALO_SHADER := preload("res://render/shaders/lamp_halo.gdshader")
const CONE_SHADER := preload("res://render/shaders/lamp_cone.gdshader")
## Colours (sRGB, street_lamp_meshes.gd): warm white LED at about 4000 K and 3500 K, sodium, a warm bulb.
const LED_4000 := Meshes.LED_4000
const LED_3500 := Meshes.LED_3500
const SODIUM := Meshes.SODIUM
const BULB := Meshes.BULB
## The old city (street_lamp_place.gd OLD_CITY): its poles are mostly warm white LED with a few sodium heads left, its
## gali bulbs part warm, and its lamps weaker (narrow streets of light plaster wash out fast; round 3: at 0.85 a pool
## on a pale pavement sat on the tonemap shoulder and read as a flat bright plane, not a pool).
const OLD_GAIN := 0.65
## A pole lamp's energy (inverse square from the head) and a gali bulb's (P2-164: 160, the owner's faint pools).
const POLE_E := 160.0
const BULB_E := 18.0
## The camera moves this far before the lamps round it are placed again.
const REBUILD_M := 60.0
## Real lights: at most MAX_LIGHTS, the heads nearest the camera within LIGHT_M (heads behind the camera further than
## BEHIND_M are left to the decals). The cost lever: each light costs per pixel inside its range, so the count and the
## ranges are the budget (round 3: 24 lights of range 36 cost 1.2 to 2.6 ms; FIDELITY_BAR lights line 0.8 ms).
## LIGHT_POOL is how many light nodes exist (the debug A/B may raise the cap to it).
const MAX_LIGHTS := 14
const LIGHT_POOL := 24
const LIGHT_M := 80.0
const BEHIND_M := 18.0
## In the pick of the real lights a wall bulb ranks this much further off than a pole or mast head.
const WALL_BEHIND_M := 25.0
## A pole light reaches POOL_RANGE: the pool under its head, the kerb, the wall and the cars near it. At most MAX_SHEEN
## lit poles ahead of the camera (10 to 60 m off, within about 70 degrees of its heading) reach SHEEN_RANGE instead:
## a lamp leaves its streak on the asphalt at the point that mirrors it toward the camera, some 0.8 of the way to its
## foot, so only those need the long reach. Ranges ease (RANGE_STEP metres a pick) as the camera turns.
const POOL_RANGE := 22.0
const SHEEN_RANGE := 34.0
const MAX_SHEEN := 4
const RANGE_STEP := 5.0
const SPOT_ANGLE := 74.0
## The cone's angular falloff (spot_angle_attenuation; a higher value gathers the light under the head: round 3 measured
## 1.0 and 0.7 lighting the street evenly, past 2.4 a blob at the foot). SPOT_SPEC (light_specular): a dry matte road
## keeps a faint highlight only (P2-105: 1.6 made a wet streak; P2-164: k 2.2 for the pools, spec 0.5, no broad sheen).
const SPOT_K := 2.2
const SPOT_SPEC := 0.5
const FADE_M := 18.0  # the band over which a real light fades out and its decal fades in
## Decals for the heads past the lights, at most MAX_DECALS, gone by DECAL_M. A lit pole keeps NEAR_DECAL of its decal:
## the long throw along the carriageway that a round spot cone cannot give (round 3: round pools from above).
const MAX_DECALS := 64
const DECAL_M := 200.0
const DECAL_E := 0.42
const NEAR_DECAL := 0.4
const PICK_S := 0.2  # seconds between picks of which heads get lights and decals
## The haze cone under a lit head (size, strength by area): off since P2-164 ("no cone shafts in clear air", tune cones).
const CONE_H := 7.5
const CONE_R := 3.2
const CONE_OLD := 1.0
const CONE_ELSE := 0.35
const CONES := 0.0
## The street glow (P2-052 round 2): one wide, soft warm light hung over the camera, the summed spill of the lamps
## round the player off the road, the walls and the haze. Its strength follows how many lamps stand within GLOW_NEAR_M.
## P2-105: kept at 2.6 with the matte night road (2.2 put the CP night view under the 0.15 mean luma floor).
const GLOW_H := 14.0
const GLOW_ENERGY := 2.6
## On a zone street (P2-164) the glow is ZONE_GLOW times the rig's, floor ZONE_GLOW_FLOOR (0.5 elsewhere). P2-430: 1.0 and
## 0.75 (1.23, 0.9 before): the twin-arm masts stand in pairs now and light the street in pools; the glow evened them out.
const ZONE_GLOW := 1.0
const ZONE_GLOW_FLOOR := 0.75
const GLOW_NEAR_M := 45.0
## In the old city the glow runs at GLOW_OLD and the look's ambient fill at FILL_OLD (round 3: with both at full the
## wide pale pavements of Chandni Chowk read as one evenly lit tan plane; a narrow street sees little sky, and its
## shop fronts, signs and windows carry the readability there). Eased over about a second as the camera crosses in.
const GLOW_OLD := 0.7
const FILL_OLD := 0.8
## The pool decal of a pole (P2-663, owner 2026-11-28 from 94 m: "oval glowing blobs on the road"): a round-to-wide
## cone footprint over the road, kerb, walk and verge (Meshes.pool_texture), not the 30 by 9 m smear of round 3.
const POOL_ALONG := 24.0
const POOL_ACROSS := 16.0
const POLE_H := Place.POLE_H
const ARM := Place.ARM
const BRACKET := 0.7
const JOB_USEC := 1200
## (P2-669, owner 2026-11-28: lamp pools from above read as discs, the old city's galis black from 73 m) A camera high
## over the ground (HIGH_FROM to HIGH_TO metres, eased as `_high`) sees the city round the point its view meets the
## ground (`_focus`), not round itself: the rig places its lamps round that point, gives its real lights (HIGH_LIGHTS,
## lit by albedo, so a pool shows the asphalt, kerb, walk and cars under it and not a disc) to the heads in view
## nearest it within HIGH_LIGHT_R, and its decals (HIGH_DECALS, out to DECAL_HIGH_M) to the heads in view, nearest it
## first. A lit pole keeps HIGH_NEAR of its near decal there. A gali bulb's decal is its spill (Meshes.spill_texture,
## Meshes.spill_gain), SPILL_ALONG times longer from a height.
const HIGH_FROM := 18.0
const HIGH_TO := 45.0
const HIGH_LIGHTS := 24
const HIGH_LIGHT_R := 110.0
const HIGH_DECALS := 128
const DECAL_HIGH_M := 420.0
const HIGH_NEAR := 0.3
const SPILL_ALONG := 2.0
## (the focus is never further ahead than FOCUS_MAX_M over the ground)
const FOCUS_MAX_M := 300.0
const DECK_UNDER := Place.DECK_UNDER

var night := 0.0
var gain := 1.0
var _stream: Node = null
var _centre := Vector3(INF, INF, INF)
var _pieces_seen := -1
var _old_boxes: Array = []
var _job := {}  # P2-531: the placement running in slices of JOB_USEC a frame (street_lamp_place.gd begin, advance)
## the zones whose lamps their blueprint places (street_lamp_place.gd fixed_zones)
var _zones: Array = []
## per head: position, aim (unit), colour (sRGB), energy at full night, light range, pool size [along, across], kind (0
## pole, 1 wall), ground height under the pool. A range of 0 is a pole's (POOL_RANGE or SHEEN_RANGE by its place now).
var _heads: Array[Vector3] = []
var _aim: Array[Vector3] = []
var _col: Array[Color] = []
var _head_e: Array[float] = []
var _range: Array[float] = []
var _pool: Array[Vector3] = []
var _old: Array[bool] = []
## the heads that flicker (indices), and the light now on each head (or null)
var _flicker: Array[int] = []
## the heads a zone's blueprint placed (street_lamp_place.gd fixed): marked in the pools set_ab lists (`pools`)
var _fixed: Array[int] = []
var _light_of := {}
## the twin-arm masts placed now ([foot, out, out2, ...] of street_lamp_place.gd; the probe's `masts`, P2-430)
var mast_at: Array = []
var _poles: MultiMeshInstance3D
## the zones' twin-arm masts (the library model's level 0; null when the kind has no model)
var _masts: MultiMeshInstance3D = null
var _brackets: MultiMeshInstance3D
var _glow: MultiMeshInstance3D
var _halos: MultiMeshInstance3D
var _cones: MultiMeshInstance3D
var _cone_mat := ShaderMaterial.new()
var _head_mat := ShaderMaterial.new()
var _halo_mat := ShaderMaterial.new()
var _lights: Array[SpotLight3D] = []
var _decals: Array[Decal] = []
var _pool_tex: ImageTexture
var _spill_tex: ImageTexture
## (P2-669) how high the camera is (0 at eye level, 1 from HIGH_TO metres over the ground; eased), the ground point its
## view meets, and the light each head has now (head index to 0..1, eased in so a light does not pop on from height)
var _high := 0.0
var _focus := Vector3.ZERO
var _lit_in := {}
var _street_glow: SpotLight3D
var _t := 0.0
var _pick_t := 0.0
## the radius of the real light set now (eased, so the crossfade band does not jump)
var _r := LIGHT_M
## the range of each lit head now (head index to metres, eased toward its role's range)
var _range_now := {}
var _reach := {}  # a blueprint mast's own light range (head index to metres; a crossing's mast, P2-164 round 2)
var _cap := {}  # P2-673: a deck kit head's longest light range (head index to metres)
## how far the camera is inside the old city (0 out, 1 in; eased), and the look's ambient fill it scales
var _canyon := 0.0
var _env: Environment = null
var _ambient := 0.0
## debug A/B (stream('lamps')): {lights: n, decals: bool, halos: bool, glow: bool}
var ab := {"lights": MAX_LIGHTS, "decals": true, "halos": true, "glow": true}
## debug tuning (stream('lamps', {tune: {...}})): the rig's numbers, so one session can compare settings (cost A/B)
var tune := tune_defaults()
## What the last placement and pick did (state().time.live.streetLamps): lamps placed and candidates left out, by
## reason, and the lights, decals and colours in use.
var stats := {"lamps": 0, "wall": 0, "lit": 0, "sheen": 0, "decals": 0, "spill": 0, "high": 0.0, "lightM": 0.0, "glow": 0.0, "fill": 1.0, "led": 0, "sodium": 0, "bulb": 0, "dead": 0, "flicker": 0,
	"inLane": 0, "junction": 0, "ground": 0, "blocked": 0, "near": 0, "street": 0, "sparse": 0}


func _ready() -> void:
	# galvanised steel from the material library (P2-083): spangle, rust where water sits, splash and dust at the foot
	# (a pole's origin stands on the ground; a wall bracket hangs on its wall, so it has no foot)
	var pole_mat := Lib.surface("metal_galvanised", {"cull": false})
	var bracket_mat := Lib.surface("metal_galvanised", {"cull": false, "contact": 0})
	_poles = Meshes.multimesh(self, "Poles", Meshes.pole(POLE_H, ARM), pole_mat, GeometryInstance3D.SHADOW_CASTING_SETTING_ON)
	_brackets = Meshes.multimesh(self, "Brackets", Meshes.bracket(BRACKET), bracket_mat, GeometryInstance3D.SHADOW_CASTING_SETTING_OFF)
	var mk := PropLib.kind(Place.MAST_KIND)
	if not mk.is_empty():
		# the model's own materials (galvanised steel, the lens that set_night lights)
		_masts = Meshes.multimesh(self, "Masts", mk.lods[0], null, GeometryInstance3D.SHADOW_CASTING_SETTING_ON)
	_head_mat.shader = HEAD_SHADER
	_glow = Meshes.multimesh(self, "Heads", Meshes.head(), _head_mat, GeometryInstance3D.SHADOW_CASTING_SETTING_OFF, true)
	_halo_mat.shader = HALO_SHADER
	_halo_mat.render_priority = 1
	var q := QuadMesh.new()
	q.size = Vector2(1, 1)
	_halos = Meshes.multimesh(self, "Halos", q, _halo_mat, GeometryInstance3D.SHADOW_CASTING_SETTING_OFF, true)
	# the halos are billboards of a few metres: a box round every head keeps them from being culled at a frame edge
	_halos.extra_cull_margin = 8.0
	_pool_tex = Meshes.pool_texture(96)
	_spill_tex = Meshes.spill_texture(64)
	# a faint visible cone under each lit head where the haze is thick (the old city, dusk): never strong
	_cone_mat.shader = CONE_SHADER
	_cones = Meshes.multimesh(self, "Cones", Meshes.cone(CONE_H, CONE_R), _cone_mat, GeometryInstance3D.SHADOW_CASTING_SETTING_OFF, true)
	_cones.extra_cull_margin = 4.0
	for i in LIGHT_POOL:
		var s := SpotLight3D.new()
		# a soft centre-weighted cone; its tilt toward the road stretches the pool along it. (A light cookie,
		# Light3D.light_projector with a generated ImageTexture, turned the light near black on Metal in 4.7: not used.)
		# wide enough to light the road where it reflects toward a low camera 20 to 40 m off (round 2 sheen)
		s.spot_angle = SPOT_ANGLE
		s.spot_angle_attenuation = SPOT_K
		s.spot_attenuation = 2.0
		# a soft sheen streak on the asphalt toward the camera (the night road twins are smoother, stylised_b)
		s.light_specular = SPOT_SPEC
		s.shadow_enabled = false
		s.light_volumetric_fog_energy = 0.0
		s.distance_fade_enabled = true
		s.light_cull_mask = Meshes.LAMP_MASK
		s.visible = false
		add_child(s)
		_lights.append(s)
	_street_glow = SpotLight3D.new()
	_street_glow.name = "StreetGlow"
	_street_glow.light_color = LED_4000.lerp(LED_3500, 0.5)
	_street_glow.spot_range = 34.0
	_street_glow.spot_angle = 74.0
	# P2-105: a softer falloff to the sides (0.6 lit the road round the player as one even bright pool)
	_street_glow.spot_angle_attenuation = 1.0
	_street_glow.spot_attenuation = 1.3
	_street_glow.light_specular = 0.0
	_street_glow.shadow_enabled = false
	_street_glow.light_volumetric_fog_energy = 0.0
	_street_glow.visible = false
	add_child(_street_glow)
	_apply_night()


## The night (0 day, 1 full night) and the look's lamp gain; called by stylised_b on every relight.
func set_night(n: float, lamp_gain: float) -> void:
	# a live relight calls this many times a minute: skip the steps too small to see (the endpoints always land)
	if is_inside_tree() and absf(n - night) < 0.01 and absf(lamp_gain - gain) < 0.02 and n != 0.0 and n != 1.0:
		return
	night = n
	gain = lamp_gain
	FloodLight.Night.level = n  # (P2-441) the landmarks' flood glare and spill follow it
	if is_inside_tree():
		_apply_night()


func _apply_night() -> void:
	var g := clampf(gain / 4.0, 0.5, 1.6)
	_head_mat.set_shader_parameter("energy", 0.0 if night < 0.05 else (2.0 + 4.0 * night) * g)
	_halo_mat.set_shader_parameter("strength", clampf((night - 0.1) / 0.5, 0.0, 1.0) * 0.55)
	_halos.visible = night > 0.1 and bool(ab.halos)
	_cone_mat.set_shader_parameter("strength", clampf((night - 0.2) / 0.5, 0.0, 1.0) * 0.03 * float(tune.cones))
	_cones.visible = night > 0.2 and bool(ab.halos) and float(tune.cones) > 0.0
	_apply_fill()
	# the lights and decals follow on the next frame, not inside the live relight step (relight_live_street holds that
	# step to 4 ms a frame)
	_pick_t = PICK_S


static func tune_defaults() -> Dictionary:
	return {"cap": MAX_LIGHTS, "sheen": MAX_SHEEN, "rangePool": POOL_RANGE, "rangeSheen": SHEEN_RANGE, "angle": SPOT_ANGLE,
		"k": SPOT_K, "energy": 1.0, "spec": SPOT_SPEC, "lightM": LIGHT_M, "nearDecal": NEAR_DECAL, "decalE": DECAL_E, "glow": GLOW_ENERGY,
		"glowOld": GLOW_OLD, "fillOld": FILL_OLD, "cones": CONES}


## The debug A/B (stream('lamps', opts)): street_lamp_probe.gd.
func set_ab(o: Dictionary) -> Dictionary:
	return Probe.set_ab(self, o)


## The look's ambient fill (stylised_b light_environment, every relight): scaled down in the old city at night (FILL_OLD).
func set_ambient(env: Environment, energy: float) -> void:
	_env = env
	_ambient = energy
	_apply_fill()


func _apply_fill() -> void:
	if _env != null:
		_env.ambient_light_energy = _ambient * _fill_now()


## The share of the look's ambient fill now: 1 by day and outside the old city, FILL_OLD inside it at night.
func _fill_now() -> float:
	return lerpf(1.0, float(tune.fillOld), _canyon * clampf((night - 0.2) / 0.5, 0.0, 1.0))


func _process(delta: float) -> void:
	# the glow rides with the camera every frame (the lamps are placed twice a second)
	if _street_glow.visible:
		var gc := get_viewport().get_camera_3d()
		if gc != null:
			_street_glow.global_transform = Meshes.glow_frame(gc.global_transform, GLOW_H)
	if not _flicker.is_empty() and night >= 0.2:
		_flick()
	if not _job.is_empty():
		_build_step(JOB_USEC)
	_pick_t += delta
	if _pick_t >= PICK_S:
		_pick_t = 0.0
		_pick()
	_t += delta
	if _t < 0.5:
		return
	_t = 0.0
	if _stream == null or not is_instance_valid(_stream):
		_stream = get_tree().get_first_node_in_group("world_stream")
		if _stream == null:
			return
	if not bool(_stream.get("booted")) or _stream.get("lanes") == null or not _job.is_empty():
		return
	var cam := get_viewport().get_camera_3d()
	if cam == null:
		return
	# (P2-669) from a height the lamps stand round the ground the camera looks at
	var c := _focus if _high > 0.5 else cam.global_position
	var n: int = (_stream.lanes.pieces as Dictionary).size()
	var moved := Vector2(c.x - _centre.x, c.z - _centre.z).length() > REBUILD_M
	if moved or n != _pieces_seen:
		# a jump or a burst load (nothing is playing) places at once; a drive in slices (P2-531: 18 to 33 ms at once)
		var now := Vector2(c.x - _centre.x, c.z - _centre.z).length() > Place.RADIUS or bool(_stream.core.get("burst"))
		_centre = c
		_pieces_seen = n
		_build(c, now)


## Places the lamps round `c` again (street_lamp_place.gd says where they stand): at once, or in slices.
func _build(c: Vector3, now := true) -> void:
	if _old_boxes.is_empty():
		_old_boxes = Place.old_boxes(_stream)
		_zones = Place.fixed_zones(_stream)
	_job = Place.begin(_stream, c, _old_boxes, {}, _zones if not _zones.is_empty() else null)
	_build_step(0 if now else JOB_USEC)


func _build_step(budget_usec: int) -> void:
	if not is_instance_valid(_job.stream):
		_job = {}
		return
	var space := get_world_3d().direct_space_state
	if not Place.advance(_job, space, budget_usec):
		return
	var at: Dictionary = Place.finish(_job, space)
	stats.merge(_job.stats, true)
	_job = {}
	_fill(at.feet, at.walls, at.masts if _masts != null else [], int(at.get("fixedFrom", at.feet.size())))
	# (P2-430) the trees keep their crowns clear of the zone's heads (street_lamp_place.gd clear_crowns)
	Place.clear_crowns(_stream, _heads, _fixed)


func _fill(feet: Array, walls: Array, masts := [], fixed_from := -1) -> void:
	_fixed.clear()
	_reach.clear()
	if fixed_from >= 0:
		for i in range(fixed_from, feet.size()):
			_fixed.append(i)
	var pm := _poles.multimesh
	var bm := _brackets.multimesh
	var hm := _glow.multimesh
	var om := _halos.multimesh
	pm.instance_count = feet.size()
	bm.instance_count = walls.size()
	hm.instance_count = feet.size() + walls.size() + masts.size() * 2
	om.instance_count = feet.size() + walls.size() + masts.size() * 2
	if _masts != null:
		_masts.multimesh.instance_count = masts.size()
	mast_at = masts
	_range_now.clear()
	_cap.clear()
	for a: Array in [_heads, _aim, _col, _head_e, _range, _pool, _old, _flicker]:
		a.clear()
	for k in ["led", "sodium", "bulb", "dead", "flicker"]:
		stats[k] = 0
	for i in feet.size():
		var foot: Vector3 = feet[i][0]
		var out: Vector3 = feet[i][1]
		var b := Basis(Vector3.UP.cross(out), Vector3.UP, out)
		var deck := (feet[i] as Array).size() > 2
		pm.set_instance_transform(i, Transform3D(b.scaled(Vector3.ZERO) if deck else b, foot))
		var head: Vector3 = feet[i][2] if deck else foot + out * ARM + Vector3.UP * (POLE_H - 0.15)
		hm.set_instance_transform(i, Transform3D(b, head))
		om.set_instance_transform(i, Transform3D(Basis(), head + Vector3.DOWN * 0.08))
		# down and a little toward the road: the pool's centre about 2.5 m out from the head, POOL_ALONG by POOL_ACROSS
		# (round 2: 18 by 10 read as a blob). P2-673: a deck kit lamp [road, out, head, gain], its pole the kit's, its
		# light no further than DECK_UNDER under its deck (the rig's lights cast no shadow: it would light the ground below)
		if deck:
			_cap[i] = head.y - foot.y + (float(feet[i][4]) if feet[i].size() > 4 else DECK_UNDER)
		_add_head(i, foot, head, (Vector3.DOWN + out * 0.3).normalized(), false, POLE_E * (float(feet[i][3]) if deck else 1.0), 0.0, Vector3(POOL_ALONG * (Place.DECK_ALONG if deck else 1.0), POOL_ACROSS, foot.y))
	for j in walls.size():
		var foot: Vector3 = walls[j][0]
		var out: Vector3 = walls[j][1]
		var b := Basis(Vector3.UP.cross(out), Vector3.UP, out)
		bm.set_instance_transform(j, Transform3D(b, foot))
		var i := feet.size() + j
		var head := foot + out * BRACKET + Vector3.UP * 0.02
		hm.set_instance_transform(i, Transform3D(b.scaled(Vector3(0.6, 1.0, 0.45)), head))
		om.set_instance_transform(i, Transform3D(Basis().scaled(Vector3(0.6, 0.6, 0.6)), head + Vector3.DOWN * 0.06))
		_add_head(i, foot, head, (Vector3.DOWN + out * 0.45).normalized(), true, BULB_E, 10.0, Vector3(10.0, 7.0, foot.y - 4.2))
	# the zones' twin-arm masts (P2-164): its own lenses glow (no rig lens), never dead or flickering
	for m in masts.size():
		var foot: Vector3 = masts[m][0]
		var out: Vector3 = masts[m][1]
		var b := Basis(out, Vector3.UP, out.cross(Vector3.UP))
		_masts.multimesh.set_instance_transform(m, Transform3D(b, foot))
		for a in 2:
			var i := feet.size() + walls.size() + m * 2 + a
			var head: Vector3 = foot + b * (Place.MAST_LIGHTS[a] as Vector3)
			var arm: Vector3 = masts[m][1] if a == 0 else masts[m][2]
			hm.set_instance_transform(i, Transform3D(Basis().scaled(Vector3.ZERO), head))
			om.set_instance_transform(i, Transform3D(Basis(), head + Vector3.DOWN * 0.1))
			_fixed.append(i)
			# its own tip, energy and reach (Place.fixed: [foot, out, out2, tip, gain, reach]; a crossing's mast, round 2)
			var mo: Array = masts[m] if (masts[m] as Array).size() > 5 else [0, 0, 0, Place.MAST_TIP, 1.0, 0.0]
			if float(mo[5]) > 0.0:
				_reach[i] = float(mo[5])
			_add_head(i, foot + arm, head, (Vector3.DOWN + arm * float(mo[3])).normalized(), false, POLE_E * float(mo[4]), 0.0, Vector3(POOL_ALONG, POOL_ACROSS, foot.y - Place.MEDIAN_UP), true)
	_pick()


## One head: its colour by area with a slight per-lamp shift, and its state (Delhi streets keep a few dead lamps and
## the odd flickering one: about 1 in 40 dead and 1 in 50 flickering, Meshes.lamp_state).
func _add_head(i: int, foot: Vector3, head: Vector3, aim: Vector3, wall: bool, e: float, rng: float, pool: Vector3, sound := false) -> void:
	var old := Place.old_at(_old_boxes, foot)
	var col := lamp_colour(old, wall, Meshes.lamp_hash(foot))
	if old:
		e *= OLD_GAIN
	stats[{SODIUM: "sodium", BULB: "bulb"}.get(col, "led")] += 1
	col = col.lerp(Color.WHITE, (Meshes.lamp_hash(foot + Vector3(7.0, 0.0, 3.0)) - 0.5) * 0.12)
	var st := Meshes.LIT if sound else Meshes.lamp_state(Meshes.lamp_hash(foot + Vector3(-5.0, 0.0, 11.0)))
	if st == Meshes.DEAD:
		stats.dead += 1
		e = 0.0
	elif st == Meshes.FLICKER:
		stats.flicker += 1
		_flicker.append(i)
	_glow.multimesh.set_instance_color(i, col.srgb_to_linear() if e > 0.0 else Color(0, 0, 0))
	_halos.multimesh.set_instance_color(i, col.srgb_to_linear() if e > 0.0 else Color(0, 0, 0))
	_heads.append(head)
	_aim.append(aim)
	_col.append(col)
	_head_e.append(e)
	_range.append(rng)
	_pool.append(pool)
	_old.append(old)


## The colour of a lamp (sRGB) by area: street_lamp_meshes.gd lamp_colour. Pure.
static func lamp_colour(old_city: bool, wall: bool, h: float) -> Color:
	return Meshes.lamp_colour(old_city, wall, h)


## The flickering heads: lens, corona and light (when it has one) follow Meshes.flicker of the sim time, so a held
## clock holds the flicker too.
func _flick() -> void:
	var t: float = get_node("/root/SimClock").t if has_node("/root/SimClock") else 0.0
	for i in _flicker:
		if i >= _heads.size():
			continue
		var f := Meshes.flicker(t, i)
		var c := _col[i].srgb_to_linear() * f
		_glow.multimesh.set_instance_color(i, c)
		_halos.multimesh.set_instance_color(i, c)
		var l: SpotLight3D = _light_of.get(i)
		if l != null:
			l.light_energy = _head_e[i] * float(tune.energy) * night * f


## Which heads get a real light and which a decal, from the camera now (every PICK_S seconds and on every change).
func _pick() -> void:
	if not is_inside_tree():
		return
	var on := night >= 0.2 and not _heads.is_empty()
	var cam := get_viewport().get_camera_3d()
	if cam != null:
		# (P2-669) the focus moves with the camera even while no lamp is placed (it says where they are placed next)
		_view_ground(cam.global_position, -cam.global_transform.basis.z)
	if not on or cam == null:
		for l in _lights:
			l.visible = false
		for d in _decals:
			d.visible = false
		_cones.multimesh.visible_instance_count = 0
		_street_glow.visible = false
		stats.lit = 0
		stats.decals = 0
		stats.glow = 0.0
		return
	var c := cam.global_position
	var fwd := -cam.global_transform.basis.z
	var high := _high > 0.001
	var far_m := lerpf(DECAL_M, DECAL_HIGH_M, _high)
	# the old city round the camera: less street glow and ambient fill (eased over about a second)
	# (P2-164) not on a zone street (an arterial with its own lamp plan, the sky over a 40 m road)
	var canyon := move_toward(_canyon, 1.0 if Place.old_at(_old_boxes, c) and not Place.in_zone(_zones, c) else 0.0, 0.2)
	if canyon != _canyon:
		_canyon = canyon
		_apply_fill()
	var light_m := float(tune.lightM)
	var order: Array = []
	# (P2-669) from a height: only the heads whose pool is in view, nearest the focus first (`key`, the rank)
	var key := {}
	for i in _heads.size():
		var d := _heads[i].distance_to(c)
		if d > far_m:
			continue
		if high:
			var pc := Vector3(_heads[i].x, _pool[i].z, _heads[i].z)
			if d > 30.0 and not cam.is_position_in_frustum(pc) and not cam.is_position_in_frustum(_heads[i]):
				continue
			key[i] = lerpf(d, Vector2(pc.x - _focus.x, pc.z - _focus.z).length(), _high)
		order.append([d, i])
	if high:
		order.sort_custom(func(a: Array, b: Array) -> bool: return float(key[a[1]]) < float(key[b[1]]))
	else:
		order.sort_custom(func(a: Array, b: Array) -> bool: return a[0] < b[0])
	# the real light set: the nearest heads within LIGHT_M, less the ones well behind the camera
	var cap: int = ab.lights
	if high and cap == MAX_LIGHTS:
		cap = roundi(lerpf(MAX_LIGHTS, HIGH_LIGHTS, _high))
	var lit: Array = []
	var near := 0
	var sheen := 0
	var ranges := {}
	# a pole or mast head before a wall bulb (P2-164: gali bulbs took the slots and left the road to the decals)
	var ranked := order.duplicate()
	if not high:
		ranked.sort_custom(func(a: Array, b: Array) -> bool: return float(a[0]) + (WALL_BEHIND_M if _range[a[1]] > 0.0 else 0.0) < float(b[0]) + (WALL_BEHIND_M if _range[b[1]] > 0.0 else 0.0))
	for o: Array in order:
		if float(o[0]) <= GLOW_NEAR_M:
			near += 1
	for o: Array in ranked:
		var d: float = o[0]
		var i: int = o[1]
		if lit.size() >= cap:
			continue
		if d > light_m and not (high and _high > 0.5 and float(key[i]) <= HIGH_LIGHT_R):
			continue
		if _head_e[i] <= 0.0:
			continue
		var to: Vector3 = _heads[i] - c
		if d > BEHIND_M and to.dot(fwd) < -0.3 * d:
			continue
		lit.append(o)
		# its range by its place: a pole ahead whose streak on the road the camera can see reaches further
		var want := _range[i]
		if want <= 0.0:
			want = float(_reach.get(i, tune.rangePool))
			if not high and sheen < int(tune.sheen) and d >= 10.0 and d <= 60.0 and to.dot(fwd) > 0.35 * d:
				sheen += 1
				want = maxf(want, float(tune.rangeSheen))
		ranges[i] = move_toward(float(_range_now.get(i, want)), want, RANGE_STEP)
	_range_now = ranges
	# the set's radius: LIGHT_M, or closer when the cap is reached; eased so the fade band does not jump
	var far_lit := 0.0
	for o: Array in lit:
		far_lit = maxf(far_lit, float(o[0]))
	var r := light_m if lit.size() < cap or lit.is_empty() else minf(light_m, far_lit + 4.0)
	if high and _high > 0.5:
		# (P2-669) from a height the set is chosen round the focus: no fade band by the camera's distance
		r = far_lit + FADE_M + 4.0
	_r = r if absf(r - _r) > 40.0 else lerpf(_r, r, 0.35)
	var taken := {}
	var ins := {}
	_light_of.clear()
	var cm := _cones.multimesh
	cm.instance_count = _lights.size()
	cm.visible_instance_count = lit.size()
	for k in _lights.size():
		var l := _lights[k]
		if k >= lit.size():
			l.visible = false
			continue
		var i: int = lit[k][1]
		taken[i] = float(lit[k][0])
		l.visible = true
		l.light_color = _col[i]
		# (P2-669) a head newly lit from a height comes on over about half a second (its decal stays till then)
		var come: float = minf(float(_lit_in.get(i, 0.0 if high else 1.0)) + 0.4, 1.0)
		ins[i] = come
		l.light_energy = _head_e[i] * float(tune.energy) * night * come * (Meshes.flicker(get_node("/root/SimClock").t, i) if i in _flicker and has_node("/root/SimClock") else 1.0)
		l.spot_range = minf(float(_range_now[i]), float(_cap.get(i, INF)))
		l.distance_fade_begin = maxf(_r - FADE_M, 1.0)
		l.distance_fade_length = FADE_M
		_light_of[i] = l
		# the light's own Y runs along the road (the cone mesh shares the frame)
		var along := Vector3.UP.cross(Vector3(_aim[i].x, 0.0, _aim[i].z)).normalized()
		if along.length() < 0.5:
			along = Vector3.FORWARD
		l.transform = Transform3D(Basis.looking_at(_aim[i], along), _heads[i] - Vector3.UP * 0.15)
		var y := -_aim[i]
		var x := along.cross(y).normalized()
		cm.set_instance_transform(k, Transform3D(Basis(x, y, x.cross(y)), _heads[i] + _aim[i] * (CONE_H * 0.5 + 0.1)))
		cm.set_instance_color(k, _col[i].srgb_to_linear() * (CONE_OLD if _old[i] else CONE_ELSE))
	_lit_in = ins
	stats.lit = lit.size()
	stats.sheen = sheen
	stats.lightM = snappedf(_r, 0.1)
	# the decals: every head past the lights' full band (crossfading in where a light fades out), nearest first
	var used := 0
	var spill := 0
	var max_decals := roundi(lerpf(MAX_DECALS, HIGH_DECALS, _high))
	if ab.decals:
		for o: Array in order:
			if used >= max_decals:
				break
			var d: float = o[0]
			var i: int = o[1]
			if _head_e[i] <= 0.0:
				continue
			var f := 1.0
			if taken.has(i):
				# a lit pole keeps part of its decal (the long throw along the road); a lit bulb none
				f = maxf(smoothstep(_r - FADE_M, _r, d), float(tune.nearDecal) * lerpf(1.0, HIGH_NEAR, _high) * (Place.FIXED_NEAR if i in _fixed else (Place.DECK_NEAR if _cap.has(i) else 1.0)) if _range[i] <= 0.0 else 0.0)
				# (P2-669) while its light comes on from a height
				f = maxf(f, 1.0 - float(ins.get(i, 1.0)))
				if f <= 0.02:
					continue
			var wall := _range[i] > 0.0
			_decal(used, i, f * (Meshes.spill_gain(c.y - _pool[i].z) if wall else Meshes.high_fade(c.y - _pool[i].z)), far_m)
			used += 1
			spill += 1 if wall else 0
	for k in range(used, _decals.size()):
		_decals[k].visible = false
	stats.decals = used
	stats.spill = spill
	stats.high = snappedf(_high, 0.01)
	# the street glow over the camera, as strong as the lamps near it allow (half at least: the haze glows anyway, and a
	# street with its poles out of reach left the foreground black, round 2)
	_street_glow.visible = bool(ab.glow)
	if _street_glow.visible:
		# (P2-164) a zone street's masts stand 35 m apart on a 40 m road: few heads near, yet their spill lights it
		var zone := Place.in_zone(_zones, c)
		var floor := ZONE_GLOW_FLOOR if zone else 0.5
		_street_glow.light_energy = float(tune.glow) * (ZONE_GLOW if zone else 1.0) * night * clampf(near / 4.0, floor, 1.0) * lerpf(1.0, float(tune.glowOld), _canyon)
		_street_glow.global_transform = Meshes.glow_frame(cam.global_transform, GLOW_H)
	stats.glow = snappedf(_street_glow.light_energy, 0.01) if _street_glow.visible else 0.0
	stats.fill = snappedf(_fill_now(), 0.01)


## Decal `k` of the pool on head `i`, at `f` of its strength (street_lamp_meshes.gd place_pool): emission only, as
## strong as its lamp (the old city's run at OLD_GAIN), a bulb's weaker.
func _decal(k: int, i: int, f: float, far := DECAL_M) -> void:
	while _decals.size() <= k:
		_decals.append(Meshes.pool_decal(_pool_tex, DECAL_M))
		add_child(_decals[-1])
	var wall := _range[i] > 0.0
	var pool := _pool[i]
	if wall:
		pool.x *= lerpf(1.0, SPILL_ALONG, _high)
	Meshes.place_pool(_decals[k], _heads[i], _aim[i], pool, _col[i],
		float(tune.decalE) * night * f * (1.0 if not wall else 0.7) * (OLD_GAIN if _old[i] else 1.0))
	Meshes.set_pool_kind(_decals[k], _spill_tex if wall else _pool_tex, wall, far)


## (P2-669) How high the camera is over the ground under it (eased into `_high`) and the point where its view meets the
## ground (`_focus`, at most FOCUS_MAX_M ahead; the camera's own point at eye level).
func _view_ground(c: Vector3, fwd: Vector3) -> void:
	var gy := c.y - 1.7
	if _stream != null and is_instance_valid(_stream) and _stream.has_method("ground_at"):
		var g: Dictionary = _stream.ground_at(c.x, c.z, c.y, true)
		if g.get("hit", false):
			gy = float(g.y)
	var want := smoothstep(HIGH_FROM, HIGH_TO, c.y - gy)
	_high = want if absf(want - _high) > 0.5 else move_toward(_high, want, 0.25)
	if fwd.y < -0.05:
		var t := minf((c.y - gy) / -fwd.y, FOCUS_MAX_M / maxf(Vector2(fwd.x, fwd.z).length(), 0.05))
		_focus = c + fwd * t
	else:
		var h := Vector3(fwd.x, 0.0, fwd.z).normalized()
		_focus = Vector3(c.x, gy, c.z) + h * FOCUS_MAX_M * 0.5
