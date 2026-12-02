## P2-478 (scaling review 2026-11-27, change 4): the look-wide anti-aliasing and upscaling of the root 3D view.
## One mode string names it:
##   off          no AA (the look up to P2-478: pixel-hard leaf cut edges, hard shadow texel steps)
##   fxaa, smaa   a screen space pass on the finished frame
##   msaa2        2x MSAA (with ALPHA_ANTIALIASING_EDGE in foliage.gdshader: alpha to coverage on leaf cards)
##   taa          Godot's temporal AA at full resolution
##   metalfx@<s>  Apple MetalFX temporal upscaling from a 3D view at scale s (0.5 to 1; Metal driver only)
##   fsr2@<s>     AMD FSR 2.2 temporal upscaling from scale s
##   fsr1@<s>     FSR 1 spatial upscaling (no temporal AA; for the cost table only)
## The temporal modes (taa, metalfx, fsr2) also turn the soft shadow filter's per pixel noise each frame, so the
## history averages it into a smooth penumbra (temporal() and stylised_b.gd setup_sun).
## Chosen by measurement (harness/reports/perf/aa/, decisions.md 2026-11-27): DEFAULT below. P2-784 (owner: people
## "so blurry"): FSR 2 at 0.77, not MetalFX 0.77: faces and cloth 30 to 40 percent sharper at 2 to 10 m (people_face_aa),
## leaves clean still and in motion (aa_leaf_fsr2, aa_motion_fsr2), about the same cost; and it runs on any driver. A style test switches it
## with --style-off=aa-<mode> (game/render/styles/stylised_b.gd); bench('worst', {aa}) does it in a running game.
extends RefCounted

const DEFAULT := "fsr2@0.77"
const SCALED := ["metalfx", "fsr2", "fsr1"]


## The mode's kind and scale: "metalfx@0.77" -> ["metalfx", 0.77]; an unscaled kind has scale 1.
static func parse(mode: String) -> Array:
	var parts := mode.strip_edges().to_lower().split("@")
	var kind := parts[0]
	var scale := 1.0
	if kind in SCALED:
		scale = 0.77
		if parts.size() == 2 and parts[1].is_valid_float():
			scale = clampf(float(parts[1]), 0.5, 1.0)
	return [kind, scale]


## Whether a mode keeps a jittered history (the soft shadow noise turns each frame and is averaged).
static func temporal(mode: String) -> bool:
	return str(parse(mode)[0]) in ["taa", "metalfx", "fsr2"]


## Sets the viewport's AA and 3D scaling to the mode; answers {mode, kind, scale}. An unknown kind is off.
static func apply(vp: Viewport, mode: String) -> Dictionary:
	# MetalFX runs only on the Metal driver (a Vulkan perf run on this Mac, another machine): TAA there
	if mode.begins_with("metalfx") and not metal():
		mode = "taa"
	var p := parse(mode)
	var kind: String = p[0]
	var scale: float = p[1]
	vp.use_taa = kind == "taa"
	match kind:
		"fxaa":
			vp.screen_space_aa = Viewport.SCREEN_SPACE_AA_FXAA
		"smaa":
			vp.screen_space_aa = Viewport.SCREEN_SPACE_AA_SMAA
		_:
			vp.screen_space_aa = Viewport.SCREEN_SPACE_AA_DISABLED
	vp.msaa_3d = Viewport.MSAA_2X if kind == "msaa2" else (Viewport.MSAA_4X if kind == "msaa4" else Viewport.MSAA_DISABLED)
	match kind:
		"metalfx":
			vp.scaling_3d_mode = Viewport.SCALING_3D_MODE_METALFX_TEMPORAL
		"fsr2":
			vp.scaling_3d_mode = Viewport.SCALING_3D_MODE_FSR2
		"fsr1":
			vp.scaling_3d_mode = Viewport.SCALING_3D_MODE_FSR
		_:
			vp.scaling_3d_mode = Viewport.SCALING_3D_MODE_BILINEAR
	vp.scaling_3d_scale = scale
	var known := kind in ["off", "fxaa", "smaa", "msaa2", "msaa4", "taa"] or kind in SCALED
	return {"mode": mode if known else "off", "kind": kind if known else "off", "scale": scale}


## Whether the renderer runs on Metal (MetalFX needs it).
static func metal() -> bool:
	return RenderingServer.get_current_rendering_driver_name() == "metal"


## What the viewport runs now, as a mode string.
static func current(vp: Viewport) -> String:
	match vp.scaling_3d_mode:
		Viewport.SCALING_3D_MODE_METALFX_TEMPORAL:
			return "metalfx@%.2f" % vp.scaling_3d_scale
		Viewport.SCALING_3D_MODE_FSR2:
			return "fsr2@%.2f" % vp.scaling_3d_scale
		Viewport.SCALING_3D_MODE_FSR:
			return "fsr1@%.2f" % vp.scaling_3d_scale
	if vp.use_taa:
		return "taa"
	if vp.msaa_3d == Viewport.MSAA_2X:
		return "msaa2"
	if vp.msaa_3d == Viewport.MSAA_4X:
		return "msaa4"
	if vp.screen_space_aa == Viewport.SCREEN_SPACE_AA_FXAA:
		return "fxaa"
	if vp.screen_space_aa == Viewport.SCREEN_SPACE_AA_SMAA:
		return "smaa"
	return "off"
