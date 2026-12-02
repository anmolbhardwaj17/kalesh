// The contact shadow under a traffic or parked vehicle (P2-639): the dark of the ground under the body, darkest under
// each tyre, so a car sits on the road by day, dusk and night (the street lamps cast no shadow, and by day a tree's
// shade or a side sun leaves the tyres floating without it). Drawn as a screen space decal: a unit box (BoxMesh,
// its back faces, no depth test) scaled to the vehicle's footprint, and the surface behind each pixel (the depth
// buffer) placed in the box's frame; only what lies flat near the box's ground plane darkens, so the car's own sides,
// a kerb's riser or a person's legs never do. Hubs: front x, front z, rear x, rear z (m, the box's frame), mirrored in
// x; from INSTANCE_CUSTOM on a MultiMesh (the parked ones, plot_dress.gd), from the instance uniform on a traffic body.
// contact_shadow.gd builds the box and the numbers.
shader_type spatial;
render_mode blend_mix, depth_draw_never, depth_test_disabled, cull_front, unshaded, shadows_disabled, fog_disabled;

uniform sampler2D depth_tex : hint_depth_texture, filter_nearest, repeat_disable;
/// 1 on a MultiMesh (hubs from INSTANCE_CUSTOM), 0 on one body (the instance uniform)
uniform int from_custom = 0;
/// the box's ground plane over its bottom (m): contact_shadow.gd BELOW_M
uniform float ground_up = 0.2;
/// alpha under the open middle of the body and under a tyre's contact
uniform float body_a = 0.72;
uniform float tyre_a = 0.92;
/// the body's footprint inside the box: the box is this much wider on each side (m)
uniform float margin = 0.18;
/// faded out between these distances from the camera (m); past the end the box collapses (no pixel drawn)
uniform vec2 fade = vec2(55.0, 70.0);
instance uniform vec4 hubs = vec4(0.7, -1.2, 0.7, 1.2);

varying flat vec4 v_hubs;
varying flat vec3 v_o;
varying flat vec3 v_size;
varying flat mat3 v_inv;
varying flat float v_fade;

float sd_box(vec2 p, vec2 b) {
	vec2 d = abs(p) - b;
	return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
}

void vertex() {
	v_hubs = from_custom == 1 ? INSTANCE_CUSTOM : hubs;
	mat3 m = mat3(MODEL_MATRIX);
	v_o = MODEL_MATRIX[3].xyz;
	v_size = vec3(length(m[0]), length(m[1]), length(m[2]));
	v_inv = inverse(m);
	float d = length(v_o - CAMERA_POSITION_WORLD);
	v_fade = 1.0 - smoothstep(fade.x, fade.y, d);
	if (v_fade <= 0.0) {
		VERTEX = vec3(0.0);
	}
}

void fragment() {
	float depth = texture(depth_tex, SCREEN_UV).r;
	vec4 vp = INV_PROJECTION_MATRIX * vec4(SCREEN_UV * 2.0 - 1.0, depth, 1.0);
	vec3 surf = (INV_VIEW_MATRIX * vec4(vp.xyz / vp.w, 1.0)).xyz;
	// the surface in the box's frame, in metres from its middle (y from its ground plane)
	vec3 u = v_inv * (surf - v_o);
	if (abs(u.x) > 0.5 || abs(u.z) > 0.5 || abs(u.y) > 0.5) {
		discard;
	}
	vec3 p = u * v_size;
	float h = p.y + v_size.y * 0.5 - ground_up;
	// only what lies flat (the road, a kerb's top), never a riser, a tyre's side or the body's sill
	vec3 sn = cross(dFdx(surf), dFdy(surf));
	float flat_k = smoothstep(0.6, 0.85, abs(sn.y) / max(length(sn), 1e-6));
	// full at the ground plane, a little under it (a camber) and a kerb's height over it at a third
	float h_k = 1.0 - smoothstep(0.06, 0.24, abs(h));
	vec2 half_b = v_size.xz * 0.5 - vec2(margin);
	// the body's dark: a rounded box, darkest well inside, out to a hand past the sills
	float sd = sd_box(p.xz, max(half_b - vec2(0.12), vec2(0.05))) - 0.12;
	float a = body_a * (1.0 - smoothstep(-0.45, margin, sd));
	// each tyre's contact patch: about 0.3 m across and 0.5 m along on a car, narrower on a two wheeler
	vec2 tr = half_b.x < 0.6 ? vec2(0.07, 0.24) : vec2(0.15, 0.27);
	for (int i = 0; i < 4; i++) {
		vec2 c = i < 2 ? v_hubs.xy : v_hubs.zw;
		c.x *= (i % 2 == 0) ? 1.0 : -1.0;
		vec2 e = (p.xz - c) / tr;
		a = max(a, tyre_a * (1.0 - smoothstep(0.2, 1.0, dot(e, e))));
	}
	ALBEDO = vec3(0.0);
	ALPHA = clamp(a * flat_k * h_k * v_fade, 0.0, 1.0);
}
