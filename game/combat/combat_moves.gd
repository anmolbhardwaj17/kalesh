## Combat moves on the leads' bodies (P2-1160): the bridge from the combat rules (combat.json, combat_core.gd) to the
## full body action slot (characters/anim_actions.gd). Static helpers, no state:
##   act(body, move)         plays a move of the slot on a character (on_foot.gd) or a humanoid body
##   contact(rules, move)    the tick a fist move's blow lands (combo contact) or a takedown's (takedowns.<lead>.contact)
##   takedown(rules, lead)   the lead's takedown pair: {style, move, victim, contact, ticks, markM}
##   mark(pos, heading, m)   where the victim stands: m metres in front of the attacker (compass heading, -Z north)
##   start_takedown(a, v, rules)   the pair begins: a victim within SNAP_M of the mark is put on it facing the attacker
##                           and both bodies play their side from the same tick; a victim further off is refused
## The in-play melee (P2-1162) calls these with the player's and the fighters' bodies; the debug hook combat('move')
## (game/debug/combat_probe.gd) drives them for the checks.
extends RefCounted

## The furthest a takedown victim is snapped onto its mark (m).
const SNAP_M := 0.3
const COMBO := ["jab", "cross", "hook"]


## The humanoid of `body` (an on_foot.gd character or a humanoid_anim.gd node), or null.
static func humanoid(body: Node) -> Node3D:
	if body == null:
		return null
	if body.has_method("step") and body.get("layers") != null:
		return body as Node3D
	return body.get("humanoid") as Node3D


## Plays `move` of the action slot on `body`; false when the body has no combat set or no such move.
static func act(body: Node, move: String) -> bool:
	var h := humanoid(body)
	return h != null and h.get("layers") != null and h.layers.act(move)


## The tick a move's blow lands: a fist combo move's contact, or the contact of the takedown named `takedown_<lead>`;
## -1 for a move that strikes nothing.
static func contact(rules: Dictionary, move: String) -> int:
	for m: Dictionary in ((rules.get("melee", {}) as Dictionary).get("fists", {}) as Dictionary).get("combo", []):
		if str(m.get("id", "")) == move and m.has("contact"):
			return int(m.contact)
	if move.begins_with("takedown_") and not move.ends_with("_victim"):
		return int(takedown(rules, move.trim_prefix("takedown_")).get("contact", -1))
	return -1


static func takedown(rules: Dictionary, lead: String) -> Dictionary:
	return (rules.get("takedowns", {}) as Dictionary).get(lead, {})


## The victim's mark: `m` metres in front of a body at `pos` facing compass `heading` (radians, 0 north = -Z).
static func mark(pos: Vector3, heading: float, m: float) -> Vector3:
	return pos + Vector3(sin(heading), 0.0, -cos(heading)) * m


## Begins the takedown of the attacker's lead on `victim` (both on_foot.gd characters): {ok, gap (m, the victim's
## distance from its mark before the snap), mark, markM, move, victimMove, contact} or {ok false, reason, gap}.
static func start_takedown(attacker: Node3D, victim: Node3D, rules: Dictionary) -> Dictionary:
	var td := takedown(rules, str(attacker.get("look")))
	if td.is_empty():
		return {"ok": false, "reason": "no takedown for %s" % attacker.get("look"), "gap": -1.0}
	var heading := float(attacker.motor.heading)
	var at := mark(attacker.global_position, heading, float(td.markM))
	var gap := Vector2(victim.global_position.x - at.x, victim.global_position.z - at.z).length()
	if gap > SNAP_M:
		return {"ok": false, "reason": "far", "gap": gap}
	victim.place(at.x, at.z, wrapf(heading + PI, -PI, PI))
	if not act(attacker, str(td.move)) or not act(victim, str(td.victim)):
		return {"ok": false, "reason": "no clips", "gap": gap}
	return {"ok": true, "gap": snappedf(gap, 0.001), "mark": [at.x, at.z], "markM": float(td.markM), "move": str(td.move),
		"victimMove": str(td.victim), "contact": int(td.contact)}
