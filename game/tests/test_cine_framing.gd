## The framing maths of the reel scout (P2-489, game/cine/framing.gd): the projection and the subject's screen box,
## the horizon tilt, the frame rays and the world edge verdict on a fixture of streamed tiles round the golden street.
extends RefCounted

const Framing := preload("res://cine/framing.gd")
const CamPath := preload("res://cine/cam_path.gd")
const WorldFrame := preload("res://geo/world_frame.gd")

var t
var tree: SceneTree

## The golden fixed view pd01_market_fp_n (harness/data/zone_views.json): eye 1.7 m over the street, north along the market.
const EYE := Vector3(1306.5, 1.7, -4187.8)
const LOOK := Vector3(1313.4, 0.5, -4227.2)


func _cam(pos: Vector3, look: Vector3, roll := 0.0) -> Transform3D:
	return Transform3D(CamPath.look_basis(pos, look, roll), pos)


## The streamed fixture: the 5 x 5 tiles round the view's tile are live; the baked set is wider (9 x 9).
func _fixture() -> Dictionary:
	var c := WorldFrame.tile_of(EYE.x, EYE.z)
	var has := func(k: Vector2i) -> bool: return absi(k.x - c.x) <= 4 and absi(k.y - c.y) <= 4
	var live := func(k: Vector2i) -> bool: return absi(k.x - c.x) <= 2 and absi(k.y - c.y) <= 2
	return {"centre": c, "has": has, "live": live}


func test_a_box_straight_ahead_projects_to_its_height_share() -> void:
	# a 42 m tall box 200 m ahead with a 60 degree vertical lens: 42 / (2 * 200 * tan 30) of the frame
	var cam := _cam(Vector3(0, 21, 0), Vector3(0, 21, -200))
	var box := AABB(Vector3(-15, 0, -205), Vector3(30, 42, 10))
	var sb := Framing.screen_box(cam, 60.0, Vector2(1080, 1920), box)
	var want := 42.0 / (2.0 * 195.0 * tan(deg_to_rad(30.0))) * 100.0
	t.ok(sb.inFrame and not sb.cut, "the box is in frame and uncut (%s)" % sb)
	t.near(sb.heightPct, want, 0.3, "height %.1f %% of the frame (near face at 195 m)" % sb.heightPct)
	t.near(float(sb.margins.top), float(sb.margins.bottom), 0.2, "centred: top and bottom margins match")
	# the same box in 16:9 keeps its height share (the lens is vertical) and gets wider margins
	var wide := Framing.screen_box(cam, 60.0, Vector2(1920, 1080), box)
	t.near(wide.heightPct, sb.heightPct, 0.2, "16:9 keeps the height share")
	t.ok(float(wide.margins.left) > float(sb.margins.left), "16:9 has more room at the sides")


func test_a_box_off_the_edge_is_cut_and_one_behind_is_out() -> void:
	var cam := _cam(Vector3(0, 2, 0), Vector3(0, 2, -50))
	var side := Framing.screen_box(cam, 60.0, Vector2(1080, 1920), AABB(Vector3(5, 0, -30), Vector3(10, 10, 4)))
	t.ok(side.inFrame and side.cut and float(side.margins.right) < 0.0, "a box past the right edge is cut (%s)" % side.margins)
	var back := Framing.screen_box(cam, 60.0, Vector2(1080, 1920), AABB(Vector3(-5, 0, 20), Vector3(10, 10, 10)))
	t.ok(not back.inFrame, "a box behind the camera is out of frame")


func test_the_horizon_tilt_is_the_roll_and_a_top_view_has_none() -> void:
	t.near(Framing.horizon_tilt(_cam(EYE, LOOK)), 0.0, 0.01, "a level camera has a level horizon")
	t.near(absf(Framing.horizon_tilt(_cam(EYE, LOOK, 5.0))), 5.0, 0.05, "a 5 degree roll tilts the horizon 5 degrees")
	t.ok(is_nan(Framing.horizon_tilt(_cam(Vector3(0, 300, 0), Vector3(0, 0, -0.1)))), "straight down: no horizon")


func test_frame_rays_span_the_lens() -> void:
	var cam := _cam(Vector3.ZERO, Vector3(0, 0, -10))
	var rays := Framing.frame_rays(cam, 60.0, Vector2(1080, 1920), 9, 16)
	t.ok(rays.size() == 144, "9 x 16 rays (%d)" % rays.size())
	var top: Vector3 = rays[4].dir
	t.near(rad_to_deg(atan2(top.y, -top.z)), rad_to_deg(atan((1.0 - 1.0 / 16.0) * tan(deg_to_rad(30.0)))), 0.05, "the top row looks up almost half the lens")


func test_world_edge_past_the_streamed_tiles_and_none_inside_the_corridor() -> void:
	var f := _fixture()
	var size := Vector2(1080, 1920)
	# inside the corridor: the board view, ground within 300 m (the street's walls stop the long rays in the game)
	var inside := _cam(EYE, LOOK)
	var pts := Framing.world_points(null, inside, 60.0, size, 0.0, 300.0)
	var v := Framing.edge_verdict(pts, f.has, f.live, {})
	print("    framing fixture: corridor key world_edge %s (%d of %d ground rays past the tiles)" % [v.worldEdge, v.edgeRays, v.groundRays])
	t.ok(v.groundRays > 0 and not v.worldEdge, "the corridor key shows no world edge (%s)" % v)
	# aimed past the streamed tiles: 120 m up at the north edge of the live ring, looking north and down
	var c: Vector2i = f.centre
	var north := Vector3(EYE.x, 120.0, (c.y - 2) * WorldFrame.TILE + 10.0)
	var out := _cam(north, north + Vector3(0, -60, -300))
	var w := Framing.edge_verdict(Framing.world_points(null, out, 60.0, size, 0.0, 2500.0), f.has, f.live, {})
	print("    framing fixture: aimed past the tiles world_edge %s (%d of %d ground rays past the tiles)" % [w.worldEdge, w.edgeRays, w.groundRays])
	t.ok(w.worldEdge and int(w.edgeRays) > 10, "the key aimed past the streamed tiles shows the world edge (%s)" % w)


func test_a_blockout_zone_in_view_is_named() -> void:
	var f := _fixture()
	var tid := WorldFrame.tile_id(WorldFrame.tile_of(LOOK.x, LOOK.z))
	var v := Framing.edge_verdict(Framing.world_points(null, _cam(EYE, LOOK), 60.0, Vector2(1080, 1920), 0.0, 300.0), f.has, f.live, {tid: "PD-01"})
	t.ok(v.blockout and "PD-01" in v.blockoutZones and not v.worldEdge, "the blockout zone under the view is named (%s)" % v)


func test_a_deep_subject_is_measured_by_its_silhouette_not_its_box() -> void:
	# a slab 40 m deep seen end on from 100 m: its box's near face stands 20 m in front of its middle
	var mi := MeshInstance3D.new()
	var bm := BoxMesh.new()
	bm.size = Vector3(4, 20, 40)
	mi.mesh = bm
	var root := Node3D.new()
	root.add_child(mi)
	tree.root.add_child(root)
	mi.global_position = Vector3(0, 10, -100)
	var cam := _cam(Vector3(0, 10, 0), Vector3(0, 10, -100))
	var pts := Framing.node_points(root)
	var sil := Framing.screen_box_points(cam, 60.0, Vector2(1080, 1920), pts, Vector3(0, 10, -100))
	var box := Framing.screen_box(cam, 60.0, Vector2(1080, 1920), Framing.node_bounds(root))
	var want := 20.0 / (2.0 * 80.0 * tan(deg_to_rad(30.0))) * 100.0
	t.near(sil.fullHeightPct, want, 0.3, "the silhouette's near end sets the height (%.1f %%)" % sil.fullHeightPct)
	t.near(box.fullHeightPct, sil.fullHeightPct, 0.3, "a plain box and its silhouette agree")
	# a level-1 copy is left out of the silhouette
	var far := MeshInstance3D.new()
	far.name = "LM_x_body_l1"
	far.mesh = bm
	root.add_child(far)
	far.global_position = Vector3(0, 10, -60)
	t.ok(Framing.node_points(root).size() == pts.size(), "a coarser level (_l1) adds no points")
	root.queue_free()
