// The welded diamond mesh of the median garden fence drawn as a see-through screen (P2-867; the plot fence shader's
// kind 3 in fence.gdshader is the same mesh for the plot edge pass and stays as it was). Flat quads, UV.x metres along,
// UV.y 0 at the foot to 1 at the top of `panel_h` metres, the vertex colour is the paint, both faces.
// Near, the wires are cut out sharp with an antialiased edge. Far (10 m and on, where the 5 cm diamond falls under
// two pixels), the wires would drop under a cut and the panel melt away, and a dither would show as a pattern
// (OWNER_EYE: no speckle or dither). So the panel keeps its covered share as true alpha: a pixel's alpha is the share of
// it the wires cover, never less than `cover_keep` once the diamond is under the pixel's footprint, the way a mip
// chain's alpha keeps a texture's coverage. That makes this material a blended one: its sun shadow is cut from the
// sharp wires alone.
shader_type spatial;
render_mode blend_mix, depth_draw_opaque, cull_disabled, diffuse_burley, specular_schlick_ggx;

uniform float panel_h = 1.0;
// the wire's half width in diamond units (0.06: 3 mm garden wire; the median's plastic coated mesh is thicker)
uniform float wire_w = 0.06;
// the share of a far panel's area the mesh keeps covering
uniform float cover_keep = 0.0;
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
	vec2 w = vec2(UV.x, UV.y * panel_h) / 0.05;
	vec2 d = vec2(w.x + w.y, w.x - w.y);
	vec2 fw = max(fwidth(d), vec2(1e-4));
	vec2 l = abs(fract(d) - 0.5);
	// a wire's share of the pixel: its half width against the distance to its centre line, spread over the footprint
	float wx = 1.0 - smoothstep(wire_w - fw.x, wire_w + fw.x, 0.5 - l.x);
	float wy = 1.0 - smoothstep(wire_w - fw.y, wire_w + fw.y, 0.5 - l.y);
	float wire = max(wx, wy);
	float edge = 1.0 - smoothstep(0.004, 0.012, min(UV.y, 1.0 - UV.y) * panel_h);
	float sharp = max(wire, edge);
	// the two wire sets of half width h cover 1 - (1 - 2h)^2 of a diamond
	float share = 1.0 - (1.0 - 2.0 * wire_w) * (1.0 - 2.0 * wire_w);
	float far = smoothstep(0.6, 1.5, max(fw.x, fw.y));
	float a = mix(sharp, max(share, cover_keep), far);
	a = max(a, edge);
	// the directional light's shadow pass (orthographic): the sharp wires alone cast, so the shade on the ground stays
	// a lattice
	if (PROJECTION_MATRIX[3][3] > 0.5) {
		if (sharp < 0.5) {
			discard;
		}
	} else if (a < 0.02) {
		discard;
	}
	vec3 paint = pow(COLOR.rgb, vec3(2.2));
	vec3 rust = pow(vec3(0.42, 0.24, 0.14), vec3(2.2));
	float foot = 1.0 - smoothstep(0.0, 0.3, UV.y * panel_h);
	vec3 col = paint * (0.85 + vn(vec2(UV.x * 4.0, UV.y * 9.0)) * 0.25);
	col = mix(col, rust, foot * smoothstep(0.45, 0.7, fb(wpos.xz * 2.0 + vec2(wpos.y * 3.0))) * 0.6);
	col = mix(col, col * 0.7 + vec3(0.05, 0.045, 0.035), foot * 0.5);
	ALBEDO = col * 0.55;
	ALPHA = clamp(a, 0.0, 1.0);
	ROUGHNESS = 0.7;
	METALLIC = 0.2;
}
