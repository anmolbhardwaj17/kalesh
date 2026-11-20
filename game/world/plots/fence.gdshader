// See-through fence panels of the plot edge pass (P2-038), drawn on flat quads (UV.x metres along, UV.y 0 at the
// bottom to 1 at the top; the vertex colour is the paint), both faces, cut out per pixel (alpha scissor, so they cast
// real shadows):
//   kind 0  iron bars: grille tops of compound walls, railings, gate leaves (vertical bars every 12 cm, two rails,
//           spear tips at the top), painted and rusting;
//   kind 1  green shade net of a construction site: a loose weave that lets light through, sagging, torn here and there;
//   kind 2  corrugated sheet hoarding: solid, ribbed, painted, rust streaks from the foot and the bolts;
//   kind 3  welded diamond mesh of a garden fence (P2-155, the Chandni Chowk median bed): 3 mm wires on a 5 cm
//           diamond, `panel_h` metres tall (UV.y 0 to 1), a bent top edge, dust and rust at the foot.
shader_type spatial;
render_mode blend_mix, depth_draw_opaque, cull_disabled, diffuse_burley, specular_schlick_ggx;

uniform int kind = 0;
// kind 3: the panel's height in metres (UV.y is 0 to 1 over it)
uniform float panel_h = 1.0;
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
		// spear tips over the last tenth (P2-298, the critic: "plain square bar tops"): the bar swells to an arrowhead
		// twice its width a third of the way up the tip, then narrows to a point
		float t = clamp((UV.y - 0.9) / 0.1, 0.0, 1.0);
		float hw = 0.012 * (t < 0.3 ? mix(1.0, 2.0, smoothstep(0.0, 0.3, t)) : 2.0 * (1.0 - (t - 0.3) / 0.7));
		float off = abs(fract(u / 0.12) - 0.5) * 0.12;
		bar = UV.y > 0.9 ? 1.0 - smoothstep(hw, hw + hpx, off) : bar;
		// far away the bars melt into a see-through haze instead of shimmering
		float far = smoothstep(0.03, 0.08, hpx);
		float a = max(max(bar, rails * step(UV.y, 0.95)), far * 0.42);
		if (a < 0.5) {
			discard;
		}
		// (P2-298 round 2) the lower 40 percent of the panel (its bottom rail and the bars' feet) casts no sun shadow:
		// on the coping a hand under them the renderer's soft shadow filter drew their shade as a halftone dither at
		// 1.6 m (0.14 still left a faint band from the bars over the rail). The shadow pass is the directional light's
		// orthographic one; the coping's own dark line under the bars grounds them instead (plot_dress_kit.gd
		// plinth_railing). The upper bars still cast their stripes on the ground beyond.
		if (PROJECTION_MATRIX[3][3] > 0.5 && UV.y < 0.4) {
			discard;
		}
		col = mix(paint, rust, smoothstep(0.55, 0.75, fb(wpos.xz * 3.0 + vec2(0.0, wpos.y * 4.0))) * 0.7);
		// each bar its own coat (painted at different times, touched up), and the paint's pitting over the iron
		float bid = floor(u / 0.12);
		col *= 0.9 + 0.2 * fract(sin(bid * 91.7) * 4375.85);
		col *= 1.0 - smoothstep(0.62, 0.8, vn(vec2(u * 140.0, UV.y * 260.0))) * 0.25 * (1.0 - far);
		// rust where water sits: at the bars' feet in the coping and at the bottom rail, and runs down from the tips
		float wet = (1.0 - smoothstep(0.0, 0.1, UV.y)) + (1.0 - smoothstep(0.02, 0.06, abs(UV.y - 0.08))) * 0.6;
		float runs = smoothstep(0.6, 0.75, vn(vec2(u * 17.0, 2.0))) * smoothstep(0.7, 0.95, UV.y);
		// (round 2, the critic: "the bar rust is only a tint") scaly rust: blistered flakes, dark pits and bright orange
		// fresh rust where the flakes came off
		float scale_ = vn(vec2(u * 90.0, UV.y * 120.0) + bid * 3.0);
		vec3 rusty = rust * (0.7 + 0.6 * vn(wpos.xz * 9.0 + wpos.y * 7.0)) * (0.75 + 0.5 * scale_);
		rusty = mix(rusty, pow(vec3(0.62, 0.32, 0.14), vec3(2.2)), smoothstep(0.7, 0.85, scale_) * 0.6);
		rusty *= 1.0 - smoothstep(0.15, 0.05, scale_) * 0.5;
		col = mix(col, rusty, clamp(wet * smoothstep(0.25, 0.55, fb(wpos.xz * 5.0 + wpos.y)) + runs * 0.6, 0.0, 0.9));
		// the paint faded and dusty where the sun and the road reach it
		col = mix(col, col * 1.25 + vec3(0.02, 0.018, 0.012), smoothstep(0.45, 0.8, fb(vec2(u * 0.4, UV.y * 2.0) + 9.0)) * 0.35);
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
	} else if (kind == 3) {
		// a diamond of wires 5 cm on the diagonal, each wire 3 mm, filtered by the pixel's footprint so far panels turn
		// into an even see-through mesh instead of a moire
		vec2 w = vec2(UV.x, UV.y * panel_h) / 0.05;
		vec2 d = vec2(w.x + w.y, w.x - w.y);
		vec2 fw = max(fwidth(d), vec2(1e-4));
		vec2 l = abs(fract(d) - 0.5);
		float wire = max(1.0 - smoothstep(0.06 - fw.x, 0.06 + fw.x, 0.5 - l.x), 1.0 - smoothstep(0.06 - fw.y, 0.06 + fw.y, 0.5 - l.y));
		float far = smoothstep(0.15, 0.45, max(fw.x, fw.y));
		// the edge wires along the top and the foot
		float edge = 1.0 - smoothstep(0.004, 0.012, min(UV.y, 1.0 - UV.y) * panel_h);
		float a = max(max(wire, edge), far * 0.38);
		if (a < 0.5) {
			discard;
		}
		float foot = 1.0 - smoothstep(0.0, 0.3, UV.y * panel_h);
		col = paint * (0.85 + vn(vec2(UV.x * 4.0, UV.y * 9.0)) * 0.25);
		col = mix(col, rust, foot * smoothstep(0.45, 0.7, fb(wpos.xz * 2.0 + vec2(wpos.y * 3.0))) * 0.6);
		col = mix(col, col * 0.7 + vec3(0.05, 0.045, 0.035), foot * 0.5);
		rough = 0.7;
		metal = 0.2;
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
