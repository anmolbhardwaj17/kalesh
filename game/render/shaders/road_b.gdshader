// The streamed city's road surfaces in look B (P2-035): one lit shader for the tile materials of the road (the stand-in
// flat colours before), picked by `surface`. Delhi as photographed (harness/design/areas/<area>.md "Road surface and
// markings"): dark grounded asphalt, barely visible aggregate, darker polished tyre lanes, patches, cracks, oil, tyre
// marks, damp patches, manhole covers and drain gratings, worn lane paint, worn zebra and stop line paint, painted kerb
// stones where the area paints them, and dust, grit and litter swept to the kerbs. Nothing painted is crisp (OWNER_EYE).
//   0 road     lane faces (UV: u 0..1 across the lane, v metres along; UV2: the marking codes of its two borders, 0 none
//              (a gali: kerb to kerb), 1 dashed, 2 centre, 3 edge; tools/bake/mesh/stripfaces.ts borderMarks) and
//              junction faces (UV and UV2 all 0: no lane frame)
//   1 parking  kerbside parking lanes: the asphalt, more oil and dust, no paint
//   2 gore     the painted gore between a slip road and its main road: worn white chevrons
//   3 joint    a deck's expansion joint: a steel strip with ribs, rust and grit
//   4 marking  stop lines and zebra bars (geometry 2 cm over the road; UV metres from the right-angle corner of its
//              triangle, UV2 the rectangle's sides: game/world/systems/tile_mesh.gd mark_frames)
//   5 kerb     kerb tops (lane frame) and kerb faces (no UV): concrete kerb stones, painted black and yellow or black and
//              white in runs where the area paints them
//   6 median   a median's or a planter's top (P2-104): dusty soil and patchy grass by world position (P2-079 builds the
//              real medians)
// The area style (game/data/road_style.json, sampled by world position): R wear, G paint, B kerb kind * 64 + share * 63,
// A yellow centre (128) + drains * 127. The owner's images (game/render/road_look.gd loads them; 0 keeps the procedural
// surface, the A/B): tex_road_asphalt_delhi (4 m a tile, anti-tiled), decal_road_marks_sheet, decal_road_wet_sheet.
shader_type spatial;
render_mode blend_mix, depth_draw_opaque, cull_back, diffuse_burley, specular_schlick_ggx;

#include "res://render/shaders/road_b.gdshaderinc"
