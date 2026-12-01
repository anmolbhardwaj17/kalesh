// (P2-745) the road shader with the scanned ground sets on its asphalt (--surfaces=sets; road_look.gd). The same body as
// road_b.gdshader plus SURF_SETS: the switch off never loads this variant.
shader_type spatial;
render_mode blend_mix, depth_draw_opaque, cull_back, diffuse_burley, specular_schlick_ggx;

#define SURF_SETS
#include "res://render/shaders/road_b.gdshaderinc"
