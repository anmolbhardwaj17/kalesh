// Area kit shells (P2-103): the kit shader (kit_b.gdshader, surface_b.gdshaderinc) compiled for the generated building
// shells only (KIT_SHELL): far windows, shop openings, shutters and wall signs from the facade UV, wall colour and wear
// from UV2. A variant of its own so the shells do not carry the modules' branches (doors, signs, rooms, iron, atlas).
shader_type spatial;
render_mode blend_mix, depth_draw_opaque, cull_back, diffuse_burley, specular_schlick_ggx;

#define KIT
#define KIT_SHELL
#include "res://render/shaders/surface_b.gdshaderinc"
