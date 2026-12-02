## (P2-308, judge review 2 of PD-01) The traffic's riders: every auto, e-rickshaw, cycle rickshaw and two-wheeler names
## the seat a dressed MakeHuman crowd row takes near the camera (traffic_riders.gd), the rows exist on the street, their
## bodies carry the Mixamo drive clip (mx:driving, the one motion library) built with a seat height, and each class
## draws a person onto one of those rows. The kit rider stays as the far proxy, a child of its own on every body.
extends RefCounted

const Bodies := preload("res://ai/traffic_bodies.gd")
const Riders := preload("res://ai/traffic_riders.gd")
const Files := preload("res://characters/crowd/crowd_files.gd")

var t
var tree: SceneTree


func test_every_rider_body_names_its_seat_and_keeps_a_kit_proxy() -> void:
	for kind: String in ["auto", "erick", "cycle_rick", "two_wheeler"]:
		var a := {"id": 7, "k": Bodies.kind(kind)}
		var mesh: Mesh = Bodies.mesh_for(a, 7, "default", false, {})
		t.ok(mesh is Mesh and a.get("rider") is Mesh, "%s: a kit rider of its own (the far proxy)" % kind)
		var seat: Variant = a.get("seat")
		t.ok(seat is Vector3 and float(seat.y) > 0.6 and float(seat.y) < 1.0, "%s: a cushion top 0.6 to 1.0 m up (%s)" % [kind, seat])
		var m := MeshInstance3D.new()
		m.mesh = mesh
		Bodies.dress(m, a)
		t.ok(m.has_meta("seat") and m.get_node_or_null("rider") != null, "%s: the body carries the seat and the kit rider node" % kind)
		m.free()
	t.ok(Bodies.lean_of("standin_cycle_rick") > 0.2 and Bodies.lean_of("model_veh_auto_rickshaw") == 0.0, "a puller leans to his bar, an auto driver sits up")


func test_the_rider_rows_are_built_with_the_drive_clip() -> void:
	var data: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://data/people/bodies.json"))
	var rows := {}
	for b: Dictionary in data.get("bodies", []):
		rows[str(b.id)] = b
	for id: String in Riders.ROWS:
		t.ok(rows.has(id) and Files.on_street(rows[id]), "%s is a street row" % id)
		if not rows.has(id):
			continue
		var body: Dictionary = rows.get(str(rows[id].get("body", id)), {})
		var src := str(((body.get("clips", {}) as Dictionary).get(Riders.CLIP, {}) as Dictionary).get("src", ""))
		t.ok(src == "mx:driving", "%s: its body %s plays the Mixamo driving clip (%s)" % [id, body.get("id", "?"), src])
		var built: Dictionary = Files.with_clips(Files.built("res://characters/rig/crowd/%s.res" % id).get_meta("crowd", {}))
		var c: Dictionary = (built.get("clips", {}) as Dictionary).get(Riders.CLIP, {})
		t.ok(str(c.get("kind", "")) == "sit" and float(c.get("seat", 0.0)) > 0.35 and float(c.get("seat", 0.0)) < 0.55,
			"%s: the built drive clip sits (seat %.2f m)" % [id, float(c.get("seat", 0.0))])


func test_each_class_draws_a_rider_onto_a_rider_row() -> void:
	for cls: String in ["auto", "cycle_rick", "two_wheeler"]:
		for s in 6:
			var r := RandomNumberGenerator.new()
			r.seed = s
			var p := Riders.person(cls, r)
			t.ok(Riders.ROWS.has(str(p.get("row", ""))) and (p.get("texels", PackedColorArray()) as PackedColorArray).size() == 13,
				"%s %d: a person on a rider row (%s)" % [cls, s, p.get("row", "")])
	var r := RandomNumberGenerator.new()
	r.seed = 3
	t.ok(str(Riders.person("auto", r).get("look", "")) == "auto_driver", "an auto's driver wears the auto driver look")
