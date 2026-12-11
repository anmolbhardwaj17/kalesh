## Combat moves on the leads' bodies (P2-1160, game/characters/anim_actions.gd, combat/combat_moves.gd, the sets
## rig/combat_<id>.res from characters/tools/mixamo_combat.gd): combat.json holds a contact tick for every fist move
## and every lead's takedown (written by the build), each lead's set has every move with no root motion and its own
## takedown clip, a lead body plays a move on the action slot with its striking hand furthest forward within 2 ticks of
## the contact tick and eases back to the locomotion, a knockdown holds until let go, and the takedown mark lies in
## front of the attacker.
extends RefCounted

const Humanoid := preload("res://characters/humanoid_anim.gd")
const Actions := preload("res://characters/anim_actions.gd")
const Build := preload("res://characters/tools/mixamo_combat.gd")
const Moves := preload("res://combat/combat_moves.gd")
const Core := preload("res://combat/combat_core.gd")
const LEADS := ["bittu", "meera", "danny"]
const MOVES := ["jab", "cross", "hook", "block", "dodge_r", "dodge_l", "hit_front", "hit_side", "knockdown", "getup"]
const DT := 1.0 / 60.0

var t
var tree: SceneTree


func test_contact_ticks_are_in_the_rules() -> void:
	var rules := Core.load_rules()
	t.ok(Core.validate(rules).is_empty(), "combat.json breaks no rule: %s" % [Core.validate(rules)])
	for m: String in Moves.COMBO:
		var c := Moves.contact(rules, m)
		t.ok(c > 0, "the fist move %s has a contact tick (%d)" % [m, c])
	for l: String in LEADS:
		var td := Moves.takedown(rules, l)
		t.ok(int(td.get("contact", -1)) > 0 and int(td.get("contact", 0)) < int(td.get("ticks", 0)),
			"%s's takedown lands inside its move (%s)" % [l, td])
		t.ok(float(td.get("markM", 0.0)) >= 0.6, "%s's victim stands at least 0.6 m off (%s)" % [l, td.get("markM")])
		t.ok(str(td.get("move", "")) == "takedown_" + l and str(td.get("victim", "")) == "takedown_%s_victim" % l, "%s's pair names its moves" % l)


func test_each_lead_set_has_every_move_without_root_motion() -> void:
	var rules := Core.load_rules()
	var clips := {}
	for l: String in LEADS:
		var lib := Actions.library(l)
		t.ok(lib != null, "%s has rig/combat_%s.res" % [l, l])
		if lib == null:
			continue
		var meta: Dictionary = lib.get_meta("moves", {})
		var want: Array = MOVES.duplicate()
		for v: String in LEADS:
			want.append("takedown_" + v)
			want.append("takedown_%s_victim" % v)
		for m: String in want:
			t.ok(lib.has_animation(m) and meta.has(m), "%s's set has %s" % [l, m])
		for m: String in lib.get_animation_list():
			var a := lib.get_animation(m)
			t.ok(a.find_track(NodePath("%GeneralSkeleton:Root"), Animation.TYPE_POSITION_3D) < 0, "%s %s has no root motion" % [l, m])
		for m: String in Moves.COMBO:
			t.less(absf(float(meta[m].contact) - Moves.contact(rules, m)), 2.5, "%s's %s lands within 2 ticks of combat.json's contact" % [l, m])
		var own: Dictionary = meta.get("takedown_" + l, {})
		t.ok(int(own.get("contact", -1)) == Moves.contact(rules, "takedown_" + l), "%s's takedown contact is in combat.json" % l)
		clips[l] = str(own.get("clip", ""))
	t.ok(clips.values().size() == 3 and clips.bittu != clips.meera and clips.meera != clips.danny and clips.bittu != clips.danny,
		"each lead's takedown is a different clip (%s)" % [clips])


func test_a_lead_plays_a_move_on_the_action_slot() -> void:
	var rules := Core.load_rules()
	var h := Humanoid.new()
	tree.root.add_child(h)
	t.ok(h.setup("bittu"), "Bittu's body builds")
	var acts: Actions = h.layers.actions if h.layers != null else null
	t.ok(acts != null, "his body has the action slot")
	if acts == null:
		tree.root.remove_child(h)
		h.free()
		return
	for i in 20:
		h.step(DT, "ground", 0.0, false, "")
	var limb := str(acts.moves.jab.limb)
	t.ok(h.layers.act("jab"), "the jab starts")
	t.ok(not h.layers.act("no_such_move"), "an unknown move is refused")
	var best := -1
	var far := -1e9
	var top := 0.0
	for i in 60:
		h.step(DT, "ground", 0.0, false, "")
		top = maxf(top, acts.w)
		var z := Build.limb_point(h.skeleton, limb).z
		if acts.move == "jab" and z > far:
			far = z
			best = acts.ticks
	var contact := Moves.contact(rules, "jab")
	t.ok(top >= 1.0, "the slot shows the jab over the whole body (weight %.2f)" % top)
	t.less(absf(best - contact), 2.5, "the %s is furthest forward at tick %d, the contact tick is %d" % [limb, best, contact])
	for i in 60:
		h.step(DT, "ground", 0.0, false, "")
	t.ok(acts.move == "" and acts.w == 0.0 and not h.layers.acting(), "after the jab the body is back on its locomotion")
	t.ok(h.layers.act("knockdown"), "a knockdown starts")
	for i in int(acts.moves.knockdown.ticks) + 40:
		h.step(DT, "ground", 0.0, false, "")
	var hips := h.skeleton.get_bone_global_pose(h.skeleton.find_bone("Hips")).origin.y
	t.ok(acts.move == "knockdown" and acts.w >= 1.0, "the knockdown holds the body down")
	t.less(hips, 0.4, "the hips lie low (%.2f m in skeleton space)" % hips)
	h.layers.act("")
	for i in 30:
		h.step(DT, "ground", 0.0, false, "")
	t.ok(acts.move == "" and acts.w == 0.0, "let go, the slot eases out")
	tree.root.remove_child(h)
	h.free()


func test_the_takedown_mark_is_in_front_of_the_attacker() -> void:
	var at := Moves.mark(Vector3(10.0, 0.0, 5.0), 0.0, 0.8)
	t.ok(at.is_equal_approx(Vector3(10.0, 0.0, 4.2)), "facing north (heading 0) the mark is 0.8 m toward -Z (%s)" % at)
	var east := Moves.mark(Vector3.ZERO, PI / 2.0, 1.0)
	t.ok(east.is_equal_approx(Vector3(1.0, 0.0, 0.0)), "facing east the mark is toward +X (%s)" % east)
	t.ok(Moves.contact(Core.load_rules(), "block") == -1, "a block strikes nothing")
