## Street lamps of the streamed city (P2-052, owner 2026-11-14: "street lamps on at night with warm pools"; WORLD_LOGIC.md
## 1: every pool has a visible source). A stand-in until the street furniture kit (P2-036) places lamps from the bake:
## galvanised poles on the kerb side of the outermost lane of every car road at grade (Delhi keeps left, so the kerb is
## left of the leftmost lane), one every SPACING metres, with an arm and a head over the carriageway; bracket lamps on
## the walls of galis. Placed from the lane graph of the loaded tiles (world_stream.gd `lanes`) round the camera,
## rebuilt when the camera has moved.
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
## Made by stylised_b.gd decorate_environment; it calls set_night() on every relight. No world stream: nothing is made.
extends Node3D

const Meshes := preload("res://render/street_lamp_meshes.gd")
const HEAD_SHADER := preload("res://render/shaders/lamp_head.gdshader")
const HALO_SHADER := preload("res://render/shaders/lamp_halo.gdshader")
const CONE_SHADER := preload("res://render/shaders/lamp_cone.gdshader")
## Colours (sRGB): warm white LED at about 4000 K and 3500 K, high pressure sodium (about 2000 K), a warm bulb.
const LED_4000 := Color(1.0, 0.84, 0.69)
const LED_3500 := Color(1.0, 0.79, 0.6)
## (round 2: the old sodium and bulb tones are less saturated; at full strength a light pavement went flat orange)
const SODIUM := Color(1.0, 0.64, 0.36)
const BULB := Color(1.0, 0.76, 0.52)
## Old Delhi (Shahjahanabad, from Kashmere Gate to Delhi Gate, Chandni Chowk, Jama Masjid, Daryaganj) and Paharganj:
## [lat min, lat max, lon min, lon max]. Their poles are mostly warm white LED with a few sodium heads left, their gali
## bulbs part warm, and their lamps a little weaker (narrow streets of light plaster wash out fast).
const OLD_CITY := [[28.6455, 28.668, 77.2155, 77.2455], [28.639, 28.648, 77.205, 77.2175]]
const OLD_GAIN := 0.85
const SPACING := 30.0
const RADIUS := 220.0
## The camera moves this far before the lamps round it are placed again.
const REBUILD_M := 60.0
## Real lights: at most MAX_LIGHTS, the heads nearest the camera within LIGHT_M (heads behind the camera further than
## BEHIND_M are left to the decals). The cost lever: each light costs per pixel it covers.
const MAX_LIGHTS := 24
const LIGHT_M := 120.0
const BEHIND_M := 28.0
## The band over which a real light fades out and its decal fades in.
const FADE_M := 22.0
## Decals for the heads past the lights, at most MAX_DECALS, gone by DECAL_M.
const MAX_DECALS := 72
const DECAL_M := 200.0
## Seconds between picks of which heads get lights and decals.
const PICK_S := 0.2
## The haze cone under a lit head: length and bottom radius (metres), and its strength in the old city and elsewhere.
const CONE_H := 7.5
const CONE_R := 3.2
const CONE_OLD := 1.0
const CONE_ELSE := 0.35
## The street glow (P2-052 round 2): one wide, soft warm light hung over the camera, the summed spill of the lamps
## round the player off the road, the walls and the haze. Its strength follows how many lamps stand within GLOW_NEAR_M.
const GLOW_H := 14.0
const GLOW_ENERGY := 2.6
const GLOW_NEAR_M := 45.0
## The far pool decal of a pole: long along the road, narrow across it (a street lamp optic throws its light along
## the carriageway; neighbours 30 m apart overlap into a band with a brighter core under each head).
const POOL_ALONG := 40.0
const SHEEN_RANGE := 36.0
const POOL_ACROSS := 9.0
const POLE_H := 8.5
const ARM := 1.8
## Wall bracket lamps in galis and car-free streets (WORLD_LOGIC.md: deep galis are lit by their own lamps).
const WALL_SPACING := 9.0
const BRACKET := 0.7
## The car roads that get lamps (OSM classes; service roads, galis and paths get theirs from the area kits).
const CLASSES := ["motorway", "trunk", "primary", "secondary", "tertiary", "unclassified", "residential", "living_street",
	"motorway_link", "trunk_link", "primary_link", "secondary_link", "tertiary_link"]

var night := 0.0
var gain := 1.0
var _stream: Node = null
var _centre := Vector3(INF, INF, INF)
var _pieces_seen := -1
var _old_boxes: Array = []
## per head: position, aim (unit), colour (sRGB), energy at full night, light range, pool size [along, across], kind (0
## pole, 1 wall), ground height under the pool
var _heads: Array[Vector3] = []
var _aim: Array[Vector3] = []
var _col: Array[Color] = []
var _head_e: Array[float] = []
var _range: Array[float] = []
var _pool: Array[Vector3] = []
var _old: Array[bool] = []
## the heads that flicker (indices), and the light now on each head (or null)
var _flicker: Array[int] = []
var _light_of := {}
var _poles: MultiMeshInstance3D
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
var _street_glow: SpotLight3D
var _t := 0.0
var _pick_t := 0.0
## the radius of the real light set now (eased, so the crossfade band does not jump)
var _r := LIGHT_M
## debug A/B (stream('lamps')): {lights: n, decals: bool, halos: bool, glow: bool}
var ab := {"lights": MAX_LIGHTS, "decals": true, "halos": true, "glow": true}
## What the last placement and pick did (state().time.live.streetLamps): lamps placed and candidates left out, by
## reason, and the lights, decals and colours in use.
var stats := {"lamps": 0, "wall": 0, "lit": 0, "decals": 0, "lightM": 0.0, "glow": 0.0, "led": 0, "sodium": 0, "bulb": 0, "dead": 0, "flicker": 0,
	"inLane": 0, "junction": 0, "ground": 0, "blocked": 0, "near": 0, "street": 0}


func _ready() -> void:
	var pole_mat := StandardMaterial3D.new()
	pole_mat.albedo_color = Color(0.5, 0.51, 0.5)
	pole_mat.roughness = 0.55
	pole_mat.metallic = 0.4
	pole_mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	_poles = _mm("Poles", Meshes.pole(POLE_H, ARM), pole_mat, GeometryInstance3D.SHADOW_CASTING_SETTING_ON)
	_brackets = _mm("Brackets", Meshes.bracket(BRACKET), pole_mat, GeometryInstance3D.SHADOW_CASTING_SETTING_OFF)
	_head_mat.shader = HEAD_SHADER
	_glow = _mm("Heads", Meshes.head(), _head_mat, GeometryInstance3D.SHADOW_CASTING_SETTING_OFF, true)
	_halo_mat.shader = HALO_SHADER
	_halo_mat.render_priority = 1
	var q := QuadMesh.new()
	q.size = Vector2(1, 1)
	_halos = _mm("Halos", q, _halo_mat, GeometryInstance3D.SHADOW_CASTING_SETTING_OFF, true)
	# the halos are billboards of a few metres: a box round every head keeps them from being culled at a frame edge
	_halos.extra_cull_margin = 8.0
	_pool_tex = Meshes.pool_texture(96)
	# a faint visible cone under each lit head where the haze is thick (the old city, dusk): never strong
	_cone_mat.shader = CONE_SHADER
	_cones = _mm("Cones", Meshes.cone(CONE_H, CONE_R), _cone_mat, GeometryInstance3D.SHADOW_CASTING_SETTING_OFF, true)
	_cones.extra_cull_margin = 4.0
	for i in MAX_LIGHTS:
		var s := SpotLight3D.new()
		# a soft centre-weighted cone; its tilt toward the road stretches the pool along it. (A light cookie,
		# Light3D.light_projector with a generated ImageTexture, turned the light near black on Metal in 4.7: not used.)
		# wide and long enough to light the road where it reflects toward a low camera 20 to 40 m off (round 2 sheen)
		s.spot_angle = 74.0
		s.spot_angle_attenuation = 1.8
		s.spot_attenuation = 2.0
		# a soft sheen streak on the asphalt toward the camera (the night road twins are smoother, stylised_b)
		s.light_specular = 1.0
		s.shadow_enabled = false
		s.light_volumetric_fog_energy = 0.0
		s.distance_fade_enabled = true
		s.visible = false
		add_child(s)
		_lights.append(s)
	_street_glow = SpotLight3D.new()
	_street_glow.name = "StreetGlow"
	_street_glow.light_color = LED_4000.lerp(LED_3500, 0.5)
	_street_glow.spot_range = 34.0
	_street_glow.spot_angle = 74.0
	_street_glow.spot_angle_attenuation = 0.6
	_street_glow.spot_attenuation = 1.3
	_street_glow.light_specular = 0.0
	_street_glow.shadow_enabled = false
	_street_glow.light_volumetric_fog_energy = 0.0
	_street_glow.visible = false
	add_child(_street_glow)
	_apply_night()


func _mm(n: String, mesh: Mesh, mat: Material, shadow: GeometryInstance3D.ShadowCastingSetting, colours := false) -> MultiMeshInstance3D:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = colours
	mm.mesh = mesh
	var mi := MultiMeshInstance3D.new()
	mi.name = n
	mi.multimesh = mm
	mi.material_override = mat
	mi.cast_shadow = shadow
	mi.set_meta("dressing", true)
	add_child(mi)
	return mi


## The night (0 day, 1 full night) and the look's lamp gain; called by stylised_b on every relight.
func set_night(n: float, lamp_gain: float) -> void:
	# a live relight calls this many times a minute: skip the steps too small to see (the endpoints always land)
	if is_inside_tree() and absf(n - night) < 0.01 and absf(lamp_gain - gain) < 0.02 and n != 0.0 and n != 1.0:
		return
	night = n
	gain = lamp_gain
	if is_inside_tree():
		_apply_night()


func _apply_night() -> void:
	var g := clampf(gain / 4.0, 0.5, 1.6)
	_head_mat.set_shader_parameter("energy", 0.0 if night < 0.05 else (2.0 + 4.0 * night) * g)
	_halo_mat.set_shader_parameter("strength", clampf((night - 0.1) / 0.5, 0.0, 1.0) * 0.55)
	_halos.visible = night > 0.1 and bool(ab.halos)
	_cone_mat.set_shader_parameter("strength", clampf((night - 0.2) / 0.5, 0.0, 1.0) * 0.03)
	_cones.visible = night > 0.2 and bool(ab.halos)
	# the lights and decals follow on the next frame, not inside the live relight step (relight_live_street holds that
	# step to 4 ms a frame)
	_pick_t = PICK_S


## The debug A/B of the night rig (stream('lamps', opts)): the light cap, and decals, halos and the street glow on or off.
func set_ab(o: Dictionary) -> Dictionary:
	if o.has("lights"):
		ab.lights = clampi(int(o.lights), 0, MAX_LIGHTS)
	for k in ["decals", "halos", "glow"]:
		if o.has(k):
			ab[k] = bool(o[k])
	_apply_night()
	_pick()
	return {"ab": ab.duplicate(), "stats": stats.duplicate()}


func _process(delta: float) -> void:
	# the glow rides with the camera every frame (the lamps are placed twice a second)
	if _street_glow.visible:
		var gc := get_viewport().get_camera_3d()
		if gc != null:
			_street_glow.global_transform = Meshes.glow_frame(gc.global_transform, GLOW_H)
	if not _flicker.is_empty() and night >= 0.2:
		_flick()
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
	if not bool(_stream.get("booted")) or _stream.get("lanes") == null:
		return
	var cam := get_viewport().get_camera_3d()
	if cam == null:
		return
	var c := cam.global_position
	var n: int = (_stream.lanes.pieces as Dictionary).size()
	var moved := Vector2(c.x - _centre.x, c.z - _centre.z).length() > REBUILD_M
	if moved or n != _pieces_seen:
		_centre = c
		_pieces_seen = n
		_build(c)


## The lamp positions round `c`: [foot (on the ground), out (unit, from the pole toward the road)].
func _build(c: Vector3) -> void:
	var lanes: RefCounted = _stream.lanes
	var feet: Array = []
	var taken := {}
	var space := get_world_3d().direct_space_state
	for k in ["lamps", "wall", "inLane", "junction", "ground", "blocked", "near", "street"]:
		stats[k] = 0
	var walls: Array = []
	for id: String in lanes.near(c.x, c.z, RADIUS):
		var p: Dictionary = lanes.pieces[id]
		if p.kind != "lane" or int(p.layer) != 0:
			continue
		if not ("car" in (p.get("modes", ["car"]) as Array)):
			_wall_lamps(p, c, space, taken, walls)
			continue
		if not (str(p.cls) in CLASSES):
			continue
		for s: Array in Meshes.kerb_points(p.pts, float(p.width), SPACING):
			var q: Vector3 = s[0]
			if Vector2(q.x - c.x, q.z - c.z).length() > RADIUS:
				continue
			var cell := Vector2i(floori(q.x / 12.0), floori(q.z / 12.0))
			if taken.has(cell):
				stats.near += 1
				continue
			# the kerb side of the outermost lane only: no other lane within 2.2 m of the pole (no pole in a lane), and
			# none of the junction paths within 7 m (no pole in a junction)
			var other: Dictionary = lanes.closest(q.x, q.y, q.z, 2.2, func(o: Dictionary) -> bool: return int(o.layer) == 0, 3.0)
			if not other.is_empty():
				stats.inLane += 1
				continue
			var jn: Dictionary = lanes.closest(q.x, q.y, q.z, 7.0, func(o: Dictionary) -> bool: return o.kind == "path", 3.0)
			if not jn.is_empty():
				stats.junction += 1
				continue
			# on the ground at the kerb: not on a roof or a wall top, and nothing solid between the lane and the pole
			# (a building or a wall right at the lane edge)
			var g: Dictionary = _stream.ground_at(q.x, q.z, q.y + 6.0, true)
			if not g.hit or absf(float(g.y) - q.y) > 0.6:
				stats.ground += 1
				continue
			var lane_at: Vector3 = q + (s[1] as Vector3) * (float(p.width) * 0.5 + 1.3)
			var ray := PhysicsRayQueryParameters3D.create(lane_at + Vector3.UP * 1.5, q - (s[1] as Vector3) * 0.4 + Vector3.UP * 1.5, 1)
			if not space.intersect_ray(ray).is_empty():
				stats.blocked += 1
				continue
			taken[cell] = true
			feet.append([Vector3(q.x, float(g.y), q.z), s[1]])
	stats.lamps = feet.size()
	stats.wall = walls.size()
	_fill(feet, walls)


## Galis and car-free streets (no pole fits): a bulb on a bracket on the nearest wall every WALL_SPACING metres,
## sides taken in turn, 4.2 m up. A sideways ray from the lane centre finds the wall (the building shells collide).
## [bracket foot on the wall, out (unit, from the wall toward the lane)] into `walls`.
func _wall_lamps(p: Dictionary, c: Vector3, space: PhysicsDirectSpaceState3D, taken: Dictionary, walls: Array) -> void:
	var k := 0
	for s: Array in Meshes.kerb_points(p.pts, 0.0, WALL_SPACING):
		k += 1
		if k % 2 == 0:
			continue
		var side: Vector3 = -(s[1] as Vector3) if (k / 2) % 2 == 0 else (s[1] as Vector3)
		# from the lane's centre line (the kerb point less its offset)
		var at: Vector3 = (s[0] as Vector3) + (s[1] as Vector3) * (2.5 * 0.5 + 1.3)
		if Vector2(at.x - c.x, at.z - c.z).length() > RADIUS:
			continue
		var cell := Vector2i(floori(at.x / 8.0), floori(at.z / 8.0))
		if taken.has(cell):
			stats.near += 1
			continue
		# only where no car road runs within 9 m: a footway beside a street is lit by that street's poles (P2-075: wall
		# bulbs on both footways of a lit street washed the whole street flat orange)
		var car: Dictionary = _stream.lanes.closest(at.x, at.y, at.z, 9.0, func(o: Dictionary) -> bool: return int(o.layer) == 0 and o.kind == "lane" and "car" in (o.get("modes", ["car"]) as Array), 3.0)
		if not car.is_empty():
			stats.street += 1
			continue
		# at grade only (a footway on a skywalk or a deck would hang its bulb half way up a facade)
		var g: Dictionary = _stream.ground_at(at.x, at.z, at.y + 6.0, true)
		if not g.hit or absf(float(g.y) - at.y) > 0.6:
			stats.ground += 1
			continue
		var from := at + Vector3.UP * 4.2
		var hit := space.intersect_ray(PhysicsRayQueryParameters3D.create(from, from + side * 7.0, 1))
		if hit.is_empty() or absf((hit.normal as Vector3).y) > 0.3:
			stats.blocked += 1
			continue
		var n := Vector3((hit.normal as Vector3).x, 0.0, (hit.normal as Vector3).z).normalized()
		taken[cell] = true
		walls.append([hit.position as Vector3, n])


func _fill(feet: Array, walls: Array) -> void:
	if _old_boxes.is_empty() and _stream != null and _stream.get("frame") != null:
		for bx: Array in OLD_CITY:
			var p0: Dictionary = _stream.frame.geo_to_world(bx[0], bx[2])
			var p1: Dictionary = _stream.frame.geo_to_world(bx[1], bx[3])
			_old_boxes.append(Rect2(Vector2(minf(p0.x, p1.x), minf(p0.z, p1.z)), Vector2(absf(p1.x - p0.x), absf(p1.z - p0.z))))
	var pm := _poles.multimesh
	var bm := _brackets.multimesh
	var hm := _glow.multimesh
	var om := _halos.multimesh
	pm.instance_count = feet.size()
	bm.instance_count = walls.size()
	hm.instance_count = feet.size() + walls.size()
	om.instance_count = feet.size() + walls.size()
	_heads.clear()
	_aim.clear()
	_col.clear()
	_head_e.clear()
	_range.clear()
	_pool.clear()
	_old.clear()
	_flicker.clear()
	for k in ["led", "sodium", "bulb", "dead", "flicker"]:
		stats[k] = 0
	for i in feet.size():
		var foot: Vector3 = feet[i][0]
		var out: Vector3 = feet[i][1]
		var b := Basis(Vector3.UP.cross(out), Vector3.UP, out)
		pm.set_instance_transform(i, Transform3D(b, foot))
		var head := foot + out * ARM + Vector3.UP * (POLE_H - 0.15)
		hm.set_instance_transform(i, Transform3D(b, head))
		om.set_instance_transform(i, Transform3D(Basis(), head + Vector3.DOWN * 0.08))
		# down and a little toward the road: the pool's centre lands about 2.5 m further out than the head; the far
		# pool runs POOL_ALONG along the road and POOL_ACROSS over it (round 2: 18 by 10 read as a round blob)
		_add_head(i, foot, head, (Vector3.DOWN + out * 0.3).normalized(), false, 125.0, SHEEN_RANGE, Vector3(POOL_ALONG, POOL_ACROSS, foot.y))
	for j in walls.size():
		var foot: Vector3 = walls[j][0]
		var out: Vector3 = walls[j][1]
		var b := Basis(Vector3.UP.cross(out), Vector3.UP, out)
		bm.set_instance_transform(j, Transform3D(b, foot))
		var i := feet.size() + j
		var head := foot + out * BRACKET + Vector3.UP * 0.02
		hm.set_instance_transform(i, Transform3D(b.scaled(Vector3(0.6, 1.0, 0.45)), head))
		om.set_instance_transform(i, Transform3D(Basis().scaled(Vector3(0.6, 0.6, 0.6)), head + Vector3.DOWN * 0.06))
		_add_head(i, foot, head, (Vector3.DOWN + out * 0.45).normalized(), true, 18.0, 10.0, Vector3(10.0, 7.0, foot.y - 4.2))
	_pick()


## One head: its colour by area with a slight per-lamp shift, and its state (Delhi streets keep a few dead lamps and
## the odd flickering one: about 1 in 40 dead and 1 in 50 flickering, Meshes.lamp_state).
func _add_head(i: int, foot: Vector3, head: Vector3, aim: Vector3, wall: bool, e: float, rng: float, pool: Vector3) -> void:
	var old := _old_at(foot)
	var col := lamp_colour(old, wall, Meshes.lamp_hash(foot))
	if old:
		e *= OLD_GAIN
	_count(col)
	col = col.lerp(Color.WHITE, (Meshes.lamp_hash(foot + Vector3(7.0, 0.0, 3.0)) - 0.5) * 0.12)
	var st := Meshes.lamp_state(Meshes.lamp_hash(foot + Vector3(-5.0, 0.0, 11.0)))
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


func _old_at(p: Vector3) -> bool:
	for r: Rect2 in _old_boxes:
		if r.has_point(Vector2(p.x, p.z)):
			return true
	return false


func _count(c: Color) -> void:
	if c == SODIUM:
		stats.sodium += 1
	elif c == BULB:
		stats.bulb += 1
	else:
		stats.led += 1


## The colour of a lamp (sRGB) by area (P2-075): warm white LED (about 4000 K, some 3500 K) on every pole outside the
## old city, so on the arterials, CP and Lutyens; in the old city the poles are warm white LED too, with about 1 in 8
## still on its old sodium head (an accent, round 2: a third sodium washed the old streets orange), and the gali
## brackets are part warm bulbs, part LED. `h` is the lamp's own 0..1 draw. Pure; tested in game/tests/test_style.gd.
static func lamp_colour(old_city: bool, wall: bool, h: float) -> Color:
	if old_city:
		if wall:
			return BULB if h < 0.4 else (LED_3500 if h < 0.75 else LED_4000)
		return SODIUM if h < 0.12 else (LED_3500 if h < 0.55 else LED_4000)
	if wall:
		return LED_4000 if h < 0.6 else LED_3500
	return LED_4000 if h < 0.7 else LED_3500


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
			l.light_energy = _head_e[i] * night * f


## Which heads get a real light and which a decal, from the camera now (every PICK_S seconds and on every change).
func _pick() -> void:
	if not is_inside_tree():
		return
	var on := night >= 0.2 and not _heads.is_empty()
	var cam := get_viewport().get_camera_3d()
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
	var order: Array = []
	for i in _heads.size():
		var d := _heads[i].distance_to(c)
		if d <= DECAL_M:
			order.append([d, i])
	order.sort_custom(func(a: Array, b: Array) -> bool: return a[0] < b[0])
	# the real light set: the nearest heads within LIGHT_M, less the ones well behind the camera
	var cap: int = ab.lights
	var lit: Array = []
	var near := 0
	for o: Array in order:
		var d: float = o[0]
		if d <= GLOW_NEAR_M:
			near += 1
		if d > LIGHT_M or lit.size() >= cap:
			continue
		if _head_e[o[1]] <= 0.0:
			continue
		var to: Vector3 = _heads[o[1]] - c
		if d > BEHIND_M and to.dot(fwd) < -0.3 * d:
			continue
		lit.append(o)
	# the set's radius: LIGHT_M, or closer when the cap is reached; eased so the fade band does not jump
	var r := LIGHT_M if lit.size() < cap or lit.is_empty() else minf(LIGHT_M, float(lit[-1][0]) + 4.0)
	_r = r if absf(r - _r) > 40.0 else lerpf(_r, r, 0.35)
	var taken := {}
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
		l.light_energy = _head_e[i] * night * (Meshes.flicker(get_node("/root/SimClock").t, i) if i in _flicker and has_node("/root/SimClock") else 1.0)
		l.spot_range = _range[i]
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
	stats.lit = lit.size()
	stats.lightM = snappedf(_r, 0.1)
	# the decals: every head past the lights' full band (crossfading in where a light fades out), nearest first
	var used := 0
	if ab.decals:
		for o: Array in order:
			if used >= MAX_DECALS:
				break
			var d: float = o[0]
			var i: int = o[1]
			if _head_e[i] <= 0.0:
				continue
			var f := 1.0
			if taken.has(i):
				f = smoothstep(_r - FADE_M, _r, d)
				if f <= 0.02:
					continue
			_decal(used, i, f)
			used += 1
	for k in range(used, _decals.size()):
		_decals[k].visible = false
	stats.decals = used
	# the street glow over the camera, as strong as the lamps near it allow (half at least: the haze glows anyway, and a
	# street with its poles out of reach left the foreground black, round 2)
	_street_glow.visible = bool(ab.glow)
	if _street_glow.visible:
		_street_glow.light_energy = GLOW_ENERGY * night * clampf(near / 4.0, 0.5, 1.0)
		_street_glow.global_transform = Meshes.glow_frame(cam.global_transform, GLOW_H)
	stats.glow = snappedf(_street_glow.light_energy, 0.01) if _street_glow.visible else 0.0


## Decal `k` of the pool on head `i`, at `f` of its strength: projected straight down on the ground under the pool
## centre and on whatever stands there up to 6 m (kerbs, cars, wall bases), emission only.
func _decal(k: int, i: int, f: float) -> void:
	while _decals.size() <= k:
		var nd := Decal.new()
		nd.texture_emission = _pool_tex
		nd.albedo_mix = 0.0
		nd.upper_fade = 0.25
		nd.lower_fade = 0.4
		nd.normal_fade = 0.25
		nd.distance_fade_enabled = true
		nd.distance_fade_begin = DECAL_M - 70.0
		nd.distance_fade_length = 70.0
		nd.cull_mask = 1
		add_child(nd)
		_decals.append(nd)
	var dc := _decals[k]
	var h := _heads[i]
	var pool := _pool[i]
	# along the aim's level part (the road), centred where the aim meets the ground
	var a := _aim[i]
	var out := Vector3(a.x, 0.0, a.z).normalized()
	var drop := maxf(h.y - pool.z, 1.0)
	var centre := Vector3(h.x, pool.z, h.z) + out * (drop * Vector3(a.x, 0.0, a.z).length() / maxf(-a.y, 0.2))
	var side := Vector3.UP.cross(out)
	dc.transform = Transform3D(Basis(side, Vector3.UP, out), centre + Vector3.UP * 2.0)
	dc.size = Vector3(pool.x, 8.0, pool.y)
	dc.modulate = _col[i]
	dc.emission_energy = 0.42 * night * f * (1.0 if _head_e[i] > 60.0 else 0.7)
	dc.visible = true
