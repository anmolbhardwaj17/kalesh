// Benchmark board sheets (P2-084): one sheet per view (the game shot large, the dated real photo and the Watch Dogs 2
// or GTA V reference frame beside it, the auto checks and the scores under it) and the contact board of a run (every
// view small with its average). Shares the cell and text helpers of the reality match sheets (tools/reality/sheet.mjs).
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { text, cell } from '../reality/sheet.mjs';
import { LINES, LINE_TEXT, judge } from './board.mjs';
import { WAITING } from './refs.mjs';

const W = 1600;
const GAME_W = 1040;
const SIDE_W = W - GAME_W;
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const col = (v) => (v >= 8 ? '#5fbf6a' : v >= 6 ? '#d8b23a' : '#e0553f');

function wrap(s, n) {
  const lines = [''];
  for (const w of String(s || '').split(/\s+/)) { if ((lines.at(-1) + ' ' + w).length > n) lines.push(w); else lines[lines.length - 1] += (lines.at(-1) ? ' ' : '') + w; }
  return lines.filter(Boolean);
}

async function photo(file, w, h, cap, sub, bg, missing = null) {
  const capH = 34;
  const img = file && fs.existsSync(file)
    ? await sharp(file).resize(w, h - capH, { fit: 'cover' }).toBuffer()
    : await sharp({ create: { width: w, height: h - capH, channels: 3, background: '#2a2a2a' } }).composite([{ input: text(w, 40, missing || [{ t: 'missing on this machine', color: '#f88' }, { t: String(file || '').slice(-70), size: 10, color: '#999' }], { bg: '#2a2a2a' }), top: 8, left: 0 }]).png().toBuffer();
  return [{ input: img, top: 0, left: 0 }, { input: text(w, capH, [{ t: cap.slice(0, 90), size: 11 }, { t: sub.slice(0, 100), size: 10, color: '#aaa' }], { bg, size: 10 }), top: h - capH, left: 0 }];
}

/** One view's sheet. view: the board view; ref: its reference frames (refs.mjs resolveGameRef, with `path` from the
 * root); shot: the game png; rec: the critic record or null; checks: auto checks; meta: {run, build, root}. */
export async function viewSheet({ view, ref = null, shot, rec = null, checks = [], meta, out }) {
  const comps = [];
  const head = `${view.id}   ${view.class} / ${view.tier}${view.area ? ` / ${view.area}` : ''} / ${view.time || 'day'}`;
  comps.push({ input: text(W, 46, [{ t: head, size: 19, bold: true }, { t: `${view.what || ''}   run ${meta.run}${meta.build ? `, build ${meta.build}` : ', current build'}`.slice(0, 220), size: 12, color: '#aaa' }], { bg: '#0d0d0d' }), top: 0, left: 0 });
  const top = 46;
  const gh = Math.round(GAME_W * 9 / 16) + 20;
  comps.push({ input: await cell(shot, GAME_W, gh, `game (${view.tier}, ${view.time || 'day'})`), top, left: 0 });
  const half = Math.floor(gh / 2);
  const real = (view.real || [])[0];
  const rf = real ? (path.isAbsolute(real.file) ? real.file : path.join(meta.root, real.file)) : null;
  for (const c of await photo(rf, SIDE_W, half, `real: ${real?.title || 'no photo'}`, `${real?.date || 'date ?'}, ${real?.source || ''}`, '#1d2a1d')) comps.push({ ...c, top: top + c.top, left: GAME_W + c.left });
  const g = view.gameRef || {};
  const fr = ref?.frames?.[0] || null;
  const gf = fr?.abs || (fr?.path ? path.join(meta.root, fr.path) : null);
  const shots = (ref?.shots || []).join(', ') || '?';
  const waitText = `${WAITING}: shot ${shots} of SHOT_LIST.md`;
  // the owner's reference frame when it is on this machine; else the second real photo, with the frame it waits for
  const real2 = (view.real || [])[1];
  const rf2 = real2?.file ? (path.isAbsolute(real2.file) ? real2.file : path.join(meta.root, real2.file)) : null;
  const useReal2 = !(gf && fs.existsSync(gf)) && rf2 && fs.existsSync(rf2);
  const bottom = useReal2
    ? await photo(rf2, SIDE_W, gh - half, `real: ${real2.title || ''}`, `${real2.date || 'date ?'}, ${real2.source || ''}; ${g.game || 'WD2 / GTA V'} frame ${waitText}`, '#1d2a1d')
    : gf && fs.existsSync(gf)
      ? await photo(gf, SIDE_W, gh - half, fr.target ? `target board: ${fr.game}, shot ${fr.num} (craft only)` : `reference: ${fr.game}, shot ${fr.num}: ${g.want || ''}`, fr.target ? `${fr.target.id}, ${fr.target.light}: ${fr.target.text}` : `${fr.path} (owner frame, local)`, '#1d1d2a')
      : await photo(null, SIDE_W, gh - half, `reference: ${g.game || 'Watch Dogs 2 / GTA V'}: ${g.want || ''}`, `${waitText} (not a blocker)`, '#1d1d2a', [{ t: WAITING, color: '#d8b23a' }, { t: `shot ${shots}, harness/design/reference/games/SHOT_LIST.md`, size: 10, color: '#999' }]);
  for (const c of bottom) comps.push({ ...c, top: top + half + c.top, left: GAME_W + c.left });
  // checks and scores
  const sy = top + gh;
  const SH = 150;
  let svg = `<svg width="${W}" height="${SH}" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="#0d0d0d"/>`;
  checks.forEach((c, i) => { svg += `<text x="10" y="${18 + i * 16}" font-family="Helvetica" font-size="12" fill="${c.ok ? '#5fbf6a' : '#e0553f'}">${c.ok ? 'ok' : 'FLAG'}  ${esc(c.check)}: ${esc(c.note)}</text>`; });
  if (rec?.scores) {
    const j = judge(rec.scores);
    LINES.forEach((l, i) => {
      const x = 560 + (i % 3) * 300;
      const y = 18 + Math.floor(i / 3) * 22;
      const v = rec.scores[l];
      svg += `<text x="${x}" y="${y}" font-family="Helvetica" font-size="13" fill="#ddd">${esc(LINE_TEXT[l])}</text><text x="${x + 250}" y="${y}" font-family="Helvetica" font-size="13" font-weight="700" fill="${col(v)}">${v}</text>`;
    });
    svg += `<text x="1480" y="30" font-family="Helvetica" font-size="24" font-weight="700" fill="${j.pass ? '#5fbf6a' : '#e0553f'}">${j.average.toFixed(1)}</text>`;
    const notes = [...(rec.findings || []).map((f) => `${f.severity} ${f.line}: ${f.note}`), rec.summary || ''].filter(Boolean).join('  |  ');
    wrap(notes, 200).slice(0, 4).forEach((t, i) => { svg += `<text x="10" y="${86 + i * 15}" font-family="Helvetica" font-size="12" fill="#bbb">${esc(t)}</text>`; });
  } else svg += `<text x="560" y="24" font-family="Helvetica" font-size="15" fill="#d8b23a">Not scored yet (benchmark.mjs critic)</text>`;
  svg += '</svg>';
  comps.push({ input: Buffer.from(svg), top: sy, left: 0 });
  fs.mkdirSync(path.dirname(out), { recursive: true });
  await sharp({ create: { width: W, height: sy + SH, channels: 3, background: '#111' } }).composite(comps).jpeg({ quality: 84 }).toFile(out);
  return out;
}

/** The contact board of a run: every view small, 5 to a row, its average (or FLAG for a failed auto check). */
export async function contactBoard({ views, shotOf, scoreOf, checksOf, title, out }) {
  const per = 5;
  const cw = Math.floor(W / per);
  const ch = Math.round(cw * 9 / 16) + 22;
  const rows = Math.ceil(views.length / per);
  const comps = [{ input: text(W, 40, [{ t: title, size: 18, bold: true }], { bg: '#0d0d0d' }), top: 0, left: 0 }];
  for (const [i, v] of views.entries()) {
    const s = scoreOf(v.id);
    const flags = (checksOf(v.id) || []).filter((c) => !c.ok).map((c) => c.check);
    const label = `${v.id}  ${s ? judge(s.scores).average.toFixed(1) : '-'}${flags.length ? `  FLAG ${flags.join(',')}` : ''}`;
    comps.push({ input: await cell(shotOf(v.id), cw, ch, label.slice(0, 44)), top: 40 + Math.floor(i / per) * ch, left: (i % per) * cw });
  }
  fs.mkdirSync(path.dirname(out), { recursive: true });
  await sharp({ create: { width: W, height: 40 + rows * ch, channels: 3, background: '#111' } }).composite(comps).jpeg({ quality: 80 }).toFile(out);
  return out;
}
