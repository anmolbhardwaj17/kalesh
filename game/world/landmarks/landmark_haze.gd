## The haze of the landmark skyline material (landmark_haze.gdshader, P2-312): the fog a far landmark level gets,
## worked out here in the same terms as the shader so a test and the debug report can check it against the scene's
## own fog. Pure functions only; the shader's uniforms of the same names hold the same numbers.
extends RefCounted

## The street ceiling lets go with the camera's height over the landmark's foot and with distance (metres).
const CAP_HIGH_FROM := 150.0
const CAP_HIGH_TO := 450.0
const CAP_FAR_FROM := 4000.0
const CAP_FAR_TO := 10000.0
## A shape whose foot is under CAP_FAR_FROM - REACH_M from a camera at street height has no vertex past CAP_FAR_FROM:
## its air pass draws nothing.
const REACH_M := 1000.0
## The far level and the backdrop silhouettes (landmark_haze_far.gdshader) fade into what is behind them as their fog
## goes from FADE_FROM to FADE_TO.
const FADE_FROM := 0.8
const FADE_TO := 0.99
## (P2-688) The far haze distance (game/world/lod/far_haze.gdshaderinc, the far rings and the AIR pass): past the knee
## the haze grows HAZE_SLOPE as fast, going back to the true distance from HAZE_BACK_FROM to HAZE_BACK_TO.
const HAZE_KNEE_M := 1000.0
const HAZE_SLOPE := 0.1
const HAZE_BACK_FROM := 4000.0
const HAZE_BACK_TO := 5800.0


## The scene's exponential depth fog at `dist` metres (Godot's FOG_MODE_EXPONENTIAL, no height fog in any preset).
static func scene_fog(dist: float, density: float) -> float:
	return 1.0 - exp(-maxf(dist, 0.0) * maxf(density, 0.0))


## (P2-688) The distance the fog reads for a far point `dist` metres off (far_haze.gdshaderinc far_haze_d).
static func far_dist(dist: float) -> float:
	if dist <= HAZE_KNEE_M:
		return dist
	var c := HAZE_KNEE_M + (dist - HAZE_KNEE_M) * HAZE_SLOPE
	return lerpf(c, dist, smoothstep(HAZE_BACK_FROM, HAZE_BACK_TO, dist))


## (P2-688) The fog of the far city at `dist` metres: the scene fog at the far haze distance (the near city, under the
## knee, the scene fog itself).
static func city_fog(dist: float, density: float) -> float:
	return scene_fog(far_dist(dist), density)


## The ceiling at `dist` metres from a camera `height` metres over the landmark's foot: `cap` at street level and
## near, 1 (no ceiling) high up or far off.
static func cap_at(dist: float, height: float, cap: float) -> float:
	var free := maxf(smoothstep(CAP_HIGH_FROM, CAP_HIGH_TO, height), smoothstep(CAP_FAR_FROM, CAP_FAR_TO, dist))
	return lerpf(cap, 1.0, free)


## The share of the air pass (the engine's fog, landmark_haze_air.gdshader) at `dist` metres from a camera `height`
## metres over the landmark's foot, `foot_dist` metres from the foot: 0 at street level and near (the street pass
## alone: its own fog in the fog light colour, at most `cap`), 1 high up or far off (the air pass alone).
static func air_weight(dist: float, height: float, foot_dist: float) -> float:
	var high := smoothstep(CAP_HIGH_FROM, CAP_HIGH_TO, height)
	if high <= 0.0 and foot_dist < CAP_FAR_FROM - REACH_M:
		return 0.0
	return maxf(high, smoothstep(CAP_FAR_FROM, CAP_FAR_TO, dist))


## The fog of the street pass at `dist` metres (landmark_haze.gdshader: the scene fog, at most `cap`).
static func street_fog(dist: float, density: float, cap: float) -> float:
	return minf(scene_fog(dist, density), cap)


## The fog of a landmark level's air pass at `dist` metres (the far city's fog, at most the ceiling).
static func landmark_fog(dist: float, height: float, density: float, cap: float) -> float:
	return minf(city_fog(dist, density), cap_at(dist, height, cap))


## The opacity of a far level's or a silhouette's air pass with landmark fog `fog` (before its share `air`).
static func far_alpha(fog: float) -> float:
	return 1.0 - smoothstep(FADE_FROM, FADE_TO, fog)


## The opacity of a far level's or a silhouette's street pass under its air pass of share `air` and fade `fa`
## (landmark_haze_far.gdshader): drawn under the air pass's `air * fa`, it leaves 1 - air of itself on screen.
static func street_far_alpha(air: float, fa: float) -> float:
	if air >= 1.0:
		return 0.0
	return (1.0 - air) / maxf(1.0 - air * fa, 1e-4)


## The share of the view distance the engine's fog reads in the shader's vertex(): the far haze distance's, or less
## where the ceiling binds (1 near, under the knee and the ceiling).
static func fog_distance_scale(dist: float, height: float, density: float, cap: float) -> float:
	if density <= 1e-7:
		return 1.0
	var k := far_dist(dist) / maxf(dist, 1e-4)
	var c := cap_at(dist, height, cap)
	if c < 0.9999 and city_fog(dist, density) > c:
		k = minf(k, -log(1.0 - c) / (density * maxf(dist, 1e-4)))
	return minf(k, 1.0)


## The fog density of the camera that draws: its own Environment (fly mode's thinned copy) wins over the world's.
static func camera_density(cam: Camera3D, world_env: Environment) -> float:
	var env: Environment = cam.environment if cam != null and cam.environment != null else world_env
	return env.fog_density if env != null and env.fog_enabled else 0.0


## (P2-655, owner 2026-11-28: from the Red Fort at night "the far temple and Jama Masjid stay crisp and bright with no
## night haze") The street ceiling for fog light colour `fog` (sRGB, as the Environment holds it): `cap` by day, gone
## (1) at night, so a far landmark fades into the night haze like the blocks round it; the night as the shader reads it
## from the same colour (landmark_haze.gdshaderinc `night`: its linear luminance from 0.25 down to 0.05).
static func night_cap(cap: float, fog: Color) -> float:
	return lerpf(cap, 1.0, night_of(fog))


## The night (0 day, 1 night) of fog light colour `fog` (sRGB), as landmark_haze.gdshaderinc reads it.
static func night_of(fog: Color) -> float:
	var l := fog.srgb_to_linear()
	return 1.0 - smoothstep(0.05, 0.25, 0.2126 * l.r + 0.7152 * l.g + 0.0722 * l.b)
