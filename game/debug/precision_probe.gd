## The precision probe of the streamed world (P2-200, stream('precision') in docs/GAME_HOOKS.md), the number the
## floating origin task P7-002 needs: how far a drawn vertex far from the world origin lands from where it should, in
## the engine's own 32 bit numbers. For drawn vertices of the live tile at (x, z) and a camera `distM` from each
## (looking at it, `upM` over it), it moves the camera in steps of `stepMm` and works out the vertex's position in view
## space twice: with Godot's Vector3 and Transform3D (32 bit floats, as the renderer's world and view matrices: the
## world point is the tile origin plus the vertex, then the camera's inverse transform) and exactly in 64 bit. The
## spread of the difference over the steps is the vertex jitter (mm), and in pixels for a view of `heightPx` at the
## camera's field of view. Pure arithmetic on the tile file; nothing is moved.
extends RefCounted

const TileReader := preload("res://world/streaming/tile_reader.gd")
const WorldFrame := preload("res://geo/world_frame.gd")


static func measure(city: Node, x: float, z: float, o: Dictionary) -> Dictionary:
	var key: Vector2i = WorldFrame.tile_of(x, z)
	if not city.index.has(key):
		return {"error": "precision: (%.0f, %.0f) is outside the tile set" % [x, z]}
	var tile: Dictionary = TileReader.read(city.index.path(key))
	if not tile.ok:
		return {"error": "precision: tile %s cannot be read" % WorldFrame.tile_id(key)}
	var dist := float(o.get("distM", 6.0))
	var up := float(o.get("upM", 1.6))
	var step := float(o.get("stepMm", 0.1)) / 1000.0
	var steps := int(o.get("steps", 60))
	var fov := deg_to_rad(float(o.get("fovDeg", 70.0)))
	var height_px := float(o.get("heightPx", 1080.0))
	var want := int(o.get("vertices", 24))
	var origin: Vector3 = tile.origin
	# the drawn vertices nearest (x, z) of the tile's road and ground meshes
	var cand: Array = []
	for m: Dictionary in tile.header.meshes:
		if not str(m.material) in ["road", "ground"]:
			continue
		for v: Vector3 in TileReader.vec3(tile, int(m.pos), int(m.vertices)):
			cand.append([Vector2(float(origin.x) + v.x - x, float(origin.z) + v.z - z).length(), v])
	if cand.is_empty():
		return {"error": "precision: tile %s has no road or ground mesh" % WorldFrame.tile_id(key)}
	cand.sort_custom(func(a: Array, b: Array) -> bool: return a[0] < b[0])
	var worst_err := 0.0
	var worst_jitter := 0.0
	var world_err := 0.0
	var n := mini(want, cand.size())
	for i in n:
		var v: Vector3 = cand[i][1]
		# exact world point (64 bit: the 32 bit origin and vertex as they are in the file, added exactly)
		var wx := float(origin.x) + float(v.x)
		var wy := float(origin.y) + float(v.y)
		var wz := float(origin.z) + float(v.z)
		var w32: Vector3 = origin + v
		world_err = maxf(world_err, Vector3(float(w32.x) - wx, float(w32.y) - wy, float(w32.z) - wz).length())
		var lo := Vector3(INF, INF, INF)
		var hi := Vector3(-INF, -INF, -INF)
		for k in steps:
			# the camera dist m south of the vertex and up m over it, slid east by k steps
			var cx := wx + float(k) * step
			var cy := wy + up
			var cz := wz + dist
			var cam := Transform3D(Basis.IDENTITY, Vector3(cx, cy, cz)).looking_at(Vector3(wx, wy, wz), Vector3.UP)
			var p32: Vector3 = cam.affine_inverse() * w32
			# exact: the same (32 bit) camera axes, the exact camera point and world point, in 64 bit
			var b := cam.basis
			var dx := wx - cx
			var dy := wy - cy
			var dz := wz - cz
			var e := Vector3(float(b.x.x) * dx + float(b.x.y) * dy + float(b.x.z) * dz,
				float(b.y.x) * dx + float(b.y.y) * dy + float(b.y.z) * dz,
				float(b.z.x) * dx + float(b.z.y) * dy + float(b.z.z) * dz)
			var err := Vector3(float(p32.x) - e.x, float(p32.y) - e.y, float(p32.z) - e.z)
			worst_err = maxf(worst_err, err.length())
			lo = Vector3(minf(lo.x, err.x), minf(lo.y, err.y), minf(lo.z, err.z))
			hi = Vector3(maxf(hi.x, err.x), maxf(hi.y, err.y), maxf(hi.z, err.z))
		worst_jitter = maxf(worst_jitter, (hi - lo).length())
	var depth := sqrt(dist * dist + up * up)
	var px_per_m := (height_px * 0.5) / (depth * tan(fov * 0.5))
	var mag := maxf(absf(float(origin.x)), absf(float(origin.z)))
	return {
		"x": x, "z": z, "tile": WorldFrame.tile_id(key), "magnitudeM": snappedf(mag, 1.0), "vertices": n, "steps": steps,
		"ulpMm": _ulp(mag) * 1000.0, "worldErrMm": world_err * 1000.0, "viewErrMm": worst_err * 1000.0,
		"jitterMm": worst_jitter * 1000.0, "jitterPx": worst_jitter * px_per_m, "distM": dist, "heightPx": height_px,
		"fovDeg": rad_to_deg(fov),
	}


## The gap between two 32 bit floats at magnitude `m` (metres).
static func _ulp(m: float) -> float:
	if m < 1.0:
		return pow(2.0, -23.0)
	return pow(2.0, floor(log(m) / log(2.0)) - 23.0)
