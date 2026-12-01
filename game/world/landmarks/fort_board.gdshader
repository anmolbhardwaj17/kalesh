// A lettered shop board of the landmark kit (P2-428, the Chhatta Chowk's shops; the critic: "a green board with white
// bars and no text"): a cell of a street kit's sign atlas (tools/kits/make_signs.mjs, game/world/kits/textures/
// <kit>_signs.png) drawn on the board's quad by its UV, tinted by the vertex colour (white: as printed). At night the
// board is lit by the bay lantern over the street and the shop's own tube (fort_chhatta_chowk.gd lamps, P2-742), so
// its print glows a little.
shader_type spatial;
render_mode blend_mix, depth_draw_opaque, cull_back, diffuse_burley, specular_schlick_ggx;

uniform sampler2D atlas : source_color, filter_linear_mipmap_anisotropic, repeat_disable;
// how bright the tube makes the print at full night, times its albedo
uniform float tube = 0.55;
global uniform float kit_night;

void fragment() {
	vec3 c = texture(atlas, UV).rgb * COLOR.rgb;
	// a printed tin board, a little faded and dusty in the covered street
	c = mix(c, vec3(dot(c, vec3(0.3, 0.55, 0.15))) * vec3(1.05, 1.0, 0.92), 0.12);
	ALBEDO = c;
	ROUGHNESS = 0.62;
	SPECULAR = 0.35;
	EMISSION = c * tube * kit_night;
}
