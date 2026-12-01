// (P2-744) the area kit shader with the scanned surface sets on its walls (--surfaces=sets; module_library.gd). The same
// body as kit_shell_b.gdshader plus SURF_SETS: the switch off never loads this variant.
shader_type spatial;
render_mode blend_mix, depth_draw_opaque, cull_back, diffuse_burley, specular_schlick_ggx;

#define KIT
#define KIT_SHELL
#define SURF_SETS
#include "res://render/shaders/surface_b.gdshaderinc"
