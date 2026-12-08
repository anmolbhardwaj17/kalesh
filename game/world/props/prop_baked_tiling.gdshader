// A tiling slot of a Blender-made prop (P2-1056; the bake side is P2-1055, tools/assets/blender_bake.mjs TILING): a big
// face (a shelter's roof and platform) draws a scanned library surface set (game/assets/surfaces/<set>/, CC0) by its tile
// UV (UV2, box projected in metres over the set's tile) times the bake's own occlusion and normal on the atlas (UV). The
// atlas also holds the slot's paint and baked wear at a low density (TILE_DENSITY of the ppm): its wear state's albedo
// over the set's mean scales the set's grain, so the paint, the dust and the stains of the bake stay and the set brings
// the near detail. No procedural detail (OWNER_EYE.md "How assets are made"). prop_library.gd tiling_material makes it
// from the glb material's extras kalesh_tiling; registered in game/data/materials.json `shaders` by the slot's library id.
shader_type spatial;
render_mode blend_mix, depth_draw_opaque, cull_back, diffuse_burley, specular_schlick_ggx;

// the bake's atlas (UV): the wear states' albedo and roughness, the normal and occlusion
uniform sampler2D albedo_new : source_color, filter_linear_mipmap_anisotropic, repeat_disable;
uniform sampler2D albedo_used : source_color, filter_linear_mipmap_anisotropic, repeat_disable;
uniform sampler2D albedo_old : source_color, filter_linear_mipmap_anisotropic, repeat_disable;
uniform sampler2D rough_new : hint_roughness_r, filter_linear_mipmap_anisotropic, repeat_disable;
uniform sampler2D rough_used : hint_roughness_r, filter_linear_mipmap_anisotropic, repeat_disable;
uniform sampler2D rough_old : hint_roughness_r, filter_linear_mipmap_anisotropic, repeat_disable;
uniform sampler2D normal_tex : hint_normal, filter_linear_mipmap_anisotropic, repeat_disable;
uniform sampler2D ao_tex : hint_default_white, filter_linear_mipmap_anisotropic, repeat_disable;
uniform bool has_atlas = false;
uniform bool has_rough = false;
uniform bool has_normal = false;
uniform bool has_ao = false;
uniform int states : hint_range(1, 3) = 1;
// the surface set (UV2, repeating): albedo (sRGB), normal (OpenGL, +Y green up), orm (occlusion, roughness, metal)
uniform sampler2D set_albedo : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D set_normal : hint_normal, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D set_orm : hint_default_white, filter_linear_mipmap_anisotropic, repeat_enable;
// the set's mean albedo (linear): the atlas colour over it scales the grain (the slot's paint and wear stay)
uniform vec3 set_mean = vec3(0.18);
// how much of the set's relief goes on top of the baked normal
uniform float set_relief : hint_range(0.0, 2.0) = 1.0;
instance uniform int state = -1;

varying flat int v_state;

void vertex() {
	int s = state >= 0 ? state : int(round(INSTANCE_CUSTOM.r * 2.0));
	v_state = clamp(s, 0, states - 1);
}

// a tangent space normal map sample (OpenGL, Godot's convention) unpacked to xyz
vec3 unpack_nm(vec3 c) {
	vec2 xy = c.xy * 2.0 - 1.0;
	return vec3(xy, sqrt(max(0.0, 1.0 - dot(xy, xy))));
}

void fragment() {
	vec3 sa = texture(set_albedo, UV2).rgb;
	vec3 orm = texture(set_orm, UV2).rgb;
	vec3 tone = vec3(1.0);
	float wr = orm.g;
	if (has_atlas) {
		vec3 a;
		float r;
		if (v_state == 2) {
			a = texture(albedo_old, UV).rgb;
			r = texture(rough_old, UV).r;
		} else if (v_state == 1) {
			a = texture(albedo_used, UV).rgb;
			r = texture(rough_used, UV).r;
		} else {
			a = texture(albedo_new, UV).rgb;
			r = texture(rough_new, UV).r;
		}
		tone = a / max(set_mean, vec3(0.02));
		if (has_rough) {
			wr = mix(orm.g, r, 0.5);
		}
	}
	ALBEDO = clamp(sa * tone, vec3(0.0), vec3(1.0));
	ROUGHNESS = clamp(wr, 0.04, 1.0);
	METALLIC = orm.b;
	SPECULAR = 0.5;

	// the baked normal on the atlas's tangent frame (as Godot applies NORMAL_MAP), then the set's relief on the tile
	// UV's own frame from the screen derivatives (UV2 has no mesh tangents)
	vec3 n = NORMAL;
	if (has_normal) {
		vec3 b = unpack_nm(texture(normal_tex, UV).rgb);
		n = normalize(TANGENT * b.x + BINORMAL * b.y + NORMAL * b.z);
	}
	vec3 dp1 = dFdx(VERTEX);
	vec3 dp2 = dFdy(VERTEX);
	vec2 du1 = dFdx(UV2);
	vec2 du2 = dFdy(UV2);
	vec3 p2 = cross(dp2, n);
	vec3 p1 = cross(n, dp1);
	vec3 t = p2 * du1.x + p1 * du2.x;
	// +Y green up is toward smaller v (image rows run down)
	vec3 bt = -(p2 * du1.y + p1 * du2.y);
	float len2 = max(dot(t, t), dot(bt, bt));
	if (len2 > 1e-20) {
		float k = inversesqrt(len2);
		vec3 d = unpack_nm(texture(set_normal, UV2).rgb);
		n = normalize(n * d.z + (t * k * d.x + bt * k * d.y) * set_relief);
	}
	NORMAL = n;
	AO = orm.r * (has_ao ? texture(ao_tex, UV).r : 1.0);
	AO_LIGHT_AFFECT = 0.0;
}
