// The body of the landmark skyline materials (P2-007, P2-106, P2-312). Four thin shaders include it:
//   landmark_haze.gdshader          STREET            levels 1 and 2 and the far skyline pieces, opaque
//   landmark_haze_far.gdshader      STREET, FAR_FADE  the far level and the backdrop silhouettes, blended
//   landmark_haze_air.gdshader      AIR               the next pass of landmark_haze, blended over it
//   landmark_haze_air_far.gdshader  AIR, FAR_FADE     the next pass of landmark_haze_far, blended over it
// STREET is the street haze of P2-106: its own fog (FOG; never fog_disabled, which drops FOG too, P2-655) in the mild
// fog_light_color with a ceiling
// `cap`, so a hero stays a clear silhouette over the city from the street in every light, toward the low sun too.
// AIR is the engine's own fog (its colour, aerial perspective and sun scatter are the city's exactly), the ceiling
// letting go with the camera's height and with distance, and the far levels fading into what is behind them at full
// haze: from the air a landmark is lost in the haze like the city round it (P2-312, owner 2026-11-22). The engine's fog
// toward the sun is near white, so on its own it washed the street heroes out (P2-312 round 1): the street keeps STREET.
// The two blend by `air`, 0 at street level and near, 1 high up (cap_high_from to cap_high_to metres over the
// landmark's foot) or far off (cap_far_from to cap_far_to): the AIR pass draws over the STREET one with alpha `air` and
// sits a little nearer along each view ray, so it wins the depth test against it and only it. A far STREET shape fades
// out as `air` comes in, so at full `air` only the AIR pass is left, fading into the background.
// game/world/landmarks/landmark_haze.gd mirrors the arithmetic.
uniform vec3 fog_color : source_color = vec3(0.86, 0.77, 0.62);
uniform float fog_density = 0.0026;
uniform float cap = 0.75;
uniform float cap_high_from = 150.0;
uniform float cap_high_to = 450.0;
uniform float cap_far_from = 4000.0;
uniform float cap_far_to = 10000.0;
// (P2-688) the AIR pass fogs by the far haze distance the far city fogs by (far_haze.gdshaderinc), so from the air a
// landmark past the knee hazes as the blocks round it do; nearer than the knee nothing changes
#include "res://world/lod/far_haze.gdshaderinc"
// a shape whose foot is this close to the camera at street height has no vertex past cap_far_from: its AIR pass draws
// nothing (every vertex outside the clip box) and its STREET pass stays whole
uniform float reach_m = 1000.0;
// the look's textured stone reads at about this share of its vertex colour (stylised.gd FLAT_GAIN) with a little
// more saturation (stylised_b albedo saturation): level 1 matches level 0 across the switch
uniform float gain = 0.6;
uniform float saturation = 1.0;
// aerial perspective (P2-106, owner 2026-11-15: far landmarks read as dark spots instead of blending into the haze):
// the air between the eye and the stone adds sky light to every face, the shaded ones most, so distant stone turns
// lighter and flatter toward the sky, never darker than its near self. `lift` is that sky light at full distance,
// growing from `lift_from` to `lift_to` metres (no change at the 180 to 250 m switch from level 0), and the colour
// loses saturation the same way. (P2-677) 0.35, was 1.1: the lift was set while the street pass drew no fog at all
// (fog_disabled dropped FOG until P2-655), so it stood in for the whole aerial perspective; with the fog drawing, 1.1
// on top lifted far stone to the haze's own brightness and the monument vanished into it.
uniform float lift = 0.35;
uniform float lift_from = 260.0;
uniform float lift_to = 1400.0;
// a floodlit landmark (India Gate, the canopy, Jama Masjid, Rashtrapati Bhavan) stays lit at night on its far levels
// as on level 0 (instance parameter, set per part by game/world/systems/landmarks.gd)
instance uniform float floodlit = 0.0;
// (P2-430) a washed wall's foot and top (world y): its far levels' wash falls off up the face from the foot as level 0's
// does (lib_surface `flood`); (0, 0) an even wash
instance uniform vec2 flood_y = vec2(0.0);

// the far levels sit this far behind level 0 along each view ray (P2-076, game/world/kits/layers.gd STEP): nothing
// moves on screen, but where a level fades in or out over another of the same shape the nearer level always wins
// the depth test, so the cross-fade never flickers (the shimmer check reads the same value off the material's meta
// "depth_push_m", game/debug/shimmer_probe.gd). The AIR pass sits `air_lead_m` nearer than its STREET pass.
uniform float depth_push_m = 0.004;
uniform float air_lead_m = 0.002;

// the AIR far level and silhouettes: past the fog the street keeps them at, they fade into whatever is behind them, as
// the city does into the haze. The engine's fog brings a far shape to the fog colour, but where the streamed city ends
// (nothing is drawn past its ring) the screen behind it is the sky below the horizon, a different colour: so from the
// air a fully hazed monument would still stand out as a pale shape where nothing else does (P2-312).
uniform float fade_from = 0.8;
// (unused without FAR_FADE)
uniform float fade_to = 0.99;

varying float dist;
varying flat float high;
varying flat float idle;
varying float v_wy;
#ifdef AIR
varying float lm_fog;
#endif

// the share of the AIR pass at `d` metres (hi: the height ramp, idl: the AIR pass draws nothing)
float air_weight(float d, float hi, float idl) {
	return idl > 0.5 ? 0.0 : max(hi, smoothstep(cap_far_from, cap_far_to, d));
}

void vertex() {
	vec4 v = MODELVIEW_MATRIX * vec4(VERTEX, 1.0);
	dist = length(v.xyz);
	v_wy = (MODEL_MATRIX * vec4(VERTEX, 1.0)).y;
	// only the main camera's passes blend: a shadow pass draws from the light (its camera is not the main one) and
	// casts the STREET shape alone
	bool main_pass = distance(CAMERA_POSITION_WORLD, MAIN_CAM_INV_VIEW_MATRIX[3].xyz) < 0.01;
	float h = CAMERA_POSITION_WORLD.y - NODE_POSITION_WORLD.y;
	high = smoothstep(cap_high_from, cap_high_to, h);
	idle = (high <= 0.0 && distance(CAMERA_POSITION_WORLD, NODE_POSITION_WORLD) < cap_far_from - reach_m) ? 1.0 : 0.0;
	bool hidden;
#ifdef AIR
	hidden = !main_pass || idle > 0.5;
	// the haze ceiling: past it, the engine's fog reads this vertex at the nearer point of its view ray where the scene
	// fog equals the ceiling (the same direction, so lighting and the sky colour of the fog are unchanged)
	float c = mix(cap, 1.0, max(high, smoothstep(cap_far_from, cap_far_to, dist)));
	float fd = far_haze_d(dist);
	float f = 1.0 - exp(-fd * fog_density);
	lm_fog = min(f, c);
	// (P2-688) the engine's fog reads the far haze distance, or the nearer point where it equals the ceiling
	float k = fd / max(dist, 1e-4);
	if (fog_density > 1e-7 && f > c && c < 0.9999) {
		k = min(k, -log(1.0 - c) / (fog_density * max(dist, 1e-4)));
	}
	if (k < 0.99999) {
		vec3 cam = (inverse(MODEL_MATRIX) * vec4(CAMERA_POSITION_WORLD, 1.0)).xyz;
		VERTEX = cam + (VERTEX - cam) * min(k, 1.0);
	}
	v.xyz *= 1.0 + (depth_push_m - air_lead_m) / max(dist, 1e-4);
#else
	// high over the landmark the AIR pass draws it alone
	hidden = main_pass && high >= 1.0;
	v.xyz *= 1.0 + depth_push_m / max(dist, 1e-4);
#endif
	// a hidden pass puts every vertex outside the clip box: nothing is rasterised
	POSITION = hidden ? vec4(2.0, 2.0, 2.0, 1.0) : PROJECTION_MATRIX * v;
}

void fragment() {
	float air = air_weight(dist, high, idle);
#ifdef AIR
	if (air <= 0.0) {
		discard;
	}
#endif
	// the stand-in kit's vertex colours are sRGB
	vec3 base = pow(COLOR.rgb, vec3(2.2));
	float lum = dot(base, vec3(0.2126, 0.7152, 0.0722));
	float a = smoothstep(lift_from, lift_to, dist);
#ifdef AIR
	// (P2-312) from the air the engine's own aerial perspective hazes the landmark like the city round it, whose blocks
	// get no lift: the lift is a street-level device and lets go with height
	a *= 1.0 - high;
#endif
	vec3 alb = max(mix(vec3(lum), base, saturation * (1.0 - 0.45 * a)), vec3(0.0)) * gain;
	ALBEDO = alb;
	ROUGHNESS = 0.92;
	// night: the fog colour is dark; a floodlit landmark keeps a warm wash of its lights
	float sky = dot(fog_color, vec3(0.2126, 0.7152, 0.0722));
	float night = 1.0 - smoothstep(0.05, 0.25, sky);
	// (P2-164) a wall washed by ground floods (floodlit over 1, landmarks.gd FLOOD_FAR) takes the floods' amber, as
	// level 0's lib_surface `flood` does (P2-430: amber, not salmon)
	vec3 warm = mix(vec3(1.0, 0.8, 0.58), vec3(1.0, 0.74, 0.5), smoothstep(1.0, 3.0, floodlit));
	float rise = 1.0;
	if (flood_y.y > flood_y.x) {
		// level 0's rise (lib_surface `flood`) over its mean up the face (about 0.52), so the wash's mean holds
		float fh = clamp((v_wy - flood_y.x) / (flood_y.y - flood_y.x), 0.0, 1.0);
		rise = smoothstep(0.0, 0.04, fh) * (0.06 + 0.94 * (1.0 - smoothstep(0.25, 0.95, fh))) * 0.8 / 0.52;
	}
	EMISSION = alb * fog_color * lift * a + alb * warm * 0.3 * night * floodlit * rise;
#ifdef AIR
#ifdef FAR_FADE
	ALPHA = air * (1.0 - smoothstep(fade_from, fade_to, lm_fog));
#else
	ALPHA = air;
#endif
#else
	float f = 1.0 - exp(-dist * fog_density);
	FOG = vec4(fog_color, min(f, cap));
#ifdef FAR_FADE
	// with the AIR pass's alpha air * fa drawn over this one, (1 - air) / (1 - air * fa) leaves exactly 1 - air of this
	// pass and air * (1 - fa) of the background: no see-through mid band
	float fa = 1.0 - smoothstep(fade_from, fade_to, min(f, mix(cap, 1.0, air)));
	ALPHA = air >= 1.0 ? 0.0 : (1.0 - air) / max(1.0 - air * fa, 1e-4);
#endif
#endif
}
