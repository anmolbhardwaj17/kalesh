// Scanned plants of the prop library (P2-155, game/data/materials.json `foliage_scan`): the CC0 trees and shrubs the
// intake took in (Poly Haven) keep their own photographed leaf and bark images (`albedo_tex`, from the model), cut out
// per pixel. `part` 0 bark, 1 leaves. Leaves pass a little light from behind, darken toward the inside of the crown
// (the mesh height and the distance from the stem), carry Delhi's dust (a little desaturated), and move in one wind
// with the city's trees (foliage.gdshader: the same wind_dir default); the foot never moves (the sway grows with the
// height in the mesh). Bark gets fissure grain and a dust band at the foot from the library noise. Far cards soften
// their cut so a crown does not shimmer into dots.
shader_type spatial;
render_mode blend_mix, depth_draw_opaque, cull_disabled, diffuse_burley, specular_schlick_ggx;

#include "res://render/materials/material_lib.gdshaderinc"
#include "res://render/shaders/wind.gdshaderinc"

uniform sampler2D albedo_tex : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform int part = 1;
uniform vec3 tint = vec3(1.0);
uniform vec2 wind_dir = vec2(0.82, 0.57);
uniform float wind = 1.0;
uniform float alpha_cut = 0.45;
// the height where the plant starts to sway (metres in the model)
uniform float sway_from = 0.4;

varying vec3 v_l;
varying vec3 v_w;

void vertex() {
	v_l = VERTEX;
	vec3 o = (MODEL_MATRIX * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
	float s = clamp((VERTEX.y - sway_from) / 2.0, 0.0, 1.0);
	// (P2-058) the city's one wind (render/shaders/wind.gdshaderinc): the gust and the day curve's strength
	float gust = wind_gust(o, TIME) * wind_now();
	float swing = sin(TIME * 0.9 + o.x * 0.3) * 0.6 + sin(TIME * 1.63 + o.z * 0.5) * 0.3;
	vec2 wd = normalize(wind_dir);
	mat3 inv = inverse(mat3(MODEL_MATRIX[0].xyz, MODEL_MATRIX[1].xyz, MODEL_MATRIX[2].xyz));
	vec3 wl = inv * vec3(wd.x, 0.0, wd.y);
	wl.y = 0.0;
	vec3 p = VERTEX + normalize(wl) * (0.25 + swing * 0.35) * gust * wind * s * s * 0.06;
	if (part == 1) {
		float f = sin(TIME * 5.3 + dot(VERTEX, vec3(7.1, 5.3, 6.7))) * sin(TIME * 2.1 + VERTEX.x * 9.0);
		p += NORMAL * f * 0.012 * wind * gust * s;
	}
	VERTEX = p;
	v_w = (MODEL_MATRIX * vec4(p, 1.0)).xyz;
}

void fragment() {
	if (!FRONT_FACING) {
		NORMAL = -NORMAL;
	}
	float dist = length(VERTEX);
	vec4 t = texture(albedo_tex, UV);
	vec3 col = t.rgb * tint;
	float rough = 0.8;
	float spec = 0.3;
	if (part == 1) {
		// far: soften the cut (alpha to coverage would cost more); near: the leaf's own edge
		float cut = mix(alpha_cut, alpha_cut * 0.6, smoothstep(12.0, 40.0, dist));
		if (t.a < cut) {
			discard;
		}
		// dusty Delhi leaves, darker inside the crown (toward the stem and the lower half)
		float inside = clamp(1.0 - length(v_l.xz) / 0.9, 0.0, 1.0) * 0.35 + (1.0 - smoothstep(0.6, 2.0, v_l.y)) * 0.2;
		col = mix(col, vec3(lib_luma(col)), 0.16) * (1.0 - inside) * 0.92;
		col = mix(col, col * 0.85 + LIB_DUST * 0.15, smoothstep(0.55, 0.8, lib_fbm(v_w.xz * 3.0 + v_w.y)) * 0.4);
		// (P2-155 round 2) a few leaves dried yellow and brown, in patches a leaf or two across, and the road's dust
		// greying the low leaves (a median shrub by the traffic is pale with it)
		float dry = smoothstep(0.66, 0.74, lib_fbm(v_w.xz * 9.0 + v_w.y * 7.0 + 31.0));
		col = mix(col, vec3(lib_luma(col)) * vec3(1.3, 1.05, 0.5), dry * 0.35);
		float low = 1.0 - smoothstep(0.3, 2.5, v_l.y);
		col = mix(col, LIB_DUST * 1.9, low * 0.12 * (0.5 + 0.5 * lib_fbm(v_w.xz * 2.0 + 5.0)));
		BACKLIGHT = col * 0.35;
		rough = 0.7;
		spec = 0.3;
	} else {
		// bark: grain from the library noise along the stem, a dust band at the foot
		float g = lib_fbm(vec2(atan(v_l.x, v_l.z) * 3.0, v_l.y * 9.0));
		col *= 0.85 + g * 0.3;
		col = mix(col, col * 0.7 + LIB_DUST * 0.35, 1.0 - smoothstep(0.05, 0.4, v_l.y));
		rough = 0.95;
		spec = 0.2;
	}
	ALBEDO = lib_night(col);
	ROUGHNESS = rough;
	SPECULAR = spec;
}
