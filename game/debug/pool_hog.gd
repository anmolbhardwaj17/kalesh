## P2-696: holds the worker pool's low priority threads for a while, the way a loaded machine held them under the boot's
## own low priority work (landmark builds, the kit residency scan, image loads) when a verify run teleported: the hook
## stream('busy', {ms, tasks}) of docs/GAME_HOOKS.md (game/debug/stream_probe.gd). Every task waits until one shared
## deadline, so tasks the pool queues behind the first ones end at once and the hold lasts `ms`, not tasks x ms. A test
## fault for the harness only (the repro scenario material_audit_busy); it never runs without --debug.
extends RefCounted

static var _until_usec := 0
static var _tasks: Array[int] = []


## Starts `tasks` low priority pool tasks that all end `ms` from now. Answers {tasks, ms}. `ms` 0 ends the hold: the
## deadline is now and every task is waited for (a run frees its tasks this way before it ends).
static func hold(ms: float, tasks: int) -> Dictionary:
	collect()
	if ms <= 0.0:
		_until_usec = 0
		for id in _tasks:
			WorkerThreadPool.wait_for_task_completion(id)
		_tasks.clear()
		return {"tasks": 0, "ms": 0.0}
	_until_usec = Time.get_ticks_usec() + int(maxf(ms, 0.0) * 1000.0)
	for i in clampi(tasks, 1, 64):
		_tasks.append(WorkerThreadPool.add_task(_wait, false, "pool hog"))
	return {"tasks": _tasks.size(), "ms": ms}


## Waits for the tasks that ended (the next hold, or the hook's info). Answers how many are still running.
static func collect() -> int:
	for i in range(_tasks.size() - 1, -1, -1):
		if WorkerThreadPool.is_task_completed(_tasks[i]):
			WorkerThreadPool.wait_for_task_completion(_tasks[i])
			_tasks.remove_at(i)
	return _tasks.size()


static func _wait() -> void:
	while Time.get_ticks_usec() < _until_usec:
		OS.delay_msec(5)
