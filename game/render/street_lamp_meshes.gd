## The street lamp parts (P2-052, split out of street_lamps.gd in P2-075): the meshes (a tapered pole with an arm and a
## head housing, the arm out along +Z, the road; a wall bracket; the lens; the haze cone), the texture (the decal pool)
## and the pure helpers (lamp feet along a lane, dead and flickering lamps). Tested in test_style.gd.
extends RefCounted

## Lamp states (lamp_state).
const LIT := 0
const DEAD := 1
const FLICKER := 2


static func pole(pole_h: float, arm: float) -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	# a tapered octagonal pole on a base plate, the arm out along +Z (the road), a brace under it
	_cyl(st, Vector3.ZERO, 0.11, 0.07, pole_h, 8)
	_cbox(st, Vector3(0, 0.05, 0), Vector3(0.36, 0.1, 0.36), 0.015)
	_box(st, Vector3(0, pole_h - 0.05, arm * 0.5), Vector3(0.07, 0.07, arm + 0.1))
	_box(st, Vector3(0, pole_h - 0.42, 0.28), Vector3(0.045, 0.75, 0.045), Vector3(0.62, 0, 0))
	# the head housing over the lens
	_cbox(st, Vector3(0, pole_h + 0.02, arm), Vector3(0.32, 0.14, 0.62), 0.025)
	return st.commit()


## A wall bracket: a plate on the wall, an arm out along +Z, a small shade at its end (the lens is the head mesh).
static func bracket(reach: float) -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	_box(st, Vector3(0, 0, 0.02), Vector3(0.16, 0.24, 0.04))
	_box(st, Vector3(0, 0.05, reach * 0.5), Vector3(0.04, 0.04, reach))
	_box(st, Vector3(0, 0.07, reach), Vector3(0.2, 0.06, 0.3))
	return st.commit()


static func head() -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	# the lens under the housing (the head transform sits at its centre)
	_box(st, Vector3(0, -0.04, 0), Vector3(0.28, 0.05, 0.56))
	return st.commit()


## A box with flat normals (both faces drawn: the materials do not cull, so the winding does not matter).
static func _box(st: SurfaceTool, c: Vector3, s: Vector3, tilt := Vector3.ZERO) -> void:
	var b := Basis.from_euler(tilt)
	var h := s * 0.5
	for f: Array in [[Vector3.RIGHT, Vector3.UP, Vector3.BACK], [Vector3.UP, Vector3.BACK, Vector3.RIGHT],
			[Vector3.BACK, Vector3.RIGHT, Vector3.UP]]:
		for sg in [1.0, -1.0]:
			var n: Vector3 = f[0] * sg
			var u: Vector3 = f[1] * h
			var v: Vector3 = f[2] * h
			var o := n * h
			var q := [o - u - v, o + u - v, o + u + v, o - u + v]
			st.set_normal((b * n).normalized())
			for k in [0, 1, 2, 0, 2, 3]:
				st.add_vertex(c + b * (q[k] as Vector3))


## A box with every edge chamfered by `e` (P2-083: the base plate and the head housing; a bare right angle reads as
## cardboard up close and catches no line of light). Flat normals, both faces drawn.
static func _cbox(st: SurfaceTool, c: Vector3, s: Vector3, e: float) -> void:
	var h := s * 0.5
	var ax := [Vector3.RIGHT, Vector3.UP, Vector3.BACK]
	for i in 3:
		var j := (i + 1) % 3
		var k := (i + 2) % 3
		for sg: float in [1.0, -1.0]:
			# the face, inset by the chamfer
			var n: Vector3 = ax[i] * sg
			var o: Vector3 = n * h[i]
			var u: Vector3 = ax[j] * (h[j] - e)
			var v: Vector3 = ax[k] * (h[k] - e)
			_quad(st, c, o - u - v, o + u - v, o + u + v, o - u + v, n)
		for sj: float in [1.0, -1.0]:
			for sk: float in [1.0, -1.0]:
				# the chamfer along axis i between faces j and k
				var a: Vector3 = ax[j] * sj * h[j] + ax[k] * sk * (h[k] - e)
				var d: Vector3 = ax[j] * sj * (h[j] - e) + ax[k] * sk * h[k]
				var w: Vector3 = ax[i] * (h[i] - e)
				_quad(st, c, a - w, a + w, d + w, d - w, (ax[j] * sj + ax[k] * sk).normalized())
	for sx: float in [1.0, -1.0]:
		for sy: float in [1.0, -1.0]:
			for sz: float in [1.0, -1.0]:
				st.set_normal(Vector3(sx, sy, sz).normalized())
				st.add_vertex(c + Vector3(sx * h.x, sy * (h.y - e), sz * (h.z - e)))
				st.add_vertex(c + Vector3(sx * (h.x - e), sy * h.y, sz * (h.z - e)))
				st.add_vertex(c + Vector3(sx * (h.x - e), sy * (h.y - e), sz * h.z))


static func _quad(st: SurfaceTool, c: Vector3, p0: Vector3, p1: Vector3, p2: Vector3, p3: Vector3, n: Vector3) -> void:
	st.set_normal(n)
	for p: Vector3 in [p0, p1, p2, p0, p2, p3]:
		st.add_vertex(c + p)


static func _cyl(st: SurfaceTool, base: Vector3, r0: float, r1: float, h: float, n: int) -> void:
	for i in n:
		var a0 := TAU * i / n
		var a1 := TAU * (i + 1) / n
		var n0 := Vector3(cos(a0), 0, sin(a0))
		var n1 := Vector3(cos(a1), 0, sin(a1))
		var p0 := base + n0 * r0
		var p1 := base + n1 * r0
		var q0 := base + n0 * r1 + Vector3.UP * h
		var q1 := base + n1 * r1 + Vector3.UP * h
		for e: Array in [[p0, n0], [q1, n1], [p1, n1], [p0, n0], [q0, n0], [q1, n1]]:
			st.set_normal(e[1])
			st.add_vertex(e[0])


## Lamp feet along one lane piece: a point every `spacing` metres (from the piece start, half a spacing in), set out
## from the lane's centre to its left (the kerb side when traffic keeps left) and to its right (a median or the far
## kerb) by half its width plus 1.3 m, with the unit direction from the foot back toward the lane. Pure; tested in game/tests/test_style.gd.
static func kerb_points(pts: PackedVector3Array, width: float, spacing: float) -> Array:
	var out: Array = []
	var next := spacing * 0.5
	var walk := 0.0
	for i in pts.size() - 1:
		var a := pts[i]
		var b := pts[i + 1]
		var d := Vector3(b.x - a.x, 0.0, b.z - a.z)
		var len := d.length()
		if len < 1e-4:
			continue
		var t := d / len
		# east +X, north -Z: the left of a heading t is up x t
		var left := Vector3.UP.cross(t)
		while next <= walk + len:
			var f := (next - walk) / len
			var off := maxf(width, 2.5) * 0.5 + 1.3
			# the kerb side first, then the right side (a median or the far kerb; placement drops it when a lane is there)
			out.append([a.lerp(b, f) + left * off, -left])
			out.append([a.lerp(b, f) - left * off, left])
			next += spacing
		walk += len
	return out


## A lamp's state from its own 0..1 draw: about 1 in 40 dead, 1 in 50 flickering, the rest lit. Pure.
static func lamp_state(h: float) -> int:
	if h < 0.025:
		return DEAD
	if h < 0.045:
		return FLICKER
	return LIT


## How lit a flickering lamp is at time t (seconds): mostly on, with short dips and blinks out, different per lamp.
## Pure: 0..1.
static func flicker(t: float, id: int) -> float:
	var ph := float(id % 97) * 0.37
	var slow := sin(t * 0.9 + ph) * 0.5 + 0.5
	var fast := sin(t * 23.0 + ph * 3.1) * sin(t * 37.0 + ph)
	if slow > 0.78 and fast > 0.1:
		return 0.05
	return clampf(0.85 + 0.15 * fast, 0.0, 1.0)


## The pool a decal draws (P2-075): a soft falloff, brightest in the middle, white in the emission (the decal's modulate
## carries the colour). Stretched to the pool's size by the Decal.
static func pool_texture(n: int) -> ImageTexture:
	# x runs along the road (the decal's X), y across it, +y toward the road (the decal's Z, the head's out). P2-663
	# (owner 2026-11-28, from 94 m: "oval glowing blobs on the road under each lamp"): the footprint of a lamp's cone:
	# the light of a head about 8 m up falls off as the cube of the cosine from straight under it, and stops at the
	# optic's cut-off in a soft but defined edge. P2-669 (the same view straight down: still discs): shaped by the optic
	# and the ground under it. A street optic throws along the road in two lobes (a batwing), so the footprint is a
	# rounded oblong along the carriageway, not an ellipse; its house-side shield cuts the light behind the pole, so the
	# walk and the verge behind the kerb line (KERB_Y, the pole's foot) take under half, with a thin shade line at the
	# kerb's face; and its edge wavers a little where the road's camber and the kerb break it.
	var img := Image.create(n, n, true, Image.FORMAT_RGBA8)
	for y in n:
		for x in n:
			var p := Vector2((x + 0.5) / n - 0.5, (y + 0.5) / n - 0.5) * 2.0
			var r := p.length()
			var cone := pow(1.0 / (1.0 + 3.0 * r * r), 1.5)
			var wing := 1.0 + 0.28 * exp(-pow((absf(p.x) - 0.4) / 0.24, 2.0))
			var house := lerpf(HOUSE_SIDE, 1.0, smoothstep(KERB_Y - 0.05, KERB_Y + 0.04, p.y))
			var kerb := 1.0 - 0.3 * exp(-pow((p.y - KERB_Y) / 0.025, 2.0))
			# a rounded oblong (a superellipse, longer along the road) with a wavering rim
			var re := pow(pow(absf(p.x), 3.0) + pow(absf(p.y) * 1.08, 3.0), 1.0 / 3.0)
			var ang := atan2(p.y, p.x)
			re += 0.03 * sin(ang * 5.0 + 0.7) + 0.02 * sin(ang * 11.0 + 2.1)
			var edge := smoothstep(0.95, 0.7, re)
			var a := clampf(cone * wing * house * kerb * edge, 0.0, 1.0)
			img.set_pixel(x, y, Color(a, a, a, a))
	img.generate_mipmaps()
	return ImageTexture.create_from_image(img)


## (P2-669) Where the kerb line falls across a pole's pool (its foot stands about 4 m behind the pool's centre, which
## sits where the aim meets the road, in a 16 m wide pool) and the share of light the optic's house-side shield lets
## fall behind it.
const KERB_Y := -0.52
const HOUSE_SIDE := 0.42


## (P2-663) A pool decal is light on the ground seen from the street; from high up a full strength emission decal reads
## as a sticker: from HIGH_FROM to HIGH_TO metres of camera height over the pool's ground it falls to HIGH_GAIN of its
## strength (eye level and a first floor keep it whole).
const HIGH_FROM := 12.0
const HIGH_TO := 70.0
const HIGH_GAIN := 0.55


static func high_fade(over_ground: float) -> float:
	return lerpf(1.0, HIGH_GAIN, smoothstep(HIGH_FROM, HIGH_TO, over_ground))


## (P2-669, owner 2026-11-28 from 73 m over Fatehpuri: the galis between the blocks black) A gali bulb's spill seen from
## a height: the bulb, the shop fronts and the doorways under it light the gali floor and the foot of both walls. From
## SPILL_FROM to SPILL_TO metres of camera height its decal rises to SPILL_GAIN (the opposite of a pole's high_fade:
## from up there a gali is seen only by the light on its walls).
const SPILL_FROM := 10.0
const SPILL_TO := 45.0
const SPILL_GAIN := 4.5


## (the spill's box height, metres, and how its light fades up the walls: Decal.upper_fade)
const SPILL_H := 30.0
const SPILL_FADE := 2.0


static func spill_gain(over_ground: float) -> float:
	return lerpf(1.0, SPILL_GAIN, smoothstep(SPILL_FROM, SPILL_TO, over_ground))


## (P2-669) The spill of a gali bulb (its decal, street_lamps.gd): x along the gali, y across it. Across, it holds to
## the walls (the decal box spans the gali, its walls inside it, and the decal's normal fade is off so the walls take
## it) and fades only near the box's side; along, it falls off from under the bulb and is gone by 0.97 of the half
## length, so neighbouring bulbs leave darker stretches between them.
static func spill_texture(n: int) -> ImageTexture:
	var img := Image.create(n, n, true, Image.FORMAT_RGBA8)
	for y in n:
		for x in n:
			var p := Vector2((x + 0.5) / n - 0.5, (y + 0.5) / n - 0.5) * 2.0
			var along := pow(1.0 / (1.0 + 4.0 * p.x * p.x), 1.5) * smoothstep(0.97, 0.66, absf(p.x))
			# (-y: behind the bulb's own wall, about 0.54 of the half width: nothing there, the house's roof)
			var across := smoothstep(0.98, 0.78, absf(p.y)) * (1.0 - 0.25 * absf(p.y)) * smoothstep(-0.66, -0.5, p.y)
			var a := clampf(along * across, 0.0, 1.0)
			img.set_pixel(x, y, Color(a, a, a, a))
	img.generate_mipmaps()
	return ImageTexture.create_from_image(img)


## (P2-430) The visual layer the trees draw on (vegetation.gd TREE_LAYER): the lamps' lights and pool decals leave it
## out (a cut-off LED optic lights the road, not the crown beside it).
const LEAF_LAYER := 2
## The light cull mask of a street lamp: every layer but the trees'.
const LAMP_MASK := 0xFFFFF & ~LEAF_LAYER


## A pool decal (street_lamps.gd): emission only, soft at its top, bottom and on steep faces, gone by `far` metres.
static func pool_decal(tex: Texture2D, far: float) -> Decal:
	var nd := Decal.new()
	nd.texture_emission = tex
	nd.albedo_mix = 0.0
	nd.upper_fade = 0.25
	nd.lower_fade = 0.4
	nd.normal_fade = 0.25
	nd.distance_fade_enabled = true
	nd.distance_fade_begin = far - 70.0
	nd.distance_fade_length = 70.0
	nd.cull_mask = 1
	return nd


## The haze cone under a lit head: an open cone, apex up at +h/2 (radius 0.12), base down at -h/2 (radius r). UV.y runs
## 0 at the apex to 1 at the base.
static func cone(h: float, r: float) -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var n := 16
	for i in n:
		var a0 := TAU * i / n
		var a1 := TAU * (i + 1) / n
		var d0 := Vector3(cos(a0), 0, sin(a0))
		var d1 := Vector3(cos(a1), 0, sin(a1))
		var t0 := d0 * 0.12 + Vector3.UP * h * 0.5
		var t1 := d1 * 0.12 + Vector3.UP * h * 0.5
		var b0 := d0 * r - Vector3.UP * h * 0.5
		var b1 := d1 * r - Vector3.UP * h * 0.5
		for e: Array in [[t0, d0, 0.0], [b0, d0, 1.0], [b1, d1, 1.0], [t0, d0, 0.0], [b1, d1, 1.0], [t1, d1, 0.0]]:
			st.set_normal(e[1])
			st.set_uv(Vector2(0.0, e[2]))
			st.add_vertex(e[0])
	return st.commit()


## A stable 0..1 draw per lamp from its position (the same lamp keeps its colour as the ring is placed again).
static func lamp_hash(p: Vector3) -> float:
	var h := hash(Vector2i(roundi(p.x * 2.0), roundi(p.z * 2.0)))
	return float(h % 1000) / 1000.0


## The street glow's frame (street_lamps.gd): `h` metres over a point 3 m behind the camera `cam`, aimed down at the
## ground some 12 m ahead of it (P2-075 round 2: straight down from over the camera it lit the roof of the player's
## vehicle and left its back, the side the play camera sees, and the street foreground dark).
static func glow_frame(cam: Transform3D, h: float) -> Transform3D:
	var f := -cam.basis.z
	f.y = 0.0
	f = f.normalized() if f.length() > 0.1 else Vector3.FORWARD
	var at := cam.origin - f * 3.0 + Vector3.UP * h
	var to := cam.origin + f * 12.0 + Vector3.DOWN * 2.5
	return Transform3D(Basis.looking_at((to - at).normalized(), f), at)


## Colours (sRGB): warm white LED at about 4000 K and 3500 K, high pressure sodium (about 2000 K), a warm bulb (round 2:
## the old sodium and bulb tones are less saturated; at full strength a light pavement went flat orange).
const LED_4000 := Color(1.0, 0.84, 0.69)
const LED_3500 := Color(1.0, 0.79, 0.6)
const SODIUM := Color(1.0, 0.64, 0.36)
const BULB := Color(1.0, 0.76, 0.52)


## The colour of a lamp (sRGB) by area (P2-075): warm white LED (about 4000 K, some 3500 K) on every pole outside the
## old city, so on the arterials, CP and Lutyens; in the old city the poles are warm white LED too, with about 1 in 8
## still on its old sodium head (an accent, round 2: a third sodium washed the old streets orange), and the gali
## brackets are part warm bulbs, part LED. `h` is the lamp's own 0..1 draw. Pure; tested in game/tests/test_style.gd.
static func lamp_colour(old_city: bool, wall: bool, h: float) -> Color:
	if old_city:
		if wall:
			return BULB if h < 0.4 else (LED_3500 if h < 0.75 else LED_4000)
		return SODIUM if h < 0.12 else (LED_3500 if h < 0.55 else LED_4000)
	if wall:
		return LED_4000 if h < 0.6 else LED_3500
	return LED_4000 if h < 0.7 else LED_3500


## A pool decal under a head (moved from street_lamps.gd in P2-164): projected straight down on the ground under the
## pool centre and on whatever stands there up to 6 m (kerbs, cars, wall bases), along the aim's level part (the road),
## centred where the aim meets the ground. `pool` is [along, across, ground y].
static func place_pool(dc: Decal, h: Vector3, a: Vector3, pool: Vector3, col: Color, energy: float) -> void:
	var out := Vector3(a.x, 0.0, a.z).normalized()
	var drop := maxf(h.y - pool.z, 1.0)
	var centre := Vector3(h.x, pool.z, h.z) + out * (drop * Vector3(a.x, 0.0, a.z).length() / maxf(-a.y, 0.2))
	var side := Vector3.UP.cross(out)
	dc.transform = Transform3D(Basis(side, Vector3.UP, out), centre + Vector3.UP * 2.0)
	dc.size = Vector3(pool.x, 8.0, pool.y)
	dc.modulate = col
	dc.emission_energy = energy
	dc.visible = true


## (P2-669) A decal set for a head's kind and the camera now: a pole's pool keeps its normal fade (steep faces take
## little), a gali bulb's spill none (its walls take it to their foot, fading up the box); gone by `far` metres.
static func set_pool_kind(dc: Decal, tex: Texture2D, spill: bool, far: float) -> void:
	if dc.texture_emission != tex:
		dc.texture_emission = tex
	dc.normal_fade = 0.0 if spill else 0.25
	dc.upper_fade = SPILL_FADE if spill else 0.25
	dc.distance_fade_begin = far - 70.0
	if spill:
		# up the gali's walls: its box from SPILL_H / 2 under the ground to SPILL_H / 2 over it, fading up
		dc.position.y -= 2.0
		dc.size.y = SPILL_H


## A MultiMeshInstance3D child of `parent` named `n` for the rig's lamp parts (street_lamps.gd), marked as dressing.
static func multimesh(parent: Node, n: String, mesh: Mesh, mat: Material, shadow: GeometryInstance3D.ShadowCastingSetting, colours := false) -> MultiMeshInstance3D:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = colours
	mm.mesh = mesh
	var mi := MultiMeshInstance3D.new()
	mi.name = n
	mi.multimesh = mm
	mi.material_override = mat
	mi.cast_shadow = shadow
	mi.set_meta("dressing", true)
	parent.add_child(mi)
	return mi
