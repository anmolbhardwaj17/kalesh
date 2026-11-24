// The far level of a kit landmark and the silhouettes of the backdrop (P2-312): landmark_haze.gdshader plus a fade
// into what is behind them once the haze has nearly taken them (FAR_FADE in landmark_haze.gdshaderinc). Blended, with
// depth writes so the parts of one shape still hide each other; these levels cast no shadow. The material's
// render_priority is 1 (landmarks.gd): the heat shimmer pass repaints the whole screen from a copy taken before the
// transparent pass, so a blended shape drawn before it vanishes.
shader_type spatial;
render_mode blend_mix, depth_draw_always, cull_back, diffuse_burley, specular_disabled;

#define FAR_FADE
#include "res://world/landmarks/landmark_haze.gdshaderinc"
