// Trees, shrubs and hedges of the streamed city (P2-037, game/world/systems/vegetation.gd, meshes from
// game/world/vegetation/plant_meshes.gd). One material for every part, so a cell of trees is one draw:
// UV2.x the part (0 bark, 1 leaf card, 2 fallen leaves, 3 trimmed hedge surface), UV2.y the crown weight.
// Per instance (MultiMesh): COLOR rgb the leaf colour (sRGB), COLOR a the bark lightness (dark neem to pale arjun)
// (the mesh's own colour is white; its per vertex data is in CUSTOM0);
// INSTANCE_CUSTOM x crown spread, y crown stretch, z a draw (wind phase, tone), w the bloom (0 none, else the
// flower colour index + share, see flower()).
// Wind: the whole tree leans and swings with a slow gust, clumps bob, leaf cards flutter; the foot never moves.
// Leaves pass a little light (backlight) and darken inside the crown (CUSTOM0.g, baked); far trees fade their card
// detail into the crown mass. Material rule: bark has fissures and lichen, leaves a real leaf image with tone per
// leaf, hedges a clipped leafy surface; nothing is a flat colour.
shader_type spatial;
render_mode blend_mix, depth_draw_opaque, cull_disabled, diffuse_burley, specular_schlick_ggx;

#include "res://render/shaders/wind.gdshaderinc"

uniform sampler2D leaf_tex : source_color, filter_linear_mipmap_anisotropic, repeat_disable;
uniform sampler2D noise_tex : filter_linear_mipmap, repeat_enable;
// (P2-436) the bark image (asset tex_bark_neem, about 1 m of trunk per tile; vegetation.gd sets it when delivered):
// its relief and a little of its hue over the species' bark colour, full on the dark fissured barks (neem), a third on
// the pale smooth ones (arjun); bark_tex_on 0 keeps the noise bark
uniform sampler2D bark_tex : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform float bark_tex_on = 0.0;
uniform vec2 wind_dir = vec2(0.82, 0.57);
uniform float wind = 1.0;
uniform float alpha_cut = 0.4;
// crown origin of the tree mesh (plant_meshes.gd TRUNK_TOP): the crown deform is measured from here
uniform float crown_foot = 4.2;
// (P2-436 round 2) the per tree level pick (plant_meshes.gd level_part, MID_M and FAR_M): a tree nearer than lod_near_m
// keeps its near set, to lod_far_m its mid set, past it the impostor; leaf cards overlap by LOD_BAND either side so no
// crown opens at the switch, bark switches hard (two trunks in one place would fight). 0 turns the pick off.
uniform float lod_near_m = 28.0;
uniform float lod_far_m = 85.0;
// the shadow stand-in's pick (an orthographic pass sees the sun, not the player): a tree within shadow_lod_m of the
// player's camera (view_pos, vegetation.gd sets it every frame) casts its mid set, past it its impostor; 0 turns it off
uniform vec3 view_pos = vec3(0.0);
uniform float shadow_lod_m = 0.0;
const float LOD_BAND = 3.0;
// (P2-436 round 2, owner note) the crown ellipsoid of the tree mesh at scale 1 (plant_meshes.gd broad crown 4.6 to
// 11.4 m high, 4.5 m round; the neem and arjun builds sit inside it) and how far a card's normal leans to it
const vec3 CROWN_C = vec3(0.0, 8.1, 0.0);
const vec3 CROWN_R = vec3(4.4, 3.3, 4.4);
const float CROWN_WRAP = 0.6;
// (P2-436 round 2) the mip bias of a tree card's cut in the sun's shadow pass
const float SHADOW_MIP_BIAS = 2.5;
// the shade in the crown at `cn` (position over the crown ellipsoid, 1 on its surface): darker with depth into it and
// toward its underside
float crown_occ(vec3 cn) {
	float d = length(cn);
	float depth = smoothstep(0.2, 1.0, d);
	float under = smoothstep(-0.85, 0.35, cn.y);
	return mix(0.34, 1.0, depth) * mix(0.62, 1.0, under);
}
// (P2-436 round 2) the leaf litter image (asset tex_leaf_litter_dust, leaves on white) on the soil of a tree's pit
uniform sampler2D litter_tex : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform float litter_tex_on = 0.0;

varying float v_part;
varying vec3 v_col;
varying float v_bark;
varying vec4 v_vc;
varying vec4 v_cu;
varying vec3 v_obj;
// (P2-436 round 2, owner 2026-11-26: "no proper shade" in the crowns) the crown's own light: 1 on its sun-facing
// outside, down to about 0.35 deep in its core and under it (crown_occ)
varying float v_occ;

vec3 lin(vec3 c) {
	return pow(max(c, vec3(0.0)), vec3(2.2));
}

float h12(vec2 p) {
	vec3 p3 = fract(vec3(p.xyx) * 0.1031);
	p3 += dot(p3, p3.yzx + 33.33);
	return fract((p3.x + p3.y) * p3.z);
}

// (P2-436 round 2) false when this vertex's set is not the one of its tree's distance (plant_meshes.gd level_part: the
// levels as a mask in the hundredths of UV2.x; a shrub's too). In an orthographic pass (the sun's shadow) the pick is by
// the distance from the player's camera (view_pos, shadow_lod_m); never for untagged parts.
bool lod_keep(float part, mat4 model, mat4 inv_view, mat4 proj) {
	float tag = part < 0.5 ? part : (part > 0.5 && part < 1.1 ? part - 1.0 : (part > 1.2 && part < 1.4 ? part - 1.25 : -1.0));
	int mask = tag > 0.0 ? int(round(tag * 100.0)) : 0;
	if (mask == 0 || mask == 7) {
		return true;
	}
	if (proj[3][3] > 0.5) {
		if (shadow_lod_m <= 0.0) {
			return true;
		}
		return distance(model[3].xyz, view_pos) < shadow_lod_m ? (mask & 2) != 0 : (mask & 4) != 0;
	}
	if (lod_near_m <= 0.0) {
		return true;
	}
	float d = distance(model[3].xyz, inv_view[3].xyz);
	float band = part < 0.5 ? 0.0 : LOD_BAND;
	bool near_set = (mask & 1) != 0 && d < lod_near_m + band;
	bool mid_set = (mask & 2) != 0 && d >= lod_near_m - band && d < lod_far_m + band;
	bool far_set = (mask & 4) != 0 && d >= lod_far_m - band;
	return near_set || mid_set || far_set;
}

void vertex() {
	v_part = UV2.x;
	bool keep = lod_keep(UV2.x, MODEL_MATRIX, INV_VIEW_MATRIX, PROJECTION_MATRIX);
	// CUSTOM0: the mesh's per vertex data (tone, ambient occlusion, clump draw, sway); COLOR is the instance colour
	// (the mesh colour is white)
	v_vc = CUSTOM0;
	v_cu = INSTANCE_CUSTOM;
	v_col = lin(COLOR.rgb);
	v_bark = COLOR.a;
	float w = UV2.y;
	vec3 p = VERTEX;
	// (P2-436 round 2, owner note 2026-11-26: the crown read as flat paper cut-outs, every card lit the same) a tree's
	// card or branch sits somewhere in the whole crown (CROWN_C, CROWN_R at scale 1, before the deform): deep in it and
	// under it the leaves are in the crown's own shade, and a card's light wraps the whole crown (its normal leans to
	// the crown's surface direction), not only its own mass
	v_occ = 1.0;
	if (v_part < 1.1) {
		vec3 cn = (p - CROWN_C) / CROWN_R;
		float tg = v_part < 0.5 ? v_part : v_part - 1.0;
		int msk = tg > 0.0 ? int(round(tg * 100.0)) : 0;
		if (v_part > 0.5) {
			if (msk == 4) {
				// the far impostor's cards cross the crown's middle: its mean shade, no depth
				v_occ = 0.8;
			} else {
				v_occ = crown_occ(cn);
				NORMAL = normalize(mix(NORMAL, normalize(cn * vec3(1.0, 1.25, 1.0)), CROWN_WRAP));
			}
		} else {
			// branches in the crown are in its shade; the trunk below it is not
			v_occ = mix(1.0, crown_occ(cn) * 0.9, smoothstep(crown_foot - 0.5, crown_foot + 1.5, p.y));
		}
	}
	// (P2-436) the instance's form (vegetation.gd FORMS): a tree's in INSTANCE_CUSTOM.w, a shrub's in its draw (its w is
	// the bloom). The leaf masses (one draw per mass, CUSTOM0.b) move as a whole, so every form has its own silhouette; a
	// mass now and then folds into the crown (a notch, never a hole), and none moves far out past the planted crown
	bool shrub = v_part > 1.1 && v_part < 1.5;
	float form = shrub ? floor(INSTANCE_CUSTOM.z * 16.0) : INSTANCE_CUSTOM.w;
	if (v_part > 0.5 && v_part < 1.5) {
		vec3 mh = vec3(h12(vec2(CUSTOM0.b * 97.3, form * 13.7 + 0.3)), h12(vec2(CUSTOM0.b * 41.9 + 5.3, form * 7.9 + 1.1)), h12(vec2(CUSTOM0.b * 63.1 + 9.1, form * 3.3 + 2.7)));
		vec3 d = (mh - 0.5) * (shrub ? vec3(0.34, 0.2, 0.34) : vec3(1.3, 0.8, 1.3));
		vec2 rad = p.xz / max(length(p.xz), 0.001);
		float outw = dot(d.xz, rad);
		d.xz -= rad * max(outw - (shrub ? 0.06 : 0.25), 0.0);
		if (!shrub && mh.x < 0.16) {
			d.xz -= rad * 0.9;
		}
		d.y = min(d.y, shrub ? 0.05 : (p.y > 9.5 ? 0.15 : 0.4));
		p += d * w;
	}
	// the species: a wider or flatter crown, a taller one (only the crown moves; the trunk keeps its foot)
	if (v_part < 2.5) {
		p.xz *= mix(1.0, max(INSTANCE_CUSTOM.x, 0.2), w);
		p.y = mix(p.y, crown_foot + (p.y - crown_foot) * max(INSTANCE_CUSTOM.y, 0.2), w);
	}
	// (P2-436) a lean per tree form, in the tree's own frame (with its planted yaw every tree leans its own way)
	if (v_part < 1.1) {
		float la = form * 2.39996 + 0.7;
		p.xz += vec2(cos(la), sin(la)) * (0.025 + 0.05 * h12(vec2(form * 7.31 + 1.7, 3.1))) * max(p.y, 0.0);
	}
	v_obj = p;
	// wind in object space (the instance scale scales it with the tree): a slow lean plus gusts, clumps bob,
	// cards flutter; the sway weight is 0 at the foot
	float s = CUSTOM0.a;
	float ph = INSTANCE_CUSTOM.z * 6.2832;
	vec3 wpos = (MODEL_MATRIX * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
	// (P2-058) the city's one wind (render/shaders/wind.gdshaderinc): the gust and the day curve's strength
	float gust = wind_gust(wpos, TIME) * wind_now();
	float swing = sin(TIME * 0.9 + ph) * 0.6 + sin(TIME * 1.63 + ph * 1.7) * 0.3;
	vec2 wd = normalize(wind_dir);
	mat3 inv = inverse(mat3(MODEL_MATRIX[0].xyz, MODEL_MATRIX[1].xyz, MODEL_MATRIX[2].xyz));
	vec3 wl = inv * vec3(wd.x, 0.0, wd.y);
	wl.y = 0.0;
	wl = normalize(wl) * length(vec2(MODEL_MATRIX[0].x, MODEL_MATRIX[0].z));
	p += wl * (0.25 + swing * 0.35) * gust * wind * s * s * 0.55;
	if (v_part > 0.5 && v_part < 1.5) {
		float f = sin(TIME * 5.3 + dot(p, vec3(2.1, 1.3, 1.7)) + ph) * sin(TIME * 2.1 + CUSTOM0.b * 9.0);
		p += NORMAL * f * 0.07 * wind * gust * s;
		p.y += sin(TIME * 1.3 + CUSTOM0.b * 12.0 + ph) * 0.05 * wind * s;
	}
	// (P2-436 round 2) a tree pit (part 4, crowns.gd _pit) keeps its real height on a scaled tree: a 16 cm kerb, not 25
	if (v_part > 3.5) {
		p.y /= max(length(MODEL_MATRIX[1].xyz), 0.2);
	}
	// a set not kept folds to one point: no area, nothing drawn
	VERTEX = keep ? p : vec3(0.0);
}

// bloom colours: 0 none, 1 oleander pink, 2 bougainvillea magenta, 3 hibiscus red, 4 marigold orange
vec3 flower(float code) {
	if (code < 1.5) return lin(vec3(0.89, 0.48, 0.63));
	if (code < 2.5) return lin(vec3(0.78, 0.16, 0.48));
	if (code < 3.5) return lin(vec3(0.85, 0.2, 0.18));
	return lin(vec3(0.94, 0.55, 0.07));
}

void fragment() {
	// the mesh normals are meant for both sides of a card or a tube (built with explicit normals): undo Godot's flip
	if (!FRONT_FACING) {
		NORMAL = -NORMAL;
	}
	float dist = length(VERTEX);
	vec3 col;
	float rough = 0.8;
	float spec = 0.35;
	float alpha = 1.0;
	vec3 back = vec3(0.0);
	float ao = 1.0;
	if (v_part < 0.5) {
		// bark: vertical fissures, ridges between them, lichen and dust patches, darker toward the foot
		vec2 b = UV;
		// two scales of vertical fissures (stretched noise) and fine cross cracks (whole repeats round the tube, whose
		// UV.x runs over a whole number of tiles, plant_meshes.gd _tube, so the wrap shows no seam)
		float fis = texture(noise_tex, vec2(b.x * 1.0, b.y * 0.12) + v_cu.z).r;
		float fis2 = texture(noise_tex, vec2(b.x * 3.0, b.y * 0.3) + v_cu.z * 2.0).a;
		float crack = texture(noise_tex, vec2(b.x * 4.0, b.y * 2.2) + 7.0).r;
		float ridge = smoothstep(0.35, 0.65, fis) * mix(0.55, 1.0, smoothstep(0.3, 0.6, fis2)) * mix(0.8, 1.0, smoothstep(0.25, 0.45, crack));
		float blot = texture(noise_tex, b * 0.35 + 3.7).a;
		vec3 dark = lin(vec3(0.27, 0.23, 0.2));
		vec3 pale = lin(vec3(0.62, 0.58, 0.5));
		vec3 base = mix(dark, pale, v_bark);
		col = base * mix(0.45, 1.15, ridge);
		if (bark_tex_on > 0.5) {
			// the image's relief (its luminance over the image mean, 0.11 linear) and a third of its hue variation (the
			// mean hue evened out, a little warmth kept: the species colour decides); a per tree offset so two trunks
			// never show the same bark
			vec3 bt = texture(bark_tex, b + vec2(fract(v_cu.z * 7.31), fract(v_cu.z * 3.17))).rgb;
			float bl = dot(bt, vec3(0.3, 0.59, 0.11));
			float relief = mix(1.0, 0.35, smoothstep(0.35, 0.6, v_bark));
			vec3 hue = mix(vec3(1.0), bt / max(bl, 0.004) * vec3(0.7, 1.15, 1.9), 0.3);
			vec3 img = base * pow(bl / 0.11, relief) * hue;
			col = mix(col, img * mix(0.85, 1.05, ridge), 0.85);
		}
		col = mix(col, lin(vec3(0.5, 0.55, 0.42)) * mix(0.6, 1.0, v_bark), smoothstep(0.62, 0.8, blot) * 0.35);
		// (P2-436 round 2) a pale smooth bark (arjun) sheds in plates: greyer green and pinkish tan patches where the old
		// layer flaked, soft edged, so the trunk is not one smooth pale tube at 2 m
		float pale_b = smoothstep(0.45, 0.6, v_bark);
		float plate = texture(noise_tex, vec2(b.x * 0.5 + v_cu.z * 3.0, b.y * 0.45)).r;
		float plate2 = texture(noise_tex, vec2(b.x * 0.5 + 1.7, b.y * 0.45 + v_cu.z * 2.0)).a;
		col = mix(col, col * vec3(0.78, 0.8, 0.74), smoothstep(0.5, 0.64, plate) * 0.7 * pale_b);
		col = mix(col, col * vec3(0.95, 0.8, 0.7), smoothstep(0.56, 0.7, plate2) * 0.6 * pale_b);
		// dust and a whitewash ring at the foot of some street trees (Delhi's municipal lime band)
		float lime = step(0.55, v_cu.z) * smoothstep(0.08, 0.12, v_obj.y) * (1.0 - smoothstep(1.05, 1.12, v_obj.y));
		// (P2-436 round 2: at 2 m the band read as a smooth white plastic sleeve) the wash lies in the bark's relief, darker
		// in its fissures, thin and flaked in patches where the bark shows through, its top edge ragged where the brush
		// stopped, splashed grey from the road at the foot
		float flake = texture(noise_tex, vec2(b.x * 1.5 + v_cu.z * 4.0, b.y * 1.8)).r;
		lime *= 1.0 - smoothstep(0.98, 1.06, v_obj.y + (flake - 0.5) * 0.18);
		vec3 wash = lin(vec3(0.84, 0.82, 0.76)) * (0.62 + 0.48 * ridge);
		wash = mix(wash * vec3(0.78, 0.76, 0.72), wash, smoothstep(0.1, 0.45, v_obj.y));
		lime *= mix(0.45, 0.92, smoothstep(0.32, 0.52, flake));
		col = mix(col, wash, lime);
		col *= mix(0.75, 1.0, clamp(v_obj.y / 2.5, 0.0, 1.0));
		// (P2-436) where the trunk meets the ground: soil splash and damp, darker and browner in the last 30 cm
		float foot = 1.0 - smoothstep(-0.05, 0.3, v_obj.y);
		col = mix(col, col * vec3(0.62, 0.55, 0.48), foot * (1.0 - lime));
		// (P2-436 round 2, owner note: "trunks read flat brown") a round trunk darkens toward its outline (the bark turns
		// away and its fissures close up there), and inside the crown it is in the leaves' shade (v_occ)
		float rim = 1.0 - abs(dot(normalize(NORMAL), normalize(VIEW)));
		col *= mix(1.0, 0.62, rim * rim) * v_occ;
		rough = 0.95;
		spec = 0.2;
	} else if (v_part < 1.5) {
		vec4 t = texture(leaf_tex, UV);
		// a shrub's card (UV2.x 1.25, plant_meshes.gd SHRUB_PART; P2-310 round 2): its leaves at half the size, the
		// cell's cluster four times over in a card that keeps its round outline (a shrub scaled to 2 m showed hand-sized
		// flat leaves that read as shards at 2 to 3 m). The derivatives of the whole card, so no mip seam at the joins
		if (v_part > 1.1) {
			vec2 cell = floor(UV * vec2(4.0, 2.0));
			vec2 lc = fract(UV * vec2(4.0, 2.0));
			vec2 sub = fract(lc * 2.0 + vec2(0.13, 0.29) * float(cell.x + cell.y));
			t = textureGrad(leaf_tex, (cell + sub) / vec2(4.0, 2.0), dFdx(UV) * 2.0, dFdy(UV) * 2.0);
			t.a *= 1.0 - smoothstep(0.38, 0.5, length(lc - 0.5));
		}
		alpha = t.a;
		// (P2-436 round 2, owner note: "ground shadows are dotted specks") in the sun's shadow pass (orthographic) a
		// tree card cuts its shape from a coarser mip: the shade under a crown is soft dappled masses with sun flecks
		// between them, not every leaflet's speck
		if (PROJECTION_MATRIX[3][3] > 0.5 && v_part < 1.1) {
			alpha = texture(leaf_tex, UV, SHADOW_MIP_BIAS).a * 1.2;
		}
		// per clump tone (sun side, new growth) and per tree draw; leaves pass some light
		float tone = v_vc.r * (0.88 + 0.24 * fract(v_cu.z * 7.13 + v_vc.b));
		vec3 leaf = v_col * tone * (0.7 + 0.45 * t.r);
		if (v_part < 1.1) {
			// (P2-436) a tree card: the coarser mips lose leaf cover, so their alpha is lifted (the crown keeps its mass
			// at 15 to 60 m instead of thinning to sky); a tint per form (warmer or bluer, lighter or darker within the
			// species) and lighter yellow-green new growth on some masses, so a crown is never one green
			// (round 2, owner note: "too much sky through the crowns", "specks") lifted more and from nearer
			alpha = min(1.0, alpha * (1.0 + 0.3 * clamp(textureQueryLod(leaf_tex, UV).x - 1.0, 0.0, 4.0) * smoothstep(6.0, 25.0, length(VERTEX))));
			float fg = h12(vec2(v_cu.w * 3.71 + 8.1, 4.0));
			leaf *= mix(vec3(0.95, 1.0, 1.06), vec3(1.06, 1.02, 0.88), fg) * (0.92 + 0.16 * h12(vec2(v_cu.w * 5.17 + 2.3, 11.0)));
			float ng = step(0.7, h12(vec2(v_vc.b * 53.0, v_cu.w * 1.9 + 0.5)));
			leaf = mix(leaf, leaf * vec3(1.18, 1.24, 0.86), ng * 0.55);
			// (P2-436 round 2, critic: "no dust", "fully healthy") road dust settles on the lower crown: the skirt a
			// little greyer and paler, the top clean after the last rain
			float low = 1.0 - smoothstep(5.5, 8.5, v_obj.y);
			leaf = mix(leaf, vec3(dot(leaf, vec3(0.3, 0.55, 0.15))) * vec3(1.12, 1.08, 0.96), 0.3 * low);
		}
		// a few yellowed leaves (November), more in the open-crowned species
		float yel = step(0.82, h12(floor(UV * 96.0) + v_vc.b * 31.0)) * 0.35;
		leaf = mix(leaf, leaf * vec3(1.35, 1.2, 0.55), yel);
		// flowers (bushes): small blooms over the outer cards
		// (P2-310 round 2: square cells of a 40 grid cut by the leaves read as pink shards at 2 to 3 m) round flowers about
		// 5 cm across with a darker eye, in clusters a hand across at the twig ends; a bloom stands out of the leaf mass
		// (it widens the card's cut), and its mean once it is under a couple of pixels
		if (v_cu.w > 0.0) {
			float code = floor(v_cu.w);
			float share = fract(v_cu.w);
			// card cell units: one atlas cell is one card
			vec2 lc = UV * vec2(4.0, 2.0);
			vec2 cg = lc * 5.0;
			float gate = step(1.0 - clamp(share * 1.6, 0.0, 0.9), h12(floor(cg) + v_vc.b * 17.0));
			float inside = 1.0 - smoothstep(0.22, 0.42, length(fract(cg) - 0.5));
			vec2 bg = lc * 22.0;
			vec2 bi = floor(bg);
			vec2 jit = vec2(h12(bi + 3.1), h12(bi + 8.7)) - 0.5;
			float rr = length(fract(bg) - 0.5 - jit * 0.35);
			float on = gate * inside * step(0.35, h12(bi + v_vc.b * 5.0));
			// on the card's own leaf disc (the atlas cell's corners stay empty)
			on *= 1.0 - smoothstep(0.36, 0.44, length(fract(lc) - 0.5));
			float fw = max(fwidth(bg.x), fwidth(bg.y));
			float far = clamp(fw * 2.0 - 0.4, 0.0, 1.0);
			float disc = mix(1.0 - smoothstep(0.3 - fw * 0.5, 0.3 + fw * 0.5, rr), 0.28, far);
			float fl = on * disc;
			vec3 pc = flower(code) * (0.85 + 0.25 * h12(bi + 2.0));
			pc = mix(pc * 0.55, pc, clamp(smoothstep(0.05, 0.13, rr) + far, 0.0, 1.0));
			leaf = mix(leaf, pc, fl * mix(1.0, step(0.4, t.a), far));
			alpha = max(alpha, fl * (1.0 - far));
		}
		// Delhi foliage carries dust: a little less saturated and darker than the clean leaf colour
		leaf = mix(leaf, vec3(dot(leaf, vec3(0.3, 0.55, 0.15))), 0.18) * 0.88;
		col = leaf;
		ao = v_vc.g * v_occ;
		back = v_col * 0.3 * ao * v_occ;
		rough = 0.72;
		spec = 0.32 * v_occ;
		// (P2-436 round 2, critic: "cards near the sun go pale and washed out") the arjun's cards (atlas cells 6 and 7,
		// the right half's lower row): its leathery leaves are matt, and the light through a card is capped, so a card
		// against the sun stays a deep green instead of a grey sheen
		if (v_part > 0.5 && v_part < 1.1 && UV.x >= 0.5 && UV.y >= 0.5) {
			spec = 0.12;
			rough = 0.86;
			back = min(back, vec3(0.018, 0.03, 0.01));
			col *= 0.94;
		}
		// far cards: soften the cut so a crown does not shimmer into dots
		alpha = mix(alpha, smoothstep(0.1, 0.5, alpha), smoothstep(60.0, 200.0, dist));
	} else if (v_part > 3.5) {
		// (P2-436 round 2) a tree's pit (crowns.gd _pit): a cement ring kerb under a flaking lime wash, grimy at the foot
		// (CUSTOM0.r 0; whole noise repeats round the ring, UV.x its angle), and dry soil under fallen leaves (CUSTOM0.r 1,
		// the litter image keyed off its white)
		if (v_vc.r < 0.5) {
			// round the ring (UV.x its angle, UV.y the height): soft patches, never a speckle
			float n = texture(noise_tex, vec2(UV.x * 0.31831 + v_cu.z * 5.0, UV.y * 0.6)).r;
			float n2 = texture(noise_tex, vec2(UV.x * 0.95493 + 2.7, UV.y * 2.2 + v_cu.z * 3.0)).a;
			vec3 plaster = lin(vec3(0.6, 0.58, 0.54));
			vec3 lime = lin(vec3(0.8, 0.79, 0.74));
			// last year's lime wash, flaked off to the grey cement in broad patches, grimy up from the paving
			float washed = smoothstep(0.42, 0.58, n);
			col = mix(plaster, lime, washed * 0.85) * (0.9 + 0.16 * n2);
			float grime = 1.0 - smoothstep(-0.05, 0.13, v_obj.y);
			col = mix(col, col * vec3(0.6, 0.56, 0.5), grime * 0.75);
			// red earth splashed up the outside by the rains
			col = mix(col, col * vec3(0.9, 0.78, 0.68), smoothstep(0.55, 0.75, n2) * (1.0 - smoothstep(0.0, 0.16, v_obj.y)) * 0.6);
			rough = 0.95;
			spec = 0.22;
		} else {
			float n = texture(noise_tex, v_obj.xz * 1.3 + v_cu.z * 5.0).r;
			vec3 soil = lin(vec3(0.45, 0.39, 0.32)) * (0.82 + 0.28 * n);
			col = soil;
			if (litter_tex_on > 0.5) {
				// leaves about a hand long (the image tile is about 45 cm here), dry and dust-dulled
				vec3 lt = texture(litter_tex, v_obj.xz * 2.2 + vec2(v_cu.z * 3.1, v_cu.z * 1.7)).rgb;
				// the image's white is bare ground: leaves where it is not
				float leafy = 1.0 - smoothstep(0.55, 0.8, min(lt.r, min(lt.g, lt.b)) + 0.25 * lt.b);
				vec3 dry = mix(lt, vec3(dot(lt, vec3(0.3, 0.55, 0.15))), 0.55) * 0.55;
				// (round 2 shot: a pit full to the rim read as a printed carpet of orange leaves) leaves drift in soft heaps
				// against the kerb and the trunk, bare trodden earth between, and a film of road dust greys them
				float heap = smoothstep(0.35, 0.65, texture(noise_tex, v_obj.xz * 0.9 + v_cu.z * 7.3).g);
				float rim = smoothstep(0.45, 0.66, length(v_obj.xz));
				leafy *= clamp(heap * 0.8 + rim * 0.5, 0.0, 1.0);
				dry = mix(dry, lin(vec3(0.52, 0.47, 0.4)), 0.25);
				col = mix(soil, dry, leafy * 0.8);
			}
			// damp and dark right at the trunk, where the watering goes
			float r = length(v_obj.xz);
			col *= mix(0.72, 1.0, smoothstep(0.3, 0.6, r));
			rough = 0.97;
			spec = 0.15;
		}
		ao = v_vc.g;
	} else if (v_part < 2.5) {
		// fallen leaves on the ground (their own colours)
		vec4 t = texture(leaf_tex, UV);
		alpha = t.a * (1.0 - smoothstep(30.0, 45.0, dist));
		col = t.rgb * 0.9;
		NORMAL = (VIEW_MATRIX * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
		rough = 0.9;
	} else {
		// a trimmed hedge or a flower bed: dense small leaves clipped flat, with gaps and woody bits showing
		// two scales of small leaves, shifted per block, so the faces show no tile grid
		vec2 q = UV * 4.3 + v_cu.z * 3.7;
		vec4 t = texture(leaf_tex, vec2(fract(q.x) * 0.25 + 0.25, fract(q.y) * 0.5));
		vec2 q2 = UV * 7.1 + vec2(0.37, 0.61);
		vec4 t2 = texture(leaf_tex, vec2(fract(q2.x) * 0.25, fract(q2.y) * 0.5 + 0.5));
		t = mix(t, t2, 0.5);
		float n = texture(noise_tex, UV * 0.37 + v_cu.z).r;
		vec3 leaf = v_col * (0.8 + 0.35 * t.r * t.a) * (0.85 + 0.3 * n);
		// small gaps: the darker inside of the hedge
		leaf = mix(leaf * 0.6, leaf, smoothstep(0.1, 0.5, t.a + n * 0.4));
		// the clipped top catches the light: lighter, fresher growth
		leaf *= mix(1.0, 1.15, smoothstep(0.85, 1.0, v_obj.y));
		if (v_cu.w > 0.0) {
			float code = floor(v_cu.w);
			float share = fract(v_cu.w);
			vec2 cell = floor(UV * 9.0);
			float fl = step(1.0 - share, h12(cell + v_cu.z * 13.0));
			vec2 f = fract(UV * 9.0) - 0.5;
			fl *= 1.0 - smoothstep(0.22, 0.34, length(f));
			leaf = mix(leaf, flower(code) * (0.85 + 0.25 * n), fl);
		}
		col = leaf;
		ao = v_vc.g;
		back = v_col * 0.15;
		rough = 0.85;
	}
	// the look's exposure (stylised.gd FLAT_GAIN, ground_cover.gdshader): plain light colours sit near 0.6 or read
	// over-bright in the sun
	ALBEDO = col * ao * 0.8;
	ROUGHNESS = rough;
	SPECULAR = spec;
	BACKLIGHT = back;
	ALPHA = alpha;
	ALPHA_SCISSOR_THRESHOLD = alpha_cut;
}
