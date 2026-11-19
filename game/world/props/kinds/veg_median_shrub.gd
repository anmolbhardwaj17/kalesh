## Shrub of the planted median garden (P2-155, plan PD-01 no. 6; owner photo 03, 2026-11-14): a dense low bush, about
## 0.6 m tall and 0.9 m across, of photographed leaves. Built here, not decimated from a scan: the plan's Poly Haven
## shrub_04 is four sprigs 0.22 m tall, and the bush of shrub_02 thinned to the shrub budget kept its stalks and lost
## its leaves (a few bare stems; P2-155 shots). So the leaves are that scan's own leaf image (CC0, Poly Haven shrub_02,
## cut out: tools/assets/prop_faces.mjs shrub_leaves.png): 230 cards of a leaf cluster over a dome (the bush's mass),
## each turned out from its middle with its own roll, and 270 single leaves on its skin (the detail at 1 to 3 m), over
## a few woody stems; the far level is three crossed cluster cards. Planted in beds by several, turned and scaled (BED), so no two read alike (OWNER_EYE: no box
## hedges, no rows). The leaves move in the city's one wind and carry Delhi dust (foliage_scan).
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const SOURCE := "code_model"
const LOD_M := [22.0, 55.0, 120.0]
const SHADOW := [true, false, false]
const OPTS := {"foliage_scan": {"tint": Color(0.86, 0.98, 0.8)}, "bark_scan": {}}
const IMAGES := {"foliage_scan": "shrub_leaves.png", "bark_scan": "shrub_bark.png"}
## How a bed plants it: the count per square metre and the spread of scale (asset library scaleRange 0.8 to 1.2).
const BED := {"per_m2": 2.2, "scale": [0.8, 1.2]}
const R := 0.45
const H := 0.62
## The leaf picture (u 0 to 0.25 of the atlas, tip at the top) and the cluster (u 0.25 to 1).
const LEAF_UV := Rect2(0.0, 0.0, 0.25, 1.0)
const CLUSTER_UV := Rect2(0.25, 0.0, 0.75, 1.0)


static func build(lod: int) -> PM:
	var m := PM.new()
	var rng := RandomNumberGenerator.new()
	rng.seed = 6
	if lod == 2:
		m.use("foliage_scan")
		for k in 3:
			var a := PI * float(k) / 3.0
			var d := Vector3(cos(a), 0.0, sin(a)) * R
			m.picture(-d + Vector3(0, 0.0, 0), d, d + Vector3(0, H, 0), -d + Vector3(0, H, 0), Vector3(sin(a), 0.0, -cos(a)), CLUSTER_UV)
		return m
	# a few woody stems from the foot into the crown
	m.use("bark_scan")
	for k in (6 if lod == 0 else 3):
		var a := TAU * float(k) / 6.0 + rng.randf_range(-0.3, 0.3)
		var out := Vector3(cos(a), 0.0, sin(a))
		m.tube(PackedVector3Array([Vector3.ZERO + out * 0.02, out * 0.12 + Vector3(0, 0.22, 0), out * 0.24 + Vector3(0, H * 0.75, 0)]), 0.008, 3, false)
	# the crown: leaf cluster cards over the dome (the mass of the bush), each turned out from the middle with its
	# own roll, and single leaves on top of them (the near detail)
	m.use("foliage_scan")
	var cards := 230 if lod == 0 else 110
	for i in cards:
		var p := _on_dome(rng, 0.55, 0.95)
		var outv := Vector3(p.x / R, p.y / H, p.z / R).normalized()
		var nrm := (outv + Vector3(rng.randf_range(-0.35, 0.35), rng.randf_range(-0.1, 0.35), rng.randf_range(-0.35, 0.35))).normalized()
		var side := nrm.cross(Vector3.UP).normalized() if absf(nrm.y) < 0.95 else Vector3.RIGHT
		var up := side.cross(nrm).normalized()
		var roll := rng.randf_range(-0.6, 0.6)
		var sd := side.rotated(nrm, roll)
		var ud := up.rotated(nrm, roll)
		var size := rng.randf_range(0.2, 0.3) * (1.0 if lod == 0 else 1.35)
		var q := [-sd * size * 0.75 - ud * size * 0.5, sd * size * 0.75 - ud * size * 0.5, sd * size * 0.75 + ud * size * 0.5, -sd * size * 0.75 + ud * size * 0.5]
		# no card under the soil: lift a low one until its lowest corner is on it
		var low := INF
		for v: Vector3 in q:
			low = minf(low, v.y)
		var c := Vector3(p.x, maxf(p.y, 0.01 - low), p.z)
		m.picture(c + (q[0] as Vector3), c + (q[1] as Vector3), c + (q[2] as Vector3), c + (q[3] as Vector3), nrm, CLUSTER_UV)
	if lod == 0:
		for i in 270:
			var p := _on_dome(rng, 0.9, 1.04)
			var outv := Vector3(p.x / R, p.y / H, p.z / R).normalized()
			# a leaf lies along the bush's skin (a tangent, tipped out a little), not sticking out of it
			var tangent := outv.cross(Vector3(rng.randf_range(-1.0, 1.0), rng.randf_range(-0.3, 1.0), rng.randf_range(-1.0, 1.0))).normalized()
			var up := (tangent + outv * 0.3).normalized()
			var side := up.cross(outv).normalized()
			if side.length_squared() < 0.01:
				side = Vector3.RIGHT
			var nrm := side.cross(up).normalized()
			var length := rng.randf_range(0.07, 0.1)
			var w := length * 0.27
			var base := p - up * length * 0.15
			m.picture(base - side * w * 0.5, base + side * w * 0.5, base + side * w * 0.5 + up * length, base - side * w * 0.5 + up * length, nrm, LEAF_UV)
	return m


## A point on the bush's dome (denser toward the top), between `a` and `b` of the way out from its middle.
static func _on_dome(rng: RandomNumberGenerator, a: float, b: float) -> Vector3:
	var az := TAU * rng.randf()
	var el := asin(clampf(sqrt(rng.randf()), 0.0, 1.0))
	var shell := rng.randf_range(a, b)
	var p := Vector3(cos(az) * cos(el) * R, sin(el) * H, sin(az) * cos(el) * R) * shell
	p.y = maxf(p.y, 0.05)
	return p
