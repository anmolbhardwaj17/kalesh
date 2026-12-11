## The pistol's soft lock on one fighter (P2-1144, GAME.md "Shooting and aiming": soft lock on within 25 m). Pure logic:
## the caller hands in what it sees each tick, nothing here reads the scene.
##
## update(now, candidates) -> the locked id or "". A candidate is {id, distance (m), in_view, threat, out (optional)}.
## - The lock goes to the nearest threat in view within the lock range (ties: the lower id, so a replay picks the same).
## - It holds its target for at least hold ticks (0.5 s) before a nearer threat may take it: no flicker between two
##   thugs at nearly the same distance.
## - A target that leaves view or range is held for hold ticks, then the lock moves to the best other or drops.
## - A target that is gone from the list or out (knocked out, down for good) is dropped at once.
extends RefCounted

var range_m := 25.0
var hold_ticks := 30
var target := ""
## The tick the current target was locked.
var since := 0
## The tick the current target stopped being a valid pick (-1 while it is valid).
var lost_at := -1


func _init(lock_rules: Dictionary = {}, hz: int = 60) -> void:
	range_m = float(lock_rules.get("rangeM", range_m))
	hold_ticks = roundi(float(lock_rules.get("holdS", 0.5)) * float(hz))


func valid(c: Dictionary) -> bool:
	return (bool(c.get("threat", false)) and bool(c.get("in_view", false)) and not bool(c.get("out", false))
		and float(c.get("distance", INF)) <= range_m)


## The nearest valid candidate, or {} when none is.
func best(candidates: Array) -> Dictionary:
	var pick: Dictionary = {}
	for c: Dictionary in candidates:
		if not valid(c):
			continue
		if pick.is_empty():
			pick = c
			continue
		var d := float(c.distance)
		var bd := float(pick.distance)
		if d < bd or (d == bd and String(c.id) < String(pick.id)):
			pick = c
	return pick


func update(now: int, candidates: Array) -> String:
	var top := best(candidates)
	if target != "":
		var cur: Dictionary = {}
		for c: Dictionary in candidates:
			if String(c.id) == target:
				cur = c
				break
		if cur.is_empty() or bool(cur.get("out", false)):
			_drop()
		elif not valid(cur):
			if lost_at < 0:
				lost_at = now
			if now - lost_at < hold_ticks:
				return target
			_drop()
		else:
			lost_at = -1
			if top.is_empty() or String(top.id) == target or now - since < hold_ticks:
				return target
			if float(top.distance) >= float(cur.distance):
				return target
	if top.is_empty():
		_drop()
	elif String(top.id) != target:
		target = String(top.id)
		since = now
		lost_at = -1
	return target


func _drop() -> void:
	target = ""
	lost_at = -1
