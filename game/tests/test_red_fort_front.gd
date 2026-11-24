## The Red Fort's front (P2-311, owner note 2026-11-22: "the way it looks from front is not correct"): on the baked
## landmark file, the Lahori Gate's pad is where the registry's facts put it (north is -Z: the gate lies west of the
## fort's middle at the facts' bearing and distance), the gate is built on that pad (its foot within 1.5 m of the
## pad's outer edge and middle, its width within 10 percent of the pad's), no 33 m wall stands over its barbican, the
## barbican is built at its own height, and the whole fort keeps the hero rule on the real kit.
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
			crest = float(b.top) + float(gates[k].h) * Gate.BARBICAN_SHARE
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
