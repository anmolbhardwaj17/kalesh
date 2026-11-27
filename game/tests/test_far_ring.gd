## The far rings (P2-012, game/world/systems/far_ring.gd): the KFL1 reader against bytes written as the bake writes
## them (tools/bake/lod/farlod.ts encodeKFL1), a wrong mark, version or size refused, and the shells ring's radius
## following the edge where the shells hand over to the skyline.
extends RefCounted

const FarRing := preload("res://world/systems/far_ring.gd")
const RingPlan := preload("res://world/streaming/ring_plan.gd")

var t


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
	t.ok(aabb.position.is_equal_approx(Vector3(0, 1, 0)) and aabb.size.is_equal_approx(Vector3(2, 0, 3)), "the quad's box is 2 m by 3 m at y 1 (%s)" % aabb)
	var arrays := mesh.surface_get_arrays(0)
	var col: PackedByteArray = arrays[Mesh.ARRAY_CUSTOM0]
	t.ok(col.size() == 16 and col[0] == 200 and col[1] == 100 and col[2] == 50, "the colour rides in CUSTOM0 as bytes")


func test_kfl1_refuses_bad_files() -> void:
	var b := _quad_bytes()
	var bad_mark := b.duplicate()
	bad_mark.encode_u8(0, 0x58)
	t.ok(FarRing.read_kfl1(bad_mark).has("error"), "a wrong mark is refused")
	var bad_version := b.duplicate()
	bad_version.encode_u32(4, 2)
	t.ok(FarRing.read_kfl1(bad_version).has("error"), "a wrong version is refused")
	t.ok(FarRing.read_kfl1(b.slice(0, b.size() - 4)).has("error"), "a short file is refused")


func test_edge_and_rings() -> void:
	# the shells ring reaches past the edge where the skyline takes over, so every point inside the edge has its shell
	t.ok(FarRing.EDGE_M + 50.0 <= float(RingPlan.RINGS[RingPlan.RING_SHELLS].radius), "the shells ring (%d m) covers the edge (%d m)" % [RingPlan.RINGS[RingPlan.RING_SHELLS].radius, FarRing.EDGE_M])
	t.ok(FarRing.EDGE_M > float(RingPlan.RINGS[RingPlan.RING_FULL].radius) + 125.0, "the edge lies past the full ring and its hysteresis")
