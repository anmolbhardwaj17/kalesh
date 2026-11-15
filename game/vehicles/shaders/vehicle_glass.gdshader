// Vehicle glass (P2-054): dark tinted, see-through to the interior, a reflective rim at grazing angles. A coloured
// lens (a red tail lamp cover modelled as glass) keeps its colour. Never takes grime (STYLE_BIBLE.md "Vehicles").
shader_type spatial;
render_mode blend_mix, cull_disabled, depth_draw_opaque;

uniform vec4 tint : source_color = vec4(0.05, 0.065, 0.08, 0.6);
global uniform float kit_night;

void fragment() {
	vec3 c = pow(COLOR.rgb, vec3(2.2));
	float mx = max(c.r, max(c.g, c.b));
	float sat = mx > 0.001 ? (mx - min(c.r, min(c.g, c.b))) / mx : 0.0;
	float f = pow(1.0 - clamp(abs(dot(NORMAL, VIEW)), 0.0, 1.0), 3.0);
	ALBEDO = mix(tint.rgb, c * 0.75, sat);
	ALPHA = clamp(mix(tint.a, 0.95, f) + sat * 0.2, 0.0, 1.0);
	ROUGHNESS = 0.04;
	METALLIC = 0.15;
	SPECULAR = 0.9;
	EMISSION = sat > 0.5 && c.r > c.g * 2.0 ? c * 0.8 * kit_night : vec3(0.0);
}
