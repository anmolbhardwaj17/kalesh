## Assert helper for the headless test runner. Records failures instead of stopping, so one run reports them all.
extends RefCounted

var failures: Array[String] = []
var checks := 0
## (P2-741) Why the test skipped itself (an input only the main checkout has); empty when it ran. The runner prints SKIP.
var skipped := ""


## (P2-481) Tripwire warnings of the test: [{name, item}]. A tripwire is a size or count limit that breaks nothing when
## crossed (a file over 600 lines, a fixed crowd band); the runner prints `WARN tripwire <name>` and the test passes.
## The names: harness/bin/tripwire.mjs NAMES. A behaviour check uses ok(), never trip().
var warnings: Array[Dictionary] = []


## Marks the test skipped with a reason; the test returns right after. Never for a missing input of the main checkout.
func skip(why: String) -> void:
	skipped = why


## (P2-481) A tripwire: counts as a check, and when cond is false records a warning instead of a failure.
func trip(name: String, cond: bool, msg: String) -> void:
	checks += 1
	if not cond:
		warnings.append({"name": name, "item": msg})


func ok(cond: bool, msg: String) -> void:
	checks += 1
	if not cond:
		failures.append(msg)


func near(got: float, want: float, tol: float, msg: String) -> void:
	checks += 1
	if not (absf(got - want) <= tol):
		failures.append("%s: got %.9f, want %.9f +/- %s" % [msg, got, want, tol])


func less(got: float, limit: float, msg: String) -> void:
	checks += 1
	if not (got < limit):
		failures.append("%s: got %.9f, want under %.9f" % [msg, got, limit])


## (P2-537) This test run's own folder under user://. user:// is per project name, not per checkout, so two test runs
## from two worktrees at once shared user://stream_test/ and one run's clean up broke the other's test. Every test that
## writes files takes tmp_dir(<name>) (the process id keeps runs apart); the runner deletes the run folder at the end
## and, at the start, the folders of runs whose process is gone. test_test_dirs keeps a shared user:// path out.
const RUNS := "user://test_runs/"


static func run_dir() -> String:
	return RUNS + "%d/" % OS.get_process_id()


## A folder of this run, made empty: user://test_runs/<pid>/<name>/ (ends with a slash).
static func tmp_dir(name: String) -> String:
	var dir := run_dir() + name + "/"
	remove_tree(dir)
	DirAccess.make_dir_recursive_absolute(dir)
	return dir


## Deletes a folder and all it holds (no error when it is missing).
static func remove_tree(dir: String) -> void:
	if not DirAccess.dir_exists_absolute(dir):
		return
	var base := dir if dir.ends_with("/") else dir + "/"
	for d in DirAccess.get_directories_at(base):
		remove_tree(base + d)
	for f in DirAccess.get_files_at(base):
		DirAccess.remove_absolute(base + f)
	DirAccess.remove_absolute(base)


## Deletes the folders of earlier runs whose process is gone (a crashed or killed run never cleaned its own).
static func prune_runs() -> void:
	if not DirAccess.dir_exists_absolute(RUNS):
		return
	for d in DirAccess.get_directories_at(RUNS):
		if d.is_valid_int() and int(d) != OS.get_process_id() and not _alive(int(d)):
			remove_tree(RUNS + d)


## Whether a process lives (`ps -p`; OS.is_process_running answers only for this run's own children, with an engine
## error for any other pid). Where ps is missing (Windows) every folder counts as live and is kept.
static func _alive(pid: int) -> bool:
	if OS.get_name() == "Windows":
		return true
	return OS.execute("ps", ["-p", str(pid)]) == 0


## (P2-999) The machine load, for wall clock limits in tests: {load, cores, busy, line}. Busy is the rule of the bake
## timing test (tools/testkit/sharedbake.mjs busy): the 1 minute load over half the cores. A test keeps its strict
## limit when the machine is quiet and multiplies it by BUSY_FACTOR when busy, and prints `line` either way. Read from
## /proc/loadavg (Linux) or `sysctl -n vm.loadavg` (macOS); elsewhere, or when the read fails, the machine counts idle.
const BUSY_FACTOR := 3.0


static func machine_load() -> Dictionary:
	var cores := OS.get_processor_count()
	var text := ""
	if FileAccess.file_exists("/proc/loadavg"):
		text = FileAccess.get_file_as_string("/proc/loadavg")
	elif OS.get_name() == "macOS":
		var out: Array = []
		if OS.execute("sysctl", ["-n", "vm.loadavg"], out) == 0 and not out.is_empty():
			text = str(out[0]).replace("{", "").replace("}", "")
	var parts := text.strip_edges().split(" ", false)
	var l := float(parts[0]) if not parts.is_empty() and parts[0].is_valid_float() else -1.0
	var busy := l > cores / 2.0
	var shown := "load %.1f on %d cores" % [l, cores] if l >= 0.0 else "load unknown on %d cores" % cores
	return {"load": l, "cores": cores, "busy": busy, "line": "%s, %s" % [shown, "busy: limit x%.0f" % BUSY_FACTOR if busy else "idle: strict limit"]}


## A wall clock limit for this machine now: `idle_limit` when quiet, times BUSY_FACTOR when busy.
static func load_limit(idle_limit: float, m: Dictionary) -> float:
	return idle_limit * (BUSY_FACTOR if bool(m.busy) else 1.0)
