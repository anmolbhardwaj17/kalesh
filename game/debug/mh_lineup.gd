## The MakeHuman body lineup (P2-700) behind the debug hook people('lineup', opts) of docs/GAME_HOOKS.md: the owner's
## raw MakeHuman bodies (the FBX of assets_inbox/characters_raw/makehuman_2026-11-28, gitignored; read at run time with
## Godot's own FBX import, FBXDocument) standing in a row on flat ground, each beside two 2 m poles (one to its east for
## the front view, one north of it for the side view; 10 cm bands, ticks every 5 cm) with a thin red bar from each pole
## to the body's middle at the manifest height (game/data/people/mh_bodies.json), so a shot reads the height off the
## pole and the bar sits on the head when Godot's import matches the manifest. Plain grey body material only (no pack
## skin). Bodies face +Z (south): a front camera stands south of a body. `count` above the number of bodies repeats
## them in more rows (a cost probe). Nothing here moves the player.
##   opts: {at: [x, y, z], bodies: [ids], spacing (1.8), count, dir (the delivery folder), clear}; {solo: id, view}
##   shows one body and the pole of one view (front, side), {solo: ""} the whole row again.
extends Node3D

const REL_DIR := "assets_inbox/characters_raw/makehuman_2026-11-28"
const TABLE := "res://data/people/mh_bodies.json"
const POLE_H := 2.0
const POLE_W := 0.04
## The front pole stands this far east of the body's middle (clear of the A-pose hands at about 0.56 m).
const POLE_EAST := 0.75
## The side pole stands this far north of the body's middle (behind the body seen from the front).
const POLE_NORTH := 0.45

var error := ""
var _sources := {}
var _pole_mat: StandardMaterial3D = null


## The delivery folder: this checkout's, or (from a git worktree such as the verifier's snapshot) the main checkout's.
static func delivery_dir() -> String:
	var game := ProjectSettings.globalize_path("res://").trim_suffix("/")
	var repo := game.get_base_dir()
	var own := repo.path_join(REL_DIR)
	if DirAccess.dir_exists_absolute(own):
		return own
	var git := repo.path_join(".git")
	if FileAccess.file_exists(git):
		var line := FileAccess.get_file_as_string(git).strip_edges()
		var at := line.find("/.git/")
		if line.begins_with("gitdir:") and at > 0:
			var main := line.substr(7, at - 7).strip_edges()
			if DirAccess.dir_exists_absolute(main.path_join(REL_DIR)):
				return main.path_join(REL_DIR)
	return own


## The source nodes are never in the tree: free them with the row (else their meshes leak at exit).
func _notification(what: int) -> void:
	if what == NOTIFICATION_PREDELETE:
		for n: Node in _sources.values():
			if is_instance_valid(n):
				n.free()
		_sources.clear()


static func table() -> Dictionary:
	var t: Variant = JSON.parse_string(FileAccess.get_file_as_string(TABLE))
	return t if t is Dictionary else {}


func build(o: Dictionary) -> Dictionary:
	var t0 := Time.get_ticks_msec()
	var t := table()
	if t.is_empty():
		error = "no %s (run node tools/characters/mh_intake.mjs)" % TABLE
		return {"error": error}
	var rows := {}
	for b: Dictionary in t.bodies:
		rows[str(b.id)] = b
	var ids: Array = o.get("bodies", [])
	if ids.is_empty():
		ids = rows.keys()
	var dir := str(o.get("dir", "")) if str(o.get("dir", "")) != "" else delivery_dir()
	var at := Vector3.ZERO
	var v: Variant = o.get("at")
	if v is Array and (v as Array).size() == 3:
		at = Vector3(float(v[0]), float(v[1]), float(v[2]))
	var spacing := float(o.get("spacing", 1.8))
	var count := maxi(int(o.get("count", ids.size())), 1)
	var grey := StandardMaterial3D.new()
	grey.albedo_color = Color(0.5, 0.5, 0.52)
	grey.roughness = 0.8
	_pole_mat = StandardMaterial3D.new()
	_pole_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	_pole_mat.vertex_color_use_as_albedo = true
	_pole_mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	var out := []
	var tris := 0
	for i in count:
		var id := str(ids[i % ids.size()])
		if not rows.has(id):
			error = "lineup: no body %s in %s" % [id, TABLE]
			return {"error": error}
		var src := _source(dir, str(rows[id].file))
		if src == null:
			return {"error": error}
		var body := src.duplicate() as Node3D
		body.name = "mh_%s_%d" % [id, i]
		var col := i % ids.size()
		var row := i / ids.size()
		var pos := at + Vector3(float(col) * spacing, 0.0, -float(row) * spacing * 1.5)
		add_child(body)
		body.global_position = pos
		body.set_meta("lineup_id", id)
		var m := _measure(body, grey)
		tris += int(m.triangles)
		var want := float(rows[id].manifestHeightM)
		if row == 0:
			_pole(id, "front", pos + Vector3(POLE_EAST, 0, 0), pos + Vector3(-0.12, 0, 0), want)
			_pole(id, "side", pos + Vector3(0, 0, -POLE_NORTH), pos + Vector3(0, 0, 0.12), want)
		out.append({"id": id, "pos": [pos.x, pos.y, pos.z], "poleFront": [pos.x + POLE_EAST, pos.y, pos.z], "poleSide": [pos.x, pos.y, pos.z - POLE_NORTH],
			"heightM": snappedf(float(m.top) - pos.y, 0.0001), "feetY": snappedf(float(m.bottom) - pos.y, 0.0001), "manifestHeightM": want,
			"bones": m.bones, "boneNames": m.boneNames if i == 0 else [], "surfaces": m.surfaces, "triangles": m.triangles, "frontZ": m.frontZ, "shapeKeys": m.shapeKeys})
	return {"bodies": out, "count": count, "triangles": tris, "loadMs": Time.get_ticks_msec() - t0, "dir": dir}


## Shows one body with only the pole of one view (`view` front or side), or everything again (`id` ""). A view switch
## for the per-body shots, so the rest of the row stands out of frame; nothing moves.
func solo(id: String, view: String) -> Dictionary:
	var shown := 0
	for c: Node in get_children():
		var n := c as Node3D
		if n == null:
			continue
		var cid := str(n.get_meta("lineup_id", ""))
		var cview := str(n.get_meta("lineup_view", ""))
		n.visible = id == "" or (cid == id and (cview == "" or cview == view))
		shown += 1 if n.visible else 0
	return {"solo": id, "view": view, "shown": shown}


## One FBX read once with Godot's FBX import and kept as a hidden source node.
func _source(dir: String, file: String) -> Node3D:
	if _sources.has(file):
		return _sources[file]
	var path := dir.path_join(file)
	if not FileAccess.file_exists(path):
		error = "lineup: no %s (the delivery is gitignored and lives in the main checkout)" % path
		return null
	var doc := FBXDocument.new()
	var state := FBXState.new()
	var err := doc.append_from_file(path, state)
	if err != OK:
		error = "lineup: FBXDocument could not read %s (error %d)" % [path, err]
		return null
	var n := doc.generate_scene(state) as Node3D
	if n == null:
		error = "lineup: FBXDocument made no scene of %s" % path
		return null
	_sources[file] = n
	return n


## Grey material on every mesh; the world box of the drawn vertices, bone and surface counts, and which way the toes point.
func _measure(body: Node3D, grey: Material) -> Dictionary:
	var top := -INF
	var bottom := INF
	var tris := 0
	var surfaces := 0
	var keys := 0
	for mi: MeshInstance3D in body.find_children("*", "MeshInstance3D", true, false):
		mi.material_override = grey
		var mesh := mi.mesh
		if mesh == null:
			continue
		keys = maxi(keys, (mesh as ArrayMesh).get_blend_shape_count() if mesh is ArrayMesh else 0)
		var xf := mi.global_transform
		for s in mesh.get_surface_count():
			surfaces += 1
			var arr := mesh.surface_get_arrays(s)
			var verts: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
			var idx: PackedInt32Array = arr[Mesh.ARRAY_INDEX]
			tris += idx.size() / 3 if idx.size() > 0 else verts.size() / 3
			for p in verts:
				var w := xf * p
				top = maxf(top, w.y)
				bottom = minf(bottom, w.y)
	var bones := 0
	var names := []
	var front := 0.0
	var skels := body.find_children("*", "Skeleton3D", true, false)
	if not skels.is_empty():
		var sk := skels[0] as Skeleton3D
		bones = sk.get_bone_count()
		for b in bones:
			names.append(sk.get_bone_name(b))
		var foot := sk.find_bone("foot_l")
		var ball := sk.find_bone("ball_l")
		if foot >= 0 and ball >= 0:
			front = (sk.global_transform * sk.get_bone_global_rest(ball).origin).z - (sk.global_transform * sk.get_bone_global_rest(foot).origin).z
	return {"top": top, "bottom": bottom, "triangles": tris, "surfaces": surfaces, "bones": bones, "boneNames": names, "frontZ": snappedf(front, 0.001), "shapeKeys": keys}


## A 2 m pole at `foot` (10 cm bands, a tick every 5 cm on the side toward `to`, the height in metres every 10 cm from
## 1 m on the far side) and a thin red bar from it to `to` at height `mark` with its number: one mesh (unshaded vertex
## colours) and labels under one node, tagged with the body and the view it is for.
func _pole(id: String, view: String, foot: Vector3, to: Vector3, mark: float) -> void:
	var root := Node3D.new()
	root.name = "pole_%s_%s" % [id, view]
	root.set_meta("lineup_id", id)
	root.set_meta("lineup_view", view)
	add_child(root)
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var light := Color(0.92, 0.92, 0.9)
	var dark := Color(0.1, 0.1, 0.1)
	var red := Color(0.95, 0.08, 0.05)
	var dir := (to - foot)
	dir.y = 0.0
	dir = dir.normalized()
	for k in 20:
		_box(st, foot + Vector3(0, 0.05 + 0.1 * k, 0), Vector3(POLE_W, 0.1, POLE_W), light if k % 2 == 0 else dark)
	for k in 41:
		var len := 0.05 if k % 10 == 0 else (0.035 if k % 2 == 0 else 0.02)
		var c := foot + dir * (POLE_W * 0.5 + len * 0.5) + Vector3(0, 0.05 * k, 0)
		_box(st, c, Vector3(absf(dir.x) * len + absf(dir.z) * 0.004 + 0.002, 0.004, absf(dir.z) * len + absf(dir.x) * 0.004 + 0.002), dark if k % 2 == 0 else red)
	var span := foot.distance_to(Vector3(to.x, foot.y, to.z))
	var mid := (foot + Vector3(to.x, foot.y, to.z)) * 0.5 + Vector3(0, mark, 0)
	_box(st, mid, Vector3(absf(dir.x) * span + 0.008, 0.008, absf(dir.z) * span + 0.008), red)
	var mi := MeshInstance3D.new()
	mi.mesh = st.commit()
	mi.material_override = _pole_mat
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	root.add_child(mi)
	# labels face the camera of their view: +Z (front, camera south) or -X (side, camera west)
	# (the far side of the pole is screen right in the front view, screen left in the side view)
	var yaw := 0.0 if view == "front" else -PI * 0.5
	var align := HORIZONTAL_ALIGNMENT_LEFT if view == "front" else HORIZONTAL_ALIGNMENT_RIGHT
	for k in range(10, 21):
		_label(root, foot - dir * 0.04 + Vector3(0, 0.1 * k, 0), "%.1f" % (0.1 * k), yaw, Color(0.05, 0.05, 0.05), align)
	_label(root, foot - dir * 0.04 + Vector3(0, mark + 0.03, 0), "%.3f" % mark, yaw, red, align)


func _label(parent: Node3D, at: Vector3, text: String, yaw: float, col: Color, align: HorizontalAlignment) -> void:
	var l := Label3D.new()
	l.text = text
	l.font_size = 40
	l.pixel_size = 0.0008
	l.modulate = col
	l.outline_size = 0
	l.horizontal_alignment = align
	l.rotation = Vector3(0, yaw, 0)
	parent.add_child(l)
	l.global_position = at


## An axis aligned box centred at `c` (outward faces, flat colour).
static func _box(st: SurfaceTool, c: Vector3, size: Vector3, col: Color) -> void:
	var h := size * 0.5
	var faces := [[Vector3.RIGHT, Vector3.UP, Vector3.BACK], [Vector3.LEFT, Vector3.UP, Vector3.FORWARD], [Vector3.UP, Vector3.BACK, Vector3.RIGHT],
		[Vector3.DOWN, Vector3.FORWARD, Vector3.RIGHT], [Vector3.BACK, Vector3.UP, Vector3.LEFT], [Vector3.FORWARD, Vector3.UP, Vector3.RIGHT]]
	st.set_color(col)
	for f: Array in faces:
		var n: Vector3 = f[0]
		var u: Vector3 = f[1]
		var r: Vector3 = f[2]
		var o := c + n * h
		var du := u * h
		var dr := r * h
		var q := [o - du - dr, o - du + dr, o + du + dr, o + du - dr]
		st.set_normal(n)
		for k: int in [0, 2, 1, 0, 3, 2]:
			st.add_vertex(q[k])
