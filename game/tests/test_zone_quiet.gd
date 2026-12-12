## Quiet ground in play (P2-1165, game/combat/zone_quiet.gd, fighter_brain.gd quiet(), hud_weapon.gd lowered): the
## player's zone entries and the 'Not here' line once per entry; a melee thug standing in a no-combat zone (or at a
## target standing in one) starts 0 attacks over 20 s of a seeded fight while it keeps following, and the same thug
## outside attacks within 5 s; a cop at wanted 2 neither attacks nor arrests there; the weapon card's lowered state
## reads, wakes as "lower" and "raise" and draws tipped and dimmed.
extends RefCounted

const Quiet := preload("res://combat/zone_quiet.gd")
const Core := preload("res://combat/combat_core.gd")
const Brain := preload("res://combat/fighter_brain.gd")
const Wp := preload("res://ui/hud/hud_weapon.gd")
const DT := 1.0 / 60.0

var t
var tree: SceneTree

## A 40 m square zone round (0, 0) in block metres.
const SQUARE := {"zones": [{"id": "square", "name": "Test square", "block": "centre",
	"outline": [[-20, -20], [20, -20], [20, 20], [-20, 20]]}]}


func test_line_once_per_entry() -> void:
	var q := Quiet.new()
	t.ok(q.step("") == "" and not q.lowered(), "outside every zone nothing changes and the card is up")
	t.ok(not q.refuse(""), "a refusal with no zone known shows no line")
	t.ok(q.step("square") == "enter" and q.lowered() and q.entries == 1, "stepping in is an entry and lowers the card")
	t.ok(q.refuse("square"), "the first refused press of the entry shows the line")
	t.ok(not q.refuse("square") and not q.refuse("square"), "more presses in the same entry show nothing more")
	t.ok(q.shown == 1 and q.refused == 4, "one line for four refusals (%s)" % q.info())
	t.ok(q.step("") == "leave" and not q.lowered(), "stepping out raises the card")
	t.ok(q.refuse("other"), "a refusal for a target standing in another zone shows once")
	t.ok(not q.refuse("other"), "and not again until the player's zone changes")
	t.ok(q.step("square") == "enter" and q.refuse("square") and q.shown == 3, "a new entry shows the line again")
	var l := Quiet.line("Not here")
	t.ok(l.hinglish == "Not here" and l.speaker == "" and l.voice == "" and float(l.sec) > 0.0, "the caption line is Hinglish only, no speaker, no voice")


func _world(zones: Dictionary, seed_value: int) -> Brain:
	var c := Core.new({}, seed_value, zones)
	c.add_fighter("player", "player")
	c.fighter("player").health = 5000.0
	return Brain.new(c, seed_value)


## Seconds of a seeded fight of one fighter of kind against a still player at `at` with the thug 3 m east of it;
## {moves (the fighter's combat:move events), first (s of its first move, -1 none), arrests, moved (m)}.
func _fight(kind: String, at: Vector2, seconds: float, seed_value: int, wanted: int = 0) -> Dictionary:
	var b := _world(SQUARE, seed_value)
	b.add("x", kind, "player")
	if wanted > 0:
		b.set_wanted(wanted)
	var p := {"player": at, "x": at + Vector2(3.0, 0.0)}
	var start: Vector2 = p.x
	var moved := 0.0
	var first := -1.0
	for i in int(seconds * 60.0):
		for id: String in p:
			b.place(id, p[id].x, p[id].y)
			b.core.set_place(id, p[id].x, p[id].y)
		b.core.tick()
		b.tick()
		var step: Vector2 = b.steer("x") * DT
		p.x = (p.x as Vector2) + step
		moved += step.length()
		if first < 0.0 and _count(b, "combat:move") > 0:
			first = float(i) / 60.0
	return {"moves": _count(b, "combat:move"), "refused": _count(b, "combat:refused"), "first": first, "moved": moved, "end": p.x,
		"arrests": b.events.filter(func(e: Dictionary) -> bool: return e.type == "brain:arrest" and bool(e.data.hold)).size(),
		"start": start}


func _count(b: Brain, type: String) -> int:
	return b.core.events.filter(func(e: Dictionary) -> bool: return e.type == type and String(e.data.id) == "x").size()


func test_thug_inside_starts_no_attack() -> void:
	for seed_value: int in [1, 7, 42]:
		var r := _fight("melee_thug", Vector2(0, 0), 20.0, seed_value)
		t.ok(int(r.moves) == 0, "seed %d: a thug inside the zone starts 0 attacks over 20 s (got %d)" % [seed_value, r.moves])
		t.ok(int(r.refused) == 0, "seed %d: and never even asks (the core refused it %d times)" % [seed_value, r.refused])
		t.ok(float(r.moved) > 1.0, "seed %d: it keeps following round the player (walked %.1f m)" % [seed_value, r.moved])
		var o := _fight("melee_thug", Vector2(60, 0), 5.0, seed_value)
		t.ok(float(o.first) >= 0.0 and float(o.first) <= 5.0, "seed %d: the same thug outside attacks within 5 s (first at %.2f s)" % [seed_value, o.first])


func test_target_inside_is_quiet_ground() -> void:
	# the player 1 m inside the east edge, the thug starting 3 m east of it: outside, but its target is not
	var r := _fight("melee_thug", Vector2(19.0, 0), 20.0, 3)
	t.ok(int(r.moves) == 0, "a thug outside the zone starts 0 attacks at a player standing inside (got %d)" % r.moves)


func test_cop_only_follows() -> void:
	var r := _fight("foot_cop", Vector2(0, 0), 20.0, 5, 2)
	t.ok(int(r.moves) == 0 and int(r.arrests) == 0, "a cop at wanted 2 inside the zone neither swings nor arrests (%d moves, %d arrests)" % [r.moves, r.arrests])
	var o := _fight("foot_cop", Vector2(60, 0), 8.0, 5, 2)
	t.ok(int(o.moves) > 0 or int(o.arrests) > 0, "the same cop outside swings or arrests (%d moves, %d arrests)" % [o.moves, o.arrests])


func test_weapon_card_lowered() -> void:
	var tab := Wp.DEFAULT_WEAPONS.duplicate(true)
	tab["fists"] = {"icon": "weapon_fists", "ammo": false, "box": [44, 44]}
	var p := Wp.parse({"id": "pistol", "clip": 12, "reserve": 48, "lowered": true}, tab)
	t.ok(bool(p.lowered) and (p.errors as Array).is_empty(), "lowered reads (%s)" % p)
	t.ok(not bool(Wp.parse({"id": "", "lowered": true}, tab).lowered), "unarmed is never lowered")
	t.ok((Wp.parse({"id": "pistol", "lowered": "yes"}, tab).errors as Array).size() == 1, "lowered that is not true or false is an error")
	var w := Wp.new()
	w.load_config({"weapons": tab})
	t.ok(str(w.set_state({"id": "fists"}).change) == "switch" and not w.lowered, "fists up")
	t.ok(str(w.set_state({"id": "fists", "lowered": true}).change) == "lower" and w.lowered, "lowering alone is the change lower")
	t.ok(str(w.set_state({"id": "fists", "lowered": true}).change) == "", "no change while it stays lowered")
	w.draw_frame(1.0, DT)
	var info := w.info({})
	t.near(float(info.iconDeg), Wp.LOWER_DEG, 0.1, "the side view is tipped LOWER_DEG nose down")
	t.near(float(info.iconAlpha), Wp.LOWER_A, 0.01, "and dimmed")
	t.ok(str(w.set_state({"id": "fists", "lowered": false}).change) == "raise" and not w.lowered, "raising is the change raise")
	w.draw_frame(1.0, DT)
	t.near(float(w.info({}).iconDeg), 0.0, 0.1, "raised, the side view stands level")
	w.free()
