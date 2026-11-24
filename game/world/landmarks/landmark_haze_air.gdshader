// The next pass of landmark_haze.gdshader (P2-312): the engine's own fog with the ceiling letting go high up and far
// off, blended over the street pass by the share `air` (landmark_haze.gdshaderinc AIR). render_priority 2
// (landmarks.gd): after the street pass and the heat shimmer.
shader_type spatial;
render_mode blend_mix, depth_draw_always, cull_back, diffuse_burley, specular_disabled;

#define AIR
#include "res://world/landmarks/landmark_haze.gdshaderinc"
