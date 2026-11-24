// The next pass of landmark_haze_far.gdshader (P2-312): landmark_haze_air.gdshader plus the fade into what is behind
// once the haze has nearly taken the shape (landmark_haze.gdshaderinc AIR, FAR_FADE). render_priority 2 (landmarks.gd).
shader_type spatial;
render_mode blend_mix, depth_draw_always, cull_back, diffuse_burley, specular_disabled;

#define AIR
#define FAR_FADE
#include "res://world/landmarks/landmark_haze.gdshaderinc"
