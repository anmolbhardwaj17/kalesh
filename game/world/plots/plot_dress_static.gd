## The still part of a tile's plot dressing (P2-518): the walls, gates, fences and props (two sinks: far and the small
## props near), the car park paint and the Chowk's walk solids, built from plots/<tile>.json as plain surface arrays and
## kept in the baked store (baked_libs.gd, library `plots_<folder>`), keyed by this builder's sources and the tile
## file's md5. A boot or a tile prepare then reads the arrays instead of building them in script (0.4 to 1.1 s of the
## first ring before); the game makes the same meshes from them, so what it draws is the same to the bit. The parked
## vehicles stay live (their picks follow the tile's kit and the delivered models): the entry keeps their records only.
## `npm run build` writes the entries ahead (game/world/baked/tools/bake_libs.gd); a stale one is built and written back.
## Static, thread safe (plot_dress.gd calls it from the tile workers).
extends RefCounted

const PlotKit := preload("res://world/plots/plot_kit.gd")
const Geo := preload("res://scenes/standin/geo.gd")
const Finish := preload("res://world/kits/mesh_finish.gd")
const Baked := preload("res://world/baked/baked_libs.gd")
## The small props, drawn only to the near range (their own sink, finished: no two faces in one plane where they meet).
const SMALL := ["barricade", "work_sign", "stand_sign", "pipes", "rebar", "cement_bags", "bricks", "trench", "pit", "earth_heap", "sand_heap", "mixer", "bins", "generator", "bench", "cart_icecream", "cart_tea", "balloon_seller", "sign_green"]

static var _code := ""
static var _mutex := Mutex.new()


## The library of a tile folder's entries ("plots_tiles" for the pilot).
static func store_of(folder: String) -> String:
	return Baked.lib_for("plots", folder)


## The code key: this file and what it names (the plot kit, the sinks, the finish).
static func code() -> String:
	_mutex.lock()
	var c := _code
	_mutex.unlock()
	if c == "":
		c = Baked.code_key(["res://world/plots/plot_dress_static.gd"])
		_mutex.lock()
		_code = c
		_mutex.unlock()
	return c


## The key of a tile's entry: the code key and the md5 of its plots file.
static func key_of(path: String) -> String:
	return Baked.key_of(code(), [FileAccess.get_md5(path)])


## A tile's still part, read from the store or built (and written back); {} when the file is missing or not a record.
static func of(folder: String, tid: String) -> Dictionary:
	var path := folder + "plots/%s.json" % tid
	if not FileAccess.file_exists(path):
		return {}
	var got: Variant = Baked.cached(store_of(folder), tid, key_of(path), func() -> Dictionary: return build_file(path))
	return got if got is Dictionary else {}


## The still part of a plots file (built in script). {} when it is not a record.
static func build_file(path: String) -> Dictionary:
	var rec: Variant = JSON.parse_string(FileAccess.get_file_as_string(path))
	return build(rec) if rec is Dictionary else {}


## The still part of a tile record: {far, near: [[material key, surface arrays]], paint: surface arrays or [],
## farTris, nearTris, paintTris, walls (count), walk (the Chowk's walk solids), vehicles: the parked records
## [kind, x, y, z, yaw, v] in file order}. Pure (reads the primitive caches PlotKit.warm filled).
static func build(rec: Dictionary) -> Dictionary:
	var far := Geo.Sink.new()
	var near := Geo.Sink.new()
	# walls, posts, plinths and site props never meet at a bare right angle (P2-083 step 2)
	far.soft = true
	near.soft = true
	# no two faces in one plane where the small props meet (P2-076 round 3, mesh_finish.gd); the far sink (walls, posts,
	# large props) is not finished here (150 to 250 ms a dense tile), its overlaps held to a recorded count in
	# test_mesh_finish.gd until the walls are built to meet (P2-076 follow-up)
	far.finishing = false
	near.finishing = true
	var q_far := {}
	var q_near := {}
	var walls := 0
	var walk := []
	var vehicles := []
	for w: Array in rec.get("w", []):
		var flat: Array = w[1]
		var pts := PackedVector3Array()
		for k in range(0, flat.size() - 2, 3):
			pts.append(Vector3(float(flat[k]), float(flat[k + 1]), float(flat[k + 2])))
		if pts.size() < 2:
			continue
		# the finish draw the generator gave the whole street side (one style per street), else one from the place
		var v := float(w[2]) if w.size() > 2 else fposmod(sin(pts[0].x * 12.9898 + pts[0].z * 78.233) * 43758.5453, 1.0)
		PlotKit.wall(far, q_far, str(w[0]), pts, v)
		walls += 1
		if str(w[0]) == "strip_chowk":
			walk.append_array(PlotKit.Walk.walk_solids(pts))  # solid (P2-310)
	for p: Array in rec.get("p", []):
		var k := str(p[0])
		if PlotKit.VEHICLES.has(k):
			vehicles.append(p)
			continue
		var xf := Transform3D(Basis(Vector3.UP, float(p[4])), Vector3(float(p[1]), float(p[2]), float(p[3])))
		var s: Geo.Sink = near if k in SMALL else far
		s.push(xf)
		PlotKit.prop(s, q_near if k in SMALL else q_far, k, float(p[5]))
		s.pop()
	var paint := PlotKit.Quads.new()
	for l: Array in rec.get("l", []):
		var a := Vector3(float(l[0]), float(l[1]) + 0.012, float(l[2]))
		var b := Vector3(float(l[3]), float(l[4]) + 0.012, float(l[5]))
		var d := Vector3(b.x - a.x, 0, b.z - a.z)
		var len := d.length()
		if len < 0.1:
			continue
		var side := Vector3(-d.z, 0, d.x) / len * 0.05
		var col := Color("#f2f0e8") if int(l[6]) == 0 else Color("#e8c23a")
		# wound so the face looks up (Quads.quad: counter-clockwise seen from the normal's side)
		paint.quad(a + side, b + side, b - side, a - side, Vector2(0, 0), Vector2(len, 0), Vector2(len, 1), Vector2(0, 1), col)
	return {"far": surfaces(far, q_far), "near": surfaces(near, q_near), "farTris": tris(far, q_far), "nearTris": tris(near, q_near),
		"paint": Finish.finish(paint.arrays(), PackedInt32Array(), {"weld": false}).arrays if not paint.empty() else [],
		"paintTris": paint.i.size() / 3, "walls": walls, "walk": walk, "vehicles": vehicles}


## A sink and its quads as [[material key, surface arrays]] in the order Sink.to_mesh and the quads add them (the
## sink's keys sorted, then the quads'). Pure.
static func surfaces(s: Geo.Sink, q: Dictionary) -> Array:
	var out := []
	if s.vertex_count() == 0 and q.is_empty():
		return out
	var keys := s.batches.keys()
	keys.sort()
	for k: String in keys:
		var b = s.batches[k]
		if b.verts.is_empty():
			continue
		out.append([k, Finish.finish(b.arrays(), PackedInt32Array(), {"weld": false}).arrays if s.finishing else b.arrays()])
	for k: String in q:
		var quads: PlotKit.Quads = q[k]
		if quads.empty():
			continue
		out.append([k, Finish.finish(quads.arrays(), PackedInt32Array(), {"weld": false}).arrays])
	return out


## Triangles of a sink and its quads.
static func tris(s: Geo.Sink, q: Dictionary) -> int:
	var n := 0
	for k: String in s.batches:
		n += s.batches[k].idx.size() / 3
	for k: String in q:
		n += (q[k] as PlotKit.Quads).i.size() / 3
	return n


## One ArrayMesh of [[material key, surface arrays]] with the materials by key, or null for none.
static func mesh_of(surfs: Array, materials: Dictionary) -> ArrayMesh:
	if surfs.is_empty():
		return null
	var mesh := ArrayMesh.new()
	for s: Array in surfs:
		mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, s[1])
		mesh.surface_set_material(mesh.get_surface_count() - 1, materials.get(s[0]))
	return mesh
