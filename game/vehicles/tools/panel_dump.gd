## The panel cutter's geometry for the body audit (P2-332, tools/vehicles/audit.mjs --panels): builds a body's panelled
## parts (game/vehicles/platform/body/panels.gd) at every level, runs the panel checks (game/vehicles/platform/body/
## panel_check.gd: gaps, rolled borders, flanges, CUSTOM0) and the coplanar check of game/world/props/prop_finish.gd
## `faults` on each level's merged mesh, and writes one JSON file: per level the merged vertices, triangles and
## off-skin flags (feature strips, borders, flares), the triangles per part, and the check report.
##   godot --headless --path game -s res://vehicles/tools/panel_dump.gd -- <body id> <out.json>
extends SceneTree

const Panels := preload("res://vehicles/platform/body/panels.gd")
const Check := preload("res://vehicles/platform/body/panel_check.gd")
const PropFinish := preload("res://world/props/prop_finish.gd")
const BodyPack := preload("res://vehicles/platform/body_pack.gd")


func _initialize() -> void:
	var args := OS.get_cmdline_user_args()
	if args.size() < 2:
		print("panel_dump: usage -- <body id> <out.json>")
		quit(2)
		return
	var id := args[0]
	var body: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://data/vehicles/platform/bodies/%s.json" % id))
	var t0 := Time.get_ticks_usec()
	var r := Panels.build(body, {})
	var ms := (Time.get_ticks_usec() - t0) / 1000.0
	var out := {"id": id, "ok": r.ok, "errors": r.errors, "buildMs": ms, "levels": [], "parts": {}}
	if not r.ok:
		print("panel_dump: %s errors %s" % [id, r.errors])
	var nl := Panels.LEVELS.size()
	for li in nl:
		var flat := PackedFloat32Array()
		var idx := PackedInt32Array()
		var strip := PackedByteArray()
		var cls := PackedByteArray()
		var tpart := PackedInt32Array()
		var per := {}
		var skin_tris := 0
		for pid: String in r.order:
			var levels: Array = r.parts[pid].levels
			if li >= levels.size():
				continue
			var a: Dictionary = levels[li]
			var base := flat.size() / 3
			for p: Vector3 in a.verts:
				flat.append_array([p.x, p.y, p.z])
			for i: int in a.idx:
				idx.append(base + i)
			strip.append_array(a.strip)
			for u: Vector2 in a.uv2s:
				cls.append(int(u.x))
			var nt := (a.idx as PackedInt32Array).size() / 3
			for q in nt:
				tpart.append(int(r.parts[pid].idx))
			per[pid] = nt
			if not pid.begins_with("arch_liner"):
				skin_tris += nt
		var faults := []
		if OS.get_environment("PANEL_NO_FAULTS") != "1":
			faults = PropFinish.faults(_mesh(flat, idx), PackedStringArray(), PropFinish.GAP, 20)
		out.levels.append({"name": Panels.LEVELS[li].name, "verts": Array(flat), "idx": Array(idx), "strip": Array(strip), "cls": Array(cls), "tpart": Array(tpart), "tris": idx.size() / 3,
			"skinTris": skin_tris, "parts": per, "faults": faults.size(), "faultSample": faults.slice(0, 5)})
		print("panel_dump: level %s %d triangles (skin and glass %d), faults %d" % [Panels.LEVELS[li].name, idx.size() / 3, skin_tris, faults.size()])
	out["check"] = Check.report(r)
	out["grids"] = r.grids
	print("panel_dump: grids %s" % [r.grids])
	for pid: String in r.order:
		var l0: Dictionary = r.parts[pid].levels[0]
		out.parts[pid] = {"idx": r.parts[pid].idx, "tris": (l0.idx as PackedInt32Array).size() / 3, "loose": BodyPack.loose_edges(l0), "mount": str(r.parts[pid].mount)}
	var f := FileAccess.open(args[1], FileAccess.WRITE)
	f.store_string(JSON.stringify(out))
	f.close()
	print("panel_dump: %s built in %.1f ms -> %s" % [id, ms, args[1]])
	quit(0)


## The merged mesh turned so its length runs along x (prop_finish sorts faces by x).
func _mesh(flat: PackedFloat32Array, idx: PackedInt32Array) -> ArrayMesh:
	var w := PackedVector3Array()
	for i in flat.size() / 3:
		w.append(Vector3(flat[i * 3 + 2], flat[i * 3 + 1], -flat[i * 3]))
	var arr := []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = w
	arr[Mesh.ARRAY_INDEX] = idx
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	return m
