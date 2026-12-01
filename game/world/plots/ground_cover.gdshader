// The ground between the kerb and the buildings (P2-038): what it is really made of in each pilot area, instead of
// one flat sand colour. Drawn on the tiles' open ground (materials ground, forecourt, pad, walkway; ground_roads.gd).
// One RGBA image over the whole tile set (plots_cover.bin of the tile folder, tools/plots/build.mjs) says per 2 m pixel:
// R the cover of the area (codes in harness/data/plot_edges.json "covers"), G the distance to the road edge, B the
// distance to the buildings, A the signed distance to a car park. From those the shader paints stone flags (Connaught
// Place), grey and red pavers (Janpath, the CP outer ring), worn concrete and broken pavers with paan stains and
// litter (the old city), a paved strip and dusty compound lawns (offices), pink stone walks with cream bands (India
// Gate), worn grass and sandstone (the Red Fort), dug earth (sites), slab concrete (pumps), and the default: a tiled
// footpath strip, then dusty earth with dry grass. Car parks are faded asphalt with oil stains that fray into the
// paving. Everything gathers dirt in bands at the kerb and at the walls (OWNER_EYE.md: nothing crisp or clean).
shader_type spatial;
render_mode blend_mix, depth_draw_opaque, cull_back, diffuse_burley, specular_schlick_ggx;

#include "res://world/plots/ground_cover.gdshaderinc"
