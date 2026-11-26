// The dent bake (P2-336 round 2, damage/dent_bake.gd): run once when the dent field changes, never per frame. One
// fragment a texel of the car's dent texture (dent_bake.gd lays it out, `width` texels a row):
// - texels 0 .. n_slots - 1, one a body vertex (its slot, CUSTOM1 of the body meshes): the vertex's move, the field's
//   sum at its point (pos_tex: the point in the dents' frame, w its dent weight), held to 0.12 m, times its weight;
//   stored as move / 0.24 + 0.5 with alpha 1 (a texel never baked reads alpha 0: no move). The same sum as
//   dent_field.gd field() and offset(), so a probe reads back what is drawn. P2-465 round 2: a push's stiff shoulder
//   (dent_field.gd shoulder()), its kinked creases and its tent (the folds of a face the push runs along) along the vertex's normal
//   (nrm_tex, out of the body and shared by the split vertices of a corner); the numbers are dent_field.gd's FOLD, RISE,
//   SHOULDER and TENT_*.
// - the texels after: one a cell of the dent grid over the car (grid_d cells of grid_cell m from grid_o): the four
//   dents that reach the cell most (a ball of the dent's radius, a scraped dent's stretched along its scrape), their
//   index + 1 over 32 (0: none). The body's pixels evaluate only those (vehicle_p.gdshader dent_slope).
shader_type canvas_item;
render_mode blend_disabled, unshaded;

uniform sampler2D pos_tex : filter_nearest, repeat_disable;
uniform sampler2D nrm_tex : filter_nearest, repeat_disable;
uniform int width = 2048;
uniform int n_slots = 0;
uniform int dent_n = 0;
uniform vec4 dent_a[16];
uniform vec4 dent_b[16];
uniform vec4 dent_c[16];
uniform vec4 dent_d[16];
uniform vec4 dent_e[16];
uniform vec3 grid_o = vec3(0.0);
uniform float grid_cell = 0.12;
uniform ivec3 grid_d = ivec3(1);

void fragment() {
	ivec2 t = ivec2(FRAGCOORD.xy);
	int idx = t.y * width + t.x;
	if (idx < n_slots) {
		vec4 p = texelFetch(pos_tex, t, 0);
		vec3 n = texelFetch(nrm_tex, t, 0).xyz;
		bool use_n = dot(n, n) > 0.25;
		vec3 off = vec3(0.0);
		float bk_sum = 0.0;
		float q_sum = 0.0;
		float tent = 0.0;
		if (p.w > 0.0) {
			for (int i = 0; i < 16; i++) {
				if (i >= dent_n) {
					break;
				}
				vec4 a = dent_a[i];
				vec3 d = p.xyz - a.xyz;
				float s = dot(d, d) * a.w;
				if (s < 1.0) {
					float k = 1.0 - s;
					float sc = dent_c[i].w;
					vec4 b = dent_b[i];
					float e = clamp((s - 0.45) * 1.8182, 0.0, 1.0);
					float h = b.w * mix(1.0 - e * e * (3.0 - 2.0 * e), k * k, sc);
					off += b.xyz * h;
					if (use_n && sc < 1.0) {
						vec4 fw = dent_d[i];
						vec4 fe = dent_e[i];
						float v = dot(d, fe.xyz) + fe.w;
						float sv = sin(v);
						float u = dot(d, fw.xyz) + fw.w + 1.6 * sv;
						float f = fract(u * 0.15915494);
						float tw = f < 0.3 ? f * (2.0 / 0.3) - 1.0 : 1.0 - (f - 0.3) * (2.0 / 0.7);
						float am = 0.6 + 0.4 * cos(v);
						float hk = h * k;
						float q = hk * hk + 1e-12;
						bk_sum += 1.3 * (1.0 - sc) * hk * tw * 0.4 * am * q;
						q_sum += q;
						float x = (s - 0.35 - 0.12 * sv) / 0.3;
						if (abs(x) < 1.0) {
							tent += 0.5 * b.w * (1.0 - abs(dot(b.xyz, n))) * (1.0 - sc) * (1.0 - abs(x)) * (1.0 - abs(x));
						}
					}
				}
			}
			off += n * (tent - (q_sum > 0.0 ? bk_sum / q_sum : 0.0));
			float l = length(off);
			off = (l > 0.12 ? off * (0.12 / l) : off) * p.w;
		}
		COLOR = vec4(off / 0.24 + 0.5, 1.0);
	} else {
		int c = idx - n_slots;
		int gx = grid_d.x;
		int gy = grid_d.y;
		ivec3 g = ivec3(c % gx, (c / gx) % gy, c / (gx * gy));
		vec3 centre = grid_o + (vec3(g) + 0.5) * grid_cell;
		float h = grid_cell * 0.8661;
		vec4 ids = vec4(0.0);
		vec4 sc = vec4(-1.0);
		if (g.z < grid_d.z) {
			for (int i = 0; i < 16; i++) {
				if (i >= dent_n) {
					break;
				}
				vec4 a = dent_a[i];
				float r = inversesqrt(max(a.w, 1e-6));
				vec3 d = centre - a.xyz;
				float ball = length(d);
				float near = ball;
				vec4 cc = dent_c[i];
				if (cc.w > 0.0) {
					vec3 e = d - cc.xyz * dot(d, cc.xyz) * (1.0 - 1.0 / (1.0 + 1.5 * cc.w));
					near = min(near, length(e));
				}
				if (near < r + h) {
					// how much it reaches the cell: its depth, less towards its edge; a dent whose ball (its push, the
					// slope) reaches the cell comes before one whose scrape streaks only do
					float s = dent_b[i].w * (1.0 - near / (r + h)) + 1e-5 + (ball < r + h ? 1.0 : 0.0);
					float v = float(i + 1) / 32.0;
					// keep the four that reach most, the strongest first
					if (s > sc.x) {
						sc = vec4(s, sc.xyz);
						ids = vec4(v, ids.xyz);
					} else if (s > sc.y) {
						sc = vec4(sc.x, s, sc.yz);
						ids = vec4(ids.x, v, ids.yz);
					} else if (s > sc.z) {
						sc.zw = vec2(s, sc.z);
						ids.zw = vec2(v, ids.z);
					} else if (s > sc.w) {
						sc.w = s;
						ids.w = v;
					}
				}
			}
		}
		COLOR = ids;
	}
}
