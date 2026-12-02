// One pigeon of a wheeling flock (P2-058, bird_flock.gdshader): a card that faces the camera with the bird's
// silhouette drawn on it (body, head and two wings from the shoulders), the wings beating by INSTANCE_CUSTOM (x the
// bird's own phase, z 1 flapping, 0 gliding). A rock pigeon's slate grey, seen mostly against the sky. The card is
// 0.7 m wide (a pigeon's span is about 0.65 m); its scale comes from the particle.
shader_type spatial;
render_mode unshaded, cull_disabled, depth_draw_opaque;

// (seen from below against the sky, a pigeon is its shaded underside)
uniform vec3 grey = vec3(0.2, 0.21, 0.24);
uniform vec3 belly = vec3(0.3, 0.31, 0.34);

varying float v_flap;

void vertex() {
	mat4 w = mat4(normalize(INV_VIEW_MATRIX[0]), normalize(INV_VIEW_MATRIX[1]), normalize(INV_VIEW_MATRIX[2]), MODEL_MATRIX[3]);
	MODELVIEW_MATRIX = VIEW_MATRIX * w;
	float s = length(MODEL_MATRIX[0].xyz);
	MODELVIEW_MATRIX = MODELVIEW_MATRIX * mat4(vec4(s, 0.0, 0.0, 0.0), vec4(0.0, s, 0.0, 0.0), vec4(0.0, 0.0, s, 0.0), vec4(0.0, 0.0, 0.0, 1.0));
	MODELVIEW_NORMAL_MATRIX = mat3(MODELVIEW_MATRIX);
	float beat = sin(TIME * 13.0 + INSTANCE_CUSTOM.x * 6.2832);
	v_flap = mix(0.12, beat, INSTANCE_CUSTOM.z);
}

// the distance from p to the segment a b
float seg(vec2 p, vec2 a, vec2 b) {
	vec2 pa = p - a;
	vec2 ba = b - a;
	float k = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
	return length(pa - ba * k);
}

void fragment() {
	// card space: x -1 to 1 across the span, y -0.5 to 0.5 (the card is twice as wide as tall)
	vec2 p = vec2(UV.x * 2.0 - 1.0, (0.5 - UV.y));
	float body = length((p - vec2(0.0, -0.02)) / vec2(0.16, 0.085)) - 1.0;
	float head = length(p - vec2(0.0, 0.1)) / 0.06 - 1.0;
	// each wing: shoulder to elbow to tip, the tip raised or lowered by the beat, thinning to the tip
	float tip_y = v_flap * 0.34;
	float wing = 1e3;
	for (int k = 0; k < 2; k++) {
		float sx = k == 0 ? 1.0 : -1.0;
		vec2 q = vec2(p.x * sx, p.y);
		vec2 sh = vec2(0.08, 0.0);
		vec2 el = vec2(0.5, tip_y * 0.55 + 0.02);
		vec2 tp = vec2(0.95, tip_y);
		float d1 = seg(q, sh, el) - 0.075;
		float d2 = seg(q, el, tp) - mix(0.06, 0.02, clamp((q.x - 0.5) / 0.45, 0.0, 1.0));
		wing = min(wing, min(d1, d2));
	}
	float d = min(min(body * 0.1, head * 0.06), wing);
	// far off a wing is thinner than a pixel and would drop out between samples: every part keeps at least about a
	// pixel's width (a far pigeon reads as the dark speck the eye sees)
	d -= length(fwidth(p)) * 0.55;
	if (d > 0.0) {
		discard;
	}
	ALBEDO = mix(grey, belly, smoothstep(0.0, -0.1, p.y) * 0.4);
}
