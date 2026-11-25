## The golden street's lights (P2-164): its lamps from the blueprint (game/data/street_lamps_fixed.json,
## game/render/street_lamp_place.gd fixed), the street lamp rig's night numbers for its fault list.
extends RefCounted

const Lamps := preload("res://render/street_lamps.gd")

var t
var tree: SceneTree


## P2-164: the golden street's lamps follow its blueprint (game/data/street_lamps_fixed.json from
## harness/data/blueprints/chandni_chowk_main.json golden D1 and F1): 4 twin-arm masts on the median at y 4.635 to 4.740,
## fort side poles offset from them, the crossing's mast at its north-west corner (X1, round 2), every point inside the zone's box (where the lattice places none); no haze cone in
## clear air; the rig ranks a pole before a gali bulb.
func test_golden_street_lamps_follow_the_blueprint() -> void:
	var Place: GDScript = load("res://render/street_lamp_place.gd")
	var data: Variant = JSON.parse_string(FileAccess.get_file_as_string(Place.FIXED_PATH))
	t.ok(data is Dictionary, "the fixed lamps file parses")
	if not (data is Dictionary):
		return
	var off := Vector2(621.6, 467.2)
	var zones: Array = Place.zones_from(data, off)
	var pd: Dictionary = {}
	for z: Dictionary in zones:
		if z.id == "pd01":
			pd = z
	t.ok(not pd.is_empty(), "the PD-01 zone is there")
	if pd.is_empty():
		return
	var masts: Array = []
	var poles := 0
	var corner := 0
	for l: Dictionary in pd.lamps:
		if not is_nan(float(l.arms)):
			# X1 (round 2): the crossing's mast at its north-west corner, arms north and south over the junction
			corner += 1
			t.ok(absf(float(l.at.x) - (0.707 * 1000.0 + off.x)) < 0.5 and absf(float(l.at.z) - (-(4.7885 * 1000.0) + off.y)) < 0.5, "the crossing mast at the blueprint's X1 point (%s)" % [l.at])
			t.ok(float(l.reach) > 22.0 and float(l.gain) > 1.0, "the crossing is lit one class higher than its road (reach %s, gain %s)" % [l.reach, l.gain])
			t.ok((pd.rect as Rect2).has_point(Vector2(l.at.x, l.at.z)), "the crossing mast inside the zone's box")
			continue
		t.ok((pd.rect as Rect2).has_point(Vector2(l.at.x, l.at.z)), "%s at %s inside the zone's box" % [l.kind, l.at])
		t.ok(Place.in_zone(zones, l.at), "in_zone says so")
		if l.kind == "mast":
			masts.append(snappedf(-(float(l.at.z) - off.y) / 1000.0, 0.0001))
		else:
			poles += 1
			t.ok(l.side == "east", "the poles stand on the fort (east) side")
	masts.sort()
	t.ok(masts == [4.635, 4.67, 4.705, 4.74], "4 median masts at the blueprint's y (%s)" % [masts])
	t.ok(corner == 1, "1 crossing mast (X1) (%d)" % corner)
	t.ok(poles >= 3 and poles <= 5, "the fort side poles, every 35 m less the auto rank (%d)" % poles)
	t.ok(not Place.in_zone(zones, Vector3(0.0, 0.0, 0.0)), "the rest of the city keeps the lattice")
	# the north end of the box stops short of the street north of the crossing (south_drive's lattice poles stay)
	t.ok(not Place.in_zone(zones, Vector3(0.712 * 1000.0 + off.x, 0.0, -(4.80 * 1000.0) + off.y)), "north of the crossing is lattice")
	t.ok(Lamps.CONES == 0.0 and float(Lamps.tune_defaults().cones) == 0.0, "no lamp cone shafts in clear air")
	t.ok(Lamps.WALL_BEHIND_M > 0.0, "a pole outranks a gali bulb for a real light")
	t.ok(Lamps.SPOT_SPEC <= 0.6, "a matte dry road: the lamps' specular stays low")
