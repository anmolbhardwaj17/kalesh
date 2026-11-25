## The loft's geometry for the body audit (P2-331, tools/vehicles/audit.mjs): builds a body's levels
## (game/vehicles/platform/body/loft.gd), times the build and the cached second call, finds the coplanar faults of
## every level (game/world/props/prop_finish.gd `faults`), and writes one JSON file: per level its vertices, triangles
## and feature strip flags; the reference outlines from the profile alone (side: the top and bottom lines; top and
## front: the dense section curves every SECTION_DZ metres, never the resampled grid; front is the surface they make,
## joined in strips, and the two end faces).
##   godot --headless --path game -s res://vehicles/tools/loft_dump.gd -- <body id> <out.json>
extends SceneTree

const Loft := preload("res://vehicles/platform/body/loft.gd")
const Curve2 := preload("res://vehicles/platform/body/loft_curve.gd")
const PropFinish := preload("res://world/props/prop_finish.gd")

const SECTION_DZ := 0.01
const FRONT_N := 160


func _initialize() -> void:
	var args := OS.get_cmdline_user_args()
	if args.size() < 2:
		print("loft_dump: usage -- <body id> <out.json>")
		quit(2)
		return
	var id := args[0]
	var t0 := Time.get_ticks_usec()
	var r := Loft.load_id(id)
	var first_ms := (Time.get_ticks_usec() - t0) / 1000.0
	var t1 := Time.get_ticks_usec()
	var again := Loft.load_id(id)
	var cached_ms := (Time.get_ticks_usec() - t1) / 1000.0
	if not r.ok:
		print("loft_dump: %s does not build: %s" % [id, r.errors])
		FileAccess.open(args[1], FileAccess.WRITE).store_string(JSON.stringify({"id": id, "ok": false, "errors": r.errors}))
		quit(1)
		return
	var out := {"id": id, "ok": true, "buildMs": r.ms, "firstCallMs": first_ms, "cachedCallMs": cached_ms, "cachedSame": is_same(r, again), "levels": []}
	for k in (r.levels as Array).size():
		var a: Dictionary = r.levels[k]
		var flat := PackedFloat32Array()
		for p: Vector3 in a.verts:
			flat.append_array([p.x, p.y, p.z])
		var nflat := PackedFloat32Array()
		for n: Vector3 in a.norms:
			nflat.append_array([n.x, n.y, n.z])
		var mesh := Loft.mesh(a, null)
		var tf := Time.get_ticks_msec()
		var faults := [] if OS.get_environment("LOFT_NO_FAULTS") == "1" else PropFinish.faults(_rotated(mesh), PackedStringArray(), PropFinish.GAP, 20)
		print("loft_dump: level %d faults %d in %d ms" % [k, faults.size(), Time.get_ticks_msec() - tf])
		out.levels.append({"name": Loft.LEVELS[k].name, "ms": a.ms, "tris": a.tris, "stations": a.stations, "points": a.points,
			"verts": Array(flat), "norms": Array(nflat), "idx": Array(a.idx), "strip": Array(a.strip), "faults": faults.size(),
			"faultSample": faults.slice(0, 3).map(func(f: Dictionary) -> Dictionary: return {"areaCm2": f.get("area_cm2"), "at": str(f.get("at"))})})
	out["reference"] = _reference(r.prof)
	var f := FileAccess.open(args[1], FileAccess.WRITE)
	f.store_string(JSON.stringify(out))
	f.close()
	print("loft_dump: %s %d levels, build %.1f ms (first call %.1f ms, cached call %.3f ms) -> %s" % [id, out.levels.size(), r.ms, first_ms, cached_ms, args[1]])
	quit(0)


## The mesh turned so its length runs along x (prop_finish sorts faces by x: a long body scans fewer pairs).
func _rotated(mesh: ArrayMesh) -> ArrayMesh:
	var a := mesh.surface_get_arrays(0)
	var v: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
	var w := PackedVector3Array()
	for p: Vector3 in v:
		w.append(Vector3(p.z, p.y, -p.x))
	var arr := []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = w
	arr[Mesh.ARRAY_INDEX] = a[Mesh.ARRAY_INDEX]
	var out := ArrayMesh.new()
	out.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	return out


## The reference outlines: side [z, y] polygon; top half widths [z, hw]; front: the half section curves [x, y].
func _reference(prof: Dictionary) -> Dictionary:
	var L: Dictionary = prof.lines
	var side := []
	for q: Vector2 in (L.top as Dictionary).p:
		side.append([q.x, q.y])
	var bp: PackedVector2Array = (L.bottom as Dictionary).p
	for k in range(bp.size() - 1, -1, -1):
		side.append([bp[k].x, bp[k].y])
	var zs := PackedFloat32Array()
	var zf: float = prof.zf
	var zr: float = prof.zr
	var n := ceili((zr - zf) / SECTION_DZ)
	for i in n + 1:
		zs.append(lerpf(zf, zr, float(i) / n))
	var vals := {}
	for k: String in L:
		vals[k] = Curve2.values_at(L[k], zs)
	var top := []
	var front := []
	for j in zs.size():
		var c := Loft.section_curve(prof, vals, j, zs[j])
		var wmax := 0.0
		for q: Vector2 in c.p:
			wmax = maxf(wmax, q.x)
		top.append([zs[j], wmax])
		# the section resampled by arc length (FRONT_N points: the same count at every station, so strips join them)
		var s: PackedFloat32Array = c.s
		var pts := []
		var hint := 0
		for i in FRONT_N:
			var r := Curve2.at_arc(c, s[s.size() - 1] * i / (FRONT_N - 1), hint)
			hint = r[2]
			pts.append([snappedf((r[0] as Vector2).x, 0.0001), snappedf((r[0] as Vector2).y, 0.0001)])
		front.append(pts)
	return {"side": side, "top": top, "front": front, "zf": zf, "zr": zr}
