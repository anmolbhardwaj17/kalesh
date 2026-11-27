## P2-508: the worst-case frame load (bench('worst', opts) of docs/GAME_HOOKS.md; harness/verify/scripts/worst_case_frame.js).
## The scaling review's (harness/design/audits/2026-11-27_SCALING_REVIEW.md) full-density stand-ins on top of the street:
##   {on: true, at: [x, z], y, ring: {innerM 200, outerM 900, cellM 125, perCell 36}, cars: [[x, z, heading deg]...],
##    people: 300, aa: a game/render/anti_alias.gd mode (off, fxaa, smaa, msaa2, taa, metalfx@s, fsr2@s, fsr1@s)}
##   ring    (P2-012: the world's real far rings when it has them, game/world/systems/far_ring.gd) or
##           a stand-in far ring: one merged mesh of building shells (boxes 8 to 40 m tall) per cell whose centre is
##           innerM to outerM from `at`, the cost P2-012's merged shells would add (a plain material: a cost stand-in, not
##           the look). `y` the ground height to stand them on (the shells sink 6 m into it)
##   cars    one V2 physics car (vehicle.gd, not the player) at each point, driving slow circles (throttle 0.35, full lock)
##   people  the people zone's counts scaled so the awake zone asks for this many (the crowd's own cap is 300); the
##           zone sleeps and wakes again with them. The original counts come back with {on: false}
##   aa      anti-aliasing on the root viewport (TAA by default: the review's measured 1.23 ms)
##   keep: true adds to the stand-ins already on (one part a call); aa is set only when given.
##   {on: false} takes every stand-in out and puts the counts and the AA back; {} answers what is on.
## Traffic at 60 is the scenario's traffic('start', {count: 60, at}) ring (game/ai/traffic.gd), not this file.
extends Node

const Vehicle := preload("res://vehicles/vehicle.gd")
const AntiAlias := preload("res://render/anti_alias.gd")

var _ring: Node3D = null
var _cars: Array[Node] = []
var _people_data := {}
var _aa := {}
var _info := {}


func apply(o: Dictionary) -> Dictionary:
	if o.has("on") and not bool(o.on):
		var was := _info.duplicate()
		_clear()
		return {"ok": true, "result": {"on": false, "was": was}}
	if not o.has("on"):
		return {"ok": true, "result": _info}
	# keep: add these stand-ins to the ones already on (the scenario puts them on one at a time, so a stall names its part)
	if not bool(o.get("keep", false)):
		_clear()
	if not (o.get("at") is Array) or (o.at as Array).size() < 2:
		return {"ok": false, "error": "bench(worst): at must be [x, z]"}
	var at := Vector2(float(o.at[0]), float(o.at[1]))
	var y := float(o.get("y", 0.0))
	if _info.is_empty():
		_info = {"on": true, "at": [at.x, at.y]}
	if o.get("ring") is Dictionary:
		_info["ring"] = _build_ring(at, y, o.ring)
	if o.get("cars") is Array:
		_info["cars"] = _spawn_cars(o.cars)
	if o.has("people"):
		_info["people"] = _scale_people(int(o.people))
	if o.has("aa"):
		_info["aa"] = _set_aa(str(o.aa))
	return {"ok": true, "result": _info}


## Cells of cellM whose centre lies innerM to outerM from `at`; one MeshInstance3D a cell (one draw a cell, as a merged
## far shell would be), perCell boxes, seeded by the cell so every run builds the same ring.
func _build_ring(at: Vector2, y: float, r: Dictionary) -> Dictionary:
	# (P2-012) the real far rings replace the stand-in once the world has them: they are drawn in the base window too,
	# so the worst window carries their cost without a second ring (`standIn: true` builds the boxes anyway)
	var city := get_tree().get_first_node_in_group("world_stream")
	var real: Node = city.get_node_or_null("FarRing") if city != null else null
	if real != null and not bool(r.get("standIn", false)):
		var fi: Dictionary = real.call("info")
		return {"real": true, "cells": int(fi.shells.held) + int(fi.sky.cells), "shells": fi.shells, "sky": fi.sky, "edgeM": fi.edgeM}
	var inner := float(r.get("innerM", 200.0))
	var outer := float(r.get("outerM", 900.0))
	var cell := float(r.get("cellM", 125.0))
	var per := int(r.get("perCell", 36))
	_ring = Node3D.new()
	_ring.name = "WorstFarRing"
	get_tree().current_scene.add_child(_ring)
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color(0.62, 0.55, 0.47)
	mat.roughness = 0.95
	var n := int(ceil(outer / cell))
	var cells := 0
	var tris := 0
	for i in range(-n, n + 1):
		for j in range(-n, n + 1):
			var c := Vector2((i + 0.5) * cell, (j + 0.5) * cell)
			var d := c.length()
			if d < inner or d > outer:
				continue
			var rng := RandomNumberGenerator.new()
			rng.seed = hash(Vector2i(i, j))
			var st := SurfaceTool.new()
			st.begin(Mesh.PRIMITIVE_TRIANGLES)
			for k in per:
				var w := rng.randf_range(8.0, 22.0)
				var dd := rng.randf_range(8.0, 22.0)
				var h := rng.randf_range(8.0, 40.0)
				var p := Vector3(rng.randf_range(-0.5, 0.5) * (cell - w), -6.0 + h * 0.5 + 3.0, rng.randf_range(-0.5, 0.5) * (cell - dd))
				_box(st, p, Vector3(w, h + 6.0, dd))
			st.generate_normals()
			var mi := MeshInstance3D.new()
			mi.mesh = st.commit()
			mi.material_override = mat
			mi.position = Vector3(at.x + c.x, y, at.y + c.y)
			_ring.add_child(mi)
			cells += 1
			tris += per * 10
	return {"cells": cells, "boxes": cells * per, "triangles": tris, "innerM": inner, "outerM": outer, "cellM": cell}


## A box without its bottom face (10 triangles), faces wound for Godot's front face.
static func _box(st: SurfaceTool, c: Vector3, s: Vector3) -> void:
	var h := s * 0.5
	var v := [Vector3(-h.x, -h.y, -h.z), Vector3(h.x, -h.y, -h.z), Vector3(h.x, -h.y, h.z), Vector3(-h.x, -h.y, h.z),
		Vector3(-h.x, h.y, -h.z), Vector3(h.x, h.y, -h.z), Vector3(h.x, h.y, h.z), Vector3(-h.x, h.y, h.z)]
	var quads := [[4, 7, 6, 5], [3, 2, 6, 7], [1, 0, 4, 5], [0, 3, 7, 4], [2, 1, 5, 6]]
	for q: Array in quads:
		for t: Array in [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]:
			for idx: int in t:
				st.add_vertex(c + (v[idx] as Vector3))


func _spawn_cars(pts: Array) -> Dictionary:
	var city := get_tree().get_first_node_in_group("world_stream")
	var placed := 0
	for i in pts.size():
		var p: Array = pts[i]
		var gy := 0.0
		if city != null:
			var g: Dictionary = city.ground_at(float(p[0]), float(p[1]), NAN, false, true)
			gy = float(g.get("y", 0.0)) if bool(g.get("hit", false)) else float(city.ground_at(float(p[0]), float(p[1])).get("y", 0.0))
		var c: RigidBody3D = Vehicle.new()
		c.is_player = false
		c.name = "WorstCar%d" % i
		c.position = Vector3(float(p[0]), gy + 0.6, float(p[1]))
		c.rotation.y = -deg_to_rad(float(p[2]) if p.size() > 2 else 0.0)
		get_tree().current_scene.add_child(c)
		c.controls(0.35, 0.0, 1.0)
		_cars.append(c)
		placed += 1
	return {"placed": placed}


func _scale_people(target: int) -> Dictionary:
	var city := get_tree().get_first_node_in_group("world_stream")
	var people: Node = city.get_node_or_null("People") if city != null else null
	if people == null or not (people.data is Dictionary) or not people.data.has("zones"):
		return {"error": "no people node or zones"}
	_people_data = {"node": people, "zones": (people.data.zones as Dictionary).duplicate(true)}
	var out := {}
	for zid: String in people.data.zones:
		var z: Dictionary = people.data.zones[zid]
		var base := 0
		for key in ["paths", "stands"]:
			for p: Dictionary in z.get(key, []):
				base += int(p.get("n", 0))
		if base <= 0:
			continue
		var f := float(target) / float(base)
		var total := 0
		for key in ["paths", "stands"]:
			for p: Dictionary in z.get(key, []):
				p["n"] = int(ceil(float(p.get("n", 0)) * f))
				total += int(p.n)
		out[zid] = {"base": base, "asked": total, "factor": snappedf(f, 0.01)}
	if people.awake or str(people.state) != "asleep":
		people._sleep()
	return out


## Any anti_alias.gd mode (P2-478: off, fxaa, smaa, msaa2, taa, metalfx@s, fsr2@s, fsr1@s); the first call keeps the
## look's own mode, put back by {on: false}.
func _set_aa(mode: String) -> String:
	var vp := get_viewport()
	if _aa.is_empty():
		_aa = {"mode": AntiAlias.current(vp)}
	return str(AntiAlias.apply(vp, mode).mode)


func _clear() -> void:
	if is_instance_valid(_ring):
		_ring.queue_free()
	_ring = null
	for c in _cars:
		if is_instance_valid(c):
			c.queue_free()
	_cars.clear()
	if not _people_data.is_empty() and is_instance_valid(_people_data.node):
		var people: Node = _people_data.node
		people.data["zones"] = _people_data.zones
		if people.awake or str(people.state) != "asleep":
			people._sleep()
	_people_data = {}
	if not _aa.is_empty():
		AntiAlias.apply(get_viewport(), str(_aa.mode))
	_aa = {}
	_info = {}


func _exit_tree() -> void:
	_clear()
