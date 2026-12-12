## Headless GDScript test runner (no addon). Run by `node harness/bin/godot.mjs test`, which `npm test` calls:
##   godot --headless --path game -s res://tests/run_tests.gd
## Each suite is a script in SUITES that extends RefCounted, has `var t` (the assert helper, tests/check.gd) and
## `var tree` (this SceneTree), and methods named test_* (a test may await engine frames). Prints PASS or FAIL per test
## (SKIP when a test skips itself with t.skip, P2-741) and exits 1 on any failure.
## (P2-1187) Every result line ends with the test's wall seconds, and the run ends with a table of the 10 slowest tests.
## godot.mjs runs the suite in parts (harness/verify/godot_parts.json): GODOT_TEST_SKIP names the tests a part leaves
## to another part, GODOT_TEST_PICK the only tests a part runs; both are "<suite> <test>" labels, comma separated.
extends SceneTree

const Check := preload("res://tests/check.gd")
const SUITES := [
	"res://tests/test_projection.gd",
	"res://tests/test_vehicle.gd",
	"res://tests/test_vehicle_replay.gd",
	"res://tests/test_vehicle_models.gd",
	"res://tests/test_chassis_fit.gd",
	"res://tests/test_small_chassis.gd",
	"res://tests/test_build_sheet.gd",
	"res://tests/test_drive_feel.gd",
	"res://tests/test_car_paint.gd",
	"res://tests/test_dents.gd",
	"res://tests/test_breaking_parts.gd",
	"res://tests/test_wheel_damage.gd",
	"res://tests/test_suspension.gd",
	"res://tests/test_drivetrain.gd",
	"res://tests/test_rig.gd",
	"res://tests/test_rig_mono.gd",
	"res://tests/test_rig_steer.gd",
	"res://tests/test_exhaust.gd",
	"res://tests/test_shimmer_pass.gd",
	"res://tests/test_body_pack.gd",
	"res://tests/test_indicators.gd",
	"res://tests/test_loft.gd",
	"res://tests/test_panels.gd",
	"res://tests/test_parts.gd",
	"res://tests/test_pack_models.gd",
	"res://tests/test_pack_import.gd",
	"res://tests/test_on_foot.gd",
	"res://tests/test_humanoid.gd",
	"res://tests/test_locomotion.gd",
	"res://tests/test_mixamo.gd",
	"res://tests/test_people.gd",
	"res://tests/test_people_looks.gd",
	"res://tests/test_people_hair.gd",
	"res://tests/test_mh_bodies.gd",
	"res://tests/test_crowd_blend.gd",
	"res://tests/test_people_life.gd",
	"res://tests/test_mh_shoulders.gd",
	"res://tests/test_mh_dress.gd",
	"res://tests/test_mh_wardrobe.gd",
	"res://tests/test_mh_face.gd",
	"res://tests/test_cmu_clip.gd",
	"res://tests/test_scene.gd",
	"res://tests/test_debug.gd",
	"res://tests/test_standin.gd",
	"res://tests/test_style.gd",
	"res://tests/test_street_lamp_look.gd",
	"res://tests/test_tunnel_lights.gd",
	"res://tests/test_anti_alias.gd",
	"res://tests/test_bench.gd",
	"res://tests/test_physics_bench.gd",
	"res://tests/test_tiles.gd",
	"res://tests/test_streaming.gd",
	"res://tests/test_tile_casters.gd",
	"res://tests/test_spawn_pins.gd",
	"res://tests/test_access_routes.gd",
	"res://tests/test_city_index.gd",
	"res://tests/test_lane_joins.gd",
	"res://tests/test_traffic.gd",
	"res://tests/test_traffic_solid.gd",
	"res://tests/test_stand_ground.gd",
	"res://tests/test_traffic_empty_car.gd",
	"res://tests/test_traffic_riders.gd",
	"res://tests/test_traffic_live.gd",
	"res://tests/test_traffic_way.gd",
	"res://tests/test_traffic_conflicts.gd",
	"res://tests/test_traffic_space.gd",
	"res://tests/test_traffic_junction.gd",
	"res://tests/test_traffic_exit_queue.gd",
	"res://tests/test_traffic_frame_cluster.gd",
	"res://tests/test_traffic_safe_line.gd",
	"res://tests/test_traffic_shift.gd",
	"res://tests/test_traffic_waits.gd",
	"res://tests/test_traffic_spawn.gd",
	"res://tests/test_traffic_separation.gd",
	"res://tests/test_traffic_space_drawn.gd",
	"res://tests/test_traffic_space_frame.gd",
	"res://tests/test_people_ring.gd",
	"res://tests/test_golden_lights.gd",
	"res://tests/test_frame_caps.gd",
	"res://tests/test_vegetation.gd",
	"res://tests/test_landmarks.gd",
	"res://tests/test_landmark_kit.gd",
	"res://tests/test_quiet_ground.gd",
	"res://tests/test_red_fort_front.gd",
	"res://tests/test_red_fort_interior.gd",
	"res://tests/test_infra_kit.gd",
	"res://tests/test_plots.gd",
	"res://tests/test_asset_images.gd",
	"res://tests/test_area_kits.gd",
	"res://tests/test_piece_kits.gd",
	"res://tests/test_surface_sets.gd",
	"res://tests/test_tracer_front.gd",
	"res://tests/test_wear_decals.gd",
	"res://tests/test_baked_libs.gd",
	"res://tests/test_plot_dress_static.gd",
	"res://tests/test_masses.gd",
	"res://tests/test_kit_recipe.gd",
	"res://tests/test_kit_residency.gd",
	"res://tests/test_shop_rooms.gd",
	"res://tests/test_shop_boards.gd",
	"res://tests/test_shop_hours.gd",
	"res://tests/test_folded_rooms.gd",
	"res://tests/test_kit_surfaces.gd",
	"res://tests/test_module_size.gd",
	"res://tests/test_sim_clock.gd",
	"res://tests/test_data_packs.gd",
	"res://tests/test_lookdev_baked.gd",
	"res://tests/test_lookdev_stack.gd",
	"res://tests/test_prop_tiling.gd",
	"res://tests/test_prop_vary.gd",
	"res://tests/test_fps_counter.gd",
	"res://tests/test_fly.gd",
	"res://tests/test_time_presets.gd",
	"res://tests/test_light_cal.gd",
	"res://tests/test_grey.gd",
	"res://tests/test_cine_path.gd",
	"res://tests/test_cine_shot.gd",
	"res://tests/test_cine_framing.gd",
	"res://tests/test_materials.gd",
	"res://tests/test_props.gd",
	"res://tests/test_dressing.gd",
	"res://tests/test_worker_safety.gd",
	"res://tests/test_shimmer_layers.gd",
	"res://tests/test_mesh_finish.gd",
	"res://tests/test_placement_layers.gd",
	"res://tests/test_road_studs.gd",
	"res://tests/test_river_carve.gd",
	"res://tests/test_test_dirs.gd",
	"res://tests/test_save.gd",
	"res://tests/test_mission_core.gd",
	"res://tests/test_combat_core.gd",
	"res://tests/test_combat_protect.gd",
	"res://tests/test_combat_moves.gd",
	"res://tests/test_fighter_brain.gd",
	"res://tests/test_player_fighter.gd",
	"res://tests/test_fighter_pool.gd",
	"res://tests/test_zone_quiet.gd",
	"res://tests/test_wanted_core.gd",
	"res://tests/test_wanted_runtime.gd",
	"res://tests/test_foot_police.gd",
	"res://tests/test_mission_runner.gd",
	"res://tests/test_hud_frame.gd",
	"res://tests/test_fight_camera.gd",
	"res://tests/test_route_view.gd",
	"res://tests/test_hud_motion.gd",
	"res://tests/test_hud_compass.gd",
	"res://tests/test_hud_wanted.gd",
	"res://tests/test_hud_police.gd",
	"res://tests/test_hud_weapon.gd",
	"res://tests/test_hud_hints.gd",
	"res://tests/test_hud_style.gd",
	"res://tests/test_hud_contrast.gd",
	"res://tests/test_hud_prompt.gd",
	"res://tests/test_hud_text.gd",
	"res://tests/test_hud_settings.gd",
	"res://tests/test_hud_goal_flow.gd",
	"res://tests/test_minimap.gd",
	"res://tests/test_minimap_marks.gd",
	"res://tests/test_cards.gd",
	"res://tests/test_map_screen.gd",
	"res://tests/test_lines.gd",
	"res://tests/test_captions.gd",
	"res://tests/test_givers.gd",
	"res://tests/test_passengers.gd",
	"res://tests/test_chaser.gd",
	"res://tests/test_mission_chaser.gd",
	"res://tests/test_cameo_entry.gd",
	"res://tests/test_police_marks.gd",
	"res://tests/test_pursuit_plan.gd",
	"res://tests/test_m01.gd",
	"res://tests/test_audio_drain.gd",
	"res://tests/test_boot_preload.gd",
	"res://tests/test_room_image_cache.gd",
	"res://tests/test_far_ring.gd",
	"res://tests/test_car_seats.gd",
]


var _ran := false


# Tests run on the first frame, not in _initialize: the root viewport is only inside the tree once the loop starts.
func _process(_delta: float) -> bool:
	if not _ran:
		_ran = true
		_run_all()
	return false


func _run_all() -> void:
	# The GameArgs autoload starts the default look (stylised B) at boot; test nodes keep their stand-in materials.
	var gargs := root.get_node_or_null("GameArgs")
	if gargs != null:
		gargs.stop_style_runner()
	# (P2-537) each run writes under its own user://test_runs/<pid>/ (Check.tmp_dir); gone runs' folders are cleared
	Check.prune_runs()
	var passed := 0
	var failed := 0
	var skipped := 0
	var tripped: Array[Dictionary] = []
	var times: Array[Dictionary] = []
	var run_t0 := Time.get_ticks_usec()
	# GODOT_TEST_ONLY=<part of a suite path>[,<another>] runs only the matching suites (a quick loop on a few suites)
	var only := Array(OS.get_environment("GODOT_TEST_ONLY").split(",", false))
	var skip_set := _label_set("GODOT_TEST_SKIP")
	var pick_set := _label_set("GODOT_TEST_PICK")
	for path in SUITES:
		if not only.is_empty() and not only.any(func(o: String) -> bool: return o.strip_edges() in path):
			continue
		var base: String = str(path).get_file().get_basename()
		if not pick_set.is_empty() and not pick_set.keys().any(func(l: String) -> bool: return l.begins_with(base + " ")):
			continue
		var load_t0 := Time.get_ticks_usec()
		var script: GDScript = load(path)
		if script == null or not script.can_instantiate():
			failed += 1
			print("FAIL ", path, " does not load (see the SCRIPT ERROR lines above)")
			continue
		var suite: RefCounted = script.new()
		times.append({"label": "%s (load)" % base, "sec": (Time.get_ticks_usec() - load_t0) / 1e6})
		for m in suite.get_method_list():
			var name: String = m.name
			if not name.begins_with("test_"):
				continue
			var label := "%s %s" % [base, name]
			if skip_set.has(label) or (not pick_set.is_empty() and not pick_set.has(label)):
				continue
			var t0 := Time.get_ticks_usec()
			var t := Check.new()
			suite.set("t", t)
			suite.set("tree", self)
			# a test may be a coroutine (it waits for engine frames); await returns at once for a plain one
			await suite.call(name)
			# (P2-358) two frames after each test, so what it freed with queue_free is gone before the next one: about 120
			# such objects of the earlier tests were still waiting when test_streaming took its count before a build
			for i in 2:
				await process_frame
			var sec := (Time.get_ticks_usec() - t0) / 1e6
			times.append({"label": label, "sec": sec})
			for w: Dictionary in t.warnings:
				tripped.append({"name": w.name, "item": "%s: %s" % [label, w.item], "source": "godot"})
				print("WARN tripwire ", w.name, ": ", label, ": ", w.item)
			if t.failures.is_empty() and t.skipped != "":
				skipped += 1
				print("SKIP ", label, ": ", t.skipped, " (%.2f s)" % sec)
			elif t.failures.is_empty():
				passed += 1
				print("PASS ", label, " (%d checks, %.2f s)" % [t.checks, sec])
			else:
				failed += 1
				print("FAIL ", label, " (%.2f s)" % sec)
				for f in t.failures:
					print("    ", f)
	Check.remove_tree(Check.run_dir())
	_print_slowest(times, (Time.get_ticks_usec() - run_t0) / 1e6)
	# (P2-741) skipped tests (WARN SKIP lines above) count neither way; the summary line below keeps its form (godot.mjs reads it)
	if skipped > 0:
		print("WARN godot tests skipped: %d (inputs this checkout lacks, see the SKIP lines)" % skipped)
	# (P2-481) tripwire warnings (WARN tripwire lines above) pass; under npm test they go to the testguard log too
	if not tripped.is_empty():
		print("WARN godot tripwires: %d (warnings, not failures; see the WARN tripwire lines)" % tripped.size())
		_log_tripwires(tripped)
	print("godot tests: %d passed, %d failed" % [passed, failed])
	# (P2-819) a Buildings made under a holder never in the tree (test_streaming, test_worker_safety) has no tree_exiting
	# to wait for the static surface sets load: collect it, or the quit prints "Pages in use ... WorkerThreadPool::Group"
	preload("res://render/materials/surface_sets.gd").finish()
	quit(1 if failed > 0 or passed == 0 else 0)


## (P2-1187) GODOT_TEST_<name> as a set of "<suite> <test>" labels (empty when unset).
func _label_set(env: String) -> Dictionary:
	var out := {}
	for l in OS.get_environment(env).split(",", false):
		var k := l.strip_edges()
		if k != "":
			out[k] = true
	return out


## (P2-1187) The 10 slowest tests of this run, slowest first; godot.mjs reads the per-test seconds from the result lines.
func _print_slowest(times: Array[Dictionary], wall: float) -> void:
	times.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return a.sec > b.sec)
	var sum := 0.0
	var n := 0
	for e in times:
		sum += e.sec
		n += 0 if str(e.label).ends_with(" (load)") else 1
	print("godot test timings: %d tests in %.1f s (%.1f s outside tests and suite loads); the 10 slowest:" % [n, wall, wall - sum])
	for i in mini(10, times.size()):
		print("  %7.2f s  %s" % [times[i].sec, times[i].label])


## (P2-481) Appends the warnings, one JSON line each, to the log testguard.mjs names in KALESH_TRIPWIRE_LOG.
func _log_tripwires(tripped: Array[Dictionary]) -> void:
	var file := OS.get_environment("KALESH_TRIPWIRE_LOG")
	if file == "":
		return
	var f := FileAccess.open(file, FileAccess.READ_WRITE) if FileAccess.file_exists(file) else FileAccess.open(file, FileAccess.WRITE)
	if f == null:
		print("WARN tripwire log not written: ", file)
		return
	f.seek_end()
	for e in tripped:
		f.store_line(JSON.stringify(e))
	f.close()
