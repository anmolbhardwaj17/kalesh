// The drawing animator of the reel rig (P2-107, game/debug/reel_rig.gd): a technical image (map before and after,
// sketch, table) draws itself on. The paper (the image's corner colour) shows at once; the ink (pixels that differ
// from the paper) appears behind a moving front, with a warm pen glow at the front.
// mode 0: a sweep from left to right with a slight slant and ragged rows; mode 1: band by band, like lines of text.
shader_type canvas_item;

uniform float progress = 0.0;
uniform vec3 paper = vec3(1.0);
uniform float ink_cut = 0.14;
uniform int mode = 0;
uniform float bands = 18.0;
uniform vec3 pen = vec3(1.0, 0.78, 0.35);

float hash(float n) {
	return fract(sin(n * 127.1) * 43758.5453);
}

void fragment() {
	vec4 c = texture(TEXTURE, UV);
	float ink = smoothstep(ink_cut * 0.5, ink_cut, distance(c.rgb, paper));
	float s;
	if (mode == 1) {
		float b = floor(UV.y * bands);
		s = (b + UV.x) / bands;
	} else {
		s = UV.x * 0.86 + UV.y * 0.14 + (hash(floor(UV.y * 360.0)) - 0.5) * 0.025;
	}
	float front = progress * 1.06 - 0.03;
	float shown = 1.0 - smoothstep(front - 0.008, front, s);
	float tip = smoothstep(front - 0.035, front, s) * shown;
	vec3 col = mix(paper, c.rgb, ink * shown);
	col = mix(col, pen, ink * tip * 0.85);
	COLOR = vec4(col, c.a);
}
