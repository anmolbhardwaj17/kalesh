// The glare on a ground flood's lens at night (P2-441, owner walk 2026-11-26: "When I come in front of them, some glare
// and all should come"; game/world/landmarks/flood_light.gd): a camera-facing quad per fitting in a MultiMesh, drawn
// additive, a hot core, a soft skirt and a short horizontal flare, warm white. Its strength follows how far the camera
// looks into the beam (INSTANCE_CUSTOM.xyz the fitting's aim, unit; .w its kind): looked into from in front it blooms,
// from behind or beside only the lens's rim shows. Near it is size_m across; far it keeps about min_rad of the view.
// Depth faded where it meets a surface; gone by day (kit_night). As lamp_halo.gdshader, the street lamps' corona.
shader_type spatial;
render_mode blend_add, depth_draw_never, cull_disabled, unshaded, shadows_disabled, fog_disabled;

global uniform float kit_night;
uniform sampler2D depth_tex : hint_depth_texture, filter_nearest;
uniform float strength = 1.0;
uniform float size_m = 1.6;
uniform float min_rad = 0.006;
uniform vec3 tint = vec3(1.0, 0.7, 0.4);
uniform float fade_m = 0.6;
uniform float far_loss = 0.004;

varying float v_dist;
varying float v_face;
varying float v_grow;

void vertex() {
	vec3 cam = INV_VIEW_MATRIX[3].xyz;
	vec3 centre = (MODEL_MATRIX * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
	vec3 to_cam = cam - centre;
	float d = length(to_cam);
	vec3 aim = normalize(mat3(MODEL_MATRIX) * INSTANCE_CUSTOM.xyz + vec3(0.0, 1e-4, 0.0));
	// how far the camera stands in the beam: a flood's beam is about 60 degrees wide
	v_face = smoothstep(-0.1, 0.85, dot(aim, to_cam / max(d, 0.001)));
	// pulled a little toward the camera, in front of the housing it glows round
	centre += to_cam / max(d, 0.001) * min(0.3 + d * 0.006, d * 0.5);
	v_dist = d;
	float s = max(size_m * (0.35 + 0.65 * v_face), d * min_rad);
	v_grow = s / size_m;
	MODELVIEW_MATRIX = VIEW_MATRIX * mat4(INV_VIEW_MATRIX[0] * s, INV_VIEW_MATRIX[1] * s, INV_VIEW_MATRIX[2], vec4(centre, 1.0));
}

void fragment() {
	vec2 p = (UV - vec2(0.5)) * 2.0;
	float r = length(p);
	float core = exp(-r * r * 30.0);
	float skirt = pow(clamp(1.0 - r, 0.0, 1.0), 2.4);
	float flare = exp(-p.y * p.y * 400.0) * exp(-abs(p.x) * 3.0) * 0.35;
	float a = core * (0.35 + 0.9 * v_face) + skirt * 0.28 * v_face / (v_grow * v_grow) + flare * v_face;
	float scene = texture(depth_tex, SCREEN_UV).r;
	vec4 sv = INV_PROJECTION_MATRIX * vec4(SCREEN_UV * 2.0 - 1.0, scene, 1.0);
	float scene_z = -sv.z / sv.w;
	float frag_z = -VERTEX.z;
	a *= clamp((scene_z - frag_z) / fade_m, 0.0, 1.0);
	a *= smoothstep(1.0, 3.0, v_dist) * exp(-v_dist * far_loss);
	ALBEDO = tint * a * strength * kit_night;
}
