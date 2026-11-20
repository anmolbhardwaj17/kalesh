// The stand-in animals of a people zone (P2-162, game/ai/street_animals.gd): one MultiMesh a kind. COLOR.rgb is the
// part's colour, COLOR.a how much the part moves. INSTANCE_CUSTOM: x phase, y a tint draw, z a rate draw.
//   kind 0, a pigeon: it pecks (the body tips about its feet, the head and neck most), stands up, shifts a step
//   kind 1, a sleeping dog: its flank rises and falls with its breath
shader_type spatial;
render_mode cull_back;

uniform float kind = 0.0;
uniform float animal_t = 0.0;
// 0 by day to 1 at night: the rim that reads a small body by day is turned down in the dark
uniform float night = 0.0;

varying vec3 tint;
varying float sheen;

void vertex() {
	vec4 ic = INSTANCE_CUSTOM;
	float move = COLOR.a;
	vec3 v = VERTEX;
	if (kind < 0.5) {
		float t = animal_t * (0.55 + 0.5 * ic.z) + ic.x * 9.0;
		// two or three pecks, then a look round
		float cyc = fract(t * 0.22);
		float peck = step(cyc, 0.55) * pow(max(0.0, sin(cyc / 0.55 * 3.14159 * 3.0)), 3.0);
		float a = peck * (0.25 + 0.95 * move);
		float c = cos(a);
		float s = sin(a);
		// tip forward (toward -Z) about the feet
		float y = v.y;
		float z = v.z;
		v.y = y * c + z * s;
		v.z = z * c - y * s;
		// a step now and then: the whole bird shifts a few centimetres
		float st = floor(t * 0.22);
		vec2 off = vec2(sin(st * 2.4 + ic.x * 20.0), cos(st * 1.7 + ic.y * 20.0)) * 0.07;
		vec2 off0 = vec2(sin((st - 1.0) * 2.4 + ic.x * 20.0), cos((st - 1.0) * 1.7 + ic.y * 20.0)) * 0.07;
		v.xz += mix(off0, off, smoothstep(0.55, 0.75, cyc)) * step(0.01, move + 1.0);
		sheen = step(0.75, move) * (1.0 - step(0.95, move));
		tint = COLOR.rgb * (0.86 + 0.3 * ic.y);
	} else {
		float breath = sin(animal_t * 1.25 + ic.x * 6.28);
		v.y *= 1.0 + 0.035 * breath * move;
		v.x *= 1.0 + 0.012 * breath * move;
		sheen = 0.0;
		tint = COLOR.rgb * (0.78 + 0.4 * ic.y);
	}
	VERTEX = v;
}

void fragment() {
	ALBEDO = tint;
	ROUGHNESS = mix(0.85, 0.45, sheen);
	SPECULAR = 0.3;
	RIM = mix(0.15, 0.03, night);
	RIM_TINT = 0.4;
}
