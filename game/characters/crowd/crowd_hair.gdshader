// The crowd's hair cards (P2-706): the hair surface of a MakeHuman body's near and mid levels (crowd_bake.gd
// _hair_lods), crowd_body.gdshaderinc with CROWD_HAIR: the person's style only, alpha scissor (no blended alpha), both
// faces of a card.
shader_type spatial;
render_mode cull_disabled;

#define CROWD_HAIR
#include "res://characters/crowd/crowd_body.gdshaderinc"
