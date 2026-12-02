// Platform car body material (P2-329, harness/design/VEHICLE_PLATFORM.md section 8 "Format"): a copy of
// vehicle_b.gdshader at 8c0cc623 (that file is not touched while the golden street is judged; one shared include for
// both comes after the golden gate, P2-347) plus:
// - CUSTOM0, four bytes per vertex: part id (1..254; 0 is no part, as on the running gear's meshes), dent weight (0 on
//   glass, lamps and near hinges; dents come in a later task), nearness to a panel edge (paint chips start there) and
//   the lamp role of a lamp vertex (1 low beam, 2 high beam, 3 tail and brake, 4 reverse, 5 indicator, 6 fog, 7 brake
//   only: a high stop lamp or the brake section of a tail lamp, P2-341).
// - The part mask `part_hide`: bit (id % 30) of word (id / 30) set collapses that part's vertices to one point, so a
//   part drawn as its own node (open, hanging, falling) leaves no second copy in the merged body mesh.
// - Classes 9 (second paint: cladding and bumpers a mod may recolour, `paint2`) and 11 (rim, `rim_tint`); alpha 0 keeps
//   the vertex colour. Classes 0 to 8 and 10 keep their meaning.
// - Lamp states (`lamps_live`, the player's car): low beam from the kit_night global unless `lamp_low` is 0 or more,
//   high beam, brake, reverse and hazard from the vehicle. Without lamps_live the head and tail lamps light at night
//   as vehicle_b does. By day no lamp glows unless the car asks for it.
// - `lamp_mask` (P2-341, an imported file's lamps): a lamp unit of a model file is one node of many pieces (housing,
//   bezel, bowls, the LED); only its light pieces glow, by the file's own colour (`lamp_lit`), so a lit head lamp reads
//   as its projectors and strip against a dark housing, never one white blob. Code lamps (parts/lamp.gd) keep it off.
// - `zebra`: the stripe test of section 8 (paint reflects horizontal stripes of the sky; the bay_zebra_* views).
// - `cabin_fill` (P2-455): the daylight through the glass on the interior (class 4), lighter on the faces that look
//   up, so the seats and dash read as shapes behind the glass by day.
// - Dents (P2-336, damage/dent_field.gd and dent_bake.gd, VEHICLE_PLATFORM.md section 11): worked out once, when the
//   field changes, into the car's dent texture `dent_vtx` (dent_bake.gdshader), never per frame. The vertex stage
//   fetches its move by its slot (CUSTOM1: slot + 1, 0 none; the move is the field's sum at the vertex, held to 0.12 m,
//   times its dent weight CUSTOM0.g: the part's max dent over 0.12, 0 on glass, lamps and hinges, so no vertex goes past
//   its part's cap). The pixel stage fetches the cell of the dent grid it is in (the same texture past the vertices'
//   texels: the four dents that reach the cell most) and evaluates only those, from the uniform arrays (`dent_a` centre
//   and 1 / radius squared, `dent_b` push direction and depth, `dent_c` scrape direction and amount, `dent_d` the folds'
//   wave; in the body mesh's frame; a part apart adds its pivot, the instance uniform `dent_shift`): the normal bent by
//   the field's analytic slope, the push and the folds across the dent (along a scrape on a scraped one; where dents
//   overlap each one's folds count by its share, so crossing folds never add up to a zig-zag), chipped paint to primer
//   and bare metal where it is deep, on a fold's ridge and at panel edges (CUSTOM0.b), streaks along a scrape, pale
//   scuffs on plastic and a painted bumper chipped to black. A pixel in an empty cell does nothing more, and dent_n 0
//   (an undamaged car, every traffic car today) skips it all, the fetches too.
// - P2-465: only the parts a dent reaches (`dent_parts`, set with the field: dent_bake.gd part_mask) fetch their moves
//   and shade dents, and a vertex of no dent weight never fetches.
// - P2-465 round 2: the shape of bent metal, in the bake (the vertices move: the silhouette breaks) and the pixels
//   alike (dent_slope): a stiff shoulder, kinked creases with sharp fold lines, and a tent ridge where the push runs
//   along a face (the bonnet buckles up, the wings out); the creases and the tent move a vertex along its normal (the
//   bake's normal texture). Chips flake off along the fold lines and worked edges, ragged, with a dark lifted rim, the
//   pale primer inside and bare steel in the bigger ones.
// - P2-467: a scrape is the paint still showing between gouges (a dark lip, primer, bright rubbed steel in the deeper
//   middle; they read at chase range), fine pale scratches and grey rubber patches, with flakes lifted at its edge; the
//   chips' middles are bright rubbed steel; only the fold lines craze, so a tent stays glossy paint.
// - P2-467 round 2 (photo 07 beside): marks read by contrast and shape, not brightness: on a light or mid grey paint the
//   gouges and flakes are a mid grey primer under half the paint's value with a dark lip and a dark dull steel middle,
//   on a dark or coloured paint a pale primer and bright steel; the scrape's band flakes along its harder rubbed parts;
//   a crease's steep face and the tent's inner face are dark (less sky), the ridge a thin bright line, and bent paint
//   takes a metallic paint's sheen, so a tent turned to the low sun no longer goes white like a card.
// The vehicle_b notes follow.
// Vehicle body material (P2-054), stylised B: one material per vehicle body. The build (tools/vehicles/build.mjs) bakes
// each part's colour into COLOR (sRGB encoded: Godot keeps vertex colour in 8 bits) or an atlas cell (UV), its class into UV2.x and ambient occlusion into UV2.y.
// UV2.x adds 32 when the part is cut out by the atlas alpha (a lattice, a mesh panel; near only, where the atlas draws)
// and 16 when the part is textured: near the camera it draws the atlas (the colour factor is baked into the
// cell), past about 16 m and on LOD1 and beyond only COLOR, which holds the texture's colour around each vertex.
// Classes: 0 paint, 1 trim, 2 dark, 3 metal, 4 interior, 5 head lamp, 6 tail lamp, 7 amber lamp, 8 plate, 10 tyre.
// Paint is repainted to `paint` (alpha 0 keeps the model's own) relative to `paint_ref`, the model's mean paint
// luminance. Detail: a fine grain on every surface. Wear (P2-096, 0..1 per vehicle; every street vehicle has some):
// dust settled on the bonnet, roof and boot, a dust band on the lower body and sills, grime in the creases (low
// occlusion), rain streaks down the sides, duller paint, and near the camera small dents (a bump from screen
// derivatives on the paint). All from object space noise, no textures.
// Back faces: the build adds a flipped copy of a double-sided part where its back is seen from outside. Any other back
// face seen near (through a shut line or a gap into a stripped engine bay) draws near black, like a shadowed cavity;
// past about 13 m (LOD1 and beyond, where simplification opens small gaps) it draws lit like the front, so a gap
// closes over in the body colour instead of a black hole (P2-096). An interior part's back face is not drawn (a roof
// liner must not show through the roof).
// Parked MultiMesh (P2-096, `per_instance`): paint and wear come per instance from INSTANCE_CUSTOM (rgb paint, a < 0
// keeps the model's own colours; |a| - 1 is the wear), so one MultiMesh draws many paints.
// Lamps light at night from the kit_night global. Works on MeshInstance3D and MultiMesh alike (no instance uniforms).
shader_type spatial;
render_mode cull_disabled;

uniform sampler2D atlas : source_color, filter_linear_mipmap_anisotropic, repeat_disable;
uniform bool use_atlas = false;
uniform vec4 paint : source_color = vec4(0.0);
uniform float paint_ref = 0.4;
uniform float wear : hint_range(0.0, 1.0) = 0.0;
uniform bool per_instance = false;
global uniform float kit_night;
uniform ivec4 part_hide = ivec4(0);
uniform vec4 paint2 : source_color = vec4(0.0);
uniform vec4 rim_tint : source_color = vec4(0.0);
// The build sheet's paint finish (P2-343): 0 solid (the gloss as before), 1 metallic (a flake sheen), 2 matt.
uniform int paint_finish = 0;
uniform bool lamps_live = false;
// (P2-769) a traffic car whose file gives its head lamps no light piece (one flat grey, the Desire's): the share of the
// head lamp light every low beam piece gives at night, so the lamp reads lit; 0 keeps the light pieces alone
// (pack_models.gd head_floor; the file's re-export, BLENDER_TASKS.md E3, ends it)
uniform float head_floor = 0.0;
uniform float lamp_low = -1.0;
uniform float lamp_high = 0.0;
uniform float lamp_brake = 0.0;
uniform float lamp_reverse = 0.0;
uniform float lamp_hazard = 0.0;
uniform float lamp_fog = 0.0;
// the indicators (P2-634, platform/indicators.gd): the left and right lamps' lit share this frame, the blink already in
// it (the car's script blinks them on the sim clock, so the relay tick and the lamp agree); a role 5 lamp is left or right
// by its side of the body (x < 0 left, in the body's frame: a part apart adds its pivot, dent_shift)
uniform float lamp_ind_l = 0.0;
uniform float lamp_ind_r = 0.0;
uniform bool zebra = false;
uniform bool lamp_mask = false;
// the cabin's daylight share (P2-455): an interior vertex (class 4) adds its colour times this, by how much it looks up
uniform float cabin_fill = 0.5;
// the dents (P2-336): see the header
// a dead lamp (P2-337, damage/breaking_parts.gd): bit (id % 30) of word (id / 30), as part_hide: no glow
uniform ivec4 part_dead = ivec4(0);
// a flat tyre (P2-338, damage/wheel_damage.gd): on a wheel's mesh, xyz the way down in the mesh's own (spinning)
// frame, w the hub to ground distance it is squashed to (0: round); the tread under it is pressed flat and bulges out
instance uniform vec4 tyre_flat = vec4(0.0);
varying float v_dead;
uniform int dent_n = 0;
// the dent field, one entry a dent (dent_field.gd uniforms): a (centre, 1 / radius squared), b (push direction, depth),
// c (scrape direction, amount), d (the folds' wave vector, phase)
uniform vec4 dent_a[16];
uniform vec4 dent_b[16];
uniform vec4 dent_c[16];
uniform vec4 dent_d[16];
// the second wave of a dent's creases (P2-465): it bends the crease lines and fades them in and out along their length
uniform vec4 dent_e[16];
// the parts a dent reaches (P2-465, dent_bake.gd part_mask): bit (id % 30) of word (id / 30), as part_hide
uniform ivec4 dent_parts = ivec4(0);
instance uniform vec3 dent_shift = vec3(0.0);
// the baked dent texture (dent_bake.gd): dent_w texels a row, the vertices' moves, then from dent_cells0 the grid's cells
// (dent_gd cells of 1 / dent_gi m from dent_go, x fastest)
uniform sampler2D dent_vtx : filter_nearest, repeat_disable;
uniform int dent_w = 2048;
uniform int dent_cells0 = 0;
uniform vec3 dent_go = vec3(0.0);
uniform float dent_gi = 8.333;
uniform ivec3 dent_gd = ivec3(1);
// the dents' noise (P2-465, dent_bake.gd noise_tex): 32 cubed random values, filtered, repeating
uniform sampler3D dent_noise : filter_linear, repeat_enable;
// a probe switch (car('dents', {view})): bits 1 no move, 2 no bent normal, 4 skip the vertex block, 8 skip the pixel
// block, 16 no marks (the slope only), 32 no slope (the grid fetch only) (the cost breakdown); 64 the marks' masks
// (red the fold lines, green where chips are wanted, blue the chips), 128 the scrape's (red gouges, green its band, blue
// pale scratches)
uniform int dent_view = 0;
// the city's night glow the paint reflects low over the horizon (P2-455 round 2), linear: vehicle_p_glass's night_glow
uniform vec4 night_glow : source_color = vec4(0.22, 0.17, 0.13, 1.0);

varying float v_cls;
varying float v_tex;
varying float v_cut;
varying float v_ao;
varying vec3 v_pos;
varying vec4 v_inst;
varying float v_role;
varying float v_edge;
// the vertex colour in linear (converted once a vertex, not once a pixel: a part's vertices share their colour)
varying vec3 v_lin;
// the dents (P2-336): the vertex in the dents' frame before the move, and its dent weight
varying vec3 v_dp;
varying float v_dw;
// a number plate bent by a crush (P2-467): its pixels shade the bent grid's faces
varying float v_pb;

float hash3(vec3 p) {
	p = fract(p * 0.3183099 + 0.1);
	p *= 17.0;
	return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

float vnoise(vec3 x) {
	vec3 i = floor(x);
	vec3 f = fract(x);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
		mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}

vec3 srgb_to_lin(vec3 c) {
	return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c));
}

// The dents' noise at p (in noise cells: one random value a cell, filtered): one fetch (P2-465)
float tnoise(vec3 p) {
	return textureLod(dent_noise, p * 0.03125, 0.0).r;
}

// The dents' slope and marks at a pixel (its point before the move, its skin's normal, both in the dents' frame): the
// analytic gradient of the height the field gives along the normal, so the shading of a dent does not follow the long
// triangles of a cut panel; out: the move over 0.12 m, the strongest fold line, the scrape's direction weighted and its
// amount (on a face that looks at the push and lies along the scrape), the hollow.
// P2-465 round 2, the shape of bent metal (the same as the bake, dent_bake.gdshader, and dent_field.gd field(): its
// FOLD, RISE, SHOULDER and TENT numbers): a push is a stiff shoulder (flat in the middle, a steep smooth wall towards
// its rim; a scrape keeps its soft bowl); its creases are kinks, an uneven triangle wave (a steep short face, a long
// flat one, sharp lines between) whose lines a second wave (dent_e) bends and fades along their length; a face the push
// runs along (the bonnet, the wings and the bumper's top on a head-on) buckles out in a tent ridge across it.
vec3 dent_slope(vec3 p, vec3 n, ivec4 ids, out float dmg, out float fold, out vec4 scr, out float cav) {
	vec3 off = vec3(0.0);
	cav = 0.0;
	vec3 gh_sum = vec3(0.0);
	fold = 0.0;
	vec3 sw = vec3(0.0);
	float sa = 0.0;
	// the creases' slope and valley: the strongest creasing push's (cb, round 2; the bake blends them by share)
	vec3 gb_sum = vec3(0.0);
	float bk_sum = 0.0;
	float q_sum = 0.0;
	// (P2-467 round 2: only its index and weight are kept through the loop, its values worked out again after it:
	// sixteen values live across the loop cost the dented pixels occupancy)
	int cb = -1;
	float cb_hk = 0.0;
	for (int j = 0; j < 4; j++) {
		int i = ids[j];
		if (i < 0) {
			break;
		}
		vec4 a = dent_a[i];
		vec3 d = p - a.xyz;
		float s = dot(d, d) * a.w;
		vec4 c = dent_c[i];
		if (s < 1.0) {
			vec4 b = dent_b[i];
			float k = 1.0 - s;
			float e = clamp((s - 0.45) * 1.8182, 0.0, 1.0);
			float h = b.w * mix(1.0 - e * e * (3.0 - 2.0 * e), k * k, c.w);
			vec3 gs = d * (2.0 * a.w);
			// (P2-467: a scraped dent's bowl is narrowed across the scrape, so its slope tilted the paint to the bright sky
			// in square-ended blocks, the steps from grid cell to grid cell: its shading slope is a third)
			vec3 gh = gs * (b.w * mix(-10.909 * e * (1.0 - e), -2.0 * k, c.w)) * (1.0 - 0.65 * c.w);
			off += b.xyz * h;
			float bn = dot(b.xyz, n);
			gh_sum += gh * bn;
			float sh = smoothstep(0.0, 0.03, b.w);
			// a scraped dent does not crease: its marks are the streaks (round 2: the folds of a row of scraped dents drew
			// zig-zag highlights over the front wing and the doors)
			// (round 2: the creases of the strongest push only, after the loop: where pushes overlap the strongest's folds
			// win, as the bigger blow buckled the panel last; and none where the push is under 2 mm, their fold under a
			// millimetre: the 16 dent worst case spent most of its pixels on them)
			float hk0 = h * k;
			if (c.w < 1.0 && hk0 > max(0.002, cb_hk)) {
				cb = i;
				cb_hk = hk0;
			}
			// the shoulder's wall takes the light a little less (never the whole nose)
			cav = max(cav, e * (1.0 - e) * 4.0 * sh * (1.0 - c.w) * 0.4);
		}
		if (c.w > 0.0) {
			// stretched along the scrape and (round 2) narrowed across it: a wall rubs a band, not the whole panel
			float al = dot(d, c.xyz);
			vec3 e = (d - c.xyz * al) * (1.0 + 2.0 * c.w) + c.xyz * (al / (1.0 + 1.5 * c.w));
			float se = dot(e, e) * a.w;
			if (se < 1.0) {
				float face = clamp(-dot(n, dent_b[i].xyz) * 2.0 + 0.3, 0.0, 1.0) * length(cross(n, c.xyz));
				float ks = (1.0 - se) * c.w * face;
				sw += c.xyz * ks;
				sa = max(sa, ks);
			}
		}
	}
	if (cb >= 0) {
		// the strongest creasing push again (the loop's formulas)
		vec4 a = dent_a[cb];
		vec4 b = dent_b[cb];
		float cb_cw = dent_c[cb].w;
		float cb_bw = b.w;
		vec3 d = p - a.xyz;
		float cb_s = dot(d, d) * a.w;
		float k = 1.0 - cb_s;
		float e = clamp((cb_s - 0.45) * 1.8182, 0.0, 1.0);
		float h = b.w * mix(1.0 - e * e * (3.0 - 2.0 * e), k * k, cb_cw);
		vec3 cb_gs = d * (2.0 * a.w);
		vec3 cb_gh = cb_gs * (b.w * mix(-10.909 * e * (1.0 - e), -2.0 * k, cb_cw)) * (1.0 - 0.65 * cb_cw);
		float cb_bn = dot(b.xyz, n);
		float cb_sh = smoothstep(0.0, 0.03, b.w);
		vec4 fw = dent_d[cb];
		vec4 fe = dent_e[cb];
		float v = dot(d, fe.xyz) + fe.w;
		float sv = sin(v);
		float cv = cos(v);
		float u = dot(d, fw.xyz) + fw.w + 1.6 * sv;
		vec3 gu = fw.xyz + fe.xyz * (1.6 * cv);
		float f = fract(u * 0.15915494);
		bool rise = f < 0.3;
		float tw = rise ? f * 6.6667 - 1.0 : 1.0 - (f - 0.3) * 2.8571;
		float am = 0.6 + 0.4 * cv;
		// (the shading's creases a little deeper than the bake's: FOLD 1.3 moves the vertices)
		float fa = 1.6 * (1.0 - cb_cw);
		float g = tw * 0.4 * am;
		vec3 gg = gu * ((rise ? 1.0610 : -0.4547) * 0.4 * am) - fe.xyz * (0.16 * sv * tw);
		float hk = h * k;
		bk_sum = fa * hk * g;
		gb_sum = fa * (cb_gh * (k * g) - cb_gs * (h * g) + gg * hk);
		q_sum = 1.0;
		// the fold lines: the kinks at both ends of the steep face
		float dk = min(min(f, 1.0 - f), abs(f - 0.3));
		fold = max(0.0, 1.0 - dk * 10.0) * am * k * cb_sh * fa;
		// (P2-467 round 2) the steep face sees less of the sky (the panel round it hides it): darker and less glossy,
		// so a crease reads as bent painted metal, a dark face and a bright one, not a paper fold
		cav = max(cav, (rise ? 0.45 : 0.0) * am * k * cb_sh * fa);
		// the tent: a sharp ridge across a face the push runs along
		float x = (cb_s - 0.35 - 0.12 * sv) * 3.3333;
		float ax = abs(x);
		if (ax < 1.0) {
			float t = (1.0 - abs(cb_bn)) * (1.0 - cb_cw);
			// (P2-467: its shading slope 0.22 of the bake's, was 0.5, then 0.3: the tent's faces turned to the bright sky and
			// the bonnet read as a pale sheet, like paper, at bay range; the dark inner face, the ridge line and the moved
			// silhouette carry the shape)
			gh_sum -= (cb_gs - fe.xyz * (0.12 * cv)) * (3.3333 * sign(x) * 2.0 * (1.0 - ax) * 0.22 * cb_bw * t);
			fold = max(fold, (1.0 - ax * 4.0) * t * cb_sh);
			// (P2-467 round 2) the tent's inner face, the one that falls into the crush, is the dark fold side; the
			// outer face keeps the paint's gloss and the ridge between them a bright line (the pixel stage): a pale
			// uniform turn to the sky read as paper at bay range
			cav = max(cav, smoothstep(0.0, 0.2, -x) * (1.0 - ax * 0.6) * t * cb_sh * 0.9);
		}
	}
	if (q_sum > 0.0) {
		gh_sum -= gb_sum / q_sum;
		// and the creases' valleys
		cav = max(cav, max(0.0, bk_sum / q_sum) / 0.02);
	}
	float l = length(off);
	float sc = l > 0.12 ? 0.12 / l : 1.0;
	dmg = min(l, 0.12) / 0.12;
	scr = vec4(sw, sa);
	vec3 gt = (gh_sum - n * dot(gh_sum, n)) * sc;
	// overlapping dents add their slopes: held to about 29 degrees, so crossing creases never fold the light over
	// (P2-467: 45 turned the bonnet's tent faces full to the bright sky, a pale sheet at bay range; round 2: 35 still
	// turned them white to the low sun)
	float gl = length(gt);
	return gl > 0.55 ? gt * (0.55 / gl) : gt;
}

void vertex() {
	v_cls = mod(UV2.x, 16.0);
	v_tex = mod(floor(UV2.x / 16.0 + 0.01), 2.0);
	v_cut = step(31.5, UV2.x);
	v_ao = UV2.y;
	v_pos = VERTEX;
	v_lin = srgb_to_lin(COLOR.rgb);
	v_inst = per_instance ? INSTANCE_CUSTOM : vec4(0.0);
	v_role = round(CUSTOM0.a * 255.0);
	v_edge = CUSTOM0.b;
	v_dp = VERTEX + dent_shift;
	int pid = int(round(CUSTOM0.r * 255.0));
	v_dead = 0.0;
	if (pid > 0 && (part_dead.x | part_dead.y | part_dead.z | part_dead.w) != 0) {
		int kw = pid / 30;
		int km = kw == 0 ? part_dead.x : (kw == 1 ? part_dead.y : (kw == 2 ? part_dead.z : part_dead.w));
		v_dead = float((km >> (pid - kw * 30)) & 1);
	}
	if (tyre_flat.w > 0.0) {
		// the flat: what reaches past the squashed radius below the hub is pressed up to it, and the tyre's walls there
		// bulge out along the axle (the mesh's x)
		float dn = dot(VERTEX, tyre_flat.xyz);
		float over = dn - tyre_flat.w;
		if (over > -0.05) {
			float k = smoothstep(-0.05, 0.02, over);
			VERTEX -= tyre_flat.xyz * max(over, 0.0);
			VERTEX.x *= 1.0 + 0.12 * k;
		}
	}
	// the dents (P2-465): only a part a dent reaches (dent_parts, the bit of its id as part_hide) fetches its move and
	// shades its dents; every other vertex and pixel of a dented car does nothing more (a crash dents a few parts)
	bool dpart = false;
	if (dent_n > 0 && pid > 0) {
		int dw = pid / 30;
		int dm = dw == 0 ? dent_parts.x : (dw == 1 ? dent_parts.y : (dw == 2 ? dent_parts.z : dent_parts.w));
		dpart = ((dm >> (pid - dw * 30)) & 1) == 1;
	}
	v_dw = dpart ? CUSTOM0.g : 0.0;
	v_pb = 0.0;
	// (a vertex of no dent weight never moves: no fetch)
	if (dpart && CUSTOM1.x > 0.5 && v_dw > 0.0 && (dent_view & 4) == 0) {
		// the move only, baked (dent_bake.gd): the normal stays the skin's, the pixels bend it (dent_slope)
		int s = int(CUSTOM1.x + 0.5) - 1;
		vec4 t = texelFetch(dent_vtx, ivec2(s % dent_w, s / dent_w), 0);
		vec3 mv = (t.xyz - 0.5) * (0.24 * t.a) * ((dent_view & 1) == 1 ? 0.0 : 1.0);
		VERTEX += mv;
		// a number plate on a crushed bumper buckles (P2-467): the field moves it with the bumper, and on top its grid
		// (plate.gd bend, 5 cm) bows out and kinks by a noise of 14 cm cells, up to a third of the push (mostly out of the
		// bumper, as a plate held at two screws springs forward when the middle goes in), so it never stays a flat card
		float ml = length(mv);
		if (abs(v_cls - 8.0) < 0.5 && ml > 0.008) {
			// a kinked bow (a ridge where the noise crosses its middle) and a sag that varies along the plate: its edges
			// go wavy seen from the front, its faces turn to the light seen from the side
			float l = min(ml, 0.12) * smoothstep(0.008, 0.04, ml);
			float bw = abs(tnoise(v_dp * 6.0 + vec3(13.0)) - 0.5) * 4.0 - 0.9;
			VERTEX += mv * (l / ml * 0.45 * bw);
			VERTEX.y -= l * 0.25 * (tnoise(v_dp * 8.0 + vec3(29.0)) - 0.3);
			v_pb = smoothstep(0.008, 0.03, ml);
		}
	}
	if (pid > 0) {
		int w = pid / 30;
		int m = w == 0 ? part_hide.x : (w == 1 ? part_hide.y : (w == 2 ? part_hide.z : part_hide.w));
		if (((m >> (pid - w * 30)) & 1) == 1) {
			VERTEX = vec3(0.0);
		}
	}
}

// How much of a lamp piece glows by its own colour (lamp_mask): the light pieces of a file's lamp (the LED, the white
// bowls and reflectors, a red LED strip) are light in the file; the housing, the dark bezel and the backing are dark.
float lamp_lit(vec3 lin) {
	return lamp_mask ? smoothstep(0.06, 0.5, max(lin.r, max(lin.g, lin.b))) : 1.0;
}

// The light of a lamp vertex by its role (lamps_live): linear colour times strength; side_x the vertex's x in the body's
// frame (an indicator's side).
vec3 lamp_light(float role, float side_x) {
	// the low beam and the tail lamps switch on with the dusk (half night), as a driver does, not a glow through the day
	float low = lamp_low < 0.0 ? smoothstep(0.4, 0.6, kit_night) : lamp_low;
	if (role < 1.5) {
		return vec3(1.0, 0.93, 0.78) * 2.2 * low;
	} else if (role < 2.5) {
		return vec3(1.0, 0.95, 0.85) * 2.6 * lamp_high;
	} else if (role < 3.5) {
		// the brake lamp brighter than the tail lamp but kept under the tonemapper's shoulder, so it stays red; a file's
		// lamp (lamp_mask) glows only on its light pieces, so those burn brighter (its red LED strip reads as the lit L
		// of the photos, not a dim red plate)
		return vec3(1.0, 0.025, 0.012) * (lamp_mask ? max(low * 1.4, lamp_brake * 2.4) : max(low * 0.6, lamp_brake * 1.5));
	} else if (role < 4.5) {
		return vec3(1.0, 0.97, 0.92) * 1.9 * lamp_reverse;
	} else if (role < 5.5) {
		// an indicator reads plainly in the sun (a 21 W amber bulb or LED behind an amber lens: the brightest lamp a car
		// shows by day after the brake), so by day it burns well over the paint; by night less, or it blooms to a
		// yellow-white blob (P2-634: the owner's eye of a lit on frame at 3 m and at 20 m)
		return vec3(1.0, 0.36, 0.02) * mix(9.0, 4.0, kit_night) * (side_x < 0.0 ? lamp_ind_l : lamp_ind_r);
	} else if (role < 6.5) {
		return vec3(1.0, 0.95, 0.8) * 1.6 * lamp_fog;
	}
	return vec3(1.0, 0.025, 0.012) * (lamp_mask ? 2.4 : 1.5) * lamp_brake;
}

void fragment() {
	vec3 alb = v_lin;
	float dist = length(VERTEX);
	vec4 paint_c = paint;
	float wr = wear;
	if (per_instance) {
		paint_c = v_inst.a < 0.0 ? vec4(0.0) : vec4(v_inst.rgb, 1.0);
		wr = clamp(abs(v_inst.a) - 1.0, 0.0, 1.0);
	}
	vec3 wn = (INV_VIEW_MATRIX * vec4(NORMAL, 0.0)).xyz;
	if (use_atlas && v_tex > 0.5) {
		float near = 1.0 - smoothstep(10.0, 16.0, length(VERTEX));
		if (near > 0.0) {
			vec4 tx = texture(atlas, UV);
			if (v_cut > 0.5 && tx.a < 0.5 && near > 0.5) {
				discard;
			}
			alb = mix(alb, tx.rgb, near);
		}
	}
	int c = int(round(v_cls));
	if (!FRONT_FACING && c == 4) {
		discard;
	}
	float rough = 0.55;
	float metal = 0.0;
	float spec = 0.5;
	vec3 emit = vec3(0.0);
	// (P2-308) a parked body (the parked MultiMesh) keeps its lamps off at night
	float lamp_night = per_instance ? 0.0 : kit_night;
	// the grain is under a pixel past about 20 m: its mean there (two noise lookups fewer for the parked bands)
	float near_g = 1.0 - smoothstep(12.0, 20.0, dist);
	float grain = 0.5;
	if (near_g > 0.0) {
		grain = mix(0.5, vnoise(v_pos * 37.0) * 0.6 + vnoise(v_pos * 9.0) * 0.4, near_g);
	}
	if (c == 0) {
		if (paint_c.a > 0.0) {
			float l = dot(alb, vec3(0.2126, 0.7152, 0.0722));
			alb = paint_c.rgb * clamp(l / max(paint_ref, 0.005), 0.35, 1.5);
		}
		// glossy paint from roughness and specular (no clearcoat: one less lighting path for every vehicle); older
		// paint is duller and a little chalky
		rough = 0.24 + grain * 0.06 + wr * 0.3;
		spec = 0.65 - wr * 0.25;
		if (paint_finish == 1) {
			metal = 0.45;
			rough = 0.3 + grain * 0.1 + wr * 0.25;
		} else if (paint_finish == 2) {
			// matt: a satin film with no mirror in it, a faint sheen at grazing angles
			rough = 0.62 + grain * 0.06 + wr * 0.15;
			spec = 0.32;
		}
		alb = mix(alb, vec3(dot(alb, vec3(0.333))), wr * 0.28);
		// dents: a few shallow pits in the panels, near only (a bump from screen derivatives, no tangents)
		float near_d = 1.0 - smoothstep(9.0, 16.0, dist);
		if (wr > 0.2 && near_d > 0.0) {
			float pit = smoothstep(0.66, 0.86, vnoise(v_pos * 2.3 + 11.0)) + smoothstep(0.7, 0.9, vnoise(v_pos * 5.1 + 3.0)) * 0.5;
			float h = -pit * 0.012 * wr * near_d;
			vec3 dpdx = dFdx(VERTEX);
			vec3 dpdy = dFdy(VERTEX);
			vec3 r1 = cross(dpdy, NORMAL);
			vec3 r2 = cross(NORMAL, dpdx);
			float det = dot(dpdx, r1);
			vec3 grad = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
			NORMAL = normalize(abs(det) * NORMAL - grad);
		}

	} else if (c == 1) {
		rough = 0.5 + grain * 0.15;
	} else if (c == 2) {
		rough = 0.68 + grain * 0.12;
	} else if (c == 3) {
		metal = 0.8;
		rough = 0.28 + grain * 0.1;
	} else if (c == 4) {
		// black leather and plastic are not coal: a floor on the cabin's albedo, and a little sheen on the trim so the
		// sky picks out the seat bolsters and the dash (P2-455)
		alb = max(alb, vec3(0.03));
		rough = 0.62 + grain * 0.1;
		spec = 0.35;
		// the cabin's daylight (P2-455): under the roof a cabin gets only the sky's flat fill, so seats behind the
		// glass read as flat dark blocks; the light through the glass falls on the faces that look up and out, so
		// cushions, headrest tops and the dash top read lighter than the seat backs and the floor (gone by night)
		float up = clamp(wn.y * 0.5 + 0.5, 0.0, 1.0);
		// and the turn of a bolster or a headrest catches more of it than its flat face (its outline reads)
		float rim = pow(1.0 - clamp(abs(dot(NORMAL, VIEW)), 0.0, 1.0), 2.0);
		emit = alb * cabin_fill * (0.15 + 0.85 * up * up + 0.6 * rim) * (1.0 - smoothstep(0.3, 0.7, kit_night));
	} else if (c == 5) {
		rough = 0.12;
		spec = 0.8;
		// a traffic car's head lamps by the night (an imported file's on its light pieces only, and never a brake or
		// indicator piece)
		emit = vec3(1.0, 0.93, 0.78) * 2.2 * lamp_night * (lamp_mask ? max(lamp_lit(v_lin), head_floor) * step(v_role, 1.5) * step(0.5, v_role) : 1.0) * (1.0 - v_dead);
		// (P2-769) an imported file's tail and brake piece that its parts map left in the head lamp class (the Ekko's
		// grey reflectors behind the rear glass, role 3) glows as a tail lamp: the role says what the light is
		emit += vec3(1.0, 0.08, 0.04) * 1.2 * lamp_night * (lamp_mask ? lamp_lit(v_lin) * step(abs(v_role - 3.0), 0.5) : 0.0) * (1.0 - v_dead);
	} else if (c == 6) {
		rough = 0.15;
		emit = vec3(1.0, 0.08, 0.04) * 1.2 * lamp_night * (lamp_mask ? lamp_lit(v_lin) * step(abs(v_role - 3.0), 0.5) : 1.0) * (1.0 - v_dead);
	} else if (c == 7) {
		rough = 0.15;
		// (P2-769) an imported file's low beam piece that its parts map left in the amber class (the Aalu's projector
		// and strip, role 1) lights as a head lamp by night: the role says what the light is
		emit = vec3(1.0, 0.93, 0.78) * 2.2 * lamp_night * (lamp_mask ? lamp_lit(v_lin) * step(abs(v_role - 1.0), 0.5) : 0.0) * (1.0 - v_dead);
	} else if (c == 8) {
		rough = 0.45;
	} else if (c == 9) {
		// the second paint: textured plastic cladding unless a mod paints it
		if (paint2.a > 0.0) {
			float l = dot(alb, vec3(0.2126, 0.7152, 0.0722));
			alb = paint2.rgb * clamp(l / max(paint_ref, 0.005), 0.35, 1.5);
		}
		rough = 0.5 + grain * 0.12 + wr * 0.15;
		spec = 0.45;
	} else if (c == 10) {
		rough = 0.88 + grain * 0.08;
		alb *= 0.92;
	} else if (c == 11) {
		// the rim: painted or machined alloy, a little brake dust on older cars
		if (rim_tint.a > 0.0) {
			float l = dot(alb, vec3(0.2126, 0.7152, 0.0722));
			alb = rim_tint.rgb * clamp(l / 0.48, 0.35, 1.5);
		}
		metal = 0.85;
		rough = 0.3 + grain * 0.08 + wr * 0.15;
		spec = 0.6;
	}
	if (lamps_live && v_role > 0.5) {
		// an indicator's whole piece lights (P2-634: a file's amber pieces are often dark in the file, so lamp_lit left only
		// a thin line of the strip lit by day)
		emit = lamp_light(v_role, v_dp.x) * (abs(v_role - 5.0) < 0.5 ? max(lamp_lit(v_lin), 0.9) : lamp_lit(v_lin));
		// a file's head lamp (P2-460 round 2): its LED strips and projector at full strength burned to flat white
		// shapes at 1 to 3 m (bichhoo_close_front34_night); an LED throws its light ahead, so seen from the side it is
		// dimmer and each curved piece shades from a hot face to a softer turn: under the tonemapper's shoulder
		if (lamp_mask && v_role < 2.5) {
			float ndv = clamp(dot(NORMAL, VIEW), 0.0, 1.0);
			emit *= 0.5 * mix(0.45, 1.0, ndv * ndv);
		}
		emit *= 1.0 - v_dead;
	}
	if (c != 5 && c != 6) {
		alb *= 0.955 + 0.09 * grain;
	}
	// wear: never on lamps
	if (wr > 0.0 && c != 5 && c != 6 && c != 7) {
		vec3 dust = vec3(0.34, 0.29, 0.22);
		float n1 = vnoise(v_pos * 2.7);
		// a dust band on the lower body, sills and arches, broken up
		float low = 1.0 - smoothstep(0.1, 0.8 + wr * 0.35, v_pos.y);
		float d = clamp(low * 1.05 + (n1 - 0.5) * 0.9, 0.0, 1.0);
		// dust settled on the flat tops (bonnet, roof, boot): the world up normal, blotchy (the band's noise, shifted)
		float top = smoothstep(0.55, 0.95, wn.y) * clamp(0.45 + (n1 - 0.5) * 1.4, 0.0, 1.0);
		// rain streaks down the sides (a stretched noise on the near-vertical faces; their mean past 45 m, where a
		// streak is under a pixel)
		float side = 1.0 - smoothstep(0.25, 0.6, abs(wn.y));
		float streak = side * 0.12;
		if (side > 0.01 && dist < 45.0) {
			// in patches, not one comb of stripes down every panel (P2-341)
			float patch = smoothstep(0.3, 0.7, vnoise(v_pos * 1.7 + 7.0));
			streak = mix(side * smoothstep(0.58, 0.85, vnoise(vec3(v_pos.x * 11.0, v_pos.y * 0.9, v_pos.z * 11.0))) * 0.35 * patch, streak, smoothstep(30.0, 45.0, dist));
		}
		// a streak is a thin film of dried dirt: it tints the paint and dulls it only a little (matted fully, the streaks
		// read as dark tiger stripes on a dark glossy car, which no longer reflects the sky there: P2-341 paint sheet)
		float film = max(d, top * 0.9) * wr;
		float sd = streak * wr;
		d = max(film, sd);
		alb = mix(alb, dust, d * 0.85);
		rough = mix(rough, 0.92, min(1.0, film + sd * 0.25));
		spec = mix(spec, 0.3, min(1.0, film + sd * 0.25));
		// grime in the creases (where the build's occlusion is low)
		alb *= 1.0 - (1.0 - v_ao) * wr * 0.45;
	}
	// a pixel's width on the skin (m), taken where the flow is uniform (dent_n is a uniform): the dents' marks fade
	// to their mean where they are under a pixel (P2-465)
	float dpx = 0.0;
	if (dent_n > 0) {
		dpx = length(fwidth(v_dp));
	}
	// the dents' slope and marks (P2-336), per pixel: never on lamps, the cabin, tyres, rims or a part with no weight
	if (dent_n > 0 && (dent_view & 8) == 0 && v_dw > 0.001 && c != 5 && c != 6 && c != 7 && c != 4 && c != 10 && c != 11) {
		// the dents that reach this pixel's cell (dent_bake.gd): none, nothing more
		ivec3 gc = ivec3(floor((v_dp - dent_go) * dent_gi));
		ivec4 ids = ivec4(-1);
		if (all(greaterThanEqual(gc, ivec3(0))) && all(lessThan(gc, dent_gd))) {
			int k = dent_cells0 + gc.x + dent_gd.x * (gc.y + dent_gd.y * gc.z);
			ids = ivec4(round(texelFetch(dent_vtx, ivec2(k % dent_w, k / dent_w), 0) * 32.0)) - 1;
		}
		float dmg = 0.0;
		float fold = 0.0;
		vec4 sv = vec4(0.0);
		float cav = 0.0;
		vec3 gt = vec3(0.0);
		vec3 on = vec3(0.0, 1.0, 0.0);
		if (ids.x >= 0 && (dent_view & 32) == 0) {
			on = normalize(transpose(mat3(MODEL_MATRIX)) * wn);
			gt = dent_slope(v_dp, on, ids, dmg, fold, sv, cav);
		}
		float scr = sv.w;
		if (dmg + scr > 0.0005 && (dent_view & 16) == 0) {
			if ((dent_view & 2) == 0) {
				NORMAL = normalize(NORMAL - mat3(VIEW_MATRIX) * (mat3(MODEL_MATRIX) * (gt * min(1.0, v_dw * 1.6))));
			}
			// a body-coloured bumper or cladding (class 9 with a light colour) is painted plastic: it chips to black
			bool painted9 = c == 9 && (paint2.a > 0.0 || dot(v_lin, vec3(0.333)) > 0.12);
			bool plastic = c == 1 || c == 2 || c == 8 || (c == 9 && !painted9);
			// the scrape (P2-467): what a wall leaves on paint, beside photo 07 and the dent photos. Mostly the paint
			// still shows between the marks (round 2's full brown band read as wood grain): gouges a few millimetres to a
			// centimetre wide that run along the scrape and stop and start (a thin dark lip, primer, bare steel in the
			// deeper middle: they read at chase range), fine pale scratches through the clear coat (their mean where a
			// scratch is under a pixel, so they never shimmer), grey rubber and wall dust rubbed on in patches, and
			// flakes of paint lifted at the band's edge (the chips below). All grey, never brown.
			// (P2-467: each mark is laid into the material where it is made, so few values stay live across the block: the
			// dented pixels are the slow path, and live values cost them occupancy)
			// the hollows and the dark fold sides (P2-467 round 2): darker and less glossy, as a fold hides the sky
			float cv0 = clamp(cav, 0.0, 1.0);
			alb *= 1.0 - 0.35 * cv0;
			spec *= 1.0 - 0.6 * cv0;
			rough = mix(rough, 0.42, cv0 * 0.4);
			// bent paint shades as painted metal, not paper (round 2): the dented panel's paint takes some of a metallic
			// paint's look, less flat diffuse and a sheen that follows the bent faces, so a face turned to the low sun
			// does not go white like a card (a ramp on the dent's depth: no line at its rim)
			if (c == 0 || painted9) {
				metal = mix(metal, 0.35, smoothstep(0.05, 0.5, dmg));
			}
			float pl = dot(alb, vec3(0.2126, 0.7152, 0.0722));
			// a light or mid grey paint (white, silver, the mid grey #5d6166): its marks read darker than the paint, by
			// contrast and shape (photo 07: a white van's scrapes are mid and dark grey); a dark or a coloured paint's
			// lighter (photo 00's grey under red). A smooth ramp between (P2-467: a hard step at 0.12 split the mid grey
			// paint's gouges into cream and dark blocks; round 2: a ramp to 0.22 left the mid grey at a quarter, its
			// primer and steel paler than the paint, and they read as cream frost in the side's shade)
			float mxc = max(alb.r, max(alb.g, alb.b));
			float neutral = 1.0 - smoothstep(0.25, 0.5, (mxc - min(alb.r, min(alb.g, alb.b))) / max(mxc, 1e-3));
			float lt = smoothstep(0.025, 0.08, pl) * neutral;
			// grey primer: on a light paint a mid grey under half the paint's value, on a dark paint pale
			// (one value each, grey, laid a touch cool where it is used: the warm low sun and the sand's bounce turned a
			// neutral dark primer brown; few values stay live across the block, the dented pixels' occupancy)
			float primer = painted9 ? 0.16 : mix(0.3, min(0.105, pl * 0.45), lt);
			// bare steel: rubbed and dull (rough 0.5), a sheen, never a mirror; bright against a dark paint (photo 00), a
			// dark sheen against a light one (P2-465: polished steel and a pale primer read as white frost on silver at 2
			// to 6 m; round 2's 0.3 steel still read pale in the side's shade, as it took the bright ground)
			float steel = mix(0.5, clamp(pl * 0.75, 0.06, 0.17), lt);
			float scuff = 0.0;
			float sedge = 0.0;
			if (scr > 0.05) {
				vec3 sx = sv.xyz / max(length(sv.xyz), 1e-5);
				// across the scrape: the height over it (never from the skin's normal: across the long facets of the
				// gentle cut a normal-made axis jumped and drew zig-zag streaks on the curved front wing)
				vec3 ac = abs(sx.y) < 0.95 ? vec3(0.0, 1.0, 0.0) - sx * sx.y : vec3(1.0, 0.0, 0.0) - sx * sx.x;
				ac /= max(length(ac), 1e-4);
				float across = dot(v_dp, ac);
				float along = dot(v_dp, sx);
				// where the wall touched: a ragged band with gaps where the panel's curve held it off the wall (patches of 15
				// to 50 cm of clean paint). Saturated early: a pixel's scrape amount steps where its 12 cm grid cell lists
				// other dents, and a steep band drew those steps as square-ended blocks (P2-467)
				float gn = tnoise(vec3(across * 6.0 + 4.0, along * 2.0, 17.5));
				float band = smoothstep(0.04, 0.3, scr) * smoothstep(0.32, 0.5, gn);
				// where the paint flakes off (the chips below): the band's harder rubbed parts, by its own noise, never by
				// a step of the scrape amount (round 1's band edge only flaked where the amount fell, so a full scrape
				// had no chips at all)
				sedge = smoothstep(0.1, 0.4, scr) * smoothstep(0.42, 0.62, gn);
				// fine scratches (4 mm) through the clear coat, their mean past a pixel
				// (fetched only where a scratch is over a pixel: past it the mean, and the chase view saves the fetch)
				float fine = 1.0 - smoothstep(0.0015, 0.005, dpx);
				float sn = fine > 0.0 ? tnoise(vec3(across * 240.0, along * 2.5, 5.5)) : 0.5;
				float pale = mix(0.3, smoothstep(0.56, 0.64, sn), fine) * band;
				// the gouges (round 2: 2 cm apart at most, half a centimetre to a centimetre wide, so they hold at 6 m):
				// long (cells of 2 m along, so they taper in and out rather than stop square), wandering a little: a dark
				// lip, mid grey primer in the groove, dull steel along the deepest middle. Edges a pixel wide, never a
				// brush smear; past about two pixels their mean, and no fetch
				float gf = 1.0 - smoothstep(0.006, 0.012, dpx);
				float gl = tnoise(vec3(across * 45.0 + 7.0, along * 0.5, 31.5 + along * 0.21)) + (sn - 0.5) * 0.06;
				float aw = max(0.003, 9.0 * dpx);
				float gouge = mix(0.22, smoothstep(0.56 - aw, 0.56 + aw, gl), gf) * band;
				// rubber and wall dust rubbed on in grey patches, and the clear coat rubbed dull between them (all the
				// marks but the flakes are in the band: outside it no fetch)
				float sm = tnoise(vec3(across * 18.0 + 2.0, along * 1.1, 61.5));
				if (plastic) {
					scuff = clamp(pale * 0.9 + gouge, 0.0, 1.0);
				} else {
					// scratched through the clear coat: fine lines, a step darker and duller on a light paint, lighter on a
					// dark one
					alb = mix(alb, mix(min(alb * 1.6 + 0.05, vec3(0.7)), alb * 0.8, lt), pale * 0.6);
					rough = mix(rough, 0.5, pale * 0.7);
					// rubbed dull where the wall ran over it (chalky only on a dark paint: on silver the chalk was the tan
					// smear of round 1)
					float haze = band * (1.0 - smoothstep(0.4, 0.7, sm));
					alb = mix(alb, min(alb * 1.1 + 0.01, vec3(0.7)), haze * 0.5 * (1.0 - lt));
					rough = mix(rough, 0.62, haze * 0.8);
					spec = mix(spec, 0.4, haze * 0.8);
					// rubber and wall dust: grey, never brown
					float smear = band * smoothstep(0.6, 0.64, sm) * (1.0 - gouge) * 0.6;
					alb = mix(alb, vec3(0.05, 0.05, 0.048), smear);
					rough = mix(rough, 0.8, smear);
					spec = mix(spec, 0.3, smear);
					float glip = mix(0.12, smoothstep(0.5 - aw, 0.5 + aw, gl) - smoothstep(0.56 - aw, 0.56 + aw, gl), gf) * band;
					alb = mix(alb, alb * 0.18, glip * 0.9);
					alb = mix(alb, primer * vec3(0.94, 1.0, 1.1), gouge);
					metal = mix(metal, 0.0, max(gouge, smear));
					rough = mix(rough, 0.8, gouge);
					spec = mix(spec, 0.3, gouge);
					if (!painted9) {
						float gsteel = mix(0.06, smoothstep(0.64 - aw, 0.64 + aw, gl), gf) * band * smoothstep(0.15, 0.4, scr);
						alb = mix(alb, vec3(steel), gsteel);
						metal = mix(metal, 0.65, gsteel);
						rough = mix(rough, 0.5, gsteel);
						spec = mix(spec, 0.5, gsteel);
					}
				}
				// probe view 128 (P2-467): the scrape's masks (red the gouges, green the band, blue the pale scratches)
				if ((dent_view & 128) != 0) {
					alb = vec3(gouge, band, pale);
					metal = 0.0;
					rough = 1.0;
					spec = 0.0;
				}
			}
			// chips (P2-467): flakes of paint off along the fold lines and the tent's ridge, at panel edges that were
			// worked and along the scrape's band, a few in the deepest middle. A torn edge (photos 00 and 15): a ragged
			// outline (three noises) with a thin dark lip of lifted paint, primer inside and dull steel in the middle of
			// most of them. Edges by the noise's own pixel width, never speckle; flecks, never a field (round 2's wide
			// mask flaked half the tent to primer and read as frost). Never the edge chips where a scrape runs: the
			// imported body's swage lines count as near an edge, and its steps from cell to cell flaked square blocks.
			float crease = smoothstep(0.55, 1.0, fold) * smoothstep(0.08, 0.35, dmg);
			float want = max(max(crease, smoothstep(0.7, 1.0, v_edge) * smoothstep(0.3, 0.8, dmg) * (1.0 - smoothstep(0.05, 0.3, scr)) * 0.85), max(sedge * 0.3, smoothstep(0.95, 1.0, dmg) * 0.15));
			float off_p = 0.0;
			float rim = 0.0;
			float off_m = 0.0;
			if (want > 0.01) {
				// (P2-467 round 2: flakes of 3 to 8 cm, cells of 6.7 cm, so a scrape's chips read at 6 m)
				vec3 cp = v_dp;
				// (the two finer noises, 1.4 cm and 6 mm cells, only where they are over a pixel: their mean past that,
				// fewer fetches at chase range)
				float fray = dpx < 0.006 ? tnoise(cp * 173.0 + 1.0) : 0.5;
				float mid = tnoise(cp * 71.0 + 9.0);
				float chip_x = tnoise(cp * 15.0 + 3.0) * 0.56 + mid * 0.26 + fray * 0.18 + want * 0.65;
				float aw = max(0.004, 30.0 * dpx);
				off_p = smoothstep(0.82 - aw, 0.82 + aw, chip_x);
				// past a few pixels a chip is its mean: a darker, duller fleck, no rim of its own
				rim = (smoothstep(0.795 - aw, 0.795 + aw, chip_x) - off_p) * (1.0 - smoothstep(0.004, 0.012, dpx));
				// (P2-467: the filtered noise sum keeps near its mean, so at want 0.38 the fold lines on the nose almost never
				// chipped (dent_view 64: no blue on the painted panels, the want there 0.3 to 0.6); 0.65 flakes the fold lines and torn edges, the steel
				// a band inside each flake's primer ring)
				off_m = smoothstep(0.88 - aw, 0.88 + aw, chip_x);
			}
			if (plastic) {
				// pale scuffs on plastic: the black grain rubbed grey where it creased or scraped (bare plastic has no paint to
				// chip: the chips' flecks drew a grey mottle that read as dirt on the grille, P2-465)
				scuff = clamp(fold * dmg * 0.5 + scuff + off_p * 0.6, 0.0, 1.0);
				alb = mix(alb, vec3(0.13, 0.125, 0.118), scuff * 0.75);
				rough = mix(rough, 0.85, scuff);
				spec = mix(spec, 0.25, scuff);
			} else {
				// the fold lines (P2-467 round 2): a thin bright line where the metal turns over the ridge (the clear coat
				// still glossy, it catches the light) and a fine dark line in the kink itself, the paint pinched there; the
				// faces between stay glossy paint
				float ridge = clamp(smoothstep(0.8, 0.92, fold) * smoothstep(0.1, 0.4, dmg), 0.0, 1.0);
				rough = mix(rough, 0.18, ridge);
				spec = mix(spec, 0.7, ridge);
				alb *= 1.0 - 0.4 * smoothstep(0.9, 1.0, fold) * smoothstep(0.2, 0.5, dmg) * (1.0 - smoothstep(0.004, 0.01, dpx));
				// the lifted edge round a chip: a thin dark lip (broken paint, grime under it)
				alb = mix(alb, alb * 0.2 + vec3(0.008, 0.007, 0.006), rim * 0.9);
				rough = mix(rough, 0.8, rim);
				alb = mix(alb, primer * vec3(0.94, 1.0, 1.1), off_p);
				metal = mix(metal, 0.0, max(off_p, rim));
				rough = mix(rough, painted9 ? 0.75 : 0.85, off_p);
				spec = mix(spec, 0.3, off_p);
				if (painted9) {
					alb = mix(alb, vec3(0.03), off_m);
				} else {
					// bare steel in the flake's middle: dull, a grey sheen (its edge reads against the primer ring)
					alb = mix(alb, vec3(steel), off_m);
					metal = mix(metal, 0.65, off_m);
					rough = mix(rough, 0.5, off_m);
					spec = mix(spec, 0.5, off_m);
				}
			}
			// probe view 64: the marks' masks (red the fold lines, green where chips are wanted, blue the chips)
			if ((dent_view & 64) != 0) {
				alb = vec3(clamp(fold, 0.0, 1.0), want, off_p);
				metal = 0.0;
				rough = 1.0;
				spec = 0.0;
			}
		}
	}
	// a bent plate (P2-467): the faces of its bent grid, from the screen derivatives of the moved point
	if (v_pb > 0.01) {
		vec3 fn = normalize(cross(dFdx(VERTEX), dFdy(VERTEX)));
		fn = dot(fn, NORMAL) < 0.0 ? -fn : fn;
		NORMAL = normalize(mix(NORMAL, fn, 0.85 * v_pb));
	}
	alb *= mix(0.72, 1.0, v_ao);
	if (!FRONT_FACING && dist < 15.0) {
		float lit = smoothstep(10.0, 15.0, dist);
		alb = mix(vec3(0.015), alb, lit);
		rough = mix(1.0, rough, lit);
		spec = mix(0.0, spec, lit);
		emit *= lit;
	}
	// the night city in the paint (P2-455 round 2): under a dark sky the paint reflects nothing and a car reads as one
	// flat blue-grey slab; a street at night has a warm haze low over the roofs, so the paint takes a sheen of it by its
	// reflected direction (the sides and the turn of each panel, not the roof and bonnet), more at a grazing angle:
	// the panels' curves read as gradients again. The headlamps are P2-341's.
	if (kit_night > 0.01 && (c == 0 || c == 9) && !zebra) {
		vec3 rv = (INV_VIEW_MATRIX * vec4(reflect(-VIEW, NORMAL), 0.0)).xyz;
		float horizon = 1.0 - smoothstep(0.0, 0.5, abs(rv.y + 0.05));
		float fr = pow(1.0 - clamp(dot(NORMAL, VIEW), 0.0, 1.0), 3.0);
		emit += night_glow.rgb * horizon * (0.06 + 0.45 * fr) * spec * smoothstep(0.3, 0.8, kit_night);
	}
	if (zebra) {
		// the stripe test: the paint shows stripes of the reflected direction's height, everything else stays dark
		vec3 rv = (INV_VIEW_MATRIX * vec4(reflect(-VIEW, NORMAL), 0.0)).xyz;
		float stripe = (c == 0 || c == 9) ? step(0.5, fract(rv.y * 7.0)) : 0.04;
		alb = vec3(0.0);
		emit = vec3(stripe) * 0.9;
		rough = 1.0;
		spec = 0.0;
	}
	ALBEDO = alb;
	ROUGHNESS = rough;
	METALLIC = metal;
	SPECULAR = spec;
	AO = mix(0.35, 1.0, v_ao);
	AO_LIGHT_AFFECT = 0.15;
	EMISSION = emit;
}
