// A faint visible light cone in the haze under a lit street lamp head (P2-075, game/render/street_lamps.gd): an open
// cone mesh in a MultiMesh (street_lamp_meshes.gd cone), drawn additive, in the head's colour (instance COLOR, already
// scaled for the area: thick haze in the old city, thin elsewhere). Brightest near the head, gone at the ground and at
// the cone's silhouette, faded where it meets a surface, close to the camera and past about 60 m (near lamps only). Never strong.
shader_type spatial;
render_mode blend_add, depth_draw_never, cull_disabled, unshaded, shadows_disabled, fog_disabled;

uniform sampler2D depth_tex : hint_depth_texture, filter_nearest;
uniform float strength = 0.0;

void fragment() {
	float down = UV.y;
	float along = pow(1.0 - down, 1.6) * smoothstep(0.0, 0.08, down);
	float face = pow(abs(dot(normalize(NORMAL), normalize(VIEW))), 1.5);
	float scene = texture(depth_tex, SCREEN_UV).r;
	vec4 sv = INV_PROJECTION_MATRIX * vec4(SCREEN_UV * 2.0 - 1.0, scene, 1.0);
	float scene_z = -sv.z / sv.w;
	float frag_z = -VERTEX.z;
	float soft = clamp((scene_z - frag_z) / 1.5, 0.0, 1.0) * smoothstep(3.0, 12.0, frag_z) * smoothstep(70.0, 35.0, frag_z);
	ALBEDO = COLOR.rgb * along * face * soft * strength;
}
