## Streamed system: the static colliders of a tile (roads, ground, kerbs, walls, decks and building shells), the
## chunks of at most about 500 triangles the bake cut (TECH.md "Tile format": one piece per tile is a 17 ms frame).
## The shapes are made on a worker thread. Jolt builds a mesh shape on the main thread when its body enters the
## space, whatever thread made the shape (measured, P0-017), so one attach step is one chunk and the queue runs at
## most 3 a frame, none in a frame that attaches meshes (`exclusive`).
## Bodies are plain PhysicsServer3D static bodies (no nodes): a tile of 40 chunks adds no node and frees in a few
## steps. Rays, vehicles and characters hit them like any static body; a ray result has no collider object.
## Budget: 0.5 ms for the worst chunk (perf_budgets.json streaming.colliderChunkMsWorst).
extends RefCounted

const TileReader := preload("res://world/streaming/tile_reader.gd")
## Bodies freed in one dispose step.
const FREE_PER_STEP := 8

var id := "colliders"
var lane := "collider"
var exclusive := true
var per_frame := 3
var budget_ms := 0.5
var root: Node3D
var chunks := 0
var triangles := 0
var _space := RID()
## The grey test's building key (P2-200): the faces of this drawn material (the bake makes collider faces from the very
## same vertices) go into bodies of their own, which are in the physics space only while `split_on`. "" keeps every face
## in the bake's chunks.
var split_material := ""
var split_on := true
## Live tiles' parts with split bodies by a number of their own (a Dictionary key hashes by content, which changes),
## so the key can take them out of the space and put them back.
var _split_parts := {}
var _split_next := 0


func _init(parent: Node3D) -> void:
	root = parent


func prepare(tile: Dictionary) -> Variant:
	var shapes: Array[ConcavePolygonShape3D] = []
	var counts := PackedInt32Array()
	var marks := split_vertices(tile, split_material) if split_material != "" else {}
	var split := PackedVector3Array()
	for c: Dictionary in tile.header.get("colliders", []):
		var n := int(c.triangles)
		if n <= 0:
			continue
		var faces := TileReader.vec3(tile, int(c.faces), n * 3)
		if not marks.is_empty():
			var parts := split_faces(faces, marks)
			faces = parts[0]
			split.append_array(parts[1])
			n = faces.size() / 3
			if n <= 0:
				continue
		var shape := ConcavePolygonShape3D.new()
		shape.set_faces(faces)
		shapes.append(shape)
		counts.append(n)
	var split_from := shapes.size()
	# the split faces in chunks of at most SPLIT_CHUNK triangles (one attach step each, like the bake's chunks)
	for at in range(0, split.size(), SPLIT_CHUNK * 3):
		var shape := ConcavePolygonShape3D.new()
		shape.set_faces(split.slice(at, mini(split.size(), at + SPLIT_CHUNK * 3)))
		shapes.append(shape)
		counts.append(mini(split.size() - at, SPLIT_CHUNK * 3) / 3)
	var out := {"shapes": shapes, "counts": counts, "bodies": [] as Array[RID], "next": 0, "split_from": split_from}
	if split.size() >= 3:
		# a point on the highest flat split face (a roof, world metres), for checks that ray down at a building
		var best := -INF
		for i in range(0, split.size() - 2, 3):
			var n := (split[i + 1] - split[i]).cross(split[i + 2] - split[i])
			var c := (split[i] + split[i + 1] + split[i + 2]) / 3.0
			if absf(n.normalized().y) > 0.9 and c.y > best:
				best = c.y
				out["split_sample"] = (tile.origin as Vector3) + c
	return out


## Triangles of a split chunk (the bake's own limit is 600).
const SPLIT_CHUNK := 500


## The vertices of a tile's drawn meshes of `material` as a set (Vector3 keys, the float32 values of the file). Pure.
static func split_vertices(tile: Dictionary, material: String) -> Dictionary:
	var out := {}
	for m: Dictionary in tile.header.meshes:
		if str(m.material) != material or int(m.vertices) <= 0:
			continue
		for v: Vector3 in TileReader.vec3(tile, int(m.pos), int(m.vertices)):
			out[v] = true
	return out


## [kept faces, split faces]: a triangle whose three vertices are all in `marks` is split off. Pure.
static func split_faces(faces: PackedVector3Array, marks: Dictionary) -> Array:
	var keep := PackedVector3Array()
	var out := PackedVector3Array()
	for i in range(0, faces.size() - faces.size() % 3, 3):
		var a := faces[i]
		var b := faces[i + 1]
		var c := faces[i + 2]
		if marks.has(a) and marks.has(b) and marks.has(c):
			out.append(a)
			out.append(b)
			out.append(c)
		else:
			keep.append(a)
			keep.append(b)
			keep.append(c)
	return [keep, out]


## One chunk: a static body with the chunk's shape at the tile origin enters the space.
func attach(tile: Dictionary, part: Variant) -> bool:
	var shapes: Array = part.shapes
	var i: int = part.next
	if i >= shapes.size():
		return true
	if not _space.is_valid():
		_space = root.get_world_3d().space
	var body := PhysicsServer3D.body_create()
	PhysicsServer3D.body_set_mode(body, PhysicsServer3D.BODY_MODE_STATIC)
	PhysicsServer3D.body_add_shape(body, (shapes[i] as ConcavePolygonShape3D).get_rid())
	PhysicsServer3D.body_set_state(body, PhysicsServer3D.BODY_STATE_TRANSFORM, Transform3D(Basis.IDENTITY, tile.origin))
	var split := i >= int(part.get("split_from", shapes.size()))
	if split and not part.has("split_key"):
		_split_next += 1
		part["split_key"] = _split_next
		_split_parts[_split_next] = part
	if not split or split_on:
		PhysicsServer3D.body_set_space(body, _space)
	part.bodies.append(body)
	part.next = i + 1
	chunks += 1
	triangles += int(part.counts[i])
	return part.next >= shapes.size()


## The building key (P2-200): the split bodies of every live tile enter the space (on) or leave it; a tile that
## attaches later follows `split_on`. Answers the number of split bodies.
func set_split(on: bool) -> int:
	split_on = on
	if not _space.is_valid() and root.is_inside_tree():
		_space = root.get_world_3d().space
	var n := 0
	for key: int in _split_parts:
		var part: Dictionary = _split_parts[key]
		var from := int(part.get("split_from", 0))
		var bodies: Array = part.bodies
		for k in range(from, bodies.size()):
			PhysicsServer3D.body_set_space(bodies[k], _space if on else RID())
			n += 1
	return n


## {tiles, bodies, triangles, on}: the split bodies of the live tiles.
func split_info() -> Dictionary:
	var bodies := 0
	var tris := 0
	var samples := []
	for key: int in _split_parts:
		var part: Dictionary = _split_parts[key]
		var from := int(part.get("split_from", 0))
		for k in range(from, (part.bodies as Array).size()):
			bodies += 1
			tris += int(part.counts[k])
		if part.has("split_sample") and samples.size() < 8:
			var v: Vector3 = part.split_sample
			samples.append([v.x, v.y, v.z])
	return {"material": split_material, "on": split_on, "tiles": _split_parts.size(), "bodies": bodies, "triangles": tris, "samples": samples}


## A few bodies a step, the shapes with the last of them.
func dispose(_tile: Dictionary, part: Variant) -> bool:
	var bodies: Array = part.bodies
	for k in mini(FREE_PER_STEP, bodies.size()):
		PhysicsServer3D.free_rid(bodies.pop_back())
		chunks -= 1
		triangles -= int(part.counts[bodies.size()])
	if not bodies.is_empty():
		return false
	if part.has("split_key"):
		_split_parts.erase(int(part.split_key))
		part.erase("split_key")
	part.shapes.clear()
	part.next = 0
	return true


func info() -> Dictionary:
	return {"chunks": chunks, "triangles": triangles}
