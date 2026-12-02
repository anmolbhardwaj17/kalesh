// A flock of pigeons wheeling over a chowk (P2-058, FIDELITY_BAR.md row 12, "pigeons over chowks as cheap
// particles"): no CPU per bird. Every bird's place is a function of the time and its index: the flock's middle circles
// the site (an ellipse, rising and dipping), each bird keeps a loose place in it with its own slow drift. By day only:
// from dusk (kit_night over 0.35) the birds fold to nothing (pigeons roost at night). The draw pass (bird_card.gdshader)
// faces the camera and flaps by INSTANCE_CUSTOM.x, each bird's own beat.
shader_type particles;
render_mode disable_velocity, disable_force;

global uniform float kit_night;
// the circle the flock's middle flies (m, node frame: x east, z south), its height over the node, and how fast
// (radians a second; the sign turns it)
uniform vec2 radius_m = vec2(24.0, 16.0);
uniform float height_m = 16.0;
uniform float turn = 0.32;
// how loose the flock is (m)
uniform float spread_m = 4.0;
uniform float bird_m = 1.0;

float h(float i, float k) {
	return fract(sin(i * 12.9898 + k * 78.233) * 43758.5453);
}

vec3 place(float i, float t) {
	float a = t * turn + h(i, 9.0) * 0.35;
	vec3 c = vec3(cos(a) * radius_m.x, height_m + sin(t * 0.21) * 3.5 + sin(a * 2.0) * 1.5, sin(a) * radius_m.y);
	vec3 o = vec3(h(i, 1.0) - 0.5, (h(i, 2.0) - 0.5) * 0.45, h(i, 3.0) - 0.5) * 2.0 * spread_m;
	o += vec3(sin(t * 0.83 + h(i, 4.0) * 6.28), sin(t * 1.21 + h(i, 5.0) * 6.28) * 0.5, cos(t * 0.67 + h(i, 6.0) * 6.28)) * spread_m * 0.35;
	return c + o;
}

void start() {
	CUSTOM = vec4(h(float(INDEX), 7.0), h(float(INDEX), 8.0), 0.0, 0.0);
}

void process() {
	float i = float(INDEX);
	vec3 p = place(i, TIME);
	float day = 1.0 - smoothstep(0.25, 0.35, kit_night);
	float s = bird_m * (0.85 + 0.3 * h(i, 10.0)) * day;
	TRANSFORM = mat4(vec4(s, 0.0, 0.0, 0.0), vec4(0.0, s, 0.0, 0.0), vec4(0.0, 0.0, s, 0.0), vec4(p, 1.0));
	// the beat: a glide now and then (no flap), else a quick beat
	CUSTOM.z = step(0.35, sin(TIME * 0.7 + CUSTOM.y * 6.28) + 0.4);
}
