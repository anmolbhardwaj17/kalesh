// The skyline material of the landmarks (P2-007, P2-106, P2-312): levels 1 and 2 of every kit landmark and the far
// skyline pieces (infra.gd skyline). Lit like the stand-ins (vertex colour albedo, matte), with the street haze: its own
// fog in the look's fog light colour with a ceiling, so a hero stays a clear silhouette over the city from the street
// (DELHI_WORLD.md: heroes "visible over the city"). Its next pass, landmark_haze_air.gdshader, takes over high up and
// far off with the engine's own fog. The body and the reasons: landmark_haze.gdshaderinc. fog_color, fog_density and
// cap are set by game/world/systems/landmarks.gd from the current light and the drawing camera.
shader_type spatial;
render_mode fog_disabled, cull_back, diffuse_burley, specular_disabled;

#define STREET
#include "res://world/landmarks/landmark_haze.gdshaderinc"
