// Reality match sheet (P2-069): the dated reference photos on the left, the game shots on the right (day: front, three
// quarter, close, then 2, 15 and 60 m at player height; night: three quarter, 2, 15 and 60 m), the 8 score lines under
// them. 1600 px wide JPEG at harness/reports/reality/<id>.jpg.
//   node harness/bin/reality.mjs sheet <id ...> | --all
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { LINES, LINE_TEXT, judge, counts, scorerOf } from './scores.mjs';
import { DAY_VIEWS, NIGHT_VIEWS } from './jobs.mjs';

const W = 1600;
const REF_W = 520;
const GAME_W = W - REF_W;
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const text = (w, h, lines, { bg = '#161616', size = 14, color = '#e8e6e1' } = {}) => Buffer.from(
  `<svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="${bg}"/>${lines.map((l, i) => `<text x="8" y="${size + 4 + i * (size + 5)}" font-family="Helvetica, Arial" font-size="${l.size || size}" fill="${l.color || color}" font-weight="${l.bold ? 700 : 400}">${esc(l.t ?? l)}</text>`).join('')}</svg>`);

/** The local day (YYYY-MM-DD) of a time. */
const dayOf = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/** Whether a score record is older than the object's definition (P2-155 round 2: a sheet never shows the score of an
 * old build). `changedAt` is when the object's defining files last changed (an ISO time; null: unknown, never stale).
 * A record with a time (its source report's `at`, or `at`) is stale when the change came after it; a record with a day
 * only when the change came on a later day (a change on the same day is taken as scored). Pure. */
export function staleScore(rec, changedAt) {
  if (!rec?.scores || !changedAt || Number.isNaN(Date.parse(changedAt))) return false;
  const at = rec.source?.at || rec.at || null;
  if (at && !Number.isNaN(Date.parse(at))) return Date.parse(changedAt) > Date.parse(at);
  return typeof rec.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rec.date) ? dayOf(changedAt) > rec.date : false;
}

export async function cell(file, w, h, label) {
  const lab = text(w, 20, [{ t: label, size: 13 }], { bg: '#222' });
  const img = file && fs.existsSync(file)
    ? await sharp(file).resize(w, h - 20, { fit: 'cover' }).toBuffer()
    : await sharp({ create: { width: w, height: h - 20, channels: 3, background: '#3a1d1d' } }).composite([{ input: text(w, 24, [{ t: 'no shot', color: '#f3b' }], { bg: '#3a1d1d' }), top: 0, left: 0 }]).png().toBuffer();
  return sharp({ create: { width: w, height: h, channels: 3, background: '#111' } }).composite([{ input: lab, top: 0, left: 0 }, { input: img, top: 20, left: 0 }]).png().toBuffer();
}

/** Writes the sheet of one object. entry: the catalog entry; rec: its score record or null; refs: [{file, url, date,
 * author, lic, title}]; shots: the shot folder (<id>__<view>.png, night <id>__<view>_night.png). */
export async function makeSheet({ entry, rec, refs = [], shots, out, root, changedAt = null, view = null }) {
  const stale = staleScore(rec, changedAt);
  const comps = [];
  // header
  const areas = Object.entries(entry.usage?.areas || {}).filter(([a]) => a !== 'outside_areas').slice(0, 4).map(([a, n]) => `${a} ${n}`).join(', ');
  const use = entry.usage?.count != null ? `${entry.usage.count}${entry.usage.estimated ? ' (estimated)' : ''} in the pilot${areas ? `: ${areas}` : ''}` : (entry.usage?.runtime || 'usage not counted');
  comps.push({ input: text(W, 50, [{ t: `${entry.name}   [${entry.id}]   ${entry.kind}`, size: 20, bold: true }, { t: `Used: ${use}.  Defined: ${(entry.defs || []).map((d) => `${d.file}:${d.line}`).join(', ')}`, size: 12, color: '#aaa' }], { bg: '#0d0d0d' }), top: 0, left: 0 });
  const top = 50;
  // game shots
  const cw = Math.floor(GAME_W / 3);
  const ch = Math.round(cw * 9 / 16) + 20;
  const nw = Math.floor(GAME_W / 4);
  const nh = Math.round(nw * 9 / 16) + 20;
  const name = (v, night) => path.join(shots, `${entry.id}__${v}${night ? '_night' : ''}.png`);
  const LABEL = { front: 'day: front', q3: 'day: three quarter', close: 'day: close', d2: 'day: 2 m, eye height', d15: 'day: 15 m', d60: 'day: 60 m' };
  for (const [i, v] of DAY_VIEWS.entries()) {
    const at = { top: top + Math.floor(i / 3) * ch, left: REF_W + (i % 3) * cw };
    // a lamp's close board (P2-155 round 3): its foot and its head side by side when the head was shot close too
    if (v === 'close' && fs.existsSync(name('close_head', false))) {
      const hw = Math.floor(cw / 2);
      comps.push({ input: await cell(name('close', false), hw, ch, 'day: close, foot'), ...at });
      comps.push({ input: await cell(name('close_head', false), cw - hw, ch, 'day: close, head'), top: at.top, left: at.left + hw });
    } else comps.push({ input: await cell(name(v, false), cw, ch, LABEL[v]), ...at });
  }
  for (const [i, v] of NIGHT_VIEWS.entries()) comps.push({ input: await cell(name(v, true), nw, nh, `night: ${v === 'q3' ? 'three quarter' : v.slice(1) + ' m'}`), top: top + 2 * ch, left: REF_W + i * nw });
  const gameH = 2 * ch + nh;
  // reference photos
  const list = refs.slice(0, 4);
  if (!list.length) comps.push({ input: text(REF_W, gameH, [{ t: 'No reference photo yet.', color: '#f88', size: 16 }]), top, left: 0 });
  else {
    // 1 or 2 photos stacked; 3: one wide on top and two below; 4: two by two
    const slots = list.length <= 2 ? list.map((_, i) => [0, i, 1, list.length]) : list.length === 3 ? [[0, 0, 1, 2], [0, 1, 2, 2], [1, 1, 2, 2]] : [[0, 0, 2, 2], [1, 0, 2, 2], [0, 1, 2, 2], [1, 1, 2, 2]];
    for (const [i, r] of list.entries()) {
      const [col, row, cols, rows] = slots[i];
      const two = cols === 2;
      const rw = Math.floor(REF_W / cols);
      const rh = Math.floor(gameH / rows);
      const f = path.isAbsolute(r.file) ? r.file : path.join(root, r.file);
      const capH = 34;
      // a reference row may name the part of its photo that shows the object (crop: x0, y0, x1, y1 in 0..1, P2-155)
      let src = f;
      if (fs.existsSync(f) && Array.isArray(r.crop) && r.crop.length === 4) {
        const m = await sharp(f).metadata();
        const [x0, y0, x1, y1] = r.crop;
        const left = Math.round(x0 * m.width);
        const topPx = Math.round(y0 * m.height);
        src = await sharp(f).extract({ left, top: topPx, width: Math.max(1, Math.min(m.width - left, Math.round((x1 - x0) * m.width))), height: Math.max(1, Math.min(m.height - topPx, Math.round((y1 - y0) * m.height))) }).toBuffer();
      }
      const img = fs.existsSync(f) ? await sharp(src).resize(rw, rh - capH, { fit: 'cover' }).toBuffer() : await sharp({ create: { width: rw, height: rh - capH, channels: 3, background: '#333' } }).png().toBuffer();
      const cap = text(rw, capH, [{ t: `real: ${(r.title || '').slice(0, two ? 34 : 70)}`, size: 11 }, { t: `${r.date || 'date ?'}${r.basis === 'upload' ? ' (uploaded)' : ''}, ${r.author || ''}, ${r.lic || ''}`.slice(0, two ? 46 : 90), size: 10, color: '#aaa' }], { bg: '#1d2a1d', size: 10 });
      const x = col * rw;
      const y = top + row * rh;
      comps.push({ input: img, top: y, left: x }, { input: cap, top: y + rh - capH, left: x });
    }
  }
  // scores
  const sy = top + gameH;
  const SH = 120;
  let svg = `<svg width="${W}" height="${SH}" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="#0d0d0d"/>`;
  if (rec?.scores && stale) {
    // the score is of an older build: the sheet shows the new shots unscored, and names the old score as history only
    svg += `<text x="10" y="30" font-family="Helvetica" font-size="18" fill="#d8b23a">${esc(`Not scored since the build changed (${dayOf(changedAt)}): waiting for a critic or the judge.`)}</text>`;
    svg += `<text x="10" y="56" font-family="Helvetica" font-size="12" fill="#888">${esc(`The last score (${Number(rec.average).toFixed(1)}, scorer ${scorerOf(rec)}, ${rec.by || ''} ${rec.date || ''}) was of the old build and is not shown.`)}</text>`;
  } else if (rec?.scores) {
    const j = judge(rec.scores, view);
    LINES.forEach((l, i) => {
      const x = 10 + (i % 4) * 300;
      const y = 22 + Math.floor(i / 4) * 30;
      const v = rec.scores[l];
      const col = v >= 8 ? '#5fbf6a' : v >= 6 ? '#d8b23a' : '#e0553f';
      svg += `<text x="${x}" y="${y}" font-family="Helvetica" font-size="14" fill="#ddd">${esc(LINE_TEXT[l])}</text><rect x="${x + 175}" y="${y - 12}" width="${v * 9}" height="13" fill="${col}"/><text x="${x + 270}" y="${y}" font-family="Helvetica" font-size="14" fill="${col}" font-weight="700">${v}</text>`;
    });
    // P2-137: a self score that meets the bar is UNVERIFIED, never PASS (only a critic, judge or owner passes an object)
    const word = !j.pass ? 'REDO' : counts(rec) ? 'PASS' : 'UNVERIFIED';
    svg += `<text x="1220" y="34" font-family="Helvetica" font-size="26" font-weight="700" fill="${word === 'PASS' ? '#5fbf6a' : word === 'REDO' ? '#e0553f' : '#d8b23a'}">${j.average.toFixed(1)}  ${word}</text>`;
    svg += `<text x="1220" y="56" font-family="Helvetica" font-size="12" fill="#999">pass: average ${j.bar}+, no line under 6${view === 'road' ? ' (seen from the road)' : view === 'walkup' ? ' (walked up to)' : ''}</text>`;
    const note = String(rec.notes || '');
    const words = note.split(' ');
    const lines = [''];
    for (const w of words) { if ((lines.at(-1) + ' ' + w).length > 190) lines.push(w); else lines[lines.length - 1] += (lines.at(-1) ? ' ' : '') + w; }
    lines.slice(0, 3).forEach((t, i) => { svg += `<text x="10" y="${80 + i * 15}" font-family="Helvetica" font-size="12" fill="#bbb">${esc(t)}</text>`; });
    svg += `<text x="1220" y="${SH - 10}" font-family="Helvetica" font-size="11" fill="#777">${esc(`scorer ${scorerOf(rec)}${counts(rec) ? '' : ' (unverified)'}: ${rec.by || ''} ${rec.date || ''}`)}</text>`;
  } else svg += `<text x="10" y="30" font-family="Helvetica" font-size="18" fill="#d8b23a">Not scored yet: score with node harness/bin/reality.mjs score ${esc(entry.id)} --shape n ...</text>`;
  svg += '</svg>';
  comps.push({ input: Buffer.from(svg), top: sy, left: 0 });
  fs.mkdirSync(path.dirname(out), { recursive: true });
  await sharp({ create: { width: W, height: sy + SH, channels: 3, background: '#111' } }).composite(comps).jpeg({ quality: 82 }).toFile(out);
  return out;
}
