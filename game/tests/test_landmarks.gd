## Landmark LOD slots (P2-006; game/world/landmark_slots.gd, the landmark file read by tile_index.gd): the level a
## landmark shows by distance, the far silhouette of a hero, the cap of 2 heroes at full detail, and the landmark
## file and pins of the committed test block.
extends RefCounted

const LandmarkSlots := preload("res://world/landmark_slots.gd")
const TileIndex := preload("res://world/streaming/tile_index.gd")
const TileReader := preload("res://world/streaming/tile_reader.gd")
const TEST_TILES := "res://world/test_tiles/"
const Haze := preload("res://world/landmarks/landmark_haze.gd")
const FlyMode := preload("res://camera/fly_mode.gd")
const HAZE_SHADER := "res://world/landmarks/landmark_haze.gdshader"
const HAZE_FAR_SHADER := "res://world/landmarks/landmark_haze_far.gdshader"
const HAZE_INC := "res://world/landmarks/landmark_haze.gdshaderinc"
const HAZE_AIR_SHADER := "res://world/landmarks/landmark_haze_air.gdshader"
const HAZE_AIR_FAR_SHADER := "res://world/landmarks/landmark_haze_air_far.gdshader"

var t
var tree: SceneTree


func _hero(id: String, x: float, z: float) -> Dictionary:
	return {
		"id": id, "tier": "hero", "pos": [x, 210.0, z],
		"lod": {"slots": [{"level": 0, "fromM": 0, "toM": 350}, {"level": 1, "fromM": 350, "toM": 900}, {"level": 2, "fromM": 900, "toM": 1800}], "far": {"fromM": 1800, "toM": 6000}},
	}


func _marker(id: String, x: float, z: float) -> Dictionary:
	return {"id": id, "tier": "marker", "pos": [x, 210.0, z], "lod": {"slots": [{"level": 0, "fromM": 0, "toM": 700}], "far": null}}


func test_level_by_distance() -> void:
	var lod: Dictionary = _hero("a", 0.0, 0.0).lod
	t.ok(LandmarkSlots.level_at(lod, 0.0) == 0 and LandmarkSlots.level_at(lod, 349.9) == 0, "full detail to 350 m")
	t.ok(LandmarkSlots.level_at(lod, 350.0) == 1 and LandmarkSlots.level_at(lod, 1000.0) == 2, "the lower levels follow, each from where the last ends")
	t.ok(LandmarkSlots.level_at(lod, 1800.0) == LandmarkSlots.FAR and LandmarkSlots.level_at(lod, 5999.0) == LandmarkSlots.FAR, "past the last level a hero shows its far silhouette")
	t.ok(LandmarkSlots.level_at(lod, 6000.0) == LandmarkSlots.HIDDEN, "past its visibility distance it shows nothing")
	t.ok(LandmarkSlots.level_at(_marker("m", 0.0, 0.0).lod, 800.0) == LandmarkSlots.HIDDEN, "a marker has no far silhouette")


func test_at_most_two_heroes_at_full_detail() -> void:
	var lms := [_hero("near", 100.0, 0.0), _hero("mid", 0.0, 200.0), _hero("third", -300.0, 0.0), _hero("far", 0.0, -3000.0), _marker("m1", 50.0, 50.0), _marker("m2", 5000.0, 0.0)]
	var limits := {"heroesAtFullDetailInView": 2}
	var plan: Array = LandmarkSlots.plan(lms, limits, Vector3(0.0, 0.0, 0.0))
	t.ok(LandmarkSlots.heroes_at_full_detail(plan) == 2, "three heroes within 350 m, two at full detail")
	var by := {}
	for e: Dictionary in plan:
		by[e.id] = e
	t.ok(by.near.level == 0 and by.mid.level == 0 and by.third.level == 1, "the two nearest keep level 0, the third drops to level 1")
	t.ok(by.far.level == LandmarkSlots.FAR and by.m1.level == 0 and not by.has("m2"), "a hero 3 km off shows its silhouette, a marker 5 km off nothing")
	t.ok(plan[0].id == "m1" and plan[1].id == "near", "the plan is nearest first")
	t.ok(LandmarkSlots.heroes_at_full_detail(LandmarkSlots.plan(lms, {"heroesAtFullDetailInView": 1}, Vector3.ZERO)) == 1 and LandmarkSlots.cap({}) == 2, "the cap comes from the file, 2 without one")
	# the height of the eye does not count: distances are in the ground plane
	t.ok(LandmarkSlots.plan(lms, limits, Vector3(0.0, 500.0, 0.0))[1].level == 0, "the eye's height does not change the plan")


func test_the_landmark_file_and_pins_of_the_test_block() -> void:
	var index: RefCounted = TileIndex.open(TEST_TILES)
	t.ok(index.error == "", "the test block opens")
	t.ok(index.landmarks.size() > 100 and index.far_landmarks.size() == 5, "the landmark file lists the placed landmarks (%d) and the 5 far ones" % index.landmarks.size())
	t.ok(LandmarkSlots.cap(index.landmark_limits) == 2 and int(index.landmark_limits.get("farSilhouetteTriangles", 0)) == 2000, "the limits: 2 heroes at full detail, 2,000 triangles a far silhouette")
	var heroes := []
	for lm: Dictionary in index.landmarks:
		if lm.tier == "hero":
			heroes.append(lm)
	t.ok(heroes.size() == 3, "three heroes in the pilot (%d)" % heroes.size())
	for h: Dictionary in heroes:
		var s: Variant = h.get("silhouette")
		t.ok(s != null and int(index.silhouettes[int(s)].triangles) <= 2000 and int(index.silhouettes[int(s)].triangles) > 0, "hero %s has a far silhouette under 2,000 triangles" % h.id)
		t.ok(h.lod.slots.size() == 3 and h.lod.far is Dictionary, "hero %s has a chain of 3 levels and a far slot" % h.id)
	for f: Dictionary in index.far_landmarks:
		t.ok(not bool(f.reachable) and not bool(f.nav) and not index.has(Vector2i(floori(float(f.pos[0]) / 250.0), floori(float(f.pos[2]) / 250.0))), "far landmark %s is in no tile and is no map destination" % f.id)
	# from the middle of the pilot no more than two heroes are ever at full detail
	for lm: Dictionary in heroes:
		var plan: Array = LandmarkSlots.plan(index.landmarks, index.landmark_limits, Vector3(float(lm.pos[0]), 0.0, float(lm.pos[2])))
		t.ok(LandmarkSlots.heroes_at_full_detail(plan) <= 2 and LandmarkSlots.heroes_at_full_detail(plan) >= 1, "standing at %s: 1 or 2 heroes at full detail" % lm.id)
	# a landmark pin of a test block tile carries its tier and its front
	var found := 0
	for key: Vector2i in index.tiles:
		var tile: Dictionary = TileReader.read(index.path(key))
		if not tile.get("ok", false):
			continue
		for p: Dictionary in tile.pins:
			if p.kind == "landmark":
				found += 1
				t.ok(str(p.id).begins_with("lm:") and p.has("tier") and p.has("mode"), "landmark pin %s has its tier and mode" % p.id)
	t.ok(found > 0, "the test block has landmark pins (%d)" % found)


## P2-312 (owner 2026-11-22): from the air a far landmark fades with the city at 2, 5 and 10 km, and up close it takes
## no more haze than the city. Fly mode draws with its own thinned haze (fly_mode.gd haze_scale).
func test_landmark_haze_follows_the_city_from_the_air() -> void:
	var cap := 0.7
	for street_d: float in [0.0026, 0.0034, 0.0042]:
		var d := street_d * FlyMode.haze_scale(800.0)
		for m: float in [600.0, 1260.0, 2000.0, 5000.0, 10000.0]:
			t.near(Haze.landmark_fog(m, 790.0, d, cap), Haze.city_fog(m, d), 1e-6, "800 m up, %d m off, density %.4f: the landmark's fog is the city's" % [int(m), street_d])
			# (P2-688) the far city's haze distance, as the far rings (far_haze.gdshaderinc)
			t.near(Haze.fog_distance_scale(m, 790.0, d, cap), Haze.far_dist(m) / m, 1e-6, "800 m up: the engine fog reads the far haze distance (%d m)" % int(m))
	# the old skyline haze (the world's street density, cap 0.7) was 0.7 at 10 km where the city's was 0.993
	var fly_d := 0.0026 * FlyMode.haze_scale(800.0)
	t.less(absf(Haze.landmark_fog(10000.0, 790.0, fly_d, cap) - Haze.scene_fog(10000.0, fly_d)), 0.001, "10 km from the air: lost in the haze like the city")


## P2-688: the far haze distance: the true distance under the knee, slower past it, back to the true distance by the
## far plane (so the ring's end is whole fog); never more than the distance, never falling.
func test_far_haze_distance() -> void:
	for m: float in [10.0, 300.0, 999.0, 1000.0]:
		t.near(Haze.far_dist(m), m, 1e-6, "under the knee: the true distance (%d m)" % int(m))
	t.near(Haze.far_dist(2500.0), 1000.0 + 1500.0 * Haze.HAZE_SLOPE, 1e-6, "2.5 km: the knee plus the slope's share")
	t.near(Haze.far_dist(5800.0), 5800.0, 1e-6, "the far plane: the true distance")
	var last := 0.0
	for i in range(0, 121):
		var m := float(i) * 50.0
		var f := Haze.far_dist(m)
		t.ok(f <= m + 1e-6 and f >= last - 1e-6, "never more than the distance, never falling (%d m)" % int(m))
		last = f
	var code := FileAccess.get_file_as_string("res://world/lod/far_haze.gdshaderinc")
	for k: String in ["haze_knee_m = %.1f" % Haze.HAZE_KNEE_M, "haze_slope = %s" % str(Haze.HAZE_SLOPE), "haze_back_from = %.1f" % Haze.HAZE_BACK_FROM, "haze_back_to = %.1f" % Haze.HAZE_BACK_TO]:
		t.ok(code.find(k) >= 0, "far haze shader default %s" % k)


func test_landmark_haze_street_ceiling() -> void:
	var cap := 0.7
	var d := 0.0026
	t.near(Haze.landmark_fog(300.0, 1.7, d, cap), Haze.scene_fog(300.0, d), 1e-6, "street, 300 m: the scene fog (under the ceiling, no jump at the level switch)")
	t.near(Haze.landmark_fog(2500.0, 1.7, d, cap), cap, 1e-6, "street, 2.5 km: the ceiling keeps the hero over the city")
	t.near(Haze.landmark_fog(2500.0, 120.0, d, cap), cap, 1e-6, "120 m up (the fly places' height), 2.5 km: still the ceiling")
	t.ok(Haze.landmark_fog(7000.0, 1.7, d, cap) > 0.8, "street, 7 km: the ceiling lets go with distance (%.3f)" % Haze.landmark_fog(7000.0, 1.7, d, cap))
	t.near(Haze.landmark_fog(10000.0, 1.7, d, cap), Haze.scene_fog(10000.0, d), 1e-6, "street, 10 km: no ceiling left")
	t.near(Haze.landmark_fog(2500.0, 450.0, d, cap), Haze.city_fog(2500.0, d), 1e-6, "450 m up: no ceiling")
	for m: float in [500.0, 1000.0, 2500.0, 6000.0]:
		for hm: float in [1.7, 200.0, 300.0]:
			var lf := Haze.landmark_fog(m, hm, d, cap)
			t.ok(lf <= Haze.city_fog(m, d) + 1e-6, "never hazier than the city (%d m, %d m up)" % [int(m), int(hm)])
			# the shader's fog distance gives the engine's fog exactly that amount
			t.near(Haze.scene_fog(m * Haze.fog_distance_scale(m, hm, d, cap), d), lf, 1e-4, "the shortened fog distance gives the ceiling (%d m, %d m up)" % [int(m), int(hm)])
	t.near(Haze.fog_distance_scale(5000.0, 1.7, 0.0, cap), 1.0, 1e-6, "no fog: nothing to scale")


func test_landmark_haze_shader_matches() -> void:
	var street: String = (load(HAZE_SHADER) as Shader).code
	var street_far: String = (load(HAZE_FAR_SHADER) as Shader).code
	var air: String = (load(HAZE_AIR_SHADER) as Shader).code
	var air_far: String = (load(HAZE_AIR_FAR_SHADER) as Shader).code
	var code := FileAccess.get_file_as_string(HAZE_INC)
	for c: String in [street, street_far, air, air_far]:
		t.ok(c.find(HAZE_INC) >= 0, "every skyline shader is the one body")
	# (P2-312 round 2) the street keeps its own fog in the fog light colour: the engine's fog toward the low sun is near
	# white and washed the street heroes out; the air passes take the engine's fog
	# (P2-655) and never with fog_disabled: in Godot 4.7 it drops the shader's own FOG too, so the street passes drew no
	# haze at all (far landmarks crisp and lit over a hazed city at night, owner 2026-11-28)
	for c: String in [street, street_far]:
		t.ok(c.find("#define STREET") >= 0 and c.find("fog_disabled") < 0, "the street passes draw their own fog (FOG), not disabled")
	for c: String in [air, air_far]:
		t.ok(c.find("#define AIR") >= 0 and c.find("fog_disabled") < 0, "the air passes take the engine's own fog (colour, aerial perspective, sun scatter)")
		t.ok(c.find("blend_mix") >= 0 and c.find("depth_draw_always") >= 0, "the air passes blend over the street ones, with depth writes")
	t.ok(street.find("blend_mix") < 0 and street_far.find("blend_mix") >= 0 and street_far.find("depth_draw_always") >= 0, "levels 1 and 2 opaque from the street; the far level blended with depth writes")
	t.ok(street_far.find("#define FAR_FADE") >= 0 and air_far.find("#define FAR_FADE") >= 0 and street.find("FAR_FADE") < 0 and air.find("FAR_FADE") < 0, "only the far shaders fade")
	t.ok(code.find("FOG = vec4(fog_color, min(f, cap))") >= 0, "the street fog is the P2-106 one: the fog light colour, at most the ceiling")
	for k: String in ["cap_high_from = %.1f" % Haze.CAP_HIGH_FROM, "cap_high_to = %.1f" % Haze.CAP_HIGH_TO, "cap_far_from = %.1f" % Haze.CAP_FAR_FROM,
			"cap_far_to = %.1f" % Haze.CAP_FAR_TO, "fade_from = %s" % str(Haze.FADE_FROM), "fade_to = %s" % str(Haze.FADE_TO), "reach_m = %.1f" % Haze.REACH_M]:
		t.ok(code.find(k) >= 0, "shader default %s" % k)
	t.ok(code.find("MAIN_CAM_INV_VIEW_MATRIX") >= 0, "the blend runs only in the main camera's passes (shadows cast the street shape)")


## P2-312 round 2: the share of the air pass. None from the street up to 3 km (the street pass alone, as P2-106), all of
## it high up or far off, and a smooth ramp between.
func test_landmark_haze_air_share() -> void:
	for m: float in [300.0, 1000.0, 2300.0, 2600.0, 2900.0]:
		t.near(Haze.air_weight(m, 1.7, m), 0.0, 1e-9, "street, %d m: the street haze alone" % int(m))
		t.near(Haze.air_weight(m, 120.0, m), 0.0, 1e-9, "120 m up (the fly places), %d m: the street haze alone" % int(m))
	t.near(Haze.air_weight(2500.0, 450.0, 2500.0), 1.0, 1e-9, "450 m up: the air pass alone")
	t.near(Haze.air_weight(10000.0, 1.7, 10000.0), 1.0, 1e-9, "street, 10 km: the air pass alone")
	var w := Haze.air_weight(2500.0, 300.0, 2500.0)
	t.ok(w > 0.3 and w < 0.7, "300 m up: half way (%.3f)" % w)
	var last := 0.0
	for hm: float in [0.0, 150.0, 200.0, 250.0, 300.0, 350.0, 400.0, 450.0, 800.0]:
		var a := Haze.air_weight(2500.0, hm, 2500.0)
		t.ok(a >= last, "the air share only grows with height (%d m: %.3f)" % [int(hm), a])
		last = a
	# a far shape: the air pass (alpha air * fa) over the street pass leaves 1 - air of the street pass and air * (1 - fa)
	# of the background at every share (no see-through mid band)
	for air: float in [0.0, 0.25, 0.5, 0.75, 0.99, 1.0]:
		for fa: float in [0.0, 0.4, 1.0]:
			var ab := air * fa
			var asf := Haze.street_far_alpha(air, fa)
			t.ok(asf >= 0.0 and asf <= 1.0 + 1e-6, "street far alpha in range (air %.2f, fade %.1f: %.3f)" % [air, fa, asf])
			t.near((1.0 - ab) * asf, 1.0 - air, 1e-4, "street share 1 - air (air %.2f, fade %.1f)" % [air, fa])
			t.near((1.0 - ab) * (1.0 - asf), air * (1.0 - fa), 1e-4, "background share air x (1 - fade) (air %.2f, fade %.1f)" % [air, fa])
	t.near(Haze.street_fog(2500.0, 0.0026, 0.7), 0.7, 1e-9, "street pass, 2.5 km: the ceiling")
	t.near(Haze.street_fog(300.0, 0.0026, 0.7), Haze.scene_fog(300.0, 0.0026), 1e-9, "street pass, 300 m: the scene fog")


func test_landmark_far_fade() -> void:
	var cap := 0.7
	t.near(Haze.far_alpha(Haze.landmark_fog(2500.0, 1.7, 0.0042, cap)), 1.0, 1e-6, "street, dawn haze, 2.5 km: the silhouette stays whole")
	t.near(Haze.far_alpha(Haze.landmark_fog(5400.0, 1.7, 0.0026, cap)), 1.0, 1e-6, "street, 5.4 km (Qutub on the backdrop): whole")
	t.ok(Haze.far_alpha(Haze.landmark_fog(10000.0, 1.7, 0.0026, cap)) < 0.01, "street, 10 km: gone into the sky")
	var fly_d := 0.0026 * FlyMode.haze_scale(800.0)
	t.near(Haze.far_alpha(Haze.landmark_fog(2150.0, 790.0, fly_d, cap)), 1.0, 1e-6, "800 m up, 2 km: whole")
	# (P2-688) the far city past 1 km keeps a faint read (the far haze distance), so 5 km from the air fades as the city
	# does there, not whole
	var a5 := Haze.far_alpha(Haze.landmark_fog(5050.0, 790.0, fly_d, cap))
	t.ok(a5 < 1.0 and a5 <= Haze.far_alpha(Haze.city_fog(5050.0, fly_d)) + 1e-6, "800 m up, 5 km: fading as the city does (%.3f)" % a5)
	t.ok(Haze.far_alpha(Haze.landmark_fog(10000.0, 790.0, fly_d, cap)) < 0.05, "800 m up, 10 km: gone")


func test_landmark_haze_density_is_the_drawing_cameras() -> void:
	var world := Environment.new()
	world.fog_enabled = true
	world.fog_density = 0.0026
	var cam := Camera3D.new()
	t.near(Haze.camera_density(cam, world), 0.0026, 1e-9, "a camera with no Environment draws with the world's")
	var own := world.duplicate() as Environment
	own.fog_density = 0.0026 * FlyMode.haze_scale(800.0)
	cam.environment = own
	t.near(Haze.camera_density(cam, world), own.fog_density, 1e-9, "fly mode's own thinned Environment wins")
	own.fog_enabled = false
	t.near(Haze.camera_density(cam, world), 0.0, 1e-9, "fog off: no haze")
	t.near(Haze.camera_density(null, null), 0.0, 1e-9, "no camera and no world: no haze")
	cam.free()


## P2-655 (owner 2026-11-28: from the Red Fort at night the far temple and Jama Masjid stayed crisp): the street ceiling
## lets go at night, so a far landmark takes the city's fog; by day it keeps the hero over the haze.
func test_landmark_haze_no_ceiling_at_night() -> void:
	var day := Color(0.86, 0.77, 0.62)
	var night := Color(0.16, 0.16, 0.19)
	t.near(Haze.night_of(day), 0.0, 1e-6, "the day's fog light colour is day")
	t.near(Haze.night_of(night), 1.0, 1e-6, "the night preset's fog colour (light_night.tres) is night")
	t.near(Haze.night_cap(0.7, day), 0.7, 1e-6, "day: the ceiling holds")
	t.near(Haze.night_cap(0.7, night), 1.0, 1e-6, "night: no ceiling")
	var d := 0.0034
	for m: float in [1000.0, 2000.0, 3000.0]:
		t.near(Haze.landmark_fog(m, 77.0, d, Haze.night_cap(0.7, night)), Haze.city_fog(m, d), 1e-6, "night, %d m: the city's fog" % int(m))


## P2-655: a part's wash comes from the uplights near its stone: lamps turned down, and lamps of another building in the
## same box, are left out; nearest first.
func test_flood_lamps_for_a_part() -> void:
	var FL: GDScript = load("res://world/landmarks/flood_light.gd")
	var box := AABB(Vector3(0, 0, 0), Vector3(100, 10, 20))
	var verts := PackedVector3Array([Vector3(0, 0, 0), Vector3(10, 8, 0), Vector3(10, 0, 0)])
	var fittings := [
		[Vector3(5, 0.4, -4), Vector3(0, 0.7, 0.7)],
		[Vector3(90, 0.4, -4), Vector3(0, 0.7, 0.7)],
		[Vector3(8, 3.0, -1), Vector3(0, -0.9, 0.3)],
		[Vector3(2, 0.4, -2), Vector3(0, 0.7, 0.7)],
	]
	var lamps: Array = FL.lamps_for(fittings, box, verts)
	t.ok(lamps.size() == 2, "two uplights by the stone (the far building's and the downlight left out): %d" % lamps.size())
	t.near(float(lamps[0][0]), 2.0, 0.01, "nearest first")
	t.ok(float(lamps[0][1]) > 0.4, "the light's point a hand out of the lens along its aim")
	t.near(float(lamps[0][7]), cos(deg_to_rad(FL.FIT_EDGE_DEG)), 0.001, "the beam's edge")
	var opts := {}
	FL.flood_opts(opts, 0.8, box, {"matte": 0.8, "far": 0.5}, fittings, verts)
	t.ok(not opts.has("flood_lamps"), "without fit: the even wash")
	FL.flood_opts(opts, 0.8, box, {"matte": 0.8, "far": 0.5, "fit": 1.0}, fittings, verts)
	t.ok((opts.get("flood_lamps", []) as Array).size() == 2, "with fit: the part's lamps")
	t.ok(not opts.has("flood_shadow"), "no occluders: no shadow map")


## (P2-661) A fit wash's shadow map: a pier between a lamp and the wall holds its light back past the pier's front,
## along its bearing only, under the line over its top; a lamp's own throw and edge come through lamps_for.
func test_flood_shadow_map() -> void:
	var FL: GDScript = load("res://world/landmarks/flood_light.gd")
	var lamps := [[0.0, 0.4, 0.0, 1.0, 0.0, 0.7, 0.7, 0.7]]
	t.ok(FL.shadow_map(lamps, []) == null, "no occluders: none")
	t.ok(FL.shadow_map(lamps, [[Vector3(40, 0, 0), 0.5, 9.0]]) == null, "an occluder past the reach: none")
	var tex: ImageTexture = FL.shadow_map(lamps, [[Vector3(5, 0, 0), 0.6, 9.0]])
	t.ok(tex != null, "a pier 5 m east of the lamp: a map")
	var img := tex.get_image()
	t.ok(img.get_width() == FL.SHADOW_BINS and img.get_height() == 1, "a row a lamp, SHADOW_BINS bearings")
	# bearing 0 (east, +x) is the middle bin
	var east := img.get_pixel(FL.SHADOW_BINS / 2, 0)
	t.near(east.r, 4.4, 0.05, "east: the pier's front at 4.4 m")
	t.near(east.g, (9.0 - 0.4) / 4.4, 0.01, "and the slope over its top from the lamp")
	t.near(east.b, 4.4, 0.05, "the steepest: the same pier")
	var north := img.get_pixel(FL.SHADOW_BINS / 4, 0)
	t.ok(north.r > 1000.0, "north (-z): clear")
	# a low lip 2 m east before the pier: the nearest is the lip, the steepest still the pier
	var img2: Image = (FL.shadow_map(lamps, [[Vector3(2.5, 0, 0), 0.5, 1.3], [Vector3(5, 0, 0), 0.6, 9.0]]) as ImageTexture).get_image()
	var e2 := img2.get_pixel(FL.SHADOW_BINS / 2, 0)
	t.near(e2.r, 2.0, 0.05, "the lip nearest")
	t.near(e2.a, (9.0 - 0.4) / 4.4, 0.01, "the pier steepest")
	var fittings := [[Vector3(5, 0.4, -4), Vector3(0, 0.7, 0.7), 0, 2.0, 1.0, 1.0, 3.5, 16.0]]
	var l: Array = FL.lamps_for(fittings, AABB(Vector3(0, 0, 0), Vector3(10, 10, 10)))
	t.near(float(l[0][3]), 3.5, 0.01, "a spot's throw")
	t.near(float(l[0][7]), cos(deg_to_rad(16.0)), 0.001, "and its narrow beam")
