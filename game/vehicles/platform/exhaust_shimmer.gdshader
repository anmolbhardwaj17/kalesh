// Heat shimmer behind an exhaust tip (P2-328, game/vehicles/platform/exhaust_fx.gd): a small quad, turned to the camera,
// that bends the picture behind it a little with a rising wobble, strongest in its middle and nothing at its edges.
// Afternoon and golden light only (the node hides it otherwise). It reads the screen copy the transparent pass already
// takes in the afternoon (the full-screen heat shimmer of look B, game/render/shaders/shimmer.gdshader).
shader_type spatial;
render_mode unshaded, cull_disabled, depth_draw_never, shadows_disabled, fog_disabled;

uniform float strength = 0.0;
uniform sampler2D screen_tex : hint_screen_texture, filter_linear, repeat_disable;

void vertex() {
	// a billboard: the quad's corners laid out in the camera's plane round the node's origin
	MODELVIEW_MATRIX = VIEW_MATRIX * mat4(INV_VIEW_MATRIX[0], INV_VIEW_MATRIX[1], INV_VIEW_MATRIX[2], MODEL_MATRIX[3]);
}

void fragment() {
	vec2 c = UV * 2.0 - 1.0;
	float m = clamp(1.0 - dot(c * vec2(1.0, 1.25), c * vec2(1.0, 1.25)), 0.0, 1.0);
	m *= m * strength;
	float rise = UV.y * 18.0 + TIME * 9.0;
	vec2 off = vec2(sin(rise + UV.x * 7.0) + 0.5 * sin(rise * 1.7 - UV.x * 13.0), 0.6 * cos(rise * 0.8 + UV.x * 5.0));
	vec2 suv = SCREEN_UV + off * 0.0035 * m;
	ALBEDO = texture(screen_tex, suv).rgb;
	ALPHA = smoothstep(0.0, 0.12, m);
}
