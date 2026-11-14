// The lens of a street lamp head (P2-075, game/render/street_lamps.gd): a dull housing grey by day, at night an emitter
// in the head's own colour (the MultiMesh instance COLOR, linear) bright enough to bloom.
shader_type spatial;
render_mode cull_disabled;

uniform vec3 body : source_color = vec3(0.3, 0.29, 0.27);
uniform float energy = 0.0;

void fragment() {
	float on = clamp(energy, 0.0, 1.0);
	ALBEDO = mix(body, COLOR.rgb, on);
	ROUGHNESS = 0.45;
	EMISSION = COLOR.rgb * energy;
}
