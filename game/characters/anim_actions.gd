## The full body action slot of a lead (P2-1160): one shot combat moves played over the whole body, above the
## locomotion and the upper body layer and under the flinch (anim_layers.gd builds it into humanoid_anim.gd's
## AnimationTree). The clips are the lead's combat set (rig/combat_<id>.res, characters/tools/mixamo_combat.gd: Mixamo
## clips fitted through mixamo.gd for_skeleton, regrounded on the locomotion's plane, no root motion), in the tree's
## library "c": guard (the fight stance), jab, cross, hook, block (held), dodge_r, dodge_l, hit_front, hit_side,
## knockdown (held down), getup and per lead takedown_<lead> with the victim's side takedown_<lead>_victim (held down).
## Every standing move starts and ends on the guard's feet (the build pins them there).
##   act(move)   starts a move from its first frame. From the locomotion the slot's weight eases in over FADE_IN; a
##               move asked while another shows cross fades from it over CHAIN on the second of two voices (A and B,
##               an AnimationNodeAnimation each behind a TimeSeek), so a combo flows and a repeat restarts cleanly. A
##               one shot eases back to the locomotion over FADE_OUT before its end, or, once the guard was asked
##               (act("guard"): the stance), cross fades back into the guard over CHAIN; a held move (block, knockdown,
##               a victim, the guard) stays until the next act(). act("") drops the stance and eases out.
## The capsule never moves: the clips carry no root motion. The slot is driven on the sim tick (pre(), before the tree
## advances); `ticks` counts the ticks the move has played (the tick its contact shows is the move's `contact`).
extends RefCounted

const PATH := "res://characters/rig/combat_%s.res"
const LIB := "c"
const FADE_IN := 0.08
const FADE_OUT := 0.2
const CHAIN := 0.1
const P_W := &"parameters/action/blend_amount"
const P_AB := &"parameters/act_ab/blend_amount"
const P_SEEK := [&"parameters/act_seek_a/seek_request", &"parameters/act_seek_b/seek_request"]

static var _libs := {}

var tree: AnimationTree
## The moves of the set (the library's meta: kind, clip, limb, contact, ticks, hold, ...).
var moves := {}
## The move playing or held ("" none), its length in seconds, whether it holds its last pose, and how long it has run.
var move := ""
var length := 0.0
var hold := false
var t := 0.0
var ticks := 0
## The stance a finished one shot goes back to ("guard" once asked, "" the locomotion).
var stance := ""
## The slot's weight over the locomotion and the share of voice B (0 shows A).
var w := 0.0
var ab := 0.0
var _voice := 0
var _nodes: Array[AnimationNodeAnimation] = []


## The combat set of lead `id` (null when it is not built).
static func library(id: String) -> AnimationLibrary:
	if not _libs.has(id):
		var p := PATH % id
		_libs[id] = load(p) if ResourceLoader.exists(p) else null
	return _libs[id]


## Adds the slot over node `from` of `bt` and answers the node that carries the result ("action"), or `from` when the
## lead has no combat set.
func build(bt: AnimationNodeBlendTree, from: String, id: String) -> String:
	var lib := library(id)
	if lib == null or lib.get_animation_list().is_empty():
		return from
	tree.add_animation_library(LIB, lib)
	moves = lib.get_meta("moves", {})
	var first := LIB + "/" + String(lib.get_animation_list()[0])
	var ab_node := AnimationNodeBlend2.new()
	bt.add_node("act_ab", ab_node, Vector2(800, 400))
	for i in 2:
		var an := AnimationNodeAnimation.new()
		an.animation = first
		an.loop_mode = Animation.LOOP_NONE
		_nodes.append(an)
		var sfx := "ab"[i]
		bt.add_node("act_" + sfx, an, Vector2(500, 360 + i * 120))
		bt.add_node("act_seek_" + sfx, AnimationNodeTimeSeek.new(), Vector2(650, 360 + i * 120))
		bt.connect_node("act_seek_" + sfx, 0, "act_" + sfx)
		bt.connect_node("act_ab", i, "act_seek_" + sfx)
	bt.add_node("action", AnimationNodeBlend2.new(), Vector2(950, 0))
	bt.connect_node("action", 0, from)
	bt.connect_node("action", 1, "act_ab")
	return "action"


## Starts `m` (a move of the set) from its first frame; "" lets a held move go (the slot eases out). False for a move
## the set does not have.
func act(m: String) -> bool:
	if m == "":
		stance = ""
		hold = false
		length = minf(length, t)
		return true
	if not moves.has(m) or _nodes.is_empty():
		return false
	var fresh := w <= 0.0
	if not fresh:
		_voice = 1 - _voice
	_nodes[_voice].animation = LIB + "/" + m
	tree.set(P_SEEK[_voice], 0.0)
	if fresh:
		ab = float(_voice)
	move = m
	var row: Dictionary = moves[m]
	if str(row.get("kind", "")) == "stance":
		stance = m
	length = float(row.get("ticks", 0)) / 60.0
	hold = bool(row.get("hold", false))
	t = 0.0
	ticks = 0
	return true


## True while the slot shows a move over the locomotion.
func acting() -> bool:
	return w > 0.0


## Before the tree advances: the move's clock, the slot's weight and the voices' cross fade.
func pre(dt: float) -> void:
	if _nodes.is_empty() or (move == "" and w <= 0.0):
		return
	t += dt
	ticks += 1
	if stance != "" and move != stance and not hold and t >= length - CHAIN:
		act(stance)
	# a body with a stance never fades to the locomotion at a move's end: the stance takes over (act("") lets go)
	var want := 1.0 if move != "" and (hold or stance != "" or t < length - FADE_OUT) else 0.0
	w = move_toward(w, want, dt / (FADE_IN if want > w else FADE_OUT))
	ab = move_toward(ab, float(_voice), dt / CHAIN)
	if want <= 0.0 and w <= 0.0:
		move = ""
	tree.set(P_W, w)
	tree.set(P_AB, ab)


func info() -> Dictionary:
	return {"move": move, "w": snappedf(w, 0.001), "t": snappedf(t, 0.001), "ticks": ticks, "hold": hold,
		"clip": str((moves.get(move, {}) as Dictionary).get("clip", "")), "moves": moves.size()}
