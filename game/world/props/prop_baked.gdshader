// A Blender-made prop's own baked material (P2-1004, prop_library.gd `own`): the albedo, roughness, normal and
// occlusion the bake wrote (tools/assets/blender_bake.mjs), with the wear state picked per instance: the MultiMesh
// custom data's red (0 new, 0.5 used, 1 old; prop_library.gd wear_custom) or, when the instance uniform `state` is 0
// or more, that state (a single mesh on the look-dev stage). No procedural detail: the wear is baked into the maps
// (OWNER_EYE.md "How assets are made"). Registered in game/data/materials.json `shaders` by its slot's library id.
shader_type spatial;
render_mode blend_mix, depth_draw_opaque, cull_back, diffuse_burley, specular_schlick_ggx;

uniform sampler2D albedo_new : source_color, filter_linear_mipmap_anisotropic, repeat_disable;
uniform sampler2D albedo_used : source_color, filter_linear_mipmap_anisotropic, repeat_disable;
uniform sampler2D albedo_old : source_color, filter_linear_mipmap_anisotropic, repeat_disable;
uniform sampler2D rough_new : hint_roughness_r, filter_linear_mipmap_anisotropic, repeat_disable;
uniform sampler2D rough_used : hint_roughness_r, filter_linear_mipmap_anisotropic, repeat_disable;
uniform sampler2D rough_old : hint_roughness_r, filter_linear_mipmap_anisotropic, repeat_disable;
uniform sampler2D normal_tex : hint_normal, filter_linear_mipmap_anisotropic, repeat_disable;
uniform sampler2D ao_tex : hint_default_white, filter_linear_mipmap_anisotropic, repeat_disable;
// the model's own roughness factor (used when the bake has no roughness maps)
uniform float rough_base : hint_range(0.0, 1.0) = 0.8;
uniform float metal : hint_range(0.0, 1.0) = 0.0;
uniform bool has_rough = false;
uniform bool has_normal = false;
uniform bool has_ao = false;
// how many wear states the maps hold (1: only the model's own albedo, in albedo_new)
uniform int states : hint_range(1, 3) = 1;
instance uniform int state = -1;

varying flat int v_state;

void vertex() {
	int s = state >= 0 ? state : int(round(INSTANCE_CUSTOM.r * 2.0));
	v_state = clamp(s, 0, states - 1);
}

void fragment() {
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
	ALBEDO = a;
	ROUGHNESS = has_rough ? r : rough_base;
	METALLIC = metal;
	SPECULAR = 0.5;
	if (has_normal) {
		NORMAL_MAP = texture(normal_tex, UV).rgb;
	}
	if (has_ao) {
		AO = texture(ao_tex, UV).r;
		AO_LIGHT_AFFECT = 0.0;
	}
}
