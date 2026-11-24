## The mesh finish of a library prop's level (P2-301, WORLD_LOGIC.md "Coplanar layers"): two faces of one model that
## overlap within a layer step of each other (4 mm, game/world/kits/layers.gd) and lie within 10 degrees of one plane
## flicker as the camera moves: a print on its sheet, a sticker on its crown, a patch on a tarp, a band on a tube, a
## bar top flush with a beam top. `faults` finds every such pair, across the level's slots and inside one slot;
## tools/assets/props_export.gd refuses to export a level with any, and test_props.gd checks every kind's builds, so a
## kind lifts its layers in its own build (one step proud of the face they cover, or a step behind it).
## Facing: two faces that look the same way fight; two that look opposite ways only when one of them is drawn from
## both sides (a slot whose kind OPTS say `cull: false`, or a slot the library always draws two sided).
extends RefCounted

## The smallest layer step (m): a layer is never nearer its face than this.
const GAP := 0.004
## What a kind lifts a layer by (m): one step and half a millimetre for the float error of the build.
const LIFT := 0.0045
## Faces within this angle of one plane (degrees) count as one plane.
const ANGLE := 10.0
## Overlaps smaller than this (m2, a few square millimetres) are edges meeting, not faces.
const MIN_AREA := 4e-6
## The library slots drawn from both sides whatever the kind says (the plot fence mesh, the foliage cards).
const TWO_SIDED := ["plot_fence", "foliage_scan"]
## Kinds built before this check whose layers are not lifted yet, with the task that lifts them (the golden polish
## batch): the exporter still writes them and the test names them. None of their faults showed in the shimmer scan of
## the golden views (P2-301); a kind leaves this list once `faults` finds none at any level. Never add a kind here.
const DEBT := {
	"billboard_scaffold": "P2-308", "bus_stop": "P2-308", "cc_kiosk_sandstone": "P2-308", "cc_planter_terracotta": "P2-308",
	"dustbin_street": "P2-308", "electric_box": "P2-308", "electric_pole": "P2-308", "kit_cables": "P2-308",
	"lamp_street_pole": "P2-308", "parked_moto": "P2-308", "plot_bench": "P2-308", "police_booth": "P2-308",
	"road_bollard": "P2-308", "sign_post": "P2-308", "tea_stall": "P2-308", "traffic_cone": "P2-308",
	"traffic_signal": "P2-308", "veg_median_shrub": "P2-308", "wall_railing": "P2-308",
}


## The two-sided slots of a kind's OPTS plus the library's own.
static func two_sided(opts: Dictionary) -> PackedStringArray:
	var out := PackedStringArray(TWO_SIDED)
	for id: String in opts:
		if opts[id] is Dictionary and (opts[id] as Dictionary).get("cull", true) == false:
			out.append(id)
	return out


## Every pair of faces of `mesh` that overlap within `gap` of each other in one plane: [{a, b (slot names), gap_mm
## (the least distance between them where they overlap, 0 where they cross), area_cm2, at: [x, y, z]}], the largest
## overlaps first, at most `limit`.
static func faults(mesh: ArrayMesh, both: PackedStringArray = PackedStringArray(), gap := GAP, limit := 40) -> Array:
	var tris := _tris(mesh)
	var cos_a := cos(deg_to_rad(ANGLE))
	var order := range(tris.size())
	order.sort_custom(func(i: int, j: int) -> bool: return (tris[i].lo as Vector3).x < (tris[j].lo as Vector3).x)
	var out := []
	for oi in order.size():
		var a: Dictionary = tris[order[oi]]
		var alo: Vector3 = a.lo - Vector3.ONE * gap
		var ahi: Vector3 = a.hi + Vector3.ONE * gap
		for oj in range(oi + 1, order.size()):
			var b: Dictionary = tris[order[oj]]
			var blo: Vector3 = b.lo
			if blo.x > ahi.x:
				break
			var bhi: Vector3 = b.hi
			if bhi.y < alo.y or blo.y > ahi.y or bhi.z < alo.z or blo.z > ahi.z or bhi.x < alo.x:
				continue
			var d: float = (a.n as Vector3).dot(b.n)
			if d < cos_a and not (d < -cos_a and (str(a.slot) in both or str(b.slot) in both)):
				continue
			var f := _pair(a, b, gap)
			if not f.is_empty():
				out.append(f)
	out.sort_custom(func(x: Dictionary, y: Dictionary) -> bool: return float(x.area_cm2) > float(y.area_cm2))
	return out.slice(0, limit)


## The level's triangles: {p: [a, b, c], n (unit, from the winding), slot, lo, hi}; degenerate ones left out.
static func _tris(mesh: ArrayMesh) -> Array:
	var out := []
	for k in mesh.get_surface_count():
		var arr := mesh.surface_get_arrays(k)
		var v: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
		var idx: PackedInt32Array = arr[Mesh.ARRAY_INDEX] if arr[Mesh.ARRAY_INDEX] != null else PackedInt32Array(range(v.size()))
		var slot := mesh.surface_get_name(k)
		for t in range(0, idx.size() - 2, 3):
			var a := v[idx[t]]
			var b := v[idx[t + 1]]
			var c := v[idx[t + 2]]
			var n := (b - a).cross(c - a)
			if n.length() < 2e-7:
				continue
			out.append({"p": [a, b, c], "n": n.normalized(), "slot": slot, "lo": a.min(b).min(c), "hi": a.max(b).max(c)})
	return out


## The fault of two near-parallel faces, or {}: b clipped to a in a's plane; where they overlap, b's height over a's
## plane along a's normal; a fault when the overlap has area and any of it lies nearer than `gap` (or the two cross).
static func _pair(a: Dictionary, b: Dictionary, gap: float) -> Dictionary:
	var n: Vector3 = a.n
	var o: Vector3 = a.p[0]
	var u := ((a.p[1] as Vector3) - o).normalized()
	var w := n.cross(u)
	var pa := PackedVector2Array()
	for p: Vector3 in a.p:
		pa.append(Vector2((p - o).dot(u), (p - o).dot(w)))
	var pb := PackedVector2Array()
	for p: Vector3 in b.p:
		pb.append(Vector2((p - o).dot(u), (p - o).dot(w)))
	var clip := Geometry2D.intersect_polygons(pa, pb)
	if clip.is_empty():
		return {}
	var nb: Vector3 = b.n
	var den := nb.dot(n)
	if absf(den) < 1e-4:
		return {}
	var db := nb.dot(b.p[0])
	var area := 0.0
	var least := INF
	var lo := INF
	var hi := -INF
	var at := Vector3.ZERO
	var count := 0
	for poly: PackedVector2Array in clip:
		var s := 0.0
		for i in poly.size():
			s += poly[i].cross(poly[(i + 1) % poly.size()])
			var p := o + u * poly[i].x + w * poly[i].y
			var h := (db - nb.dot(p)) / den
			lo = minf(lo, h)
			hi = maxf(hi, h)
			least = minf(least, absf(h))
			at += p
			count += 1
		area += absf(s) * 0.5
	if area < MIN_AREA or count == 0:
		return {}
	if lo < 0.0 and hi > 0.0:
		least = 0.0
	if least >= gap:
		return {}
	at /= count
	return {"a": a.slot, "b": b.slot, "gap_mm": snappedf(least * 1000.0, 0.1), "area_cm2": snappedf(area * 1e4, 0.01), "at": [snappedf(at.x, 0.001), snappedf(at.y, 0.001), snappedf(at.z, 0.001)]}


## One line per fault for a log: "slot a / slot b 1.2 mm 3.4 cm2 at (x, y, z)".
static func describe(f: Dictionary) -> String:
	return "%s / %s %.1f mm %.2f cm2 at (%.3f, %.3f, %.3f)" % [f.a, f.b, float(f.gap_mm), float(f.area_cm2), f.at[0], f.at[1], f.at[2]]
