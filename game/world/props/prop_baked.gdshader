// A Blender-made prop's own baked material (P2-1004, prop_library.gd `own`): the albedo, roughness, normal and
// occlusion the bake wrote (tools/assets/blender_bake.mjs), with the wear state picked per instance: the MultiMesh
// custom data's red (0 new, 0.5 used, 1 old; prop_library.gd wear_custom) or, when the instance uniform `state` is 0
// or more, that state (a single mesh on the look-dev stage). No procedural detail: the wear is baked into the maps
// (OWNER_EYE.md "How assets are made"). Registered in game/data/materials.json `shaders` by its slot's library id.
// (P2-968) A repeated piece varies per instance without a new mesh: the kind's VARY (prop_library.gd own_material) turns
// on, per slot, a small plaster tint, a shift of the baked wear state, a curtain colour and an open leaf, all picked by
// one seed per instance (the custom data's green, prop_library.gd vary_custom, or the instance uniform `seed` on the
// look-dev stage). Each is a constant per instance (a pick between baked states and fixed tints, never noise over the
// surface): a slot without VARY draws exactly as before.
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
// (P2-968) per instance variation (all off by default)
uniform float vary_tint : hint_range(0.0, 1.0) = 0.0;
uniform bool vary_wear = false;
uniform bool vary_curtain = false;
// the curtains' authored colour (linear): the light texels of the slot over it take the instance's curtain colour
uniform vec3 curtain_ref = vec3(0.4);
// the leaf that opens, in the model's space: x0, x1, y0, y1 on the face, behind model z open_z (the bars stay)
uniform vec4 open_rect = vec4(0.0);
uniform float open_z = 0.0;
uniform float open_share : hint_range(0.0, 1.0) = 0.0;
instance uniform float seed = -1.0;

varying flat int v_state;
varying flat float v_seed;
varying vec3 v_obj;

// one of n independent picks of a seed in 0..1 (a constant per instance)
float pick(float sd, float n) {
	return fract(sin((sd + n * 0.3183) * 91.7) * 43758.5453);
}

// the plaster tints a block's flats are repainted in (multipliers on the baked colour, linear): the cream as baked,
// a faded pink, a yellower wash, a whiter coat, an older darker coat
const vec3 TINTS[5] = vec3[](vec3(1.0), vec3(1.08, 0.95, 0.93), vec3(1.05, 1.0, 0.84), vec3(1.06, 1.07, 1.08), vec3(0.88, 0.87, 0.85));
// faded cotton curtains (linear): printed red, blue, cream, mustard, grey green, rose, off white
const vec3 CURTAINS[7] = vec3[](vec3(0.32, 0.11, 0.08), vec3(0.12, 0.17, 0.25), vec3(0.46, 0.4, 0.26), vec3(0.4, 0.26, 0.07),
	vec3(0.17, 0.21, 0.16), vec3(0.4, 0.2, 0.22), vec3(0.55, 0.52, 0.45));

void vertex() {
	int s = state >= 0 ? state : int(round(INSTANCE_CUSTOM.r * 2.0));
	v_seed = seed >= 0.0 ? seed : INSTANCE_CUSTOM.g;
	if (vary_wear) {
		float w = pick(v_seed, 1.0);
		s += w < 0.3 ? -1 : (w > 0.72 ? 1 : 0);
	}
	v_state = clamp(s, 0, states - 1);
	v_obj = VERTEX;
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
	if (vary_tint > 0.0) {
		a *= mix(vec3(1.0), TINTS[int(pick(v_seed, 2.0) * 5.0) % 5], vary_tint);
	}
	if (vary_curtain) {
		// the curtains are the slot's light texels (the glass behind is dark): their cloth keeps its folds and wear
		float lum = dot(a, vec3(0.2126, 0.7152, 0.0722));
		vec3 c = CURTAINS[int(pick(v_seed, 3.0) * 7.0) % 7];
		a = mix(a, a * c / max(curtain_ref, vec3(0.01)), smoothstep(0.16, 0.24, lum));
	}
	if (open_share > 0.0 && pick(v_seed, 4.0) < open_share && v_obj.z > open_z
			&& v_obj.x > open_rect.x && v_obj.x < open_rect.y && v_obj.y > open_rect.z && v_obj.y < open_rect.w) {
		// the leaf swung in: the room behind it, a dim warm interior
		a = vec3(0.05, 0.042, 0.034);
		r = 0.9;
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
