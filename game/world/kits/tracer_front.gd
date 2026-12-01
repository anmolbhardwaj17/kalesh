## The tracer front (P2-747, harness/design/GOLDEN_FINISH_PLAN.md section 3): one finished shop-house front on the
## golden market front, behind the switch `--surfaces=sets` (surface_sets.gd; off by default, so the owner's A/B is
## the switch alone). The front is the three-storey red market block the finish view pd01_market_fp_n sees on its left
## (blueprint chandni_chowk_main golden, the market front: its face at about world x 1291.3, z -4216 to -4225.5).
## On that front the kit's facade modules (buildings.gd cells_of) are swapped by their bake transform:
##   gf_shop         kept (its opening, shutter drum, piers and the shop room the owner's room image fills); its small
##                   kit pieces (boards, awnings) left out; a library sign frame (facade_sign_frame) on its lintel band
##   up_window, up_blank    the library window bay (facade_window_bay): frame, sill, lintel, chhajja, grille, AC unit
##   up_balcony and the middle bay of the first floor    the library balcony bay (facade_balcony_bay): slab, iron rail
##   roof_parapet    the library parapet with its coping (facade_parapet)
## Each piece is drawn in the module frame (x along the wall to the right seen from outside, y up, z out of the wall,
## a 3 m bay), so the bay transform places and scales it like the module it replaces. The pieces come from the prop
## library (game/assets/library/<kind>/, tools/assets/props_build.mjs through the intake), never a mesh made here; the
## wall wear decals (P2-753's wall atlas) are quads a layer step (layers.gd) off the pieces' wall face.
## Pure data and static helpers; `cells` runs on the worker pool, `place` on the main thread.
extends RefCounted

const Sets := preload("res://render/materials/surface_sets.gd")
const Placer := preload("res://world/props/prop_placer.gd")
const Decals := preload("res://world/kits/tracer_decals.gd")
## the front's faces in world metres: [x from, x to, z from, z to, the way the wall faces]. The east faces of the
## three-storey block and its narrow neighbour onto the market footpath, and the neighbour's south side, which
## pd01_market_fp_n sees full on at its left edge.
const FRONTS := [
	[1288.8, 1293.8, -4225.6, -4212.0, Vector3(1.0, 0.0, 0.0)],
	[1283.5, 1291.5, -4213.8, -4211.2, Vector3(0.0, 0.0, 1.0)],
]
## (fp_n sees the narrow neighbour's south side over the one-storey block in front of it: a blank shell wall with no
## kit modules) bays laid on that side as if the kit had placed them: [part, world x of the bay's centre, foot y, bay
## width]; the face at SIDE_Z, facing south (+Z). Measured on the bake of 2026-12-02 (city('surface') probes).
const SIDE_Z := -4212.62
const SIDE := [
	["up_window", 1285.9, 220.78, 3.15], ["up_window", 1289.05, 220.78, 3.15],
	["up_window", 1285.9, 223.98, 3.15], ["up_window", 1289.05, 223.98, 3.15],
	["up_window", 1282.75, 223.98, 3.15], ["up_window", 1279.6, 223.98, 3.15],
	["roof_parapet", 1279.6, 227.18, 3.15], ["roof_parapet", 1282.75, 227.18, 3.15],
	["roof_parapet", 1285.9, 227.18, 3.15], ["roof_parapet", 1289.05, 227.18, 3.15],
]
const SWAP := {"up_window": "facade_window_bay", "up_blank": "facade_window_bay", "up_balcony": "facade_balcony_bay",
	"roof_parapet": "facade_parapet"}
const SIGN := "facade_sign_frame"
const FLIP := Transform3D(Basis(Vector3.UP, PI), Vector3.ZERO)
const KINDS := ["facade_sign_frame", "facade_window_bay", "facade_balcony_bay", "facade_parapet"]

static var _on := -1
## what the last place() met: [part, world x, y, z, bay width, storey height] per module (for city info and the harness)
static var seen: Array = []
## how many wear marks the front carries
static var decals := 0


## True with the switch on (read once per run).
static func on() -> bool:
	if _on < 0:
		_on = 1 if Sets.enabled() else 0
	return _on == 1


## The face of the tracer front a module stands on (FRONTS index), or -1: its origin (world metres) inside the face's
## box and its wall normal (basis z of the bake transform at `b`) facing the face's way.
static func front_of(wx: float, wz: float, f: PackedFloat32Array, b: int) -> int:
	var n := Vector3(f[b + 2], f[b + 6], f[b + 10]).normalized()
	for i in FRONTS.size():
		var r: Array = FRONTS[i]
		if wx >= r[0] and wx <= r[1] and wz >= r[2] and wz <= r[3] and n.dot(r[4]) > 0.9:
			return i
	return -1


## A bake transform (12 floats of a MultiMesh buffer from `b`) as a Transform3D, origin in the tile's frame.
static func xf_of(f: PackedFloat32Array, b: int) -> Transform3D:
	return Transform3D(Basis(Vector3(f[b], f[b + 4], f[b + 8]), Vector3(f[b + 1], f[b + 5], f[b + 9]),
		Vector3(f[b + 2], f[b + 6], f[b + 10])), Vector3(f[b + 3], f[b + 7], f[b + 11]))


## What the tracer does with a kit module of part `part` on the front: "keep" (the module stays, its small pieces go),
## or the library kind that replaces it. `first_floor_mid`: the module is the middle bay of the first floor.
static func swap_of(part: String, first_floor_mid: bool) -> String:
	if part == "gf_shop" or part.begins_with("gf_"):
		return "keep"
	if first_floor_mid and (part == "up_window" or part == "up_blank" or part == "up_balcony"):
		return "facade_balcony_bay"
	return str(SWAP.get(part, "keep"))


## The library items of the front from its swapped modules: [{part, xf}] (xf in the tile frame) -> [{id, xf}] with the
## sign frame on every shop bay and the middle first floor bay as the balcony. Pure.
static func items(mods: Array) -> Array:
	var out := []
	# the first floor: the lowest row of upper bays; its middle bay by x along the wall
	var ups := []
	var low := INF
	for m: Dictionary in mods:
		if str(m.part).begins_with("up_") and int(m.get("front", 0)) == 0:
			low = minf(low, (m.xf as Transform3D).origin.y)
	for m: Dictionary in mods:
		if str(m.part).begins_with("up_") and int(m.get("front", 0)) == 0 and absf((m.xf as Transform3D).origin.y - low) < 0.5:
			ups.append(m)
	ups.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return (a.xf as Transform3D).origin.z > (b.xf as Transform3D).origin.z)
	var mid: Dictionary = ups[ups.size() / 2] if not ups.is_empty() else {}
	# the owner's board goes on one shop only (no board twice on a front)
	var signed := false
	for m: Dictionary in mods:
		var part := str(m.part)
		# a library piece faces -Z (its front) with +X on the viewer's right; the module frame faces +Z: turn it round
		var xf: Transform3D = (m.xf as Transform3D) * FLIP
		if part == "gf_shop" and not signed:
			signed = true
			# the board keeps its print's aspect: its width takes the storey's scale, not the bay's
			xf.basis.x = xf.basis.x.normalized() * xf.basis.y.length()
			out.append({"id": SIGN, "xf": xf})
			continue
		var k := swap_of(part, not mid.is_empty() and m == mid)
		if k != "keep":
			out.append({"id": k, "xf": xf})
	return out


## Main thread: the pieces and decals of the front into `root` at the tile's origin. Returns the node (or null).
static func place(root: Node3D, tile_id: String, origin: Vector3, mods: Array) -> Node3D:
	# the side bays, in the tile's frame (the parapet's storey scale as the kit's: 0.9)
	mods = mods.duplicate()
	for sb: Array in SIDE:
		var sy := 0.9 if str(sb[0]) == "roof_parapet" else 1.0
		var b := Basis(Vector3(float(sb[3]) / 3.0, 0.0, 0.0), Vector3(0.0, sy, 0.0), Vector3(0.0, 0.0, 1.0))
		mods.append({"part": sb[0], "xf": Transform3D(b, Vector3(float(sb[1]), float(sb[2]), SIDE_Z) - origin), "front": 1})
	seen = []
	for m: Dictionary in mods:
		var x: Transform3D = m.xf
		seen.append([m.part, snappedf(origin.x + x.origin.x, 0.01), snappedf(origin.y + x.origin.y, 0.01), snappedf(origin.z + x.origin.z, 0.01),
			snappedf(x.basis.x.length() * 3.0, 0.01), snappedf(x.basis.y.length() * 3.2, 0.01)])
	var its := items(mods)
	if its.is_empty():
		return null
	var holder := Node3D.new()
	holder.name = "tracer_front_%s" % tile_id
	holder.position = origin
	root.add_child(holder)
	Placer.place(holder, its, "TracerPieces", "tracer")
	# the marks lie on the pieces and on the kit's door bays the front keeps
	var marked := its.duplicate()
	for m: Dictionary in mods:
		if str(m.part) == "gf_door":
			marked.append({"id": "gf_door", "xf": (m.xf as Transform3D) * FLIP})
	decals = Decals.place(holder, marked)
	return holder
