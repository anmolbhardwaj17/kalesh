## The Takedown prompt on a fighter's body (P2-1162): a usable thing (group "usable", hud_prompt.gd items) only while
## its fighter is staggered and the player stands on foot, so the HUD shows "TAKEDOWN" with the interact key (E) beside
## its chest; E then is the player's takedown (player_fighter.gd). pick() is the fighter a takedown press goes to.
extends Node3D

var host: Node
var id := ""
## The reach of the prompt and of the press (m, combat.json player.takedownReachM).
var reach := 2.2


func setup(h: Node, fighter_id: String) -> void:
	host = h
	id = fighter_id
	name = "TakedownPrompt"
	reach = float((h.section("player") as Dictionary).get("takedownReachM", 2.2))


func _process(_delta: float) -> void:
	var f: Object = host.core.fighter(id) if host != null and is_instance_valid(host) else null
	var on: bool = f != null and f.phase == "stagger"
	if on and not is_in_group("usable"):
		add_to_group("usable")
	elif not on and is_in_group("usable"):
		remove_from_group("usable")


func usable() -> Dictionary:
	var feet := (get_parent() as Node3D).global_position if get_parent() is Node3D else global_position
	return {"name": "", "verbs": [{"action": "interact", "verb": "verb_takedown", "prompt": "prompt_takedown"}],
		"reach": reach, "anchor": feet + Vector3.UP * 1.25, "feet": feet, "height": 1.75, "kind": "person"}


## The fighter a takedown press by `by` goes to: `prefer` (the lock) when it stands within reach, else the nearest
## other fighter within reach that is not out ("" when none).
static func pick(h: Node, by: String, reach_m: float, prefer: String) -> String:
	var b: Node3D = h.body(by)
	if b == null:
		return ""
	var best := ""
	var best_d := INF
	for other: String in h.bodies:
		var ob: Node3D = h.body(other)
		var f: Object = h.core.fighter(other)
		if other == by or ob == null or f == null or f.phase == "out":
			continue
		var d := Vector2(ob.global_position.x - b.global_position.x, ob.global_position.z - b.global_position.z).length()
		if d > reach_m:
			continue
		if other == prefer:
			return prefer
		if d < best_d:
			best_d = d
			best = other
	return best
