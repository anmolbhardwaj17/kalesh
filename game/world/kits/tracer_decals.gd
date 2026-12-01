## The signs of use on the tracer front (P2-747; the placement system for every front is P2-754): cells of P2-753's
## wall decal atlas (game/assets/decals/wall/, atlas.json: each cell's uv and real size) as quads a layer step
## (layers.gd PAINT, 4 mm) in front of the face they lie on, each where its cause is: a leak under a window sill, rust and
## pipe runs from the chhajja ends, rain streaks from the parapet coping, the AC unit's drip, a crack and a peeled patch on the upper
## walls, handbills beside the doors at hand height. In the piece frame (front -Z, x to the viewer's left); the cell for
## a bay is picked by a hash of its place, so no two neighbours carry the same mark. One mesh and one material per front.
extends RefCounted

const LAYER := preload("res://world/kits/layers.gd")
const DIR := "res://assets/decals/wall/"
## the faces the marks lie on: the facade pieces' wall face, and the kit modules' wall skin (module_mesh.gd SKIN)
const PIECE_FACE := -0.2
const KIT_FACE := -0.05
## per piece kind: [cells to pick from, x, y (the cell's anchor), scale, face z]; anchor top hangs the cell from y,
## bottom stands it on y, centre centres it
const MARKS := {
	"facade_window_bay": [
		[["w_leak_sill_01", "w_leak_sill_02", "w_leak_sill_03"], 0.0, 0.79, 0.7, PIECE_FACE],
		[["w_leak_pipe_01", "w_rust_run_01", "w_rust_run_02"], 0.86, 2.52, 0.8, PIECE_FACE],
		[["w_crack_01", "w_crack_02"], -1.02, 1.75, 0.75, PIECE_FACE],
	],
	"facade_balcony_bay": [
		[["w_leak_ac_01"], -1.04, 1.43, 0.9, PIECE_FACE],
		[["w_damp_patch_01", "w_damp_patch_02"], 0.98, 1.7, 0.7, PIECE_FACE],
	],
	"facade_parapet": [
		[["w_rain_streak_02", "w_rain_streak_01"], 0.4, 0.84, 0.75, PIECE_FACE],
	],
	"gf_door": [
		[["w_handbill_01", "w_handbill_02", "w_handbill_03"], 0.98, 1.5, 1.0, KIT_FACE],
		[["w_paan_01", "w_paan_02"], -0.98, 0.12, 0.9, KIT_FACE],
		[["w_crack_02", "w_crack_01"], 0.95, 2.45, 0.7, KIT_FACE],
	],
}

## the stains' multiply (soot and damp grime, about the owner photo 03 streaks under sills on red distemper)
const STAIN := Color(0.32, 0.27, 0.24)
static var _mat: StandardMaterial3D = null
static var _cells := {}


static func _atlas() -> Dictionary:
	if not _cells.is_empty():
		return _cells
	var f := FileAccess.open(DIR + "atlas.json", FileAccess.READ)
	if f == null:
		push_warning("tracer decals: no %satlas.json (P2-753)" % DIR)
		return {}
	var d: Dictionary = JSON.parse_string(f.get_as_text())
	for e: Dictionary in d.get("entries", []):
		_cells[str(e.id)] = e
	return _cells


static func material() -> StandardMaterial3D:
	if _mat != null:
		return _mat
	var m := StandardMaterial3D.new()
	m.albedo_texture = load(DIR + "albedo.webp")
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA_DEPTH_PRE_PASS
	m.normal_enabled = true
	m.normal_texture = load(DIR + "normal.webp")
	m.normal_scale = 0.6
	m.roughness_texture = load(DIR + "orm.webp")
	m.roughness_texture_channel = BaseMaterial3D.TEXTURE_CHANNEL_GREEN
	m.ao_enabled = true
	m.ao_texture = m.roughness_texture
	m.ao_texture_channel = BaseMaterial3D.TEXTURE_CHANNEL_RED
	m.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	_mat = m
	return m


## A stable pick in [0, n) from a place.
static func pick(p: Vector3, n: int, salt: int) -> int:
	var h := hash(Vector3i(roundi(p.x * 10.0), roundi(p.y * 10.0), roundi(p.z * 10.0))) ^ salt
	return absi(h) % maxi(n, 1)


## The quads (local to the front's holder) of every mark: [{cell, corners: [bl, br, tr, tl]}]. Pure but for the atlas.
static func quads(items: Array) -> Array:
	var cells := _atlas()
	var out := []
	for it: Dictionary in items:
		var marks: Array = MARKS.get(str(it.id), [])
		var xf: Transform3D = it.xf
		for k in marks.size():
			var mk: Array = marks[k]
			var ids: Array = mk[0]
			var cid := str(ids[pick(xf.origin, ids.size(), k * 7919)])
			if not cells.has(cid):
				continue
			var c: Dictionary = cells[cid]
			var w := float(c.size_m[0]) * float(mk[3])
			var h := float(c.size_m[1]) * float(mk[3])
			var x := float(mk[1])
			var y := float(mk[2])
			var anchor := str(c.get("anchor", "centre"))
			var y0 := y - h if anchor == "top" else (y if anchor == "bottom" else y - h * 0.5)
			# (each mark a layer step further out than the one before on the same bay, so overlaps never fight)
			var z := float(mk[4]) - LAYER.PAINT * float(k + 1)
			# the viewer's left is +X in the piece frame
			var bl := xf * Vector3(x + w * 0.5, y0, z)
			var br := xf * Vector3(x - w * 0.5, y0, z)
			var tr := xf * Vector3(x - w * 0.5, y0 + h, z)
			var tl := xf * Vector3(x + w * 0.5, y0 + h, z)
			out.append({"cell": cid, "uv": c.uv, "corners": [bl, br, tr, tl], "normal": (xf.basis * Vector3.FORWARD).normalized()})
	return out


## Main thread: one mesh of every mark of the front under `holder`.
static func place(holder: Node3D, items: Array) -> int:
	var qs := quads(items)
	if qs.is_empty():
		return 0
	# two layers: printed paper as printed, and the stains darkened to grime on the red paint (the atlas's leaks are
	# keyed from a pale wall and read as white icicles on red plaster at full value)
	var bills := []
	var stains := []
	for q: Dictionary in qs:
		(bills if str(q.cell).begins_with("w_handbill") else stains).append(q)
	_mesh(holder, bills, "TracerBills", material())
	_mesh(holder, stains, "TracerStains", stain_material())
	return qs.size()


static var _stain: StandardMaterial3D = null


static func stain_material() -> StandardMaterial3D:
	if _stain == null:
		_stain = material().duplicate() as StandardMaterial3D
		_stain.albedo_color = STAIN
	return _stain


static func _mesh(holder: Node3D, qs: Array, nm: String, mat: Material) -> void:
	if qs.is_empty():
		return
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for q: Dictionary in qs:
		var uv: Array = q.uv
		var c: Array = q.corners
		var n: Vector3 = q.normal
		var t := ((c[1] as Vector3) - (c[0] as Vector3)).normalized()
		var tuv := [Vector2(uv[0], uv[3]), Vector2(uv[2], uv[3]), Vector2(uv[2], uv[1]), Vector2(uv[0], uv[1])]
		for i: int in [0, 2, 1, 0, 3, 2]:
			st.set_normal(n)
			st.set_tangent(Plane(t, 1.0))
			st.set_uv(tuv[i])
			st.add_vertex(c[i])
	var mi := MeshInstance3D.new()
	mi.name = nm
	mi.mesh = st.commit()
	mi.material_override = mat
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mi.visibility_range_end = 120.0
	holder.add_child(mi)
