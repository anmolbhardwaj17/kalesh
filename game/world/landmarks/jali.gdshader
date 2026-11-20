// A carved stone jali of the landmark kit (P2-298, the Lal Mandir's arches and the Lal Qila metro lodge; the critic:
// "the jali is a regular square grid"): drawn on a flat screen (parts_fill.gd `jali`) whose UV is metres in the arch's
// frame (x along, y up), offset by 100 m per pattern, and whose vertex colour is the stone. Four carved patterns of
// Mughal and Jain screens, each in cells about 15 cm across:
//   0  eight-pointed stars (two squares crossed) with small diamonds between them;
//   1  cusped quatrefoils, each lobe a round arch, on a square grid;
//   2  six-pointed stars on a hexagonal grid;
//   3  interlaced circles, the stone a ring round every cell and its corners (the lens holes between them).
// The screen is 5 cm of stone: a hole shows its own wall (marched through that depth along the view ray), the arrises
// of the stone are rounded into the light (a normal from the carving's height), dust and soot sit in the cuts, and the
// holes are cut out per pixel (alpha scissor), so the light through them falls on the floor behind. Far off, where a
// cell is a few pixels, the screen is its mean (stone and dark) with no holes, so it never shimmers.
shader_type spatial;
render_mode blend_mix, depth_draw_opaque, cull_back, diffuse_burley, specular_schlick_ggx;

// the cell of the pattern (m) and the half width of the stone between two holes, as a share of the cell
uniform float cell = 0.15;
uniform float depth = 0.035;

varying vec3 v_w;

void vertex() {
	v_w = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

float hash(vec2 p) {
	return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float vnoise(vec2 p) {
	vec2 i = floor(p);
	vec2 f = fract(p);
	vec2 u = f * f * (3.0 - 2.0 * f);
	return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}

// the signed distance (cell units) to the stone: under 0 inside a hole, over 0 in the stone
float sd_box(vec2 q, float r) {
	vec2 d = abs(q) - vec2(r);
	return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
}

float star8(vec2 q, float r) {
	float a = sd_box(q, r);
	vec2 q2 = vec2(q.x + q.y, q.x - q.y) * 0.70710678;
	float b = sd_box(q2, r);
	return min(a, b);
}

float star6(vec2 q, float r) {
	// two triangles (a hexagram): the union of an up and a down equilateral triangle
	float k = 1.7320508;
	vec2 p = q;
	float t1;
	{
		vec2 a = p;
		a.x = abs(a.x) - r;
		a.y = a.y + r / k;
		if (a.x + k * a.y > 0.0) {
			a = vec2(a.x - k * a.y, -k * a.x - a.y) / 2.0;
		}
		a.x -= clamp(a.x, -2.0 * r, 0.0);
		t1 = -length(a) * sign(a.y);
	}
	float t2;
	{
		vec2 a = vec2(p.x, -p.y);
		a.x = abs(a.x) - r;
		a.y = a.y + r / k;
		if (a.x + k * a.y > 0.0) {
			a = vec2(a.x - k * a.y, -k * a.x - a.y) / 2.0;
		}
		a.x -= clamp(a.x, -2.0 * r, 0.0);
		t2 = -length(a) * sign(a.y);
	}
	return min(t1, t2);
}

// the hole field of a pattern at q (cell units): under 0 in a hole
float holes(vec2 q, int pat) {
	if (pat == 0) {
		vec2 f = fract(q) - 0.5;
		float s = star8(f, 0.27);
		// a small diamond where four cells meet
		vec2 c = fract(q) - 0.5;
		vec2 cc = 0.5 - abs(c);
		float dia = (cc.x + cc.y) * 0.70710678 - 0.085;
		return min(s, dia);
	} else if (pat == 1) {
		vec2 f = fract(q) - 0.5;
		// four lobes round the centre and the square between them
		float r = 0.17;
		float o = 0.15;
		float l = min(min(length(f - vec2(o, 0.0)), length(f + vec2(o, 0.0))), min(length(f - vec2(0.0, o)), length(f + vec2(0.0, o)))) - r;
		return min(l, sd_box(f, 0.15));
	} else if (pat == 2) {
		// a hexagonal grid: two offset rectangular lattices, the nearer centre wins
		vec2 s = vec2(1.0, 1.7320508);
		vec2 a = mod(q, s) - s * 0.5;
		vec2 b = mod(q - s * 0.5, s) - s * 0.5;
		vec2 f = dot(a, a) < dot(b, b) ? a : b;
		return star6(f, 0.25);
	}
	// interlaced circles: a ring of stone round every cell centre and every corner; holes where no ring is
	vec2 f = fract(q) - 0.5;
	vec2 g = fract(q + 0.5) - 0.5;
	float ring = min(abs(length(f) - 0.5), abs(length(g) - 0.5));
	return -(ring - 0.06) - 0.0001;
}

void fragment() {
	int pat = int(floor(UV.x / 100.0 + 0.001));
	vec2 m = vec2(UV.x - float(pat) * 100.0, UV.y);
	pat = pat % 4;
	vec2 q = m / cell;
	vec2 fq = fwidth(q);
	// (the mean of the two axes: seen at a slant one axis squeezes, and the worst one alone turned whole screens 10 m
	// off into flat panels)
	float fpx = (fq.x + fq.y) * 0.5;
	// a cell under about 4 pixels: no holes, the screen's mean (stone with the dark of the holes in it)
	float far = smoothstep(0.16, 0.3, fpx);
	vec3 stone = pow(COLOR.rgb, vec3(2.2));
	float d = holes(q, pat);
	float aa = max(fpx, 0.002);
	float solid = smoothstep(-aa, aa, d);
	// the carving: rounded arrises (height 0 at the cut, 1 a quarter cell in)
	float hgt = smoothstep(0.0, 0.12, d);
	vec3 col = stone;
	float side = 0.0;
	if (far < 0.99 && solid < 0.5) {
		// a hole: march the view ray through the screen's depth; stone on the way is the hole's own wall
		vec3 dp1 = dFdx(VERTEX);
		vec3 dp2 = dFdy(VERTEX);
		vec2 du1 = dFdx(m);
		vec2 du2 = dFdy(m);
		vec3 nn = normalize(NORMAL);
		vec3 p2 = cross(dp2, nn);
		vec3 p1 = cross(nn, dp1);
		vec3 t = p2 * du1.x + p1 * du2.x;
		vec3 b = p2 * du1.y + p1 * du2.y;
		float inv = inversesqrt(max(max(dot(t, t), dot(b, b)), 1e-12));
		t *= inv;
		b *= inv;
		vec3 v = -VIEW;
		float vz = max(-dot(v, nn), 0.15);
		vec2 step_m = vec2(dot(v, t), dot(v, b)) / vz * depth;
		for (int i = 1; i <= 4; i++) {
			float k = float(i) / 4.0;
			if (holes((m + step_m * k) / cell, pat) > 0.0) {
				side = 1.0 - k * 0.6;
				break;
			}
		}
		if (side <= 0.0) {
			discard;
		}
		hgt = 0.0;
	}
	// the stone: its grain, a tone wandering over the screen, dust on the sills of the holes (the cut faces up), soot
	// and grime held deep in the cuts; the hole's wall in its own shade
	float grain = vnoise(v_w.xy * 90.0 + v_w.z * 37.0) * 0.6 + vnoise(v_w.xz * 23.0 + v_w.y * 11.0) * 0.4;
	float wander = vnoise(m * 1.7 + float(pat) * 7.0);
	col *= 0.86 + grain * 0.22 + (wander - 0.5) * 0.16;
	float cut = 1.0 - hgt;
	col = mix(col, col * 0.55 + vec3(0.012, 0.01, 0.008), cut * 0.55 * (1.0 - far));
	if (side > 0.0) {
		col = stone * (0.12 + 0.25 * side) * (0.85 + grain * 0.2);
	}
	// far: the mean of stone and the dark of the openings behind
	col = mix(col, stone * 0.36, far);
	// the rounded arrises: the height's slope tips the normal
	vec2 gq = vec2(dFdx(hgt), dFdy(hgt));
	vec3 nrm = NORMAL;
	if (side <= 0.0 && far < 0.99) {
		vec3 dx = dFdx(VERTEX);
		vec3 dy = dFdy(VERTEX);
		float k = 0.012 / max(length(dx) + length(dy), 1e-5);
		nrm = normalize(NORMAL - (normalize(dx + 1e-6) * gq.x + normalize(dy + 1e-6) * gq.y) * clamp(k, 0.0, 6.0) * (1.0 - far));
	}
	NORMAL = nrm;
	ALBEDO = col;
	ROUGHNESS = 0.88 + cut * 0.08;
	METALLIC = 0.0;
}
