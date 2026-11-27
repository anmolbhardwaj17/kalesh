## The steering linkage (P2-530, game/vehicles/platform/rig/rig_steer.gd) on the monocoque rigs (hatch_mule struts and
## twist beam, van_mule struts and leaf axle; the ladder rig's linkage is a P2-530 follow-up): the tie rods run from the rack's inner joints
## to the steering arms at every pose and steer; the rack's travel stops at the full lock's; a drawn tie rod stays
## within 7 percent of its ride length; the boots cover the housing's ends at the full travel; no tie rod vertex inside
## a tyre's rubber or the rim's barrel; each rod clears the lower arm's legs.
extends RefCounted

const PlatformCars := preload("res://vehicles/platform/platform_cars.gd")
const Rig := preload("res://vehicles/platform/rig/rig.gd")
const Steer := preload("res://vehicles/platform/rig/rig_steer.gd")
const Mono := preload("res://vehicles/platform/rig/rig_mono.gd")
const Layout := preload("res://vehicles/platform/rig/rig_layout.gd")
const Susp := preload("res://vehicles/platform/suspension.gd")
const Mono_T := preload("res://tests/test_rig_mono.gd")

## The hub moves straight up and down where a real one swings on its arms: a drawn tie rod takes up the difference as
## the arms do (rig_layout.gd: 5 to 6 percent at the ends of the travel).
const STRETCH := 0.07

var t
var tree: SceneTree


func _build(id: String) -> Array:
	var tn: Resource = PlatformCars.build(id).tune
	var lean := Node3D.new()
	tree.root.add_child(lean)
	var rig := Rig.new()
	rig.build(lean, tn)
	return [rig, lean, tn]


## Poses the rig: hub heights per wheel (m over ride) and a single track steer (radians, the physics' sign).
static func _pose(rig: RefCounted, tn: Resource, dy: Array, steer: float) -> void:
	var L: Dictionary = rig.L
	for i in 4:
		var st := 0.0
		if i < 2:
			st = -Susp.ackermann(steer, (L.hubs[i] as Vector3).x, (L.hubs[2] as Vector3).z - (L.hubs[i] as Vector3).z, tn.ackermann)
		rig.set_wheel(i, (L.hubs[i] as Vector3) + Vector3(0, float(dy[i]), 0), st, 0.0, 1.0 / 60.0 if i == 3 else -1.0)


static func _poses(tn: Resource) -> Dictionary:
	var up: Array = tn.travel_up
	var down: Array = tn.travel_down
	return {"ride": [0.0, 0.0, 0.0, 0.0], "bump": [up[0], up[1], up[2], up[3]], "droop": [-down[0], -down[1], -down[2], -down[3]],
		"twist": [up[0], -down[1], -down[2], up[3]]}


func test_rods_meet_their_ends_and_the_rack_stops() -> void:
	for id: String in ["hatch_mule", "van_mule"]:
		var b := _build(id)
		var rig: RefCounted = b[0]
		var tn: Resource = b[2]
		var L: Dictionary = rig.L
		var S: Dictionary = L.steer
		var lock: float = tn.max_steer
		t.ok(float(S.stop) > 0.03 and float(S.stop) < 0.12, "%s: the rack's end stop %.1f mm each way" % [id, float(S.stop) * 1000.0])
		var worst := 0.0
		var worst_at := ""
		for name: String in _poses(tn):
			for steer: float in [0.0, lock * 0.5, lock, -lock * 0.5, -lock]:
				_pose(rig, tn, _poses(tn)[name], steer)
				for i: int in L.front:
					var c: Dictionary = S.corners[i]
					var rod: Node3D = rig.tie_rods[i]
					var j: Vector3 = (c.joint as Vector3) + Vector3(rig.rack_travel, 0, 0)
					var o := Steer.outer(rig._pos[i], rig._yaw[i], c.end)
					t.near(rod.transform.origin.distance_to(j), 0.0, 1e-6, "%s %s %.2f: rod %d starts at the rack's joint" % [id, name, steer, i])
					t.near((rod.transform * Vector3(0, float(rig._tie_len[i]), 0)).distance_to(o), 0.0, 1e-4, "%s %s %.2f: rod %d ends at the steering arm" % [id, name, steer, i])
					var st := absf(j.distance_to(o) / float(c.len) - 1.0)
					if st > worst:
						worst = st
						worst_at = "%s steer %.2f rod %d" % [name, steer, i]
		t.ok(worst <= STRETCH, "%s: a tie rod drawn within %.0f%% of its ride length (worst %.2f%% at %s)" % [id, STRETCH * 100.0, worst * 100.0, worst_at])
		# the rack's ends ride with its travel: each boot's inner end stays over the housing at the full travel
		var xe := Steer.housing_end(L)
		var reach := float(S.xj) - float(S.stop) - 0.012 - Steer.boot_len(L)
		t.ok(float(S.xj) + float(S.stop) - 0.012 - Steer.boot_len(L) < xe - 0.005, "%s: at the full travel out a boot still covers the housing's end" % id)
		t.ok(reach > 0.04, "%s: at the full travel in a boot stops %.0f mm from the middle (the pinion fits between)" % [id, reach * 1000.0])
		var rk: Node3D = rig.rack
		_pose(rig, tn, [0.0, 0.0, 0.0, 0.0], lock)
		t.near(rk.transform.origin.x, rig.rack_travel, 1e-9, "%s: the rack's ends move with its travel" % id)
		# the end stop: full lock at ride is the stop, past it the rack holds
		for sg: float in [1.0, -1.0]:
			_pose(rig, tn, [0.0, 0.0, 0.0, 0.0], sg * lock)
			t.near(absf(rig.rack_travel), float(S.stop), 1e-5, "%s: full lock %+d travels the rack to its stop %.1f mm" % [id, int(sg), absf(rig.rack_travel) * 1000.0])
			_pose(rig, tn, [0.0, 0.0, 0.0, 0.0], sg * lock * 1.15)
			t.near(absf(rig.rack_travel), float(S.stop), 1e-9, "%s: past full lock the rack stays at its stop" % id)
		print("    %s: end stop %.1f mm, rods %.3f m, worst stretch %.2f%% (%s)" % [id, float(S.stop) * 1000.0, float(S.corners[L.front[0]].len), worst * 100.0, worst_at])
		(b[1] as Node).free()


func test_rods_clear_the_tyres_and_the_arms() -> void:
	for id: String in ["hatch_mule", "van_mule"]:
		var b := _build(id)
		var rig: RefCounted = b[0]
		var tn: Resource = b[2]
		var L: Dictionary = rig.L
		var lock: float = tn.max_steer
		var hits := []
		var near_arm := INF
		var near_at := ""
		var strut: bool = str(L.kinds.front) == "strut"
		var spread := Mono.LOWER_SPREAD if strut else Layout.LOWER_SPREAD
		var neck := Mono.LOWER_NECK if strut else Layout.NECK
		for name: String in _poses(tn):
			for steer: float in [0.0, lock, -lock]:
				_pose(rig, tn, _poses(tn)[name], steer)
				for i: int in L.front:
					var rod: MeshInstance3D = rig.tie_rods[i]
					var g := rod.global_transform
					var verts: PackedVector3Array = rod.mesh.surface_get_arrays(0)[Mesh.ARRAY_VERTEX]
					for k in 4:
						var inv := (rig.hubs[k] as Node3D).global_transform.affine_inverse() * g
						for v: Vector3 in verts:
							var d: float = Mono_T._in_wheel(L, inv * v)
							if d > 0.0 and hits.size() < 8:
								hits.append("%s steer %.2f: rod %d in wheel %d by %.1f mm" % [name, steer, i, k, d * 1000.0])
					# the rod's axis (inner joint to the outer end's housing) against the lower arm's legs (pivot bushings to
					# the apex), less the rod's and the leg's radii
					var a := rod.transform.origin
					var e := rod.transform * Vector3(0, float(rig._tie_len[i]) - 0.022, 0)
					var c: Dictionary = L.corners[i]
					var pv: Vector3 = c.lowerPivot
					var lbj: Vector3 = Layout.front_pose(c, rig._pos[i]).lbj
					var apex := pv + (lbj - pv) * (1.0 - neck / pv.distance_to(lbj))
					for s: float in [-1.0, 1.0]:
						var leg_a := pv + Vector3(0, 0, s * spread)
						var dd := _seg_seg(a, e, leg_a, apex) - Steer.OUTER_R - 0.016 * 1.4
						if dd < near_arm:
							near_arm = dd
							near_at = "%s steer %.2f rod %d leg %+d" % [name, steer, i, int(s)]
		t.ok(hits.is_empty(), "%s: no tie rod vertex inside a tyre or rim barrel at any pose or lock (%s)" % [id, hits])
		t.ok(near_arm > 0.002, "%s: the tie rods clear the lower arm legs by %.1f mm at the closest (%s)" % [id, near_arm * 1000.0, near_at])
		print("    %s: tie rods clear the lower arm legs by %.1f mm at the closest (%s)" % [id, near_arm * 1000.0, near_at])
		(b[1] as Node).free()


## The shortest distance between two segments.
static func _seg_seg(p1: Vector3, q1: Vector3, p2: Vector3, q2: Vector3) -> float:
	var best := INF
	for k in 41:
		var u := float(k) / 40.0
		var p := p1.lerp(q1, u)
		var d := q2 - p2
		var w := clampf((p - p2).dot(d) / maxf(1e-12, d.length_squared()), 0.0, 1.0)
		best = minf(best, p.distance_to(p2 + d * w))
	return best
