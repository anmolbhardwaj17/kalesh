## The Red Fort's front (P2-311, owner note 2026-11-22: "the way it looks from front is not correct"): on the baked
## landmark file, the Lahori Gate's pad is where the registry's facts put it (north is -Z: the gate lies west of the
## fort's middle at the facts' bearing and distance), the gate is built on that pad (its foot within 1.5 m of the
## pad's outer edge and middle, its width within 10 percent of the pad's), no 33 m wall stands over its barbican, the
## barbican is built at its own height, and the whole fort keeps the hero rule on the real kit. Round 2: the city wall
## rises out of the dry moat (its crest 21 m over the forecourt, the registry's facts), and the gate the look floodlights
## has its lamps drawn where the light is. P2-440: the moat is the dated photos' shallow grass ditch (2.5 m, the facts'),
## a low coping on its outer bank, a red revetment at the wall's foot; the fort stands at its registry position.
extends RefCounted

const KitBuild := preload("res://world/landmarks/kit_build.gd")
const KitMesh := preload("res://world/landmarks/kit_mesh.gd")
const Gate := preload("res://world/landmarks/recipes/red_fort_gate.gd")

## Metres per degree of latitude and of longitude at the equator (a local flat projection over 300 m).
const M_LAT := 110574.0
const M_LON := 111320.0
## The stated tolerances: the pad within 3 m and 3 degrees of the facts, the built gate within 1.5 m and 10 percent.
const PAD_M := 3.0
const BEARING_DEG := 3.0
const GATE_M := 1.5
const GATE_W := 0.10
## The wall's crest over the forecourt in the dated photo pd01_day_p2 (2023-11-29), and how far off the game may be.
const CREST_M := 21.0
const CREST_TOL := 1.5
const Ground := preload("res://world/landmarks/recipes/red_fort_ground.gd")
const Moat := preload("res://world/landmarks/recipes/red_fort_moat.gd")
const Geo := preload("res://geo/projection.gd")
## P2-440: the fort's position against the registry's (m), and its footprint's area against the facts' (share).
const POS_M := 2.0
const AREA_TOL := 0.02

var t
var tree: SceneTree


func _baked() -> Dictionary:
	for dir in ["res://world/tiles/", "res://world/tiles_frame/"]:
		var doc: Variant = JSON.parse_string(FileAccess.get_file_as_string(dir + "landmarks.json"))
		if doc is Dictionary:
			for lm: Dictionary in (doc as Dictionary).get("landmarks", []):
				if str(lm.get("id", "")) == "red_fort" and lm.get("kit") is Dictionary:
					return lm
	return {}


static func _facts() -> Dictionary:
	var doc: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://../harness/data/landmarks/red_fort.json"))
	return doc if doc is Dictionary else {}


static func _centre(ring: PackedVector2Array) -> Vector2:
	var c := Vector2.ZERO
	for p in ring:
		c += p
	return c / maxf(1.0, ring.size())


func test_the_lahori_gate_pad_is_where_the_facts_put_it() -> void:
	var lm := _baked()
	var facts := _facts()
	t.ok(not lm.is_empty() and not facts.is_empty(), "the baked Red Fort and its facts file are there")
	if lm.is_empty() or facts.is_empty():
		return
	# the facts' pad in metres east and south of the registry position (x east, z south: north is -Z)
	var lat0 := float(facts.lat)
	var lon0 := float(facts.lon)
	var pad := PackedVector2Array()
	for q: Array in facts.pad.ring:
		pad.append(Vector2((float(q[1]) - lon0) * M_LON * cos(deg_to_rad(lat0)), -(float(q[0]) - lat0) * M_LAT))
	var fc := _centre(pad)
	var kit_pad := Gate._poly(lm.kit.pad.ring)
	var kc := _centre(kit_pad)
	t.ok(kc.distance_to(fc) <= PAD_M, "the baked pad's middle is %.1f m from the facts' (%.1f, %.1f), %.0f m at most" % [kc.distance_to(fc), fc.x, fc.y, PAD_M])
	var bearing := fposmod(rad_to_deg(atan2(kc.x, -kc.y)), 360.0)
	var want := fposmod(rad_to_deg(atan2(fc.x, -fc.y)), 360.0)
	t.ok(absf(bearing - want) <= BEARING_DEG and kc.x < 0.0, "the gate lies west of the fort's middle at bearing %.1f (facts %.1f)" % [bearing, want])
	t.ok(absf(float(facts.orientation.front_bearing_deg) - 270.0) < 1.0, "the facts give the front to the west (%s)" % str(facts.orientation.front_bearing_deg))


func test_the_lahori_gate_is_built_on_its_pad() -> void:
	var lm := _baked()
	if lm.is_empty():
		t.ok(false, "the baked Red Fort is there")
		return
	var gates := Gate.frames(lm.kit)
	var g: Dictionary = {}
	for f: Dictionary in gates:
		if str(f.name).contains("Lahori"):
			g = f
	t.ok(not g.is_empty(), "the Lahori Gate has a frame")
	if g.is_empty():
		return
	var out: Vector2 = g.out
	t.ok(out.dot(Vector2(-1, 0)) > cos(deg_to_rad(10.0)), "its front looks west (out %s)" % str(out))
	var pad := Gate._poly(lm.kit.pad.ring)
	var pc := _centre(pad)
	# the pad's outer edge and its width along the wall
	var along: Vector2 = g.dir
	var lo := INF
	var hi := -INF
	var front := -INF
	for p in pad:
		lo = minf(lo, (p - pc).dot(along))
		hi = maxf(hi, (p - pc).dot(along))
		front = maxf(front, (p - pc).dot(out))
	# the built gate alone, level 0: its foot (the first 3 m) against the pad
	var m := KitMesh.new()
	m.use("gate")
	Gate.gate(m, g, 0)
	var blo := INF
	var bhi := -INF
	var bfront := -INF
	var n := 0
	for part: String in m.part_names():
		for k: String in m.arrays_of(part):
			for v: Vector3 in (m.arrays_of(part)[k][Mesh.ARRAY_VERTEX] as PackedVector3Array):
				if v.y > float(g.y) + 3.0:
					continue
				var q := Vector2(v.x, v.z) - pc
				blo = minf(blo, q.dot(along))
				bhi = maxf(bhi, q.dot(along))
				bfront = maxf(bfront, q.dot(out))
				n += 1
	t.ok(n > 0, "the gate has a foot (%d vertices)" % n)
	t.ok(absf(bfront - front) <= GATE_M, "the gate's front is %.2f m from the pad's outer edge, %.1f m at most" % [absf(bfront - front), GATE_M])
	t.ok(absf((blo + bhi) * 0.5 - (lo + hi) * 0.5) <= GATE_M, "the gate's middle is %.2f m along the wall from the pad's" % absf((blo + bhi) * 0.5 - (lo + hi) * 0.5))
	var w := hi - lo
	var bw := bhi - blo
	t.ok(absf(bw - w) / w <= GATE_W, "the gate is %.1f m wide against the pad's %.1f m (%.0f percent off, 10 at most)" % [bw, w, absf(bw - w) / w * 100.0])


func test_the_barbican_is_lower_than_the_gate_and_no_wall_stands_over_it() -> void:
	var lm := _baked()
	if lm.is_empty():
		t.ok(false, "the baked Red Fort is there")
		return
	var gates := Gate.frames(lm.kit)
	var barb := PackedVector2Array()
	var crest := 0.0
	var gk := -1
	for b: Dictionary in lm.kit.blocks:
		var k := Gate.barbican_of(b, gates)
		if k >= 0 and str(gates[k].name).contains("Lahori"):
			barb = Gate._poly(b.ring)
			crest = float(b.top) + Gate.BARBICAN_H
			gk = k
	t.ok(barb.size() >= 3, "the Lahori Gate has its barbican block")
	var runs := 0
	for run: Dictionary in lm.kit.walls:
		if Gate.barbican_run(run, gates) == gk:
			runs += 1
	t.ok(runs >= 1, "the barbican's wall run is taken out of the city wall (%d)" % runs)
	if barb.is_empty():
		return
	var r := KitBuild.build(lm)
	var l0: Dictionary = r.levels[0]
	var over := 0
	var gate_top := 0.0
	for part: String in l0.parts:
		for k: String in l0.parts[part]:
			for v: Vector3 in (l0.parts[part][k][Mesh.ARRAY_VERTEX] as PackedVector3Array):
				var q := Vector2(v.x, v.z)
				# (past the city wall's own outer foot, 6 m out of the gate's front line: the wall meets the barbican there)
				if part.begins_with("wall") and Geometry2D.is_point_in_polygon(q, barb) and (q - gates[gk].front).dot(gates[gk].out) > 6.0 and v.y > crest + 8.0:
					over += 1
				if q.distance_to(gates[gk].c) < float(gates[gk].w) * 0.6:
					gate_top = maxf(gate_top, v.y)
	t.ok(over == 0, "no wall vertex stands over the barbican higher than its crest and bank (%d)" % over)
	t.ok(gate_top > crest + 20.0, "the gate (%.1f m) rises more than 20 m over the barbican's crest (%.1f m)" % [gate_top, crest])
	t.ok(crest < float(gates[gk].h) * 0.6, "the barbican's crest (%.1f m) is lower than the city wall (%.1f m)" % [crest, gates[gk].h])
	# the hero rule on the real kit: 8 parts, 25,000 triangles a part, the far silhouette under 2,000
	t.ok((l0.parts as Dictionary).size() <= 8, "%d parts, 8 at most" % (l0.parts as Dictionary).size())
	for part: String in l0.partTriangles:
		t.ok(int(l0.partTriangles[part]) <= 25000, "part %s: %d triangles at level 0, 25,000 at most" % [part, l0.partTriangles[part]])
	t.ok(int(r.levels[3].triangles) < 2000, "far silhouette %d triangles, under 2,000" % r.levels[3].triangles)


func test_the_wall_rises_out_of_the_moat_and_the_moat_has_its_coping_and_revetment() -> void:
	var lm := _baked()
	if lm.is_empty():
		t.ok(false, "the baked Red Fort is there")
		return
	var facts := _facts()
	var moat: Variant = lm.kit.get("moat")
	t.ok(moat is Dictionary and not (moat.get("rings", []) as Array).is_empty(), "the bake cut the moat (layout fact wall_from_moat)")
	if not moat is Dictionary:
		return
	var depth := float(moat.depthM)
	t.ok(absf(depth - float(facts.extent.moat_depth_m)) < 0.01 and absf(float(moat.widthM) - float(facts.extent.moat_width_m)) < 0.01, "its depth %.1f m and width %.0f m are the facts'" % [depth, moat.widthM])
	# (P2-440, owner walk 2026-11-26: "so thin, so deep") a shallow ditch with a grass slope for its outer bank
	t.ok(depth <= 3.5, "the moat is shallow: %.1f m under the forecourt (dated photos C6, C7: about 2.5 m)" % depth)
	t.ok(absf(float(moat.get("bankM", 0.0)) - float(facts.extent.moat_bank_m)) < 0.01 and depth / float(moat.get("bankM", 1.0)) < 0.58, "its outer bank a %.1f m slope, mean %.0f degrees (a grass bank, not a wall)" % [float(moat.get("bankM", 0.0)), rad_to_deg(atan(depth / maxf(0.1, float(moat.get("bankM", 0.1)))))])
	var gates := Gate.frames(lm.kit)
	var g: Dictionary = {}
	for f: Dictionary in gates:
		if str(f.name).contains("Lahori"):
			g = f
	t.ok(absf(float(g.h) - CREST_M) <= CREST_TOL, "the wall's crest stands %.1f m over the Lahori Gate's ground (photo %.0f, within %.1f)" % [g.h, CREST_M, CREST_TOL])
	# every stretch of the west wall within 300 m of the gate: in the moat it stands on the bed, its crest at the photo's
	# height over the forecourt either way
	var in_moat := 0
	var off := 0
	var worst := 0.0
	for run: Dictionary in lm.kit.walls:
		if Gate.barbican_run(run, gates) >= 0:
			continue
		var pts: Array = run.pts
		for i in pts.size():
			var q := Vector2(float(pts[i][0]), float(pts[i][2]))
			if q.distance_to(g.front) > 300.0 or q.x > float(g.front.x) + 60.0:
				continue
			var crest := float(pts[i][1]) + float(run.h[i]) - float(g.y)
			worst = maxf(worst, absf(crest - CREST_M))
			if absf(crest - CREST_M) > CREST_TOL:
				off += 1
			if Ground.in_moat(lm.kit, q):
				in_moat += 1
				if in_moat <= 3:
					t.ok(float(pts[i][1]) < float(g.y) - depth + 1.0, "a wall point in the moat stands on its bed (%.1f m, the forecourt %.1f)" % [pts[i][1], g.y])
					t.ok(absf(float(run.h[i]) - CREST_M - depth) < 1.5, "and rises the photo's %.0f m plus the moat's depth from it (%.1f)" % [CREST_M, run.h[i]])
	t.ok(in_moat >= 4, "%d points of the west wall stand in the moat" % in_moat)
	t.ok(off == 0, "the crest stays within %.1f m of the photo's %.0f m over the forecourt (%d off, worst %.1f m)" % [CREST_TOL, CREST_M, off, worst])
	# the coping on the outer bank: drawn round the band, low (about half a metre over the ground at its edge), with
	# colliders; the 12 m retaining wall is gone
	var m := KitMesh.new()
	m.collide = true
	m.use("moat")
	var city := []
	for run: Dictionary in lm.kit.walls:
		if Gate.barbican_run(run, gates) < 0:
			city.append(run)
	Moat.moat_walls(m, lm.kit, city, 0, func(_p: Vector2) -> String: return "moat")
	t.ok(m.triangles > 0 and m.colliders.size() > 0, "the moat's coping: %d triangles, %d colliders" % [m.triangles, m.colliders.size()])
	var low := INF
	var high := -INF
	for k: String in m.arrays_of("moat"):
		for v: Vector3 in (m.arrays_of("moat")[k][Mesh.ARRAY_VERTEX] as PackedVector3Array):
			low = minf(low, v.y)
			high = maxf(high, v.y)
	# (against the band's edge, whose ground falls a few metres from the Lahori Gate to the Delhi Gate)
	var edge_lo := INF
	var edge_hi := -INF
	for mr: Array in moat.rings:
		for q: Array in mr:
			edge_lo = minf(edge_lo, float(q[1]))
			edge_hi = maxf(edge_hi, float(q[1]))
	t.ok(low >= edge_lo - Moat.COPING_SINK - 0.05 and high <= edge_hi + Moat.COPING_H + 0.15, "the coping stays at the bank's top (%.1f to %.1f m, the band's edge %.1f to %.1f): no wall down to the bed" % [low, high, edge_lo, edge_hi])
	# the revetment: the fort's level 0 draws the red wash from the wall's foot down to the bed
	var r := KitBuild.build(lm)
	var wash := 0
	var lowest := INF
	for part: String in r.levels[0].parts:
		var a: Variant = (r.levels[0].parts[part] as Dictionary).get("wash")
		if not a is Array:
			continue
		var cols: Variant = a[Mesh.ARRAY_COLOR]
		if not cols is PackedColorArray:
			continue
		var verts := a[Mesh.ARRAY_VERTEX] as PackedVector3Array
		for i in verts.size():
			if (cols[i] as Color).is_equal_approx(Moat.WASH) and verts[i].y < float(g.y):
				wash += 1
				lowest = minf(lowest, verts[i].y)
	t.ok(wash > 100, "the wall's revetment and the coping in the moat: %d washed vertices under the forecourt" % wash)
	t.ok(lowest < float(g.y) - depth, "the revetment's toe goes into the bed (%.1f m, the bed %.1f)" % [lowest, float(g.y) - depth])


## P2-440: the fort stands at its registry position (north is -Z: the registry's latitude and longitude through the
## game's projection) and its footprint is the facts file's (its area within AREA_TOL); the moat's band runs along the
## wall line the map draws (its inner edge 2 m inside it), so the map's line did not move.
func test_the_fort_stands_at_its_registry_position_and_footprint() -> void:
	var lm := _baked()
	var facts := _facts()
	if lm.is_empty() or facts.is_empty():
		t.ok(false, "the baked Red Fort and its facts file are there")
		return
	var want := Geo.geo_to_world(float(facts.lat), float(facts.lon))
	# (the tiles' block frame is the world shifted by the stage's offset, index.json `offset`)
	var pos: Array = lm.pos
	var offset := Vector2.ZERO
	var doc: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://world/tiles/index.json"))
	if doc is Dictionary and (doc as Dictionary).get("offset") is Array:
		offset = Vector2(float(doc.offset[0]), float(doc.offset[1]))
	var at := Vector2(float(pos[0]), float(pos[2])) - offset
	var miss := Vector2(want.x, want.z).distance_to(at)
	t.ok(miss <= POS_M, "the fort stands %.2f m from its registry position (%.1f, %.1f world m)" % [miss, want.x, want.z])
	t.ok(want.z < 0.0 and want.x > 0.0, "north of the origin is -Z, east +X (%.0f, %.0f)" % [want.x, want.z])
	var ring := PackedVector2Array()
	for q: Array in lm.kit.footprint:
		ring.append(Vector2(float(q[0]), float(q[1])))
	var area := absf(KitMesh._area(ring))
	var facts_area := float(facts.footprint.area_m2)
	t.ok(absf(area - facts_area) / facts_area <= AREA_TOL, "its footprint %.0f m2 against the facts' %.0f (within %.0f percent)" % [area, facts_area, AREA_TOL * 100.0])
	# the moat's inner edge stays 2 m inside the drawn wall line (moat.ts MOAT_INSIDE_M): the band follows the map's line
	var near := 0
	var all := 0
	for mr: Array in lm.kit.moat.rings:
		for q: Array in mr:
			all += 1
			var p := Vector2(float(q[0]), float(q[2]))
			for run: Dictionary in lm.kit.walls:
				var pts: Array = run.pts
				for i in pts.size() - 1:
					var d := Geometry2D.get_closest_point_to_segment(p, Vector2(float(pts[i][0]), float(pts[i][2])), Vector2(float(pts[i + 1][0]), float(pts[i + 1][2]))).distance_to(p)
					if absf(d - 2.0) < 0.6:
						near += 1
						break
	t.ok(near >= 8, "%d of the band's %d points run 2 m inside the drawn wall line" % [near, all])


func test_the_floodlit_gate_has_its_lamps() -> void:
	var lm := _baked()
	if lm.is_empty():
		t.ok(false, "the baked Red Fort is there")
		return
	var r := KitBuild.build(lm)
	var l0: Dictionary = r.levels[0]
	var gates := Gate.frames(lm.kit)
	var lit := -1
	for k in gates.size():
		if str(gates[k].name).contains("Lahori"):
			lit = k
	var name := "gate%d" % lit
	t.ok(l0.parts.has(name), "the Lahori Gate's part is %s, the one the look floodlights (landmarks.gd LIT)" % name)
	if not l0.parts.has(name):
		return
	# P2-316: the look lights the part from the lamps its recipe returns (kit_build `lamps`, stylised_b.gd
	# `_floodlight`): each stands where a lens is drawn; the forecourt's floods reach short of the gate's face (they lit
	# it through the barbican, a glow with no lamp), and floods in the courtyard light the face over the barbican's crest
	var lamps: Array = (r.get("lamps", {}) as Dictionary).get(name, [])
	t.ok(lamps.size() >= 3, "the Lahori Gate's part has its lamps (%d)" % lamps.size())
	var court := 0
	for l: Dictionary in lamps:
		var p: Vector3 = l.p
		var near := INF
		for part: String in l0.parts:
			if (l0.parts[part] as Dictionary).has("glow"):
				for v: Vector3 in (l0.parts[part]["glow"][Mesh.ARRAY_VERTEX] as PackedVector3Array):
					near = minf(near, v.distance_to(p))
		t.ok(near < 1.5, "a lamp's lens stands %.2f m from where the look lights the gate from (%.0f, %.0f)" % [near, p.x, p.z])
		var front: Vector2 = gates[lit].front
		if l.court:
			court += 1
			t.ok((l.at as Vector3).y > float(gates[lit].y) + Gate.BARBICAN_H + 2.0, "a courtyard lamp aims at the gate's face over the barbican's crest (%.1f m)" % (l.at as Vector3).y)
		else:
			t.ok(Vector2(p.x, p.z).distance_to(front) - float(l.range) > 5.0, "a forecourt lamp's reach (%.0f m) ends short of the gate's face (%.0f m off)" % [float(l.range), Vector2(p.x, p.z).distance_to(front)])
	t.ok(court >= 2, "the gate's face is lit from the courtyard in front of it (%d lamps)" % court)


## P2-316: the fort's faces give the stone their foot and their crest (kit_mesh.gd `_top`: UV.x is 1 plus the piece's
## height over its foot), so lib_surface `weather` draws the damp at the foot and the runs from the merlons; the dark
## foot band of its own is gone on level 0 (no RED_DARK face from the ground up on the wall's outer faces).
func test_the_wall_faces_carry_their_foot_and_crest() -> void:
	var lm := _baked()
	if lm.is_empty():
		t.ok(false, "the baked Red Fort is there")
		return
	var r := KitBuild.build(lm)
	var l0: Dictionary = r.levels[0]
	var framed := 0
	var tall := 0.0
	for part: String in l0.parts:
		if not (l0.parts[part] as Dictionary).has("matte"):
			continue
		var a: Array = l0.parts[part]["matte"]
		var uv: Variant = a[Mesh.ARRAY_TEX_UV]
		if not uv is PackedVector2Array:
			continue
		for u: Vector2 in (uv as PackedVector2Array):
			if u.x > 1.01:
				framed += 1
				tall = maxf(tall, u.x - 1.0)
	t.ok(framed > 1000, "the fort's stone faces carry their crest (%d vertices)" % framed)
	t.ok(tall > 20.0 and tall < 45.0, "the tallest face runs %.1f m from its foot to its crest (the wall over the moat's bed)" % tall)


## P2-360: at every level the city wall's outer faces are drawn whole from the foot to the crest. Levels 2 and 3 drew
## only the 0.6 m sunk strip of the outer face (no foot band there, and the face over the band was skipped), so from
## 2.5 km the walls between the towers showed their crest and foot lines with nothing between them. The outward facing
## wall area of each level must be at least 0.8 of its inward facing area (the inner face is drawn foot to crest).
func test_the_far_levels_draw_the_wall_faces_whole() -> void:
	var lm := _baked()
	if lm.is_empty():
		t.ok(false, "the baked Red Fort is there")
		return
	var r := KitBuild.build(lm)
	for lod in r.levels.size():
		var lv: Dictionary = r.levels[lod]
		var tris: Array = []
		var centre := Vector2.ZERO
		var n := 0
		for part: String in lv.parts:
			if not part.begins_with("wall"):
				continue
			for mat: String in lv.parts[part]:
				var a: Array = lv.parts[part][mat]
				var v: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
				var nr: PackedVector3Array = a[Mesh.ARRAY_NORMAL]
				var ix: PackedInt32Array = a[Mesh.ARRAY_INDEX]
				for k in range(0, ix.size(), 3):
					tris.append([v[ix[k]], v[ix[k + 1]], v[ix[k + 2]], nr[ix[k]] + nr[ix[k + 1]] + nr[ix[k + 2]]])
				for p: Vector3 in v:
					centre += Vector2(p.x, p.z)
					n += 1
		centre /= maxf(1.0, n)
		var outer := 0.0
		var inner := 0.0
		for tr: Array in tris:
			var nn: Vector3 = (tr[3] as Vector3).normalized()
			if absf(nn.y) > 0.5:
				continue
			var mid: Vector3 = (tr[0] + tr[1] + tr[2]) / 3.0
			var away := Vector2(mid.x, mid.z) - centre
			var area: float = ((tr[1] - tr[0]) as Vector3).cross(tr[2] - tr[0]).length() * 0.5
			var d := Vector2(nn.x, nn.z).normalized().dot(away.normalized())
			if d > 0.5:
				outer += area
			elif d < -0.5:
				inner += area
		t.ok(inner > 1000.0 and outer >= 0.8 * inner, "level %d: the wall's outer faces cover %.0f m2 against %.0f m2 inside (at least 0.8)" % [lod, outer, inner])


## P2-440 round 2 (the critic: a cream flood on the near grass bank with no lamp, "bright orange even tiles", a dark seam
## at the wall's foot, flat green banks): the floods on the moat's bed throw a small pool that ends short of the outer
## bank's toe; the revetment is the library's pitched rubble (no floor pattern) and its moulding goes down into the
## slope; the moat's ground is the rough grass bank, not the mown lawn.
func test_the_moat_floods_keep_off_the_bank_and_the_revetment_is_rubble() -> void:
	var lm := _baked()
	if lm.is_empty():
		t.ok(false, "the baked Red Fort is there")
		return
	var FL: GDScript = load("res://world/landmarks/flood_light.gd")
	var r := KitBuild.build(lm)
	# (the city wall's runs only, as moat_walls: the band's end at the barbican is a bank too)
	var gates := Gate.frames(lm.kit)
	var lines := []
	for run: Dictionary in lm.kit.walls:
		if Gate.barbican_run(run, gates) >= 0:
			continue
		var pts: Array = run.pts
		for i in pts.size() - 1:
			lines.append([Vector2(float(pts[i][0]), float(pts[i][2])), Vector2(float(pts[i + 1][0]), float(pts[i + 1][2]))])
	var tops := []
	for ring: Array in lm.kit.moat.rings:
		tops.append_array(Moat._bank_lines(ring, lines))
	var bank := float(lm.kit.moat.get("bankM", 6.0))
	var wet := 0
	var dark := 0
	var worst := INF
	for f: Array in r.get("fittings", []):
		if f.size() < 6 or float(f[5]) >= 1.0:
			continue
		wet += 1
		if float(f[4]) <= 0.0:
			# (no room on the bed: it throws no pool)
			dark += 1
			continue
		var p := Vector2((f[0] as Vector3).x, (f[0] as Vector3).z)
		var d := INF
		for line: Array in tops:
			for i in line.size() - 1:
				var a := Vector2((line[i] as Vector3).x, (line[i] as Vector3).z)
				var b := Vector2((line[i + 1] as Vector3).x, (line[i + 1] as Vector3).z)
				d = minf(d, Geometry2D.get_closest_point_to_segment(p, a, b).distance_to(p))
		# (the pool's light is gone 8 m out times its reach, flood_light.gd spill_texture)
		worst = minf(worst, d - bank - Moat.SPILL_GONE_M * float(f[5]))
	t.ok(wet - dark >= 4, "%d floods on the moat's bed throw the small pool (reach at most %.2f, share %.2f), %d near the bank none" % [wet - dark, Moat.FLOOD_REACH, Moat.FLOOD_SPILL, dark])
	t.ok(worst >= 0.0, "every moat flood's pool ends %.1f m or more short of the outer bank's toe" % worst)
	t.ok(Moat.FLOOD_SPILL <= 0.5, "a moat flood spills under half a wall flood's light (%.2f)" % Moat.FLOOD_SPILL)
	var Lib: GDScript = load("res://render/materials/material_library.gd")
	var rb: Array = Lib.FORT_WASH.get("rubble", [])
	t.ok(rb.size() == 4 and float(rb[0]) >= 0.3 and float(rb[1]) > 0.3 and float(rb[2]) > 0.0 and float(rb[3]) > 0.0, "the revetment is pitched rubble with damp, weeds and soot (%s)" % [rb])
	t.ok(Moat.WASH.v < 0.45 and Moat.WASH.s < 0.55, "its wash a darker, duller red (value %.2f, saturation %.2f)" % [Moat.WASH.v, Moat.WASH.s])
	t.ok(Moat.MOULD_BURY > 0.3, "the moulding at its head goes %.2f m down into the slope (no shadowed slot under it)" % Moat.MOULD_BURY)
	var V: GDScript = load("res://world/systems/vegetation.gd")
	var lawn := ShaderMaterial.new()
	var moat_m: ShaderMaterial = V.moat_material(lawn)
	t.ok(moat_m != lawn and float(moat_m.get_shader_parameter("wild")) == 1.0, "the moat's ground is the rough grass bank, not the mown lawn")


## P2-058 (punch row 46, "Flag on the gate is a stiff card"): the Lahori Gate's flag is its own "flag" surface at every
## level it is drawn (one_surface keeps it, landmarks.gd gives it flag_cloth.gdshader at range too), every vertex
## carries its place on the cloth (UV.x 0 to 1 along the fly; UV.y 0 to 1 on the front face, 2 to 3 on the back), and
## both faces are there in equal number, so the shader flies one sheet.
func test_the_gate_flag_is_cloth_the_wind_can_fly() -> void:
	var lm := _baked()
	if lm.is_empty():
		t.ok(false, "the baked Red Fort is there")
		return
	var r := KitBuild.build(lm)
	for lod in 3:
		var cloth: Array = []
		for part: String in (r.levels[lod].parts as Dictionary):
			var surfs: Dictionary = r.levels[lod].parts[part]
			if surfs.has("flag"):
				cloth.append(surfs["flag"])
		t.ok(cloth.size() == 1, "level %d draws one flag cloth surface (%d)" % [lod, cloth.size()])
		if cloth.size() != 1:
			continue
		var uv: Variant = cloth[0][Mesh.ARRAY_TEX_UV]
		t.ok(uv is PackedVector2Array and (uv as PackedVector2Array).size() == (cloth[0][Mesh.ARRAY_VERTEX] as PackedVector3Array).size(), "level %d: every cloth vertex has its UV" % lod)
		if not uv is PackedVector2Array:
			continue
		var front := 0
		var back := 0
		var bad := 0
		var fly := 0.0
		for p: Vector2 in (uv as PackedVector2Array):
			if p.x < -1e-4 or p.x > 1.0001:
				bad += 1
			fly = maxf(fly, p.x)
			if p.y >= -1e-4 and p.y <= 1.0001:
				front += 1
			elif p.y >= 1.9999 and p.y <= 3.0001:
				back += 1
			else:
				bad += 1
		t.ok(bad == 0, "level %d: every cloth UV is a place on the cloth (%d off)" % [lod, bad])
		t.ok(front > 0 and front == back, "level %d: both faces of the cloth (front %d, back %d vertices)" % [lod, front, back])
		t.ok(fly > 0.99, "level %d: the cloth reaches its fly (UV.x %.2f)" % [lod, fly])
