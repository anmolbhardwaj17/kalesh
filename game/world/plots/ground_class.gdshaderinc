// The ground class grid of the whole map (P2-471, game/world/plots/ground_class.gd): one byte a 10 m cell, the class
// of the open ground outside the pilot's plots cover image. Codes (tools/bake/areas/groundclass.ts GROUND_CLASSES):
// 0 built (dusty earth, broken paving), 1 lawn, 2 the Ridge floor (dry leaves, stone, red earth), 3 river sand and
// silt, 4 dry grass, 5 airside grass, 6 the apron. Shared by ground_cover.gdshader (the near ground) and
// far_lod.gdshader (the far rings' bare ground), so the two read the same cover and the same mean colour.
uniform sampler2D gc_tex : filter_nearest, repeat_disable;
// x0, z0 of the grid's corner in world metres, its width and height in metres
uniform vec4 gc_rect = vec4(0.0, 0.0, 1.0, 1.0);
uniform bool gc_on = false;
// the pilot's plots cover image rect (x0, z0, width m, height m): its own ground wins there (the far rings keep theirs)
uniform vec4 gc_keep = vec4(0.0);

bool gc_kept(vec2 p) {
	vec2 u = (p - gc_keep.xy) / max(gc_keep.zw, vec2(1e-3));
	return gc_keep.z > 0.0 && u.x >= 0.0 && u.y >= 0.0 && u.x <= 1.0 && u.y <= 1.0;
}

const int GC_BUILT = 0;
const int GC_LAWN = 1;
const int GC_RIDGE = 2;
const int GC_SAND = 3;
const int GC_DRY = 4;
const int GC_AIRSIDE = 5;
const int GC_APRON = 6;

int gc_fetch(ivec2 c, ivec2 n) {
	return int(texelFetch(gc_tex, clamp(c, ivec2(0), n - 1), 0).r * 255.0 + 0.5);
}

// the class weights at a world point, classes 0 to 3 in `a`, 4 to 6 in `b` (sum 1): a bilinear blend of the four
// cells round the point, so a class line is a 10 m soft ramp (the belts of the zone map are a dither of cells, which
// this turns into patches). `p` is the world xz, already jittered by the caller where it wants ragged edges.
void gc_weights(vec2 p, out vec4 a, out vec4 b) {
	ivec2 n = textureSize(gc_tex, 0);
	vec2 cell = gc_rect.zw / vec2(n);
	vec2 g = (p - gc_rect.xy) / cell - 0.5;
	vec2 f = fract(g);
	ivec2 c = ivec2(floor(g));
	a = vec4(0.0);
	b = vec4(0.0);
	float w[4] = float[4]((1.0 - f.x) * (1.0 - f.y), f.x * (1.0 - f.y), (1.0 - f.x) * f.y, f.x * f.y);
	ivec2 o[4] = ivec2[4](ivec2(0, 0), ivec2(1, 0), ivec2(0, 1), ivec2(1, 1));
	for (int i = 0; i < 4; i++) {
		int k = gc_fetch(c + o[i], n);
		a += w[i] * vec4(equal(ivec4(k), ivec4(0, 1, 2, 3)));
		b += w[i] * vec4(equal(ivec4(k), ivec4(4, 5, 6, 7)));
	}
}

// the main colour of each class (linear, before the look's 0.55 exposure gain): the near ground builds its cover
// round it and the far rings draw it flat, so both read the same tone from 120 m
vec3 gc_base(int k) {
	if (k == GC_LAWN) return pow(vec3(0.43, 0.46, 0.29), vec3(2.2));
	if (k == GC_RIDGE) return pow(vec3(0.47, 0.43, 0.35), vec3(2.2));
	if (k == GC_SAND) return pow(vec3(0.64, 0.59, 0.49), vec3(2.2));
	if (k == GC_DRY) return pow(vec3(0.56, 0.52, 0.37), vec3(2.2));
	if (k == GC_AIRSIDE) return pow(vec3(0.5, 0.5, 0.34), vec3(2.2));
	if (k == GC_APRON) return pow(vec3(0.6, 0.59, 0.56), vec3(2.2));
	return pow(vec3(0.55, 0.49, 0.4), vec3(2.2));
}

vec3 gc_mean(vec4 a, vec4 b) {
	return gc_base(0) * a.x + gc_base(1) * a.y + gc_base(2) * a.z + gc_base(3) * a.w + gc_base(4) * b.x + gc_base(5) * b.y + gc_base(6) * b.z;
}
