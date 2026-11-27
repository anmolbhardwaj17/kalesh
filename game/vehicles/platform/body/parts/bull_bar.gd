## The bull bar (P2-343, harness/design/VEHICLE_PLATFORM.md section 12): the build sheet's `bumper_f: bull_bar`
## variant, a code part added to a body pack (an imported one too) as its own part, so it dents and falls by the
## breaking parts rules (damage/breaking_parts.gd) like any other. Built in the pack's level format (pack_geo.gd) from
## the front bumper's box and the pack's `bull_bar` mount: two uprights ahead of the bumper face, a top hoop over the
## grille's lower edge with its bent corners, a middle rail, two side wings swept back round the bumper's corners, a
## skid plate and two frame brackets under the bumper. Every tube is a chamfered box between two points, each side
## built by its own points (never a negative scale). Class 9 (the second paint), so a sheet's second colour paints it.
## add(pack, spec) answers a copy of the pack with the part in it (the cached pack is never changed); {} when the pack
## has no front bumper. No class_name: loaded by path.
extends RefCounted

const PackGeo := preload("res://vehicles/platform/pack_geo.gd")

const ID := "bull_bar"
## Powder coated steel, a little lighter than the black cladding so the tubes read against it.
const COLOUR := Color(0.13, 0.135, 0.14)
const CLS_PAINT2 := 9
const TUBE := 0.06
const WING := 0.05
## The bar's front tubes stand this far ahead of the bumper's face (at the bar's height band).
const AHEAD := 0.08
const DENT := 0.6


## A copy of the pack with the bull bar part: spec {kg, hold_n}. Its mount `screws` (bolted to the frame through two
## brackets: it hangs by one, then falls), its damage `hang_fall`.
static func add(pack: Dictionary, spec: Dictionary = {}) -> Dictionary:
	var parts: Dictionary = pack.get("parts", {})
	if not parts.has("bumper_f") or parts.has(ID):
		return {}
	var vs: PackedVector3Array = parts.bumper_f.levels[0].verts
	var bb := _box(vs)
	# the bumper's face where the bar stands: its foremost point at the bar's height band, inboard of the uprights' wings
	var face := INF
	var y0 := bb.position.y + bb.size.y * 0.3
	for v: Vector3 in vs:
		if absf(v.x) < 0.45 and v.y > y0 and v.y < bb.end.y:
			face = minf(face, v.z)
	bb.position.z = face if face < INF else bb.position.z
	var idx := 1
	for id: String in parts:
		idx = maxi(idx, int(parts[id].idx) + 1)
	if idx > 254:
		return {}
	var lv := build(bb, idx, pack.get("mounts", {}).get("bull_bar", {}))
	var out := pack.duplicate()
	out.parts = parts.duplicate()
	out.order = (pack.order as Array).duplicate()
	out.parts[ID] = {"idx": idx, "glass": false, "levels": [lv, lv, lv, lv], "hull": "", "budget": 1200,
		"mount": {"kind": "screws", "parent": ""},
		"damage": {"dent_m": 0.08, "breaks": "hang_fall", "hold_n": float(spec.get("hold_n", 2600.0)), "mass_kg": float(spec.get("kg", 28.0))}}
	out.order.append(ID)
	out["variant_parts"] = [ID]
	return out


## The bar's level arrays from the front bumper's box (pack space: x right, y up, z back) and the mount.
static func build(bb: AABB, idx: int, mount: Dictionary) -> Dictionary:
	var g := PackGeo.new()
	g.set_part(idx, DENT)
	g.set_paint(COLOUR, CLS_PAINT2, 1.0)
	var zf := bb.position.z - AHEAD
	var lo := bb.position.y
	var hi := bb.end.y
	var mid_y := lerpf(lo, hi, 0.55)
	# the top hoop clears the bumper's top and stands over the grille's lower edge; a mount gives its height
	# its top under the bonnet's leading edge, across the grille
	var top := hi + 0.16
	if mount.get("pos") is Vector3:
		top = clampf((mount.pos as Vector3).y + 0.2, hi + 0.08, hi + 0.2)
	lo += bb.size.y * 0.18
	var ux := 0.36
	var corner := 0.08
	for s: float in [-1.0, 1.0]:
		# the upright, leaning back a little toward its top
		_tube(g, Vector3(s * ux, lo + 0.04, zf), Vector3(s * ux, top - corner, zf + 0.03), TUBE)
		# the hoop's bent corner
		_tube(g, Vector3(s * ux, top - corner, zf + 0.03), Vector3(s * (ux - corner), top, zf + 0.035), TUBE)
		# the side wing: out from the upright round the bumper's corner and back
		var wx := minf(bb.end.x - 0.06, ux + 0.32)
		_tube(g, Vector3(s * ux, mid_y, zf), Vector3(s * (wx - 0.08), mid_y + 0.02, zf + 0.06), WING)
		_tube(g, Vector3(s * (wx - 0.08), mid_y + 0.02, zf + 0.06), Vector3(s * wx, mid_y + 0.02, zf + 0.2), WING)
		# the frame bracket under the bumper
		g.cbox_in(Basis.IDENTITY, Vector3(s * ux, lo - 0.015, zf + 0.17), Vector3(0.05, 0.02, 0.3), 0.004, 0.5)
	# the hoop's top, the middle rail and the skid plate between the uprights
	_tube(g, Vector3(-(ux - corner), top, zf + 0.035), Vector3(ux - corner, top, zf + 0.035), TUBE)
	_tube(g, Vector3(-ux, hi + 0.05, zf + 0.01), Vector3(ux, hi + 0.05, zf + 0.01), TUBE * 0.85)
	var skid := Basis(Vector3.RIGHT, deg_to_rad(-35.0))
	g.cbox_in(skid, Vector3(0.0, lo + 0.07, zf + 0.02), Vector3(ux * 2.0 - TUBE, 0.12, 0.012), 0.004, 0.5)
	return g.arrays()


## A round-ish tube from a to b: a box with chamfers of a third of its width (an octagon across).
static func _tube(g: RefCounted, a: Vector3, b: Vector3, d: float) -> void:
	var dir := b - a
	var len := dir.length()
	if len < 1e-4:
		return
	var up := Vector3.UP if absf(dir.normalized().dot(Vector3.UP)) < 0.95 else Vector3.BACK
	var bas := Basis.looking_at(dir, up)
	# tubes overlap at their joints by half a width, as welded ends do
	g.cbox_in(bas, (a + b) * 0.5, Vector3(d, d, len + d * 0.5), d * 0.3, 0.5)


static func _box(vs: PackedVector3Array) -> AABB:
	var b := AABB(vs[0], Vector3.ZERO)
	for v: Vector3 in vs:
		b = b.expand(v)
	return b
