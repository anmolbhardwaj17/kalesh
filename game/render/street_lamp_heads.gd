## The heads of the street lamp rig (game/render/street_lamps.gd; split out of it in P2-669, no change of behaviour):
## fills the rig's poles, wall brackets, zone masts, lenses and halos from a placement (street_lamp_place.gd finish:
## feet, walls, masts) and its per-head lists (position, aim, colour, energy, range, pool, old city, flicker). Static:
## the state is the rig's (`rig`, its members and constants).
extends RefCounted

const Meshes := preload("res://render/street_lamp_meshes.gd")
const Place := preload("res://render/street_lamp_place.gd")


static func fill(rig: Node, feet: Array, walls: Array, masts := [], fixed_from := -1) -> void:
	rig._fixed.clear()
	rig._reach.clear()
	if fixed_from >= 0:
		for i in range(fixed_from, feet.size()):
			rig._fixed.append(i)
	var pm: MultiMesh = rig._poles.multimesh
	var bm: MultiMesh = rig._brackets.multimesh
	var hm: MultiMesh = rig._glow.multimesh
	var om: MultiMesh = rig._halos.multimesh
	pm.instance_count = feet.size()
	bm.instance_count = walls.size()
	hm.instance_count = feet.size() + walls.size() + masts.size() * 2
	om.instance_count = feet.size() + walls.size() + masts.size() * 2
	if rig._masts != null:
		rig._masts.multimesh.instance_count = masts.size()
	rig.mast_at = masts
	rig._range_now.clear()
	rig._cap.clear()
	for a: Array in [rig._heads, rig._aim, rig._col, rig._head_e, rig._range, rig._pool, rig._old, rig._flicker]:
		a.clear()
	for k in ["led", "sodium", "bulb", "dead", "flicker"]:
		rig.stats[k] = 0
	for i in feet.size():
		var foot: Vector3 = feet[i][0]
		var out: Vector3 = feet[i][1]
		var b := Basis(Vector3.UP.cross(out), Vector3.UP, out)
		var deck := (feet[i] as Array).size() > 2
		pm.set_instance_transform(i, Transform3D(b.scaled(Vector3.ZERO) if deck else b, foot))
		var head: Vector3 = feet[i][2] if deck else foot + out * Place.ARM + Vector3.UP * (Place.POLE_H - 0.15)
		hm.set_instance_transform(i, Transform3D(b, head))
		om.set_instance_transform(i, Transform3D(Basis(), head + Vector3.DOWN * 0.08))
		# down and a little toward the road: the pool's centre about 2.5 m out from the head, rig.POOL_ALONG by rig.POOL_ACROSS
		# (round 2: 18 by 10 read as a blob). P2-673: a deck kit lamp [road, out, head, gain], its pole the kit's, its
		# light no further than Place.DECK_UNDER under its deck (the rig's lights cast no shadow: it would light the ground below)
		if deck:
			rig._cap[i] = head.y - foot.y + (float(feet[i][4]) if feet[i].size() > 4 else Place.DECK_UNDER)
		add_head(rig, i, foot, head, (Vector3.DOWN + out * 0.3).normalized(), false, rig.POLE_E * (float(feet[i][3]) if deck else 1.0), 0.0, Vector3(rig.POOL_ALONG * (Place.DECK_ALONG if deck else 1.0), rig.POOL_ACROSS, foot.y))
	for j in walls.size():
		var foot: Vector3 = walls[j][0]
		var out: Vector3 = walls[j][1]
		var b := Basis(Vector3.UP.cross(out), Vector3.UP, out)
		bm.set_instance_transform(j, Transform3D(b, foot))
		var i := feet.size() + j
		var head: Vector3 = foot + out * rig.BRACKET + Vector3.UP * 0.02
		hm.set_instance_transform(i, Transform3D(b.scaled(Vector3(0.6, 1.0, 0.45)), head))
		om.set_instance_transform(i, Transform3D(Basis().scaled(Vector3(0.6, 0.6, 0.6)), head + Vector3.DOWN * 0.06))
		add_head(rig, i, foot, head, (Vector3.DOWN + out * 0.45).normalized(), true, rig.BULB_E, 10.0, Vector3(10.0, 7.0, foot.y - 4.2))
	# the zones' twin-arm masts (P2-164): its own lenses glow (no rig lens), never dead or flickering
	for m in masts.size():
		var foot: Vector3 = masts[m][0]
		var out: Vector3 = masts[m][1]
		var b := Basis(out, Vector3.UP, out.cross(Vector3.UP))
		rig._masts.multimesh.set_instance_transform(m, Transform3D(b, foot))
		for a in 2:
			var i := feet.size() + walls.size() + m * 2 + a
			var head: Vector3 = foot + b * (Place.MAST_LIGHTS[a] as Vector3)
			var arm: Vector3 = masts[m][1] if a == 0 else masts[m][2]
			hm.set_instance_transform(i, Transform3D(Basis().scaled(Vector3.ZERO), head))
			om.set_instance_transform(i, Transform3D(Basis(), head + Vector3.DOWN * 0.1))
			rig._fixed.append(i)
			# its own tip, energy and reach (Place.fixed: [foot, out, out2, tip, gain, reach]; a crossing's mast, round 2)
			var mo: Array = masts[m] if (masts[m] as Array).size() > 5 else [0, 0, 0, Place.MAST_TIP, 1.0, 0.0]
			if float(mo[5]) > 0.0:
				rig._reach[i] = float(mo[5])
			add_head(rig, i, foot + arm, head, (Vector3.DOWN + arm * float(mo[3])).normalized(), false, rig.POLE_E * float(mo[4]), 0.0, Vector3(rig.POOL_ALONG, rig.POOL_ACROSS, foot.y - Place.MEDIAN_UP), true)


## One head: its colour by area with a slight per-lamp shift, and its state (Delhi streets keep a few dead lamps and
## the odd flickering one: about 1 in 40 dead and 1 in 50 flickering, Meshes.lamp_state).
static func add_head(rig: Node, i: int, foot: Vector3, head: Vector3, aim: Vector3, wall: bool, e: float, rng: float, pool: Vector3, sound := false) -> void:
	var old: bool = Place.old_at(rig._old_boxes, foot)
	var col := Meshes.lamp_colour(old, wall, Meshes.lamp_hash(foot))
	# (P2-565) a zone's own lamps take its colour (street_lamps_fixed.json `colour`): one white LED fitting, no sodium draw
	if i in rig._fixed:
		var zc := Place.zone_colour(rig._zones, foot)
		if zc.a > 0.0:
			col = Color(zc.r, zc.g, zc.b)
	if old:
		e *= rig.OLD_GAIN
	rig.stats[{Meshes.SODIUM: "sodium", Meshes.BULB: "bulb"}.get(col, "led")] += 1
	col = col.lerp(Color.WHITE, (Meshes.lamp_hash(foot + Vector3(7.0, 0.0, 3.0)) - 0.5) * 0.12)
	var st := Meshes.LIT if sound else Meshes.lamp_state(Meshes.lamp_hash(foot + Vector3(-5.0, 0.0, 11.0)))
	if st == Meshes.DEAD:
		rig.stats.dead += 1
		e = 0.0
	elif st == Meshes.FLICKER:
		rig.stats.flicker += 1
		rig._flicker.append(i)
	rig._glow.multimesh.set_instance_color(i, col.srgb_to_linear() if e > 0.0 else Color(0, 0, 0))
	rig._halos.multimesh.set_instance_color(i, col.srgb_to_linear() if e > 0.0 else Color(0, 0, 0))
	rig._heads.append(head)
	rig._aim.append(aim)
	rig._col.append(col)
	rig._head_e.append(e)
	rig._range.append(rng)
	rig._pool.append(pool)
	rig._old.append(old)
