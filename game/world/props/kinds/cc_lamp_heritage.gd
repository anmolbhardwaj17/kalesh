## Chandni Chowk heritage lamp post (P2-155, plan PD-01 no. 7; P2-264 rebuilt from owner photos 01 and 02,
## 2026-11-14): a charcoal cast iron post 4.5 m to its finial: a fluted base on a plinth ring, a tapered round shaft
## with two rings, and at its head two shepherd's crook arms: each rises straight beside the post, tied to it by three
## short rungs (the photo's ladder), turns over in a smooth half circle 0.3 m across and drops to a pendant lantern
## 0.74 m out. The post ends in a collar, a ball and a spike over the arms. Each lantern: a knob and a domed cap with
## a flared brim, a band, and a milky glass globe under it (the street lamp lens shader: milky by day, warm white at
## night). The high build (`high`) has the flutes, the rounded rings and the smooth arms, baked onto the game mesh
## (BAKE): rust gathers in the flutes, the ring joints and the crook, chips on the rims; the coat is the same charcoal
## on post and arms.
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const PH := preload("res://world/props/prop_high.gd")
const SOURCE := "code_model"
const LOD_M := [30.0, 90.0, 260.0]
const SHADOW := [true, true, false]
const OPTS := {"metal_painted_dark": {"tone": Color("#2e3032"), "wear": 0.6, "contact": 1, "age": [5.0, 0.35, 0.3, 0.3],
	# its wear recipe: shoes, carts and rickshaw wheels knock the fluted base to 0.3 m, and hands (people lean on it,
	# hold it, paste and tear notices) wear the coat through to primer and iron round 1.1 m; rust in the creases
	"marks": [0.3, 0.0, 1.1, 0.0]},
	# the globes: milky glass by day (the lens shader's body colour)
	"emit_lamp_head": {"body": Color("#b9b7b0")}}
const COLLISION := {"shape": "capsule", "radius": 0.17, "height": 4.5}
const BAKE := {"lods": [0], "texel": 0.012, "scale": [3], "cage": 0.012, "ao": 0.2, "height": 0.004, "crease": 35, "curve": 220, "ground": true}
## Where the lanterns hang (the globes' centres): the night lights of a scene, and their energy and reach.
const LIGHTS := [Vector3(-0.74, 3.6, 0.0), Vector3(0.74, 3.6, 0.0)]
## P2-374: a warm white (the globes are LED behind milky glass, night_p1 2024-03-12), not the stall bulbs' amber: on the
## red sandstone of the Chowk the amber light made the night frame one warm colour (cast 0.68 at pd02_west_fronts); a
## 7.5 m reach keeps dark paving between posts 12 to 15 m apart (pool over midway 4 to 22 at 4 to 20 m). P2-565: a
## whiter LED (1.0, 0.93, 0.86): at (1.0, 0.9, 0.8) the sandstone of the Chowk mouth still read one red-orange tone.
## P2-308 (judge review 2 v04: the globes bright white discs over barely lit paving): 2.6 over 9 m, a pool round each
## post's foot (the posts 12 to 15 m apart still leave a darker band midway).
const LIGHT := {"energy": 2.6, "range": 9.0, "color": Color(1.0, 0.93, 0.86)}
const WARM := Color(1.0, 0.86, 0.64)
## The crook of an arm (x out from the post, y): the rise beside the post, the half circle, the drop to the lantern.
const ARM_X0 := 0.14
const ARM_X1 := 0.74
const ARM_Y0 := 3.8
const ARM_C := 4.16
const ARM_R := 0.3
## The rungs tying an arm's rise to the post.
const RUNGS := [3.86, 3.96, 4.06]
## The shaft [radius, y] from the base's neck to the finial's tip.
const SHAFT := [[0.07, 0.47], [0.062, 1.3], [0.075, 1.32], [0.075, 1.36], [0.06, 1.38], [0.053, 2.5], [0.066, 2.52],
	[0.066, 2.56], [0.051, 2.58], [0.046, 3.78], [0.062, 3.8], [0.062, 3.84], [0.045, 3.86], [0.045, 4.12], [0.062, 4.15],
	[0.062, 4.19], [0.03, 4.21], [0.05, 4.25], [0.052, 4.29], [0.03, 4.33], [0.012, 4.38], [0.0, 4.5]]
## A lantern [radius, y] from its knob down: the cap (iron), then the globe (glass) from the band down.
const CAP := [[0.0, 4.06], [0.016, 4.05], [0.02, 4.0], [0.055, 3.97], [0.1, 3.91], [0.14, 3.83], [0.176, 3.785], [0.18, 3.77],
	[0.168, 3.76], [0.15, 3.755], [0.15, 3.735], [0.0, 3.735]]
const GLOBE := [[0.148, 3.735], [0.16, 3.67], [0.157, 3.58], [0.135, 3.5], [0.085, 3.455], [0.0, 3.445]]


static func build(lod: int) -> PM:
	var m := PM.new()
	m.use("metal_painted_dark")
	var round_n: int = [10, 7, 5][lod]
	if lod == 0:
		m.lathe(PackedVector2Array([Vector2(0.0, 0.0), Vector2(0.17, 0.0), Vector2(0.17, 0.05), Vector2(0.155, 0.07), Vector2(0.125, 0.09)]), 12, false)
		_fluted(m, 0.13, 0.116, 0.09, 0.4, 10, false)
		m.lathe(PackedVector2Array([Vector2(0.116, 0.4), Vector2(0.1, 0.44), Vector2(0.07, 0.47)]), 12, false)
		m.lathe(_prof(SHAFT), round_n, true, 0.0, false)
	elif lod == 1:
		m.lathe(PackedVector2Array([Vector2(0.17, 0.0), Vector2(0.17, 0.06), Vector2(0.125, 0.09), Vector2(0.125, 0.4), Vector2(0.07, 0.47)]), 8, false)
		m.lathe(PackedVector2Array([Vector2(0.07, 0.47), Vector2(0.046, 3.78), Vector2(0.062, 3.82), Vector2(0.045, 3.86), Vector2(0.045, 4.15), Vector2(0.05, 4.27), Vector2(0.0, 4.5)]), round_n, true)
	else:
		m.lathe(PackedVector2Array([Vector2(0.15, 0.0), Vector2(0.12, 0.45), Vector2(0.05, 4.1), Vector2(0.0, 4.5)]), 4, false)
	var arm_n: int = [6, 4, 3][lod]
	var steps: int = [15, 6, 3][lod]
	for sx: float in [-1.0, 1.0]:
		# (each arm in the iron: the lantern before it left the glass's material on; round 3's grey arm)
		m.use("metal_painted_dark")
		m.tube(_crook(sx, steps), 0.022, arm_n, true)
		if lod == 0:
			for y: float in RUNGS:
				m.tube(PackedVector3Array([Vector3(sx * 0.04, y, 0.0), Vector3(sx * (ARM_X0 - 0.01), y, 0.0)]), 0.011, 4, false)
		_lantern(m, sx * ARM_X1, lod)
	return m


## An arm's centre line: the rise, the half circle over (in `steps`), the drop to the lantern's knob.
static func _crook(sx: float, steps: int) -> PackedVector3Array:
	var pts := PackedVector3Array([Vector3(sx * ARM_X0, ARM_Y0, 0.0)])
	var cx := (ARM_X0 + ARM_X1) * 0.5
	for k in steps + 1:
		var a := PI * (1.0 - float(k) / steps)
		pts.append(Vector3(sx * (cx + cos(a) * ARM_R), ARM_C + sin(a) * ARM_R, 0.0))
	pts.append(Vector3(sx * ARM_X1, 4.06, 0.0))
	return pts


static func _prof(rows: Array) -> PackedVector2Array:
	var out := PackedVector2Array()
	for r: Array in rows:
		out.append(Vector2(r[0], r[1]))
	return out


## A pendant lantern at x: the cap (iron, lathed down from its knob: reversed so the profile runs up the outside) and
## the milky globe in the lens material.
static func _lantern(m: PM, x: float, lod: int) -> void:
	var n: int = [12, 8, 4][lod]
	m.use("metal_painted_dark")
	m.push(Transform3D(Basis.IDENTITY, Vector3(x, 0.0, 0.0)))
	var cap := _prof(CAP)
	if lod == 1:
		cap = PackedVector2Array([Vector2(0.0, 4.06), Vector2(0.02, 4.0), Vector2(0.14, 3.83), Vector2(0.18, 3.77), Vector2(0.15, 3.735), Vector2(0.0, 3.735)])
	elif lod == 2:
		cap = PackedVector2Array([Vector2(0.0, 4.06), Vector2(0.18, 3.77), Vector2(0.0, 3.735)])
	cap.reverse()
	m.lathe(cap, n, true, 0.0, lod > 0)
	m.use("emit_lamp_head", WARM)
	var g := _prof(GLOBE) if lod == 0 else PackedVector2Array([Vector2(0.148, 3.735), Vector2(0.16, 3.62), Vector2(0.12, 3.48), Vector2(0.0, 3.445)])
	if lod == 2:
		g = PackedVector2Array([Vector2(0.148, 3.735), Vector2(0.16, 3.6), Vector2(0.0, 3.445)])
	g.reverse()
	m.lathe(g, n, true, 0.0, false)
	m.pop()


## The high-detail build (BAKE): the same post with every ring and flute turned smooth at many sides, rounded rims, the
## crooks swept smooth, the rungs, the lanterns' caps with their brims.
static func high() -> PH:
	var m := PH.new()
	m.use("metal_painted_dark")
	m.lathe(PackedVector2Array([Vector2(0.0, 0.0), Vector2(0.17, 0.0), Vector2(0.17, 0.045), Vector2(0.167, 0.055), Vector2(0.155, 0.07), Vector2(0.125, 0.09)]), 64, true, 0.0, false)
	_fluted(m, 0.13, 0.116, 0.09, 0.4, 10, false, 5)
	m.lathe(PackedVector2Array([Vector2(0.116, 0.4), Vector2(0.11, 0.425), Vector2(0.1, 0.44), Vector2(0.07, 0.47)]), 48, true, 0.0, false)
	m.lathe(_round_prof(SHAFT), 40, true, 0.0, false)
	for sx: float in [-1.0, 1.0]:
		m.use("metal_painted_dark")
		m.tube(_crook(sx, 40), 0.022, 16, true)
		for y: float in RUNGS:
			m.tube(PackedVector3Array([Vector3(sx * 0.04, y, 0.0), Vector3(sx * (ARM_X0 - 0.01), y, 0.0)]), 0.011, 10, false)
		m.push(Transform3D(Basis.IDENTITY, Vector3(sx * ARM_X1, 0.0, 0.0)))
		var cap := _round_prof(CAP)
		cap.reverse()
		m.lathe(cap, 48, true, 0.0, false)
		var g := _prof(GLOBE)
		g.reverse()
		m.lathe(g, 48, true, 0.0, false)
		m.pop()
	return m


## A profile with each corner rounded a little (a cast ring's arris): two points either side of each inner point.
static func _round_prof(rows: Array) -> PackedVector2Array:
	var p := _prof(rows)
	var out := PackedVector2Array([p[0]])
	for k in range(1, p.size() - 1):
		var a := p[k - 1]
		var b := p[k]
		var c := p[k + 1]
		var r := minf(0.004, minf((b - a).length(), (c - b).length()) * 0.3)
		out.append(b + (a - b).normalized() * r)
		out.append(b + ((a - b).normalized() + (c - b).normalized()) * r * 0.15)
		out.append(b + (c - b).normalized() * r)
	out.append(p[p.size() - 1])
	return out


## A fluted drum (cast iron): `n` round flutes between `r_out` (the fillets) and `r_in` (the bottom of each flute) from
## y0 to y1, each flute `seg` facets with smooth normals across it, a flat ring closing its top and (`foot`) its foot.
static func _fluted(m: PM, r_out: float, r_in: float, y0: float, y1: float, n: int, foot := true, seg := 1) -> void:
	var ring := PackedVector2Array()
	var per := 4 * seg
	for k in n * per:
		var t := TAU * float(k) / (n * per)
		# fillet, the flute's shoulder, its bottom, the other shoulder (a round flute at `seg` steps a quarter)
		var f := float(k % per) / per
		var depth := sin(PI * clampf((f - 0.125) / 0.75, 0.0, 1.0))
		ring.append(Vector2(cos(t), sin(t)) * lerpf(r_out, r_in, depth))
	var cnt := ring.size()
	for k in cnt:
		var a := ring[k]
		var b := ring[(k + 1) % cnt]
		var na := _ring_normal(ring, k)
		var nb := _ring_normal(ring, (k + 1) % cnt)
		var i0 := m.vert(Vector3(a.x, y0, a.y), Vector3(na.x, 0.0, na.y), Vector2(float(k) * 0.01, -y0))
		var i1 := m.vert(Vector3(b.x, y0, b.y), Vector3(nb.x, 0.0, nb.y), Vector2(float(k + 1) * 0.01, -y0))
		var i2 := m.vert(Vector3(b.x, y1, b.y), Vector3(nb.x, 0.0, nb.y), Vector2(float(k + 1) * 0.01, -y1))
		var i3 := m.vert(Vector3(a.x, y1, a.y), Vector3(na.x, 0.0, na.y), Vector2(float(k) * 0.01, -y1))
		m.tri_i(i0, i1, i2)
		m.tri_i(i0, i2, i3)
	for y: float in ([y0, y1] if foot else [y1]):
		var up := 1.0 if y == y1 else -1.0
		for k in range(0, cnt, 2):
			var a := ring[k]
			var b := ring[(k + 1) % cnt]
			var c := ring[(k + 2) % cnt]
			m.face([Vector3(a.x, y, a.y), Vector3(b.x, y, b.y), Vector3(c.x, y, c.y), Vector3(0.0, y, 0.0)], Vector3(0, up, 0))


static func _ring_normal(ring: PackedVector2Array, k: int) -> Vector2:
	var cnt := ring.size()
	var p := ring[(k + cnt - 1) % cnt]
	var q := ring[(k + 1) % cnt]
	var d := (q - p).normalized()
	return Vector2(d.y, -d.x)
