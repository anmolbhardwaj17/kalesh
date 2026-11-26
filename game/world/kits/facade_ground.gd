## (P2-434 round 2) The height of a tile's open ground at a point, from its baked surface meshes (ground, plots, pads,
## footpaths, the chowk, walkways): the top one under the point, or NAN. For an outside stair on a yard wall (a wall with
## no ground floor bay, facade_stairs.gd foot_scale): the yard behind a house lies up to 1.4 m under its floor, so its
## building's floor is no measure of where the stair's foot stands. Triangles binned by CELL_M once a tile. Pure.
extends RefCounted

const TileReader := preload("res://world/streaming/tile_reader.gd")

## the materials that are open ground a stair may stand on
const OPEN := ["ground", "plot", "pad", "walkway", "footpath", "chowk"]
const CELL_M := 8.0

## Vector2i cell -> [[a, b, c] (Vector3, tile metres)]
var _cells := {}


func _init(tile: Dictionary) -> void:
	for m: Dictionary in tile.header.get("meshes", []):
		if not str(m.get("material", "")) in OPEN:
			continue
		var nv := int(m.vertices)
		var ni := int(m.indices)
		if nv <= 0 or ni < 3:
			continue
		var pos := TileReader.vec3(tile, int(m.pos), nv)
		var idx := TileReader.ints(tile, int(m.idx), ni)
		for t in ni / 3:
			var a := pos[idx[t * 3]]
			var b := pos[idx[t * 3 + 1]]
			var c := pos[idx[t * 3 + 2]]
			var lo := Vector2i(floori(minf(a.x, minf(b.x, c.x)) / CELL_M), floori(minf(a.z, minf(b.z, c.z)) / CELL_M))
			var hi := Vector2i(floori(maxf(a.x, maxf(b.x, c.x)) / CELL_M), floori(maxf(a.z, maxf(b.z, c.z)) / CELL_M))
			for cx in range(lo.x, hi.x + 1):
				for cz in range(lo.y, hi.y + 1):
					var k := Vector2i(cx, cz)
					if not _cells.has(k):
						_cells[k] = []
					(_cells[k] as Array).append([a, b, c])


## The top open ground at (x, z) in tile metres, or NAN where there is none.
func height(x: float, z: float) -> float:
	var best := NAN
	var p := Vector2(x, z)
	for tri: Array in _cells.get(Vector2i(floori(x / CELL_M), floori(z / CELL_M)), []):
		var a: Vector3 = tri[0]
		var b: Vector3 = tri[1]
		var c: Vector3 = tri[2]
		var v0 := Vector2(b.x - a.x, b.z - a.z)
		var v1 := Vector2(c.x - a.x, c.z - a.z)
		var v2 := p - Vector2(a.x, a.z)
		var den := v0.x * v1.y - v1.x * v0.y
		if absf(den) < 1e-9:
			continue
		var wb := (v2.x * v1.y - v1.x * v2.y) / den
		var wc := (v0.x * v2.y - v2.x * v0.y) / den
		if wb < -0.001 or wc < -0.001 or wb + wc > 1.001:
			continue
		var y := a.y + (b.y - a.y) * wb + (c.y - a.y) * wc
		if is_nan(best) or y > best:
			best = y
	return best
