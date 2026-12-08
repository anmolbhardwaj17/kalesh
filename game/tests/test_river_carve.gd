## The river sheet's carve of the frame ground (P2-1038, game/world/systems/river_sheet.gd): the vertices the file names
## are lowered in a tile's bytes as it is read, in the drawn ground, the rim's skirt wall tops that share them and the
## collider faces, with the normals round them turned to the new faces; other vertices and other tiles stay as baked;
## the sheet builds its bank as a second surface.
extends RefCounted

const RiverSheet := preload("res://world/systems/river_sheet.gd")
const TileReader := preload("res://world/streaming/tile_reader.gd")

var t
var tree: SceneTree


## A tile of two ground triangles (a 10 m square at y 2) and a collider of the same faces, as TileReader gives it.
func _tile() -> Dictionary:
	var pos := PackedVector3Array([Vector3(0, 2, 0), Vector3(10, 2, 0), Vector3(10, 2, 10), Vector3(0, 2, 10)])
	var nrm := PackedVector3Array([Vector3.UP, Vector3.UP, Vector3.UP, Vector3.UP])
	var idx := PackedInt32Array([0, 1, 2, 0, 2, 3])
	var faces := PackedVector3Array([pos[0], pos[1], pos[2], pos[0], pos[2], pos[3]])
	var road := PackedVector3Array([Vector3(0, 2, 0), Vector3(1, 2, 0), Vector3(1, 2, 1)])
	var bytes := PackedByteArray()
	var at := {}
	for part: Array in [["pos", pos.to_byte_array()], ["nrm", nrm.to_byte_array()], ["idx", idx.to_byte_array()], ["faces", faces.to_byte_array()], ["road", road.to_byte_array()]]:
		at[part[0]] = bytes.size()
		bytes.append_array(part[1])
	var header := {
		"meshes": [
			{"name": "g", "material": "ground", "vertices": 4, "indices": 6, "pos": at.pos, "nrm": at.nrm, "idx": at.idx},
			{"name": "r", "material": "road", "vertices": 3, "indices": 0, "pos": at.road, "nrm": at.road, "idx": at.idx},
		],
		"colliders": [{"name": "c", "triangles": 2, "faces": at.faces}],
	}
	return {"ok": true, "bytes": bytes, "base": 0, "header": header, "key": Vector2i(13, -6)}


func test_carve_lowers_the_named_vertices_in_ground_normals_and_colliders() -> void:
	RiverSheet._carve = {"13_-6": {Vector3i(1000, 200, 1000): 50}}
	var tile := _tile()
	var moved := RiverSheet.carve_tile(tile)
	RiverSheet._carve = {}
	t.ok(moved == 1, "one ground vertex moved (%d)" % moved)
	var m: Dictionary = tile.header.meshes[0]
	var pos := TileReader.vec3(tile, int(m.pos), 4)
	t.near(pos[2].y, 0.5, 1e-5, "the named vertex stands at its new height")
	t.near(pos[0].y, 2.0, 1e-5, "the others stay as baked")
	var faces := TileReader.vec3(tile, int(tile.header.colliders[0].faces), 6)
	t.near(faces[2].y, 0.5, 1e-5, "the collider face's vertex follows")
	t.near(faces[4].y, 0.5, 1e-5, "in both faces that share it")
	t.near(faces[0].y, 2.0, 1e-5, "and its other vertices stay")
	var road := TileReader.vec3(tile, int(tile.header.meshes[1].pos), 3)
	t.near(road[0].y, 2.0, 1e-5, "a road vertex is never carved")
	var nrm := TileReader.vec3(tile, int(m.nrm), 4)
	t.ok(nrm[2].y > 0.9 and nrm[2].y < 0.999 and absf(nrm[2].length() - 1.0) < 1e-4, "the moved vertex's normal tilts with its faces (%s)" % nrm[2])
	t.ok(nrm[0].y > 0.0, "and still faces up")


func test_a_tile_the_carve_does_not_name_stays_as_baked() -> void:
	RiverSheet._carve = {"12_-6": {Vector3i(1000, 200, 1000): 50}}
	var tile := _tile()
	var before: PackedByteArray = (tile.bytes as PackedByteArray).duplicate()
	t.ok(RiverSheet.carve_tile(tile) == 0 and tile.bytes == before, "no change to a tile the file does not name")
	RiverSheet._carve = {}


func test_the_sheet_builds_its_bank_as_a_second_surface() -> void:
	var parsed := {
		"origin": [100, 200, -50],
		"pos": [0, 1, 0, 10, 1, 0, 10, 1, 10],
		"idx": [0, 1, 2],
		"bank": {"pos": [10, 1, 0, 10, 1, 10, 12, 0.4, 10, 12, 0.4, 0], "idx": [0, 1, 2, 0, 2, 3]},
	}
	var mesh := RiverSheet.build(parsed)
	t.ok(mesh != null and mesh.get_surface_count() == 2, "water and bank surfaces")
	var bank_n: PackedVector3Array = mesh.surface_get_arrays(1)[Mesh.ARRAY_NORMAL]
	t.ok(bank_n[0].y > 0.5 and bank_n[0].x > 0.1, "the bank faces up and out (%s)" % bank_n[0])
	t.ok(mesh.surface_get_arrays(0)[Mesh.ARRAY_TEX_UV] == null, "no UV, as the tiles' own water has none (a UV.x over 0.5 is a kit frame to the library surface)")
	parsed.erase("bank")
	t.ok(RiverSheet.build(parsed).get_surface_count() == 1, "a file with no bank: the water only")
