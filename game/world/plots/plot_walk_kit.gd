## The Chowk's raised shop-front walk (P2-310, owner 2026-11-22 note 9 and his Street View photo of Chandni Chowk,
## October 2025: the walk in front of the shops stands a step above the sandstone carriage space, carries a tactile
## line for blind walkers, and the carved bollards line its edge). The plot pass lays it in front of the fronts as the
## wall piece `strip_chowk`: pairs of points, a point of the walk's step line and its back point under the front's wall
## (the walk on the step line's left; tools/plots/place_pieces.ts frontWalks, frontwalk.ts walkPairs;
## harness/data/street_surfaces.json `front_walk`, which test_plots.gd checks against the sizes here); plot_kit.gd
## wall() draws it with strip_chowk(), plot_dress.gd gives it walk_solids() as one static body a tile (body()). The
## bollards along its step are library props of the dressing.
## Pure geometry, safe on a worker thread (body() is main thread only).
extends RefCounted

const Geo := preload("res://scenes/standin/geo.gd")
const Kit := preload("res://scenes/standin/kit.gd")
const Dress := preload("res://world/plots/plot_dress_kit.gd")
const Layers := preload("res://world/kits/layers.gd")

## The walk's height over the paving, the step stone's depth, the tactile line's middle (metres in from the step) and
## its width.
const WALK_H := 0.15
const STEP_D := 0.25
const TACTILE_IN := 1.2
const TACTILE_W := 0.4
## The tactile line (P2-310 round 2; grey bars on grey read as a drain grating at eye level): as the owner's photo 10
## shows it, a band of small grey granite setts about 10 cm square (the "walk_tactile" surface draws them, each its own
## tone in dark joints), their rough heads standing a centimetre proud of the slabs.
const TILE := Color("#726f69")
const SETT_UP := 0.01
## The top's vertex colour: alpha 0.5 marks the walk to the Chowk's ground shader (ground_cover.gdshader), r the metres
## in from the step / R_SCALE (its lip grime, the spill at the fronts).
const MARK_A := 0.5
const R_SCALE := 4.0

## The live walk bodies (body RID -> true): a probe of the tiles' own ground leaves them out (world_stream.gd ground_at
## tiles_only), as it leaves out the landmark kits and the dressing; people and wheels stand on them.
static var live := {}


## The walk from its pairs `pts` (tile metres, the ground under each point): the step stone along the step line (a
## darker red sandstone), its paved top into `top` (the "slab_chowk" quads of plot_kit: the Chowk's own surface of
## ground_cover.gdshader, surface 3, its slabs whatever the cover under it) back to the back points (under
## the fronts' walls), the tactile line (a band of grey setts a centimetre proud of the top) and
## ramps down at both ends (a gali mouth, a corner). Its top stands WALK_H over the ground of each point.
static func strip_chowk(s: Geo.Sink, top: RefCounted, pts0: PackedVector3Array) -> void:
	var pts := _settled(pts0)
	var stone := Kit.SAND_RED.darkened(0.4)
	var up := Vector3(0, WALK_H, 0)
	var n_pairs := pts.size() / 2
	for k in range(1, n_pairs):
		var a := pts[2 * k - 2]
		var b := pts[2 * k]
		var ab := pts[2 * k - 1]
		var bb := pts[2 * k + 1]
		var d := Vector3(b.x - a.x, 0, b.z - a.z)
		if d.length() < 0.02:
			continue
		var t := d.normalized()
		var n := Vector3(-t.z, 0, t.x)
		# (the corners in order a, b, bb, ab: quad_up keeps each corner's colour with its point)
		_top_quad(top, [a + n * STEP_D + up, b + n * STEP_D + up, bb + up, ab + up], [STEP_D, STEP_D, _depth(b, bb), _depth(a, ab)])
		# every other piece a layer wider and taller: neighbours never share a face at the joint (P2-076)
		var o := Layers.STEP if k % 2 == 0 else 0.0
		var sc := STEP_D * 0.5
		Dress._seg_box(s, "walk_stone", stone, a + n * sc, b + n * sc, STEP_D + 2.0 * o, -0.12, WALK_H + Layers.STEP + o, 0.02)
		# the tactile line where the walk is deep enough to hold it
		if minf(_depth(a, ab), _depth(b, bb)) < TACTILE_IN + TACTILE_W:
			continue
		# on the top where it runs (the top leans with the ground from the step to the back)
		var ta := _on_top(a, ab, TACTILE_IN, n)
		var tb := _on_top(b, bb, TACTILE_IN, n)
		Dress._seg_box(s, "walk_tactile", TILE, ta, tb, TACTILE_W + 2.0 * o, WALK_H - 0.02, WALK_H + SETT_UP + o)
	# ramps down at both ends, as deep as the walk there
	if n_pairs < 2:
		return
	for end in [0, 1]:
		var i0 := 0 if end == 0 else n_pairs - 1
		var i1 := 1 if end == 0 else n_pairs - 2
		var e0 := pts[2 * i0]
		var eb := pts[2 * i0 + 1]
		var dd := Vector3(e0.x - pts[2 * i1].x, 0, e0.z - pts[2 * i1].z)
		if dd.length() < 0.02:
			continue
		var t := dd.normalized()
		_top_quad(top, [e0 + up, eb + up, eb + t * 1.2, e0 + t * 1.2], [0.0, _depth(e0, eb), _depth(e0, eb), 0.0])


## One quad of the walk's top (corners counter-clockwise or not: quad_up winds it up), each corner marked with its
## metres in from the step (MARK_A, R_SCALE).
static func _top_quad(top: RefCounted, p: Array, d: Array) -> void:
	var c := []
	for k in 4:
		c.append(Color(clampf(float(d[k]) / R_SCALE, 0.0, 1.0), 1.0, 1.0, MARK_A))
	top.quad_up_c(p[0], p[1], p[2], p[3], c)


## The pairs with each back point's height held within a 3 percent fall of its step's (a back point lies under a
## wall, where the plot pass reads the ground of the nearest open cell: never let it tip the top).
static func _settled(pts: PackedVector3Array) -> PackedVector3Array:
	var out := pts.duplicate()
	for k in range(0, out.size() - 1, 2):
		var lim := 0.03 * _depth(out[k], out[k + 1])
		out[k + 1].y = clampf(out[k + 1].y, out[k].y - lim, out[k].y + lim)
	return out


## The point `d` m in from a step point toward its back, at the height the top has there (its ground y).
static func _on_top(step: Vector3, back: Vector3, d: float, n: Vector3) -> Vector3:
	var f := clampf(d / maxf(_depth(step, back), 0.01), 0.0, 1.0)
	var p := step + n * d
	p.y = lerpf(step.y, back.y, f)
	return p


static func _depth(step: Vector3, back: Vector3) -> float:
	return Vector2(back.x - step.x, back.z - step.z).length()


## The colliders of a walk from its pairs: per piece of its step line a box under its top as deep as the mean of its two
## ends, [Transform3D of the box's middle (tile metres), half extents]; the box reaches 10 cm under the lower ground.
static func walk_solids(pts0: PackedVector3Array) -> Array:
	var pts := _settled(pts0)
	var out := []
	for k in range(1, pts.size() / 2):
		var a := pts[2 * k - 2]
		var b := pts[2 * k]
		var d := Vector3(b.x - a.x, 0, b.z - a.z)
		var l := d.length()
		if l < 0.05:
			continue
		var t := d / l
		var n := Vector3(-t.z, 0, t.x)
		var depth := (_depth(a, pts[2 * k - 1]) + _depth(b, pts[2 * k + 1])) * 0.5
		var base := minf(a.y, b.y) - 0.1
		var top := maxf(a.y, b.y) + WALK_H
		var mid := (a + b) * 0.5 + n * (depth * 0.5)
		mid.y = (base + top) * 0.5
		# x along the line, y up, z the left normal (t x up = n: a right-handed basis, never mirrored)
		out.append([Transform3D(Basis(t, Vector3.UP, n), mid), Vector3(l * 0.5, (top - base) * 0.5, depth * 0.5)])
	return out


## One static body on the world layer (1) with a box per piece of a tile's walks: the person on foot steps up onto it,
## a wheel meets its step like a kerb, the camera keeps out of it. {body, shapes, n} or {} (freed like a parked body,
## traffic_solid.gd free_parked). Main thread.
static func body(space: RID, boxes: Array, origin: Vector3) -> Dictionary:
	if boxes.is_empty() or not space.is_valid():
		return {}
	var rid := PhysicsServer3D.body_create()
	PhysicsServer3D.body_set_mode(rid, PhysicsServer3D.BODY_MODE_STATIC)
	PhysicsServer3D.body_set_collision_layer(rid, 1)
	PhysicsServer3D.body_set_collision_mask(rid, 0)
	PhysicsServer3D.body_set_state(rid, PhysicsServer3D.BODY_STATE_TRANSFORM, Transform3D(Basis.IDENTITY, origin))
	var shapes: Array[RID] = []
	for b: Array in boxes:
		var shape := PhysicsServer3D.box_shape_create()
		PhysicsServer3D.shape_set_data(shape, b[1] as Vector3)
		PhysicsServer3D.body_add_shape(rid, shape, b[0] as Transform3D)
		shapes.append(shape)
	PhysicsServer3D.body_set_space(rid, space)
	live[rid] = true
	return {"body": rid, "shapes": shapes, "n": boxes.size()}


## Takes a body made by body() off the live list before it is freed; any other body dictionary passes through.
static func forget(d: Dictionary) -> Dictionary:
	if d.has("body"):
		live.erase(d.body)
	return d
