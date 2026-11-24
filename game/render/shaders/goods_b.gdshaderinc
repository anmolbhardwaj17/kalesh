// Goods a shop puts out at its step (P2-313 round 2, kit_goods.gd), shaded from their UV in the kit shader
// (surface_b.gdshaderinc): the cloth of a cloth shop's rail and rod (part code CLOTH, UV x 100 and up) and the board of
// a carton (part code INTERIOR, UV x 400 and up). Round 1 drew both as flat colour (critic 5.56 and 5.94: no print,
// border, drape, dust or fade on the cloth; bright toy cubes with no board, print or crush for the cartons). Every fine
// term fades to its mean once a pixel covers too much of it (no speckle at 15 m), and the bay's draws (k_var, k_var2)
// give each shop its own stock. Needs hash12, vnoise, fbm and luma (included after them).

// a colour turned round the grey axis by `a` radians (a dyer's other colour of the same depth)
vec3 hue_turn(vec3 c, float a) {
	const vec3 k = vec3(0.57735027);
	float ca = cos(a);
	return max(c * ca + cross(k, c) * sin(a) + k * dot(k, c) * (1.0 - ca), vec3(0.0));
}

// a soft band: 1 inside [a, b], fading over `w` each side
float goods_band(float x, float a, float b, float w) {
	return smoothstep(a - w, a + w, x) * (1.0 - smoothstep(b - w, b + w, x));
}

// A garment (kit_goods.gd _cloth): uv.x 100 + garment * 4 + metres across the cloth, uv.y metres down from its top; or
// its woven border, uv.x 200 + garment * 4 + metres along the border, uv.y metres in from the cloth's edge. `px` metres
// a pixel covers. Answers the colour; `rm` the roughness and metal (zari thread shines).
vec3 goods_cloth(vec3 col, vec2 q, float px, float var1, float var2, out vec2 rm) {
	bool brd = q.x >= 200.0;
	float gu = q.x - (brd ? 200.0 : 100.0);
	float gid = floor(gu / 4.0);
	float a = gu - gid * 4.0;
	float d = q.y;
	float gh = hash12(vec2(gid * 1.37 + var1 * 23.0, var2 * 11.0 + 0.5));
	float gh2 = fract(gh * 7.31 + 0.13);
	float gh3 = fract(gh * 3.17 + 0.71);
	// each shop its own stock: the dye turned round the wheel by the bay's draw and the garment's, a little deeper or paler
	// and a little duller (mill dyes, not toy colours); a woven border keeps its own colour (zari gold stays gold)
	if (!brd) {
		col = hue_turn(col, (var1 - 0.5) * 1.8 + (gh - 0.5) * 0.9) * (0.82 + 0.36 * gh3);
		col = mix(vec3(luma(col)), col, 0.85);
	}
	vec3 gold = vec3(0.4, 0.27, 0.09);
	vec3 cream = vec3(0.55, 0.5, 0.38);
	// the weave: a fine grain in the thread (the noise texture's mips fade it far off)
	col *= 0.92 + 0.16 * vnoise(vec2(a, d) * vec2(210.0, 260.0) + gid * 9.0);
	rm = vec2(gh < 0.4 ? 0.55 : 0.86, 0.0);
	if (!brd) {
		// the print or weave of the body: buti, stripes, a check, a block print, bandhani, a plain dyed cloth with only its
		// slub, or chikan (fine white needlework vines); its ink gold, cream, a pale or a deep shade of the ground.
		// (P2-348: the critic at P2-313 saw one motif on every panel: the kind now steps garment by garment from the bay's
		// draw, so no two neighbours share it)
		int kind = int(mod(gid + floor(var1 * 7.0), 7.0));
		vec3 ink = gh3 < 0.4 ? gold : (gh3 < 0.62 ? cream : (gh3 < 0.82 ? col * 2.0 + vec3(0.012) : col * 0.4));
		// (printed and woven at the scale of the cloth: a motif of 1 to 2 cm, never a polka dot)
		float cell = kind == 0 ? 0.042 : (kind == 1 ? 0.032 : (kind == 2 ? 0.05 : (kind == 3 ? 0.075 : (kind == 4 ? 0.022 : (kind == 5 ? 0.02 : 0.06)))));
		float fade = smoothstep(0.08, 0.28, px / cell);
		vec2 p = vec2(a, d) / cell;
		float pat = 0.0;
		float mean = 0.1;
		float aw = clamp(px / cell * 1.5, 0.02, 0.3);
		if (kind == 0) {
			// buti: a small woven flower in a staggered grid, five or six petals round a dark eye, or a paisley drop
			p.x += 0.5 * mod(floor(p.y), 2.0);
			vec2 f = fract(p) - 0.5;
			float r = length(f * vec2(1.0, 0.8));
			if (gh3 < 0.5) {
				float pet = 0.1 + 0.05 * cos((gh2 < 0.5 ? 5.0 : 6.0) * atan(f.y, f.x));
				pat = (1.0 - smoothstep(pet - aw, pet + aw, r)) * (0.45 + 0.55 * smoothstep(0.02, 0.045, r));
			} else {
				// the drop: a circle with a tail curling up
				vec2 g = f - vec2(0.0, 0.04);
				float body = 1.0 - smoothstep(0.1 - aw, 0.1 + aw, length(g));
				float tail = (1.0 - smoothstep(0.03 - aw, 0.03 + aw, length(f - vec2(0.07 + 0.05 * f.y, -0.1)))) * step(f.y, -0.02);
				pat = max(body * (0.5 + 0.5 * smoothstep(0.03, 0.05, length(g))), tail);
			}
			mean = 0.1;
		} else if (kind == 1) {
			// woven stripes: a broad one and a fine one
			float s = fract(p.x);
			pat = goods_band(s, 0.1, 0.36, aw) + goods_band(s, 0.62, 0.68, aw) * 0.7;
			mean = 0.3;
		} else if (kind == 2) {
			// a check
			vec2 f = fract(p);
			pat = max(goods_band(f.x, 0.42, 0.58, aw), goods_band(f.y, 0.42, 0.58, aw)) * 0.75;
			mean = 0.22;
		} else if (kind == 3) {
			// a hand block print: soft flowers and leaves in two inks
			float fl = fbm(p * 1.4 + gh * 31.0);
			pat = smoothstep(0.55, 0.59, fl) + smoothstep(0.66, 0.7, fl) * 0.4;
			mean = 0.24;
			fade = smoothstep(0.15, 0.45, px / cell);
		} else if (kind == 4) {
			// bandhani: tie dye dots, each a ring with a dark eye
			vec2 f = fract(p + vec2(0.5 * mod(floor(p.y), 2.0), 0.0)) - 0.5;
			float r = length(f);
			pat = (1.0 - smoothstep(0.12 - aw, 0.12 + aw, r)) * (0.55 + 0.45 * smoothstep(0.03, 0.06, r));
			mean = 0.06;
		} else if (kind == 5) {
			// plain dyed cloth: no print, only the slub of the thread (uneven yarn in short streaks along the weft)
			pat = smoothstep(0.62, 0.8, vnoise(vec2(a * 9.0, d * 140.0) + gid * 5.0)) * 0.35;
			mean = 0.05;
			ink = col * 1.35 + vec3(0.01);
		} else {
			// chikan: fine white needlework, a vine of small leaves winding down the cloth
			float vine = abs(fract(p.x + 0.18 * sin(p.y * 2.4 + gh * 9.0)) - 0.5);
			float stem = 1.0 - smoothstep(0.03 - aw, 0.03 + aw, vine);
			vec2 lf = fract(vec2(p.x + 0.18 * sin(p.y * 2.4 + gh * 9.0) + 0.5, p.y * 2.0)) - 0.5;
			float leaf = 1.0 - smoothstep(0.1 - aw, 0.1 + aw, length(lf * vec2(1.6, 0.8) - vec2(0.12 * sign(lf.y), 0.0)));
			pat = max(stem, leaf * 0.8);
			mean = 0.12;
			ink = vec3(0.6, 0.58, 0.52);
		}
		pat = mix(pat, mean, fade);
		col = mix(col, mix(col, ink, 0.7), clamp(pat, 0.0, 1.0));
		// soft folds across the cloth, widening toward the hem; the shade in each, the light on each crown
		float fwid = 0.055 + 0.05 * clamp(d, 0.0, 1.4);
		float fo = cos(6.2832 * a / fwid + (vnoise(vec2(a * 2.5, d * 1.6 + gid * 3.0)) - 0.5) * 5.0);
		col *= 1.0 + 0.12 * fo * (1.0 - smoothstep(0.012, 0.03, px));
		// creases where the cloth lay folded in its stack: a fine dark line with a light one beside it
		float cr = fract(d / 0.27 + gh * 3.0) - 0.5;
		float crw = max(0.0035, px * 0.7);
		float crease = exp(-pow(cr * 0.27 / crw, 2.0)) - 0.6 * exp(-pow((cr * 0.27 - crw * 1.6) / crw, 2.0));
		col *= 1.0 - (0.12 + 0.1 * gh3) * crease * (1.0 - smoothstep(0.004, 0.012, px)) * step(0.2, gh2);
	} else {
		// the woven border (zari): a dark piping at the edge, gold lines, a row of temple points, and past 8 cm the pallu
		// field of paisleys in gold; far off its mean share of gold
		float aw = max(0.0012, px * 0.8);
		float g = goods_band(d, 0.011, 0.018, aw) + goods_band(d, 0.058, 0.064, aw);
		float t = abs(fract(a / 0.034 + gh) - 0.5) * 2.0;
		float yy = (d - 0.024) / 0.03;
		g += step(0.0, yy) * step(yy, 1.0) * (1.0 - smoothstep(-aw * 30.0, aw * 30.0, t - (1.0 - yy)));
		float pallu = smoothstep(0.075, 0.085, d);
		vec2 pq = vec2(a, d) / 0.06;
		float pf = fbm(pq * 1.3 + gh * 17.0);
		g = max(g, pallu * (smoothstep(0.58, 0.62, pf) + goods_band(fract(d / 0.05), 0.45, 0.52, aw / 0.05) * 0.8));
		g = mix(clamp(g, 0.0, 1.0), 0.38, smoothstep(0.003, 0.009, px));
		col *= 1.0 - 0.45 * (1.0 - smoothstep(0.0, 0.005, d));
		vec3 zari = gh3 < 0.7 ? gold : cream;
		col = mix(col, zari * (0.8 + 0.4 * vnoise(vec2(a, d) * 400.0)), g * 0.85);
		rm = mix(rm, vec2(0.42, 0.45), g * (gh3 < 0.7 ? 1.0 : 0.3));
	}
	// wear (P2-348: the critic at P2-313 saw no dust line, fade or crease, wear 5.5). The sun bleaches what hangs out
	// front: the upper cloth most, down to a soft line where the next garment covered it on the rail, and the crowns of
	// the folds more than their hollows (the dye keeps in the shade of a fold); some stock out longer than the rest.
	float fdw = 0.055 + 0.05 * clamp(d, 0.0, 1.4);
	float crown = brd ? 0.5 : 0.5 + 0.5 * cos(6.2832 * a / fdw + (vnoise(vec2(a * 2.5, d * 1.6 + gid * 3.0)) - 0.5) * 5.0);
	float cover = 0.22 + 0.25 * gh2 + 0.05 * (vnoise(vec2(a * 6.0, gid * 3.0)) - 0.5);
	float top = 1.0 - smoothstep(cover - 0.03, cover + 0.03, brd ? 0.6 : d);
	float bleach = (0.14 + 0.3 * gh3) * (0.3 + 0.7 * top) * (0.65 + 0.55 * crown);
	col = mix(col, vec3(luma(col)) * vec3(1.12, 1.04, 0.88) + vec3(0.02), clamp(bleach, 0.0, 0.7));
	// road dust: a grey film settled along the shoulders and the top edge (the hanger line), feathering down in drifts;
	// lighter dust in soft blotches lower down
	float shoulder = 1.0 - smoothstep(0.03, 0.1 + 0.06 * vnoise(vec2(a * 14.0, gid * 2.0)), brd ? 0.6 : d);
	float drift = smoothstep(0.45, 0.75, fbm(vec2(a * 1.8 + gid * 7.0, d * 1.3 + var2 * 5.0)));
	vec3 dustc = vec3(0.47, 0.44, 0.39) * (0.9 + 0.2 * vnoise(vec2(a, d) * 60.0));
	col = mix(col, dustc, clamp(shoulder * (0.38 + 0.2 * var2) + drift * (0.1 + 0.12 * var2) * (0.4 + 0.6 * top), 0.0, 0.6));
	return col;
}

// A carton's board (kit_goods.gd _carton): uv.x 400 + box * 8 + face * 2 + u, uv.y v, (u, v) 0..1 across the face; faces
// 0 the front, 1 an end, 2 the top, 3 a paper label. `px` face units a pixel covers. Kraft board: fibre and flutes, its
// edges scuffed pale, damp and dirt at the foot, print worn by handling, dust on the top. Answers the colour.
vec3 goods_carton(vec3 col, vec2 q, float px, float var1, float var2) {
	float cu = q.x - 400.0;
	float bx = floor(cu / 8.0);
	float fc = floor((cu - bx * 8.0) / 2.0);
	vec2 f = vec2(cu - bx * 8.0 - fc * 2.0, q.y);
	float bh = hash12(vec2(bx * 3.7 + var1 * 41.0, var2 * 13.0 + 1.0));
	float bh2 = fract(bh * 5.37 + 0.21);
	float fine = 1.0 - smoothstep(0.004, 0.012, px);
	if (fc > 2.5) {
		// a paper label: a barcode, a few lines of print, a ballpoint mark
		vec3 paper = vec3(0.62, 0.6, 0.55) * (0.94 + 0.12 * vnoise(f * 40.0));
		float bar = step(0.52, f.y) * step(f.y, 0.9) * step(0.1, f.x) * step(f.x, 0.7) * step(0.45, hash12(vec2(floor(f.x * 46.0), bx)));
		float txt = goods_band(fract(f.y * 7.0), 0.35, 0.65, 0.05) * step(f.y, 0.42) * step(0.1, f.x) * step(f.x, 0.62 + 0.3 * hash12(vec2(floor(f.y * 7.0), bx + 3.0)));
		float ink = mix(max(bar, txt * 0.7), 0.25, 1.0 - fine);
		return mix(paper, vec3(0.03), ink * 0.85);
	}
	// the board: fibre in the liner, a handling patch, the flutes of the corrugation faint through the liner
	col *= 0.9 + 0.2 * vnoise(f * vec2(48.0, 64.0) + bx * 5.0);
	col *= 0.93 + 0.14 * fbm(f * 2.0 + vec2(bh * 13.0, bx * 3.1));
	if (fc < 1.5) {
		col *= 1.0 - 0.03 * sin(f.x * 6.2832 * 55.0) * fine;
	}
	// the edges: scuffed to the fibre (lighter, fuzzy) where they took knocks, darker where hands and the floor touched
	vec2 e = min(f, vec2(1.0) - f);
	float ed = min(e.x, e.y);
	float edge = 1.0 - smoothstep(0.0, 0.045, ed);
	float scuff = edge * smoothstep(0.4, 0.7, vnoise(f * 14.0 + bx * 3.0 + bh * 7.0));
	col = mix(col, col * 1.28 + vec3(0.015), scuff * 0.55);
	col *= 1.0 - 0.12 * edge * (1.0 - scuff);
	if (fc > 1.5) {
		// the top: dust in a film and drifts, the flaps' seam from front to back down the middle (under the tape)
		col = mix(col, vec3(0.19, 0.18, 0.16), 0.2 + 0.25 * fbm(f * 3.0 + bx * 2.0));
		col *= 1.0 - 0.45 * (1.0 - smoothstep(0.004, 0.012, abs(f.x - 0.5))) * fine;
		return col;
	}
	// the foot: damp from the washed step, a tide line, splashed dirt (P2-348: the critic at P2-313 saw no damp: on
	// some boxes it wicks up a third of the face in a wandering stain with a dark tide mark)
	float wet = step(bh2, 0.55);
	float line = 0.07 + 0.14 * vnoise(vec2(f.x * 4.0 + bx * 2.0, 3.0 + bh * 5.0)) * (0.4 + bh2)
		+ wet * (0.12 + 0.16 * fbm(vec2(f.x * 2.2 + bx * 3.0, bh * 7.0)));
	float damp = 1.0 - smoothstep(line - 0.03, line, f.y);
	float tide = goods_band(f.y, line - 0.014, line + 0.005, 0.006);
	col *= 1.0 - (0.3 + 0.12 * wet) * damp;
	col = mix(col, col * 0.55, tide * (0.4 + 0.25 * wet));
	// a water ring where a wet tumbler or bucket stood against it, and grey hand marks where it was carried (near the top
	// corners of the front and the ends)
	vec2 rc = vec2(0.3 + 0.4 * bh, 0.55 + 0.2 * bh2);
	float ring = goods_band(length((f - rc) * vec2(1.0, 1.3)), 0.07, 0.085, 0.01) * step(0.6, fract(bh * 3.3)) * fine;
	col = mix(col, col * 0.62, ring * 0.6);
	float hand = (1.0 - smoothstep(0.0, 0.16, length(vec2(min(f.x, 1.0 - f.x), (1.0 - f.y) * 1.4)))) * smoothstep(0.35, 0.7, vnoise(f * 9.0 + bx * 2.0));
	col = mix(col, vec3(0.16, 0.14, 0.12), hand * 0.35);
	col = mix(col, vec3(0.06, 0.05, 0.04), (1.0 - smoothstep(0.0, 0.05, f.y)) * vnoise(f * 30.0) * 0.5);
	// the print: the maker's name in block letters, two lines of small print, this way up arrows on the ends; one ink a
	// box, worn by handling and faded; far off its mean
	vec3 ink = bh < 0.35 ? vec3(0.015, 0.02, 0.04) : (bh < 0.6 ? vec3(0.12, 0.02, 0.015) : (bh < 0.8 ? vec3(0.015, 0.05, 0.03) : vec3(0.03, 0.04, 0.1)));
	float pr = 0.0;
	float mean = 0.0;
	if (fc < 0.5 || bh2 > 0.5) {
		vec2 bq = (f - vec2(0.1, 0.55)) / vec2(0.56, 0.22);
		if (bq.x > 0.0 && bq.x < 1.0 && bq.y > 0.0 && bq.y < 1.0) {
			float n = 4.0 + floor(bh2 * 4.0);
			float lf = fract(bq.x * n);
			float lh = hash12(vec2(floor(bq.x * n) + bx * 7.0, bh * 17.0));
			float body = goods_band(lf, 0.1, 0.86, 0.03);
			// each letter a block with its counter (a hole or a notch) somewhere in it
			vec2 hc = vec2(0.3 + 0.4 * lh, 0.3 + 0.4 * fract(lh * 7.1));
			float hole = goods_band(lf, hc.x - 0.12, hc.x + 0.12, 0.03) * goods_band(bq.y, hc.y - 0.17, hc.y + 0.17 + step(0.6, lh) * 0.5, 0.04);
			pr = body * (1.0 - hole);
			mean = 0.55;
		}
		vec2 tq = (f - vec2(0.1, 0.36)) / vec2(0.6, 0.14);
		if (tq.x > 0.0 && tq.x < 1.0 && tq.y > 0.0 && tq.y < 1.0) {
			float row = floor(tq.y * 2.0);
			float on = step(0.3, hash12(vec2(floor(tq.x * 22.0), row + bx * 5.0)));
			pr = max(pr, on * goods_band(fract(tq.y * 2.0), 0.3, 0.7, 0.06) * goods_band(fract(tq.x * 22.0), 0.08, 0.9, 0.05));
			mean = max(mean, 0.3);
		}
	}
	if (fc > 0.5) {
		// this way up: two arrows over a bar
		vec2 aq = (f - vec2(0.66, 0.58)) / vec2(0.24, 0.3);
		if (aq.x > 0.0 && aq.x < 1.0 && aq.y > 0.0 && aq.y < 1.0) {
			float ax = abs(fract(aq.x * 2.0) - 0.5) * 2.0;
			float shaft = (1.0 - smoothstep(0.16, 0.24, ax)) * goods_band(aq.y, 0.14, 0.64, 0.02);
			float head = step(0.6, aq.y) * step(aq.y, 0.97) * (1.0 - smoothstep(-0.05, 0.05, ax - (0.97 - aq.y) * 2.4));
			float base = goods_band(aq.y, 0.0, 0.08, 0.015);
			pr = max(pr, max(max(shaft, head), base));
			mean = max(mean, 0.3);
		}
	}
	pr = mix(pr, mean * 0.5, 1.0 - fine);
	float worn = 0.6 + 0.4 * smoothstep(0.3, 0.6, vnoise(f * 24.0 + bx * 11.0));
	col = mix(col, ink + col * 0.2, pr * worn * 0.8);
	return col;
}
