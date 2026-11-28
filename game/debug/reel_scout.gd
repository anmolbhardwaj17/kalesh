## The reel scout (P2-489, harness/design/REELS.md step 3): after reel('stage') has loaded the world round a shot,
## reel('scout', {keys, sizes, dir, life, reach_m}) stands the shot's camera at each key's pose (no shake, no easing:
## the key itself), renders the root viewport at every size (9:16 and 16:9), saves a JPEG per key and size into `dir`
## and measures its framing (game/cine/framing.gd): the subject's box, height and margins, the horizon tilt, the
## moving agents in view and whether ground past the streamed tiles or a blockout zone shows.
## keys: [{label, t}] (shot seconds); sizes: [[w, h]]; life: {wake_s, fill_s} lets the sim run until the people of the
## place are awake and filled before the first key (the stage holds the sim); blockout: {tile id: zone id} (world tiles
## of zones.json) or [{zone, box, rings}] (P2-682: the zone map's block rings on the baked world, scout.mjs
## blockoutRegions).
## Warm-up (P2-682): the prop bands (dressing.gd, plot_dress.gd) re-band a few tiles a frame after the camera moves, so a
## still taken 4 frames after a move missed the near props. Each still waits until both band queues and the stream are
## empty (at least MIN_FRAMES), the first of each shape at least `warm_frames` (default WARM_FRAMES; 0 restores the old
## fixed 4 frames, to show the fault). The first still of each shape is taken again CHECK_FRAMES later and the two are
## compared (Framing.image_diff): `settle` {frames, diff {meanDiff, changedPct}} on that row.
## A shot names its subject {kind, id} (kinds landmark, building, vehicle, person, place); a place has no node, so no box.
## A child helper of reel_rig.gd (never loaded in a normal game). Driven by harness/cine/scout.mjs.
extends RefCounted

const CamPath := preload("res://cine/cam_path.gd")
const Framing := preload("res://cine/framing.gd")

const MIN_FRAMES := 4
const WARM_FRAMES := 30
const CHECK_FRAMES := 12
## The longest wait for the bands and the stream after a move (frames); a still is taken anyway after it, marked.
const SETTLE_LIMIT := 300


func run(rig: Node, o: Dictionary) -> Dictionary:
	var tree := rig.get_tree()
	var city := tree.get_first_node_in_group("world_stream")
	var cam: Camera3D = rig._cine.camera
	var dir := str(o.get("dir", ""))
	if dir == "" or not dir.is_absolute_path():
		return {"ok": false, "error": "reel('scout'): dir must be an absolute folder"}
	DirAccess.make_dir_recursive_absolute(dir)
	var life_info := {}
	if o.get("life") is Dictionary:
		life_info = await _wake_life(rig, city, o.life)
	var subject := _subject(rig, city)
	var sil := PackedVector3Array()
	var box := AABB()
	if subject.node != null:
		box = Framing.node_bounds(subject.node)
		sil = Framing.node_points(subject.node)
	var raw: Variant = o.get("blockout", {})
	var blockout: Variant = Framing.regions_of(raw) if raw is Array else (raw if raw is Dictionary else {})
	var reach := float(o.get("reach_m", 2500.0))
	var keys: Array = o.get("keys", []) if o.get("keys") is Array else []
	var sizes: Array = o.get("sizes", [[1080, 1920]]) if o.get("sizes") is Array else [[1080, 1920]]
	var space := cam.get_world_3d().direct_space_state
	var out := []
	var warm := int(o.get("warm_frames", WARM_FRAMES))
	for sz: Variant in sizes:
		var size := Vector2i(int(sz[0]), int(sz[1]))
		rig._set_screen(size)
		var shape := "landscape" if size.x > size.y else "vertical"
		var first := true
		for k: Dictionary in keys:
			var p := CamPath.sample(rig._spec.keys, float(k.get("t", 0.0)))
			var pos: Vector3 = p.pos
			cam.global_transform = Transform3D(CamPath.look_basis(pos, p.look, float(p.roll)), pos)
			cam.fov = clampf(float(p.fov), 2.0, 150.0)
			var waited := await _settle(rig, city, (warm if first else MIN_FRAMES) if warm > 0 else -MIN_FRAMES)
			var img := rig.get_viewport().get_texture().get_image()
			var file := dir.path_join("%s_%s_%s.jpg" % [str(rig.shot.get("id", "shot")), str(k.get("label", "k")), "h" if shape == "landscape" else "v"])
			var saved := ERR_UNCONFIGURED
			if img != null and not img.is_empty():
				saved = img.save_jpg(file, 0.9)
			var settle := {"frames": absi(waited), "timedOut": waited >= SETTLE_LIMIT, "bandsLeft": _band_pending(city)}
			if first and img != null and not img.is_empty():
				# the check: the same pose again after CHECK_FRAMES more frames; a settled still does not change
				await _settle(rig, city, CHECK_FRAMES)
				var again := rig.get_viewport().get_texture().get_image()
				settle["diff"] = Framing.image_diff(img, again)
				if again != null and not again.is_empty() and again.save_jpg(file.get_basename() + "_recheck.jpg", 0.85) == OK:
					settle["recheck"] = file.get_basename() + "_recheck.jpg"
			first = false
			var xf := cam.global_transform
			var fsize := Vector2(size)
			var row := {"label": str(k.get("label", "")), "t": float(k.get("t", 0.0)), "shape": shape, "size": [size.x, size.y],
				"file": file if saved == OK else "", "pos": _v(pos), "look": _v(p.look), "fov": cam.fov, "settle": settle,
				"named": {"kind": subject.kind, "id": subject.id, "by": subject.by, "found": subject.node != null}}
			if subject.node != null:
				var sb := Framing.screen_box_points(xf, cam.fov, fsize, sil, box.get_center()) if not sil.is_empty() \
					else Framing.screen_box(xf, cam.fov, fsize, box)
				sb["points"] = sil.size()
				sb["node"] = str(subject.node.name)
				sb["kind"] = subject.kind
				sb["by"] = subject.by
				sb["boxM"] = [snappedf(box.size.x, 0.1), snappedf(box.size.y, 0.1), snappedf(box.size.z, 0.1)]
				row["subject"] = sb
			else:
				row["subject"] = null
			var tilt := Framing.horizon_tilt(xf)
			row["tiltDeg"] = null if is_nan(tilt) else snappedf(tilt, 0.01)
			row["movers"] = Framing.movers(cam, city)
			var ground_y := _ground_under(space, pos)
			var pts := Framing.world_points(space, xf, cam.fov, fsize, ground_y, reach)
			var has_tile := func(key: Vector2i) -> bool: return city.index.has(key)
			var is_live := func(key: Vector2i) -> bool: return city.core.is_live(key)
			row["edge"] = Framing.edge_verdict(pts, has_tile, is_live, blockout)
			out.append(row)
	return {"ok": true, "result": {"stills": out, "life": life_info, "subjectNode": str(subject.node.name) if subject.node != null else ""}}


## The node the shot films: its `subject` {kind, id} (a place has no node), else the landmark nearest its first look
## point (a plan without a named subject is refused by reel.mjs lint; the guess only fills the numbers).
func _subject(rig: Node, city: Node) -> Dictionary:
	var look: Vector3 = rig._spec.keys[0].look
	var s: Variant = rig.shot.get("subject")
	if s is Dictionary and str((s as Dictionary).get("id", "")) != "":
		var kind := str((s as Dictionary).get("kind", "landmark"))
		var n: Node3D = null if kind == "place" else Framing.find_subject(rig.get_tree().current_scene, s, look)
		return {"node": n, "kind": kind, "id": str(s.id), "by": "shot"}
	var lm: Node = city.get("landmarks") if city != null else null
	var g := Framing.nearest_landmark(lm, look)
	return {"node": g, "kind": "landmark", "id": str(g.name).trim_prefix("LM_") if g != null else "", "by": "nearest landmark"}


## Waits after a camera move until the prop bands and the stream are settled, at least `min_frames` frames (at most
## SETTLE_LIMIT), then for the frame's draw. A negative min_frames waits exactly that many frames (the old way).
## Returns the frames waited.
func _settle(rig: Node, city: Node, min_frames: int) -> int:
	var tree := rig.get_tree()
	var f := 0
	while f < SETTLE_LIMIT:
		await tree.process_frame
		f += 1
		if min_frames < 0:
			if f >= -min_frames:
				break
			continue
		if f >= min_frames and _band_pending(city) == 0 and (city == null or rig._world_settled(city)):
			break
	await RenderingServer.frame_post_draw
	return f


## Tiles still waiting to be banded by camera distance in the street dressing and the plot dressing.
static func _band_pending(city: Node) -> int:
	var n := 0
	if city == null:
		return 0
	for sys: Variant in [city.get("dressing"), city.get("plots")]:
		if sys != null:
			var q: Variant = (sys as Object).get("_band_queue")
			if q is Array:
				n += (q as Array).size()
	return n


## Lets the sim run until the place's people are awake (up to wake_s sim seconds), then fill_s more, then holds again.
func _wake_life(rig: Node, city: Node, life: Dictionary) -> Dictionary:
	var clock: Node = rig._clock()
	var tree := rig.get_tree()
	if clock.paused:
		clock.hold({"release": true})
	var t0: float = clock.t
	var people: Node = city.get_node_or_null("People")
	var awake := false
	while clock.t - t0 < float(life.get("wake_s", 20.0)):
		if people != null and str(people.get("state")) == "awake":
			awake = true
			break
		await tree.process_frame
	var t1: float = clock.t
	while clock.t - t1 < float(life.get("fill_s", 10.0)):
		await tree.process_frame
	clock.hold({"at": clock.t})
	var agents: int = city.traffic.agents.size() if city.get("traffic") != null else 0
	return {"peopleAwake": awake, "wakeS": snappedf(t1 - t0, 0.1), "fillS": snappedf(clock.t - t1, 0.1), "trafficAgents": agents,
		"people": people.people.size() if people != null and people.get("people") != null else 0}


static func _ground_under(space: PhysicsDirectSpaceState3D, pos: Vector3) -> float:
	var q := PhysicsRayQueryParameters3D.create(pos, pos + Vector3(0, -2000, 0), 1)
	var hit := space.intersect_ray(q)
	return float((hit.position as Vector3).y) if not hit.is_empty() else pos.y - 2.0


static func _v(p: Vector3) -> Array:
	return [snappedf(p.x, 0.01), snappedf(p.y, 0.01), snappedf(p.z, 0.01)]
