// The skyline material of the landmarks (P2-007): levels 1 and 2 of every kit landmark (the far level and the far
// landmarks of the backdrop draw with landmark_haze_far.gdshader, the same body plus a fade). Lit like the stand-ins (vertex colour albedo, matte). The depth haze is the scene's own fog (Godot's, so its
// colour, aerial perspective and sun scatter are the city's exactly), with a ceiling: the look's fog (STYLE_BIBLE.md
// "Lighting presets", 0.0026 to 0.0042 per metre) hides everything past about 1 km, and DELHI_WORLD.md asks for
// heroes "visible over the city" from the street. Up to the distance where the scene fog reaches `cap` the two are the
// same, so a level change at 350 m shows no jump; past it a landmark stays a pale silhouette in the haze.
// P2-312 (owner 2026-11-22: in fly mode a monument 10 km away stayed sharp while the city round it was lost in the
// haze, and the haze landed on it only up close): the ceiling is a street-level device. It lets go with the camera's
// height over the landmark (cap_high_from to cap_high_to metres) and with distance (cap_far_from to cap_far_to), and
// fog_density is the fog of the camera that draws (fly mode thins its own copy with height), so from the air a
// landmark fades like the city round it. The ceiling works by handing the engine's fog a view position nearer along
// the same view ray (vertex(): the fog reads the fragment's view position; the screen position is POSITION, kept
// true). Shadows (at most 240 m) never see it: the cap only binds past the distance where the scene fog reaches it
// (290 m at dawn). The body is landmark_haze.gdshaderinc; game/world/landmarks/landmark_haze.gd mirrors the arithmetic.
shader_type spatial;
render_mode cull_back, diffuse_burley, specular_disabled;

#include "res://world/landmarks/landmark_haze.gdshaderinc"
