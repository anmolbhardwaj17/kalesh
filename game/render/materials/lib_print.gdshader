// The material library's printed face (P2-155, game/data/materials.json `print_sign`): a sign board's sheeting or a
// stencilled plate whose picture is an image (the lettering and the graphics, `print_tex`, from the prop's model) and
// whose age is the library's: the print fades and greys toward the sun (`fade`), dust settles on its lower half and
// in a band along the top edge, a few scratches and chips show the metal under it (tone2), and rain runs down from the
// top. Retroreflective sheeting (`sheen`) gives a soft brighter glint at a grazing view. The vertex colour multiplies
// the print (white: as printed). Same layers as lib_surface: detail, a bumped normal (the sheet's grain and the chips),
// roughness from the wear, the night tint (kit_night). Static props only (the patterns sit in world metres).
shader_type spatial;
render_mode blend_mix, depth_draw_opaque, cull_back, diffuse_burley, specular_schlick_ggx;

#include "res://render/materials/material_lib.gdshaderinc"

uniform sampler2D print_tex : source_color, filter_linear_mipmap_anisotropic, repeat_disable;
// the bare metal under the sheet where it is chipped (linear)
uniform vec3 tone2 = vec3(0.2, 0.2, 0.19);
uniform float rough = 0.55;
uniform float wear = 0.5;
// 0 as printed, 1 sun-bleached
uniform float fade = 0.3;
uniform float sheen = 0.0;
uniform float detail = 1.0;

varying vec3 v_w;
varying vec3 v_n;
varying vec3 v_l;
varying vec3 v_nl;
varying flat float v_seed;

void vertex() {
	v_w = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	v_n = normalize((MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz);
	v_l = VERTEX;
	v_nl = NORMAL;
	v_seed = lib_seed(MODEL_MATRIX[3].xyz);
}

void fragment() {
	vec3 n = normalize(v_n);
	vec2 p = lib_frame(v_w, n, v_l, v_nl, v_seed);
	float dist = length(VERTEX);
	float near = 1.0 - smoothstep(22.0, 55.0, dist);
	float close = 1.0 - smoothstep(6.0, 18.0, dist);
	vec3 col = texture(print_tex, UV).rgb * pow(COLOR.rgb, vec3(2.2));
	float r = rough;
	float h = 0.0;
	if (detail > 0.5) {
		float big = lib_fbm(p * 0.6);
		float mid = lib_fbm(p * 2.3 + 7.0);
		float grain = lib_vn(p * 40.0);
		// sun fading: the print loses saturation and lifts toward a chalky grey, unevenly
		float f = clamp(fade * (0.7 + big * 0.6), 0.0, 1.0);
		float l = lib_luma(col);
		col = mix(col, vec3(l) * 1.05 + 0.03, f * 0.55);
		// dust: heavier toward the bottom of the face (UV.y 1 is the bottom) and in blotches
		float dust = smoothstep(0.35, 1.0, UV.y) * 0.5 + smoothstep(0.55, 0.8, mid) * 0.35;
		col = mix(col, col * 0.75 + LIB_DUST * 0.45, dust * wear * 0.6);
		// rain runs from the top edge
		float run = lib_streak(p) * wear * near;
		col *= 1.0 - run * 0.18;
		// scratches and chips down to the metal
		float chip = smoothstep(0.74 - wear * 0.1, 0.8 - wear * 0.1, lib_fbm(p * 5.0 + 71.0)) * smoothstep(0.3, 0.6, lib_vn(p * 13.0)) * near;
		float scratch = (1.0 - smoothstep(0.0, 0.02, abs(lib_fbm(vec2(p.x * 1.7 + p.y * 0.5, p.y * 11.0)) - 0.5))) * close * wear;
		col = mix(col, tone2 * (0.8 + grain * 0.4), chip * 0.9);
		col = mix(col, col * 1.2 + 0.02, scratch * 0.4);
		col *= 0.96 + (grain - 0.5) * 0.06 * near;
		r = clamp(r + dust * 0.2 + chip * 0.3, 0.05, 1.0);
		h = -chip * 0.0006 + (grain - 0.5) * 0.0003 * near;
		// edge wear where the face turns (the folded rim of the sheet)
		col = mix(col, tone2 * 1.1, lib_edge(n, dist) * wear * 0.6);
	}
	ALBEDO = lib_night(col);
	ROUGHNESS = r;
	METALLIC = 0.0;
	// retroreflective sheeting: a soft lift where the view grazes the face
	float graze = 1.0 - clamp(dot(normalize(NORMAL), normalize(VIEW)), 0.0, 1.0);
	SPECULAR = 0.35 + sheen * 0.3 * graze;
	NORMAL = lib_bump(NORMAL, VERTEX, h * (1.0 - smoothstep(18.0, 45.0, dist)));
}
