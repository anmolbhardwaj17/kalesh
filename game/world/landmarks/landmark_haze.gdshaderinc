// The body of the landmark skyline material: landmark_haze.gdshader (opaque, levels 1 and 2) and
// landmark_haze_far.gdshader (FAR_FADE, the far level and the backdrop silhouettes). The header of
// landmark_haze.gdshader says what it does (P2-007, P2-106, P2-312).
uniform vec3 fog_color : source_color = vec3(0.86, 0.77, 0.62);
uniform float fog_density = 0.0026;
uniform float cap = 0.75;
uniform float cap_high_from = 150.0;
uniform float cap_high_to = 450.0;
uniform float cap_far_from = 4000.0;
uniform float cap_far_to = 10000.0;
// the look's textured stone reads at about this share of its vertex colour (stylised.gd FLAT_GAIN) with a little
// more saturation (stylised_b albedo saturation): level 1 matches level 0 across the switch
uniform float gain = 0.6;
uniform float saturation = 1.0;
// aerial perspective (P2-106, owner 2026-11-15: far landmarks read as dark spots instead of blending into the haze):
// the air between the eye and the stone adds sky light to every face, the shaded ones most, so distant stone turns
// lighter and flatter toward the sky, never darker than its near self. `lift` is that sky light at full distance,
// growing from `lift_from` to `lift_to` metres (no change at the 180 to 250 m switch from level 0), and the colour
// loses saturation the same way.
uniform float lift = 1.1;
uniform float lift_from = 260.0;
uniform float lift_to = 1400.0;
// a floodlit landmark (India Gate, the canopy, Jama Masjid, Rashtrapati Bhavan) stays lit at night on its far levels
// as on level 0 (instance parameter, set per part by game/world/systems/landmarks.gd)
instance uniform float floodlit = 0.0;

// the far levels sit this far behind level 0 along each view ray (P2-076, game/world/kits/layers.gd STEP): nothing
// moves on screen, but where a level fades in or out over another of the same shape the nearer level always wins
// the depth test, so the cross-fade never flickers (the shimmer check reads the same value off the material's meta
// "depth_push_m", game/debug/shimmer_probe.gd)
uniform float depth_push_m = 0.004;

// the far level and the silhouettes of the backdrop (landmark_haze_far.gdshader, FAR_FADE): past the fog the street
// keeps them at, they fade into whatever is behind them, as the city does into the haze. The engine's fog brings a far
// shape to the fog colour, but where the streamed city ends (nothing is drawn past its ring) the screen behind it is
// the sky below the horizon, a different colour: so from the air a fully hazed monument would still stand out as a pale
// shape where nothing else does (P2-312). The fade runs on the capped fog, so a street view keeps its silhouettes.
uniform float fade_from = 0.8;
uniform float fade_to = 0.99;

varying float dist;
varying float lm_fog;

void vertex() {
	vec4 v = MODELVIEW_MATRIX * vec4(VERTEX, 1.0);
	dist = length(v.xyz);
	// the haze ceiling: past it, the engine's fog reads this vertex at the nearer point of its view ray where the scene
	// fog equals the ceiling (the same direction, so lighting and the sky colour of the fog are unchanged). Only in the
	// main camera's passes: a shadow pass draws from the light (its camera is not the main one) and casts the true shape
	bool main_pass = distance(CAMERA_POSITION_WORLD, MAIN_CAM_INV_VIEW_MATRIX[3].xyz) < 0.01;
	float h = CAMERA_POSITION_WORLD.y - NODE_POSITION_WORLD.y;
	float c = mix(cap, 1.0, max(smoothstep(cap_high_from, cap_high_to, h), smoothstep(cap_far_from, cap_far_to, dist)));
	float f = 1.0 - exp(-dist * fog_density);
	lm_fog = min(f, c);
	if (main_pass && fog_density > 1e-7 && f > c && c < 0.9999) {
		float k = min(1.0, -log(1.0 - c) / (fog_density * max(dist, 1e-4)));
		vec3 cam = (inverse(MODEL_MATRIX) * vec4(CAMERA_POSITION_WORLD, 1.0)).xyz;
		VERTEX = cam + (VERTEX - cam) * k;
	}
	v.xyz *= 1.0 + depth_push_m / max(dist, 1e-4);
	POSITION = PROJECTION_MATRIX * v;
}

void fragment() {
	// the stand-in kit's vertex colours are sRGB
	vec3 base = pow(COLOR.rgb, vec3(2.2));
	float lum = dot(base, vec3(0.2126, 0.7152, 0.0722));
	// (P2-312) from the air the engine's own aerial perspective hazes the landmark like the city round it, whose blocks
	// get no lift: the lift is a street-level device and lets go with the ceiling's height
	float a = smoothstep(lift_from, lift_to, dist) * (1.0 - smoothstep(cap_high_from, cap_high_to, CAMERA_POSITION_WORLD.y - NODE_POSITION_WORLD.y));
	vec3 alb = max(mix(vec3(lum), base, saturation * (1.0 - 0.45 * a)), vec3(0.0)) * gain;
	ALBEDO = alb;
	ROUGHNESS = 0.92;
	// night: the fog colour is dark; a floodlit landmark keeps a warm wash of its lights
	float sky = dot(fog_color, vec3(0.2126, 0.7152, 0.0722));
	float night = 1.0 - smoothstep(0.05, 0.25, sky);
	EMISSION = alb * fog_color * lift * a + alb * vec3(1.0, 0.8, 0.58) * 0.3 * night * floodlit;
#ifdef FAR_FADE
	ALPHA = 1.0 - smoothstep(fade_from, fade_to, lm_fog);
#endif
}
