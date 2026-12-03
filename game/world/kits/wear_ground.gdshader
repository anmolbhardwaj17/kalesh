// Ground wear marks that soak in (P2-308 batch 2, judge review 2 v05 v11 v16 v37 v40: oil, spills, asphalt patches and
// cracks drawn as half seen-through cards read as pasted black blotches with hard edges, and at night a mark under a
// lamp kept its own unlit tone, a black card on a lit road). A multiply: the mark darkens whatever ground lies under it,
// lit or not, so it carries the ground's light and colour; its edge is the atlas alpha eased wide and broken by the
// mark's own tone, never the cut line of the cell. Read by game/world/kits/wear_decals.gd material().
shader_type spatial;
render_mode blend_mul, unshaded, cull_disabled, depth_draw_never, shadows_disabled, fog_disabled;

uniform sampler2D albedo_tex : source_color, filter_linear_mipmap_anisotropic, repeat_disable;
// how much of its own darkness a mark keeps at its heart (0: none, 1: as drawn on a mid ground)
uniform float strength = 0.6;
// the colour a mark pulls toward (brown for a dirty break), times the atlas colour
uniform vec3 tint = vec3(1.0);
// the atlas alpha eased from here to here: a wide soft edge
uniform float edge_lo = 0.06;
uniform float edge_hi = 0.95;
// mip bias of the edge's alpha (2.5: about six texels of the cell eased)
uniform float edge_blur = 3.0;
// the ground tone the atlas marks were keyed against: a mark this bright darkens nothing
uniform float ground_mid = 0.42;
// faded out over this band of distance (m), as the alpha marks were
uniform float fade_near = 45.0;
uniform float fade_far = 55.0;

varying float cam_d;

void vertex() {
	cam_d = length((MODELVIEW_MATRIX * vec4(VERTEX, 1.0)).xyz);
}

void fragment() {
	vec4 t = texture(albedo_tex, UV);
	// the edge from the alpha a few mip levels down (the atlas cuts most marks with a hard alpha line), eased wide and
	// broken where the mark itself is pale (its rim is thinner than its heart)
	float soft_a = texture(albedo_tex, UV, edge_blur).a;
	float lum = dot(t.rgb, vec3(0.299, 0.587, 0.114));
	float dark = 1.0 - clamp(lum / ground_mid, 0.0, 1.0);
	// (P2-797, ground bench g1 at 1.5 m: the cap of the sharp alpha plus 0.25 left a step of about 0.4 at the cut line,
	// so an oil spill on the pavers read as a hard-edged black blot) the eased alpha carries the edge; the sharp one
	// only trims it a little
	float a = smoothstep(edge_lo, edge_hi, soft_a * mix(0.85, 1.0, t.a)) * mix(0.55, 1.0, dark);
	a *= strength * (1.0 - smoothstep(fade_near, fade_far, cam_d));
	// a darkening of the ground in the mark's tone, its own hue mostly dropped (a cool black card read blue at night)
	vec3 m = clamp(mix(vec3(lum), t.rgb, 0.3) * tint / ground_mid, vec3(0.0), vec3(1.0));
	ALBEDO = mix(vec3(1.0), m, a);
}
