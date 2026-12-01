## The crowd's playback life (P2-730, game/ai/people_life.gd): the stroll and the walk clip that plays it, the blend of
## each transition, the idle cycle, the head's turn toward a target and the Mixamo-only clip filter of bodies.json.
extends RefCounted

const Life := preload("res://ai/people_life.gd")

var t


func test_stroll_draws_inside_the_range_and_elders_slower() -> void:
	var rng := RandomNumberGenerator.new()
	rng.seed = 11
	var lo := INF
	var hi := -INF
	for i in 400:
		var s := Life.stroll_speed(rng.randf(), rng.randf(), false)
		lo = minf(lo, s)
		hi = maxf(hi, s)
	t.ok(lo >= 1.0 and hi <= 1.4, "every stroll is 1.0 to 1.4 m/s (%.2f to %.2f)" % [lo, hi])
	t.ok(lo < 1.08 and hi > 1.32, "the strolls spread over the range (%.2f to %.2f)" % [lo, hi])
	t.near(Life.stroll_speed(0.5, 0.5, false), 1.2, 0.001, "the middle draw is 1.2 m/s")
	t.ok(Life.stroll_speed(1.0, 1.0, true) <= 1.15, "an elder walks 1.15 m/s at most")


func test_fit_walk_keeps_the_rate_near_the_clip() -> void:
	# the street's Mixamo walks at a 1.7 m person (man_a rest 1.829): walk_b 1.68, walk_c 0.99, walk_d 1.02, walk_f 1.44
	var owns := {"walk_b": 1.68, "walk_c": 0.99, "walk_d": 1.02, "walk_f": 1.44}
	for want: float in [1.0, 1.1, 1.2, 1.3, 1.4]:
		var f := Life.fit_walk(want, owns)
		t.ok(not f.is_empty(), "a clip for %.1f m/s" % want)
		t.ok(float(f.rate) >= 0.9 - 1e-4 and float(f.rate) <= 1.15 + 1e-4, "%.1f m/s plays %s at rate %.3f (0.9 to 1.15)" % [want, f.clip, f.rate])
		# 1.17 to 1.30 m/s is between walk_d at 1.15 and walk_f at 0.9: the stroll moves to the nearer edge
		t.near(float(f.speed), want, 0.001 if want != 1.2 else 0.03, "%.1f m/s is kept, or moved to the nearest a clip plays (%.3f)" % [want, float(f.speed)])
	# men without walk_f: past 1.17 m/s (1.02 x 1.15) the brisk walk at 0.9 would be 1.51: the stroll is capped instead
	var men := {"walk_b": 1.68, "walk_c": 0.99, "walk_d": 1.02}
	var f2 := Life.fit_walk(1.35, men)
	t.ok(float(f2.rate) <= 1.15 + 1e-4 and float(f2.speed) <= 1.4, "a fast stroll for the men's set stays in both bands (%s %.2f m/s rate %.3f)" % [f2.clip, f2.speed, f2.rate])
	t.ok(Life.fit_walk(1.2, {}).is_empty(), "no clip: no fit")
	var slow := Life.fit_walk(1.2, {"walk_text": 0.8})
	t.ok(float(slow.speed) < 1.0, "a clip too slow for any stroll says so by its speed (people.gd then refits from the plain walks)")


func test_blends_have_their_own_times_and_the_shader_curve() -> void:
	t.near(Life.blend_s("walk", "stand"), 0.55, 1e-6, "walk to an idle 0.55 s")
	t.near(Life.blend_s("stand", "walk"), 0.4, 1e-6, "an idle back to the walk 0.4 s")
	t.near(Life.blend_s("stand", "stand"), 1.1, 1e-6, "one idle into the next 1.1 s")
	t.near(Life.blend_s("lean", "hail"), 0.5, 1e-6, "an unlisted change takes the default")
	var times := {}
	for k: String in Life.BLEND:
		times[float(Life.BLEND[k])] = true
		t.ok(float(Life.BLEND[k]) > 0.04 and float(Life.BLEND[k]) < 3.9, "%s fits the shader's code (0.05 to 3.9 s)" % k)
	t.ok(times.size() >= 4, "the transitions do not share one time (%d)" % times.size())
	# the shader's ease is smoothstep: the player's rig/xfade_ease.tres is the same curve (0 tangents at both ends)
	var ease: Curve = load("res://characters/rig/xfade_ease.tres")
	for x: float in [0.25, 0.5, 0.8]:
		t.near(ease.sample(x), x * x * (3.0 - 2.0 * x), 0.01, "xfade_ease at %.2f is smoothstep" % x)


func test_idle_cycle_changes_clip_and_dwells() -> void:
	t.ok(Life.next_idle(["idle_a", "idle_b"], "idle_a", 0.9) == "idle_b", "the other idle of two")
	t.ok(Life.next_idle(["lean_wall"], "lean_wall", 0.5) == "", "a single clip has no next")
	var seen := {}
	for i in 10:
		var n := Life.next_idle(["idle_a", "idle_b", "idle_c"], "idle_b", float(i) / 10.0)
		t.ok(n != "idle_b", "never the same idle again (%s)" % n)
		seen[n] = true
	t.ok(seen.size() == 2, "both others come up")
	for r: float in [0.0, 0.5, 1.0]:
		var d := Life.idle_dwell(2.0, r)
		t.ok(d >= Life.IDLE_DWELL.x and d <= Life.IDLE_DWELL.y, "a dwell inside %s (%.1f s)" % [str(Life.IDLE_DWELL), d])


func test_head_turns_toward_a_target_and_not_behind() -> void:
	var at := Vector3(10, 0, 10)
	# facing north (-Z): a target to the east (+X) is on the right, the shader turns + to the model's left
	t.near(Life.yaw_to(at, 0.0, at + Vector3(5, 0, -5)), -PI / 4.0, 1e-4, "north-east of a person facing north: 45 deg right")
	t.near(Life.yaw_to(at, 0.0, at + Vector3(-5, 0, -5)), PI / 4.0, 1e-4, "north-west: 45 deg left")
	t.near(Life.yaw_to(at, PI / 2.0, at + Vector3(5, 0, 0)), 0.0, 1e-4, "facing east, a target east is ahead")
	t.near(Life.yaw_to(at, 0.0, at + Vector3(5, 0, 0)), -Life.MAX_YAW, 1e-4, "a target square right is clamped to the neck's reach")
	t.ok(is_nan(Life.yaw_to(at, 0.0, at + Vector3(0, 0, 5))), "a target behind is not looked at")
	var cands := [{"pos": at + Vector3(1, 0, -8), "kind": "traffic", "w": 1.6}, {"pos": at + Vector3(-2, 0, -3), "kind": "player", "w": 3.0},
		{"pos": at + Vector3(0, 0, 20), "kind": "player", "w": 3.0}]
	var g := Life.pick_gaze(at, 0.0, cands)
	t.ok(str(g.kind) == "player", "the player close by wins over a car")
	t.ok(float(g.yaw) > 0.0, "the player north-west is looked at on the left (%.2f)" % float(g.yaw))
	t.ok(Life.pick_gaze(at, 0.0, [{"pos": at + Vector3(0, 0, -30), "kind": "player", "w": 3.0}]).is_empty(), "a player 30 m off is not looked at")
	t.near(Life.turn_s(0.1), 0.3, 1e-6, "a small turn takes the least time")
	t.near(Life.turn_s(2.0), 0.83, 0.01, "a big turn about 0.8 s")


func test_only_mixamo_clips_play_on_the_street() -> void:
	# a table with one clip of each other library: those are foreign, Mixamo's are not
	var d := {"clips": {"walk_a": {"src": "loco:Walk_K"}, "walk_b": {"src": "mx:walking"}, "sit_b": {"src": "ual:Sitting_Idle"}},
		"mhClips": {"jog": {"src": "mx:jogging"}}, "bodies": [{"id": "man_a"}, {"id": "mh_x", "clips": {"cmu_walk": {"src": "cmu:walk"}}}]}
	var f := Life.foreign_clips(d)
	t.ok((f.man_a as Dictionary).has("walk_a") and (f.man_a as Dictionary).has("sit_b"), "the loco walk and the UAL sit are foreign (%s)" % str(f.man_a.keys()))
	t.ok(not (f.man_a as Dictionary).has("walk_b") and not (f.man_a as Dictionary).has("jog"), "Mixamo clips are not")
	t.ok((f.mh_x as Dictionary).has("cmu_walk"), "a row's own CMU clip is foreign")
	# P2-735: the game's table ships no clip of another library on any row (owner 2026-11-29: Mixamo only)
	var real: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://data/people/bodies.json"))
	var rf := Life.foreign_clips(real)
	var bad := []
	for b: String in rf:
		for c: String in rf[b]:
			bad.append("%s/%s" % [b, c])
	t.ok(rf.size() >= 25 and bad.is_empty(), "%d rows of bodies.json, clips of another library: %s" % [rf.size(), str(bad)])
