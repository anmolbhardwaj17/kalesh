## Aviation obstruction lamps (P2-442, owner walks 2026-11-26 and 2026-11-28): one or two red lamps on the roof of each
## building that stands out (60 m or more and the tallest within 500 m; game/data/beacons.json, tools/beacons/build.ts
## from the baked shells; owner 2026-11-28: "we should have a limit ... what i see is too much"), on
## each shikhara tip of the Lal Mandir (from its record, the recipe's own spire spots) and on the Signature Bridge pylon
## tip. What shows of such a lamp at night is a point of light, so it is drawn as the road stud glints are (P2-640,
## P2-652, road_stud_glint.gd): one MultiMesh of round camera-facing quads on a stock unshaded material (one draw call,
## no custom shader), each sized on the CPU to a few pixels at its distance, at the lens red with its brightest channel
## capped (Glint.tint) so red stays red. Medium intensity type B (ICAO Annex 14 6.2): red, flashing about 30 a minute
## (1 s on, 1 s off), every lamp of a site in step, sites out of step with each other; a share of the building sites
## burn steady (low intensity type B, as many Delhi towers do). Off by day: the lamps come in with the look's night.
extends Node3D

const Glint := preload("res://render/road_stud_glint.gd")
const JainTemple := preload("res://world/landmarks/recipes/jain_temple.gd")
const SITES := "res://data/beacons.json"
## the reach of the lamps (m, flat) and the margin a site's middle may lie past it (its lamps within the roof)
const REACH_M := 3200.0
const SITE_PAD_M := 120.0
const STEP := 2
## the size: at least MIN_M metres (the lens and its glare up close), else MIN_PX pixels, up to MAX_PX
const MIN_M := 0.35
const MIN_PX := 4.5
const MAX_PX := 6.0
## far off a lamp shrinks to FAR_PX pixels by FAR_PX_M, and a site shows every second lamp past THIN_M and every fourth
## past THIN2_M (a city of towers 2 km off read as a band of red blobs along the horizon with every lamp at full size)
const FAR_PX := 3.0
const FAR_PX_M := 1500.0
const THIN_M := 900.0
const THIN2_M := 1800.0
## the flash: BLINK_HZ cycles a second, on for BLINK_ON of each
const BLINK_HZ := 0.5
const BLINK_ON := 0.5
## the lens red (linear), the strength of a lamp near and at REACH_M (the night haze takes most of it: owner 2026-11-28,
## the horizon must not read as a red line), the night share where
## the lamps come on and where they are full
const RED := Color(1.0, 0.035, 0.02)
const FAR_KEEP := 0.3
const NIGHT_ON := 0.12
const NIGHT_FULL := 0.45
## a shikhara's tip over its plinth (Parts.shikhara: the kalash's top at 1.004 of h) and the lamp over the tip (m)
const SPIRE_TIP := 1.004
const SPIRE_LAMP_M := 0.12

var mm: MultiMesh
var inst: MultiMeshInstance3D
## per site [cx, cz, kind index, steady (0, 1), phase, first lamp, lamp count] (SITE floats)
const SITE := 7
var sites := PackedFloat32Array()
var lamps := PackedVector3Array()
var kinds: Array[String] = []
## sites and lamps by kind (the report)
var counts := {}
var night := 0.0
## -1 the clock, 0 every lamp off, 1 every lamp on (city('beacons', {force}))
var force := -1
var lit := 0
var file_hash := ""
var step_us := 0
var step_us_max := 0
var _frame := 0
var _buf := PackedFloat32Array()


func _ready() -> void:
	name = "Beacons"
	var mat := StandardMaterial3D.new()
	mat.resource_name = "beacon_lamp"
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.blend_mode = BaseMaterial3D.BLEND_MODE_MIX
	mat.vertex_color_use_as_albedo = true
	mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	mat.albedo_texture = Glint._dot()
	mat.disable_receive_shadows = true
	# the lamp is seen through the haze from far (its own fall-off, FAR_KEEP): the fog would grey it to nothing
	mat.disable_fog = true
	var q := QuadMesh.new()
	q.size = Vector2(1.0, 1.0)
	mm = MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = true
	mm.mesh = q
	inst = MultiMeshInstance3D.new()
	inst.name = "BeaconQuads"
	inst.multimesh = mm
	inst.material_override = mat
	inst.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	inst.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
	add_child(inst)


## A beacon node under `parent` with its sites (world_stream.gd setup).
static func attach(parent: Node, landmark_list: Array, skyline: Array, composite_hash := "") -> Node3D:
	var b: Node3D = load("res://render/beacons.gd").new()
	parent.add_child(b)
	b.call("setup", landmark_list, skyline, composite_hash)
	return b


## The sites of the city: the buildings from the beacon file, the temple spires from the landmark records, the
## Signature Bridge pylon from the infra skyline list.
func setup(landmark_list: Array, skyline: Array, composite_hash := "") -> void:
	var f := FileAccess.open(SITES, FileAccess.READ)
	if f != null:
		var parsed: Variant = JSON.parse_string(f.get_as_text())
		if parsed is Dictionary:
			file_hash = str((parsed as Dictionary).get("compositeHash", ""))
			if composite_hash != "" and file_hash != composite_hash:
				push_warning("beacons: %s was made from composite %s, the city is %s (node tools/beacons/build.ts)" % [SITES, file_hash, composite_hash])
			for s: Dictionary in (parsed as Dictionary).get("sites", []):
				var ls := PackedVector3Array()
				for p: Array in s.lamps:
					ls.append(Vector3(float(p[0]), float(p[1]), float(p[2])))
				add_site(str(s.kind), ls, str(s.mode) == "steady", float(s.phase))
	for lm: Dictionary in landmark_list:
		if lm.get("kit") is Dictionary and str(lm.kit.get("recipe", "")) == "jain_temple":
			var tips := spire_tips(lm)
			if not tips.is_empty():
				add_site("spire", tips, false, fposmod(float(lm.pos[0]) * 0.013 + float(lm.pos[2]) * 0.007, 1.0))
	for k: Dictionary in skyline:
		if str(k.get("v", "")) == "BRI-Y2":
			# kit_elevated.gd signature_bridge: the spire's tip at (-136, 154, 0), placed as infra.gd skyline places it
			var pos: Array = k.pos
			var xf := Transform3D(Basis(Vector3.UP, PI * 0.5 - deg_to_rad(float(k.get("bearingDeg", 90.0)))), Vector3(float(pos[0]), float(pos[1]), float(pos[2])))
			add_site("pylon", PackedVector3Array([xf * Vector3(-136.0, 156.4, 0.0)]), false, 0.37)


func add_site(kind: String, at: PackedVector3Array, steady: bool, phase: float) -> void:
	if at.is_empty():
		return
	var ki := kinds.find(kind)
	if ki < 0:
		kinds.append(kind)
		ki = kinds.size() - 1
	var c := Vector3.ZERO
	for p in at:
		c += p
	c /= float(at.size())
	sites.append_array([c.x, c.z, ki, 1.0 if steady else 0.0, phase, lamps.size(), at.size()])
	lamps.append_array(at)
	var row: Dictionary = counts.get(kind, {"sites": 0, "lamps": 0, "steady": 0})
	row.sites += 1
	row.lamps += at.size()
	row.steady += 1 if steady else 0
	counts[kind] = row


## The lamp over each shikhara's kalash of a Lal Mandir record (world metres): the recipe's own spots (jain_temple.gd
## build: the footprint ring, its sides, the entrance side nearest a street, _spire_spots), its frame at the record's pos.
static func spire_tips(lm: Dictionary) -> PackedVector3Array:
	var out := PackedVector3Array()
	var kit: Dictionary = lm.kit
	var ring: PackedVector2Array = JainTemple._ring(kit)
	if ring.size() < 3:
		return out
	var sides: Array = JainTemple._sides(kit, ring)
	var entry := -1
	for k in sides.size():
		var sm := float(sides[k].street)
		if sm >= 0.0 and sm <= JainTemple.STREET_M and (entry < 0 or sm < float(sides[entry].street)):
			entry = k
	var o := Vector3(float(lm.pos[0]), float(lm.pos[1]), float(lm.pos[2]))
	for sp: Dictionary in JainTemple._spire_spots(ring, sides, entry):
		var at: Vector2 = sp.c
		out.append(o + Vector3(at.x, JainTemple.ROOF_Y + 1.4 + float(sp.h) * SPIRE_TIP + SPIRE_LAMP_M, at.y))
	return out


func _process(_delta: float) -> void:
	_frame += 1
	if _frame % STEP != 0:
		return
	var cam := get_viewport().get_camera_3d()
	if cam == null:
		return
	night = _night()
	if night <= NIGHT_ON and force != 1:
		if lit > 0:
			lit = 0
			mm.visible_instance_count = 0
		return
	var t0 := Time.get_ticks_usec()
	_step(cam, float(SimClock.t))
	step_us = Time.get_ticks_usec() - t0
	step_us_max = maxi(step_us_max, step_us)


## True when the site `i` is lit at time t (the clock or the override).
func is_on(i: int, t: float) -> bool:
	if force >= 0:
		return force == 1
	var o := i * SITE
	return sites[o + 3] > 0.5 or fposmod(t * BLINK_HZ + sites[o + 4], 1.0) < BLINK_ON


func _step(cam: Camera3D, t: float) -> void:
	var eye := cam.global_position
	var basis := cam.global_transform.basis
	var fwd := -basis.z
	var vh := maxf(get_viewport().get_visible_rect().size.y, 1.0)
	var px_k := 2.0 * tan(deg_to_rad(cam.fov) * 0.5) / vh
	var strength := smoothstep(NIGHT_ON, NIGHT_FULL, night) if force != 1 else 1.0
	var k := 0
	var n := sites.size() / SITE
	for i in n:
		var o := i * SITE
		if Vector2(sites[o] - eye.x, sites[o + 1] - eye.z).length() > REACH_M + SITE_PAD_M or not is_on(i, t):
			continue
		var first := int(sites[o + 5])
		var sd := Vector2(sites[o] - eye.x, sites[o + 1] - eye.z).length()
		var every := 4 if sd > THIN2_M else (2 if sd > THIN_M else 1)
		for j in range(first, first + int(sites[o + 6]), every):
			var p := lamps[j]
			var to := p - eye
			var d := to.length()
			if d > REACH_M or to.dot(fwd) < 0.0:
				continue
			var s := strength * lerpf(1.0, FAR_KEEP, clampf(d / REACH_M, 0.0, 1.0))
			var px := lerpf(lerpf(MIN_PX, MAX_PX, s), FAR_PX, clampf((d - 300.0) / (FAR_PX_M - 300.0), 0.0, 1.0))
			var size := maxf(MIN_M, px * px_k * d)
			# pulled toward the eye so the parapet or the finial it sits on never covers it
			var at := p + Vector3(0.0, size * 0.25, 0.0) - to / d * minf(size * 0.6, 8.0)
			if k * 16 + 16 > _buf.size():
				_buf.resize(maxi(_buf.size() * 2, 1024))
			var b := basis.scaled(Vector3(size, size, size))
			var q := k * 16
			_buf[q] = b.x.x
			_buf[q + 1] = b.y.x
			_buf[q + 2] = b.z.x
			_buf[q + 3] = at.x
			_buf[q + 4] = b.x.y
			_buf[q + 5] = b.y.y
			_buf[q + 6] = b.z.y
			_buf[q + 7] = at.y
			_buf[q + 8] = b.x.z
			_buf[q + 9] = b.y.z
			_buf[q + 10] = b.z.z
			_buf[q + 11] = at.z
			var tc := Glint.tint(RED, s * Glint.ALPHA_FULL)
			_buf[q + 12] = tc.r
			_buf[q + 13] = tc.g
			_buf[q + 14] = tc.b
			_buf[q + 15] = tc.a
			k += 1
	lit = k
	if mm.instance_count < k or mm.instance_count > k * 4 + 256:
		mm.instance_count = 0
		mm.instance_count = maxi(k, 64)
	if k == 0:
		mm.visible_instance_count = 0
		return
	var full := _buf.slice(0, k * 16)
	if mm.instance_count > k:
		full.resize(mm.instance_count * 16)
	mm.buffer = full
	mm.visible_instance_count = k
	inst.custom_aabb = AABB(eye - Vector3(REACH_M, 2000.0, REACH_M), Vector3(REACH_M * 2.0, 4000.0, REACH_M * 2.0))


## The look's night share (as road_stud_draw.gd reads it: the style runner's light), 0 with no style.
func _night() -> float:
	var ga := get_node_or_null("/root/GameArgs")
	if ga == null:
		return 0.0
	var sr: Variant = ga.get("_style_runner")
	if not (sr is Object) or (sr as Object).get("style") == null:
		return 0.0
	var l: Variant = (sr.style as Object).get("light")
	if l is Dictionary:
		return clampf(float((l as Dictionary).get("night", 0.0)), 0.0, 1.0)
	if l is Object:
		return clampf(float((l as Object).get("night")), 0.0, 1.0)
	return 0.0


## The report (state().world.beacons, city('beacons')): sites and lamps by kind, lit now, the night share, the cost.
func info() -> Dictionary:
	return {"kinds": counts, "lit": lit, "night": snappedf(night, 0.01), "force": force, "stepUs": step_us, "stepUsMax": step_us_max,
		"file": SITES, "compositeHash": file_hash}


## The sites within r of [x, z]: [kind, centre [x, y, z], steady, phase, lamps, on now].
func near(x: float, z: float, r: float) -> Array:
	var out := []
	var t := float(SimClock.t)
	for i in sites.size() / SITE:
		var o := i * SITE
		if Vector2(sites[o] - x, sites[o + 1] - z).length() > r:
			continue
		var first := int(sites[o + 5])
		var top := -INF
		for j in range(first, first + int(sites[o + 6])):
			top = maxf(top, lamps[j].y)
		out.append({"kind": kinds[int(sites[o + 2])], "c": [snappedf(sites[o], 0.1), snappedf(top, 0.1), snappedf(sites[o + 1], 0.1)],
			"steady": sites[o + 3] > 0.5, "phase": sites[o + 4], "lamps": int(sites[o + 6]), "on": is_on(i, t),
			"first": [snappedf(lamps[first].x, 0.1), snappedf(lamps[first].y, 0.1), snappedf(lamps[first].z, 0.1)]})
	return out


## The lamps drawn now as seen by `cam`: [screen x, screen y, metres, quad size m].
func listed(cam: Camera3D) -> Array:
	var out := []
	if cam == null:
		return out
	for i in mm.visible_instance_count:
		var xf := mm.get_instance_transform(i)
		if cam.is_position_behind(xf.origin):
			continue
		var sp := cam.unproject_position(xf.origin)
		out.append([snappedf(sp.x, 0.1), snappedf(sp.y, 0.1), snappedf(xf.origin.distance_to(cam.global_position), 0.1), snappedf(xf.basis.x.length(), 0.01)])
	return out
