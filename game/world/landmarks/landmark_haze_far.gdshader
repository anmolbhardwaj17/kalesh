// The far level of a kit landmark and the silhouettes of the backdrop (P2-312): landmark_haze.gdshader, blended so it
// can fade out as its next pass (landmark_haze_air_far.gdshader) takes over high up and far off (FAR_FADE in
// landmark_haze.gdshaderinc). Depth writes, so the parts of one shape still hide each other; these levels cast no
// shadow. render_priority 1 (landmarks.gd): the heat shimmer pass repaints the whole screen from a copy taken before
// the transparent pass, so a blended shape drawn before it vanishes.
shader_type spatial;
render_mode fog_disabled, blend_mix, depth_draw_always, cull_back, diffuse_burley, specular_disabled;

#define STREET
#define FAR_FADE
#include "res://world/landmarks/landmark_haze.gdshaderinc"
