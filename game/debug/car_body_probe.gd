## The body pack probes of the hook car(cmd) (P2-329, game/debug/car_probe.gd hands these on; the assembled body of
## game/vehicles/platform/assembler.gd). Read only apart from what a player could do with the car: open a door, the
## bonnet or the tailgate, work the light switches.
##   body                 the pack (id, source, body_pack_check), the drawn body's triangles and draw calls, the whole
##                        car's draw calls (every visible surface under Lean: body, glass, parts apart, running gear,
##                        exhaust), the arches against the wheel centres, the collision shapes (the box is gone) and
##                        the hull fit: for every skin vertex of a part in a hull, a ray in along its normal against the
##                        car's own shapes gives the gap from the body surface to the hull
##   open {part, amount}  a hinged part to amount 0..1 (0 shuts it); answers the hinge report and the draw calls
##   lamps {low, high, hazard, fog, indicator}  the light switches; answers the lamp states (P2-634: indicators)
##   paint {colour | seed, wear}  a respray (P2-341, as a garage would): a colour '#rrggbb', or the build sheet's paint
##                        list picked by a seed (car_paint.gd), and the paint's wear 0..1; answers {paint, list, colours, wear}
## No class_name: loaded by path.
extends RefCounted

const BodyPack := preload("res://vehicles/platform/body_pack.gd")
const CarPaint := preload("res://vehicles/platform/car_paint.gd")
const PanelCheck := preload("res://vehicles/platform/body/panel_check.gd")
## A backdrop pixel through an arch: within this of the backdrop's own drawn colour in every channel (it is unshaded
## magenta; the look's grade tints it a little).
const BACKDROP_TOL := 0.03
## The ray of the hull fit starts this far out along a vertex's normal and ends this far behind it.
const RAY_OUT := 0.3
const RAY_IN := 0.1
## The drawn skin as a temporary collider on this layer (nothing else uses it), so a vertex buried under another part
## (a glass edge inside its pillar) is told from a skin vertex the eye sees along its normal.
const SKIN_LAYER := 1 << 19
const SKIN_TOL := 0.003


static func kit_of(v: Node) -> RefCounted:
	return v.get("body_kit") if v != null else null


## Every visible surface under the vehicle's Lean node: the car's draw calls (before shadows).
static func car_draw_calls(v: Node) -> Dictionary:
	var lean: Node3D = (v as Node3D).get_node("Lean")
	var calls := 0
	var by := {}
	for n in lean.find_children("*", "GeometryInstance3D", true, false):
		var g := n as GeometryInstance3D
		# a shadow-only caster (the heavy player level's shadow body, assembler.gd) draws in the shadow passes only
		if not g.is_visible_in_tree() or g.cast_shadow == GeometryInstance3D.SHADOW_CASTING_SETTING_SHADOWS_ONLY:
			continue
		var k := 1
		if g is MeshInstance3D:
			k = (g as MeshInstance3D).mesh.get_surface_count() if (g as MeshInstance3D).mesh != null else 0
		calls += k
		var top := str(lean.get_path_to(g)).get_slice("/", 0)
		by[top] = int(by.get(top, 0)) + k
	return {"drawCalls": calls, "byNode": by}


static func body_report(v: Node, tree: SceneTree) -> Dictionary:
	var kit := kit_of(v)
	var pack: Dictionary = kit.pack
	var lean: Node3D = (v as Node3D).get_node("Lean")
	var out := {"pack": pack.id, "source": pack.source, "check": kit.check, "body": kit.stats(), "car": car_draw_calls(v)}
	# the arches: each arch mount against its wheel centre (the drawn hub and the physics wheel), in the car's frame
	var tune: Resource = v.tune
	var rep: Dictionary = tune.get_meta("platform_fit")
	var up := [float(rep.arch.front.centreUpM), float(rep.arch.front.centreUpM), float(rep.arch.rear.centreUpM), float(rep.arch.rear.centreUpM)]
	var names := ["arch_fl", "arch_fr", "arch_rl", "arch_rr"]
	var rows := []
	var worst := 0.0
	var inv := lean.global_transform.affine_inverse()
	for i in 4:
		var m: Dictionary = kit.mount(names[i])
		var arch: Vector3 = m.pos
		var hub: Vector3 = inv * (v.rig.hubs[i] as Node3D).global_position
		var w: Array = tune.wheels[i]
		var phys: Vector3 = Vector3(float(w[0]), float(w[1]), float(w[2])) - Vector3(0, float(v.susp_len[i]), 0) - lean.position
		var d := arch - hub
		var dy := d.y - float(up[i])
		var mm := Vector3(d.x, dy, d.z) * 1000.0
		worst = maxf(worst, mm.length())
		rows.append({"arch": names[i], "archCentre": _v(arch), "wheelCentre": _v(hub), "physicsWheel": _v(phys),
			"alongMm": snappedf(mm.z, 0.01), "acrossMm": snappedf(mm.x, 0.01), "heightOverWheelM": snappedf(d.y, 0.0001),
			"designUpM": up[i], "heightErrMm": snappedf(mm.y, 0.01), "errMm": snappedf(mm.length(), 0.01)})
	out["arches"] = {"rows": rows, "worstMm": snappedf(worst, 0.01),
		"note": "the arch circle is drawn round the wheel at full bump (body_needs: no arch_centre_up_m), so its centre sits designUpM over the wheel centre at ride; errMm is the arch centre against the wheel centre plus that"}
	var shapes := []
	var has_box := false
	for c in v.get_children():
		if c is CollisionShape3D:
			shapes.append({"name": str(c.name), "shape": (c as CollisionShape3D).shape.get_class(),
				"points": (c.shape as ConvexPolygonShape3D).points.size() if c.shape is ConvexPolygonShape3D else 0})
			if c.shape is BoxShape3D:
				has_box = true
	out["collider"] = {"shapes": shapes, "boxGone": not has_box}
	out["hulls"] = await hull_fit(v, kit, tree)
	return out


## The gap from the body's skin to the hulls along each skin vertex's normal (the car's own shapes, layer 2). A skin
## vertex is one the ray from outside meets first on the drawn parts of the hulls (a temporary collider of their
## faces); a vertex whose outward normal runs into the hulls within RAY_OUT is an inner face (inside the car, or into
## a hollow the convex hull spans, as a wheel opening), one whose ray meets another part first is buried; neither is
## measured.
static func hull_fit(v: Node, kit: RefCounted, tree: SceneTree) -> Dictionary:
	var pack: Dictionary = kit.pack
	var lean: Node3D = (v as Node3D).get_node("Lean")
	var xf := lean.global_transform
	var space := (v as Node3D).get_world_3d().direct_space_state
	var off0: Vector3 = kit.offset
	var faces := PackedVector3Array()
	for id: String in pack.order:
		if str(pack.parts[id].hull) == "":
			continue
		var l0: Dictionary = pack.parts[id].levels[0]
		var vv: PackedVector3Array = l0.verts
		for i: int in l0.idx:
			faces.append(xf * (vv[i] + off0))
	var skin := StaticBody3D.new()
	skin.name = "SkinProbe"
	skin.collision_layer = SKIN_LAYER
	skin.collision_mask = 0
	var scs := CollisionShape3D.new()
	var ssh := ConcavePolygonShape3D.new()
	ssh.backface_collision = true
	ssh.set_faces(faces)
	scs.shape = ssh
	skin.add_child(scs)
	tree.current_scene.add_child(skin)
	await tree.physics_frame
	await tree.physics_frame
	var sray := PhysicsRayQueryParameters3D.new()
	sray.collision_mask = SKIN_LAYER
	var buried := 0
	var ray := PhysicsRayQueryParameters3D.new()
	ray.collision_mask = 2
	ray.hit_from_inside = false
	var pt := PhysicsPointQueryParameters3D.new()
	pt.collision_mask = 2
	var worst := 0.0
	var worst_at := {}
	var sampled := 0
	var inner := 0
	var missed := []
	var by_part := {}
	var off: Vector3 = kit.offset
	for id: String in pack.order:
		var p: Dictionary = pack.parts[id]
		if str(p.hull) == "":
			continue
		var l: Dictionary = p.levels[0]
		var vs: PackedVector3Array = l.verts
		var ns: PackedVector3Array = l.norms
		var pw := 0.0
		for i in vs.size():
			var w: Vector3 = xf * (vs[i] + off)
			var n := (xf.basis * ns[i]).normalized()
			var start: Vector3 = w + n * RAY_OUT
			# a face whose outward normal runs into the hulls faces into the car or into a hollow the hull spans (a
			# wheel opening): not skin the hull must hug
			var into := false
			for d: float in [0.03, 0.1, 0.2, RAY_OUT]:
				pt.position = w + n * d
				if not _own(space.intersect_point(pt, 4), v).is_empty():
					into = true
					break
			if into:
				inner += 1
				continue
			sray.from = start
			sray.to = w - n * 0.002
			var sh := space.intersect_ray(sray)
			if not sh.is_empty() and (sh.position as Vector3).distance_to(w) > SKIN_TOL:
				buried += 1
				continue
			ray.from = start
			ray.to = w - n * RAY_IN
			var hit := space.intersect_ray(ray)
			if hit.is_empty() or hit.collider != v:
				if missed.size() < 8:
					missed.append({"part": id, "at": _v(w)})
				sampled += 1
				worst = maxf(worst, RAY_IN)
				continue
			sampled += 1
			# positive: the hull stands out of the skin; negative: the skin is outside the hull
			var gap: float = ((hit.position as Vector3) - w).dot(n)
			pw = maxf(pw, absf(gap))
			if absf(gap) > worst:
				worst = absf(gap)
				worst_at = {"part": id, "at": _v(w), "gapM": snappedf(gap, 0.0001)}
		by_part[id] = snappedf(pw, 0.0001)
	tree.current_scene.remove_child(skin)
	skin.free()
	return {"maxGapM": snappedf(worst, 0.0001), "worstAt": worst_at, "sampled": sampled, "innerFaces": inner, "buried": buried,
		"missed": missed, "byPart": by_part}


static func _own(hits: Array, v: Node) -> Array:
	return hits.filter(func(h: Dictionary) -> bool: return h.collider == v)


static func open(v: Node, o: Dictionary, tree: SceneTree) -> Dictionary:
	var kit := kit_of(v)
	var r: Dictionary = kit.open(str(o.get("part", "door_fl")), float(o.get("amount", 1.0)))
	if r.has("error"):
		return r
	for i in 2:
		await tree.process_frame
	r["body"] = kit.stats()
	r["car"] = car_draw_calls(v)
	# a panelled part (P2-332): its edge thickness, and the swing from shut to this angle against the parts that stay
	var pk: Dictionary = kit.pack
	var part: Dictionary = pk.parts[r.part]
	if part.has("chains") and bool(r.get("apart", false)):
		r["edgeMm"] = PanelCheck.edge_mm(part)
		r["swing"] = PanelCheck.swing(pk.parts, str(r.part), float(r.angleDeg), 0.0)
	# the part and the parts on it are masked out of the merged meshes while it is apart
	var masked := true
	for id: String in [r.part] + (r.get("withParts", []) as Array):
		masked = masked and (id in kit.hidden_ids()) == bool(r.apart)
	r["maskedInMerged"] = masked
	return r


## The arch liner light check (P2-332): a magenta backdrop beside the car's right side, the bay_wheel_fl view, and the
## pixels inside the front left arch opening (its lip outline projected) that show the backdrop: as the car is
## (whitePx); with every part masked out but the arch's own panels and the left liners, so only the liners stand
## between (whitePxArchOnly); and with the liners masked out too (the A/B, whitePxNoLiner: the backdrop shows through
## an open arch). {regionPx, whitePx, whitePxArchOnly, archParts, whitePxNoLiner, lipPoints, lipProud*} or {error}. show "far" or "noliner"
## (only the arch's panels and liners) or "noliner" leaves that state and the backdrop up for a shot; show "off" takes
## them away.
static func liner(v: Node, bay: Node, tree: SceneTree, show := "") -> Dictionary:
	var kit := kit_of(v)
	var pk: Dictionary = kit.pack
	if show == "off":
		for id: String in pk.parts:
			kit._hidden.erase(id)
		kit._apply_mask()
		bay.backdrop(false)
		return {"shown": "off"}
	var lip := []
	var own := {}
	for id: String in pk.parts:
		for ch: Dictionary in (pk.parts[id] as Dictionary).get("chains", []):
			var p0: Vector3 = (ch.pts as Array)[0]
			if str(ch.kind) == "lip" and p0.x < 0.0 and absf(p0.z) < 0.6:
				lip.append(p0)
				own[id] = true
	if lip.size() < 8:
		return {"error": "no front left arch lip in the pack (a panelled body: test_saloon)"}
	var arch: Vector3 = pk.mounts.arch_fl.pos
	lip.sort_custom(func(a: Vector3, b: Vector3) -> bool: return _arch_key(a, arch) < _arch_key(b, arch))
	bay.backdrop(true)
	bay.view("bay_wheel_fl")
	for i in 4:
		await tree.process_frame
	var cam: Camera3D = bay.cam
	var lx := (v.get_node("Lean") as Node3D).global_transform
	var poly := PackedVector2Array()
	for p: Vector3 in lip:
		poly.append(cam.unproject_position(lx * (p + kit.offset)))
	# the backdrop's own colour as the frame draws it (the look's grade tints pure white): a point on it over the car
	var foot: Vector3 = v.foot_position()
	var bref: Vector2 = cam.unproject_position(foot + Basis(Vector3.UP, -float(v.heading)) * Vector3(2.4, 2.0, -1.5))
	var with_liner := await _white_in(tree, poly, bref)
	# every part but the arch's own panels and the left liners taken away, so nothing else stands between the arch
	# and the backdrop: the liners alone must stop the light; then the liners away too (the A/B: the backdrop shows)
	var far := []
	for id: String in pk.parts:
		if not own.has(id) and not (id.begins_with("arch_liner") and id.ends_with("l")):
			far.append(id)
	for id: String in far:
		kit._hidden[id] = true
	kit._apply_mask()
	var far_open := await _white_in(tree, poly, bref)
	var liners := []
	for id: String in pk.parts:
		if id.begins_with("arch_liner") and not id in far:
			liners.append(id)
			kit._hidden[id] = true
	kit._apply_mask()
	var without := await _white_in(tree, poly, bref)
	# show leaves a state up for a shot (far: the right side away; noliner: the left liners away too) until show "off"
	for id: String in far + liners:
		if show == "noliner" or (show == "far" and id in far):
			continue
		kit._hidden.erase(id)
	kit._apply_mask()
	if show == "":
		bay.backdrop(false)
	var lp := PanelCheck.lip(pk.parts)
	return {"regionPx": with_liner.region, "whitePx": with_liner.white, "whitePxArchOnly": far_open.white, "archParts": own.keys(), "hiddenParts": far.size(),
		"whitePxNoLiner": without.white, "backdropColour": with_liner.ref, "lipPoints": lip.size(),
		"lipProudMinMm": lp.proudMinMm, "lipProudMaxMm": lp.proudMaxMm, "lipChains": lp.chains}


static func _arch_key(p: Vector3, c: Vector3) -> float:
	if p.y >= c.y:
		return PI - atan2(p.y - c.y, p.z - c.z)
	return -(c.y - p.y) if p.z < c.z else PI + (c.y - p.y)


static func _white_in(tree: SceneTree, poly: PackedVector2Array, ref_px: Vector2) -> Dictionary:
	for i in 3:
		await tree.process_frame
	await RenderingServer.frame_post_draw
	var img := tree.root.get_viewport().get_texture().get_image()
	var vs := tree.root.get_visible_rect().size
	var sx := img.get_width() / vs.x
	var sy := img.get_height() / vs.y
	var ref := img.get_pixel(clampi(int(ref_px.x * sx), 0, img.get_width() - 1), clampi(int(ref_px.y * sy), 0, img.get_height() - 1))
	var lo := Vector2(INF, INF)
	var hi := Vector2(-INF, -INF)
	for p in poly:
		lo = lo.min(p)
		hi = hi.max(p)
	var region := 0
	var white := 0
	for y in range(maxi(0, int(lo.y)), mini(int(vs.y), int(hi.y) + 1), 2):
		for x in range(maxi(0, int(lo.x)), mini(int(vs.x), int(hi.x) + 1), 2):
			if not Geometry2D.is_point_in_polygon(Vector2(x, y), poly):
				continue
			region += 1
			var c := img.get_pixel(int(x * sx), int(y * sy))
			if absf(c.r - ref.r) < BACKDROP_TOL and absf(c.g - ref.g) < BACKDROP_TOL and absf(c.b - ref.b) < BACKDROP_TOL and ref.g < 0.25 and ref.r > 0.7:
				white += 1
	return {"region": region, "white": white, "ref": [snappedf(ref.r, 0.001), snappedf(ref.g, 0.001), snappedf(ref.b, 0.001)]}


static func lamps(v: Node, o: Dictionary) -> Dictionary:
	var kit := kit_of(v)
	return kit.set_lamps(o) if not o.is_empty() else kit.lamps()


## A respray of the assembled body (P2-341): {colour: "#rrggbb"} or {seed: n} (the sheet's paint list by that seed).
static func paint(v: Node, o: Dictionary) -> Dictionary:
	var kit := kit_of(v)
	var t: Resource = v.get("tune")
	var list := str(t.get_meta("paints", "")) if t != null else ""
	var c := Color(0.0, 0.0, 0.0, 0.0)
	if o.has("colour"):
		if not str(o.colour).is_valid_html_color():
			return {"error": "paint: colour %s is not #rrggbb" % o.colour}
		c = Color.html(str(o.colour))
	elif o.has("seed"):
		if list == "":
			return {"error": "paint: the car's build sheet names no paint list"}
		c = CarPaint.pick(list, int(o.seed))
	if c.a <= 0.0 and o.has("wear"):
		c = kit.paint_used
	if c.a > 0.0:
		kit.repaint(c, float(o.get("wear", -1.0)))
	var cols: Array = CarPaint.colours(list).map(func(x: Color) -> String: return "#" + x.to_html(false)) if list != "" else []
	return {"paint": "#" + (kit.paint_used as Color).to_html(false), "list": list, "colours": cols, "wear": kit.wear}


static func _v(p: Vector3) -> Array:
	return [snappedf(p.x, 0.0001), snappedf(p.y, 0.0001), snappedf(p.z, 0.0001)]
