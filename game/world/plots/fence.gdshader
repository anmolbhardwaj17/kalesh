// See-through fence panels of the plot edge pass (P2-038), drawn on flat quads (UV.x metres along, UV.y 0 at the
// bottom to 1 at the top; the vertex colour is the paint), both faces, cut out per pixel (alpha scissor, so they cast
// real shadows):
//   kind 0  iron bars: grille tops of compound walls, railings, gate leaves (vertical bars every 12 cm, two rails,
//           spear tips at the top), painted and rusting;
//   kind 1  green shade net of a construction site: a loose weave that lets light through, sagging, torn here and there;
//   kind 2  corrugated sheet hoarding: solid, ribbed, painted, rust streaks from the foot and the bolts.
shader_type spatial;
render_mode blend_mix, depth_draw_opaque, cull_disabled, diffuse_burley, specular_schlick_ggx;

uniform int kind = 0;
uniform sampler2D noise_tex : filter_linear_mipmap, repeat_enable;

varying vec3 wpos;

void vertex() {
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

float vn(vec2 p) {
	return texture(noise_tex, p * (1.0 / 64.0)).a;
}

float fb(vec2 p) {
	return texture(noise_tex, p * (1.0 / 64.0)).r;
}

void fragment() {
	vec3 paint = pow(COLOR.rgb, vec3(2.2));
	vec3 rust = pow(vec3(0.42, 0.24, 0.14), vec3(2.2));
	vec3 col = paint;
	float rough = 0.6;
	float metal = 0.0;
	if (kind == 0) {
		// metres along and up (the panel's height from its UV derivatives would cost more than it gives)
		float u = UV.x;
		float hpx = max(fwidth(u), 1e-4);
		float bar = 1.0 - smoothstep(0.012, 0.012 + hpx, abs(fract(u / 0.12) - 0.5) * 0.12);
		float rails = 1.0 - smoothstep(0.02, 0.05, min(abs(UV.y - 0.08), abs(UV.y - 0.86)));
		// spear tips: a bar narrows to a point over the last tenth
		float tip = smoothstep(0.9, 1.0, UV.y);
		bar *= 1.0 - smoothstep(0.012 * (1.0 - tip), 0.012 * (1.0 - tip) + hpx, abs(fract(u / 0.12) - 0.5) * 0.12) * tip;
		// far away the bars melt into a see-through haze instead of shimmering
		float far = smoothstep(0.03, 0.08, hpx);
		float a = max(max(bar, rails * step(UV.y, 0.95)), far * 0.42);
		if (a < 0.5) {
			discard;
		}
		col = mix(paint, rust, smoothstep(0.55, 0.75, fb(wpos.xz * 3.0 + vec2(0.0, wpos.y * 4.0))) * 0.7);
		rough = 0.55;
		metal = 0.3;
	} else if (kind == 1) {
		vec2 w = vec2(UV.x * 40.0, UV.y * 2.4 * 40.0);
		float weave = step(0.35, fract(w.x)) * step(0.35, fract(w.y));
		float holes = smoothstep(0.82, 0.86, fb(vec2(UV.x * 0.8, UV.y * 2.0) + 3.0));
		float far = smoothstep(0.02, 0.05, fwidth(UV.x));
		float a = mix(1.0 - weave * 0.75, 0.62, far) * (1.0 - holes);
		if (a < 0.5 || UV.y > 0.97 - vn(vec2(UV.x * 0.7, 1.0)) * 0.05) {
			discard;
		}
		col = paint * (0.75 + vn(vec2(UV.x * 3.0, UV.y * 6.0)) * 0.4);
		rough = 0.95;
	} else {
		float rib = sin(UV.x * 6.2832 / 0.076);
		col = paint * (0.86 + rib * 0.08);
		float streak = smoothstep(0.55, 0.9, vn(vec2(UV.x * 6.0, 1.0))) * (1.0 - UV.y) + smoothstep(0.62, 0.8, fb(vec2(UV.x * 1.4, UV.y * 3.0)));
		col = mix(col, rust, clamp(streak, 0.0, 1.0) * 0.6);
		col = mix(col, col * 0.6, smoothstep(0.25, 0.0, UV.y));
		rough = 0.7;
		metal = 0.25;
	}
	ALBEDO = col * 0.55;
	ROUGHNESS = rough;
	METALLIC = metal;
}
