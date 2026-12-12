## The hook wanted(cmd, opts) of docs/GAME_HOOKS.md (P2-1166): the wanted runtime in play (police/wanted_runtime.gd).
## It never raises the level or moves anyone: crimes come from the player's keys (attack, a staged pistol) and police
## from combat('spawn', {kind: 'officer'}).
##   info    the runtime's info(): {level, state (CLEAR, SEEN, SEARCHING), circle {centre, radius, unseen, clearLeft},
##           escapeLeft, pendingCalls, seenBy, units [{id, kind, d, sees, blocked, eye}], crimes [{kind, t, seen, near,
##           from, to, up, victim}], hud (the last Hud.set_wanted state), known, t, tickUs}
##   reset   staging between parts of a script: back to level 0 with no crimes, calls or attackers (as a new game)
## state().wanted is {level, state, circle, escapeLeft, pendingCalls} of the same runtime (null when none).
extends Node


func hook(_method: String, a: Array) -> Dictionary:
	var cmd: String = a[0] if a.size() > 0 and a[0] is String else "info"
	var r: Node = get_tree().get_first_node_in_group("wanted_runtime")
	if r == null:
		return {"ok": false, "error": "wanted(%s): no wanted runtime in this scene (it comes with the player on foot)" % cmd}
	match cmd:
		"info":
			var i: Dictionary = r.info()
			var hud: Node = get_node_or_null("/root/Hud")
			var lm: Variant = hud.get("lock_marks") if hud != null else null
			i["lockMarks"] = lm.info() if lm is Node and (lm as Node).has_method("info") else null
			return {"ok": true, "result": i}
		"reset":
			r.reset()
			return {"ok": true, "result": r.info()}
	return {"ok": false, "error": "wanted(cmd): unknown cmd %s (info, reset)" % cmd}


## state().wanted: the short read.
static func short(tree: SceneTree) -> Variant:
	var r: Node = tree.get_first_node_in_group("wanted_runtime")
	if r == null:
		return null
	var i: Dictionary = r.info()
	return {"level": i.level, "state": i.state, "circle": i.circle, "escapeLeft": i.escapeLeft, "pendingCalls": i.pendingCalls}
