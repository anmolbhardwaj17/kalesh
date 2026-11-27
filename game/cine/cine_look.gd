## The render quality of a cine shot (moved from the reel rig in P2-487): above live play where it is cheap, for the reel
## renders now and the trailer, cutscenes and photo mode later. Static, no state of its own.
extends RefCounted

const LOOK := "res://render/styles/stylised_b.gd"


## MSAA (or TAA), soft shadow filter high, finer mesh LOD and high quality depth of field on the viewport, then the
## sun's reach and the haze. q {msaa (4), taa (false), lod (0.5), shadow_m (320)}; haze_set is the caller's cache.
static func apply_quality(vp: Viewport, scene: Node, q: Dictionary, haze: float, haze_set: Dictionary) -> void:
	var msaa := int(q.get("msaa", 4))
	vp.msaa_3d = Viewport.MSAA_8X if msaa >= 8 else (Viewport.MSAA_4X if msaa >= 4 else (Viewport.MSAA_2X if msaa >= 2 else Viewport.MSAA_DISABLED))
	vp.use_taa = bool(q.get("taa", false))
	vp.mesh_lod_threshold = float(q.get("lod", 0.5))
	# through the look, which skips the call when the quality is already set (P2-267)
	load(LOOK).set_shadow_quality(RenderingServer.SHADOW_QUALITY_SOFT_HIGH)
	RenderingServer.positional_soft_shadow_filter_set_quality(RenderingServer.SHADOW_QUALITY_SOFT_HIGH)
	RenderingServer.camera_attributes_set_dof_blur_quality(RenderingServer.DOF_BLUR_QUALITY_HIGH, true)
	RenderingServer.camera_attributes_set_dof_blur_bokeh_shape(RenderingServer.DOF_BOKEH_CIRCLE)
	load(LOOK).set_shadow_atlas(8192)
	apply_sun(scene, float(q.get("shadow_m", 320.0)))
	apply_haze(vp, scene, haze, haze_set)


## The sun's shadow reach: the live game keeps it short (80 m, the lean path); a shot sees further (re-applied after a
## relight sets the sun up again).
static func apply_sun(scene: Node, reach: float) -> void:
	for n: Node in scene.find_children("*", "DirectionalLight3D", true, false):
		var sun := n as DirectionalLight3D
		if not sun.shadow_enabled:
			continue
		if sun.directional_shadow_max_distance < reach:
			sun.directional_shadow_max_distance = reach
			sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_4_SPLITS
			sun.directional_shadow_blend_splits = true


## haze scales the look's fog (distance and volumetric) for the shot: a high drone or top view looks through far more
## air than live play does (re-applied after a relight changes the fog; haze_set keeps what was set).
static func apply_haze(vp: Viewport, scene: Node, haze: float, haze_set: Dictionary) -> void:
	if is_equal_approx(haze, 1.0):
		return
	var env: Environment = vp.world_3d.environment if vp.world_3d != null else null
	if env == null:
		var we := scene.find_children("*", "WorldEnvironment", true, false)
		env = (we[0] as WorldEnvironment).environment if not we.is_empty() else null
	if env == null:
		return
	for prop: String in ["fog_density", "volumetric_fog_density"]:
		var v := float(env.get(prop))
		if not is_equal_approx(v, float(haze_set.get(prop, -1.0))):
			haze_set[prop] = v * haze
			env.set(prop, v * haze)
