## The fight camera on foot (P2-1164): the pull back eases from 3.0 to 3.6 m and back without a jump, the framing turn
## brings a locked enemy outside the free band back toward it (only the excess, capped) and leaves one inside alone,
## the blend reaches 3.6 m within 0.6 s and the walking distance within 1.5 s of the last fight sign, and the lock
## brackets box a body and draw four corners. Pure logic: no scene.
extends RefCounted

const FootCamera := preload("res://camera/on_foot_camera.gd")
const Brackets := preload("res://ui/hud/lock_brackets.gd")
const DT := 1.0 / 60.0

var t


func test_reach_eases_between_the_walk_and_the_fight() -> void:
	t.near(FootCamera.reach_of(0.0, 3.0, 3.6), 3.0, 1e-6, "walking at 3.0 m")
	t.near(FootCamera.reach_of(1.0, 3.0, 3.6), 3.6, 1e-6, "fighting at 3.6 m")
	t.near(FootCamera.reach_of(0.5, 3.0, 3.6), 3.3, 1e-6, "half way at half the blend")
	var was := 3.0
	var biggest := 0.0
	for i in 61:
		var r := FootCamera.reach_of(float(i) / 60.0, 3.0, 3.6)
		biggest = maxf(biggest, r - was)
		was = r
	t.less(biggest, 0.02, "no jump between two steps of the blend")


func test_blend_times_meet_the_acceptance() -> void:
	t.less(FootCamera.FIGHT_IN_S, 0.6, "3.6 m within 0.6 s of the fight starting")
	t.less(FootCamera.FIGHT_HOLD_S + FootCamera.FIGHT_OUT_S, 1.5, "the walking distance within 1.5 s after the fight")
	var c := FootCamera.new()
	t.near(c.fight_back, 3.6, 0.0, "the fight pull back is 3.6 m")
	t.near(c.back, 3.0, 0.0, "the walking pull back stays 3.0 m")
	c.free()


func test_framing_turns_only_the_excess() -> void:
	# yaw 0 looks north (-Z): an enemy straight ahead (y south negative) needs no turn
	t.near(FootCamera.frame_turn_of(0.0, Vector2(0.0, -3.0), DT), 0.0, 1e-9, "ahead: no turn")
	# inside the free band
	var a := FootCamera.FRAME_RAD * 0.8
	t.near(FootCamera.frame_turn_of(0.0, Vector2(sin(a), -cos(a)) * 2.0, DT), 0.0, 1e-9, "inside the band: no turn")
	# east of the band: turns right (positive yaw), at most FRAME_MAX a second
	var e := FootCamera.frame_turn_of(0.0, Vector2(3.0, 0.0), DT)
	t.ok(e > 0.0, "an enemy to the east turns the yaw east (%f)" % e)
	t.less(e, FootCamera.FRAME_MAX * DT + 1e-6, "capped at FRAME_MAX rad/s")
	var w := FootCamera.frame_turn_of(0.0, Vector2(-3.0, 0.0), DT)
	t.ok(w < 0.0, "an enemy to the west turns the yaw west (%f)" % w)
	# behind: it keeps turning until the enemy is back in the band (about 0.6 s for a half turn at the cap)
	var yaw := 0.0
	var to := Vector2(0.2, 3.0)
	var n := 0
	while n < 120 and absf(wrapf(atan2(to.x, -to.y) - yaw, -PI, PI)) > FootCamera.FRAME_RAD + 1e-4:
		yaw += FootCamera.frame_turn_of(yaw, to, DT)
		n += 1
	t.less(float(n), 60.0, "an enemy behind is brought into the band within 1 s (%d ticks)" % n)
	t.near(FootCamera.frame_turn_of(0.0, Vector2(0.1, 0.1), DT), 0.0, 1e-9, "no turn for an enemy on the pivot")


func test_brackets_box_the_body() -> void:
	var r := Brackets.box_of(Vector2(960, 700), Vector2(960, 400))
	t.ok(r.has_point(Vector2(960, 550)), "the chest is inside the box")
	t.ok(r.size.y > 300.0 and r.size.x > 150.0 and r.size.x < r.size.y, "taller than wide, padded: %s" % r)
	var lines := Brackets.corners(r, 30.0)
	t.ok(lines.size() == 16, "four corners of two arms each")
	for p in lines:
		t.ok(r.grow(0.5).has_point(p), "every corner point on the box (%s)" % p)
