// P2-071 the owner's 26 sign board and poster photos in the kit sign atlases (make_signs.mjs signAtlas): each board is
// cropped to the board itself (the strip of wall above and below cut off), fitted into a cell of its own kind with its
// aspect kept (the margin a dark steel channel, as a board sits in its fascia frame), and placed in the cells of the kits
// of its place and trade: Chandni Chowk tin to bazaar and gali, GB Road flex to hardware, Paharganj hotel LED to hotel,
// the CP glow box to colonnade, and to the market kit (Old Lajpat Rai Market fronts of the golden street, PD-01, and
// Janpath) the boards that fit both. A cell keeps its trade (a front board names its room's trade, P2-362), so a board
// replaces only a cell of the same trade or a cell that names no shop (null). The wall, enamel and notice groups key
// white to the wall (surface_b.gdshaderinc), so a cut-out card sits on pure white there and its own whites are held
// under the key. Files: public/assets/decals/<id>.webp (owner deliveries, reviewed ok 2026-11-14).
import path from 'node:path';
import sharp from 'sharp';

/** The board in each photo [x, y, w, h] in source pixels; null: the alpha bounds (a cut-out card). */
export const OWNER_BOARDS = {
  decal_sign_tin_01: { crop: null, kind: 'sweets', text: { hi: 'चाँदनी मिठाई घर', latn: 'Chandni Mithai Ghar' }, trade: 'sweet' },
  decal_sign_tin_02: { crop: [24, 256, 1496, 520], kind: 'cloth', text: { hi: 'श्री गंगा साड़ी भंडार', latn: 'Shree Ganga Saree Bhandar' }, trade: 'cloth' },
  decal_sign_tin_03: { crop: null, kind: 'eatery', text: { ur: 'نہاری والے چاچا', hi: 'नहारी वाले चाचा', latn: 'Nihari Wale Chacha' }, trade: null },
  decal_sign_tin_04: { crop: [16, 248, 1512, 512], kind: 'books', text: { ur: 'اردو کتاب گھر', latn: 'Urdu Kitab Ghar' }, trade: 'bookshop' },
  decal_sign_tin_05: { crop: [56, 72, 1420, 840], kind: 'repair', text: { hi: 'चाबी बनाने वाले', latn: 'Chabi Banane Wale' }, trade: null },
  decal_sign_tin_06: { crop: null, kind: 'books', text: { hi: 'नाटक किताब घर', latn: 'Natak Kitab Ghar' }, trade: 'bookshop' },
  decal_sign_flex_gb_01: { crop: [16, 184, 1504, 640], kind: 'hardware', text: { latn: 'Standard Gear and Bearing' }, trade: 'hardware' },
  decal_sign_flex_gb_02: { crop: [16, 190, 1504, 700], kind: 'hardware', text: { hi: 'मॉडर्न पंप हाउस', latn: 'Modern Pump House' }, trade: 'hardware' },
  decal_sign_flex_gb_03: { crop: null, kind: 'hardware', text: { hi: 'शिव शक्ति मशीनरी', latn: 'Shiv Shakti Machinery' }, trade: 'hardware' },
  decal_sign_flex_gb_04: { crop: [40, 220, 1470, 560], kind: 'hardware', text: { latn: 'Bansal Pipe and Fittings' }, trade: 'hardware' },
  decal_sign_glowbox_01: { crop: null, kind: 'chemist', text: { latn: 'Colonnade Chemists' }, trade: 'chemist' },
  decal_sign_glowbox_02: { crop: null, kind: 'hotel', text: { latn: 'Himalaya Tours and Travels' }, trade: 'hotel_reception' },
  decal_sign_glowbox_03: { crop: [24, 256, 1496, 504], kind: 'jeweller', text: { hi: 'हीरा मोती ज्वैलर्स', latn: 'Hira Moti Jewellers' }, trade: 'jeweller' },
  decal_sign_hotel_led_01: { crop: [312, 8, 408, 1504], kind: 'hotel', text: { latn: 'Hotel Krishna Palace' }, trade: 'hotel_reception' },
  decal_sign_hotel_led_02: { crop: [312, 16, 400, 1504], kind: 'hotel', text: { latn: 'Hotel Moonlight' }, trade: 'hotel_reception' },
  decal_sign_hotel_led_03: { crop: [304, 0, 424, 1512], kind: 'lodge', text: { hi: 'भोला लॉज', latn: 'Bhola Lodge' }, trade: 'hotel_reception' },
  decal_sign_hotel_led_04: { crop: [328, 32, 368, 1456], kind: 'hotel', text: { latn: 'Hotel Sunrise' }, trade: 'hotel_reception' },
  decal_sign_enamel_01: { crop: null, kind: 'jeweller', text: { hi: 'पुराना सोना चाँदी ख़रीदा जाता है', latn: 'Purana Sona Chandi Kharida Jata Hai' }, trade: 'jeweller', key: true },
  decal_sign_enamel_02: { crop: null, kind: 'hakim', text: { ur: 'یونانی دواخانہ', latn: 'Unani Dawakhana' }, trade: null, key: true },
  decal_shutter_text_01: { crop: null, kind: 'hardware', text: { hi: 'श्री राम हार्डवेयर स्टोर', latn: 'Shri Ram Hardware Store' }, trade: null, key: true },
  decal_shutter_text_02: { crop: null, kind: 'notice', text: { hi: 'माल उतारना यहाँ मना है', latn: 'Maal Utarna Yahan Mana Hai' }, trade: null, key: true },
  decal_shutter_text_03: { crop: null, kind: 'tailor', text: { ur: 'خان ٹیلرز', latn: 'Khan Tailors' }, trade: null, key: true },
  decal_poster_01: { crop: null, kind: 'notice', text: { hi: 'किराये के लिए कमरा खाली है', latn: 'Kiraye Ke Liye Kamra Khali Hai' }, trade: null, key: true },
  decal_poster_02: { crop: null, kind: 'notice', text: { ur: 'اردو ٹیوشن سینٹر', hi: 'टेलरिंग कोर्स सेंटर', latn: 'Urdu Tuition Centre' }, trade: null, key: true },
  decal_poster_03: { crop: null, kind: 'notice', text: { hi: 'सेठी सेवा ट्रस्ट मुफ्त नेत्र शिविर', latn: 'Sethi Seva Trust Muft Netra Shivir' }, trade: null, key: true },
  decal_poster_04: { crop: null, kind: 'notice', text: { latn: 'Jhatpat Rider Wanted' }, trade: null, key: true },
};

/** Per kit: group -> [[cell, board ids (two posters share a notice cell)]]. A cell's trade must equal the board's trade
 * or be null (checked by placeOwnerBoards). Each board once per kit, so no board repeats inside one atlas. */
export const OWNER_CELLS = {
  bazaar: {
    // (P2-466) the bazaar's shoes, tea stall and hardware trades moved the fascia cells: sweet 5, bookshop 12, no trade 15
    fascia: [[5, ['decal_sign_tin_01']], [0, ['decal_sign_tin_02']], [12, ['decal_sign_tin_04']], [15, ['decal_sign_tin_03']]],
    glow: [[1, ['decal_sign_glowbox_03']]],
    small: [[2, ['decal_sign_tin_05']]],
    wall: [[0, ['decal_shutter_text_02']], [3, ['decal_shutter_text_03']]],
    enamel: [[0, ['decal_sign_enamel_01']], [2, ['decal_sign_enamel_02']]],
    notice: [[0, ['decal_poster_01', 'decal_poster_03']], [1, ['decal_poster_02', 'decal_poster_04']]],
  },
  gali: {
    fascia: [[3, ['decal_sign_tin_06']], [4, ['decal_sign_tin_04']], [11, ['decal_sign_tin_01']], [14, ['decal_sign_tin_03']]],
    small: [[0, ['decal_sign_tin_05']]],
    wall: [[1, ['decal_shutter_text_03']], [3, ['decal_shutter_text_02']]],
    enamel: [[2, ['decal_sign_enamel_02']]],
    notice: [[0, ['decal_poster_02', 'decal_poster_01']], [1, ['decal_poster_03', 'decal_poster_04']]],
  },
  market: {
    fascia: [[9, ['decal_sign_tin_06']], [10, ['decal_sign_tin_04']], [0, ['decal_sign_tin_02']], [14, ['decal_sign_tin_01']], [17, ['decal_sign_tin_03']]],
    glow: [[2, ['decal_sign_glowbox_03']]],
    small: [[2, ['decal_sign_tin_05']]],
    wall: [[0, ['decal_shutter_text_02']]],
    enamel: [[1, ['decal_sign_enamel_01']], [0, ['decal_sign_enamel_02']]],
    notice: [[0, ['decal_poster_01', 'decal_poster_04']], [1, ['decal_poster_03', 'decal_poster_02']]],
  },
  hardware: {
    flex: [[0, ['decal_sign_flex_gb_01']], [1, ['decal_sign_flex_gb_02']], [2, ['decal_sign_flex_gb_03']]],
    fascia: [[0, ['decal_sign_flex_gb_04']]],
    wall: [[0, ['decal_shutter_text_01']], [1, ['decal_shutter_text_02']]],
    notice: [[0, ['decal_poster_04', 'decal_poster_01']]],
  },
  hotel: {
    vertical: [[0, ['decal_sign_hotel_led_01']], [2, ['decal_sign_hotel_led_03']], [4, ['decal_sign_hotel_led_02']], [6, ['decal_sign_hotel_led_04']]],
    glow: [[2, ['decal_sign_glowbox_02']]],
    notice: [[0, ['decal_poster_04', 'decal_poster_02']]],
  },
  colonnade: {
    glow: [[3, ['decal_sign_glowbox_01']]],
  },
};

/** Every owner board id the kits use. */
export const ownerBoardIds = () => [...new Set(Object.values(OWNER_CELLS).flatMap((k) => Object.values(k).flatMap((l) => l.flatMap(([, ids]) => ids))))];

const STEEL = { r: 46, g: 43, b: 40 };

/** One board cropped to itself: an RGBA buffer and its size. */
async function boardImage(root, id) {
  const b = OWNER_BOARDS[id];
  const file = path.join(root, 'public/assets/decals', `${id}.webp`);
  let img = sharp(file).ensureAlpha();
  if (b.crop) img = img.extract({ left: b.crop[0], top: b.crop[1], width: b.crop[2], height: b.crop[3] });
  else img = img.trim({ threshold: 1 });
  const { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
}

/** The pixels of one cell (w x h, RGB) holding `ids` side by side, each fitted with its aspect kept. */
export async function cellImage(root, ids, w, h) {
  const key = ids.every((id) => OWNER_BOARDS[id].key);
  const bg = key ? { r: 255, g: 255, b: 255 } : STEEL;
  const slotW = Math.floor(w / ids.length);
  const comp = [];
  for (const [k, id] of ids.entries()) {
    const im = await boardImage(root, id);
    const pad = key ? 0.9 : 1;
    const s = Math.min((slotW * pad) / im.w, (h * pad) / im.h);
    const bw = Math.max(1, Math.round(im.w * s));
    const bh = Math.max(1, Math.round(im.h * s));
    let buf = await sharp(im.data, { raw: { width: im.w, height: im.h, channels: 4 } }).resize(bw, bh, { kernel: 'lanczos3' }).raw().toBuffer();
    if (key) {
      // hold the card's own whites under the shader's white key (0.86 of the darkest channel), so a white enamel ground
      // or a paper poster stays on the wall instead of showing the wall through it
      for (let p = 0; p < buf.length; p += 4) if (buf[p + 3] > 8) for (let c = 0; c < 3; c++) buf[p + c] = Math.min(buf[p + c], 208);
    }
    buf = await sharp(buf, { raw: { width: bw, height: bh, channels: 4 } }).png().toBuffer();
    comp.push({ input: buf, left: k * slotW + Math.floor((slotW - bw) / 2), top: Math.floor((h - bh) / 2) });
  }
  return sharp({ create: { width: w, height: h, channels: 3, background: bg } }).composite(comp).removeAlpha().raw().toBuffer();
}

/** Writes the owner boards of kit `id` into the atlas pixels (RGBA, width W) and their cells. Returns the board ids used. */
export async function placeOwnerBoards(root, id, rgba, W, groups, cells) {
  const plan = OWNER_CELLS[id];
  if (!plan) return [];
  const used = [];
  for (const [gid, list] of Object.entries(plan)) {
    const g = groups.find((x) => x.id === gid);
    for (const [i, ids] of list) {
      const cell = cells.find((c) => c.group === gid && c.cell === i);
      const trade = OWNER_BOARDS[ids[0]].trade;
      if (!cell || i >= g.count) throw new Error(`owner board ${ids} in ${id}/${gid}/${i}: no such cell`);
      if (cell.trade && cell.trade !== trade) throw new Error(`owner board ${ids} (${trade}) in ${id}/${gid}/${i}: the cell names ${cell.trade}`);
      const px = await cellImage(root, ids, g.w, g.h);
      const cx = g.x + (i % g.cols) * g.w;
      const cy = g.y + Math.floor(i / g.cols) * g.h;
      for (let y = 0; y < g.h; y++) {
        for (let x = 0; x < g.w; x++) {
          const s = (y * g.w + x) * 3;
          const d = ((cy + y) * W + cx + x) * 4;
          rgba[d] = px[s];
          rgba[d + 1] = px[s + 1];
          rgba[d + 2] = px[s + 2];
          rgba[d + 3] = 255;
        }
      }
      // the cell keeps its own trade: the board's where the cell names one, none where it names no shop (a sweet shop's
      // board in a kit without sweet shops hangs on an upper floor or a wall, never over another trade's shop)
      const b = OWNER_BOARDS[ids[0]];
      const keep = cell.trade;
      for (const k of Object.keys(cell)) if (!['group', 'cell'].includes(k)) delete cell[k];
      Object.assign(cell, { owner: ids, kind: b.kind, text: b.text, extra: [] }, keep ? { trade: keep } : {});
      used.push(...ids);
    }
  }
  return used;
}
