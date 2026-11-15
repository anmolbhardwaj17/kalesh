// Area kit close range surfaces (P2-103): the kit shader (kit_b.gdshader, surface_b.gdshaderinc) compiled for the part
// code 13 quads only (KIT_SURF): the owner's door, shutter, gate, step and wall images with their relief. A surface and
// variant of their own (module_mesh.gd mesh_split) because the relief writes NORMAL, and a shader that writes NORMAL runs
// again in the depth prepass (SSAO's normal buffer): only these few pixels pay that now.
shader_type spatial;
render_mode blend_mix, depth_draw_opaque, cull_back, diffuse_burley, specular_schlick_ggx;

#define KIT
#define KIT_SURF
#include "res://render/shaders/surface_b.gdshaderinc"
