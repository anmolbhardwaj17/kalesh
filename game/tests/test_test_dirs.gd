## (P2-537) Test runs keep their files apart: user:// is per project name, not per checkout, so two runs from two
## worktrees at once shared user://stream_test/ and one run's clean up failed the other's test_streaming. Every test
## writes under Check.tmp_dir (user://test_runs/<pid>/<name>/); no test script names a shared user:// folder.
extends RefCounted

const Check := preload("res://tests/check.gd")
const FpsCounter := preload("res://ui/fps_counter.gd")

var t
var tree: SceneTree


func test_no_test_writes_a_shared_user_folder() -> void:
	var shared: Array[String] = []
	for f in DirAccess.get_files_at("res://tests/"):
		if not f.ends_with(".gd") or f in ["check.gd", "test_test_dirs.gd"]:
			continue
		var src := FileAccess.get_file_as_string("res://tests/" + f)
		var n := 0
		for line in src.split("\n"):
			n += 1
			if line.contains("\"user://") or line.contains("get_user_data_dir("):
				shared.append("%s:%d" % [f, n])
	t.ok(shared.is_empty(), "no test names a shared user:// folder; each takes Check.tmp_dir (%s)" % ", ".join(shared))


func test_a_run_folder_is_its_own() -> void:
	var a := Check.tmp_dir("dirs_probe")
	t.ok(a == "user://test_runs/%d/dirs_probe/" % OS.get_process_id(), "the folder carries this process id (%s)" % a)
	t.ok(DirAccess.dir_exists_absolute(a), "and it is made")
	var f := FileAccess.open(a + "x.txt", FileAccess.WRITE)
	f.store_string("x")
	f.close()
	t.ok(Check.tmp_dir("dirs_probe") == a and DirAccess.get_files_at(a).is_empty(), "asking again gives the same folder, empty")
	DirAccess.make_dir_recursive_absolute(a + "deep/er")
	Check.remove_tree(a)
	t.ok(not DirAccess.dir_exists_absolute(a), "remove_tree deletes it with its sub folders")
	# a folder left by a run whose process is gone is cleared; this run's own folder is kept
	var gone := Check.RUNS + "999999999/"
	DirAccess.make_dir_recursive_absolute(gone + "stale")
	Check.prune_runs()
	t.ok(not DirAccess.dir_exists_absolute(gone), "a dead run's folder is pruned")
	t.ok(DirAccess.dir_exists_absolute(Check.run_dir()), "this run's folder stays")


func test_the_fps_setting_stays_out_of_the_player_file() -> void:
	t.ok(FpsCounter.SETTINGS_PATH == "user://settings.cfg", "the game keeps the player's setting in user://settings.cfg")
	t.ok(FpsCounter.settings_path == FpsCounter.SETTINGS_PATH, "and reads it from there by default")
