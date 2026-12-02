## The golden street's lights (P2-164): its lamps from the blueprint (game/data/street_lamps_fixed.json,
## game/render/street_lamp_place.gd fixed), the street lamp rig's night numbers for its fault list.
extends RefCounted

const Lamps := preload("res://render/street_lamps.gd")

var t
var tree: SceneTree


## P2-164: the golden street's lamps follow its blueprint (game/data/street_lamps_fixed.json from
## harness/data/blueprints/chandni_chowk_main.json golden D1 and F1): 4 twin-arm masts on the median at y 4.635 to 4.740,
## the fort side's lamps offset from them, the crossing's mast at its north-west corner (X1, round 2), every road lamp inside the zone's box (where the lattice places none); no haze cone in
## clear air; the rig ranks a pole before a gali bulb. P2-430: the fort side's lamps are twin-arm masts on the kerb (owner
## Street View 01, 2025-10: no single-arm pole on the fort side, the median or the forecourt edge), the forecourt's masts
## stand along the Lahori Gate approach, and the street north of the crossing (pd01_south_drive) has its own zone.
func test_golden_street_lamps_follow_the_blueprint() -> void:
	var Place: GDScript = load("res://render/street_lamp_place.gd")
	var data: Variant = JSON.parse_string(FileAccess.get_file_as_string(Place.FIXED_PATH))
	t.ok(data is Dictionary, "the fixed lamps file parses")
	if not (data is Dictionary):
		return
	var off := Vector2(621.6, 467.2)
	var zones: Array = Place.zones_from(data, off)
	var pd: Dictionary = {}
	var north: Dictionary = {}
	for z: Dictionary in zones:
		if z.id == "pd01":
			pd = z
		elif z.id == "pd01_north":
			north = z
	t.ok(not pd.is_empty() and not north.is_empty(), "the PD-01 zone and the street north of its crossing are there")
	if pd.is_empty() or north.is_empty():
		return
	var masts: Array = []
	var kerb := 0
	var corner := 0
	var forecourt := 0
	for l: Dictionary in pd.lamps:
		var km := Vector2((float(l.at.x) - off.x) / 1000.0, -(float(l.at.z) - off.y) / 1000.0)
		if not is_nan(float(l.arms)):
			if km.x > 0.74:
				# P2-430: the forecourt's masts along the approach to Lahori Gate (km y 4.767 to 4.805), arms north and south
				forecourt += 1
				t.ok(km.y > 4.765 and km.y < 4.806 and km.x < 0.88, "a forecourt mast on the approach (%s)" % [km])
				t.ok(l.kind == "mast", "the forecourt lamps are twin-arm masts")
				continue
			# X1 (round 2): the crossing's mast at its north-west corner, arms north and south over the junction
			corner += 1
			t.ok(absf(float(l.at.x) - (0.707 * 1000.0 + off.x)) < 0.5 and absf(float(l.at.z) - (-(4.7885 * 1000.0) + off.y)) < 0.5, "the crossing mast at the blueprint's X1 point (%s)" % [l.at])
			t.ok(float(l.reach) > 22.0 and float(l.gain) > 1.0, "the crossing is lit one class higher than its road (reach %s, gain %s)" % [l.reach, l.gain])
			t.ok((pd.rect as Rect2).has_point(Vector2(l.at.x, l.at.z)), "the crossing mast inside the zone's box")
			continue
		t.ok(Place.in_zone(zones, l.at), "%s at %s inside a zone's box (no lattice pole beside it)" % [l.kind, l.at])
		t.ok(l.kind == "mast", "no single-arm pole in the golden corridor's fort side or median (%s)" % [km])
		if l.kerb:
			kerb += 1
			t.ok(l.side == "east", "the kerb masts stand on the fort (east) side")
		else:
			masts.append(snappedf(km.y, 0.0001))
	masts.sort()
	# the blueprint's D1 four, then (P2-308 batch 2, judge review 2 v10) one more at the median's north nose: the west
	# carriageway between 4.740 and the crossing was black at night
	var want := [4.635, 4.67, 4.705, 4.74, 4.757]
	var same := masts.size() == want.size()
	for i in mini(masts.size(), want.size()):
		same = same and absf(float(masts[i]) - float(want[i])) < 0.0002
	t.ok(same, "5 median masts: the blueprint's 4 and the north nose (%s)" % [masts])
	t.ok(corner == 1, "1 crossing mast (X1) (%d)" % corner)
	t.ok(kerb >= 4 and kerb <= 6, "the fort side's kerb masts, every 35 m less the auto rank, and the forecourt mouth (%d)" % kerb)
	t.ok(forecourt >= 4, "the forecourt has its masts (photos C1 2023-11-29, C2 2024-11-06) (%d)" % forecourt)
	t.ok(not Place.in_zone(zones, Vector3(0.0, 0.0, 0.0)), "the rest of the city keeps the lattice")
	# P2-430: north of the crossing (the fixed view pd01_south_drive) the fort side's lamps are kerb masts too
	t.ok(Place.in_zone(zones, Vector3(0.732 * 1000.0 + off.x, 0.0, -(4.85 * 1000.0) + off.y)), "north of the crossing is a zone street")
	for l: Dictionary in north.lamps:
		t.ok(l.kind == "mast" if l.side == "east" else l.kind == "pole", "north of the crossing: twin-arm masts on the fort side, the rig's poles on the west kerb (%s %s)" % [l.kind, l.side])
	t.ok(Lamps.CONES == 0.0 and float(Lamps.tune_defaults().cones) == 0.0, "no lamp cone shafts in clear air")
	t.ok(Lamps.WALL_BEHIND_M > 0.0, "a pole outranks a gali bulb for a real light")
	t.ok(Lamps.SPOT_SPEC <= 0.6, "a matte dry road: the lamps' specular stays low")


## P2-430 (the look judge: lamp heads buried in tree crowns, leaves lit bright green): the trees round a zone's lamp
## heads are cut back or kept lower (game/world/systems/vegetation.gd trim_buffer) until no head is within 1 m of a
## crown, the real tree mesh's crown (crown_extent) is measured, and a tree far from every head keeps its planting.
func test_tree_crowns_keep_clear_of_lamp_heads() -> void:
	var Veg: GDScript = load("res://world/systems/vegetation.gd")
	var PlantMeshes: GDScript = load("res://world/vegetation/plant_meshes.gd")
	var ext: Vector3 = Veg.crown_extent(PlantMeshes.tree(ShaderMaterial.new()))
	t.ok(ext.x > 3.0 and ext.y > 3.0 and ext.z > ext.y + 4.0, "the tree mesh's crown is measured (%s)" % [ext])
	# a mast's two heads 9.27 m up, 1.75 m either side of its foot; trees at 1.3 m to 9 m from it, one 30 m off
	var foot := Vector3(10.0, 0.5, 20.0)
	var heads := PackedVector3Array([foot + Vector3(1.75, 9.27, 0.0), foot + Vector3(-1.75, 9.27, 0.0)])
	var buf := PackedFloat32Array()
	var spots := [[Vector3(1.3, 0.0, 0.3), 13.8, 4.2], [Vector3(0.0, 0.0, 4.4), 11.7, 4.1], [Vector3(2.0, 0.0, -7.0), 9.8, 4.0], [Vector3(0.5, 0.0, 9.0), 13.1, 4.7], [Vector3(30.0, 0.0, 0.0), 12.0, 4.5]]
	for sp: Array in spots:
		var h: float = sp[1]
		var s := h / 12.0
		var b := Basis(Vector3.UP, 0.7).scaled(Vector3(s, s, s))
		var o: Vector3 = foot + (sp[0] as Vector3) + Vector3.DOWN * 0.5
		buf.append_array(PackedFloat32Array([b.x.x, b.y.x, b.z.x, o.x, b.x.y, b.y.y, b.z.y, o.y, b.x.z, b.y.z, b.z.z, o.z, 0.3, 0.4, 0.2, 0.5, float(sp[2]) / (4.5 * s), 0.95, 0.5, 0.0]))
	var before := 0
	for i in spots.size():
		for hd in heads:
			if Veg.within(Veg.crown_of(buf, i, ext), hd, Veg.CLEAR_M):
				before += 1
	t.ok(before >= 3, "the planting puts heads inside crowns before the trim (%d)" % before)
	var out: Dictionary = Veg.trim_buffer(buf, heads, ext)
	var tb: PackedFloat32Array = out.buf
	var inside := 0
	for i in spots.size():
		var cr: Dictionary = Veg.crown_of(tb, i, ext)
		if float(cr.s) <= 0.0:
			continue
		for hd in heads:
			if Veg.within(cr, hd, Veg.CLEAR_M):
				inside += 1
	t.ok(inside == 0, "0 lamp heads within 1 m of a crown after the trim (%d; %d trees cut back, %d left out)" % [inside, out.trimmed, out.dropped])
	t.ok(int(out.dropped) <= 1, "the trim keeps the trees: at most one left out (%d)" % out.dropped)
	var far := 4 * 20
	var same := true
	for j in 20:
		same = same and is_equal_approx(tb[far + j], buf[far + j])
	t.ok(same, "a tree 30 m from the mast keeps its planting")
	t.ok((Veg.trim_buffer(buf, PackedVector3Array(), ext).buf as PackedFloat32Array) == buf, "no heads: the buffer is the planting")


## P2-441 (owner walk 2026-11-26): a lit face's nearest flood fitting (flood_light.gd faces), the fittings and faces a
## recipe notes, the spill (P2-547: a round, smooth, small pool, _pool_is_round_and_smooth), a
## plinth's group throwing one spill, and the far wash's foot and top on a washed part.
func test_flood_fittings_faces_and_spill() -> void:
	var FL: GDScript = load("res://world/landmarks/flood_light.gd")
	var m := RefCounted.new()
	FL.note_fitting(m, Vector3(0, 0.4, -5.4), Vector3(0, 0.5, 1).normalized(), 0, 3.4)
	FL.note_fitting(m, Vector3(30, 0.4, -5.4), Vector3(0, 0.5, 1).normalized(), 0, 3.4)
	FL.note_face(m, Vector3(-10, 0, -4), Vector3(40, 0, -4))
	FL.note_face(m, Vector3(100, 0, -4), Vector3(140, 0, -4))
	var fits: Array = m.get_meta("fittings")
	t.ok(fits.size() == 2 and (fits[0] as Array).size() == 8 and is_equal_approx(float(fits[0][3]), 3.4) and is_equal_approx(float(fits[0][4]), 1.0) and is_equal_approx(float(fits[0][5]), 1.0) and is_equal_approx(float(fits[0][6]), 1.0) and is_equal_approx(float(fits[0][7]), 0.0), "the fittings are noted with their aim, kind, distance to the face, spill share, reach, and (P2-661) throw and beam edge (0: the fit wash's default)")
	var faces: Array = FL.faces({"fittings": fits, "litFaces": m.get_meta("lit_faces")})
	t.ok(faces.size() == 2, "both faces listed")
	t.ok(absf(float(faces[0][2]) - 1.4) < 0.01, "a face with its floods in front: nearest fitting 1.4 m (%s)" % faces[0][2])
	t.ok(float(faces[1][2]) > 20.0, "a face with no fitting near is told (%s m)" % faces[1][2])
	_pool_is_round_and_smooth(FL)
	t.ok(FL.SPILL_NORMAL_FADE >= 0.65, "steep faces (a moat's wall, a batter) take no spill")
	var g := RefCounted.new()
	for i in 3:
		FL.note_fitting(g, Vector3(i * 0.9, 0.5, 0), Vector3(0, 0.3, 1).normalized(), 1, 9.0, 3.0 if i == 1 else 0.0)
	var shares := (g.get_meta("fittings") as Array).map(func(f: Array) -> float: return float(f[4]))
	t.ok(shares == [0.0, 3.0, 0.0], "a plinth's group throws one spill, on its middle housing")
	t.ok(FL.OWN.has("niche") and FL.OWN.has("glow"), "lamp-lit niches and lenses keep their own surface at every level")


## P2-547 (owner 2026-11-27, "lights inside Redford look very fake ... ground just beneath it or next to it doesn't glow
## smoothly. Plus, these lights are expanding all where"): a flood's ground pool is round (the same light at the same
## distance any way round), falls off smoothly (its light at full night, through the decal's warm colour, steps under
## 0.08 in sRGB luma between 10 cm rings over a dark lawn), is black over the outer band of its square box (no box edge
## from any view), small (gone by POOL_R), and its peak stays under the washed face's light.
func _pool_is_round_and_smooth(FL: GDScript) -> void:
	var img: Image = FL.spill_texture().get_image()
	var n := img.get_width()
	var half := n * 0.5
	var r_px: float = half * FL.POOL_EDGE
	# round: along the box's side and along its diagonal at the same distance from the middle
	var worst := 0.0
	for f in [0.2, 0.4, 0.6, 0.8]:
		var d: float = r_px * f
		var side := img.get_pixel(int(half + d), int(half)).r
		var diag := img.get_pixel(int(half + d * 0.7071), int(half + d * 0.7071)).r
		worst = maxf(worst, absf(side - diag))
	t.ok(worst < 0.04, "the pool is round: side and diagonal agree within 0.04 (%.3f)" % worst)
	# no box edge: black on every pixel of the box's outer band (past POOL_EDGE of its half side)
	var rim := 0.0
	for y in n:
		for x in n:
			if Vector2(x + 0.5 - half, y + 0.5 - half).length() > r_px + 1.5:
				rim = maxf(rim, img.get_pixel(x, y).r)
	t.ok(rim == 0.0, "black over the box's outer band: no box edge reads (brightest %.3f)" % rim)
	# smooth: luma (Rec. 709 on sRGB) of the lawn plus the pool at full night, between 10 cm rings out from the middle
	var e: float = FL.SPILL_E
	var col: Color = FL.SPILL_COLOR
	var lawn := 0.012
	var radius: float = FL.POOL_R
	var step := 0.0
	var prev := -1.0
	var peak := 0.0
	var rr := 0.0
	while rr <= radius + 0.5:
		var v: float = FL.pool(rr / radius) * e
		var c := Color(lawn + v * col.srgb_to_linear().r, lawn + v * col.srgb_to_linear().g, lawn + v * col.srgb_to_linear().b).linear_to_srgb()
		var luma := 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b
		peak = maxf(peak, luma)
		if prev >= 0.0:
			step = maxf(step, absf(luma - prev))
		prev = luma
		rr += 0.1
	t.ok(step <= 0.08, "falls off smoothly: largest luma step between 10 cm rings %.3f (0.08 at most)" % step)
	t.ok(FL.pool(1.0) == 0.0 and FL.pool(0.5) > 0.2 and FL.pool(0.5) < FL.pool(0.25), "bright round the foot, gone at its radius (%.2f at half)" % FL.pool(0.5))
	t.ok(FL.POOL_R <= 4.0 and FL.GATE_POOL_R <= 4.5, "small pools: gone by %.1f m (a gate's plinth %.1f m)" % [FL.POOL_R, FL.GATE_POOL_R])
	t.ok(e <= 0.3, "a pool's light about the washed face's, not a hot spot: emission %.2f at full night" % e)


## P2-462 (checkpoint 2026-11-26, city_mirror: 359 fort spill decals at scale (-1, -1, -1)): a flood's spill decal is
## turned, never mirrored (the project rule: no negative scale anywhere). For fittings aimed every way round, and for the
## baked Red Fort and the landmarks inside its walls, every node FloodLight.attach adds has a basis of positive
## determinant, and the spill keeps its frame: up its +Y (it projects down -Y), out from the face its +Z.
func test_flood_spill_decals_are_never_mirrored() -> void:
	var FL: GDScript = load("res://world/landmarks/flood_light.gd")
	var KitBuild: GDScript = load("res://world/landmarks/kit_build.gd")
	var fits := []
	for i in 16:
		var a := TAU * float(i) / 16.0
		fits.append([Vector3(3.0 * i, 0.4, -5.0), Vector3(sin(a), 0.4, cos(a)).normalized(), i % 2, 3.0, 1.0])
	var root := Node3D.new()
	FL.attach(root, {"fittings": fits})
	var bad := _mirrored(root)
	var spills := root.get_children().filter(func(n: Node) -> bool: return n is Decal)
	t.ok(spills.size() == 16 and bad.is_empty(), "16 aims round: 16 spills, none mirrored (%s)" % ", ".join(bad))
	var framed := 0
	for i in spills.size():
		var b: Basis = (spills[i] as Decal).transform.basis
		var aim: Vector3 = fits[i][1]
		var to := Vector3(aim.x, 0.0, aim.z).normalized()
		if b.y.is_equal_approx(Vector3.UP) and b.z.is_equal_approx(-to):
			framed += 1
	t.ok(framed == spills.size(), "each spill projects down and runs out from its face (%d of %d)" % [framed, spills.size()])
	root.free()
	var doc: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://world/tiles/landmarks.json"))
	var fort := {}
	if doc is Dictionary:
		for lm: Dictionary in (doc as Dictionary).get("landmarks", []):
			if str(lm.get("id", "")) == "red_fort" and lm.get("kit") is Dictionary:
				fort = lm
	if fort.is_empty():
		t.ok(true, "no baked tiles in this checkout (the fort's own spills skipped)")
		return
	var n := 0
	for lm: Dictionary in KitBuild.with_interiors([fort]):
		var r: Dictionary = KitBuild.build(lm)
		var lr := Node3D.new()
		FL.attach(lr, r)
		n += lr.get_children().filter(func(c: Node) -> bool: return c is Decal).size()
		var b2 := _mirrored(lr)
		t.ok(b2.is_empty(), "%s: no mirrored node among its glare and spills (%s)" % [lm.id, ", ".join(b2)])
		lr.free()
	t.ok(n > 0, "the fort and its inside throw spills (%d)" % n)


## The nodes under `root` (itself left out) whose local basis has a negative determinant.
static func _mirrored(root: Node) -> PackedStringArray:
	var out := PackedStringArray()
	var stack: Array = root.get_children()
	while not stack.is_empty():
		var c: Node = stack.pop_back()
		if c is Node3D and (c as Node3D).transform.basis.determinant() < 0.0:
			out.append("%s %s" % [c.get_class(), c.name])
		stack.append_array(c.get_children())
	return out


## P2-565: the golden street's lamps are one white LED fitting (street_lamps_fixed.json `colour`): both of its zones name
## a neutral white (blue over red 0.75 or more), zone_colour answers it inside the box and nothing outside, and a zone
## with no colour keeps the area's draw (transparent).
func test_golden_street_lamps_are_white() -> void:
	var Place: GDScript = load("res://render/street_lamp_place.gd")
	var data: Variant = JSON.parse_string(FileAccess.get_file_as_string(Place.FIXED_PATH))
	if not (data is Dictionary):
		t.ok(false, "the fixed lamps file parses")
		return
	var zones: Array = Place.zones_from(data, Vector2(621.6, 467.2))
	for z: Dictionary in zones:
		if z.id == "pd01" or z.id == "pd01_north":
			var c: Color = z.colour
			t.ok(c.a > 0.0 and c.b / c.r >= 0.75, "%s names a white lamp colour (%s)" % [z.id, c.to_html(false)])
	var inside: Color = Place.zone_colour(zones, Vector3(1325.0, 216.0, -4240.0))
	t.ok(inside.a > 0.0 and inside.b / inside.r >= 0.75, "the corridor's lamps are white at its median (%s)" % inside.to_html(false))
	t.ok(Place.zone_colour(zones, Vector3(0.0, 0.0, 0.0)).a == 0.0, "outside the zones no colour is forced")
	var none: Array = Place.zones_from({"zones": [{"id": "x", "box_km": [0, 0, 1, 1], "lamps": []}]}, Vector2.ZERO)
	t.ok(Place.zone_colour(none, Vector3(500.0, 0.0, -500.0)).a == 0.0, "a zone with no colour keeps the area's draw")


## P2-675 (punch rows 24, 32, 61, 47; the judge 2026-12-01 and the night photos lal_mandir_2023-09-22 and
## fort_wall_2019-05-25): the baked Lal Mandir's spires carry string lights (over 1,000 bulbs, every one within 0.3 m of
## a spire's outline, none under the terrace), a flood on each of the four sides of every spire, a red wash (its tint's
## green under half its red) and the top spots' soft cone (36 degrees or wider); the beacons' lamps sit on the spires'
## tips (within 1 m of a spire's axis); the fort wall's floods stand 15 m apart, its ground spill on every other one.
func test_lal_mandir_string_lights_and_spire_floods() -> void:
	var KitBuild: GDScript = load("res://world/landmarks/kit_build.gd")
	var JT: GDScript = load("res://world/landmarks/recipes/jain_temple.gd")
	var Fit: GDScript = load("res://world/landmarks/recipes/jain_temple_roof_fittings.gd")
	var Beacons: GDScript = load("res://render/beacons.gd")
	var RF: GDScript = load("res://world/landmarks/recipes/red_fort.gd")
	var lm: Dictionary = {}
	var doc: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://world/tiles/landmarks.json"))
	if doc is Dictionary:
		for l: Dictionary in doc.landmarks:
			if str(l.id) == "sri_digambar_lal_jain_temple_way_265824666":
				lm = l
	t.ok(not lm.is_empty(), "the Lal Mandir is in the baked landmark file")
	if lm.is_empty():
		return
	var spires: Array = JT.spires_of(lm)
	t.ok(spires.size() == 3, "three spires (%d)" % spires.size())
	var r: Dictionary = KitBuild.build(lm)
	var bulbs: PackedVector3Array = r.get("bulbs", PackedVector3Array())
	var off := 0
	for p in bulbs:
		var best := INF
		for sp: Dictionary in spires:
			var c: Vector2 = sp.c
			var hw := float(sp.w) * 0.5 * 1.05 + 0.1
			# the square round the spire at its widest (the ledges stand out to hw); a bulb is off when it is outside
			# every spire's square, or under the spire's foot
			var d := maxf(absf(p.x - c.x), absf(p.z - c.y)) - hw
			if p.y >= JT.ROOF_Y + 1.3:
				best = minf(best, d)
		if best > 0.3:
			off += 1
	t.ok(bulbs.size() > 1000 and off == 0, "string lights on the spires: %d bulbs, %d off a spire's outline" % [bulbs.size(), off])
	var sides := 0
	for sp: Dictionary in spires:
		var seen := {}
		for f: Array in r.fittings:
			var lens: Vector3 = f[0]
			var aim: Vector3 = f[1]
			if aim.y < 0.2:
				continue
			var d := Vector2(lens.x, lens.z) - (sp.c as Vector2)
			if d.length() > float(sp.w) * 0.62 + 2.0:
				continue
			seen[Vector2i(roundi(d.normalized().x), roundi(d.normalized().y))] = true
		sides += mini(seen.size(), 4)
	t.ok(sides == 12, "every spire washed from all four sides (%d of 12)" % sides)
	var tint: Array = JT.SPIRE_FLOOD.get("tint", [1.0, 1.0, 1.0])
	t.ok(float(tint[1]) < 0.5 * float(tint[0]), "the spires' wash reads red, not orange: tint %s" % [tint])
	t.ok(Fit.TOP_EDGE_DEG >= 36.0, "the top spots' cone is soft (%.0f degrees): no egg-shaped patch" % Fit.TOP_EDGE_DEG)
	var tips: PackedVector3Array = Beacons.spire_tips(lm)
	var o := Vector3(float(lm.pos[0]), float(lm.pos[1]), float(lm.pos[2]))
	var on := 0
	for p in tips:
		for sp: Dictionary in spires:
			if Vector2(p.x - o.x, p.z - o.z).distance_to(sp.c) < 1.0:
				on += 1
				break
	t.ok(tips.size() == 3 and on == 3, "the beacons sit on the spires' tips (%d of %d)" % [on, tips.size()])
	t.ok(RF.FLOOD_EVERY_M <= 15.0, "the fort wall's floods stand %.0f m apart (15 at most)" % RF.FLOOD_EVERY_M)
