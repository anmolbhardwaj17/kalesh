// The corona round a lit street lamp head (P2-075, game/render/street_lamps.gd; the GTA V and WD2 night sparkle): a
// camera-facing quad per head in a MultiMesh, drawn additive, a soft core, a faint skirt and a slight horizontal streak,
// in the head's own colour (the instance COLOR, linear; black for a dead lamp). Near, it is size_m across; far, it keeps
// about min_rad of the view (roughly constant on screen), so a far street still reads as a line of points. Depth tested
// against occluders and faded where it meets a surface, and close to the camera.
shader_type spatial;
render_mode blend_add, depth_draw_never, cull_disabled, unshaded, shadows_disabled, fog_disabled;

uniform sampler2D depth_tex : hint_depth_texture, filter_nearest;
uniform float strength = 0.0;
// quad size in metres near, and the smallest angular size (radians) far away
uniform float size_m = 0.9;
uniform float min_rad = 0.02;
// metres of depth over which the halo fades where it meets a surface
uniform float fade_m = 1.2;
// a little atmospheric loss far away (the scene fog is off for additive quads)
uniform float far_loss = 0.0016;

varying float v_dist;
// how far the quad has grown past size_m to keep its angular size (1 near)
varying float v_grow;

void vertex() {
	vec3 cam = INV_VIEW_MATRIX[3].xyz;
	vec3 centre = (MODEL_MATRIX * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
	vec3 to_cam = cam - centre;
	float d = length(to_cam);
	// pulled toward the camera so the quad sits in front of the housing it glows round (further when far: the depth
	// fade against the housing itself dimmed far coronas to nothing, P2-075 round 2)
	centre += to_cam / max(d, 0.001) * min(0.45 + d * 0.008, d * 0.5);
	v_dist = d;
	float s = max(size_m, d * min_rad);
	v_grow = s / size_m;
	MODELVIEW_MATRIX = VIEW_MATRIX * mat4(INV_VIEW_MATRIX[0] * s, INV_VIEW_MATRIX[1] * s, INV_VIEW_MATRIX[2], vec4(centre, 1.0));
}

void fragment() {
	vec2 p = (UV - vec2(0.5)) * 2.0;
	float r = length(p);
	float core = exp(-r * r * 22.0);
	float skirt = pow(clamp(1.0 - r, 0.0, 1.0), 2.2);
	float streak = exp(-p.y * p.y * 260.0) * exp(-abs(p.x) * 2.6) * 0.3;
	// far away the quad is larger than the glow: only the core and streak keep their size on screen, the skirt fades
	// (round 2: grown skirts read as soft blobs on facades)
	float a = core * 0.8 + skirt * 0.16 / (v_grow * v_grow) + streak;
	// depth fade against the scene behind
	float scene = texture(depth_tex, SCREEN_UV).r;
	vec4 sv = INV_PROJECTION_MATRIX * vec4(SCREEN_UV * 2.0 - 1.0, scene, 1.0);
	float scene_z = -sv.z / sv.w;
	float frag_z = -VERTEX.z;
	a *= clamp((scene_z - frag_z) / fade_m, 0.0, 1.0);
	// far heads keep a bright point (a line of lamps down a long road at 200 m and more)
	a *= smoothstep(2.0, 6.0, v_dist) * exp(-v_dist * far_loss) * (1.0 + 0.8 * smoothstep(60.0, 220.0, v_dist));
	ALBEDO = COLOR.rgb * a * strength;
}
