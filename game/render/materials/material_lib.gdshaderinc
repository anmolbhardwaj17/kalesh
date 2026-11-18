// The material library's shared shader layer (P2-083). Every world shader that wants the library's masks includes
// this file and declares nothing else: one noise texture (kit_noise.png: fbm in red, value noise in alpha, set by
// material_library.gd as `lib_noise`), the planar frame of a surface in metres (fixed texel density: patterns are
// life size, never stretched to fit), and the wear masks the library asks of every material (materials.json):
//   contact   grime where a surface meets another (height over the seam or distance to it, ragged top)
//   edge      wear on exposed corners (from how fast the normal turns across a pixel: bevels and chamfers)
//   streak    rain runs down walls
//   dust      dust settled on up-facing faces
//   stain     big soft blotches (damp, oil), small spots (gum, paan)
//   variation tone shifts between repeated pieces
// and the depth layer: a normal from a height in metres by screen derivatives (lib_bump).
// Rules that hold here (knowledge/rendering-and-look.md): per-pixel noise comes from the texture, hashes only per
// cell and from integers; fine detail fades to its mean with distance (`near`); 8-bit noise thresholds are at least
// 0.02 wide.

// (guarded: a shader may reach this file through two includes)
#ifndef MATERIAL_LIB_INC
#define MATERIAL_LIB_INC

uniform sampler2D lib_noise : filter_linear_mipmap, repeat_enable;
// 0 by day, 1 at full night (stylised_b.gd light_environment)
global uniform float kit_night;

const vec3 LIB_DUST = vec3(0.215, 0.17, 0.118);
const vec3 LIB_GRIME = vec3(0.035, 0.031, 0.027);

// an integer hash of a cell id (safe at world scale)
float lib_hash(vec2 cell) {
	ivec2 q = ivec2(floor(cell));
	uint h = uint(q.x) * 374761393u + uint(q.y) * 668265263u;
	h = (h ^ (h >> 13u)) * 1274126177u;
	return float((h ^ (h >> 16u)) & 65535u) / 65535.0;
}

// value noise, one cell a metre at scale 1
float lib_vn(vec2 p) {
	return texture(lib_noise, p * (1.0 / 64.0)).a;
}

// fbm, its largest feature about a metre at scale 1
float lib_fbm(vec2 p) {
	return texture(lib_noise, p * (1.0 / 64.0)).r;
}

// The planar frame of a surface in metres. Tops and undersides: the world ground plane (`w`, world normal `n`), so a
// floor runs on across tiles. Walls: along the wall and up, the along axis from the mesh's own position and normal
// (`l`, `nl`: exact on a flat face and steady round a post; a world position times a direction that turns with the
// normal jumps by metres per pixel on a curved face) plus `seed`, a number per instance, so repeated pieces differ.
vec2 lib_frame(vec3 w, vec3 n, vec3 l, vec3 nl, float seed) {
	if (abs(n.y) > 0.7) {
		return w.xz;
	}
	vec2 t = normalize(vec2(nl.z, -nl.x) + vec2(1e-5, 0.0));
	// round a post or a drum the along axis stands still (the position turns with the normal): the angle of the normal
	// carries the pattern round it (about 12 cm a radian; on a flat face it is one offset, so faces differ)
	return vec2(dot(l.xz, t) + atan(nl.z, nl.x) * 0.12 + seed, w.y);
}

// The seed of an instance from its origin in the world (MODEL_MATRIX[3].xyz): 0..64 m.
float lib_seed(vec3 origin) {
	return fract(dot(origin, vec3(0.137, 0.071, 0.113))) * 64.0;
}

// A grid of pieces `size` metres in running bond (`bond` 0.5) or stack bond (0): x the joint mask (1 in a joint of
// width `joint` metres), y a draw per piece, zw the piece's cell id.
vec4 lib_pieces(vec2 p, vec2 size, float joint, float bond) {
	vec2 q = p / size;
	q.x += step(1.0, mod(floor(q.y), 2.0)) * bond;
	vec2 f = fract(q);
	vec2 cell = floor(q);
	vec2 d = min(f, 1.0 - f) * size;
	float j = 1.0 - smoothstep(joint * 0.5, joint, min(d.x, d.y));
	return vec4(j, lib_hash(cell + 17.0), cell);
}

// The share of a pixel that a train of lines covers (P2-083 fix round): lines `w` periods wide centred on every whole
// `x` (x in periods), seen through a pixel `fx` periods wide. The box filter of the pulse train (the integral of the
// train over the pixel, after Inigo Quilez "filterable procedurals"): a line sharper than a pixel is soft, never a
// stair, and once the period is under a pixel the result is the line's mean cover `w`, so nothing aliases into
// speckle. `soft` (periods) is the least filter width: a joint is never a razor up close.
float lib_lines(float x, float w, float fx, float soft) {
	float f = max(fx, soft);
	float a = x + 0.5 * w - 0.5 * f;
	float b = a + f;
	float fa = floor(a) * w + min(fract(a), w);
	float fb = floor(b) * w + min(fract(b), w);
	return clamp((fb - fa) / f, 0.0, 1.0);
}

// lib_pieces with the joints filtered by the pixel's footprint `fw` (metres a pixel along each axis of `p`): x the
// joint cover (its mean far away), y a draw per piece, zw the piece's cell id.
vec4 lib_pieces_f(vec2 p, vec2 size, float joint, float bond, vec2 fw) {
	vec2 q = p / size;
	float row = floor(q.y);
	q.x += step(1.0, mod(row, 2.0)) * bond;
	vec2 jw = joint / size;
	vec2 fq = fw / size;
	float jx = lib_lines(q.x, jw.x, fq.x, jw.x * 0.6);
	float jy = lib_lines(q.y, jw.y, fq.y, jw.y * 0.6);
	vec2 cell = floor(q);
	return vec4(1.0 - (1.0 - jx) * (1.0 - jy), lib_hash(cell + 17.0), cell);
}

// How much of a per-piece draw (a tone, a crack, a replaced piece) still shows for pieces `size` metres seen through a
// pixel `fw` metres: 1 while a piece spans four pixels or more, 0 under about two (where one draw per piece turns into
// a dither of pixels; a piece of three pixels still reads as a coursed wall at 150 m, cp_park_d15).
float lib_piece_fade(vec2 size, vec2 fw) {
	vec2 r = fw / size;
	return 1.0 - smoothstep(0.25, 0.55, max(r.x, r.y));
}

// Contact grime: `d` metres from the seam (height over the ground for a wall, distance to the wall or kerb for a
// floor), reaching `reach` metres with a ragged, uneven top; 0..1.
float lib_contact(float d, float reach, vec2 p) {
	float rag = lib_fbm(p * vec2(0.7, 0.35) + 5.0);
	float top = reach * (0.45 + rag * 1.1);
	return (1.0 - smoothstep(top * 0.15, top, d)) * (0.55 + 0.45 * lib_vn(p * 1.7 + 3.0));
}

// Rain runs on a wall frame `p` (x along, y up): thin vertical streaks, each its own length; 0..1.
float lib_streak(vec2 p) {
	float col = lib_vn(vec2(p.x * 5.0, 3.0));
	float run = lib_fbm(vec2(p.x * 2.3, p.y * 0.12 + col * 4.0));
	return smoothstep(0.52, 0.72, run) * smoothstep(0.35, 0.6, col);
}

// Edge wear: 1 where the surface turns a corner inside about a pixel (a chamfer, a rounded edge, a mesh corner with
// shared normals), from the world normal's screen derivatives. Flat faces give 0, so it costs nothing to call there.
float lib_edge(vec3 n, float dist) {
	float c = length(fwidth(n));
	// a pixel covers more surface far away: scale to about a centimetre of turn
	return smoothstep(0.08, 0.5, c / max(dist * 0.012, 0.02)) * (1.0 - smoothstep(20.0, 45.0, dist));
}

// A bump from a height `h` (metres, already scaled) on the normal `n` at position `wp`, both in one space, by screen
// derivatives (Mikkelsen 2010).
vec3 lib_bump(vec3 n, vec3 wp, float h) {
	vec3 dpx = dFdx(wp);
	vec3 dpy = dFdy(wp);
	vec3 r1 = cross(dpy, n);
	vec3 r2 = cross(n, dpx);
	float det = dot(dpx, r1);
	vec3 grad = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
	return abs(det) > 1e-12 ? normalize(abs(det) * n - grad) : n;
}

float lib_luma(vec3 c) {
	return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

// The night tone of a light matt surface (stylised_b.gd night_flat: darker and half way to a cool grey of its own
// luma between the lamp pools; dark and the brightest colours keep theirs).
vec3 lib_night(vec3 c) {
	float l = lib_luma(c);
	float k = smoothstep(0.05, 0.12, l) * (1.0 - smoothstep(0.27, 0.33, l)) * kit_night;
	vec3 o = mix(c, vec3(l * 0.92, l, l * 1.12), 0.5 * k);
	return o * mix(1.0, 0.76, k);
}

#endif
