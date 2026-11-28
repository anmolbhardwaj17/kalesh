## The infrastructure kits (P2-034, game/world/infra/): every record kind of infra.json builds in its group, every
## vertex is finite, a pier's sides face away from its centre, a deck's underside faces down, the near level holds
## the small parts, and a tile of the test block builds inside its budget.
extends RefCounted

const InfraKit := preload("res://world/infra/infra_kit.gd")
const KitMesh := preload("res://world/landmarks/kit_mesh.gd")

var t
var tree: SceneTree


static func records() -> Dictionary:
	var edge := []
	var soffit := []
	var track := []
	var metro := []
	var twall := []
	var topen := []
	var tceil := []
	for k in 6:
		var x := 100.0 + k * 10.0
		edge.append_array([x, 210.0, 50.0, 210.9, 208.8, 0.0, 1.0])
		soffit.append_array([x, 208.8, 50.0, x, 208.8, 39.0])
		track.append_array([x, 200.3, 80.0, 200.0, 0])
		metro.append_array([x, 212.0, 120.0, 200.0])
		# a tunnel 7 m under the ground: the left wall (outward +z), its ceiling; an open ramp wall beside it
		twall.append_array([x, 200.0, 210.0, 205.5, 207.2, 0.0, 1.0])
		topen.append_array([x, 200.0 + k * 0.3, 230.0, 207.3, 206.4, 0.0, 1.0])
		tceil.append_array([x, 205.5, 210.0, x, 205.5, 200.0])
	return {
		"edges": [{"v": "FLY-T1", "k": "d", "p": edge}, {"v": "FLY-B1", "k": "d", "p": edge}, {"v": "FLY-R1", "k": "f", "p": edge}, {"v": "BRI-Y1", "k": "d", "p": edge}, {"v": "FOB-B4", "k": "d", "p": edge}],
		"soffits": [{"v": "FLY-T1", "p": soffit}, {"v": "FLY-B1", "p": soffit}],
		"faces": [{"v": "FLY-T1", "p": [100, 210, 50, 100, 210, 39, 100, 200, 39, 100, 200, 50]}],
		"piers": [
			{"v": "FLY-T1", "x": 120.0, "z": 45.0, "y0": 199.0, "y1": 208.8, "dx": 1.0, "dz": 0.0, "w": 6.6, "d": 11.0, "s": "twin"},
			{"v": "FLY-B1", "x": 130.0, "z": 45.0, "y0": 199.0, "y1": 208.8, "dx": 1.0, "dz": 0.0, "w": 6.6, "d": 11.0, "s": "single"},
			{"v": "FLY-R1", "x": 140.0, "z": 45.0, "y0": 199.0, "y1": 208.8, "dx": 1.0, "dz": 0.0, "w": 3.0, "d": 5.0, "s": "round"},
			{"v": "BRI-Y1", "x": 150.0, "z": 45.0, "y0": 199.0, "y1": 208.8, "dx": 1.0, "dz": 0.0, "w": 6.6, "d": 11.0, "s": "wall"},
			{"v": "MET-VB1", "x": 110.0, "z": 120.0, "y0": 199.0, "y1": 209.45, "dx": 1.0, "dz": 0.0, "w": 1.6, "d": 9.5, "s": "round", "r": 0.8},
			{"v": "FOB-B4", "x": 110.0, "z": 140.0, "y0": 199.5, "y1": 205.5, "dx": 1.0, "dz": 0.0, "w": 0.7, "d": 3.2, "s": "round", "r": 0.35},
			{"v": "RBR-U1", "x": 110.0, "z": 160.0, "y0": 199.0, "y1": 203.0, "dx": 1.0, "dz": 0.0, "w": 5.0, "d": 5.5, "s": "wall"},
		],
		"tracks": [{"v": "RAIL-BG", "b": 0, "p": track}, {"v": "RBR-Y1", "b": 1, "p": track}],
		"masts": [{"x": 110.0, "y": 200.0, "z": 83.1, "dx": 1.0, "dz": 0.0, "reach": -3.1, "wire": 206.2}],
		"platforms": [{"v": "RAIL-PLAT", "r": [100.0, 90.0, 180.0, 90.0, 180.0, 96.0, 100.0, 96.0], "a": [100.0, 93.0, 180.0, 93.0], "h": 201.1, "g": 199.7, "roof": 1}],
		"metro": [{"v": "MET-VB1", "twin": 1, "p": metro}],
		"fobs": [{"v": "FOB-B3", "w": 5.0, "h": 206.5, "p": [100.0, 140.0, 140.0, 140.0], "stairs": [[100.0, 140.0, -1.0, 0.0, 6.5]]}],
		"twalls": [{"v": "TUN-T1", "r": 1, "pp": 0, "s0": 0.0, "p": twall}, {"v": "TUN-T1", "r": 0, "pp": 1, "s0": 0.0, "p": topen}, {"v": "UND-U1", "r": 1, "pp": 0, "s0": 12.0, "p": twall}],
		"tceils": [{"v": "TUN-T1", "s0": 0.0, "p": tceil}, {"v": "TUN-T3", "s0": 0.0, "p": tceil}],
		"theads": [{"v": "TUN-T1", "a": [100.0, 210.0], "b": [100.0, 200.0], "y0": 205.5, "y1": 207.3, "road": 0, "n": [-1.0, 0.0], "name": "Pragati Maidan Tunnel", "floor": 200.0}],
		"tdrains": [{"v": "TUN-T1", "a": [104.0, 200.01, 210.0], "b": [104.0, 200.01, 200.0]}],
	}


func test_every_kind_builds_in_its_group_with_finite_vertices() -> void:
	var out := InfraKit.build(records(), Vector3(0, 195, 0))
	for g: String in InfraKit.GROUPS:
		var n := int(out[g].base.triangles)
		t.ok(n > 0, "group %s builds a base level (%d triangles)" % [g, n])
		t.ok(int(out[g].near.triangles) > 0, "group %s builds a near level" % g)
		for level: String in ["base", "near"]:
			for k: String in out[g][level].arrays_of("main"):
				var v: PackedVector3Array = out[g][level].arrays_of("main")[k][Mesh.ARRAY_VERTEX]
				var bad := 0
				for p in v:
					if not (is_finite(p.x) and is_finite(p.y) and is_finite(p.z)):
						bad += 1
				t.ok(bad == 0, "%s %s %s: every vertex is finite (%d bad)" % [g, level, k, bad])
	t.ok(int(out.triangles) < 200000, "the sample builds in under 200,000 triangles (%d)" % int(out.triangles))


func test_a_piers_sides_face_away_from_it_and_a_soffit_faces_down() -> void:
	var recs := {"piers": [{"v": "FLY-B1", "x": 0.0, "z": 0.0, "y0": 0.0, "y1": 10.0, "dx": 1.0, "dz": 0.0, "w": 6.6, "d": 11.0, "s": "single"}]}
	var out := InfraKit.build(recs, Vector3.ZERO)
	var a: Array = out.road.base.arrays_of("main")["matte"]
	var v: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
	var n: PackedVector3Array = a[Mesh.ARRAY_NORMAL]
	var away := 0
	var sides := 0
	for i in v.size():
		if absf(n[i].y) > 0.5 or v[i].y > 8.0:
			continue
		sides += 1
		if Vector2(v[i].x, v[i].z).dot(Vector2(n[i].x, n[i].z)) > 0.0:
			away += 1
	t.ok(sides > 0 and away == sides, "the column's sides face away from it (%d of %d)" % [away, sides])
	var soffit := []
	for k in 3:
		soffit.append_array([k * 10.0, 5.0, 0.0, k * 10.0, 5.0, 10.0])
	out = InfraKit.build({"soffits": [{"v": "FLY-B1", "p": soffit}]}, Vector3.ZERO)
	a = out.road.base.arrays_of("main")["matte"]
	n = a[Mesh.ARRAY_NORMAL]
	var down := 0
	for q in n:
		if q.y < 0.0:
			down += 1
	t.ok(down * 10 >= n.size() * 6, "the box soffit faces down or out, never into the deck (%d of %d normals down)" % [down, n.size()])


## P2-032: a tunnel's ceiling faces down, its walls face the road, its lamps glow, and its mouth carries the name.
func test_a_tunnel_ceiling_faces_down_its_walls_face_the_road_and_the_mouth_has_its_name() -> void:
	var out := InfraKit.build(records(), Vector3.ZERO)
	var base: Dictionary = out.tunnel.base.arrays_of("main")
	t.ok(base.has("glow"), "the lamps at the mouth are in the glow material")
	t.ok(base.has("tunnel_glow"), "the strip lines inside are in the tunnel's own glow material")
	# the inside of a roofed stretch is lit by the strip lines (tunnel_lit.gdshader: the walls, the soffit, the road
	# and the fittings each on their surface), the open walls satin or matte
	for key: String in ["tunnel_wall", "tunnel_soffit"]:
		t.ok(base.has(key), "the inside of the tunnel has its %s surface" % key)
		if base.has(key):
			t.ok(base[key][Mesh.ARRAY_TEX_UV] != null and base[key][Mesh.ARRAY_CUSTOM0] != null, "%s carries the shader's UV and the strip vectors" % key)
	var v := PackedVector3Array()
	var nrm := PackedVector3Array()
	for key: String in ["matte", "satin", "tunnel_lit", "tunnel_wall", "tunnel_soffit"]:
		if not base.has(key):
			continue
		var arr: Array = base[key]
		v.append_array(arr[Mesh.ARRAY_VERTEX])
		nrm.append_array(arr[Mesh.ARRAY_NORMAL])
	var ceiling_down := 0
	var ceiling_up := 0
	var wall_in := 0
	var wall_out := 0
	for i in v.size():
		var p := v[i]
		var nn := nrm[i]
		# the ceiling: flat at 205.5 between z 200 and 210, x 100 to 150
		if absf(p.y - 205.5) < 0.01 and p.z > 199.9 and p.z < 210.1 and absf(nn.y) > 0.9:
			if nn.y < 0.0:
				ceiling_down += 1
			else:
				ceiling_up += 1
		# the roofed left wall at z 210 (outward +z): its face looks into the road (-z)
		if absf(p.z - 210.0) < 0.001 and p.y > 199.9 and p.y < 205.6 and absf(nn.z) > 0.9:
			if nn.z < 0.0:
				wall_in += 1
			else:
				wall_out += 1
	t.ok(ceiling_down > 0 and ceiling_up == 0, "the ceiling faces down (%d down, %d up)" % [ceiling_down, ceiling_up])
	t.ok(wall_in > 0 and wall_out == 0, "the tunnel wall faces the road (%d in, %d out)" % [wall_in, wall_out])
	var labels: Array = out.labels
	t.ok(labels.size() == 1 and str(labels[0].text) == "PRAGATI MAIDAN TUNNEL", "the mouth carries the tunnel's name (%s)" % str(labels))
	t.ok(int(out.tunnel.near.triangles) > 500, "the mural, trays, fans and fittings are in the near level (%d triangles)" % int(out.tunnel.near.triangles))


func test_a_tile_of_the_test_block_builds_inside_its_budget() -> void:
	var f := "res://world/test_tiles/infra.json"
	if not FileAccess.file_exists(f):
		t.ok(true, "no infra.json in the test block (skipped)")
		return
	var parsed: Variant = JSON.parse_string(FileAccess.get_file_as_string(f))
	var tiles: Dictionary = parsed.tiles
	t.ok(tiles.has("9_-5"), "the test block's ITO tile has kit records")
	var t0 := Time.get_ticks_msec()
	var out := InfraKit.build(tiles.get("9_-5", {}), Vector3(2250, 200, -1250))
	var ms := Time.get_ticks_msec() - t0
	t.ok(int(out.triangles) > 1000 and int(out.triangles) < 400000, "the ITO tile builds %d triangles (1,000 to 400,000)" % int(out.triangles))
	t.less(float(ms), 1500.0, "the ITO tile builds in under 1.5 s on one thread (%d ms)" % ms)


## P2-074: two roofed wall runs that start back to back 0.4 m apart (a fork nose, like the one north of the Pragati
## Maidan tunnel at 1667, -248) get an end cap across the gap from the road to the wall tops, facing the bore they
## come out of, with hazard bands at its foot; walls that only face each other across a road get none.
func test_a_fork_nose_is_capped_and_the_slit_to_the_sky_is_closed() -> void:
	const Tunnel := preload("res://world/infra/kit_tunnel_nose.gd")
	const KitMesh := preload("res://world/landmarks/kit_mesh.gd")
	# the left branch's right wall (outward +x) and the right branch's left wall (outward -x), both running north (-z)
	var a := {"v": "TUN-T1", "r": 1, "s0": 0.0, "p": [0.0, 0.0, 0.0, 5.3, 7.2, 1.0, 0.0, 0.0, 0.0, -20.0, 5.3, 7.2, 1.0, 0.0]}
	var b := {"v": "TUN-T3", "r": 1, "s0": 0.0, "p": [0.4, 0.0, 0.0, 5.3, 7.2, -1.0, 0.0, 3.0, 0.0, -20.0, 5.3, 7.2, -1.0, 0.0]}
	var m := KitMesh.new()
	var made := Tunnel.noses(m, [a, b])
	t.ok(made == 1, "one nose cap between the two wall ends (%d)" % made)
	var arr: Dictionary = m.arrays_of("main")
	var v := PackedVector3Array()
	var nrm := PackedVector3Array()
	for key: String in ["tunnel_lit", "tunnel_wall"]:
		if arr.has(key):
			v.append_array(arr[key][Mesh.ARRAY_VERTEX])
			nrm.append_array(arr[key][Mesh.ARRAY_NORMAL])
	var lo := INF
	var hi := -INF
	var facing := 0
	for i in v.size():
		if absf(v[i].z) < 0.01:
			lo = minf(lo, v[i].y)
			hi = maxf(hi, v[i].y)
			if nrm[i].z > 0.9:
				facing += 1
	t.ok(lo <= 0.0 and hi >= 5.29, "the cap closes the gap from the road (%.2f) to the wall tops (%.2f)" % [lo, hi])
	t.ok(facing > 0 and facing == v.size(), "the cap faces the bore the walls come out of, +z (%d of %d)" % [facing, v.size()])
	t.ok(arr.has("tunnel_lit") and arr.has("matte"), "hazard bands at its foot and a lid over the gap")
	# two walls facing each other across a road (normals toward each other) are no nose
	var c := {"v": "TUN-T1", "r": 1, "s0": 0.0, "p": [0.0, 0.0, 0.0, 5.3, 7.2, -1.0, 0.0, 0.0, 0.0, -20.0, 5.3, 7.2, -1.0, 0.0]}
	var d := {"v": "TUN-T1", "r": 1, "s0": 0.0, "p": [1.0, 0.0, 0.0, 5.3, 7.2, 1.0, 0.0, 1.0, 0.0, -20.0, 5.3, 7.2, 1.0, 0.0]}
	t.ok(Tunnel.noses(KitMesh.new(), [c, d]) == 0, "walls facing each other across a road get no cap")


## P2-074: the marigold garlands hang in loops under their channel (every point under it, the loops reaching the sag),
## and the service tunnels' exit signs are smaller than the road tunnels'.
func test_garlands_hang_in_loops_and_service_exit_signs_are_small() -> void:
	const Services := preload("res://world/infra/kit_tunnel_services.gd")
	const KitMesh := preload("res://world/landmarks/kit_mesh.gd")
	var m := KitMesh.new()
	m.use("main", "tunnel_lit")
	Services.garland(m, Vector3(0, 5, 0), Vector3(8, 5, 0), 5, 0.5, 0.0, 3)
	var v: PackedVector3Array = m.arrays_of("main")["tunnel_lit"][Mesh.ARRAY_VERTEX]
	var top := -INF
	var low := INF
	for p in v:
		top = maxf(top, p.y)
		low = minf(low, p.y)
	t.ok(top <= 5.0 + Services.GARLAND_R_M + 1e-3, "the garland hangs from its channel, never over it (%.3f)" % top)
	t.ok(low < 4.55 and low > 4.4, "its loops hang about 0.5 m (lowest %.2f)" % low)
	var sizes := []
	for k: float in [1.0, Services.EXIT_SMALL]:
		var s := KitMesh.new()
		Services.exit_sign(s, Vector3.ZERO, Vector3(0, 0, 1), Vector3(1, 0, 0), k)
		var w := 0.0
		for key: String in s.arrays_of("main"):
			for p: Vector3 in s.arrays_of("main")[key][Mesh.ARRAY_VERTEX]:
				w = maxf(w, absf(p.x))
		sizes.append(w * 2.0)
	t.ok(sizes[1] < 0.5 and sizes[0] > 0.7, "a service tunnel's exit sign is %.2f m long, a road tunnel's %.2f m" % [sizes[1], sizes[0]])


## P2-189: the plan grids that made the tunnel passes cheap give the same answers as looking through every segment:
## the road height and walkway width under a ceiling corner (kit_tunnel_paint.gd line_index) and the two strip lines
## that light a point (kit_tunnel_light.gd pick_cells), for random lines and points.
func test_the_tunnel_grids_answer_like_a_full_search() -> void:
	const Paint := preload("res://world/infra/kit_tunnel_paint.gd")
	const Light := preload("res://world/infra/kit_tunnel_light.gd")
	var rng := RandomNumberGenerator.new()
	rng.seed = 189
	var lines := []
	for l in 12:
		var p := []
		var at := Vector3(rng.randf_range(0, 120), rng.randf_range(0, 3), rng.randf_range(0, 120))
		for k in 8:
			p.append_array([at.x, at.y, at.z])
			at += Vector3(rng.randf_range(-9, 9), rng.randf_range(-0.3, 0.3), rng.randf_range(-9, 9))
		lines.append({"p": p, "m": 3 if l % 3 == 0 else 1})
	var idx := Paint.line_index(lines)
	var all_s := PackedInt32Array(range(idx.segs.size()))
	var all_e := PackedInt32Array(range(idx.edges.size()))
	var same := 0
	var hits := 0
	for n in 400:
		var q := Vector3(rng.randf_range(-20, 140), rng.randf_range(4, 12), rng.randf_range(-20, 140))
		var y1 := Paint._road_y(idx.segs, q.x, q.z, q.y, all_s)
		var y2 := Paint._road_y(idx.segs, q.x, q.z, q.y, idx.sgrid.get(Paint._cell(q.x, q.z), PackedInt32Array()))
		var w1 := Paint._walkway(idx.edges, q, q.y, all_e)
		var w2 := Paint._walkway(idx.edges, q, q.y, idx.egrid.get(Paint._cell(q.x, q.z), PackedInt32Array()))
		if (y1 == y2 or (is_nan(y1) and is_nan(y2))) and (w1 == w2 or (is_nan(w1) and is_nan(w2))):
			same += 1
		if not is_nan(y1):
			hits += 1
	t.ok(same == 400 and hits > 40, "road height and walkway by the grid match the full search at %d of 400 points (%d over a road)" % [same, hits])
	# strip segments: two lines per run, picked for random points and facings
	var A := PackedVector3Array()
	var D := PackedVector3Array()
	var L2 := PackedFloat32Array()
	var LINE := PackedInt32Array()
	for l in 6:
		var at := Vector3(rng.randf_range(0, 60), 6.0, rng.randf_range(0, 60))
		for k in 10:
			var d := Vector3(rng.randf_range(-6, 6), rng.randf_range(-0.2, 0.2), rng.randf_range(-6, 6))
			A.append(at)
			D.append(d)
			L2.append(d.length_squared())
			LINE.append(l)
			at += d
	var cells := Light.pick_cells(A, D)
	var all_k := PackedInt32Array(range(A.size()))
	var buf := Light._pick_buffers(6)
	var agree := 0
	var lit := 0
	for n in 400:
		var p := Vector3(rng.randf_range(-20, 80), rng.randf_range(0, 6), rng.randf_range(-20, 80))
		var nrm := Vector3(rng.randf_range(-1, 1), rng.randf_range(-1, 1), rng.randf_range(-1, 1)).normalized()
		var full := Light._pick(p, nrm, all_k, A, D, L2, LINE, buf)
		var grid := Light._pick(p, nrm, cells.get(Vector2i(floori(p.x / Light.PICK_CELL), floori(p.z / Light.PICK_CELL)), PackedInt32Array()), A, D, L2, LINE, buf)
		if full == grid:
			agree += 1
		if full[0] >= 0:
			lit += 1
	t.ok(agree == 400 and lit > 100, "the strip lines picked by the grid match the full search at %d of 400 points (%d lit)" % [agree, lit])


## P2-673: a deck lamp stands on its barrier where nothing lies over it; under another deck (a rail bridge over the road
## deck, the Loha Pul) it hangs from that deck's underside over the carriageway, its rod up to the solid face; where the
## deck over stands too low over the road (a ramp merging under a deck) it is left out. The rig's head sits under the
## kit's housing.
func test_a_deck_lamp_under_another_deck_hangs_from_it() -> void:
	const Road := preload("res://world/infra/deck_lamps.gd")
	var edge := []
	var rail := []
	for k in 8:
		var x := 100.0 + k * 20.0
		# the road deck's north edge at y 210 (barrier 0.9 m), outward -z; the carriageway to its south (+z)
		edge.append_array([x, 210.0, 50.0, 210.9, 208.6, 0.0, -1.0])
		# a rail bridge 7.5 m over the road, its track 3 m in from the edge (over the carriageway)
		rail.append_array([x, 217.5, 53.0, 205.0, 2])
	var e := {"v": "FLY-T1", "k": "d", "p": edge}
	var open := Road.lamps_of(e, [])
	t.ok(open.size() >= 3 and open.all(func(l: Array) -> bool: return not bool(l[5])), "an open deck: poles on the barrier (%d)" % open.size())
	var l0: Array = open[0]
	t.ok(absf((l0[3] as Vector3).y - (210.9 + Road.LAMP_H + 0.3 - Road.HEAD_DROP)) < 0.01 and absf((l0[3] as Vector3).z - (50.12 + Road.LAMP_ARM + 0.3)) < 0.01, "the rig's head under the pole's housing over the carriageway (%s)" % str(l0[3]))
	var ov := Road.overs({"tracks": [{"v": "RBR-U1", "b": 1, "p": rail}]})
	var hung := Road.lamps_of(e, ov)
	t.ok(hung.size() == open.size() and hung.all(func(l: Array) -> bool: return bool(l[5])), "under the rail bridge every lamp hangs (%d of %d)" % [hung.filter(func(l: Array) -> bool: return bool(l[5])).size(), open.size()])
	var h0: Array = hung[0]
	var head: Vector3 = h0[3]
	t.ok(head.y < 217.5 - Road.RAIL_BED - 0.3 and head.y > 210.0 + Road.HANG_MIN - 1.0, "the fitting hangs under the girders (head %.2f, girders' feet %.2f)" % [head.y, 217.5 - Road.RAIL_BED])
	t.ok(absf(float(h0[6]) - (217.5 - 0.12)) < 0.01, "its rod reaches the deck plate (%.2f)" % float(h0[6]))
	t.ok(float(h0[4]) < 1.0 and float(h0[4]) >= 0.45, "a lower head shines less (share %.2f)" % float(h0[4]))
	var m := KitMesh.new()
	var m2 := KitMesh.new()
	const RoadKit := preload("res://world/infra/kit_road.gd")
	RoadKit.edge(m, m2, e, ov)
	t.ok(int(m.triangles) > 0, "the kit draws the fittings (%d triangles)" % int(m.triangles))
	# a deck over only 3 m over the road: no lamp at all
	var low := []
	for k in 8:
		low.append_array([100.0 + k * 20.0, 213.0, 53.0, 205.0, 2])
	var none := Road.lamps_of(e, Road.overs({"tracks": [{"v": "RBR-U1", "b": 1, "p": low}]}))
	t.ok(none.is_empty(), "under a deck 3 m over the road no lamp stands or hangs (%d)" % none.size())


## P2-725 (owner 2026-11-28: "street lights are parallel to each other"): the two sides of a deck stand staggered half
## a spacing apart, whichever way an edge's points run, and the facing sides of twin decks too.
func test_deck_lamps_on_the_two_sides_stand_staggered() -> void:
	const Road := preload("res://world/infra/deck_lamps.gd")
	var west := []
	var east := []
	var east_back := []
	for k in 12:
		var z := -1000.0 - k * 20.0
		# a deck running north (-z), 11 m wide: its west edge faces west, its east edge east
		west.append_array([2315.0, 214.0, z, 214.9, 212.0, -1.0, 0.0])
		east.append_array([2326.0, 214.0, z, 214.9, 212.0, 1.0, 0.0])
	for k in 12:
		east_back.append_array([2326.0, 214.0, -1220.0 + k * 20.0, 214.9, 212.0, 1.0, 0.0])
	var w: Array = _lamp_zs(west)
	var e: Array = _lamp_zs(east)
	t.ok(w.size() >= 5 and e.size() >= 5, "lamps on both sides (%d, %d)" % [w.size(), e.size()])
	var worst := INF
	for a: float in w:
		for b: float in e:
			worst = minf(worst, absf(a - b))
	t.ok(absf(worst - Road.LAMP_EVERY_M * Road.STAGGER) < 0.05, "no pair across: the nearest east lamp %.2f m along from a west one (want %.1f)" % [worst, Road.LAMP_EVERY_M * Road.STAGGER])
	t.ok(_lamp_zs(east_back) == e, "an edge whose points run the other way keeps the same stations (%s, %s)" % [str(_lamp_zs(east_back)), str(e)])
	# the twin deck east of it shares the median barrier: its west edge (facing west at 2326) on the other grid
	var twin_west := []
	for k in 12:
		twin_west.append_array([2326.0, 214.0, -1000.0 - k * 20.0, 214.9, 212.0, -1.0, 0.0])
	t.ok(_lamp_zs(twin_west) == w, "the facing sides of twin decks stand staggered too")
	var gaps := []
	var even := true
	for i in range(1, w.size()):
		gaps.append(snappedf(float(w[i]) - float(w[i - 1]), 0.01))
		even = even and absf(float(gaps[-1]) - Road.LAMP_EVERY_M) < 0.05
	t.ok(even, "one side's lamps LAMP_EVERY_M apart (%s)" % str(gaps))


## The z of each deck kit lamp's pole foot of one edge's points, sorted (P2-725).
static func _lamp_zs(p: Array) -> Array:
	const Road := preload("res://world/infra/deck_lamps.gd")
	var out := []
	for l: Array in Road.lamps_of({"v": "FLY-T1", "k": "d", "p": p}, []):
		out.append(snappedf((l[1] as Vector3).z, 0.01))
	out.sort()
	return out


## P2-725 round 2 (verifier: Loha Pul poles up through the rail bed at 2717.9, -5249.7): the bake cuts a rail bridge's
## track at the tile's side, so the strip of the tile holding the pole ends 4 m short of it while the bed it carries runs
## on over the pole from the next tile. With the next tile's strips (infra.gd with_near: ov_near) the pole hangs under
## the bed; with its own tile's strips alone (the round 1 lamps) it stood through it.
func test_a_rail_bed_cut_at_the_tile_side_still_stands_over_the_pole() -> void:
	const Road := preload("res://world/infra/deck_lamps.gd")
	const Infra := preload("res://world/systems/infra.gd")
	var edge := []
	for k in 20:
		# the road deck's north edge at y 210 (barrier 0.9 m), outward -z, from x 205 east: a station at x 216
		edge.append_array([205.0 + k * 5.0, 210.0, 50.0, 210.9, 208.6, 0.0, -1.0])
	var e := {"v": "FLY-T1", "k": "d", "p": edge}
	# the rail bridge 7.5 m over the road, its track 1.9 m in from the pole's foot: this tile's piece from x 220, the
	# next tile's piece west of it to x 220
	var own := {"v": "RBR-U1", "b": 1, "p": [220.0, 217.5, 52.0, 205.0, 2, 260.0, 217.5, 52.0, 205.0, 2, 300.0, 217.5, 52.0, 205.0, 2]}
	var next := {"v": "RBR-U1", "b": 1, "p": [140.0, 217.5, 52.0, 205.0, 2, 180.0, 217.5, 52.0, 205.0, 2, 220.0, 217.5, 52.0, 205.0, 2]}
	var at216 := func(ls: Array) -> Array:
		for l: Array in ls:
			if absf((l[1] as Vector3).x - 216.0) < 0.5:
				return l
		return []
	var alone: Array = at216.call(Road.lamps_of(e, Road.overs({"tracks": [own]})))
	t.ok(not alone.is_empty() and not bool(alone[5]), "the tile's own strip alone misses the bed beside the pole at x 216 (the round 1 fault)")
	var host := Node3D.new()
	var infra: Infra = Infra.new(host, {"0_0": {"edges": [e], "tracks": [own]}, "-1_0": {"tracks": [next]}, "1_1": {"tracks": [{"v": "RBR-U1", "b": 1,
		"p": [900.0, 217.5, 900.0, 205.0, 2, 940.0, 217.5, 900.0, 205.0, 2]}]}})
	var recs := infra.with_near("0_0", {"edges": [e], "tracks": [own]})
	var near: Array = recs.get("ov_near", [])
	t.ok(near.size() == 1, "with_near brings the next tile's strip by the edges, not its farther one nor the far tile's (%d)" % near.size())
	var l: Array = at216.call(Road.lamps_of(e, Road.overs(recs)))
	t.ok(not l.is_empty() and bool(l[5]) and (l[3] as Vector3).y < 217.5 - Road.RAIL_BED, "with them the lamp at x 216 hangs under the bed (%s)" % str(l))
	t.ok(infra.with_near("-1_0", {"tracks": [next]}).get("ov_near") == null, "a tile with no edges takes no strips (its key stays)")
	infra = null
	host.free()


## P2-725 round 2: a pier of another deck beside the pole (its column 0.9 m out from the pole's foot, so a probe straight
## over the foot misses it) leaves the lamp out; a deck high over it would hang one instead.
func test_a_pier_beside_a_deck_pole_leaves_it_out() -> void:
	const Road := preload("res://world/infra/deck_lamps.gd")
	var edge := []
	for k in 20:
		edge.append_array([205.0 + k * 5.0, 210.0, 50.0, 210.9, 208.6, 0.0, -1.0])
	var e := {"v": "FLY-T1", "k": "d", "p": edge}
	var pier := {"v": "FLY-B1", "x": 216.0, "z": 49.22, "y0": 200.0, "y1": 224.0, "dx": 1.0, "dz": 0.0, "w": 1.0, "d": 10.0, "s": "round"}
	var poles := func(ls: Array) -> Array:
		return ls.filter(func(l: Array) -> bool: return absf((l[1] as Vector3).x - 216.0) < 0.5)
	t.ok((poles.call(Road.lamps_of(e, [])) as Array).size() == 1, "an open deck stands a pole at x 216")
	t.ok(is_nan(Road.under(Vector3(216.0, 210.9, 50.12), Road.overs({"piers": [pier]}), 0.4, 10.0).x), "a probe straight over the foot misses the pier 0.9 m out")
	t.ok((poles.call(Road.lamps_of(e, Road.overs({"piers": [pier]}))) as Array).is_empty(), "the pier beside it leaves the lamp out (the column's footprint meets it)")
