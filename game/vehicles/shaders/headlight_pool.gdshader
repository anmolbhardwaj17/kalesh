// The pool a moving vehicle's headlamps throw on the road at night (P2-292, game/ai/traffic_draw.gd): a flat quad
// ahead of the front bumper, UV.x 0 at the bumper to 1 at the far end, UV.y -1 to 1 across. Added light, no shadow,
// no depth write; by day (kit_night near 0) the quad collapses in the vertex stage, so it costs no fragment.
// P2-164 (fault a, the P2-292 verifier: "a narrow hard-edged pale-yellow bar on the road in the foreground"): the beam
// is soft on every side (a gaussian across, a slow rise off the bumper and a long tail, no edge anywhere), a neutral
// warm white (halogen and LED low beams, not yellow), weaker, and it fades out near the camera: within NEAR_FROM metres
// of the eye nothing is drawn, full from NEAR_TO (a pool seen from a car right behind it, or from the vehicle itself,
// is a wash of light the road takes, never a band across the bottom of the frame).
shader_type spatial;
render_mode unshaded, blend_add, cull_disabled, depth_draw_never, shadows_disabled, fog_disabled;

uniform vec3 warm : source_color = vec3(1.0, 0.93, 0.82);
uniform float strength = 0.3;
uniform float near_from = 5.0;
uniform float near_to = 14.0;
global uniform float kit_night;

void vertex() {
	if (kit_night < 0.02) {
		VERTEX = vec3(0.0);
	}
}

void fragment() {
	float u = UV.x;
	// the beam widens away from the lamps; brightest a few metres out, a long soft tail to the far end
	float w = abs(UV.y) / (0.5 + 0.5 * u);
	float across = exp(-w * w * 3.2);
	float along = smoothstep(0.0, 0.3, u) * pow(1.0 - u, 2.2);
	// the eye's distance (view space): gone near the camera, no hard bar in the foreground
	float near = smoothstep(near_from, near_to, length(VERTEX));
	ALBEDO = warm * (strength * kit_night * across * along * near);
}
