## The debug hook mission (P2-1065; docs/GAME_HOOKS.md "Mission"): acts as a player could, never writes a position or
## a flag. Child of DebugServer (made by its _probe).
##   mission('start', id)   starts game/data/missions/<id>.json (a player taking the mission from its giver)
##   mission('state')       the Missions autoload's info() (the same as state().mission)
##   mission('retry' | 'restart' | 'skip' | 'quit')   the fail card's and the pause panel's choices
## The HUD's string commands (P2-1067; hud(true|false) stays in debug_server.gd):
##   hud('info')            every element of the grey HUD (game/ui/hud/hud.gd info())
##   hud('demo', opts)      feeds the HUD as mission events and a balance change would, display only
extends Node


func hook(method: String, a: Array) -> Dictionary:
	if method == "hud":
		return _hud(a)
	var runner := get_node_or_null("/root/Missions")
	if runner == null:
		return {"ok": false, "error": "mission: the Missions autoload is missing"}
	var cmd := str(a[0]) if a.size() > 0 else "state"
	match cmd:
		"state":
			return {"ok": true, "result": runner.info()}
		"start":
			if a.size() < 2 or not (a[1] is String):
				return {"ok": false, "error": "mission('start', id): id must be a mission id such as CRS0"}
			var r: Dictionary = runner.start(a[1])
			if not r.ok:
				return {"ok": false, "error": "%s %s" % [r.error, r.get("errors", "")]}
			return {"ok": true, "result": r.mission}
		"retry", "restart", "skip", "quit":
			var done: bool = runner.call(cmd)
			if not done:
				return {"ok": false, "error": "mission('%s'): not possible now (%s)" % [cmd, runner.info()]}
			return {"ok": true, "result": runner.info()}
	return {"ok": false, "error": "mission(cmd): cmd is start, state, retry, restart, skip or quit (got '%s')" % cmd}


func _hud(a: Array) -> Dictionary:
	var hud := get_node_or_null("/root/Hud")
	if hud == null:
		return {"ok": false, "error": "hud: the Hud autoload is missing"}
	var cmd := str(a[0]) if a.size() > 0 else "info"
	match cmd:
		"info":
			return {"ok": true, "result": hud.info()}
		"demo":
			var opts: Variant = a[1] if a.size() > 1 else {}
			if not (opts is Dictionary):
				return {"ok": false, "error": "hud('demo', opts): opts must be an object {title, goal, clear, timer, money, health, healthS}"}
			return {"ok": true, "result": hud.demo(opts)}
	return {"ok": false, "error": "hud(cmd): cmd is info or demo, or hud(true|false) (got '%s')" % cmd}
