// The minimap's frosted glass (P2-1119, the HUD reference doc in harness/design, "Owner direction 2026-12-10"): a
// rounded rectangle that blurs the screen behind it and lays the look kit's tint over it (hud_style.gd tint(hour):
// light grey by day, soft navy and violet by night). The blur reads the screen copy's mipmaps (Godot blurs each level
// as it makes it), nine taps at one level, so the cost is one screen copy with mipmaps a frame and nine reads a pixel.
// The rounded corners come from a signed distance here (this rect is not inside a clip parent: a screen read inside a
// canvas group sees the group, not the screen).
shader_type canvas_item;
render_mode unshaded;

uniform sampler2D screen_tex : hint_screen_texture, filter_linear_mipmap;
// rgb the tint, a how much of it covers the blurred world (the panel's alpha)
uniform vec4 tint = vec4(0.70, 0.71, 0.73, 0.58);
// the rect in px and its corner radius in px
uniform vec2 rect_px = vec2(340.0, 200.0);
uniform float corner_px = 18.0;
// the blur radius in screen px and how much colour the frost takes out of the world behind (0 none, 1 grey)
uniform float blur_px = 14.0;
uniform float frost = 0.45;
// how much of the world's light comes through (1 by day; lower at night, so lit ground under the panel does not
// lift the soft navy toward mauve)
uniform float world_gain = 1.0;
// a slight top to bottom gradient over the panel (the top this much darker than the middle, the bottom lighter)
uniform float gradient = 0.06;

float rounded_sdf(vec2 p, vec2 half_size, float r) {
	vec2 q = abs(p) - (half_size - vec2(r));
	return length(max(q, vec2(0.0))) + min(max(q.x, q.y), 0.0) - r;
}

void fragment() {
	// the node's modulate (its motion fade) arrives in COLOR; keep its alpha (P2-1124: the phone card fades with it)
	float fade = COLOR.a;
	vec2 h = rect_px * 0.5;
	float d = rounded_sdf(UV * rect_px - h, h, corner_px);
	float cover = clamp(0.5 - d, 0.0, 1.0);
	float lod = log2(max(blur_px * 0.5, 1.0));
	vec2 o = SCREEN_PIXEL_SIZE * blur_px * 0.5;
	vec3 w = textureLod(screen_tex, SCREEN_UV, lod).rgb * 0.25;
	w += textureLod(screen_tex, SCREEN_UV + vec2(o.x, 0.0), lod).rgb * 0.125;
	w += textureLod(screen_tex, SCREEN_UV - vec2(o.x, 0.0), lod).rgb * 0.125;
	w += textureLod(screen_tex, SCREEN_UV + vec2(0.0, o.y), lod).rgb * 0.125;
	w += textureLod(screen_tex, SCREEN_UV - vec2(0.0, o.y), lod).rgb * 0.125;
	w += textureLod(screen_tex, SCREEN_UV + o, lod).rgb * 0.0625;
	w += textureLod(screen_tex, SCREEN_UV - o, lod).rgb * 0.0625;
	w += textureLod(screen_tex, SCREEN_UV + vec2(o.x, -o.y), lod).rgb * 0.0625;
	w += textureLod(screen_tex, SCREEN_UV + vec2(-o.x, o.y), lod).rgb * 0.0625;
	float l = dot(w, vec3(0.2126, 0.7152, 0.0722));
	w = mix(w, vec3(l), frost) * world_gain;
	vec3 c = mix(w, tint.rgb, tint.a) * (1.0 + gradient * (UV.y - 0.5) * 2.0);
	COLOR = vec4(c, cover * fade);
}
