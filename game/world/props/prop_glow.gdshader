// The lit lenses and digits of the library props (P2-156, prop_library.gd slot `emit_glow`): a traffic signal's
// aspects and its countdown, always powered (day and night). The vertex colour (sRGB) is the lens: a lit one is a
// bright colour that blooms, an unlit one a dark tinted glass that only catches the sky; the brightness of the
// colour decides which, so one slot draws both and the lit aspect is chosen in the kind's build.
shader_type spatial;

uniform float energy = 3.0;

void fragment() {
	vec3 c = pow(COLOR.rgb, vec3(2.2));
	float lit = smoothstep(0.25, 0.6, max(c.r, max(c.g, c.b)));
	ALBEDO = mix(c * 0.6, c * 0.25, lit);
	ROUGHNESS = 0.18;
	SPECULAR = 0.6;
	// a lit lens is brightest in its middle (the LEDs behind a fresnel lens), dimmer at its rim
	float rim = clamp(1.0 - abs(dot(NORMAL, VIEW)), 0.0, 1.0);
	EMISSION = c * energy * lit * (1.0 - rim * 0.45);
}
