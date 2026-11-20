// The pool a moving vehicle's headlamps throw on the road at night (P2-292, game/ai/traffic_draw.gd): a flat quad
// ahead of the front bumper, UV.x 0 at the bumper to 1 at the far end, UV.y -1 to 1 across. Added light, no shadow,
// no depth write; by day (kit_night near 0) the quad collapses in the vertex stage, so it costs no fragment.
shader_type spatial;
render_mode unshaded, blend_add, cull_disabled, depth_draw_never, shadows_disabled, fog_disabled;

uniform vec3 warm : source_color = vec3(1.0, 0.86, 0.62);
uniform float strength = 0.55;
global uniform float kit_night;

void vertex() {
	if (kit_night < 0.02) {
		VERTEX = vec3(0.0);
	}
}

void fragment() {
	float u = UV.x;
	// the beam widens away from the lamps; brightest a few metres out, fading to nothing at the far end
	float w = abs(UV.y) / (0.45 + 0.55 * u);
	float across = 1.0 - smoothstep(0.35, 1.0, w);
	float along = smoothstep(0.0, 0.12, u) * pow(1.0 - u, 1.6);
	ALBEDO = warm * (strength * kit_night * across * along);
}
