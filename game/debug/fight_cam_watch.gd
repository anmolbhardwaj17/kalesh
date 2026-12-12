## The fight camera watch (P2-1164, debug hook combat('camwatch', {on, reset})): read only, every sim tick right after the
## on-foot camera moved (its `followed` signal), it records what the fight camera (camera/on_foot_camera.gd) shows:
##   ticks, fightTicks, lockTicks    ticks recorded, ticks in a fight (the camera's `fighting`), with a locked enemy
##   playerOut, lockOut              fight ticks with the player, the locked enemy, out of the frame (its chest at
##                                   1.0 m or head at 1.6 m over the feet behind the camera or off the screen)
##   inside                          ticks with the camera inside geometry (a 0.1 m sphere on world layers 1 and 2)
##   bracketOff                      lock ticks (after the brackets' BRACKET_GRACE, the box projected with the foot
##                                   camera: a debug camera shot leaves a box of its own view) whose brackets are not on
##                                   the locked enemy (another target, or its chest not inside their box)
##   segments                        each fight: {startT, reachS (s to a 3.6 m pull back, within 0.03 m), endT, walkS
##                                   (s from the fight's end to the walking distance, within 0.03 m, or as far as a
##                                   wall lets it: walkWallM is then that wall's free distance), minDist}
##   series                          [t, dist, reach, fighting, free (the wall's free distance)] every SERIES_EVERY ticks (the distance by tick)
##   movedM                          per fighter, metres walked during fight ticks (every thug moves)
##   worst                           the first 20 bad ticks
extends Node

const SERIES_EVERY := 6
const BRACKET_GRACE := 12
const NEAR_M := 0.03

var on := false
var out := {}
var _sphere := PhysicsShapeQueryParameters3D.new()
var _was_fight := false
var _lock_was := ""
var _lock_ticks := 0
var _seg: Dictionary = {}
var _last_pos := {}


var _cam: Camera3D = null


func _ready() -> void:
	var s := SphereShape3D.new()
	s.radius = 0.1
	_sphere.shape = s
	_sphere.collision_mask = 3
	reset()


func reset() -> void:
	out = {"ticks": 0, "fightTicks": 0, "lockTicks": 0, "playerOut": 0, "lockOut": 0, "inside": 0, "bracketOff": 0,
		"segments": [], "series": [], "movedM": {}, "worst": [], "maxDist": 0.0}
	_was_fight = false
	_lock_was = ""
	_lock_ticks = 0
	_seg = {}
	_last_pos = {}


func _t() -> float:
	var clock := get_node_or_null("/root/SimClock")
	return float(clock.t) if clock != null else 0.0


func _process(_dt: float) -> void:
	attach()


## Connects to the on-foot camera's `followed` (the hook calls it when it turns the watch on, and each frame checks
## again: PlayerMode can make a new camera); off, it lets go.
func attach() -> void:
	var pm := get_tree().get_first_node_in_group("player_mode") if on else null
	var cam: Camera3D = pm.get("foot_camera") if pm != null else null
	if cam == _cam:
		return
	if _cam != null and is_instance_valid(_cam) and _cam.followed.is_connected(_step):
		_cam.followed.disconnect(_step)
	_cam = cam
	if _cam != null:
		_cam.followed.connect(_step)


func _exit_tree() -> void:
	if _cam != null and is_instance_valid(_cam) and _cam.followed.is_connected(_step):
		_cam.followed.disconnect(_step)


func _step() -> void:
	if not on:
		return
	var pm := get_tree().get_first_node_in_group("player_mode")
	if pm == null:
		return
	var cam: Camera3D = pm.get("foot_camera")
	var fighter: Node = pm.get("fighter")
	if cam == null or not cam.current or fighter == null:
		return
	var host: Node = fighter.host
	var player: Node3D = host.body("player")
	if player == null:
		return
	var t := _t()
	out.ticks += 1
	var fight: bool = cam.fighting
	var lock_id: String = str(fighter.lock.target)
	var lb: Node3D = host.body(lock_id) if lock_id != "" else null
	var space := cam.get_world_3d().direct_space_state
	_sphere.transform = Transform3D(Basis.IDENTITY, cam.global_position)
	var inside := not space.intersect_shape(_sphere, 1).is_empty()
	if inside:
		out.inside += 1
	var bad := {}
	if inside:
		bad["inside"] = true
	if fight:
		out.fightTicks += 1
		out.maxDist = maxf(float(out.maxDist), cam.dist)
		if not _seen(cam, player):
			out.playerOut += 1
			bad["playerOut"] = true
		# the fighters' walk (every thug moves)
		var pool := get_tree().get_first_node_in_group("fighter_pool")
		if pool != null:
			for id: String in pool.actors:
				var b: Node3D = host.body(id)
				if b == null:
					continue
				var p := b.global_position
				if _last_pos.has(id):
					out.movedM[id] = snappedf(float(out.movedM.get(id, 0.0)) + Vector2(p.x - _last_pos[id].x, p.z - _last_pos[id].z).length(), 0.01)
				_last_pos[id] = p
	else:
		_last_pos.clear()
	if fight and lb != null:
		out.lockTicks += 1
		if not _seen(cam, lb):
			out.lockOut += 1
			bad["lockOut"] = lock_id
	# the brackets on the lock
	_lock_ticks = _lock_ticks + 1 if lock_id != "" and lock_id == _lock_was else 0
	_lock_was = lock_id
	var hud := get_node_or_null("/root/Hud")
	var marks: Node = hud.get("lock_marks") if hud != null else null
	if lb != null and _lock_ticks >= BRACKET_GRACE and marks != null and bool(hud.get("_root").visible) \
			and int(marks.info().camId) == cam.get_instance_id():
		var mi: Dictionary = marks.info()
		var chest := cam.unproject_position(lb.global_position + Vector3.UP * 1.0)
		var bx: Array = mi.box
		var r := Rect2(float(bx[0]), float(bx[1]), float(bx[2]), float(bx[3]))
		if str(mi.target) != lock_id or not bool(mi.shown) or not r.has_point(chest):
			out.bracketOff += 1
			bad["bracket"] = mi
	# the segments
	if fight and not _was_fight:
		_seg = {"startT": snappedf(t, 0.001), "reachS": -1.0, "endT": -1.0, "walkS": -1.0, "minDist": cam.dist}
		(out.segments as Array).append(_seg)
	if not _seg.is_empty():
		if fight:
			_seg.minDist = snappedf(minf(float(_seg.minDist), cam.dist), 0.001)
			if float(_seg.reachS) < 0.0 and cam.dist >= cam.fight_back - NEAR_M:
				_seg.reachS = snappedf(t - float(_seg.startT), 0.001)
		elif _was_fight:
			_seg.endT = snappedf(t, 0.001)
		# the walking distance: the pull back home at `back` and the camera there, or as far as a wall lets it
		if not fight and float(_seg.endT) >= 0.0 and float(_seg.walkS) < 0.0 and absf(cam.reach - cam.back) <= 0.001 \
				and cam.dist >= minf(cam.back, cam.free_m) - NEAR_M:
			_seg.walkS = snappedf(t - float(_seg.endT), 0.001)
			_seg.walkWallM = snappedf(cam.free_m, 0.01) if cam.free_m < cam.back else null
	_was_fight = fight
	if int(out.ticks) % SERIES_EVERY == 0 and (out.series as Array).size() < 3000:
		(out.series as Array).append([snappedf(t, 0.01), snappedf(cam.dist, 0.001), snappedf(cam.reach, 0.001), 1 if fight else 0, snappedf(cam.free_m, 0.01)])
	if not bad.is_empty() and (out.worst as Array).size() < 20:
		bad["t"] = snappedf(t, 0.01)
		bad["dist"] = snappedf(cam.dist, 0.01)
		bad["lock"] = lock_id
		(out.worst as Array).append(bad)


## A body in the frame: its chest (1.0 m) and head (1.6 m) over the feet in front of the camera and on the screen.
func _seen(cam: Camera3D, b: Node3D) -> bool:
	var rect := cam.get_viewport().get_visible_rect()
	for up in [1.0, 1.6]:
		var p := b.global_position + Vector3.UP * float(up)
		if cam.is_position_behind(p):
			return false
		if not rect.has_point(cam.unproject_position(p)):
			return false
	return true
