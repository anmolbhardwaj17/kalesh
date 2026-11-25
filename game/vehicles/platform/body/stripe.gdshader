// The stripe test (P2-331, harness/design/VEHICLE_PLATFORM.md section 8 "Stripe test"): the classic body surface
// check. Each point shows black or white by the height of the view ray reflected in it, as if the car stood under a
// ceiling of parallel light bars. On a smooth skin the stripes run unbroken; a kink in the stripes is a curvature jump,
// a break is a crease or a broken normal, and a jagged stair is a facet. Debug material only (the bay_zebra_* views
// with car('loft')); unshaded, the stripes anti-aliased with screen derivatives so 1600 px shots read clean.
shader_type spatial;
render_mode unshaded, cull_disabled;

// stripes per unit of the reflected ray's height (about 9 light bars across the sky)
uniform float bars = 9.0;
uniform vec4 light : source_color = vec4(0.96, 0.96, 0.94, 1.0);
uniform vec4 dark : source_color = vec4(0.03, 0.03, 0.035, 1.0);

void fragment() {
	vec3 rv = (INV_VIEW_MATRIX * vec4(reflect(-VIEW, NORMAL), 0.0)).xyz;
	float f = rv.y * bars;
	float w = max(fwidth(f), 1e-4);
	// a square wave from the distance to the stripe's middle, its edges blended over one pixel
	float d = abs(fract(f) - 0.5) - 0.25;
	float s = smoothstep(-w * 0.5, w * 0.5, d);
	// where a pixel spans most of a stripe pair (a grazing rim, a tight corner seen edge on) the stripes cannot be
	// drawn: they fade to their mean grey instead of aliasing into a dotted line
	s = mix(s, 0.5, smoothstep(0.25, 0.6, w));
	vec3 c = mix(dark.rgb, light.rgb, s);
	// the inside of the open underside reads grey, never as stripes
	ALBEDO = FRONT_FACING ? c : vec3(0.18);
}
