// The lit lenses and digits of the library props (P2-156, prop_library.gd slot `emit_glow`): a traffic signal's
// aspects and its countdown, always powered (day and night). The vertex colour (sRGB) is the lens: a lit one is a
// bright colour that blooms, an unlit one a dark tinted glass that only catches the sky; the brightness of the
// colour decides which, so one slot draws both and the lit aspect is chosen in the kind's build.
// A live head (P2-161, game/ai/traffic_signals.gd): an instance of a MultiMesh with custom data (aspect, seconds, 0,
// 1) shows that aspect and counts those seconds down on its countdown face instead of the built state (red and 27).
// The part a fragment belongs to is read from where it lies on the model (kinds/traffic_signal.gd HEAD_C, ASPECTS and
// TIMER_C): the three lenses by their height, the countdown below them. An instance with no custom data (alpha 0: a
// placed prop, the props test street) draws exactly what the kind built.
shader_type spatial;

uniform float energy = 3.0;
// the middle lens's height, the step between lenses and the countdown's middle, metres over the pole's foot
uniform float lens_y = 3.55;
uniform float lens_step = 0.33;
uniform float timer_y = 2.8;

varying vec4 live;
varying vec3 model;

// seven segments a to g as bits 1 to 64, for 0 to 9 (traffic_signal.gd SEG_ON)
const int MASKS[10] = int[](63, 6, 91, 79, 102, 109, 125, 7, 127, 111);

float bar(vec2 p, vec2 c, vec2 h, float aa) {
	vec2 d = abs(p - c) - h;
	return 1.0 - smoothstep(-aa, aa, max(d.x, d.y));
}

// one digit at p (metres from its middle, x to the reader's right), the kind's own segment sizes
float digit(vec2 p, int n, float aa) {
	int m = MASKS[clamp(n, 0, 9)];
	float w = 0.05;
	float h = 0.085;
	float t = 0.014;
	vec2 hz = vec2(w * 0.5, t * 0.5);
	vec2 vt = vec2(t * 0.5, h * 0.5 - t * 0.3);
	float s = 0.0;
	if ((m & 1) != 0) s = max(s, bar(p, vec2(0.0, h), hz, aa));
	if ((m & 2) != 0) s = max(s, bar(p, vec2(w * 0.5, h * 0.5), vt, aa));
	if ((m & 4) != 0) s = max(s, bar(p, vec2(w * 0.5, -h * 0.5), vt, aa));
	if ((m & 8) != 0) s = max(s, bar(p, vec2(0.0, -h), hz, aa));
	if ((m & 16) != 0) s = max(s, bar(p, vec2(-w * 0.5, -h * 0.5), vt, aa));
	if ((m & 32) != 0) s = max(s, bar(p, vec2(-w * 0.5, h * 0.5), vt, aa));
	if ((m & 64) != 0) s = max(s, bar(p, vec2(0.0, 0.0), hz, aa));
	return s;
}

void vertex() {
	live = INSTANCE_CUSTOM;
	model = VERTEX;
	// a live head draws its own digits on the countdown face: the built lit segments (4 mm proud of it) fold away
	if (live.a > 0.5 && VERTEX.y < lens_y - 0.55 && max(COLOR.r, max(COLOR.g, COLOR.b)) > 0.5) {
		VERTEX = vec3(0.0, timer_y, 0.0);
	}
}

void fragment() {
	vec3 c = pow(COLOR.rgb, vec3(2.2));
	if (live.a > 0.5) {
		int on = int(live.r + 0.5);
		vec3 lit_col = on == 2 ? vec3(0.11, 0.96, 0.5) : (on == 1 ? vec3(1.0, 0.63, 0.06) : vec3(1.0, 0.169, 0.11));
		if (model.y > lens_y - 0.55) {
			// a lens: red at the top, amber, green
			float dy = model.y - lens_y;
			int idx = dy > lens_step * 0.5 ? 0 : (dy < -lens_step * 0.5 ? 2 : 1);
			vec3 dark = idx == 0 ? vec3(0.231, 0.047, 0.04) : (idx == 1 ? vec3(0.231, 0.173, 0.047) : vec3(0.047, 0.173, 0.11));
			c = pow(idx == on ? lit_col : dark, vec3(2.2));
		} else {
			// the countdown face: the tens on the reader's left (model +X), blank under ten; nothing on amber
			int n = int(live.g + 0.5);
			float aa = max(fwidth(model.x), 0.0005);
			float s = 0.0;
			if (on != 1 && on != 3 && live.g > 0.5) {
				s = digit(vec2(-(model.x + 0.065), model.y - timer_y), n % 10, aa);
				if (n >= 10) s = max(s, digit(vec2(-(model.x - 0.065), model.y - timer_y), (n / 10) % 10, aa));
			}
			c = pow(mix(vec3(0.165, 0.039, 0.024), lit_col, s), vec3(2.2));
		}
	}
	float lit = smoothstep(0.25, 0.6, max(c.r, max(c.g, c.b)));
	ALBEDO = mix(c * 0.6, c * 0.25, lit);
	ROUGHNESS = 0.18;
	SPECULAR = 0.6;
	// a lit lens is brightest in its middle (the LEDs behind a fresnel lens), dimmer at its rim
	float rim = clamp(1.0 - abs(dot(NORMAL, VIEW)), 0.0, 1.0);
	EMISSION = c * energy * lit * (1.0 - rim * 0.45);
}
