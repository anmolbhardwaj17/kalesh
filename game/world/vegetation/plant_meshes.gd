## The plant meshes and the leaf image of the streamed vegetation (P2-037), made once at boot from code:
## - `tree()`: one broadleaf tree 12 m high (trunk to 4.2 m, four limbs, a crown of leaf clumps round (0, 8, 0) with
##   radii 4.5, 3.4, 4.5) whose crown each instance deforms into its species (game/world/vegetation/foliage.gdshader:
##   INSTANCE_CUSTOM x widens the crown, y stretches it up). Three levels of detail in one vertex buffer (index subsets,
##   Godot's mesh LOD): near, 60 leaf cards on 20 clumps, the limbs, an 8 sided trunk and a ring of fallen leaves; mid,
##   28 cards and a 5 sided trunk; far, an impostor of 4 big crossed cards and a 3 sided trunk;
## - `bush()`: a flowering shrub 1 m high (oleander, bougainvillea, hibiscus, karonda: colours per instance);
## - `box()`: a trimmed hedge block 1.3 x 1 x 1 m (hedges, and marigold beds when squashed low);
## - `leaf_image()`: a 1024 x 512 atlas, left four cells of leaf clusters (grey tone in rgb, alpha the leaves; the shader
##   tints them with the species colour), the right half the neem and arjun sprays (crowns.gd, P2-436).
## The neem and arjun crowns are crowns.gd's builds on the same layout (P2-436).
## Vertex data the shader reads: UV the atlas, UV2.x the part (0 bark, 1 leaf card, 2 fallen leaves, 3 hedge
## surface), UV2.y the crown weight (0 trunk, 1 crown: what the species deform moves), CUSTOM0.r the clump's tone,
## CUSTOM0.g ambient occlusion, CUSTOM0.b a draw per clump, CUSTOM0.a the sway weight (0 at the foot, 1 at the top).
extends RefCounted

const CROWN_C := Vector3(0.0, 8.0, 0.0)
const CROWN_R := Vector3(4.5, 3.4, 4.5)
const TRUNK_TOP := 4.2
const HEIGHT := 12.0
## Godot's LOD key for a switch distance in metres (module_mesh.gd lods(): 1280 px wide, 70 degree fov).
const LOD_K := 2.0 * 0.7002075382 * (16.0 / 9.0) / 1280.0
const MID_M := 28.0
const FAR_M := 85.0
## (P2-436 round 2) A tree's levels are picked per tree, not per cell: Godot picks a MultiMesh's level from the whole
## 62.5 m cell's box, so every tree of a cell the camera stands near drew its near cards out to about 90 m (the India
## Gate avenue paid for it). The tree mesh's first level now holds all three sets, each vertex tagged with the levels
## it belongs to (its UV2.x, `level_part`), and foliage.gdshader keeps per tree only the set of its own distance
## (MID_M and FAR_M, its lod_near_m and lod_far_m). Godot's own switch moves out to these cell distances, so a cell
## drops the near set only once no tree in it can be near (CELL_MID_M stays over MID_M plus a cell's reach at half the
## 1280 px width the LOD keys assume).
const CELL_MID_M := 60.0
const CELL_FAR_M := 160.0
## The shadow stand-in switches to the impostor past this (its shadow is a few pixels by then).
const SHADOW_FAR_M := 45.0
## UV2.x of a shrub's leaf cards (still the leaf part, 0.5 to 1.5, for the shader): its leaves drawn at half the size
## (P2-310 round 2: a shrub scaled up to 2 m showed hand-sized leaf shapes, read as flat shards at 2 to 3 m).
const SHRUB_PART := 1.25


class Build:
	var v := PackedVector3Array()
	var n := PackedVector3Array()
	var uv := PackedVector2Array()
	var uv2 := PackedVector2Array()
	## per vertex data for the shader (CUSTOM0: tone, ambient occlusion, clump draw, sway weight); COLOR stays
	## white, since Godot multiplies it by the MultiMesh instance colour (the species colour)
	var c := PackedFloat32Array()
	## index lists per level (separate members: a packed array inside an Array is copied on append)
	var l0 := PackedInt32Array()
	var l1 := PackedInt32Array()
	var l2 := PackedInt32Array()
	## (P2-436 round 2) every triangle once (the per tree level pick's first level), and those of the mid or far level
	var all := PackedInt32Array()
	var m12 := PackedInt32Array()

	func vert(p: Vector3, nr: Vector3, t: Vector2, part: float, w: float, col: Color) -> int:
		v.append(p)
		n.append(nr.normalized())
		uv.append(t)
		uv2.append(Vector2(part, w))
		c.append_array(PackedFloat32Array([col.r, col.g, col.b, col.a]))
		return v.size() - 1

	## two triangles a b c, a c d into the given levels (Godot front faces are clockwise seen from the front)
	func quad(a: int, b: int, cc: int, d: int, levels: Array) -> void:
		var tri := PackedInt32Array([a, cc, b, a, d, cc])
		all.append_array(tri)
		if levels.has(1) or levels.has(2):
			m12.append_array(tri)
		for l: int in levels:
			if l == 0:
				l0.append_array(tri)
			elif l == 1:
				l1.append_array(tri)
			else:
				l2.append_array(tri)

	## `shadow`: the shadow stand-in (the mid cards as its first level, the far impostor past SHADOW_FAR_M)
	## `level` 0 to 2: that level alone, no LOD (the asset intake's export, tools/assets/tree_export.gd)
	## `per_tree` (trees, P2-436 round 2): the first level holds every set and the shader picks one per tree (MID_M)
	func mesh(material: Material, shadow := false, level := -1, per_tree := false) -> ArrayMesh:
		var arrays := []
		arrays.resize(Mesh.ARRAY_MAX)
		arrays[Mesh.ARRAY_VERTEX] = v
		arrays[Mesh.ARRAY_NORMAL] = n
		arrays[Mesh.ARRAY_TEX_UV] = uv
		arrays[Mesh.ARRAY_TEX_UV2] = uv2
		var white := PackedColorArray()
		white.resize(v.size())
		white.fill(Color.WHITE)
		arrays[Mesh.ARRAY_COLOR] = white
		arrays[Mesh.ARRAY_CUSTOM0] = c
		arrays[Mesh.ARRAY_INDEX] = l1 if shadow else l0
		var lods := {}
		if level >= 0:
			arrays[Mesh.ARRAY_INDEX] = [l0, l1, l2][level]
		elif shadow and per_tree:
			# (P2-436 round 2) the stand-in's mid and far sets, the shader keeps one per tree by its distance from the
			# player's camera (foliage.gdshader view_pos: SHADOW_FAR_M); the impostor alone once the cell is far
			arrays[Mesh.ARRAY_INDEX] = m12
			lods[CELL_MID_M * 2.0 * LOD_K] = l2
		elif shadow:
			lods[SHADOW_FAR_M * LOD_K] = l2
		elif per_tree:
			# (P2-436 round 2) all three sets near, the shader keeps one per tree; mid and far once the cell is past
			arrays[Mesh.ARRAY_INDEX] = all
			lods[CELL_MID_M * LOD_K] = m12
			lods[CELL_FAR_M * LOD_K] = l2
		else:
			if l1.size() > 0:
				lods[MID_M * LOD_K] = l1
			if l2.size() > 0:
				lods[FAR_M * LOD_K] = l2
		var m := ArrayMesh.new()
		m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays, [], lods, Mesh.ARRAY_CUSTOM_RGBA_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT)
		m.surface_set_material(0, material)
		return m


## (P2-436 round 2) The UV2.x of a tree's bark (0) or leaf card (1) vertex with the levels it is in as a mask in the
## hundredths (1 near, 2 mid, 4 far): foliage.gdshader keeps the set of the tree's own distance. 0.01 to 0.07 stays
## bark (under 0.5), 1.01 to 1.07 a tree's card (under 1.1) and 1.26 to 1.32 a shrub's (SHRUB_PART); other parts are
## left as they are.
static func level_part(part: float, levels: Array) -> float:
	if part != 0.0 and part != 1.0 and part != SHRUB_PART:
		return part
	var mask := 0
	for l: int in levels:
		mask |= 1 << l
	return part + 0.01 * float(mask)


static func _rng(seed: int) -> RandomNumberGenerator:
	var r := RandomNumberGenerator.new()
	r.seed = seed
	return r


## (P2-436) bark tiles round every tube (_tube)
const BARK_ROUND := 2.0


## A tapered tube from a (radius ra) to b (radius rb) with `sides` faces, into the levels; bark UVs in metres along
## (from the foot's height), BARK_ROUND tiles round.
static func _tube(b: Build, a: Vector3, bb: Vector3, ra: float, rb: float, sides: int, levels: Array, sway_a: float, sway_b: float, w_a: float, w_b: float) -> void:
	var axis := (bb - a).normalized()
	var side := axis.cross(Vector3(0.31, 0.0, 0.95)).normalized()
	if side.length() < 0.1:
		side = Vector3.RIGHT
	var up := side.cross(axis).normalized()
	var len := a.distance_to(bb)
	var first := b.v.size()
	# (P2-436) every tube runs BARK_ROUND whole bark tiles round (the image's tile is about 1 m: 0.9 m on a 0.3 m
	# trunk), so the wrap shows no seam and a tube stacked on another meets it with the same u; v is the height of the
	# foot plus the length, so stacked tubes (a buttress under its trunk) continue the bark instead of restarting it
	for k in sides + 1:
		var t := TAU * float(k) / float(sides)
		var dir := side * cos(t) + up * sin(t)
		b.vert(a + dir * ra, dir, Vector2(float(k) / float(sides) * BARK_ROUND, a.y), level_part(0.0, levels), w_a, Color(1, 0.8, 0.5, sway_a))
		b.vert(bb + dir * rb, dir, Vector2(float(k) / float(sides) * BARK_ROUND, a.y + len), level_part(0.0, levels), w_b, Color(1, 1.0, 0.5, sway_b))
	for k in sides:
		var i := first + k * 2
		b.quad(i, i + 2, i + 3, i + 1, levels)


## A leaf card through `c` facing `nrm`, half size `h`, atlas cell `cell` (0..3), normals bent out of the crown;
## `part` its UV2.x (1 a tree's card, SHRUB_PART a shrub's: the shader draws its leaves at half the size).
static func _card(b: Build, c: Vector3, nrm: Vector3, h: float, cell: int, levels: Array, tone: float, ao: float, draw: float, sway: float, crown_c: Vector3, crown_r: Vector3, roll: float, part := 1.0) -> void:
	var t1 := nrm.cross(Vector3.UP)
	if t1.length() < 0.2:
		t1 = nrm.cross(Vector3.RIGHT)
	t1 = t1.normalized().rotated(nrm, roll)
	var t2 := nrm.cross(t1).normalized()
	# cells 0 to 3 in the left half (broad leaves), 4 to 7 in the right half (P2-436: neem and arjun, crowns.gd)
	var u0 := float(cell % 2) * 0.25 + (0.5 if cell >= 4 else 0.0)
	var v0 := float((cell % 4) / 2) * 0.5
	var corners := [c - t1 * h - t2 * h, c + t1 * h - t2 * h, c + t1 * h + t2 * h, c - t1 * h + t2 * h]
	var uvs := [Vector2(u0, v0 + 0.5), Vector2(u0 + 0.25, v0 + 0.5), Vector2(u0 + 0.25, v0), Vector2(u0, v0)]
	var ids := []
	for k in 4:
		var p: Vector3 = corners[k]
		# the crown's own normal: out of the ellipsoid, so the cards light as one soft mass, not as flat planes
		var sn := ((p - crown_c) / crown_r).normalized()
		var nr := (sn * 0.8 + nrm * 0.2).normalized()
		ids.append(b.vert(p, nr, uvs[k], level_part(part, levels), 1.0, Color(tone, ao, draw, sway)))
	b.quad(ids[0], ids[1], ids[2], ids[3], levels)


## The tree; with `shadow` its shadow stand-in (the mid cards, then the impostor): the drawn tree casts no shadow
## itself, so the shadow pass draws about a third of the cards (P2-037 cost round).
static func tree(material: Material, shadow := false) -> ArrayMesh:
	var b := Build.new()
	var r := _rng(37)
	var sway_of := func(y: float) -> float: return clampf(y / HEIGHT, 0.0, 1.0)
	# trunk: 8 sides near, 5 mid, 3 far
	_tube(b, Vector3(0, -0.3, 0), Vector3(0.12, TRUNK_TOP, 0.05), 0.3, 0.2, 8, [0], 0.0, sway_of.call(TRUNK_TOP), 0.0, 0.5)
	_tube(b, Vector3(0, -0.3, 0), Vector3(0.12, TRUNK_TOP + 0.6, 0.05), 0.3, 0.18, 5, [1], 0.0, sway_of.call(TRUNK_TOP), 0.0, 0.5)
	_tube(b, Vector3(0, -0.3, 0), Vector3(0.1, TRUNK_TOP + 1.5, 0.05), 0.3, 0.15, 3, [2], 0.0, sway_of.call(TRUNK_TOP), 0.0, 0.6)
	# limbs: four main ones out to the crown, near and mid (mid keeps the two thick ones)
	var clumps: Array[Vector3] = []
	for k in 4:
		var ang := TAU * (float(k) + r.randf_range(-0.2, 0.2)) / 4.0
		var tip := CROWN_C + Vector3(cos(ang) * CROWN_R.x * 0.55, r.randf_range(-0.6, 0.9), sin(ang) * CROWN_R.z * 0.55)
		var foot := Vector3(0.1, TRUNK_TOP - 0.4 + 0.2 * k, 0.04)
		_tube(b, foot, tip, 0.15, 0.06, 5, [0] if k > 1 else [0, 1], sway_of.call(foot.y), sway_of.call(tip.y), 0.5, 1.0)
		clumps.append(tip)
	# clumps: an outer shell and a few inside, each a few cards
	var shell := 16
	for k in shell:
		# Fibonacci points on the upper three quarters of the crown ellipsoid
		var yy := 1.0 - (float(k) + 0.5) / float(shell) * 1.55
		var rad := sqrt(maxf(0.0, 1.0 - yy * yy))
		var th := float(k) * 2.39996 + r.randf_range(-0.2, 0.2)
		clumps.append(CROWN_C + Vector3(cos(th) * rad, yy, sin(th) * rad) * CROWN_R * r.randf_range(0.72, 0.88))
	var mid_keep := 0
	for k in clumps.size():
		var cc: Vector3 = clumps[k]
		var outward := ((cc - CROWN_C) / CROWN_R)
		var depth := clampf(outward.length(), 0.0, 1.0)
		var tone := r.randf_range(0.82, 1.08) * (0.9 + 0.12 * clampf(outward.y, -1.0, 1.0))
		var ao := lerpf(0.55, 1.0, depth) * (0.85 + 0.15 * clampf(outward.y * 0.5 + 0.5, 0.0, 1.0))
		var draw := r.randf()
		var size := r.randf_range(1.65, 2.15)
		for q in 3:
			var nrm := Vector3(r.randf_range(-1, 1), r.randf_range(-0.6, 1.0), r.randf_range(-1, 1)).normalized()
			if q == 0:
				nrm = (outward + Vector3(0, 0.3, 0)).normalized()
			_card(b, cc + nrm * 0.15, nrm, size, (k + q) % 4, [0], tone, ao, draw, sway_of.call(cc.y), CROWN_C, CROWN_R, r.randf() * TAU)
		# mid: two bigger cards on every other clump plus the limb tips
		if k < 4 or k % 2 == 0:
			for q in 2:
				var nrm := (outward * 0.6 + Vector3(r.randf_range(-1, 1), r.randf_range(-0.3, 0.8), r.randf_range(-1, 1)).normalized() * 0.4).normalized()
				_card(b, cc, nrm, size * 1.35, (k + q + 1) % 4, [1], tone, ao, draw, sway_of.call(cc.y), CROWN_C, CROWN_R, r.randf() * TAU)
			mid_keep += 2
	# far: an impostor of three vertical cards through the crown and one flat over it
	for k in 3:
		var a := PI * float(k) / 3.0
		_card(b, CROWN_C + Vector3(0, 0.2, 0), Vector3(cos(a), 0, sin(a)), CROWN_R.x * 1.05, k % 4, [2], 0.95, 0.8, 0.5, sway_of.call(CROWN_C.y), CROWN_C, CROWN_R, 0.0)
	_card(b, CROWN_C + Vector3(0, 1.4, 0), Vector3.UP, CROWN_R.x * 0.95, 3, [2], 1.0, 0.95, 0.5, sway_of.call(CROWN_C.y + 1.4), CROWN_C, CROWN_R, 0.4)
	# no fallen-leaf ring of flat quads round the trunk (P2-076 round 4): the planting's height is a sampled grid a few
	# cm off the drawn ground, so a flat ring 3.5 cm up crossed the paving and flickered where they met (130 px at the
	# golden street). Leaf litter belongs in the ground's own material (WORLD_LOGIC.md "Coplanar layers")
	return b.mesh(material, shadow, -1, true)


## A shrub about 1 m high: cards on a half dome, no trunk (flowers per instance in the shader).
static func bush(material: Material) -> ArrayMesh:
	var b := Build.new()
	var r := _rng(41)
	var r2 := _rng(43)
	var cc := Vector3(0, 0.55, 0)
	var cr := Vector3(0.6, 0.55, 0.6)
	for k in 7:
		var th := float(k) * 2.39996
		var yy := 0.85 - float(k) / 7.0 * 0.9
		var rad := sqrt(maxf(0.0, 1.0 - yy * yy))
		var p := cc + Vector3(cos(th) * rad, yy, sin(th) * rad) * cr * 0.6
		for q in 3:
			var nrm := Vector3(r.randf_range(-1, 1), r.randf_range(-0.2, 1.0), r.randf_range(-1, 1)).normalized()
			_card(b, p, nrm, r.randf_range(0.38, 0.5), (k + q) % 4, [0], r.randf_range(0.85, 1.05), lerpf(0.7, 1.0, (yy + 1.0) * 0.5), r.randf(), 0.35 + 0.65 * (p.y / 1.1), cc, cr, r.randf() * TAU, SHRUB_PART)
		# (P2-436 round 2, the India Gate avenue's hedges and beds were the vegetation's largest cost) past the near
		# distance a clump is one bigger card facing out (its own draw, from its own seed: the near cards stay as they were)
		var out := ((p - cc) / cr).normalized()
		_card(b, p, (out + Vector3(r2.randf_range(-0.3, 0.3), 0.25, r2.randf_range(-0.3, 0.3))).normalized(), 0.62, k % 4, [1, 2], r2.randf_range(0.88, 1.02), lerpf(0.72, 1.0, (yy + 1.0) * 0.5), r2.randf(), 0.35 + 0.65 * (p.y / 1.1), cc, cr, r2.randf() * TAU, SHRUB_PART)
	return b.mesh(material, false, -1, true)


## A trimmed hedge block 1.3 m long (x), 1 m wide, 1 m high, the leafy surface drawn by the shader (part 3); its
## faces overlap the next block's so a row reads as one hedge.
static func box(material: Material) -> ArrayMesh:
	var b := Build.new()
	var hx := 0.68
	var hz := 0.5
	var h := 1.0
	var faces := [
		[Vector3(-hx, h, -hz), Vector3(hx, h, -hz), Vector3(hx, h, hz), Vector3(-hx, h, hz), Vector3.UP],
		[Vector3(-hx, 0, hz), Vector3(hx, 0, hz), Vector3(hx, h, hz), Vector3(-hx, h, hz), Vector3.BACK],
		[Vector3(hx, 0, -hz), Vector3(-hx, 0, -hz), Vector3(-hx, h, -hz), Vector3(hx, h, -hz), Vector3.FORWARD],
		[Vector3(hx, 0, hz), Vector3(hx, 0, -hz), Vector3(hx, h, -hz), Vector3(hx, h, hz), Vector3.RIGHT],
		[Vector3(-hx, 0, -hz), Vector3(-hx, 0, hz), Vector3(-hx, h, hz), Vector3(-hx, h, -hz), Vector3.LEFT],
	]
	for f: Array in faces:
		var nr: Vector3 = f[4]
		var ids := []
		for k in 4:
			var p: Vector3 = f[k]
			# rounded edges in the light: normals lean out of the block's middle
			# (a light lean only: a strong one lit every block as its own cube along a row, P2-021)
			var sn := (nr * 0.88 + (p - Vector3(0, h * 0.5, 0)).normalized() * 0.12).normalized()
			var t := Vector2(p.x + p.z, p.y) if absf(nr.y) < 0.5 else Vector2(p.x, p.z)
			ids.append(b.vert(p, sn, t, 3.0, 1.0, Color(1, lerpf(0.65, 1.0, p.y / h), 0.5, p.y / h * 0.3)))
		# wound clockwise seen from outside (Build.quad expects a b c d counter-clockwise from the front, flips it)
		b.quad(ids[0], ids[1], ids[2], ids[3], [0])
	return b.mesh(material)


## The leaf atlas, 1024 x 512 in eight 256 px cells (four columns, two rows): the four broad leaf clusters of the left
## half (painted at 128 px and doubled, rgb a grey tone, alpha the leaves); crowns.gd paint_cells() fills the right half
## (P2-436: neem and arjun sprays; the fallen-leaf half went with the ring, P2-076). No mipmaps yet: the caller makes
## them once the right half is painted.
static func leaf_image() -> Image:
	var w := 512
	var hgt := 256
	var data := PackedByteArray()
	data.resize(w * hgt * 4)
	data.fill(0)
	var r := _rng(53)
	# leaf clusters: twigs from the cell's foot, leaves along them; dense in the middle so the far mips keep cover
	for cell in 4:
		var ox := (cell % 2) * 128
		var oy := (cell / 2) * 128
		var count := 150 + cell * 20
		for k in count:
			var ang := r.randf() * TAU
			var dist := sqrt(r.randf()) * 54.0
			var cx := ox + 64.0 + cos(ang) * dist
			var cy := oy + 64.0 + sin(ang) * dist
			var la := ang + r.randf_range(-0.9, 0.9)
			var ll := r.randf_range(7.0, 12.0) * (1.0 if cell != 2 else 0.7)
			var lw := ll * r.randf_range(0.28, 0.4)
			var tone := r.randf_range(0.7, 1.0)
			_leaf(data, w, hgt, cx, cy, la, ll, lw, Color(tone, tone, tone), ox, oy, 128)
	var img := Image.create_from_data(w, hgt, false, Image.FORMAT_RGBA8, data)
	img.resize(w * 2, hgt * 2, Image.INTERPOLATE_CUBIC)
	return img


static func _leaf(data: PackedByteArray, w: int, h: int, cx: float, cy: float, ang: float, ll: float, lw: float, col: Color, ox: int, oy: int, cell: int) -> void:
	var ca := cos(ang)
	var sa := sin(ang)
	var reach := int(ceil(ll)) + 1
	for py in range(int(cy) - reach, int(cy) + reach + 1):
		if py < oy or py >= oy + (cell if cell < 256 else 256) or py >= h:
			continue
		for px in range(int(cx) - reach, int(cx) + reach + 1):
			if px < ox or px >= ox + cell or px >= w:
				continue
			var dx := float(px) - cx
			var dy := float(py) - cy
			var u := dx * ca + dy * sa
			var v := -dx * sa + dy * ca
			# a leaf: pointed ellipse from the stalk (u = -ll) to the tip (u = ll)
			var t := (u / ll) * 0.5 + 0.5
			if t < 0.0 or t > 1.0:
				continue
			var half := lw * sin(t * PI) * (1.0 - 0.25 * t)
			if absf(v) > half:
				continue
			var edge := clampf((half - absf(v)) / 1.2, 0.0, 1.0)
			# the midrib a little lighter, the edges darker
			var shade := 0.82 + 0.18 * edge + (0.1 if absf(v) < 0.6 else 0.0)
			var i := (py * w + px) * 4
			data[i] = int(clampf(col.r * shade, 0.0, 1.0) * 255.0)
			data[i + 1] = int(clampf(col.g * shade, 0.0, 1.0) * 255.0)
			data[i + 2] = int(clampf(col.b * shade, 0.0, 1.0) * 255.0)
			data[i + 3] = maxi(data[i + 3], int(edge * 255.0))
