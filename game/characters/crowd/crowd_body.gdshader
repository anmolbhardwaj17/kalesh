// A crowd body (P2-162): the shader is in crowd_body.gdshaderinc (P2-706: shared with crowd_hair.gdshader, the hair
// cards' alpha scissor surface). This is the body's opaque surface.
shader_type spatial;
render_mode cull_back;

#include "res://characters/crowd/crowd_body.gdshaderinc"
