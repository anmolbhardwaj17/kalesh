// The material library's general surface (P2-083): one shader for every world surface that has no specialised one
// (roads road_b, facades kit_b, open ground ground_cover, tunnels, foliage, vehicles keep theirs and are registered in
// game/data/materials.json). A material of the library is this shader plus the uniforms of its registry entry
// (material_library.gd `surface`): a kind of stuff, its tones, the size of its pieces in metres and its wear. Every
// kind draws the same layers, so a prop, a kit and a tile surface age the same way:
//   albedo detail   procedural, in world metres (fixed texel density, no tiling: every piece draws its own tone)
//   depth           a bumped normal from the pattern's height (joints, chips, grain), faded out by 45 m
//   roughness       per kind, raised by dust and grime, lowered by polish and damp
//   wear and dirt   contact grime at the seam, edge wear on corners, rain runs on walls, dust on tops, stains and
//                   spots, tone shifts and replaced or cracked pieces, a dirt band that softens the line at a seam
// No instance uniforms (a MultiMesh of props may use it). Where the seam is comes from `contact_mode`:
//   0 none known, 1 the mesh's own height (a prop whose origin stands on the ground), 2 vertex alpha (1 at the seam,
//   baked by the mesh), 3 the plots cover image (floors: metres to the road edge and to the buildings), 4 the foot of
//   the piece from the mesh (UV.x 1: UV.y is the height of the piece's foot in the mesh's frame; kit_mesh.gd `seams`).
shader_type spatial;
render_mode blend_mix, depth_draw_opaque, cull_back, diffuse_burley, specular_schlick_ggx;

#include "res://render/materials/material_lib.gdshaderinc"
// (the variants of the street props only: baked detail, cut stone; P2-264)
#include "res://render/materials/lib_bake.gdshaderinc"
// (P2-744) the scanned surface sets on walls (--surfaces=sets; surface_sets.gd binds them and sets set_layer: -1 none,
// -2 by the tint, a structure's masonry; else the layer of surface_sets.gd WALL_IDS)
#include "res://render/shaders/surface_sets.gdshaderinc"
uniform int set_layer = -1;
// (P2-745) the ground set of a paving's tops (surface_sets.gd GROUND_LIB: -1 none, else FOOTWAY or PAVE_RED): within
// 45 m the scan carries the lay (pieces, joints, grain) in place of the procedural pieces
uniform int set_ground = -1;

// 0 concrete, 1 pavers or tiles, 2 dressed stone, 3 plaster or painted masonry, 4 painted metal, 5 bare or
// galvanised metal, 6 earth, 7 still water, 8 wood, 9 plastic or rubber, 10 a structure's masonry by its tint (the
// stand-in kit's vertex colours, as the stand-in shader read them: the kit's brick colour is brick in real 23 by 7.5 cm
// courses, a grey is cast concrete, any other colour painted plaster; P2-083 step 2, the infrastructure kits)
uniform int kind = 0;
// albedo as drawn (linear); tone2 is the second tone of the kind (the other pieces, the primer under paint, rust)
uniform vec3 tone = vec3(0.2, 0.2, 0.19);
uniform vec3 tone2 = vec3(0.16, 0.16, 0.15);
uniform float rough = 0.9;
uniform float metal = 0.0;
uniform float wear = 0.5;
// a piece (paver, flag, panel, plank) in metres and its joint
uniform vec2 piece = vec2(0.3, 0.3);
uniform float joint = 0.008;
// a monument's coursed ashlar drawn here instead of pieces (P2-083 fix round, India Gate): x the course height, y the
// length of a block along its course, z the joint, w the height of the first bed joint in the mesh's frame (metres);
// x 0: none. One grid only: the recipe draws no joints of its own. Walls course by the mesh's height, tops and soffits
// by its ground plane; a red tint (the plinth of red stone) courses at its step height. Every line is filtered by the
// pixel's footprint (lib_lines), so it is soft at 1 m and its mean at 200 m.
uniform vec4 courses = vec4(0.0);
// the turn of the recipe's frame in the mesh (its yaw, radians): tops and soffits course along the monument, not the map
uniform float course_yaw = 0.0;
uniform int contact_mode = 0;
// 1: the vertex colour (sRGB) tints the tone
uniform float use_color = 0.0;
// the A/B of the audit and the cost probe: 0 draws the plain tone (the flat stand-in this material replaced)
uniform float detail = 1.0;
// a street prop's age (P2-155 round 2; 0: off, every other surface): x the scale of its wear marks (a prop's chips and
// spots are centimetres, the library's are a hand across: 3 to 5 on a prop), y the height in metres of the road dust
// and dried splash from the ground (contact_mode 1), z runs from its ledges, bolts and joints (rust on iron, grey on
// stone and plastic), w the city's grime film (low down, in patches) and the sun's fade on paint and plastic tops
uniform vec4 age = vec4(0.0);
// a street prop's marks, each from its cause (P2-155 round 3, the kind's wear recipe in its OPTS; 0: none), heights in
// metres over its foot: x the top of the kick band (shoes, cart and rickshaw wheels: scuffs and knocked arrises low
// down), y the top of the salt bloom (water wicks up from the washed paving and dries white on stone and clay), z the
// middle of the hand band (where hands rest and grip: stone polished dark, paint worn to the primer and the iron),
// w the height of the tyre rub (black rubber smears where wheels and bumpers brush a low post)
uniform vec4 marks = vec4(0.0);
// a carved star on the faces of a block (the Chowk bollard's octagram; P2-155 round 3): x the height of its centre
// over the foot (0: none), y the half size of each of its two squares, z the half width of the cut line, w its depth
uniform vec4 carve = vec4(0.0);
// painted render up close (P2-298, the Lal Mandir walls and the Lal Qila fence plinth; 0: off): x the size of a bay or
// panel along the wall in metres (each its own coat: tone and hue), y how far a bay's tone wanders, z the share of
// pores and pits in the render, w the height in metres over the foot where the sun has faded the coat chalky (with
// contact_mode 1: the mesh's own height). With `piece.x` 1 m or more, a joint is cut in the render every piece.x.
uniform vec4 render = vec4(0.0);
// the strength of the plaster's hairline cracks (P2-364 round 2, the critic on the fort's lime: "crack lines drawn like
// snake marks"; 1 as before)
uniform float hairline = 1.0;
// a monument's stone weathered by cause (P2-316, the Red Fort; 0: off). Only on a piece whose mesh gives its foot and
// top (contact_mode 4, kit_mesh.gd `_top`: UV.x is 1 plus the piece's height over its foot), on its upright faces:
// x the top of the damp band over the foot in metres (rising damp: the stone darker and duller, its top ragged and
// feathered, wandering up and down along the wall), y the salt and lime bloom along its tide line, z the runs from the
// parapet (the merlons shed water through their gaps: soot-grey runs and pale lime runs a few metres long, a grimy film
// just under the crest), w water stains (big soft patches a few metres across) and the odd replaced block
uniform vec4 weather = vec4(0.0);
// a limewashed or lime-painted wall up close (P2-314, the Lal Mandir; 0: off; kind 3, upright faces): x the strength
// of the brush and the lime's chalky cloud (criss-cross strokes of a wide lime brush and a mottle at every scale the
// screen can draw, each octave faded by the pixel's footprint, so a wall at 5 to 25 m keeps its grain: the noise
// texture is mipped to its mean there), y the top of the damp over the foot in metres (rising damp from the washed
// paving: the coat darker and richer, its top ragged), z the top of the band at the foot where the coat has flaked
// off in patches (an older white coat or the grey lime plaster under it, a pale lifted rim), with contact_mode 1
uniform vec4 lime = vec4(0.0);
// a lamp mast's stains, each from its cause (P2-430 round 2, the critic: "one clean grey from foot to head"; owner photo
// 01, 2025-10): x the height of the collar under the arms (m over the foot; runs start there), y the foot's rust and wet
// grime (water stands on the base plate round the nuts and wicks up the shroud), z the droppings of the birds that sit
// on the arms and heads (splats on the tops, pale drips down the pole), w the strength of the runs from the collar
// (zinc salts and the soot the heads gather, carried down by the rain); 0: none
uniform vec4 stains = vec4(0.0);
// pitched rubble under a lime wash on a sloped revetment (P2-440 round 2, the Red Fort's moat, dated photos C6 and C7
// 2025-02-15; the critic on round 1: "bright orange even tiles on a bevelled grid"; 0: off; kind 2, any slope; the
// heights with contact_mode 4): x how far the joints wander (a share of the piece: irregular stones, no running bond),
// y the top of the damp over the foot in metres (the bed's wet keeps the toe dark), z the weeds and grass in the joints
// and on the toe, w the soot and grime film in patches (heavier under the head, where the wall's runs land)
uniform vec4 rubble = vec4(0.0);
uniform sampler2D cover_field : filter_linear, repeat_disable;
uniform vec4 cover_rect = vec4(0.0, 0.0, 1.0, 1.0);
// (P2-164) a floodlit wall at night: the warm wash of a row of ground floods at its foot (the Red Fort's walls, lit as
// the real ones are; their lamps are drawn by the recipe, red_fort_ground.gd `wall_flood`). x the strength (0 off), y
// and z the foot and the top of the lit face in the mesh's own height (metres); emission only, gone by day (kit_night).
uniform vec3 flood = vec3(0.0);
// (P2-441) 1: only the faces that look away from the mesh's origin take the wash (the city wall's outer face, where its
// floods stand; the owner: "some buildings are just lit up, you don't know where the light source is"), 0 every face.
uniform float flood_out = 0.0;
// (P2-655, owner 2026-11-28: the Lal Mandir's spires "one flat even orange", the Diwan-i-Aam's pillars "flat salmon,
// every pillar lit the same") the wash from the part's own fittings: up to 64 floods (xyz the lens in the mesh's frame,
// w its strength; aim xyz its beam's axis, w the cosine of its beam's edge). Each lights a face by its turn to the lamp,
// its distance (inverse square past 6 m: half the near light 6 m off, a tenth 18 m off) and its cone, so faces turned away, tops under an
// uplight and the far side of a colonnade go dark. 0 lamps: the even wash above (flood.y and z).
uniform int flood_n = 0;
uniform vec4 flood_lamp[64];
uniform vec4 flood_aim[64];
// (P2-661) each lamp's shadow map (flood_light.gd shadow_map): a row a lamp, 512 bearings round its foot; RG the nearest
// occluder's front (m) and the slope over its top from the lamp, BA the steepest one's; the stone past an occluder whose
// slope from the lamp is under its top's is in its shadow.
uniform sampler2D flood_shadow : filter_nearest, repeat_disable;
uniform float flood_shadow_on = 0.0;
// (P2-430) a niche lit by a lamp inside it at night (the Lahori Gate's arches, night photo C17 2023-05-08): its stone
// lit warm, this many times its albedo, gone by day.
uniform float lamplit = 0.0;
// (P2-422) the day's bounce off the sunlit ground in front of a monument's face (the Red Fort's west faces in the
// morning shade stood over a sunlit sandstone plaza and read value 0.41 against the dated photo's 0.52): the street's
// fill (kit_room_day, stylised_b.gd) times this strength, on upright faces only (half the sky they see is the ground;
// tops see none, and a soffit's bounce drew a flat olive band under the chhajjas with no shadow to hold it); 0 off,
// gone at night.
uniform float bounce = 0.0;
// (P2-428) the dust on a monument's stone at walking range (the Red Fort's sandstone at 3 m read saturation 0.62 and
// hue 8 in the sun against the dated photos' 0.36 and 17): its colour mixed this much toward a buff of its own
// luminance, fading out from 22 to 55 m (the `near` band), where the haze carries the stone's colour; 0 off.
uniform float near_dust = 0.0;
// (P2-428) the colour of the night wash (`flood`, the fit wash) times the stone: amber by default; a warm white on the
// Red Fort's red sandstone (its floods read saturation 0.68 against the night photos' under 0.6).
uniform vec3 flood_tint = vec3(1.0, 0.78, 0.56);
// (P2-371 round 2) an owner's surface image by asset id (material_library.gd `image`: the Gurdwara Sis Ganj Sahib's
// white marble, tex_marble_white_gurudwara): its pattern over the tint, as the image over its own mean (its top mip),
// so the vertex colour keeps the face's colour and the image adds the veins and the pink. Laid in the coursing frame
// (along, up; tops along the course yaw), img_on.y metres a repeat, each course block its own offset into the image so
// no repeat lines up; img_on.x the strength (0: off, no texture read). Fades to its mean with distance by its mips.
uniform sampler2D img_tex : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform vec4 img_on = vec4(0.0);
global uniform vec3 kit_room_day;

varying vec3 v_w;
varying vec3 v_n;
varying vec3 v_l;
varying vec3 v_nl;
varying flat float v_seed;
varying vec4 v_c;
// the kind this piece draws (kind 10 picks it by the vertex colour; 11: brick)
varying flat float v_kind;
#ifdef LIB_BASIS
varying vec3 v_bx;
varying vec3 v_by;
varying vec3 v_bz;
#endif

// hash value noise, one cell a unit (not the noise texture: that is mipped to its mean at a few metres)
float lime_vn(vec2 q) {
	vec2 i = floor(q);
	vec2 f = fract(q);
	vec2 u = f * f * (3.0 - 2.0 * f);
	return mix(mix(lib_hash(i), lib_hash(i + vec2(1.0, 0.0)), u.x), mix(lib_hash(i + vec2(0.0, 1.0)), lib_hash(i + vec2(1.0, 1.0)), u.x), u.y);
}

// one octave of the lime's grain, cells `c` m (along, up), faded out where the pixel's footprint `f` nears a cell on
// either axis: it only shows where the screen draws it a few pixels wide (no speckle, no shimmer). A long thin cell
// survives a grazing view along the wall, where the footprint along it is large and the one up it small.
float lime_oct(vec2 q, vec2 c, vec2 f) {
	vec2 k = f / c;
	return (lime_vn(q / c) - 0.5) * (1.0 - smoothstep(0.25, 0.6, max(k.x, k.y)));
}

void vertex() {
	v_w = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	v_n = normalize((MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz);
	v_l = VERTEX;
	v_nl = NORMAL;
	v_seed = lib_seed(MODEL_MATRIX[3].xyz);
	v_c = vec4(pow(COLOR.rgb, vec3(2.2)), COLOR.a);
	v_kind = float(kind);
#ifdef LIB_BASIS
	v_bx = normalize((MODEL_MATRIX * vec4(1.0, 0.0, 0.0, 0.0)).xyz);
	v_by = normalize((MODEL_MATRIX * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
	v_bz = normalize((MODEL_MATRIX * vec4(0.0, 0.0, 1.0, 0.0)).xyz);
#endif
	if (kind == 10) {
		vec3 s = COLOR.rgb;
		float smax = max(s.r, max(s.g, s.b));
		float sat = smax > 0.0 ? (smax - min(s.r, min(s.g, s.b))) / smax : 0.0;
		v_kind = distance(s, vec3(0.561, 0.369, 0.271)) < 0.06 ? 11.0 : (sat < 0.09 && smax < 0.78 ? 0.0 : 3.0);
	}
}

void fragment() {
	vec3 n = normalize(v_n);
#ifdef LIB_BASIS
	// the normal the light sees (world): the baked or cut one, n stays the face's own for the wear's frame
	vec3 nw_lit = n;
#endif
#ifdef LIB_CUT
	float ct_wall = 0.0;
	float ct_depth = 0.0;
	if (abs(v_nl.z) > 0.9) {
		vec3 vw = (INV_VIEW_MATRIX * vec4(VIEW, 0.0)).xyz;
		vec3 dl = -vec3(dot(vw, v_bx), dot(vw, v_by), dot(vw, v_bz));
		vec2 cc = (v_l.xy - cut_rect.xy) / cut_rect.zw;
		float lod = max(0.0, log2(max(length(fwidth(cc * cut_px)), 1e-4)));
		vec4 ch = cut_march(v_l, v_nl, dl, lod);
		if (ch.w < 0.0) {
			discard;
		}
		ct_wall = abs(ch.z) < 0.5 ? 1.0 : 0.0;
		ct_depth = ch.w;
		nw_lit = normalize(v_bx * ch.x + v_by * ch.y + v_bz * ch.z);
	}
#endif
#ifdef LIB_BAKE
	vec4 bk_n = texture(bake_n, UV2);
	vec4 bk_m = texture(bake_m, UV2);
	vec3 bk_l = bk_n.rgb * 2.0 - 1.0;
	nw_lit = normalize(v_bx * bk_l.x + v_by * bk_l.y + v_bz * bk_l.z);
	// convex over 0 (arrises, rims), concave under; cut in (carving, grooves) and its depth
	float bk_curv = (bk_m.r - 0.5) * 2.0;
	float bk_cav = clamp((0.5 - bk_m.g) * 2.0, 0.0, 1.0);
#endif
#ifdef LIB_TRIM
	vec4 tr_a = texture(trim_a, UV);
	vec4 tr_m = texture(trim_m, UV);
	nw_lit = trim_frame(n, v_w, UV, texture(trim_n, UV).rgb * 2.0 - 1.0);
#endif
	int kd = int(v_kind + 0.5);
	bool brick = kd == 11;
	if (brick) {
		kd = 1;
	}
	vec2 pz = brick ? vec2(0.23, 0.075) : piece;
	float jw = brick ? 0.011 : joint;
	vec2 p = lib_frame(v_w, n, v_l, v_nl, v_seed);
	// the frame of the wear marks (chips, spots, rust, stains): finer on a prop (age.x), the library's own elsewhere
	vec2 pa = p * max(age.x, 1.0);
	float dist = length(VERTEX);
	// the pixel's footprint in metres along the frame (P2-083 fix round: every per-piece term is filtered by it). Taken
	// here, outside any branch; capped by the world footprint where the frame jumps (round a post, between faces).
	float fwm = length(fwidth(v_w));
	vec2 fwp = min(fwidth(p), vec2(fwm));
	float fp = max(fwp.x, fwp.y);
	// the coursing frame (along, up) of a monument and its footprint
	bool cflat = abs(v_nl.y) > 0.7;
	vec2 gl = vec2(v_l.x * cos(course_yaw) + v_l.z * sin(course_yaw), v_l.z * cos(course_yaw) - v_l.x * sin(course_yaw));
	vec2 cf = cflat ? gl.yx : vec2(p.x, v_l.y - courses.w);
	vec2 cfw = min(fwidth(cf), vec2(fwm));
	float near = 1.0 - smoothstep(22.0, 55.0, dist);
	// (P2-744) the sets' planar metres (v down a wall) and gradients, taken outside any branch
	vec2 ss_q = vec2(p.x, -p.y);
	vec2 ss_qdx = dFdx(ss_q);
	vec2 ss_qdy = dFdy(ss_q);
	vec3 ss_pdx = dFdx(v_w);
	vec3 ss_pdy = dFdy(v_w);
	float close = 1.0 - smoothstep(6.0, 18.0, dist);
	bool top = n.y > 0.7;
	bool wall = abs(n.y) <= 0.7;
	// (P2-745) the ground set's share on a paving's top: whole within 30 m, none from 45 m (no read past it)
	float ss_g = (sets_on > 0.5 && set_ground >= 0 && top && detail > 0.5) ? 1.0 - smoothstep(30.0, 45.0, dist) : 0.0;
	vec3 base = mix(tone, tone * v_c.rgb, use_color);
	// the second tone follows the tint where it is more of the same stuff (the other pieces, a newer coat); under
	// paint and on metal it is the primer or the rust, whatever the coat's colour
	bool same = kd <= 3 || kd == 6 || kd == 8;
	vec3 base2 = same ? mix(tone2, tone2 * v_c.rgb, use_color) : tone2;
	if (img_on.x > 0.0) {
		// the block a point lies in (course height, block length of `courses`; one cell when uncoursed) picks its offset
		vec2 bs = courses.x > 0.0 ? courses.yx : vec2(img_on.y);
		vec2 cell = floor(vec2(cf.x / bs.x + lib_hash(vec2(floor(cf.y / bs.y), 3.0)), cf.y / bs.y));
		vec2 iu = cf / img_on.y + vec2(lib_hash(cell + 41.0), lib_hash(cell + 73.0));
		vec3 im = textureGrad(img_tex, iu, dFdx(cf / img_on.y), dFdy(cf / img_on.y)).rgb;
		vec3 mean = max(textureLod(img_tex, vec2(0.5), 12.0).rgb, vec3(0.05));
		vec3 k = mix(vec3(1.0), im / mean, img_on.x);
		base *= k;
		base2 *= k;
	}
	float big = lib_fbm(p * 0.06);
	float mid = lib_fbm(p * 0.45 + 7.0);
	float fine = lib_vn(p * 2.1);
	float grain = lib_vn(p * 23.0);
	// grit about a centimetre across (the noise is mip mapped: it fades to its mean with distance by itself)
	float micro = lib_fbm(p * 37.0 + 17.0);
	vec3 col = base;
	float h = 0.0;
	float r = rough;
	float m = metal;
	float jm = 0.0;
	// (P2-440 round 2) the piece a point lies in (the pieces' cell), for the rubble's own shade per stone
	vec2 pid = vec2(0.0);
	// the joints' share of the height (the bump): a coursed joint's profile is widened to about three pixels, as the
	// bump reads it by screen derivatives a 2 by 2 block at a time (a thin joint drew a dotted serration at 2 m, P2-316)
	float jh = 0.0;
	float chip = 0.0;
	// the A/B of the audit and the cost probe: with `detail` 0 none of the layers below is worked out
	if (detail > 0.5) {
		if (kd == 0) {
			// cast concrete: panels with shutter joints, pour bands, pores, a few rust-brown tie stains
			vec4 pc = lib_pieces_f(p, pz, jw, 0.0, fwp);
			float pf = lib_piece_fade(pz, fwp);
			jm = pc.x;
			col = mix(base, base2, pc.y * 0.6 * pf + 0.3 * (1.0 - pf)) * (0.86 + grain * 0.2 * near + (mid - 0.5) * 0.22);
			// (a pore is a cell 4.5 cm across: gone before it is a pixel)
			float pore = step(0.9, lib_hash(floor(p / 0.045) + 5.0)) * close * smoothstep(0.55, 0.8, lib_vn(p * 9.0)) * (1.0 - smoothstep(0.005, 0.012, fp));
			col *= 1.0 - pore * 0.35;
			col = mix(col, col * 0.6, jm * 0.7);
			h = -(jm * 0.004 + pore * 0.002) + (grain - 0.5) * 0.0015 * near;
		} else if (kd == 1 || kd == 2) {
			// pavers, tiles and dressed stone: every piece its own tone, a few replaced (clean, lighter) and a few cracked,
			// joints packed with dirt; stone has bedding bands and chipped arrises. Every per-piece draw fades to its mean
			// with the pixel's footprint (`pf`) and the joints are filtered (lib_pieces_f): small pavers and bricks at 15 to
			// 60 m were a dither of one tone per piece (P2-083 fix round, Kartavya Path speckle 0.12 to 0.14)
			bool coursed = courses.x > 0.0 && !brick;
			float bond = abs(pz.x - pz.y) > 0.01 ? 0.5 : 0.0;
			vec2 pp = p + (kd == 2 ? (vec2(mid, fine) - 0.5) * 0.004 : vec2(0.0));
			vec4 pc;
			float pf;
			float rim;
			float halo = 0.0;
			if (coursed) {
				// coursed ashlar: bed joints every course, each course's blocks set off by their own amount; the red
				// plinth courses at its step height (its bed joints are the steps' own edges)
				bool red = v_c.r > v_c.g * 1.4;
				vec2 cs = red ? vec2(1.4, 0.5) : courses.yx;
				vec2 q = cf / cs;
				float row = floor(q.y);
				q.x += lib_hash(vec2(row, 3.0));
				vec2 jq = courses.z / cs;
				vec2 fq = cfw / cs;
				float jy = lib_lines(q.y, jq.y, fq.y, jq.y * 0.6);
				float jx = lib_lines(q.x, jq.x, fq.x, jq.x * 0.6);
				pc = vec4(1.0 - (1.0 - jx) * (1.0 - jy), lib_hash(vec2(floor(q.x), row) + 17.0), floor(q.x), row);
				float jyh = lib_lines(q.y, jq.y, fq.y * 3.0, jq.y * 1.4);
				float jxh = lib_lines(q.x, jq.x, fq.x * 3.0, jq.x * 1.4);
				jh = 1.0 - (1.0 - jxh) * (1.0 - jyh);
				pf = lib_piece_fade(cs, cfw);
				// worn arrises a finger wide either side of the joint, and the dirt the rain leaves in a joint, a hand wide
				vec2 rq = jq * 4.0;
				rim = (1.0 - (1.0 - lib_lines(q.x, rq.x, fq.x, rq.x * 0.4)) * (1.0 - lib_lines(q.y, rq.y, fq.y, rq.y * 0.4))) - pc.x;
				vec2 hq = 0.09 / cs;
				halo = lib_lines(q.y, hq.y, fq.y, hq.y * 0.5) * (0.6 + 0.4 * lib_vn(cf * vec2(1.3, 4.0)));
			} else {
				if (rubble.x > 0.0) {
					// (rubble: each row set off by its own amount, the joints wandering by a share of the piece)
					pp.x += lib_hash(vec2(floor(pp.y / pz.y), 5.0)) * pz.x;
					pp += (vec2(lib_vn(p * 2.1 + 3.0), lib_vn(p * 2.1 + 29.0)) - 0.5) * rubble.x * pz;
					bond = 0.0;
				}
				pc = lib_pieces_f(pp, pz, jw * (kd == 2 ? 1.0 + fine : 1.0), bond, fwp);
				jh = pc.x;
				pf = lib_piece_fade(pz, fwp);
				rim = lib_pieces_f(pp, pz, jw * 4.0, bond, fwp).x - pc.x;
				// (P2-745) where a ground set lays the pieces, the procedural pieces fade to their mean
				pc.x *= 1.0 - ss_g;
				jh *= 1.0 - ss_g;
				rim *= 1.0 - ss_g;
				pf *= 1.0 - ss_g;
			}
			jm = pc.x;
			pid = pc.zw;
			float d2 = lib_hash(pc.zw + 41.0);
			// (a monument's blocks differ by a few percent only: a tone per block read as a patchwork, P2-083 step 2)
			col = mix(base, base2, coursed ? 0.5 + (pc.y - 0.5) * 0.35 * pf : mix(0.5, pc.y, pf));
			// (P2-796, ground bench g5: the 7 per metre noise read as a soft camouflage blotch over the forecourt flags at
			// 1.5 m) a laid floor of dressed stone (not coursed) takes a finer, lighter grain: sand grains, not clouds
			float gstone = (kd == 2 && !coursed) ? (lib_vn(p * 7.0) - 0.5) * 0.06 + (lib_vn(p * 29.0 + 3.0) - 0.5) * 0.1 : (lib_vn(p * 7.0) - 0.5) * 0.16;
			col *= 0.9 + gstone * near + (mid - 0.5) * 0.14;
			if (kd == 2) {
				col *= 0.94 + 0.12 * lib_fbm(vec2(p.x * 0.8, p.y * 6.0) + mix(4.5, pc.y * 9.0, pf));
			}
			if (coursed && weather.w > 0.0) {
				// a weathered monument's blocks each a tone and a shade of their own (P2-316, the dated photos: lighter
				// pinkish and darker brown blocks side by side, a few newer replacements)
				// (round 2: the photos' wall is a patchwork of browner, mauver and grimy blocks, a few buff replacements)
				float bt = lib_hash(pc.zw + 77.0);
				float bk = lib_hash(pc.zw + 91.0);
				float bw = pf * weather.w;
				col *= 1.0 + (bt - 0.5) * 0.34 * bw;
				col *= mix(vec3(1.0), bk < 0.5 ? vec3(1.07, 0.97, 0.92) : vec3(0.97, 0.98, 1.04), abs(bk - 0.5) * 2.0 * bw);
				float odd = lib_hash(pc.zw + 113.0);
				col *= mix(vec3(1.0), odd > 0.95 ? vec3(1.2, 1.1, 0.96) : vec3(0.74, 0.71, 0.7), (step(0.95, odd) + step(odd, 0.1)) * bw);
			}
			// worn arrises: a lighter, polished rim just inside each joint
			col = mix(col, col * 1.16 + 0.004, rim * (0.25 + wear * 0.35) * near);
			float fresh = step(0.94, d2) * pf * (coursed ? 0.0 : 1.0);
			col = mix(col, base * 1.18, fresh * 0.6 * near);
			// a crack across a piece: a thin dark line along one of its diagonals
			vec2 f = fract(pp / pz + vec2(step(1.0, mod(floor(pp.y / pz.y), 2.0)) * bond, 0.0)) - 0.5;
			// (P2-083 step 2: a ruler-straight diagonal on one stone in twenty read as drawn at 1 m; now fewer where the
			// surface is kept, and the line wanders; never on a piece bigger than a slab, where it would cross a monument)
			float wob = (lib_vn(p * 14.0 + pc.y * 7.0) - 0.5) * 0.09;
			float crack = step(d2, 0.02 + wear * 0.07) * step(max(pz.x, pz.y), 4.0) * (1.0 - smoothstep(0.0, 0.035, abs(f.x - f.y * (d2 * 30.0 - 1.0) + wob) - 0.005)) * close * pf * (coursed ? 0.0 : 1.0);
			if (brick) {
				// fired brick: each its own burn, a few dark headers, grey cement mortar raked back and dirty
				col *= 1.0 + (lib_hash(pc.zw + 23.0) - 0.5) * 0.36 * pf;
				col = mix(col, col * vec3(0.6, 0.5, 0.5), step(0.9, lib_hash(pc.zw + 61.0)) * pf);
				col = mix(col, vec3(0.19, 0.18, 0.165) * (0.75 + 0.5 * fine), jm * 0.9);
				h = -jm * 0.006 + (pc.y - 0.5) * 0.003 * near * pf + (grain - 0.5) * 0.0016 * near;
			} else {
				col = mix(col, col * 0.45, max(jm * (0.55 + wear * 0.3), crack * 0.7));
				col *= 1.0 - halo * 0.1;
				// (a coursed monument's blocks lie flush: a height of its own per block stepped at every joint, and the bump's
				// 2 by 2 derivatives drew that step as a dotted line along the joint at 2 m, P2-316)
				h = -(jh * 0.005 + crack * 0.003) + (pc.y - 0.5) * 0.002 * near * pf * (coursed ? 0.0 : 1.0) + (grain - 0.5) * 0.001 * near;
			}
		} else if (kd == 3) {
			// plaster and painted masonry: trowel undulation, hairline cracks, patches of newer paint, flaking at wear
			// (P2-275: the audit read a painted plinth at 2 m as 0.0026 near detail against 0.011: the grain of the
			// render, sand and brush up close, much stronger, still fading with `near`)
			col = base * (0.92 + (mid - 0.5) * 0.2 + (grain - 0.5) * 0.3 * near);
			// (P2-298: a painted wall at 5 to 25 m read as one flat tone, 0.004 to 0.008 near detail against 0.011: the
			// grain is mipped away there) the trowel and brush unevenness of the render, a hand across, and the paint's
			// own mottle a few centimetres across, both fading with distance
			// (stronger from 8 to 20 m on: in the shade of a north face at 20 to 25 m it still read 0.0076)
			float mfar = 1.0 + 1.2 * smoothstep(8.0, 20.0, dist);
			col *= 1.0 + ((lib_vn(p * 6.5 + 13.0) - 0.5) * 0.18 + (lib_fbm(p * 2.6 + 29.0) - 0.5) * 0.12) * near * mfar;
			float patchy = smoothstep(0.6, 0.66, lib_fbm(p * 0.23 + 31.0)) * wear;
			col = mix(col, base2, patchy * 0.6);
			float hair = (1.0 - smoothstep(0.004, 0.02, abs(lib_fbm(p * 0.9 + 11.0) - 0.5))) * smoothstep(0.45, 0.7, big) * near * (0.4 + wear);
			col *= 1.0 - hair * 0.4 * hairline;
			chip = smoothstep(0.72, 0.78, lib_fbm(pa * 1.7 + 53.0)) * smoothstep(0.5, 0.9, wear + fine * 0.4) * near;
			col = mix(col, base2 * 0.8 + 0.02, chip * 0.7);
			h = (mid - 0.5) * 0.004 - hair * 0.002 - chip * 0.002;
			if (render.x > 0.0) {
				// painted render (P2-298, the critic: "the same soft blotch on every wall", "no joint or pore"): every bay
				// its own coat (a newer or older paint, a shade off in tone and hue), the coat faded chalky high up where
				// the sun has it, pores and pits in the sand render, a cut joint every piece.x, and where the paint has
				// flaked the grey cement shows with a dark rim of lifted paint
				vec2 bay = floor(vec2(p.x / render.x, p.y / (render.x * 0.7)));
				float hb = lib_hash(bay + 7.0);
				float hb2 = lib_hash(bay + 19.0);
				col *= 1.0 + (hb - 0.5) * render.y;
				col = mix(col, col * vec3(1.07, 0.95, 0.88), hb2 * render.y * 1.4);
				if (contact_mode == 1 && render.w > 0.0) {
					float fade = smoothstep(render.w * 0.45, render.w, v_l.y) * (0.6 + 0.4 * lib_fbm(p * 0.4 + 3.0));
					col = mix(col, col * 1.18 + vec3(0.03, 0.026, 0.022), fade * 0.45);
				}
				// (a pore is a round dot a third of its 2.2 cm cell, off its centre; a pit a 6 cm cell's: never the whole
				// cell, which read as square pixels)
				float pz2 = 1.0 - smoothstep(0.004, 0.01, fp);
				vec2 pc0 = floor(p / 0.022);
				vec2 po = fract(p / 0.022) - 0.5 - (vec2(lib_hash(pc0 + 1.0), lib_hash(pc0 + 2.0)) - 0.5) * 0.4;
				float pore = step(1.0 - render.z * 0.25, lib_hash(pc0 + 5.0)) * (1.0 - smoothstep(0.12, 0.2, length(po))) * smoothstep(0.35, 0.6, lib_vn(p * 6.0 + 2.0)) * pz2;
				vec2 pc1 = floor(p / 0.06);
				vec2 pq = fract(p / 0.06) - 0.5 - (vec2(lib_hash(pc1 + 3.0), lib_hash(pc1 + 4.0)) - 0.5) * 0.5;
				float pit = step(1.0 - render.z * 0.08, lib_hash(pc1 + 9.0)) * (1.0 - smoothstep(0.1, 0.22, length(pq))) * pz2;
				col *= 1.0 - pore * 0.4 - pit * 0.3;
				float cj = 0.0;
				if (piece.x >= 1.0 && wall) {
					cj = lib_lines(p.x / piece.x, joint / piece.x, fwp.x / piece.x, joint / piece.x * 0.6);
					col = mix(col, col * 0.42, cj * 0.85);
				}
				// (walls only: a trodden step or a coping wears, it does not flake; small and rare, a palm across)
				float fl = lib_fbm(pa * 1.6 + 211.0);
				float flake = smoothstep(0.745, 0.765, fl) * smoothstep(0.45, 0.8, wear + fine * 0.3) * near * float(wall);
				float lift = (smoothstep(0.725, 0.745, fl) * near * float(wall) - flake);
				vec3 cement = vec3(0.17, 0.15, 0.125) * (0.8 + grain * 0.35);
				col = mix(col, col * 0.62, max(lift, 0.0) * 0.6);
				col = mix(col, cement, flake * 0.9);
				h += -(pore * 0.0012 + pit * 0.002 + cj * 0.004 + flake * 0.0015) + max(lift, 0.0) * 0.0008;
			}
			if (lime.x > 0.0 && wall) {
				// limewash up close (P2-314: the Lal Mandir's north face in the afternoon shade, along the Chowk at a grazing
				// angle, read 0.006 to 0.011 near detail against 0.0105: the noise texture is mipped to its mean there)
				// the lime's chalky cloud at every scale the screen can draw, 1.5 to 12 cm
				float cloud = lime_oct(p + 3.1, vec2(0.015), fwp) + lime_oct(p + 7.7, vec2(0.03), fwp) * 0.9
					+ lime_oct(p + 1.3, vec2(0.06), fwp) * 0.8 + lime_oct(p + 5.9, vec2(0.12), fwp) * 0.6;
				// the brush: a wide lime brush worked in crossing strokes a hand long and two fingers wide (turned
				// 40 degrees each way, their footprint turned with them), and the horizontal drag of the last pass, long
				// and thin, which is what a view along the wall still draws
				const float bc = 0.766;
				const float bs = 0.643;
				vec2 q1 = vec2(p.x * bc + p.y * bs, p.y * bc - p.x * bs);
				vec2 q2 = vec2(p.x * bc - p.y * bs, p.y * bc + p.x * bs);
				vec2 fr = vec2(fwp.x * bc + fwp.y * bs, fwp.y * bc + fwp.x * bs);
				float xw = smoothstep(0.35, 0.65, lib_fbm(p * 1.3 + 151.0));
				float stroke = mix(lime_oct(q1 + 11.0, vec2(0.22, 0.022), fr), lime_oct(q2 + 13.0, vec2(0.22, 0.022), fr), xw);
				float drag = lime_oct(p + 17.0, vec2(0.45, 0.018), fwp) + lime_oct(p + 19.0, vec2(0.9, 0.045), fwp) * 0.8;
				col *= 1.0 + lime.x * (cloud * 0.9 + stroke * 0.8 + drag * 0.9);
				h += (stroke + drag * 0.5) * 0.0005;
				if (contact_mode == 1) {
					float hl = max(v_l.y, 0.0);
					// rising damp from the washed paving: the coat darker and richer under a ragged top that wanders
					// along the wall, a dark tide mark at the top where the water stops, blotchy inside
					if (lime.y > 0.0) {
						float dtop = lime.y * (0.7 + 0.6 * lib_fbm(vec2(pa.x * 0.7, 3.0) + 37.0)) + lime_oct(vec2(p.x, 0.5), vec2(0.09, 1.0), fwp) * 0.08;
						float damp = (1.0 - smoothstep(dtop - 0.12, dtop + 0.01, hl)) * (0.75 + 0.5 * (lime_oct(p + 23.0, vec2(0.05), fwp) + lime_oct(p + 29.0, vec2(0.16, 0.08), fwp)));
						col = mix(col, col * vec3(0.66, 0.62, 0.62), clamp(damp, 0.0, 1.0) * 0.8);
						float tide = (1.0 - smoothstep(0.006, 0.03, abs(hl - dtop - 0.005))) * (0.6 + 0.4 * lib_vn(vec2(p.x * 4.0, 1.0)));
						col = mix(col, col * 0.6 + LIB_GRIME * 0.4, tide * 0.55);
						r = mix(r, 0.97, damp * 0.4);
					}
					// the coat flaked off at the foot in patches a palm to a forearm across, more of it lower down: an older
					// white coat under it, or the grey lime plaster where both have gone, with a pale lifted rim
					if (lime.z > 0.0) {
						float fl = lib_fbm(pa * 2.4 + 301.0) + lime_oct(pa + 31.0, vec2(0.04), fwp) * 0.12;
						float thr = mix(0.55, 0.74, smoothstep(0.0, lime.z, hl));
						float band = 1.0 - smoothstep(lime.z * 0.8, lime.z, hl);
						// (P2-754, punch rows 36 and 38: flat grey-white blocks with hard edges read as stuck-on patches by day and
						// night) the break is soft over a finger, broken by grain, and what shows is the brown lime plaster
						// stained by the wall's own coat and the street's grime (darker than the paint, never paler)
						float off = smoothstep(thr, thr + 0.035, fl + (lime_oct(pa + 41.0, vec2(0.015), fwp) - 0.5) * 0.04) * band;
						float rim = (smoothstep(thr - 0.03, thr - 0.01, fl) * band - off);
						vec3 under = mix(vec3(0.2, 0.15, 0.12), vec3(0.11, 0.09, 0.08), smoothstep(0.3, 0.55, lib_fbm(pa * 3.7 + 307.0)));
						under = mix(under, col * 0.6, 0.35) * (1.0 + lime_oct(p + 37.0, vec2(0.02), fwp) * 0.5);
						col = mix(col, col * 0.85, max(rim, 0.0) * 0.4);
						col = mix(col, under, off * 0.75);
						h += -off * 0.0012 + max(rim, 0.0) * 0.0006;
					}
				}
			}
		} else if (kd == 4 || kd == 9) {
			// painted metal, plastic and rubber: an even coat, chips down to the primer or the steel (tone2) where it is
			// worn, scuffs, rust running down from the chips
			col = base * (0.95 + (mid - 0.5) * 0.1);
			// (P2-298: a painted iron post at 1.5 m read one tone, 0.0093 against 0.011) the coat weathered unevenly: chalky,
			// sun-faded patches, darker dirt held in the brush marks and the pitting of old paint over iron (a centimetre
			// or two across: on an 8 cm post the only scale that shows within a few pixels), close up only
			col *= 1.0 + ((lib_vn(pa * 9.0 + 5.0) - 0.5) * 0.16 + (lib_vn(vec2(pa.x * 4.0, pa.y * 26.0) + 19.0) - 0.5) * 0.1
				+ (lib_vn(pa * 55.0 + 3.0) - 0.5) * 0.3) * close * (0.4 + wear);
			chip = smoothstep(0.7 - wear * 0.12, 0.76 - wear * 0.12, lib_fbm(pa * 3.1 + 71.0)) * smoothstep(0.3, 0.6, lib_vn(pa * 11.0)) * near;
			float scuff = (1.0 - smoothstep(0.0, 0.03, abs(lib_fbm(vec2(pa.x * 1.3 + pa.y * 0.4, pa.y * 9.0)) - 0.5))) * close * wear;
			col = mix(col, col * 1.25 + 0.01, scuff * 0.35);
			if (kd == 4) {
				float run = chip > 0.0 ? 0.0 : smoothstep(0.62, 0.7, lib_fbm(vec2(pa.x * 3.1 + 71.0, pa.y * 0.9 + 73.0))) * wear * near * float(wall);
				col = mix(col, base2, chip * 0.85);
				col = mix(col, col * vec3(0.8, 0.62, 0.45), run * 0.35);
				r = mix(r, 0.85, chip);
				m = mix(m, 0.0, chip);
			} else {
				col = mix(col, base2, chip * 0.3);
			}
			h = -chip * 0.0008;
		} else if (kd == 5) {
			// bare and galvanised metal: a soft mottle (no hard cells: they read as blocky patches), faint drawn lines
			// along the piece, pale zinc bloom, rust spots where water sits
			float sp = lib_vn(p * vec2(27.0, 11.0) + 3.0);
			float drawn = lib_vn(vec2(p.x * 61.0, p.y * 1.7));
			col = base * (0.92 + (sp - 0.5) * 0.28 * close + (drawn - 0.5) * 0.22 * near + (mid - 0.5) * 0.14);
			float bloom = smoothstep(0.55, 0.75, lib_fbm(pa * 0.8 + 37.0)) * wear;
			col = mix(col, col * 1.12 + 0.01, bloom * 0.5);
			float rust = smoothstep(0.68, 0.76, lib_fbm(pa * 1.9 + 91.0)) * wear * near;
			col = mix(col, base2 * (0.8 + grain * 0.4), rust);
			r = mix(r + bloom * 0.15, 0.9, rust);
			m = mix(m, 0.0, rust);
			h = rust * 0.0006;
		} else if (kd == 6) {
			// earth: packed soil with grit, pebbles and dry cracks
			col = mix(base, base2, smoothstep(0.35, 0.65, mid)) * (0.82 + big * 0.3 + (grain - 0.5) * 0.25 * near);
			vec2 pc = floor(p / 0.12);
			vec2 pf = fract(p / 0.12) - 0.5 + (vec2(lib_hash(pc + 1.0), lib_hash(pc + 2.0)) - 0.5) * 0.5;
			float peb = step(0.86, lib_hash(pc + 9.0)) * (1.0 - smoothstep(0.1, 0.22, length(pf))) * near * (1.0 - smoothstep(0.012, 0.035, fp));
			// (a dark damp soil, a planter's, has grit of its own colour, not pale gravel: P2-155 round 3)
			vec3 pebc = lib_luma(base) < 0.06 ? base * 1.7 + 0.01 : vec3(0.2, 0.19, 0.17);
			col = mix(col, pebc * (0.7 + lib_hash(pc + 4.0) * 0.6), peb * 0.7);
			h = peb * 0.006 + (grain - 0.5) * 0.004 * near;
		} else if (kd == 7) {
			// still water: dark and green-brown, slow ripples, scum drifting in streaks; it mirrors the sky
			vec2 q = p * 0.35 + vec2(TIME * 0.02, TIME * 0.013);
			float rip = lib_fbm(q * 2.0) * 0.6 + lib_fbm(q * 5.3 - vec2(TIME * 0.03, 0.0)) * 0.4;
			float scum = smoothstep(0.55, 0.75, lib_fbm(p * vec2(0.05, 0.2) + 3.0));
			col = mix(base, base2, scum * 0.6) * (0.85 + rip * 0.3);
			h = (rip - 0.5) * 0.02;
			r = mix(0.12, 0.6, scum);
		} else {
			// wood: planks with grain along them, each its own tone, grey where the weather has had it
			vec4 pc = lib_pieces_f(p, pz, jw, 0.5, fwp);
			jm = pc.x;
			float g = lib_fbm(vec2(p.x * 1.1 + pc.y * 13.0, p.y * 14.0));
			col = mix(base, base2, pc.y * 0.7) * (0.8 + g * 0.4);
			col = mix(col, vec3(lib_luma(col)) * vec3(1.0, 0.98, 0.94), wear * 0.45 * smoothstep(0.3, 0.7, big));
			col = mix(col, col * 0.4, jm * 0.8);
			h = -jm * 0.004 + (g - 0.5) * 0.0015 * near;
		}
		// where the pieces blur into their mean (lib_piece_fade) the eye still reads an uneven lay: a soft mottle a few
		// pieces across, from the mipped noise, so a far floor or panel wall is never one flat tone
		if (kd <= 2) {
			float lay = 1.0 - lib_piece_fade(brick ? vec2(0.23, 0.075) : pz, fwp);
			col *= 1.0 + ((lib_fbm(p * vec2(0.5, 1.2) / max(pz.x, 0.1) + 5.0) - 0.5) * 0.3 + (lib_fbm(p * 0.35 + 9.0) - 0.5) * 0.18) * lay;
		}
		// variation across the whole surface, a few percent, so no two stretches match, and grit up close (less on a
		// smooth coat or water)
		col *= 0.94 + big * 0.12;
		col *= 1.0 + (micro - 0.5) * (kd == 7 ? 0.0 : (kd == 4 || kd == 9 ? 0.3 : 0.55));
		h += (micro - 0.5) * (kd == 7 || kd == 4 || kd == 9 ? 0.0 : 0.0006) * near;
		// the seam: how far this point is from where the surface meets another
		float seam = 99.0;
		float seam2 = 99.0;
		if (contact_mode == 1) {
			seam = max(v_l.y, 0.0);
		} else if (contact_mode == 2) {
			seam = (1.0 - v_c.a) * 0.6;
		} else if (contact_mode == 4) {
			seam = UV.x > 0.5 ? max(v_l.y - UV.y, 0.0) : 99.0;
		} else if (contact_mode == 3) {
			// (P2-469) outside the cover image no seam data: its clamped edge pixels drew stripes across the whole map
			vec2 cuv = (v_w.xz - cover_rect.xy) / cover_rect.zw;
			if (cuv.x >= 0.0 && cuv.y >= 0.0 && cuv.x <= 1.0 && cuv.y <= 1.0) {
				vec4 f = texture(cover_field, cuv);
				seam = f.g * 25.5;
				seam2 = f.b * 25.5;
			}
		}
		float contact = 0.0;
		if (kd != 7) {
			if (contact_mode == 3) {
				// a floor: a dusty band at the kerb, thicker in places, and a darker one at the foot of the walls
				float kerb_band = 1.0 - smoothstep(0.2, 0.8 + mid * 0.7, seam + (fine - 0.5) * 0.3);
				float wall_band = 1.0 - smoothstep(0.1, 0.5 + mid * 0.5, seam2);
				col = mix(col, col * 0.62 + LIB_DUST * 0.2, kerb_band * (0.5 + wear * 0.5));
				col = mix(col, col * 0.68, wall_band * 0.6);
				contact = max(kerb_band, wall_band);
			} else if (contact_mode != 0) {
				// a wall, a post, a pier: splash and damp rising from the ground, dust in the corner
				contact = lib_contact(seam, 0.28 + wear * 0.3, p);
				col = mix(col, col * 0.5 + LIB_GRIME, contact * (0.45 + wear * 0.4));
				col = mix(col, LIB_DUST * 0.8, (1.0 - smoothstep(0.0, 0.07, seam)) * 0.5);
			}
			if (weather != vec4(0.0) && contact_mode == 4 && UV.x > 1.01 && wall) {
				// a monument weathered by cause (P2-316, `weather`): heights over the piece's foot and under its top
				float hf = seam;
				float dt = UV.x - 1.0 - hf;
				// rising damp: the wet stone darker, duller and a little cooler; its top wanders up and down along the wall
				// and is ragged at a hand's scale, and the wet front stops at a line (the verifier, round 1: "a pale hazy smear
				// floating on the wall"; P2-316 round 2: a tide mark and a salt crust with a cause, not a haze)
				float wand = lib_fbm(vec2(p.x * 0.09, 1.3) + 3.0);
				float rag = lib_fbm(vec2(p.x * 1.6, 0.7) + 11.0);
				float dtop = weather.x * (0.55 + 0.9 * wand) + (rag - 0.5) * 0.3;
				float damp = (1.0 - smoothstep(dtop - 0.22, dtop + 0.02, hf)) * (0.8 + 0.2 * lib_vn(p * vec2(0.6, 1.4) + 17.0));
				vec3 wet = mix(col, vec3(lib_luma(col)), 0.25) * vec3(0.6, 0.58, 0.6);
				col = mix(col, wet, damp * 0.85);
				r = mix(r, 0.97, damp * 0.4);
				// the tide mark: the dirt the wet front carries up and leaves at its top, a brown line two fingers wide
				float tm = (1.0 - smoothstep(0.012, 0.04, abs(hf - dtop))) * (0.7 + 0.3 * lib_vn(p * vec2(6.0, 2.0) + 5.0));
				col = mix(col, col * 0.5 + LIB_GRIME * 0.6, tm * 0.7);
				// the salt the water leaves where it dries: a white crust over the tide mark, crisp at the line and thinning
				// upward over a hand, grainy, broken here and there along the wall (a thin crust: the stone shows through)
				float sh = 0.06 + 0.16 * lib_fbm(vec2(p.x * 0.7, 3.0) + 23.0);
				// (its foot frayed a few millimetres: a clean curve read as cut paper at 2 m)
				float above = hf - dtop - 0.015 + (lib_vn(p * vec2(38.0, 5.0) + 3.0) - 0.5) * 0.025 * near;
				float crust = step(0.0, above) * (1.0 - smoothstep(0.0, sh, above));
				float grain = smoothstep(0.3, 0.7, lib_vn(p * vec2(13.0, 19.0) + 31.0) * 0.55 + lib_vn(p * vec2(4.0, 7.0) + 7.0) * 0.45 + (1.0 - above / sh) * 0.3);
				float gaps = smoothstep(0.3, 0.45, lib_fbm(vec2(p.x * 0.35, 9.0) + 29.0));
				float salt = crust * gaps * mix(0.7, grain, near);
				col = mix(col, col * 0.55 + vec3(0.16, 0.15, 0.145), clamp(salt * weather.y, 0.0, 1.0) * 0.75);
				// the parapet sheds its water through the merlons' gaps: runs down from the crest, each its own length and
				// width, soot-grey (the city's grime carried down) or pale (lime washed out of the pointing), and a grimy
				// film just under the crest
				float wl = floor(p.x / 1.85);
				float wx = fract(p.x / 1.85);
				float wh = lib_hash(vec2(wl, 7.0));
				float ww = 0.16 + 0.2 * lib_hash(vec2(wl, 11.0));
				float wob = (lib_vn(vec2(wl * 3.1, dt * 0.8)) - 0.5) * 0.18;
				float rlen = mix(1.5, 7.0, lib_hash(vec2(wl, 13.0)));
				float wrun = (1.0 - smoothstep(ww * 0.35, ww, abs(wx - 0.5 - wob))) * (1.0 - smoothstep(rlen * 0.35, rlen, dt + (lib_vn(vec2(wl, dt * 2.0)) - 0.5) * 0.8)) * step(0.0, dt) * step(0.35, wh) * (0.6 + 0.4 * lib_fbm(vec2(p.x * 3.0, dt * 0.7) + 41.0));
				// (soot-grey or, one run in four, lime washed out of the pointing: pale and chalky, brightest near its source)
				vec3 wc = wh > 0.75 ? mix(col, vec3(lib_luma(col)) * 1.4 + vec3(0.03, 0.028, 0.026), 0.55 * (1.0 - smoothstep(0.0, rlen, dt) * 0.5)) : col * 0.4 + vec3(0.008, 0.0075, 0.0075);
				col = mix(col, wc, wrun * weather.z * 0.85);
				// under the merlons the city's soot settles and the rain draws it down: a dark film a metre or two deep,
				// its lower edge hanging in streaks of its own (the dated photos: black under the crest and the string
				// courses, round 1's film "faint")
				// (a neutral soot, not the library's olive grime: on the mauve-red stone that read as a green tinge)
				float hang = 2.2 + 2.0 * lib_fbm(vec2(p.x * 0.5, 2.0)) + 2.0 * smoothstep(0.45, 0.8, lib_vn(vec2(p.x * 3.3, 0.5)));
				float film = (1.0 - smoothstep(hang * 0.3, hang, dt)) * step(0.0, dt) * (0.7 + 0.3 * lib_vn(vec2(p.x * 6.0, dt * 1.5) + 13.0));
				col = mix(col, col * 0.22 + vec3(0.004), film * weather.z);
				// (soot is matte: the glancing sky's sheen lifted it to a pale olive from the foot of the wall)
				r = mix(r, 1.0, film * weather.z);
				// water stains: big soft patches a few metres across, darker and a little browner
				float stain2 = smoothstep(0.55, 0.78, lib_fbm(p * vec2(0.22, 0.32) + 57.0));
				col = mix(col, col * vec3(0.8, 0.77, 0.74), stain2 * weather.w);
				// the city's dust film in patches, as a shade of the stone itself (round 2: the library's film adds a fixed
				// buff, which on a dark red stone turned olive and lifted the soot; such a stone sets `age` w to 0)
				float dust = smoothstep(0.35, 0.8, lib_fbm(p * 0.9 + 23.0)) * (0.6 + 0.4 * (1.0 - smoothstep(0.0, 4.0, hf)));
				col = mix(col, mix(col, vec3(lib_luma(col)) * vec3(1.3, 1.18, 1.05), 0.45), dust * weather.w * 0.5);
			}
			if (rubble != vec4(0.0) && contact_mode == 4 && UV.x > 1.01) {
				// pitched rubble under a lime wash (`rubble`, P2-440 round 2): every stone its own shade under the wash, the
				// wash worn off the proud stones and gone dark in the joints, the toe damp from the bed with a ragged top,
				// grass and weeds in the joints and thick on the toe, a soot and grime film in patches, heavier under the head
				float hf = seam;
				float dt = UV.x - 1.0 - hf;
				float st = lib_hash(pid + 131.0);
				col *= 0.92 + st * 0.14;
				col = mix(col, col * vec3(0.92, 0.95, 1.0) * 0.86, step(0.85, lib_hash(pid + 149.0)) * 0.4);
				// (the wash fills the joints: a softer, washed line, not the paving's dark grid)
				col = mix(col, base * vec3(0.9, 0.86, 0.84) * 0.7, jm * 0.6);
				float wand = lib_fbm(vec2(p.x + p.y, 1.3) * 0.11 + 3.0);
				float dtop = rubble.y * (0.6 + 0.8 * wand) + (lib_fbm(p * 1.7 + 11.0) - 0.5) * 0.25;
				// (the slope only: an upright face of the same wash, the bank's coping, stands out of dry ground)
				float slope = smoothstep(0.35, 0.6, n.y);
				float damp = (1.0 - smoothstep(dtop - 0.35, dtop + 0.05, hf)) * slope;
				col = mix(col, mix(col, vec3(lib_luma(col)), 0.3) * vec3(0.55, 0.54, 0.56), damp * 0.8);
				r = mix(r, 0.97, damp * 0.4);
				float sootp = smoothstep(0.42, 0.72, lib_fbm(p * vec2(0.55, 0.55) + 91.0)) * (0.45 + 0.55 * (1.0 - smoothstep(0.2, 1.4, dt)));
				col = mix(col, col * 0.42 + vec3(0.006, 0.0055, 0.005), sootp * rubble.w);
				r = mix(r, 1.0, sootp * rubble.w);
				// grass and weeds: clumps over the damp toe, and a tuft here and there up the slope where a joint holds soil
				float clump = smoothstep(0.4, 0.62, lib_fbm(p * 1.3 + 57.0)) * (1.0 - smoothstep(0.2, 0.7 + dtop, hf));
				float tuft = smoothstep(0.45, 0.8, lib_vn(p * 9.0 + 71.0)) * (0.55 + 0.45 * lib_vn(p * 23.0 + 5.0));
				float lone = step(0.9, lib_hash(floor(p / 0.6) + 7.0)) * (1.0 - smoothstep(0.08, 0.2, length(fract(p / 0.6) - 0.5 + (lib_vn(p * 11.0) - 0.5) * 0.12)));
				float weed = clamp(max(clump * tuft * 1.4, lone * 0.9), 0.0, 1.0) * rubble.z * slope;
				vec3 blade = mix(vec3(0.035, 0.05, 0.016), vec3(0.09, 0.085, 0.04), lib_vn(p * 5.0 + 41.0));
				col = mix(col, blade * (0.75 + 0.5 * lib_vn(p * 31.0 + 9.0)), weed);
				r = mix(r, 0.85, weed);
				// (the weeds stand proud; the joints keep the library's depth: a deeper one stepped along the wandering joint
				// in the bump's 2 by 2 derivatives and drew a jagged black outline at 2 m)
				h += weed * 0.003 * near;
			}
			// rain runs down walls; dust settles on tops; floors get big soft stains and small dark spots (gum, oil, paan).
			// Every mask is read outside the branches on the normal (texture derivatives)
			float fw = float(wall);
			float ft = float(top);
			float streak = lib_streak(age.x > 0.0 ? vec2(pa.x, p.y * age.x * 2.0) : p) * (0.35 + wear * 0.65) * near * fw;
			col *= 1.0 - streak * (kd == 4 || kd == 5 || kd == 9 ? 0.16 : 0.28);
			float dusty = smoothstep(0.35, 0.75, big) * (0.3 + wear * 0.5) * ft;
			col = mix(col, col * 0.85 + LIB_DUST * 0.22, dusty * (kd <= 2 ? 0.5 : 0.8));
			if (kd <= 2) {
				float stain = smoothstep(0.6, 0.75, lib_fbm(pa * 0.33 + 13.0)) * ft;
				col *= 1.0 - stain * (0.12 + wear * 0.2);
				vec2 sc = floor(p / 0.23);
				vec2 sf = fract(p / 0.23) - 0.5 + (vec2(lib_hash(sc + 1.0), lib_hash(sc + 2.0)) - 0.5) * 0.4;
				float spot = step(1.0 - 0.02 * (0.4 + wear), lib_hash(sc + 9.0)) * step(rubble.x, 0.0) * near * (1.0 - smoothstep(0.012, 0.035, fp)) * (1.0 - smoothstep(0.08, 0.22, length(sf))) * ft;
				col = mix(col, lib_hash(sc + 4.0) < 0.6 ? vec3(0.03, 0.028, 0.026) : vec3(0.14, 0.014, 0.008), spot * 0.7);
				r = mix(r, 0.6, spot * 0.5);
			}
			// exposed corners: paint and plaster chip, stone and concrete polish lighter
			float e_geo = lib_edge(n, dist);
#ifdef LIB_BAKE
			// the baked build's arrises, not the low mesh's facets
			e_geo = max(e_geo * 0.25, smoothstep(0.12, 0.55, bk_curv) * (1.0 - smoothstep(25.0, 50.0, dist)));
#endif
			float edge = e_geo * (0.4 + wear * 0.6) * (0.55 + 0.45 * lib_vn(pa * 6.0 + 1.0));
			if (kd == 4) {
				col = mix(col, base2 * 1.1, edge * 0.8);
				r = mix(r, 0.75, edge);
			} else {
#ifdef LIB_BAKE
				// (a baked arris: a worn, lighter rim, softer than the facet edge of a plain mesh)
				col = mix(col, col * 1.14 + 0.006, edge * 0.55);
#else
				col = mix(col, col * 1.3 + 0.012, edge * 0.55);
#endif
			}
			if (age.x > 0.0) {
				// a street prop's age, every mark from its cause (P2-155 round 2): the mesh's own height is the height
				// over the ground (its origin stands on it)
				float hgt = max(v_l.y, 0.0);
				if (age.y > 0.0 && contact_mode == 1) {
					// road dust and dried splash up to age.y, its top ragged and dribbling down, mud specks low down
					float rag = lib_fbm(vec2(pa.x * 1.3, 2.0) + 7.0);
					float drip = smoothstep(0.55, 0.75, lib_vn(vec2(pa.x * 9.0, 1.0))) * 0.6;
					float topy = age.y * (0.5 + rag * 0.9 + drip);
					float band = (1.0 - smoothstep(topy * 0.4, topy, hgt)) * (0.55 + 0.45 * lib_fbm(pa * 2.3 + 3.0));
					vec3 dust = mix(LIB_DUST * 1.75, vec3(lib_luma(col)) * 0.9, 0.2);
					col = mix(col, dust, band * 0.45);
					float speck = smoothstep(0.66, 0.72, lib_vn(pa * 27.0 + 9.0)) * (1.0 - smoothstep(0.0, topy, hgt)) * close;
					col = mix(col, col * 0.55 + LIB_GRIME, speck * 0.4);
					r = mix(r, 0.95, band * 0.8);
					m = mix(m, 0.0, band);
				}
				if (age.z > 0.0) {
					// runs: water that sat on a ledge, a bolt or a joint and ran down the face, each its own length
					float lane = lib_vn(vec2(pa.x * 7.0, 5.0));
					float len = lib_fbm(vec2(pa.x * 3.0, p.y * 1.5 * age.x) + lane * 3.0);
					float run = smoothstep(0.54, 0.68, len) * smoothstep(0.45, 0.62, lane) * fw * near;
					vec3 rc = (kd == 4 || kd == 5) ? base2 * 0.85 : col * 0.6;
					col = mix(col, rc, run * age.z * 0.6);
					r = mix(r, 0.85, run * age.z * 0.5);
				}
				if (age.w > 0.0) {
					// the city's grime film, in patches and heavier low down; paint and plastic faded by the sun on top
					float film = smoothstep(0.3, 0.8, lib_fbm(pa * 0.9 + 23.0)) * (0.5 + 0.5 * (1.0 - smoothstep(0.0, 1.5, hgt)));
					col = mix(col, col * 0.68 + LIB_DUST * 0.16, film * age.w * 0.6);
					if (kd == 4 || kd == 9) {
						float sun = clamp(n.y * 0.5 + 0.5, 0.0, 1.0);
						col = mix(col, vec3(lib_luma(col)) * vec3(1.1, 1.03, 0.96) + 0.012, age.w * 0.3 * sun * (0.6 + 0.4 * big));
					}
					r = mix(r, 0.9, film * age.w * 0.4);
				}
				if (marks.x > 0.0) {
					// kicks and knocks: short horizontal scuffs and knocked-off arrises in the band shoes and wheels reach
					float kb = (1.0 - smoothstep(marks.x * 0.6, marks.x * (0.9 + 0.3 * lib_vn(vec2(pa.x * 2.0, 3.0))), hgt)) * fw;
					float sc = (1.0 - smoothstep(0.0, 0.06, abs(lib_fbm(vec2(pa.x * 0.7, pa.y * 14.0) + 41.0) - 0.5))) * smoothstep(0.5, 0.75, lib_vn(pa * 3.0 + 19.0));
					col = mix(col, kd == 4 || kd == 9 ? base2 * 0.9 : col * 1.18 + 0.015, sc * kb * close * 0.7);
					float knock = e_geo * kb * smoothstep(0.55, 0.7, lib_vn(pa * 5.0 + 23.0));
					col = mix(col, col * 1.25 + 0.02, knock * 0.6);
					h -= (sc * 0.0008 + knock * 0.002) * kb;
				}
				if (marks.y > 0.0 && kd != 4) {
					// salt bloom (P2-264, owner photo 09: blotches, not a ribbon): white crust in patches a hand or two across,
					// each broken up by its own grain, under a ragged tide line round marks.y that wanders up and down, with
					// a thin broken rim of crust where the water dried last
					float tl = marks.y * (0.6 + 0.6 * lib_fbm(pa * vec2(0.8, 0.35) + 61.0));
					float under = 1.0 - smoothstep(tl - 0.05, tl + 0.015, hgt);
					float blot = smoothstep(0.54, 0.68, lib_fbm(pa * 2.2 + 67.0)) * (0.5 + 0.5 * smoothstep(0.3, 0.7, lib_fbm(pa * 7.0 + 71.0)));
					float rim = smoothstep(tl - 0.05, tl - 0.008, hgt) * under * smoothstep(0.42, 0.6, lib_fbm(pa * 3.3 + 5.0));
					float crust = max(blot * under, rim * 0.8);
					col = mix(col, mix(col, vec3(0.62, 0.6, 0.55), 0.75) * (0.85 + 0.25 * grain), crust * 0.3 * (0.6 + 0.4 * close));
					r = mix(r, 0.97, crust * 0.6);
					h += crust * 0.0006;
				}
				if (marks.z > 0.0) {
					// the hand band: polished darker on stone, the coat worn through to primer and iron on paint
					float hb = (1.0 - smoothstep(0.12, 0.3, abs(hgt - marks.z))) * smoothstep(0.35, 0.65, lib_fbm(pa * 0.8 + 83.0));
					if (kd == 4 || kd == 9) {
						col = mix(col, mix(base2, vec3(0.05, 0.045, 0.04), 0.6), hb * 0.65);
						r = mix(r, 0.45, hb);
						m = mix(m, 0.5, hb * 0.6);
					} else {
						col = mix(col, col * 0.78, hb * 0.5);
						r = mix(r, 0.55, hb * 0.7);
					}
				}
				if (marks.w > 0.0) {
					// tyre rub: black rubber smears in a band at wheel height, on the faces turned to the traffic
					float tb = (1.0 - smoothstep(0.04, 0.1, abs(hgt - marks.w))) * fw;
					float rub = tb * smoothstep(0.55, 0.8, lib_fbm(vec2(pa.x * 1.2, pa.y * 6.0) + 97.0));
					col = mix(col, LIB_GRIME * 1.4, rub * 0.75);
					r = mix(r, 0.6, rub);
				}
				if (stains.x > 0.0) {
					// (P2-430 round 2) a mast's stains, round its pole by lanes (the angle about its axis)
					float ang = atan(v_l.z, v_l.x);
					float upr = 1.0 - smoothstep(0.45, 0.8, abs(n.y));
					float below = stains.x - hgt;
					// runs from the collar: each lane its own length (0.5 to 3.5 m), darkest under the lip, ragged at the end
					float lane = lime_vn(vec2(ang * 7.0 + v_seed * 11.0, 1.5));
					float lw = smoothstep(0.32, 0.52, lime_vn(vec2(ang * 19.0 + v_seed * 5.0, 4.5)));
					float len = 0.8 + 4.0 * lane;
					float run = step(0.0, below) * (1.0 - smoothstep(len * 0.35, len, below)) * lw * upr;
					run *= 0.65 + 0.35 * lime_vn(vec2(ang * 31.0, hgt * 2.5));
					col = mix(col, col * vec3(0.4, 0.36, 0.32) + vec3(0.014, 0.008, 0.003), run * stains.w * 0.9);
					r = mix(r, 0.82, run * stains.w * 0.5);
					// the foot: rust where water stands on the plate (round the nuts and along its edge) and a ragged band of
					// rust and wet grime up the shroud, its top wandering lane to lane
					float rtop = 0.1 + 0.25 * lime_vn(vec2(ang * 5.0 + 3.0, 2.0));
					float band = 1.0 - smoothstep(rtop * 0.5, rtop, hgt);
					float blot = smoothstep(0.35, 0.7, lib_fbm(v_l.xz * 11.0 + vec2(hgt * 6.0) + 13.0));
					vec3 rust = vec3(0.13, 0.055, 0.022) * (0.75 + 0.5 * grain);
					float foot = band * (0.45 + 0.55 * blot) * stains.y;
					col = mix(col, rust, foot * 0.9);
					// a wet dark rim at the very foot, and grime splashed higher in patches
					float wet = (1.0 - smoothstep(0.0, 0.05, hgt)) * upr;
					float gr = (1.0 - smoothstep(0.1, 0.45 + 0.2 * lane, hgt)) * smoothstep(0.45, 0.75, lib_fbm(vec2(ang * 3.0, hgt * 4.0) + 29.0));
					col = mix(col, LIB_GRIME * 2.2, max(wet * 0.6, gr * 0.45) * stains.y);
					r = mix(r, 0.95, foot);
					m = mix(m, 0.0, foot);
					h -= foot * 0.0006;
					// droppings: white-grey splats on the tops high up (the arms, the heads, the collar's lip), and pale
					// drips down the pole from the arm roots in a few lanes, short
					float hi = smoothstep(stains.x - 0.4, stains.x - 0.1, hgt);
					float splat = smoothstep(0.76, 0.84, lime_vn(v_l.xz * 58.0 + vec2(v_l.y * 7.0) + 41.0)) * smoothstep(0.55, 0.85, lime_vn(v_l.xz * 9.0 + 3.0)) * smoothstep(0.25, 0.7, n.y) * hi;
					float pl = smoothstep(0.78, 0.9, lime_vn(vec2(ang * 13.0 + 17.0, 2.0)));
					float drip = step(0.0, below) * (1.0 - smoothstep(0.1, 0.35 + 0.5 * lane, below)) * pl * upr;
					float bird = max(splat, drip * 0.75) * stains.z;
					col = mix(col, vec3(0.42, 0.41, 0.38) * (0.85 + 0.3 * grain), bird * 0.7);
					r = mix(r, 0.9, bird);
					m = mix(m, 0.0, bird);
				}
				if (carve.x > 0.0 && fw > 0.5 && hgt < carve.x + carve.y * 1.5) {
					// the carved octagram (two squares, one turned 45 degrees) and its inner line, cut into each face
					vec2 q = vec2(abs(v_nl.x) > abs(v_nl.z) ? v_l.z : v_l.x, v_l.y - carve.x);
					vec2 q2 = vec2(q.x + q.y, q.y - q.x) * 0.70710678;
					vec2 b1 = abs(q) - vec2(carve.y);
					vec2 b2 = abs(q2) - vec2(carve.y);
					float sd = min(length(max(b1, 0.0)) + min(max(b1.x, b1.y), 0.0), length(max(b2, 0.0)) + min(max(b2.x, b2.y), 0.0));
					float fwq = max(fwm, 1e-4);
					float cut = 1.0 - smoothstep(carve.z - fwq, carve.z + fwq, abs(sd));
					cut = max(cut, (1.0 - smoothstep(carve.z * 0.7 - fwq, carve.z * 0.7 + fwq, abs(sd + carve.y * 0.22))) * 0.85);
					// the floor of the cut is in shade and holds dust; its lower lip catches the light
					col = mix(col, col * 0.42 + LIB_DUST * 0.12, cut * 0.85);
					r = mix(r, 0.98, cut);
					h -= cut * carve.w;
				}
			}
#ifdef LIB_BAKE
			{
				// wear placed by the baked maps (P2-264): dust and grime packed into the carving and the hollows (its
				// depth and the occlusion), rust in the creases of iron, chips knocked out of the arrises (fresh stone or
				// clay under, the primer and the iron under paint)
				// (a rounded arris lies under the game face too: cut in but convex, so no dust there)
				float convex = smoothstep(0.05, 0.3, bk_curv);
				float hollow = max(smoothstep(0.05, 0.6, bk_cav) * (1.0 - convex), smoothstep(0.08, 0.5, -bk_curv)) * (1.0 - smoothstep(30.0, 60.0, dist));
				float occl = 1.0 - bk_n.a;
				if (kd == 4 || kd == 5) {
					col = mix(col, mix(base2 * 0.75, LIB_GRIME * 3.0, 0.35), hollow * (0.35 + wear * 0.4));
					r = mix(r, 0.9, hollow * 0.6);
					m = mix(m, 0.0, hollow);
				} else {
					col = mix(col, col * 0.5 + LIB_DUST * 0.42, hollow * 0.8);
					r = mix(r, 0.97, hollow * 0.7);
					// a deep narrow cut (a carved line) holds black grime, not pale dust (owner photo 05)
					float deep = smoothstep(0.3, 0.85, bk_cav) * smoothstep(0.05, 0.4, -bk_curv) * (1.0 - smoothstep(20.0, 45.0, dist));
					col = mix(col, col * 0.28 + LIB_GRIME * 1.2, deep * 0.85);
				}
				col = mix(col, col * 0.62 + LIB_DUST * 0.12, smoothstep(0.25, 0.7, occl) * 0.5);
				float chipb = smoothstep(0.18, 0.6, bk_curv) * smoothstep(0.6, 0.72, lib_fbm(pa * 4.3 + 29.0)) * close * (0.4 + wear);
				col = mix(col, kd == 4 ? base2 * 0.9 : base * 1.22 + 0.015, chipb * 0.7);
				r = mix(r, 0.95, chipb * 0.5);
				h -= chipb * 0.0015;
			}
#endif
#ifdef LIB_CUT
			if (ct_wall > 0.5) {
				// a hole's cut wall: dust settled on its ledges, darker the deeper it goes
				col = mix(col, col * 0.55 + LIB_DUST * 0.3, 0.55) * mix(0.92, 0.55, ct_depth);
				r = mix(r, 0.97, 0.6);
			}
#endif
			r = clamp(r + contact * 0.06 + jm * 0.05, 0.05, 1.0);
		}
	} else {
		col = base * (0.94 + big * 0.12);
	}
	if (near_dust > 0.0) {
		float nd = near_dust * near;
		col = mix(col, vec3(dot(col, vec3(0.2126, 0.7152, 0.0722))) * vec3(1.55, 0.98, 0.88), nd);
	}
	// (P2-744) a wall with a scanned set: its light and some colour as a ratio over the material (its tones, pieces and wear
	// marks stay), its occlusion and roughness, and its relief in place of most of the procedural bump, faded out by 45 m
	bool ss_on = false;
	vec3 ss_n = n;
	if (sets_on > 0.5 && set_layer != -1 && wall && dist < 120.0 && detail > 0.5) {
		int sl = set_layer;
		if (sl == -2) {
			float mx = max(base.r, max(base.g, base.b));
			float st = (mx - min(base.r, min(base.g, base.b))) / max(mx, 0.001);
			sl = (st > 0.28 && base.r > base.b * 1.35) ? 3 : (st < 0.09 ? 4 : 0);
		}
		float pick = smoothstep(0.35, 0.65, lib_vn(ss_q * 0.21 + 5.0 + v_seed));
		float nf = 1.0 - smoothstep(25.0, 45.0, dist);
		vec3 alb = vec3(0.0);
		vec3 nts = vec3(0.0, 0.0, 1.0);
		vec3 orm = vec3(1.0);
		ss_read(sl, ss_q, ss_qdx, ss_qdy, pick, fract(v_seed * 0.37), nf > 0.0, alb, nts, orm);
		float kf = 1.0 - smoothstep(80.0, 120.0, dist);
		col = mix(col, ss_coat(col, alb, sl, sl == 3 ? 0.8 : 0.45), kf);
		if (nf > 0.0) {
			col *= mix(1.0, orm.r, 0.8 * nf);
			r = mix(r, orm.g, 0.5 * nf);
			vec3 sn0 = n;
#ifdef LIB_BASIS
			sn0 = nw_lit;
#endif
			ss_n = ss_perturb(sn0, ss_pdx, ss_pdy, ss_qdx, ss_qdy, nts, nf);
			h *= 1.0 - 0.7 * nf;
			ss_on = true;
		}
	}
	// (P2-745) a paving's top with a ground set: the scan's lay over the material's tone and wear (its light and half its
	// colour as a ratio to its mean), its relief in the ground's own frame (p is x, z on a top), no read past 45 m
	if (ss_g > 0.0) {
		vec3 alb = vec3(0.0);
		vec3 nts = vec3(0.0, 0.0, 1.0);
		vec3 orm = vec3(1.0);
		ss_read(set_ground, p, vec2(ss_qdx.x, -ss_qdx.y), vec2(ss_qdy.x, -ss_qdy.y), smoothstep(0.45, 0.55, lib_vn(p * 0.21 + 5.0)), 0.0, true, alb, nts, orm);
		vec3 ss_c = ss_coat(col, alb, set_ground, 0.5);
		// (P2-797, ground bench g1 and g4: the scan's joints were clean dark lines on the pavers and pale cream mortar on
		// the sandstone, where the photos show grey street dust packed into them) a joint or pit is where the scan's light
		// falls well off the tone it lies on (dark grooves, or the Chowk's pale mortar): grey dust fills it
		float ss_r = dot(ss_c, vec3(0.2126, 0.7152, 0.0722)) / max(dot(col, vec3(0.2126, 0.7152, 0.0722)), 1e-4);
		float ss_jt = max(smoothstep(0.8, 0.5, ss_r), smoothstep(1.1, 1.3, ss_r));
		ss_c = mix(ss_c, vec3(dot(col, vec3(0.2126, 0.7152, 0.0722))) * vec3(0.98, 0.96, 0.92) * 1.12, ss_jt * (0.4 + 0.3 * wear));
		col = mix(col, ss_c, ss_g);
		ss_n = ss_perturb_ground(n, nts, ss_g);
		h *= 1.0 - 0.7 * ss_g;
		ss_on = true;
	}
	// (P2-797) a ground set's paving top carries a film of the road's grey dust in patches a metre or two across, at
	// every distance (the market walk of Street View 03 reads pale dust grey in sun, not brick red)
	if (sets_on > 0.5 && set_ground >= 0 && top) {
		float dpat = smoothstep(0.3, 0.75, lib_fbm(p * 0.17 + 51.0) + (lib_vn(p * 1.7 + 5.0) - 0.5) * 0.2);
		vec3 dg = vec3(dot(col, vec3(0.2126, 0.7152, 0.0722))) * vec3(1.02, 1.0, 0.95) * 1.05;
		col = mix(col, dg, (0.22 + 0.35 * dpat) * (0.5 + 0.5 * wear));
	}
#ifdef LIB_TRIM
	// the sheet's colour under the library's wear passes (their shade over the plain tone, held near 1)
	col = mix(col, tr_a.rgb * clamp(col / max(base, vec3(0.02)), vec3(0.6), vec3(1.2)), trim_mix);
	r = mix(r, tr_m.g, trim_mix);
#endif
	ALBEDO = lib_night(col);
	if (bounce > 0.0 && kit_night < 0.99) {
		EMISSION = col * kit_room_day * bounce * 0.5 * (1.0 - smoothstep(0.5, 0.85, abs(v_n.y))) * (1.0 - kit_night);
	}
	if (flood.x > 0.0 && kit_night > 0.01 && flood_n > 0) {
		// (P2-655) real fittings: each lamp's light on this face (its turn to the lamp, inverse square past 6 m, the beam's
		// cone, gone by 32 m)
		vec3 nl = normalize(v_nl);
		float lit = 0.0;
		for (int i = 0; i < flood_n; i++) {
			vec3 to = flood_lamp[i].xyz - v_l;
			float d2 = max(dot(to, to), 1e-4);
			if (d2 > 1024.0) {
				continue;
			}
			vec3 l = to * inversesqrt(d2);
			float ndl = max(dot(nl, l), 0.0);
			float cone = smoothstep(flood_aim[i].w, mix(flood_aim[i].w, 1.0, 0.45), dot(-l, flood_aim[i].xyz));
			float win = 1.0 - d2 / 1024.0;
			float vis = 1.0;
			if (flood_shadow_on > 0.5 && ndl * cone > 0.0) {
				// the two bins either side of the bearing, each lit or held back by its occluders, blended (a soft edge);
				// an occluder holds back the stone past its front whose slope from the lamp is under its top's
				vec2 dh = v_l.xz - flood_lamp[i].xz;
				float dist = length(dh);
				float sl = (v_l.y - flood_lamp[i].y) / max(dist, 0.01);
				float u = (atan(dh.y, dh.x) / 6.2831853 + 0.5) * 512.0 - 0.5;
				float u0 = floor(u);
				vec4 o0 = texelFetch(flood_shadow, ivec2(int(mod(u0, 512.0)), i), 0);
				vec4 o1 = texelFetch(flood_shadow, ivec2(int(mod(u0 + 1.0, 512.0)), i), 0);
				float s0 = max(smoothstep(o0.x + 0.1, o0.x + 0.5, dist) * (1.0 - smoothstep(o0.y - 0.04, o0.y + 0.04, sl)),
					smoothstep(o0.z + 0.1, o0.z + 0.5, dist) * (1.0 - smoothstep(o0.w - 0.04, o0.w + 0.04, sl)));
				float s1 = max(smoothstep(o1.x + 0.1, o1.x + 0.5, dist) * (1.0 - smoothstep(o1.y - 0.04, o1.y + 0.04, sl)),
					smoothstep(o1.z + 0.1, o1.z + 0.5, dist) * (1.0 - smoothstep(o1.w - 0.04, o1.w + 0.04, sl)));
				vis = 1.0 - mix(s0, s1, u - u0);
			}
			lit += flood_lamp[i].w * ndl * cone * 36.0 / (36.0 + d2) * win * win * vis;
		}
		// (overlapping beams add up, but a face never takes more than about two lamps' full light: no blown slab)
		lit = 2.0 * lit / (1.0 + lit);
		// a little unevenness in the stone's take (dust, a cleaner block), never a band
		float swell = 0.85 + 0.3 * texture(lib_noise, v_w.xz * 0.013 + v_w.y * 0.02).r;
		EMISSION += col * flood_tint * flood.x * kit_night * lit * swell * 2.2;
	} else if (flood.x > 0.0 && kit_night > 0.01) {
		// strong over the lower part of the face, falling off toward the crest as a flood's light does from below (P2-430,
		// the judge: "one flat salmon wash with no light from below"; photo C17: the warm wash strongest low down, the top
		// dim); upright faces take it, tops and soffits little; a slow swell along the wall where neighbouring floods overlap
		float fh = clamp((v_l.y - flood.y) / max(flood.z - flood.y, 1.0), 0.0, 1.0);
		float rise = smoothstep(0.0, 0.04, fh) * (0.06 + 0.94 * (1.0 - smoothstep(0.25, 0.95, fh))) * 1.1;
		float face = 1.0 - smoothstep(0.5, 0.85, abs(v_n.y));
		if (flood_out > 0.0) {
			// (a face turned clearly toward the middle goes dark; a bastion's side facets, edge on, keep it)
			face *= smoothstep(-0.65, -0.1, dot(normalize(v_nl.xz + vec2(1e-5)), normalize(v_l.xz + vec2(1e-5))));
		}
		float swell = 0.8 + 0.4 * texture(lib_noise, v_w.xz * 0.013).r;
		// warm white floods on red sandstone: amber, not salmon (P2-430: stone saturation under 0.6 beside photo C17)
		EMISSION += col * flood_tint * flood.x * kit_night * rise * face * swell;
	}
	if (lamplit > 0.0 && kit_night > 0.01) {
		// a lamp inside the niche: its stone lit warm (the stone's own colour and grain kept, not a flat card), unevenly
		float glowv = 0.7 + 0.3 * texture(lib_noise, v_w.xy * 0.21 + v_w.zz * 0.13).r;
		EMISSION += col * vec3(1.0, 0.8, 0.55) * lamplit * kit_night * glowv;
	}
	ROUGHNESS = r;
	METALLIC = m;
	SPECULAR = mix(kd == 7 ? 0.6 : 0.35, kd == 7 ? 0.6 : (m > 0.1 ? 0.35 : 0.04), kit_night);
#ifdef LIB_BASIS
	NORMAL = normalize((VIEW_MATRIX * vec4(nw_lit, 0.0)).xyz);
#endif
	if (ss_on) {
		NORMAL = normalize((VIEW_MATRIX * vec4(ss_n, 0.0)).xyz);
	}
	NORMAL = lib_bump(NORMAL, VERTEX, h * (1.0 - smoothstep(18.0, 45.0, dist)));
#ifdef LIB_BAKE
	AO = bk_n.a;
	AO_LIGHT_AFFECT = 0.3;
#endif
#ifdef LIB_TRIM
	AO = tr_m.r;
	AO_LIGHT_AFFECT = 0.35;
#endif
#ifdef LIB_CUT
	AO = 1.0 - ct_wall * (0.25 + 0.5 * ct_depth);
	AO_LIGHT_AFFECT = 0.4;
#endif
}
