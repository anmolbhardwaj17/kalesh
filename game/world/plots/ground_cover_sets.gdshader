// (P2-745) the ground shader with the scanned paving sets on its footway pavers and the Chowk sandstone (--surfaces=sets;
// plot_dress.gd). The same body as ground_cover.gdshader plus SURF_SETS: the switch off never loads this variant.
shader_type spatial;
render_mode blend_mix, depth_draw_opaque, cull_back, diffuse_burley, specular_schlick_ggx;

#define SURF_SETS
#include "res://world/plots/ground_cover.gdshaderinc"
