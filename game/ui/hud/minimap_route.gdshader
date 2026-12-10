// The minimap's route line (P2-1120, the owner's GTA VI minimap image): a solid core with a soft glow either side and,
// by day, a thin dark edge round the core so it stands off the white roads; it fades out toward the player. The Line2D
// is drawn in world plan metres (stretch texture mode: UV.y runs 0 to 1 across its width); half_px is its half width
// and core_px the core's half width (map px); the alpha follows the distance from the player in map px
// (minimap_model.gd route_alpha: pow((d - fade.x) / (fade.y - fade.x), fade_pow), clamped).
shader_type canvas_item;

uniform vec2 player_plan = vec2(0.0);
uniform float px_per_m = 1.0;
uniform float half_px = 11.0;
uniform float core_px = 4.5;
uniform float glow_alpha = 0.42;
uniform float edge_px = 1.3;
uniform float edge_alpha = 0.0;
uniform float edge_dark = 0.35;
uniform vec2 fade_px = vec2(14.0, 74.0);
uniform float fade_pow = 1.6;

varying vec2 plan;

void vertex() {
	plan = VERTEX;
}

void fragment() {
	float d = abs(UV.y - 0.5) * 2.0 * half_px;
	float aa = max(fwidth(d), 0.5);
	float core = 1.0 - smoothstep(core_px - aa * 0.5, core_px + aa * 0.5, d);
	float ring = (1.0 - smoothstep(core_px + edge_px - aa * 0.5, core_px + edge_px + aa * 0.5, d)) * edge_alpha;
	float glow = glow_alpha * pow(1.0 - smoothstep(core_px, half_px, d), 1.3);
	vec3 col = COLOR.rgb;
	// glow, then the dark edge, then the core (premultiplied)
	vec3 p = col * glow;
	float a = glow;
	p = col * edge_dark * ring + p * (1.0 - ring);
	a = ring + a * (1.0 - ring);
	p = col * core + p * (1.0 - core);
	a = core + a * (1.0 - core);
	float dist = length(plan - player_plan) * px_per_m;
	float f = pow(clamp((dist - fade_px.x) / (fade_px.y - fade_px.x), 0.0, 1.0), fade_pow);
	COLOR = vec4(p / max(a, 1e-4), COLOR.a * a * f);
}
