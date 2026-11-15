// Car park paint (P2-038): the stall lines laid on the ground as thin quads (UV.x metres along, UV.y across), never
// crisp (OWNER_EYE.md): chipped where tyres run, faded, scuffed with dust. Drawn a little nearer the camera than the
// ground under it (the vertex moves along its view ray, so it keeps its place on screen) so it never flickers.
shader_type spatial;
render_mode blend_mix, depth_draw_opaque, cull_back, diffuse_burley, specular_schlick_ggx;

uniform sampler2D noise_tex : filter_linear_mipmap, repeat_enable;

varying vec3 wpos;

void vertex() {
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	vec4 vp = MODELVIEW_MATRIX * vec4(VERTEX, 1.0);
	// pull towards the camera by 0.25% of the distance (25 cm at 100 m): ahead of the ground's depth error
	vp.xyz *= 1.0 - 0.0025;
	POSITION = PROJECTION_MATRIX * vp;
}

float vn(vec2 p) {
	return texture(noise_tex, p * (1.0 / 64.0)).a;
}

float fb(vec2 p) {
	return texture(noise_tex, p * (1.0 / 64.0)).r;
}

void fragment() {
	// chips and worn stretches: the paint is gone where the noise is low
	float chip = vn(wpos.xz * 9.0) * 0.55 + fb(wpos.xz * 0.9) * 0.45;
	float gone = smoothstep(0.4, 0.46, chip + (UV.x - floor(UV.x)) * 0.0);
	float edge = smoothstep(0.0, 0.2, UV.y) * smoothstep(1.0, 0.8, UV.y);
	if (gone * edge < 0.5) {
		discard;
	}
	vec3 paint = pow(COLOR.rgb, vec3(2.2));
	// faded and dusty: the paint keeps half its brightness, dust tints it
	float fade = 0.55 + fb(wpos.xz * 0.37 + 5.0) * 0.25;
	vec3 col = mix(pow(vec3(0.5, 0.47, 0.42), vec3(2.2)), paint, fade);
	ALBEDO = col * 0.55;
	ROUGHNESS = 0.75;
}
