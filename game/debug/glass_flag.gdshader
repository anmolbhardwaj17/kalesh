// Debug only (game/debug/heat_probe.gd, P2-356): stands in for the vehicle glass shaders while the harness counts glass
// pixels. Blended like the glass (it writes ALPHA, so it draws in the transparent pass in the glass's place), but a flat
// magenta that no other surface of the street has.
shader_type spatial;
render_mode unshaded, blend_mix, cull_disabled, depth_draw_opaque, fog_disabled;

void fragment() {
	ALBEDO = vec3(1.0, 0.0, 1.0);
	ALPHA = 1.0;
}
