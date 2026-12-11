// A Blender-made prop's own baked material (P2-1004, prop_library.gd `own`): the albedo, roughness, normal and
// occlusion the bake wrote (tools/assets/blender_bake.mjs), with the wear state picked per instance: the MultiMesh
// custom data's red (0 new, 0.5 used, 1 old; prop_library.gd wear_custom) or, when the instance uniform `state` is 0
// or more, that state (a single mesh on the look-dev stage). No procedural detail: the wear is baked into the maps
// (OWNER_EYE.md "How assets are made"). Registered in game/data/materials.json `shaders` by its slot's library id.
// (P2-968) A repeated piece varies per instance without a new mesh: the kind's VARY (prop_library.gd _vary) turns on,
// per slot, a shift of the baked wear state, a plaster tint, a repainted patch, a grime level, a curtain colour, an
// open leaf and a household add-on (a cooler, an AC box: parts of the mesh in a model space box, collapsed to a point on
// the instances that do not carry it). One code per instance picks them (prop_library.gd vary_custom, by the piece's
// place): the custom data's green (tint + 5 patch + 15 grime), blue (curtain + 7 open + 14 add-on) and alpha (wear
// shift: 0 none, 1 a step older, 2 a step newer), or the instance uniform `code` on the look-dev stack. Each pick is a
// constant per instance, a choice between baked states and set tints, never noise over a surface: a slot without VARY
// draws exactly as before.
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
uniform bool vary_wear = false;
uniform float vary_tint : hint_range(0.0, 1.0) = 0.0;
// a repainted patch on the face (x0, x1, y0, y1 in the model's space; code patch 1 or 2)
uniform bool vary_patch = false;
uniform vec4 patch_a = vec4(0.0);
uniform vec4 patch_b = vec4(0.0);
// the grime levels' strength: the baked mottling's contrast and the damp at the floor line
uniform float vary_grime : hint_range(0.0, 1.0) = 0.0;
uniform bool vary_curtain = false;
// the curtains' authored colour (linear): the light texels of the slot over it take the instance's curtain colour
uniform vec3 curtain_ref = vec3(0.4);
// the leaf that opens, in the model's space: x0, x1, y0, y1 on the face, behind model z open_z (the bars stay)
uniform vec4 open_rect = vec4(0.0);
uniform float open_z = 0.0;
// the add-ons' boxes in the model's space (add-on pick 1 and 2: a, b; item pick 1 and 2: c, d; a zero box: none)
uniform vec3 addon_a_min = vec3(0.0);
uniform vec3 addon_a_max = vec3(0.0);
uniform vec3 addon_b_min = vec3(0.0);
uniform vec3 addon_b_max = vec3(0.0);
uniform vec3 addon_c_min = vec3(0.0);
uniform vec3 addon_c_max = vec3(0.0);
uniform vec3 addon_d_min = vec3(0.0);
uniform vec3 addon_d_max = vec3(0.0);
// the joinery's paint (its authored colour, linear): the slot takes the baked one or one of paint_1 to paint_3 per instance
uniform bool vary_paint = false;
uniform vec3 paint_ref = vec3(0.2);
// (P2-850) the three other paints (linear), a kind's own through its VARY "paints" (a bike's tank and panels); the
// defaults are the joinery's: a bottle green, a grey blue, a faded cream
uniform vec3 paint_1 = vec3(0.06, 0.13, 0.08);
uniform vec3 paint_2 = vec3(0.14, 0.19, 0.24);
uniform vec3 paint_3 = vec3(0.42, 0.37, 0.26);
// the bay's half width: the wear shift and the grime fade out over its last 0.4 m, so neighbours meet in the base state
uniform float bay_half = 1.5;
instance uniform vec4 code = vec4(-1.0);

varying flat int v_state;
varying flat int v_base;
varying flat vec4 v_code;
varying vec3 v_obj;

// the plaster tints a block's flats are repainted in (multipliers on the baked colour, linear): the cream as baked,
// a faded pink, a yellower wash, a whiter coat, an older darker coat
const vec3 TINTS[5] = vec3[](vec3(1.0), vec3(1.12, 0.93, 0.9), vec3(1.07, 1.0, 0.78), vec3(1.1, 1.12, 1.14), vec3(0.8, 0.79, 0.76));
// a fresh coat of distemper over a patch (linear), in the block's own range: cream, a pinker cream, a lemon cream, lime
// white, a greyer white
const vec3 FRESH[5] = vec3[](vec3(0.62, 0.55, 0.38), vec3(0.62, 0.5, 0.42), vec3(0.64, 0.58, 0.36), vec3(0.66, 0.64, 0.58), vec3(0.56, 0.55, 0.5));
// faded cotton curtains (linear): printed red, blue, cream, mustard, grey green, rose, off white
const vec3 CURTAINS[7] = vec3[](vec3(0.32, 0.11, 0.08), vec3(0.12, 0.17, 0.25), vec3(0.46, 0.4, 0.26), vec3(0.4, 0.26, 0.07),
	vec3(0.17, 0.21, 0.16), vec3(0.4, 0.2, 0.22), vec3(0.55, 0.52, 0.45));
const vec3 LUM = vec3(0.2126, 0.7152, 0.0722);

bool in_box(vec3 p, vec3 lo, vec3 hi) {
	return p.x > lo.x && p.x < hi.x && p.y > lo.y && p.y < hi.y && p.z > lo.z && p.z < hi.z;
}

bool in_rect(vec3 p, vec4 r) {
	return p.x > r.x && p.x < r.y && p.y > r.z && p.y < r.w;
}

void vertex() {
	vec4 c = code.x >= 0.0 ? code : INSTANCE_CUSTOM;
	int s = state >= 0 ? state : int(round(c.r * 2.0));
	v_base = clamp(s, 0, states - 1);
	int ca = int(round(c.a));
	if (vary_wear) {
		int sh = ca % 3;
		s += sh == 1 ? 1 : (sh == 2 ? -1 : 0);
	}
	v_state = clamp(s, 0, states - 1);
	// an add-on or item this instance does not carry: its triangles collapse to a point (no faces, no shadow)
	int addon = int(round(c.b)) / 14;
	int item = ca / 12;
	if (addon != 1 && in_box(VERTEX, addon_a_min, addon_a_max)) {
		VERTEX = addon_a_min;
	}
	if (addon != 2 && in_box(VERTEX, addon_b_min, addon_b_max)) {
		VERTEX = addon_b_min;
	}
	if (item != 1 && in_box(VERTEX, addon_c_min, addon_c_max)) {
		VERTEX = addon_c_min;
	}
	if (item != 2 && in_box(VERTEX, addon_d_min, addon_d_max)) {
		VERTEX = addon_d_min;
	}
	v_code = c;
	v_obj = VERTEX;
}

vec3 albedo_of(int st, vec2 uv) {
	return st == 2 ? texture(albedo_old, uv).rgb : (st == 1 ? texture(albedo_used, uv).rgb : texture(albedo_new, uv).rgb);
}

float rough_of(int st, vec2 uv) {
	return st == 2 ? texture(rough_old, uv).r : (st == 1 ? texture(rough_used, uv).r : texture(rough_new, uv).r);
}

// how far inside a patch rect (metres), its edge pushed in and out by the baked wear's own pattern (the old state's
// dirt over the new state's, a coarse mip): a brush line that follows the stains, soft over 8 cm, no noise
float patch_in(vec3 p, vec4 rc, vec2 uv) {
	float d = min(min(p.x - rc.x, rc.y - p.x), min(p.y - rc.z, rc.w - p.y));
	float m = dot(textureLod(albedo_old, uv, 3.0).rgb, LUM) / max(dot(textureLod(albedo_new, uv, 3.0).rgb, LUM), 0.02);
	return smoothstep(-0.04, 0.04, d + (clamp(m, 0.6, 1.1) - 0.88) * 1.4);
}

void fragment() {
	vec3 a = albedo_of(v_state, UV);
	float r = rough_of(v_state, UV);
	// towards the bay's ends the shifted wear and the grime fade to the base state: neighbours meet without a seam
	float edge = smoothstep(bay_half - 0.4, bay_half - 0.05, abs(v_obj.x));
	if (v_state != v_base) {
		a = mix(a, albedo_of(v_base, UV), edge);
		r = mix(r, rough_of(v_base, UV), edge);
	}
	int g = int(round(v_code.g));
	int bc = int(round(v_code.b));
	int ca = int(round(v_code.a));
	if (vary_tint > 0.0) {
		// the block's tint (one per mass: prop_library.gd vary_custom), never per bay
		a *= mix(vec3(1.0), TINTS[g % 5], vary_tint);
	}
	float patched = 0.0;
	if (vary_patch) {
		int p = (g / 5) % 3;
		if (p > 0) {
			patched = patch_in(v_obj, p == 1 ? patch_a : patch_b, UV);
			// a fresh coat over the baked wall: its colour, a little of the plaster's relief and stains through it
			float lum = dot(a, LUM);
			a = mix(a, FRESH[(g + 2) % 5] * mix(1.0, clamp(lum / 0.42, 0.5, 1.4), 0.55), patched);
		}
	}
	if (vary_grime > 0.0) {
		float k = float(g / 15) * 0.5 * vary_grime * (1.0 - patched) * (1.0 - edge);
		float lum = dot(a, LUM);
		// the baked damp and dirt drawn deeper (its own pattern, stronger), and the damp rising from the floor line
		a *= mix(1.0, clamp(lum / 0.42, 0.45, 1.4), 0.8 * k);
		a *= 1.0 - 0.25 * k * (1.0 - smoothstep(0.0, 1.0, v_obj.y));
	}
	if (vary_paint) {
		int pi = (ca / 3) % 4;
		if (pi > 0) {
			vec3 pc = pi == 1 ? paint_1 : (pi == 2 ? paint_2 : paint_3);
			a = min(a * pc / max(paint_ref, vec3(0.01)), vec3(0.8));
		}
	}
	if (vary_curtain) {
		// the curtains are the slot's light texels (the glass behind is dark): their cloth keeps its folds and wear
		float lum = dot(a, vec3(0.2126, 0.7152, 0.0722));
		vec3 c = CURTAINS[bc % 7];
		a = mix(a, a * c / max(curtain_ref, vec3(0.01)), smoothstep(0.16, 0.24, lum));
	}
	if ((bc / 7) % 2 == 1 && open_z < 0.0 && v_obj.z > open_z && in_rect(v_obj, open_rect)) {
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
