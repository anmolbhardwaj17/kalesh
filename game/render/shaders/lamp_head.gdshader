// The lens of a street lamp head (P2-075, game/render/street_lamps.gd): a dull housing grey by day, at night an emitter
// in the head's own colour (the MultiMesh instance COLOR, linear) bright enough to bloom.
// (P2-1034) A Blender-made lamp's lens (prop_library.gd: the baked model's lens slot carries its baked normal and
// occlusion, has_maps) is glass, not a flat disc: by day its relief (LED lenslets on the reflector board, a dome's
// prisms, a globe's curve) takes the light through the baked normal; at night each lenslet or prism glows hottest
// where it faces the eye and the board between them stays dimmer (the baked occlusion), and the whole lens falls off
// toward its rim (the glass seen at a grazing angle). Every pattern comes from the baked maps.
shader_type spatial;
render_mode cull_disabled;

uniform vec3 body : source_color = vec3(0.3, 0.29, 0.27);
uniform float energy = 0.0;
uniform bool has_maps = false;
uniform sampler2D lens_n : hint_normal, filter_linear_mipmap_anisotropic, repeat_disable;
uniform sampler2D lens_ao : hint_default_white, filter_linear_mipmap_anisotropic, repeat_disable;
// how much the glass's grazing rim dims (0 none, 1 dark at the rim)
uniform float rim_fall : hint_range(0.0, 1.0) = 0.6;
// the glow of the glass where it does not face the eye (the board between the lenslets, a prism's flank), as a share of
// a lenslet's or prism's face that looks straight at the eye (a flat panel seen at a slant glows near this level, still
// above the night exposure's white at the gain below); and how tight that face's hot spot is
uniform float board : hint_range(0.0, 1.0) = 0.06;
uniform float tight = 10.0;
// the lit glass's level against the plain lens (the night exposure lifts a plain lens's 2 to 6 to a white sheet; a
// lenslet's hot spot at a quarter of it still blooms, and the board and the flanks keep their shape)
uniform float gain = 0.3;

void fragment() {
	float on = clamp(energy, 0.0, 1.0);
	if (!has_maps) {
		ALBEDO = mix(body, COLOR.rgb, on);
		ROUGHNESS = 0.45;
		EMISSION = COLOR.rgb * energy;
	} else {
		vec3 nt = texture(lens_n, UV).rgb * 2.0 - 1.0;
		float ao = texture(lens_ao, UV).r;
		vec3 ng = normalize(NORMAL);
		vec3 nm = normalize(TANGENT * nt.x + BINORMAL * nt.y + ng * nt.z);
		// the glass's falloff: its own face (the dome or globe's curve) against the eye dims the rim; each lenslet's or
		// prism's face that looks at the eye is its hot spot, the rest glows at `board`, darker still where occluded
		float face = abs(dot(ng, VIEW));
		float core = pow(abs(dot(nm, VIEW)), tight);
		float rim = mix(1.0 - rim_fall, 1.0, smoothstep(0.1, 0.85, face));
		float lit = mix(board, 1.0, core) * mix(0.5, 1.0, ao);
		ALBEDO = mix(body * mix(0.55, 1.0, ao), COLOR.rgb, on);
		ROUGHNESS = 0.18;
		SPECULAR = 0.5;
		NORMAL_MAP = texture(lens_n, UV).rgb;
		AO = ao;
		AO_LIGHT_AFFECT = 0.0;
		EMISSION = COLOR.rgb * energy * gain * rim * lit;
	}
}
