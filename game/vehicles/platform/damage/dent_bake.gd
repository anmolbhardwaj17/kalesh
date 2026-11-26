## The dent bake of one car (P2-336 round 2, harness/design/VEHICLE_PLATFORM.md section 11 "Dents"): each dent's effect
## is worked out once, when the field changes, never per frame. A small SubViewport (2D only, HDR: half floats) draws one
## quad with dent_bake.gdshader into the car's dent texture:
## - one texel a body vertex: its move (the field's sum times its dent weight, as dent_field.gd offset()). The body
##   meshes carry each vertex's slot in CUSTOM1 (slot + 1; 0 none): the merged body, its shadow level and a part apart
##   (assembler.gd part_node: the same slots as the part's vertices in the merged body). vehicle_p.gdshader's vertex
##   stage does one fetch.
## - one texel a cell of a grid over the car (CELL m): the four dents that reach it most. A pixel fetches its cell and
##   evaluates only those (the slope, the folds and the marks), and a pixel in an empty cell does nothing more.
## An undamaged car (dent_n 0) skips both; the viewport draws only when bake() asks (UPDATE_ONCE), in the frame the
## field changed, before the car's own pass.
## - setup(kit): slots the body meshes, writes the point texture (pack points in the Lean frame, dent weight) and the
##   normal texture (each vertex's normal turned out of the body: outward(); P2-465 round 2: the creases and the tent move
##   a vertex along it, and a flipped back copy of a panel moves with its front, never through it), and makes
##   the viewport under the vehicle. materials(): the uniforms the body materials take (dent_vtx, the grid).
## - bake(u): the field's uniforms (dent_field.gd uniforms()) into the bake and one draw.
## - check(field, step): reads the baked texture back and compares it with the field's CPU sum (the probe).
## No class_name: loaded by path.
extends RefCounted

const BAKE_SHADER := preload("res://vehicles/platform/damage/dent_bake.gdshader")
const BodyPack := preload("res://vehicles/platform/body_pack.gd")
## Texels a row of the dent texture.
const W := 2048
## The grid's cell (m) and its margin round the body's box.
const CELL := 0.12
const MARGIN := 0.08
const ENC := 0.24
const FORMAT := (Mesh.ARRAY_CUSTOM_RGBA8_UNORM << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT) | (Mesh.ARRAY_CUSTOM_R_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM1_SHIFT)

## The body pack (the kit's: no reference to the kit itself, which holds this bake, so neither outlives the car).
var pack: Dictionary
var n_slots := 0
var n_body := 0
## Part id -> the first slot (0-based) of its level 0 vertices in the merged body.
var part_base := {}
var viewport: SubViewport
var rect: ColorRect
var mat: ShaderMaterial
var pos_tex: ImageTexture
## Slot -> {point, weight} for the probe (the point texture's data), and the normals (out of the body, the normal texture's).
var _pts := PackedFloat32Array()
var _nrm := PackedFloat32Array()
var nrm_tex: ImageTexture
## The body box's centre (the Lean frame): outward() turns the normals away from it.
var centre := Vector3.ZERO
var grid_o := Vector3.ZERO
var grid_d := Vector3i.ONE
var bakes := 0
var setup_ms := 0
## The box of each part id's level 0 vertices in the dents' frame (P2-465, part_mask): min and max, and which ids have
## vertices of a dent weight over 0.
var _pmin := PackedVector3Array()
var _pmax := PackedVector3Array()
var _pdent := PackedByteArray()
## How far a part's box may be from a dent and still take it (m): a pixel's cell is listed up to a cell's half diagonal
## past a dent (dent_bake.gdshader), so the mask is never tighter than the cells.
const PART_MARGIN := 0.12
## A scraped dent reaches r (1 + SCRAPE_STRETCH scrape) along its scrape (dent_bake.gdshader and vehicle_p's dent_slope
## stretch it the same). P2-465: 1.5, was 3: a 0.7 m scrape dent reached 2.8 m each way, so one scrape shaded the whole
## side (and its parts all fetched); a scrape lays a row of dents as it slides, so the row stays one streak.
const SCRAPE_STRETCH := 1.5


## The bake of the assembled body of kit (assembler.gd), its viewport under host; null without a body mesh.
static func make(k: RefCounted, host: Node) -> RefCounted:
	var body: MeshInstance3D = k.get("body")
	if body == null or body.mesh == null:
		return null
	var b: RefCounted = (load("res://vehicles/platform/damage/dent_bake.gd") as GDScript).new()
	b.call("_setup", k, host)
	return b


func _setup(k: RefCounted, host: Node) -> void:
	var t0 := Time.get_ticks_msec()
	pack = k.get("pack")
	var at := 0
	for id: String in BodyPack.split(pack).body:
		part_base[id] = at
		at += ((pack.parts[id].levels[0] as Dictionary).verts as PackedVector3Array).size()
	var body: MeshInstance3D = k.get("body")
	var ba := body.mesh.surface_get_arrays(0)
	n_body = (ba[Mesh.ARRAY_VERTEX] as PackedVector3Array).size()
	if at != n_body:
		push_warning("dent bake: the merged body has %d vertices, its parts %d" % [n_body, at])
	var shadow := (k.get("lean") as Node3D).get_node_or_null("BodyShadow") as MeshInstance3D
	var sa: Array = shadow.mesh.surface_get_arrays(0) if shadow != null and shadow.mesh != null else []
	var n_sh := (sa[Mesh.ARRAY_VERTEX] as PackedVector3Array).size() if not sa.is_empty() else 0
	n_slots = n_body + n_sh
	centre = body.get_aabb().get_center()
	_pts.resize(n_slots * 4)
	_nrm.resize(n_slots * 4)
	_pmin.resize(256)
	_pmax.resize(256)
	_pdent.resize(256)
	_pmin.fill(Vector3(INF, INF, INF))
	_pmax.fill(Vector3(-INF, -INF, -INF))
	_fill(ba, 0)
	body.mesh = slotted(body.mesh, _range(0, n_body), ba)
	if n_sh > 0:
		_fill(sa, n_body)
		shadow.mesh = slotted(shadow.mesh, _range(n_body, n_sh), sa)
	_weld_normals()
	# the grid over the body's box
	var box := body.get_aabb().grow(MARGIN)
	grid_o = box.position
	grid_d = Vector3i(ceili(box.size.x / CELL), ceili(box.size.y / CELL), ceili(box.size.z / CELL))
	var n_cells := grid_d.x * grid_d.y * grid_d.z
	var rows_v := maxi(1, ceili(float(n_slots) / W))
	var rows := ceili(float(n_slots + n_cells) / W)
	var data := PackedFloat32Array()
	data.resize(W * rows_v * 4)
	for i in n_slots * 4:
		data[i] = _pts[i]
	pos_tex = ImageTexture.create_from_image(Image.create_from_data(W, rows_v, false, Image.FORMAT_RGBAF, data.to_byte_array()))
	for i in n_slots * 4:
		data[i] = _nrm[i]
	nrm_tex = ImageTexture.create_from_image(Image.create_from_data(W, rows_v, false, Image.FORMAT_RGBAF, data.to_byte_array()))
	viewport = SubViewport.new()
	viewport.name = "DentBake"
	viewport.size = Vector2i(W, rows)
	viewport.disable_3d = true
	viewport.use_hdr_2d = true
	viewport.transparent_bg = true
	viewport.render_target_update_mode = SubViewport.UPDATE_DISABLED
	viewport.render_target_clear_mode = SubViewport.CLEAR_MODE_ALWAYS
	mat = ShaderMaterial.new()
	mat.shader = BAKE_SHADER
	mat.set_shader_parameter("pos_tex", pos_tex)
	mat.set_shader_parameter("nrm_tex", nrm_tex)
	mat.set_shader_parameter("width", W)
	mat.set_shader_parameter("n_slots", n_slots)
	mat.set_shader_parameter("grid_o", grid_o)
	mat.set_shader_parameter("grid_cell", CELL)
	mat.set_shader_parameter("grid_d", grid_d)
	rect = ColorRect.new()
	rect.position = Vector2.ZERO
	rect.size = Vector2(W, rows)
	rect.material = mat
	viewport.add_child(rect)
	host.add_child(viewport)
	setup_ms = Time.get_ticks_msec() - t0


## The point texture's rows for the vertices of arrays a from slot `from`: the point (Lean frame) and its dent weight.
func _fill(a: Array, from: int) -> void:
	var v: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
	var nm: PackedVector3Array = a[Mesh.ARRAY_NORMAL] if a[Mesh.ARRAY_NORMAL] != null else PackedVector3Array()
	var cu: PackedByteArray = a[Mesh.ARRAY_CUSTOM0]
	var boxes := from == 0 and cu.size() >= v.size() * 4
	for i in v.size():
		var j := (from + i) * 4
		var p := v[i]
		_pts[j] = p.x
		_pts[j + 1] = p.y
		_pts[j + 2] = p.z
		_pts[j + 3] = float(cu[i * 4 + 1]) / 255.0 if cu.size() >= (i + 1) * 4 else 0.0
		var n := outward(nm[i], p, centre) if i < nm.size() else Vector3.ZERO
		_nrm[j] = n.x
		_nrm[j + 1] = n.y
		_nrm[j + 2] = n.z
		if boxes and cu[i * 4 + 1] > 0:
			var id := cu[i * 4]
			_pmin[id] = _pmin[id].min(p)
			_pmax[id] = _pmax[id].max(p)
			_pdent[id] = 1


## The normals of the vertices at one point (a corner's split vertices, a panel's back copy) made one: their sum, so a
## fold or the tent moves them together and a corner never opens (P2-465 round 2: the grille's split corners did).
func _weld_normals() -> void:
	var at := {}
	var sums := PackedVector3Array()
	var key := PackedInt32Array()
	key.resize(n_slots)
	for s in n_slots:
		var j := s * 4
		var q := Vector3i(roundi(_pts[j] * 2000.0), roundi(_pts[j + 1] * 2000.0), roundi(_pts[j + 2] * 2000.0))
		var g: int = at.get(q, -1)
		if g < 0:
			g = sums.size()
			at[q] = g
			sums.append(Vector3.ZERO)
		sums[g] += Vector3(_nrm[j], _nrm[j + 1], _nrm[j + 2])
		key[s] = g
	for s in n_slots:
		var n := sums[key[s]]
		n = n.normalized() if n.length_squared() > 1e-8 else Vector3.ZERO
		var j := s * 4
		_nrm[j] = n.x
		_nrm[j + 1] = n.y
		_nrm[j + 2] = n.z


## The normal the bake moves a slot's vertex along (out of the body, welded): the probe's measure reads it.
func normal_at(slot: int) -> Vector3:
	if slot < 0 or slot >= n_slots:
		return Vector3.ZERO
	return Vector3(_nrm[slot * 4], _nrm[slot * 4 + 1], _nrm[slot * 4 + 2])


static func _range(from: int, n: int) -> PackedFloat32Array:
	var s := PackedFloat32Array()
	s.resize(n)
	for i in n:
		s[i] = float(from + i + 1)
	return s


## A copy of mesh m (one surface, its material kept) with CUSTOM1 = slots (slot + 1 a vertex).
static func slotted(m: Mesh, slots: PackedFloat32Array, arrays: Array = []) -> ArrayMesh:
	var a := arrays if not arrays.is_empty() else m.surface_get_arrays(0)
	a[Mesh.ARRAY_CUSTOM1] = slots
	var out := ArrayMesh.new()
	out.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a, [], {}, FORMAT)
	out.surface_set_material(0, m.surface_get_material(0))
	out.resource_name = m.resource_name
	return out


## The slots of a part node's mesh (assembler.gd part_node: the parts in `ids` order, level 0, as BodyPack.mesh lays them).
func part_slots(ids: Array) -> PackedFloat32Array:
	var s := PackedFloat32Array()
	for id: String in ids:
		var n := ((pack.parts[id].levels[0] as Dictionary).verts as PackedVector3Array).size()
		var b := int(part_base.get(id, -1))
		for i in n:
			s.append(float(b + i + 1) if b >= 0 else 0.0)
	return s


## The parts the field's dents reach (P2-465): bit (id % 30) of word (id / 30), as vehicle_p's part_hide, set for each
## part id with dent weight whose box is within a dent's reach (its radius, stretched along its scrape as the shader
## stretches it: r (1 + 1.5 scrape)) plus PART_MARGIN.
func part_mask(field: RefCounted) -> Vector4i:
	var w := [0, 0, 0, 0]
	var ds: Array[Dictionary] = field.get("dents")
	for id in range(1, 120):
		if _pdent[id] == 0:
			continue
		var mn := _pmin[id]
		var mx := _pmax[id]
		for o: Dictionary in ds:
			var c: Vector3 = o.c
			var reach := float(o.r) * (1.0 + SCRAPE_STRETCH * float(o.scrape)) + PART_MARGIN
			if c.distance_squared_to(c.clamp(mn, mx)) < reach * reach:
				w[id / 30] = int(w[id / 30]) | (1 << (id % 30))
				break
	return Vector4i(w[0], w[1], w[2], w[3])


## A vertex normal n at p turned away from the body's centre c (P2-465 round 2): the creases and the tent move a vertex
## along it, so the two faces of a thin panel (a flipped back copy, an inner skin) move the same way.
static func outward(n: Vector3, p: Vector3, c: Vector3) -> Vector3:
	return -n if n.dot(p - c) < 0.0 else n


## The uniforms the body materials take from the bake.
func materials() -> Dictionary:
	return {"dent_vtx": viewport.get_texture(), "dent_w": W, "dent_cells0": n_slots, "dent_go": grid_o, "dent_gi": 1.0 / CELL, "dent_gd": grid_d,
		"dent_noise": noise_tex()}


## The dents' noise (P2-465): NOISE_N cubed random bytes, filtered and repeating, made once a run. vehicle_p's chips and
## scrape streaks read it with one fetch where its hashed value noise took eight hashes (the marks were half the pixel
## cost of 16 dents).
const NOISE_N := 32
static var _noise: ImageTexture3D


static func noise_tex() -> ImageTexture3D:
	if _noise != null:
		return _noise
	var rng := RandomNumberGenerator.new()
	rng.seed = 465336
	var imgs: Array[Image] = []
	for z in NOISE_N:
		var b := PackedByteArray()
		b.resize(NOISE_N * NOISE_N)
		for i in b.size():
			b[i] = rng.randi() & 255
		imgs.append(Image.create_from_data(NOISE_N, NOISE_N, false, Image.FORMAT_R8, b))
	_noise = ImageTexture3D.new()
	_noise.create(Image.FORMAT_R8, NOISE_N, NOISE_N, NOISE_N, false, imgs)
	return _noise


## One draw of the bake with the field's uniforms u (dent_field.gd uniforms()).
func bake(u: Dictionary) -> void:
	mat.set_shader_parameter("dent_a", u.a)
	mat.set_shader_parameter("dent_b", u.b)
	mat.set_shader_parameter("dent_c", u.c)
	mat.set_shader_parameter("dent_d", u.d)
	mat.set_shader_parameter("dent_e", u.e)
	mat.set_shader_parameter("dent_n", int(u.n))
	viewport.render_target_update_mode = SubViewport.UPDATE_ONCE
	bakes += 1


## The baked texture read back against the field's CPU sum (every step-th slot): {checked, maxErrMm, moved (slots the
## texture moves over 0.1 mm), mostMm, cellsUsed (grid cells with a dent), covered (moved slots whose cell lists a dent),
## unbaked (texels with alpha 0)}.
func check(field: RefCounted, step := 7) -> Dictionary:
	var img := viewport.get_texture().get_image()
	if img == null:
		return {"error": "no baked image"}
	img.convert(Image.FORMAT_RGBAF)
	var err := 0.0
	var moved := 0
	var covered := 0
	var most := 0.0
	var unbaked := 0
	var checked := 0
	for s in range(0, n_slots, step):
		var c := img.get_pixel(s % W, s / W)
		if c.a < 0.5:
			unbaked += 1
			continue
		var got := Vector3(c.r - 0.5, c.g - 0.5, c.b - 0.5) * ENC
		var p := Vector3(_pts[s * 4], _pts[s * 4 + 1], _pts[s * 4 + 2])
		var want: Vector3 = field.call("offset", p, _pts[s * 4 + 3], Vector3(_nrm[s * 4], _nrm[s * 4 + 1], _nrm[s * 4 + 2]))
		err = maxf(err, (got - want).length())
		checked += 1
		if got.length() > 0.0001:
			moved += 1
			most = maxf(most, got.length())
			if _cell(img, p).x > 0:
				covered += 1
	var used := 0
	var n_cells := grid_d.x * grid_d.y * grid_d.z
	for ci in n_cells:
		var k := n_slots + ci
		if img.get_pixel(k % W, k / W).r > 0.01:
			used += 1
	return {"checked": checked, "maxErrMm": snappedf(err * 1000.0, 0.001), "moved": moved, "mostMm": snappedf(most * 1000.0, 0.01),
		"covered": covered, "cellsUsed": used, "cells": n_cells, "unbaked": unbaked, "bakes": bakes, "slots": n_slots,
		"size": [img.get_width(), img.get_height()]}


## The dent ids (index + 1, 0 none) of the cell at p in the baked image.
func _cell(img: Image, p: Vector3) -> Vector4i:
	var g := Vector3i(floori((p.x - grid_o.x) / CELL), floori((p.y - grid_o.y) / CELL), floori((p.z - grid_o.z) / CELL))
	if g.x < 0 or g.y < 0 or g.z < 0 or g.x >= grid_d.x or g.y >= grid_d.y or g.z >= grid_d.z:
		return Vector4i.ZERO
	var k := n_slots + g.x + grid_d.x * (g.y + grid_d.y * g.z)
	var c := img.get_pixel(k % W, k / W)
	return Vector4i(roundi(c.r * 32.0), roundi(c.g * 32.0), roundi(c.b * 32.0), roundi(c.a * 32.0))
