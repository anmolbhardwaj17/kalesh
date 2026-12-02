// The bulbs of a landmark's string lights at night (P2-675; game/world/landmarks/string_lights.gd): a camera-facing dot
// per bulb in a MultiMesh, drawn additive, warm white. Near it is size_m across; far it keeps at least min_px pixels
// (720 rows: the view's height), so a chain reads as a dotted line, its strength eased as it grows past its real size
// (the same light over a bigger dot). Pulled a little toward the camera off its clip, so the face it stands on never
// hides it; the spire's far side does (depth tested). Gone by day (kit_night) and dimmed far off.
shader_type spatial;
render_mode blend_add, depth_draw_never, cull_disabled, unshaded, shadows_disabled, fog_disabled;

global uniform float kit_night;
uniform float strength = 1.6;
uniform float size_m = 0.11;
uniform float min_px = 2.0;
uniform vec3 tint = vec3(1.0, 0.7, 0.4);
uniform float far_loss = 0.006;

varying float v_dist;
varying float v_grow;

void vertex() {
	vec3 cam = INV_VIEW_MATRIX[3].xyz;
	vec3 centre = (MODEL_MATRIX * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
	vec3 to_cam = cam - centre;
	float d = max(length(to_cam), 0.001);
	centre += to_cam / d * min(0.12, d * 0.5);
	// one pixel at distance d (PROJECTION_MATRIX[1][1] is negative on this renderer: abs, P2-678)
	float px = 2.0 * d / (abs(PROJECTION_MATRIX[1][1]) * max(VIEWPORT_SIZE.y, 1.0));
	float s = max(size_m, px * min_px * VIEWPORT_SIZE.y / 720.0);
	v_grow = s / size_m;
	v_dist = d;
	MODELVIEW_MATRIX = VIEW_MATRIX * mat4(INV_VIEW_MATRIX[0] * s, INV_VIEW_MATRIX[1] * s, INV_VIEW_MATRIX[2], vec4(centre, 1.0));
}

void fragment() {
	vec2 p = (UV - vec2(0.5)) * 2.0;
	float r2 = dot(p, p);
	float a = exp(-r2 * 5.0) * (1.0 - smoothstep(0.7, 1.0, r2));
	// (a dot grown past the bulb keeps about its light: dimmer per pixel, never a bright blob)
	a *= clamp(2.2 / v_grow, 0.28, 1.0);
	a *= exp(-v_dist * far_loss);
	ALBEDO = tint * a * strength * kit_night;
}
