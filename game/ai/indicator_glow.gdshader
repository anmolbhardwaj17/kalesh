// The lit indicator of a traffic body (P2-634, game/ai/traffic_indicators.gd): one small card per lit lamp, all of the
// city's in one MultiMesh (one draw). The card faces the camera, sits a few cm proud of the lamp's face, is tested
// against depth and fades as the lamp turns away from the eye (gone from behind it); the amber core and a soft halo, added light. It must read by
// day (an amber bulb or LED behind its lens in the sun), brighter by night; INSTANCE_CUSTOM.r scales it (0..1).
shader_type spatial;
render_mode unshaded, blend_add, cull_disabled, depth_draw_never, shadows_disabled, fog_disabled;

uniform vec3 amber : source_color = vec3(1.0, 0.55, 0.08);
global uniform float kit_night;
varying float v_k;

void vertex() {
	// a camera-facing card around the instance origin (its size is in the instance basis, which is the body's)
	vec3 centre = (MODELVIEW_MATRIX * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
	float s = length(MODEL_MATRIX[0].xyz);
	// the way the lamp faces: the body's back axis times INSTANCE_CUSTOM.g (-1 a front lamp, 1 a rear one), in view space;
	// the card fades as the lamp turns away (an indicator wraps round its corner, so it still shows a little from the side)
	// and is gone from behind, so it never shows past the body's outline
	vec3 face = normalize((VIEW_MATRIX * vec4(normalize(MODEL_MATRIX[2].xyz) * INSTANCE_CUSTOM.g, 0.0)).xyz);
	float facing = dot(face, -normalize(centre));
	v_k = INSTANCE_CUSTOM.r * smoothstep(-0.05, 0.35, facing);
	VERTEX = centre + vec3(VERTEX.x, VERTEX.y, 0.0) * s;
	POSITION = PROJECTION_MATRIX * vec4(VERTEX, 1.0);
}

void fragment() {
	vec2 d = UV * 2.0 - 1.0;
	float r = length(d);
	float core = 1.0 - smoothstep(0.18, 0.42, r);
	float halo = exp(-r * r * 6.0) * (1.0 - smoothstep(0.85, 1.0, r));
	float k = v_k * mix(1.0, 1.7, kit_night);
	ALBEDO = (amber * (core * 2.2 + halo * mix(0.35, 0.9, kit_night))) * k;
}
