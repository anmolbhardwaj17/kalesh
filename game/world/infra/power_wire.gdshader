// The conductors and earth wires of the high-voltage lines (P2-658, power_lines.gd). Each wire is a ribbon of points on
// its sag curve: VERTEX the point (world metres), CUSTOM0 the wire's direction there, UV.x the side (-1, +1), UV.y its real
// radius (m). Lit (dark against the night sky, a metal sheen by day). The ribbon turns to face the eye and is never narrower than MIN_PX pixels; where its real width is less,
// it fades by the ratio instead (a thin wire far off reads as a faint line, it does not flicker in and out).
shader_type spatial;
render_mode cull_disabled, blend_mix, depth_draw_never, skip_vertex_transform, shadows_disabled;

uniform vec4 wire_color : source_color = vec4(0.16, 0.17, 0.18, 1.0);
uniform float min_px = 2.0;
uniform float min_alpha = 0.22;

varying float v_alpha;

void vertex() {
	vec3 wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	vec3 tg = normalize((MODEL_MATRIX * vec4(CUSTOM0.xyz, 0.0)).xyz);
	vec3 eye = INV_VIEW_MATRIX[3].xyz;
	vec3 to_eye = eye - wp;
	float d = max(length(to_eye), 0.01);
	vec3 side = cross(tg, to_eye / d);
	float sl = length(side);
	side = sl > 1e-4 ? side / sl : vec3(0.0, 1.0, 0.0);
	// the size of one pixel at this distance (m). (P2-678) abs(): the projection's [1][1] is negative on this renderer
	// (its Y flip), which made px negative, so the ribbon fell back to the real radius (1.4 cm, under a pixel past about
	// 20 m) and broke into dashes where a flat stretch happened to sit on a pixel row
	float px = 2.0 * d / (abs(PROJECTION_MATRIX[1][1]) * VIEWPORT_SIZE.y);
	float r = UV.y;
	float w = max(r, px * min_px * 0.5);
	v_alpha = max(r / w, min_alpha);
	wp += side * w * UV.x;
	VERTEX = (VIEW_MATRIX * vec4(wp, 1.0)).xyz;
	NORMAL = (VIEW_MATRIX * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
}

void fragment() {
	ALBEDO = wire_color.rgb;
	ROUGHNESS = 0.5;
	METALLIC = 0.4;
	ALPHA = wire_color.a * v_alpha;
}
