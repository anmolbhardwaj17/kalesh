## The haze of the landmark skyline material (landmark_haze.gdshader, P2-312): the fog a far landmark level gets,
## worked out here in the same terms as the shader so a test and the debug report can check it against the scene's
## own fog. Pure functions only; the shader's uniforms of the same names hold the same numbers.
extends RefCounted

## The street ceiling lets go with the camera's height over the landmark's foot and with distance (metres).
const CAP_HIGH_FROM := 150.0
const CAP_HIGH_TO := 450.0
const CAP_FAR_FROM := 4000.0
const CAP_FAR_TO := 10000.0
## The far level and the backdrop silhouettes (landmark_haze_far.gdshader) fade into what is behind them as their fog
## goes from FADE_FROM to FADE_TO.
const FADE_FROM := 0.8
const FADE_TO := 0.99


## The scene's exponential depth fog at `dist` metres (Godot's FOG_MODE_EXPONENTIAL, no height fog in any preset).
static func scene_fog(dist: float, density: float) -> float:
	return 1.0 - exp(-maxf(dist, 0.0) * maxf(density, 0.0))


## The ceiling at `dist` metres from a camera `height` metres over the landmark's foot: `cap` at street level and
## near, 1 (no ceiling) high up or far off.
static func cap_at(dist: float, height: float, cap: float) -> float:
	var free := maxf(smoothstep(CAP_HIGH_FROM, CAP_HIGH_TO, height), smoothstep(CAP_FAR_FROM, CAP_FAR_TO, dist))
	return lerpf(cap, 1.0, free)


## The fog of a landmark level at `dist` metres (the shader's: the scene fog, at most the ceiling).
static func landmark_fog(dist: float, height: float, density: float, cap: float) -> float:
	return minf(scene_fog(dist, density), cap_at(dist, height, cap))


## The opacity of a far level or a silhouette with landmark fog `fog` (the shader's ALPHA under FAR_FADE).
static func far_alpha(fog: float) -> float:
	return 1.0 - smoothstep(FADE_FROM, FADE_TO, fog)


## The share of the view distance the engine's fog reads in the shader's vertex() (1 where the ceiling does not bind).
static func fog_distance_scale(dist: float, height: float, density: float, cap: float) -> float:
	var c := cap_at(dist, height, cap)
	if density <= 1e-7 or c >= 0.9999 or scene_fog(dist, density) <= c:
		return 1.0
	return minf(1.0, -log(1.0 - c) / (density * maxf(dist, 1e-4)))


## The fog density of the camera that draws: its own Environment (fly mode's thinned copy) wins over the world's.
static func camera_density(cam: Camera3D, world_env: Environment) -> float:
	var env: Environment = cam.environment if cam != null and cam.environment != null else world_env
	return env.fog_density if env != null and env.fog_enabled else 0.0
