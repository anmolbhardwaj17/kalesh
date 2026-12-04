## The far rings (P2-012, game/world/systems/far_ring.gd): the KFL1 reader against bytes written as the bake writes
## them (tools/bake/lod/farlod.ts encodeKFL1), a wrong mark, version or size refused, and the shells ring's radius
## following the edge where the shells hand over to the skyline.
extends RefCounted

const FarRing := preload("res://world/systems/far_ring.gd")
const RingPlan := preload("res://world/streaming/ring_plan.gd")
const Check := preload("res://tests/check.gd")
const FarLights := preload("res://world/lod/far_lights.gd")
## (P2-698) Far cells the threads test reads at once, and the meshes the main thread makes each frame meanwhile.
const READS := 96
const MAIN_PER_FRAME := 300

var t
var tree: SceneTree


## One quad 2 m by 3 m at y 1 facing up, from origin (250, 210, -500), coloured (200, 100, 50).
static func _quad_bytes() -> PackedByteArray:
	var b := PackedByteArray()
	b.resize(28 + 4 * 28 + 2 * 12)
	b.encode_u8(0, 0x4b)
	b.encode_u8(1, 0x46)
	b.encode_u8(2, 0x4c)
	b.encode_u8(3, 0x31)
	b.encode_u32(4, 1)
	b.encode_u32(8, 4)
	b.encode_u32(12, 2)
	b.encode_float(16, 250.0)
	b.encode_float(20, 210.0)
	b.encode_float(24, -500.0)
	var pos := [Vector3(0, 1, 0), Vector3(2, 1, 0), Vector3(2, 1, 3), Vector3(0, 1, 3)]
	var o := 28
	for p: Vector3 in pos:
		b.encode_float(o, p.x)
		b.encode_float(o + 4, p.y)
		b.encode_float(o + 8, p.z)
		o += 12
	for i in 4:
		b.encode_float(o + 4, 1.0)
		o += 12
	for i in 4:
		b.encode_u8(o, 200)
		b.encode_u8(o + 1, 100)
		b.encode_u8(o + 2, 50)
		b.encode_u8(o + 3, 255)
		o += 4
	for i: int in [0, 1, 2, 0, 2, 3]:
		b.encode_u32(o, i)
		o += 4
	return b


func test_kfl1_reads_back() -> void:
	var r := FarRing.read_kfl1(_quad_bytes())
	t.ok(not r.has("error"), "a KFL1 quad reads (%s)" % r.get("error", ""))
	if r.has("error"):
		return
	var mesh: ArrayMesh = r.mesh
	t.ok(r.origin == Vector3(250, 210, -500) and int(r.tris) == 2, "origin and triangle count (%s, %d)" % [r.origin, r.tris])
	t.ok(mesh.get_surface_count() == 1 and mesh.surface_get_array_index_len(0) == 6, "one surface of 6 indices")
	var aabb := mesh.get_aabb()
	# (P2-698: the engine pads a flat box's height to 0.00001 m, so it is compared within a millimetre)
	t.ok(aabb.position.is_equal_approx(Vector3(0, 1, 0)) and aabb.size.distance_to(Vector3(2, 0, 3)) < 0.001, "the quad's box is 2 m by 3 m at y 1 (%s)" % aabb)
	var arrays := mesh.surface_get_arrays(0)
	var col: PackedByteArray = arrays[Mesh.ARRAY_CUSTOM0]
	t.ok(col.size() == 16 and col[0] == 200 and col[1] == 100 and col[2] == 50, "the colour rides in CUSTOM0 as bytes")


## (P2-1021 round 2) A band card's half width (the bake's NORMAL.x, 20 m here) survives into the mesh as UV.x: the
## engine stores normals as unit vectors, which had made every card 2 m wide (the owner's thin pale pillars).
func test_card_half_width_rides_in_uv() -> void:
	var b := _quad_bytes()
	var o := 28 + 4 * 12
	for i in 4:
		b.encode_float(o + i * 12, 20.0 if i % 2 == 0 else -20.0)
	var r := FarRing.read_kfl1(b, true, true)
	t.ok(not r.has("error"), "a card quad reads (%s)" % r.get("error", ""))
	if r.has("error"):
		return
	var arrays := (r.mesh as ArrayMesh).surface_get_arrays(0)
	var uv: PackedVector2Array = arrays[Mesh.ARRAY_TEX_UV]
	t.ok(uv.size() == 4 and is_equal_approx(uv[0].x, 20.0) and is_equal_approx(uv[1].x, -20.0), "the signed half width rides in UV.x (%s)" % [uv])
	var nrm: PackedVector3Array = arrays[Mesh.ARRAY_NORMAL]
	t.ok(nrm.size() == 4 and absf(nrm[0].x) <= 1.001, "the normal itself comes back a unit vector (%s): why the width cannot ride in it" % [nrm[0] if nrm.size() > 0 else Vector3.ZERO])
	var plain := FarRing.read_kfl1(b)
	t.ok((plain.mesh as ArrayMesh).surface_get_arrays(0)[Mesh.ARRAY_TEX_UV] == null, "other far meshes carry no UV")


func test_kfl1_refuses_bad_files() -> void:
	var b := _quad_bytes()
	var bad_mark := b.duplicate()
	bad_mark.encode_u8(0, 0x58)
	t.ok(FarRing.read_kfl1(bad_mark).has("error"), "a wrong mark is refused")
	var bad_version := b.duplicate()
	bad_version.encode_u32(4, 2)
	t.ok(FarRing.read_kfl1(bad_version).has("error"), "a wrong version is refused")
	t.ok(FarRing.read_kfl1(b.slice(0, b.size() - 4)).has("error"), "a short file is refused")


## (P2-1023) Two lights as tools/bake/lod/lights.ts writes them: a still lamp of size 2.6 at (10, 12, -20) and a car on
## a 100 m chunk east from (0, 1, 0) at 20 m/s and phase 0.25.
static func _lights_bytes() -> PackedByteArray:
	var f := PackedFloat32Array([2.6, 0, 0, 10, 0, 2.6, 0, 12, 0, 0, 2.6, -20, 1, 0.87, 0.7, 1, 0, 0, 0, 0,
		1.4, 0, 0, 0, 0, 1.4, 0, 1, 0, 0, 1.4, 0, 1, 1, 1, 1, 100, 0, 0, 20.25])
	var b := PackedByteArray([0x4b, 0x4c, 0x54, 0x31])
	b.resize(16)
	b.encode_u32(4, 1)
	b.encode_u32(8, 2)
	b.encode_u32(12, 20)
	b.append_array(f.to_byte_array())
	return b


func test_lights_read_and_move() -> void:
	var r := FarLights.read_klt1(_lights_bytes())
	t.ok(not r.has("error") and int(r.get("count", 0)) == 2, "a KLT1 file of two lights reads (%s)" % r.get("error", ""))
	if r.has("error"):
		return
	var f: PackedFloat32Array = r.floats
	t.ok(FarLights.place_of(f, 0, 5.0) == Vector3(10, 12, -20) and not FarLights.moving(f, 0), "a lamp stays where it stands")
	var a := FarLights.place_of(f, 1, 0.0)
	var b := FarLights.place_of(f, 1, 1.0)
	t.ok(FarLights.moving(f, 1) and a.is_equal_approx(Vector3(25, 1, 0)) and b.is_equal_approx(Vector3(45, 1, 0)), "a car runs its chunk at 20 m/s from its phase (%s, then %s 1 s later)" % [a, b])
	t.ok(FarLights.place_of(f, 1, 4.0).is_equal_approx(Vector3(5, 1, 0)), "and loops back to the chunk's start")
	var bad := _lights_bytes()
	bad.encode_u32(8, 3)
	t.ok(FarLights.read_klt1(bad).has("error"), "a wrong count is refused")


func test_edge_and_rings() -> void:
	# the shells ring reaches past the edge where the skyline takes over, so every point inside the edge has its shell
	t.ok(FarRing.EDGE_M + 50.0 <= float(RingPlan.RINGS[RingPlan.RING_SHELLS].radius), "the shells ring (%d m) covers the edge (%d m)" % [RingPlan.RINGS[RingPlan.RING_SHELLS].radius, FarRing.EDGE_M])
	t.ok(FarRing.EDGE_M > float(RingPlan.RINGS[RingPlan.RING_FULL].radius) + 125.0, "the edge lies past the full ring and its hysteresis")


## (P2-698) Headless (the dummy renderer, servers/rendering/dummy) the far rings make no mesh on a worker. Its mesh RID
## owner is not thread safe: a mesh made on a worker while another thread makes one comes back as a RID that no longer
## resolves ('Attempting to initialize the wrong RID', 'Parameter "m" is null' in mesh_add_surface), and the node that
## draws it logs 'unimplemented base type'. The city's style=none scenarios (auto_top, scooter_top) boot the far rings
## headless: 10 such errors about 1 parallel quick in 10. Headless the worker reads the file and its arrays, and the
## main thread makes the mesh (far_ring.gd _collect); windowed the worker still makes it (the real renderer is safe).
func test_headless_far_meshes_stay_on_the_main_thread() -> void:
	var path := Check.tmp_dir("far_ring_threads") + "cell.kfl"
	var f := FileAccess.open(path, FileAccess.WRITE)
	f.store_buffer(_quad_bytes())
	f.close()
	var ring: Node3D = FarRing.new()
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = PackedVector3Array([Vector3.ZERO, Vector3.RIGHT, Vector3.UP])
	var made: Array[ArrayMesh] = []
	# the boot's case: the shells' reads run on the pool while the main thread makes the city's meshes
	for i in READS:
		ring._load(RingPlan.RING_SHELLS, Vector2i(i, 0), path)
	var t0 := Time.get_ticks_msec()
	while Time.get_ticks_msec() - t0 < 20000:
		for i in MAIN_PER_FRAME:
			var m := ArrayMesh.new()
			m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
			made.append(m)
		var busy := false
		for k: Variant in ring._jobs:
			busy = busy or not WorkerThreadPool.is_task_completed(ring._jobs[k])
		if not busy:
			break
		await tree.process_frame
	for k: Variant in ring._jobs:
		WorkerThreadPool.wait_for_task_completion(ring._jobs[k])
	ring._jobs.clear()
	var results: Array = ring._ready_list
	var off_main := results.filter(func(r: Dictionary) -> bool: return r.mesh != null).size()
	t.ok(results.size() == READS, "every far read finished (%d of %d)" % [results.size(), READS])
	t.ok(off_main == 0, "headless, no far mesh was made on a worker (%d of %d were)" % [off_main, results.size()])
	# the main thread makes them from the worker's arrays, as _collect does
	var far: Array[ArrayMesh] = []
	for r: Dictionary in results:
		far.append(r.mesh if r.mesh != null else FarRing.mesh_of(r.get("arrays", [])))
	var broken := 0
	for m: ArrayMesh in made + far:
		if m == null or RenderingServer.mesh_get_surface_count(m.get_rid()) != 1:
			broken += 1
	t.ok(broken == 0, "every mesh made while the far reads ran resolves in the renderer (%d of %d broken)" % [broken, made.size() + far.size()])
	ring.free()
