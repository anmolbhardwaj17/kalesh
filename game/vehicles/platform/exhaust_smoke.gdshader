// Exhaust haze, throttle puffs and engine smoke (P2-545, game/vehicles/platform/exhaust_fx.gd and
// damage/engine_smoke.gd): CPU particles drawn as camera-facing quads that never read as cards.
// - The shape: a soft radial falloff that reaches nothing well inside the quad, broken up by two octaves of a tiling
//   noise picked by the particle's own index (no two puffs alike, no sprite repeat) and drifting with its age (the
//   wisps change as it spreads).
// - Soft against the world: the alpha fades toward the ground under the car (ground_y, an instance uniform the exhaust
//   sets each tick: a fade by height, so a kerb or a pit edge under the smoke cuts no line through it), and where the
//   quad meets the bumper or a wall (the depth behind it, over soft_m metres); and it fades close to the camera.
// - Lit by the scene: a wrapped diffuse (smoke scatters light round its edge) plus a little forward scatter toward a
//   light behind it; the scene's ambient comes in through ALBEDO. Dark in the car's shade, warm under a street lamp,
//   grey by day. Fog off (the scene's fog lifted dark smoke toward its pale colour at night, P2-338).
// The particle's colour (its ramp times the emitter's colour) is the smoke's albedo and density.
shader_type spatial;
// vertex_lighting: the quad faces the camera, so its four corners light it as well as every pixel would, at a fraction
// of the cost (the light function runs per corner, not per smoke pixel over the frame)
render_mode blend_mix, depth_draw_never, cull_disabled, fog_disabled, specular_disabled, vertex_lighting;

uniform sampler2D noise_tex : hint_default_white, filter_linear_mipmap, repeat_enable;
uniform sampler2D depth_tex : hint_depth_texture, filter_linear;
// metres over which the smoke fades into what is behind it
uniform float soft_m = 0.2;
// the ground under the emitter (world y) and the height over it the smoke fades in through; far below: no fade
instance uniform float ground_y = -10000.0;
uniform float ground_fade_m = 0.3;
// how much the noise eats into the puff (0 a plain soft dot, 1 thin wisps)
uniform float breakup = 0.75;
uniform float wrap = 0.7;
uniform float forward = 0.5;

varying vec2 v_seed;
varying float v_age;

void vertex() {
	// the particle billboard of StandardMaterial3D's BILLBOARD_PARTICLES: facing the camera, turned by the particle's
	// angle (INSTANCE_CUSTOM.x), scaled by the particle's scale
	mat4 w = mat4(normalize(INV_VIEW_MATRIX[0]), normalize(INV_VIEW_MATRIX[1]), normalize(INV_VIEW_MATRIX[2]), MODEL_MATRIX[3]);
	float a = INSTANCE_CUSTOM.x;
	w = w * mat4(vec4(cos(a), -sin(a), 0.0, 0.0), vec4(sin(a), cos(a), 0.0, 0.0), vec4(0.0, 0.0, 1.0, 0.0), vec4(0.0, 0.0, 0.0, 1.0));
	MODELVIEW_MATRIX = VIEW_MATRIX * w;
	MODELVIEW_MATRIX = MODELVIEW_MATRIX * mat4(vec4(length(MODEL_MATRIX[0].xyz), 0.0, 0.0, 0.0), vec4(0.0, length(MODEL_MATRIX[1].xyz), 0.0, 0.0),
		vec4(0.0, 0.0, length(MODEL_MATRIX[2].xyz), 0.0), vec4(0.0, 0.0, 0.0, 1.0));
	MODELVIEW_NORMAL_MATRIX = mat3(MODELVIEW_MATRIX);
	float id = float(INSTANCE_ID);
	v_seed = fract(vec2(id * 0.6180339, id * 0.7548777) + 0.13);
	v_age = INSTANCE_CUSTOM.y;
}

void fragment() {
	vec2 c = UV * 2.0 - 1.0;
	float r = length(c);
	// nothing past 0.92 of the half size: the quad's edge is never reached
	float fall = 1.0 - smoothstep(0.0, 0.92, r);
	fall *= fall;
	vec2 drift = vec2(0.07, 0.19) * v_age;
	float n1 = texture(noise_tex, UV * 0.55 + v_seed + drift).r;
	float n2 = texture(noise_tex, UV * 1.3 - v_seed * 1.7 - drift * 1.6).r;
	float n = n1 * 0.65 + n2 * 0.35;
	// the noise thins the puff toward its edge most (a dense core, ragged wisps round it)
	float dens = fall * mix(1.0, smoothstep(0.2, 0.75, n + fall * 0.35), breakup);
	// soft against the depth behind it and near the camera
	float depth = texture(depth_tex, SCREEN_UV).r;
	vec4 vp = INV_PROJECTION_MATRIX * vec4(SCREEN_UV * 2.0 - 1.0, depth, 1.0);
	float behind = -vp.z / vp.w;
	float me = -VERTEX.z;
	dens *= clamp((behind - me) / soft_m, 0.0, 1.0);
	dens *= smoothstep(0.3, 1.2, me);
	float wy = (INV_VIEW_MATRIX * vec4(VERTEX, 1.0)).y;
	dens *= smoothstep(ground_y, ground_y + ground_fade_m, wy);
	ALBEDO = COLOR.rgb;
	ALPHA = clamp(COLOR.a * dens, 0.0, 1.0);
	ROUGHNESS = 1.0;
	METALLIC = 0.0;
}

void light() {
	float d = (dot(NORMAL, LIGHT) + wrap) / (1.0 + wrap);
	float fwd = pow(clamp(dot(-VIEW, LIGHT), 0.0, 1.0), 4.0) * forward;
	DIFFUSE_LIGHT += (clamp(d, 0.0, 1.0) + fwd) * ATTENUATION * LIGHT_COLOR / PI;
}
