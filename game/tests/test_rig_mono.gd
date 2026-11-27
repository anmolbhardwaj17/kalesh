## The running gear the chassis file picks (P2-527, game/vehicles/platform/rig/rig_mono.gd): hatch_mule (mono_fwd)
## draws MacPherson struts, one lower arm a side, drive shafts and a twist beam with no prop shaft; van_mule (van_rwd)
## struts, a live axle on leaf springs and a short prop shaft; the Bichhoo (ladder_suv) keeps the P2-326 rig. For the
## small cars: the budgets (one wheel 1,800 triangles, the gear without wheels 5,100 and 23 draw calls with the steering
## linkage of P2-530), no mirrored part,
## each drawn spring the length the wheel positions give, each strut, shaft, arm, damper and leaf meeting its mounts,
## and no vertex of any part inside a tyre's rubber or the rim's barrel at ride, full bump, full droop, a twisted axle
## and full lock both ways.
extends RefCounted

const PlatformCars := preload("res://vehicles/platform/platform_cars.gd")
const Layout := preload("res://vehicles/platform/rig/rig_layout.gd")
const Rig := preload("res://vehicles/platform/rig/rig.gd")
const Mono := preload("res://vehicles/platform/rig/rig_mono.gd")
const Susp := preload("res://vehicles/platform/suspension.gd")

var t
var tree: SceneTree


func _rig(id: String) -> Array:
	var tn: Resource = PlatformCars.build(id).tune
	var lean := Node3D.new()
	tree.root.add_child(lean)
	var rig := Rig.new()
	rig.build(lean, tn)
	return [rig, lean, tn]


func test_the_chassis_picks_the_rig() -> void:
	var want := {
		"hatch_mule": {"frame": "monocoque", "front": "strut", "rear": "twist_beam", "prop": false, "shafts": true},
		"van_mule": {"frame": "monocoque", "front": "strut", "rear": "leaf_axle", "prop": true, "shafts": false},
		"suv_mule": {"frame": "ladder", "front": "wishbone", "rear": "coil_axle", "prop": true, "shafts": false},
	}
	for id: String in want:
		var b := _rig(id)
		var rig: RefCounted = b[0]
		var s: Dictionary = rig.stats()
		t.ok(s.kinds == want[id], "%s draws %s (want %s)" % [id, s.kinds, want[id]])
		var names := {}
		for mi: Node in (b[1] as Node).find_children("*", "MeshInstance3D", true, false):
			names[str(mi.name).rstrip("0123456789")] = true
		t.ok(names.has("PropShaft") == bool(want[id].prop), "%s: a prop shaft %s" % [id, "drawn" if names.has("PropShaft") else "not drawn"])
		t.ok(names.has("UpperArm") == (want[id].front == "wishbone"), "%s: upper arms only on the wishbone rig" % id)
		t.ok(names.has("DriveShaft") == bool(want[id].shafts), "%s: drive shafts on front drive only" % id)
		if id == "van_mule":
			t.ok(rig._prop_len < 0.9, "the van's prop shaft is short: %.3f m (under 0.9)" % rig._prop_len)
		if id != "suv_mule":
			# the steering linkage (P2-530: rack, boots, tie rods, steering arms) adds about 600 triangles and 3 draw calls
			t.ok(int(s.gearTris) <= 5100 and int(s.wheelTris) <= 1800, "%s: gear %d triangles (5,100), wheel %d (1,800) %s" % [id, s.gearTris, s.wheelTris, s.parts])
			# P2-535: the parts that hide past HIDE_M draw as one skinned mesh (rig_merge.gd): four wheels and the gear
			t.ok(int(s.drawCalls) <= 6, "%s: %d draw calls (6 or less: four wheels, the merged gear, a live axle's beam)" % [id, s.drawCalls])
			_merged_follows(t, id, rig)
			for mi: Node in (b[1] as Node).find_children("*", "MeshInstance3D", true, false):
				t.ok((mi as Node3D).global_transform.basis.determinant() > 0.0, "%s %s is not mirrored" % [id, mi.name])
		(b[1] as Node).free()


func test_parts_meet_their_mounts() -> void:
	for id: String in ["hatch_mule", "van_mule"]:
		var b := _rig(id)
		var rig: RefCounted = b[0]
		var tn: Resource = b[2]
		var L: Dictionary = rig.L
		var pos := PackedVector3Array(L.hubs)
		var dy := [float(tn.travel_up[0]), -float(tn.travel_down[1]), -float(tn.travel_down[2]), float(tn.travel_up[3])]
		for i in 4:
			pos[i] += Vector3(0, dy[i], 0)
			rig.set_wheel(i, pos[i], 0.3 if i < 2 else 0.0, 0.5, 1.0 / 60.0 if i == 3 else -1.0)
		for i in 4:
			t.near(rig.drawn_coil_len(i), rig.physics_coil_len(i, pos), 1e-4, "%s spring %d drawn %.4f m is the length the wheel gives" % [id, i, rig.drawn_coil_len(i)])
		for i: int in L.front:
			var c: Dictionary = L.corners[i]
			var lbj: Vector3 = pos[i] + Vector3(0, -float(c.bj), 0)
			var arm: Node3D = rig.arms[i][0]
			t.near((arm.transform * Vector3(rig._arm_len[i][0], 0, 0)).distance_to(lbj), 0.0, 1e-4, "%s lower arm %d reaches its ball joint" % [id, i])
			# the strut's top stays at its height in the body, its seat on the knuckle
			var st: Node3D = rig.coils[i]
			var top_y := (st.global_transform * Vector3(0, float(rig._coil_len[i]), 0)).y
			t.near(top_y, float(c.topY), 1e-4, "%s strut %d top mount at %.4f m (its tower)" % [id, i, top_y])
			if rig.shafts.has(i):
				var sh: Node3D = rig.shafts[i]
				t.near((sh.transform * Vector3(0, float(rig._shaft_len[i]), 0)).distance_to(pos[i]), 0.0, 1e-4, "%s drive shaft %d ends at its hub" % [id, i])
		for i: int in L.rear:
			var dm: Node3D = rig.dampers[i]
			var p: Dictionary = Mono.twist_pose(L.twist[i], pos[i]) if L.has("twist") else Mono.leaf_pose(L.leaves[i], Layout.beam_frame(pos[2], pos[3]))
			t.near((dm.transform * Vector3(0, float(rig._damper_len[i]), 0)).distance_to(p.damperTop), 0.0, 1e-4, "%s damper %d reaches its top mount" % [id, i])
			t.near(dm.transform.origin.distance_to(p.foot), 0.0, 1e-6, "%s damper %d stands on its foot" % [id, i])
			if L.has("twist"):
				var am: Node3D = rig.rear_arms[i]
				t.near((am.transform * Vector3(0, float(rig._arm2_len[i]), 0)).distance_to(p.end), 0.0, 1e-4, "%s twist arm %d reaches its stub axle" % [id, i])
			else:
				var rr: Node3D = rig.leaf_rear[i]
				t.near((rr.transform * Vector3(0, float(rig._arm2_len[i]), 0)).distance_to(p.shackle), 0.0, 1e-4, "%s leaf %d reaches its shackle" % [id, i])
		(b[1] as Node).free()


## No vertex of a part (every mesh but the wheels: the tie rods and the steering arms on the knuckles too, P2-530) inside a tyre's rubber (from the rim out, its width) or the rim's
## barrel ring, in the wheel's own frame.
func test_nothing_pokes_through_a_tyre() -> void:
	for id: String in ["hatch_mule", "van_mule"]:
		var b := _rig(id)
		var rig: RefCounted = b[0]
		var tn: Resource = b[2]
		var L: Dictionary = rig.L
		var up: Array = tn.travel_up
		var down: Array = tn.travel_down
		var poses := {"ride": [0.0, 0.0, 0.0, 0.0], "bump": [up[0], up[1], up[2], up[3]], "droop": [-down[0], -down[1], -down[2], -down[3]],
			"twist": [up[0], -down[1], -down[2], up[3]]}
		var lock: float = tn.max_steer
		var hits := []
		var lock_arm := 0
		var worst := 0.0
		for name: String in poses:
			for steer: float in [0.0, lock, -lock]:
				for i in 4:
					var st := 0.0
					if i < 2:
						st = -Susp.ackermann(steer, (L.hubs[i] as Vector3).x, (L.hubs[2] as Vector3).z - (L.hubs[i] as Vector3).z, tn.ackermann)
					rig.set_wheel(i, (L.hubs[i] as Vector3) + Vector3(0, float(poses[name][i]), 0), st, 0.0, 1.0 / 60.0 if i == 3 else -1.0)
				for mi: Node in (b[1] as Node).find_children("*", "MeshInstance3D", true, false):
					if mi in rig.wheels:
						continue
					var g := (mi as Node3D).global_transform
					var verts: PackedVector3Array = (mi as MeshInstance3D).mesh.surface_get_arrays(0)[Mesh.ARRAY_VERTEX]
					for k in 4:
						var inv := (rig.hubs[k] as Node3D).global_transform.affine_inverse() * g
						for v: Vector3 in verts:
							var q := inv * v
							var d := _in_wheel(L, q)
							if d > 0.0:
								# (P2-527 let the hatch's lower arm into the inner tyre at full lock plus bump, 18.3 mm; P2-530's
								# longer neck, Mono.LOWER_NECK, clears it: counted with every other part now)
								if str(mi.name).begins_with("LowerArm"):
									lock_arm += 1
									worst = maxf(worst, d)
								if hits.size() < 12:
									hits.append("%s %s steer %.2f: %s in wheel %d by %.1f mm" % [id, name, steer, mi.name, k, d * 1000.0])
		t.ok(hits.is_empty(), "%s: no part inside a tyre or rim barrel in any pose (%s)" % [id, hits])
		print("    %s: %d lower arm vertices in a tyre in any pose or lock, deepest %.1f mm" % [id, lock_arm, worst * 1000.0])
		(b[1] as Node).free()


## How deep a point (wheel frame: x the axle) is inside the tyre's rubber or the rim's barrel ring (0 or less: outside).
static func _in_wheel(L: Dictionary, q: Vector3) -> float:
	var rr := Vector2(q.y, q.z).length()
	var ax := absf(q.x)
	var r: float = L.r
	var rim_r: float = L.rimR
	# the rubber: its width, from the rim's edge to the tread
	var d := minf(float(L.w) * 0.5 - 0.002 - ax, minf(r - 0.002 - rr, rr - rim_r))
	# the barrel: the rim's width, a 12 mm ring under its seat
	var db := minf(float(L.rimW) * 0.5 - ax, minf(rim_r + 0.005 - rr, rr - (rim_r - 0.012)))
	return maxf(d, db)


## The merged gear (P2-535): one bone per hidden part, each bone at its part's pose in the rig root's frame after a
## new pose, and the parts themselves hidden.
func _merged_follows(tt, id: String, rig: RefCounted) -> void:
	var m: Dictionary = rig.merged
	tt.ok(not m.is_empty(), "%s: the gear is merged" % id)
	if m.is_empty():
		return
	var sk: Skeleton3D = m.skeleton
	var parts: Array = m.parts
	tt.ok(sk.get_bone_count() == parts.size() and parts.size() >= 15, "%s: %d bones for %d parts" % [id, sk.get_bone_count(), parts.size()])
	# a bump on the front right wheel: the strut, the arm and the knuckle move; each bone with its part
	var p0: Vector3 = rig._pos[0]
	rig.set_wheel(0, p0 + Vector3(0, 0.06, 0), 0.3, 0.5, 0.016)
	rig.pose(0.016)
	var worst := 0.0
	for k in parts.size():
		var mi: MeshInstance3D = parts[k]
		var want: Transform3D = (rig.root as Node3D).global_transform.affine_inverse() * mi.global_transform
		var got := sk.get_bone_global_pose(k)
		for v: Vector3 in [Vector3.ZERO, Vector3(0.3, 0.3, 0.3)]:
			worst = maxf(worst, (want * v).distance_to(got * v))
		tt.ok(not mi.visible, "%s: %s is a hidden proxy" % [id, mi.name])
	tt.ok(worst < 1e-4, "%s: every bone sits on its part (worst %.6f m)" % [id, worst])
