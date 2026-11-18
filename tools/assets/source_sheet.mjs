// Source sheet of an asset library set (P2-154 criterion 2): for each kind of the set, its source picture beside a
// dated photo of the real object. The source picture is the library preview for a CC0 mesh, the card for an owner
// upload, and the recipe with the spec for a kind built in code (its game render replaces the recipe once the mesh is
// built, P2-155 and P2-156). The photo is a crop of the kind's first plan ref (owner photos and Street View frames are
// local only, never committed: the sheet lands in harness/reports/, which is not committed either).
//   node harness/bin/asset_library.mjs sheet PD-01   ->  harness/reports/assets/PD-01_sources_<page>.jpg
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const W = 1600;
const COL = W / 2;
const CELL_W = COL / 2;
const CELL_H = 300;
const HEAD_H = 46;
const TITLE_H = 40;
const ROWS = 5;
const UA = 'kalesh-asset-research/1.0 (asset library sheet)';
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Word wrap to lines of at most n characters. */
export function wrap(s, n) {
  const out = [];
  let line = '';
  for (const w of String(s || '').split(/\s+/)) {
    if (!w) continue;
    if ((line + ' ' + w).trim().length > n) { if (line) out.push(line); line = w; } else line = (line + ' ' + w).trim();
  }
  if (line) out.push(line);
  return out;
}

const svgText = (w, h, lines, bg = '#161616') => Buffer.from(`<svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="${bg}"/>${lines.map((l, i) => `<text x="8" y="${(l.y ?? (16 + i * 17))}" font-family="Helvetica, Arial" font-size="${l.size || 13}" fill="${l.color || '#e8e6e1'}" font-weight="${l.bold ? 700 : 400}">${esc(l.t)}</text>`).join('')}</svg>`);

/** A crop [x0, y0, x1, y1] (0..1) of an image file, resized to fill w by h; null when the file is not on this machine. */
async function photoCell(file, crop, w, h) {
  if (!file || !fs.existsSync(file)) return null;
  const img = sharp(file);
  const m = await img.metadata();
  let buf = img;
  if (crop) {
    const left = Math.round(crop[0] * m.width), top = Math.round(crop[1] * m.height);
    const width = Math.max(8, Math.round((crop[2] - crop[0]) * m.width)), height = Math.max(8, Math.round((crop[3] - crop[1]) * m.height));
    buf = sharp(await img.extract({ left, top, width: Math.min(width, m.width - left), height: Math.min(height, m.height - top) }).toBuffer());
  }
  return buf.resize(w, h, { fit: 'contain', background: '#0d0d0d' }).png().toBuffer();
}

/** The library preview of a CC0 asset, cached under harness/reports/assets/cache/ (fetched once). */
async function preview(asset, cacheDir) {
  if (!asset?.preview) return null;
  const f = path.join(cacheDir, `${asset.library.replace(/\W+/g, '_').toLowerCase()}_${asset.id}.png`);
  if (!fs.existsSync(f)) {
    try {
      const r = await fetch(asset.preview, { headers: { 'User-Agent': UA } });
      if (!r.ok) return null;
      fs.mkdirSync(cacheDir, { recursive: true });
      fs.writeFileSync(f, Buffer.from(await r.arrayBuffer()));
    } catch { return null; }
  }
  return f;
}

/** The left cell: what the source is. */
async function sourceCell(k, { root, cacheDir }) {
  const pl = k.plan;
  const capH = 58;
  if (pl.source === 'cc0_library') {
    const f = await preview(pl.asset, cacheDir);
    const img = f ? await photoCell(f, null, CELL_W, CELL_H - capH) : null;
    const cap = svgText(CELL_W, capH, [
      { t: `source: ${pl.asset.library} ${pl.asset.id} (CC0-1.0)`, bold: true, y: 16 },
      { t: `${(pl.asset.authors || []).join(', ')}, ${pl.asset.published}, ${Number(pl.asset.polycount).toLocaleString('en-GB')} tris`, size: 11, color: '#aaa', y: 32 },
      { t: pl.sourceUrl, size: 11, color: '#8cf', y: 48 },
    ], '#1d2230');
    const parts = [{ input: cap, top: CELL_H - capH, left: 0 }];
    if (img) parts.unshift({ input: img, top: 0, left: 0 });
    else parts.unshift({ input: svgText(CELL_W, CELL_H - capH, [{ t: 'preview not fetched (offline)', color: '#f88' }]), top: 0, left: 0 });
    return sharp({ create: { width: CELL_W, height: CELL_H, channels: 3, background: '#0d0d0d' } }).composite(parts).png().toBuffer();
  }
  if (pl.source === 'owner_upload') {
    const lines = [
      { t: 'source: owner upload (dashboard card)', bold: true, color: '#fc6' },
      { t: `card ${pl.card}` },
      ...wrap(pl.why, 52).map((t) => ({ t, size: 12, color: '#ccc' })),
      { t: `now in the game: ${(k.files || []).map((f) => path.basename(f)).join(', ') || 'nothing'}`, size: 12, color: '#aaa' },
      { t: `licence record ${pl.licenceRecord}`, size: 12, color: '#8cf' },
    ];
    return sharp(svgText(CELL_W, CELL_H, lines.map((l, i) => ({ ...l, y: 18 + i * 18 })), '#2a2416')).png().toBuffer();
  }
  const sp = k.spec || {};
  const lines = [
    { t: `source: ${pl.source === 'code_parametric' ? 'agent code, parametric' : 'agent code, real mesh'} (${pl.task})`, bold: true, color: '#9e9' },
    ...wrap(pl.recipe, 54).slice(0, 10).map((t) => ({ t, size: 12 })),
    { t: `spec: ${sp.tris ? sp.tris.join('/') + ' tris per LOD' : 'frame budget of its system'}, ${sp.texelDensity} px/m`, size: 11, color: '#aaa' },
    { t: `materials: ${(sp.materialSlots || []).join(', ')}; collision ${sp.collision}`, size: 11, color: '#aaa' },
    { t: k.files?.length ? `now: ${k.files.map((f) => path.basename(f)).join(', ')} (${k.state})` : 'now: not in the game yet', size: 11, color: '#aaa' },
  ];
  return sharp(svgText(CELL_W, CELL_H, lines.map((l, i) => ({ ...l, y: 18 + i * 17 })), '#172117')).png().toBuffer();
}

/** The right cell: the first plan ref that is on this machine, cropped, with its date and source. */
async function photoCellOf(k, { root }) {
  const capH = 46;
  const refs = k.plan.refs || [];
  const r = refs.find((x) => fs.existsSync(path.join(root, x.file))) || refs[0];
  const img = r ? await photoCell(path.join(root, r.file), r.crop, CELL_W, CELL_H - capH) : null;
  const from = wrap(`${r?.from || ''}`, 62);
  const lines = r ? [
    { t: `real: ${r.date}`, size: 11, bold: true, y: 14 },
    ...from.slice(0, r.note ? 1 : 2).map((t, i) => ({ t, size: 11, color: '#ccc', y: 28 + i * 13 })),
    ...(r.note ? [{ t: r.note.slice(0, 66), size: 11, color: '#fb6', y: 41 }] : []),
  ] : [{ t: 'no dated photo', color: '#f88' }];
  const parts = [{ input: svgText(CELL_W, capH, lines, '#1d2a1d'), top: CELL_H - capH, left: 0 }];
  parts.unshift({ input: img || svgText(CELL_W, CELL_H - capH, [{ t: r ? `photo not on this machine: ${r.file}` : 'no photo', color: '#f88', size: 11 }]), top: 0, left: 0 });
  return sharp({ create: { width: CELL_W, height: CELL_H, channels: 3, background: '#0d0d0d' } }).composite(parts).png().toBuffer();
}

/** Writes the sheets of a set (10 kinds a page); returns [{ file, kinds }]. */
export async function sourceSheets(lib, set, { root, out = null, records = new Map() } = {}) {
  const s = lib.sets[set];
  const kinds = s.kinds.map((id) => lib.kinds.find((k) => k.id === id));
  const dir = out ? path.dirname(out) : path.join(root, 'harness', 'reports', 'assets');
  const base = out ? path.basename(out).replace(/\.jpg$/, '') : `${set}_sources`;
  const cacheDir = path.join(root, 'harness', 'reports', 'assets', 'cache');
  fs.mkdirSync(dir, { recursive: true });
  const pages = [];
  const per = ROWS * 2;
  for (let p = 0; p * per < kinds.length; p++) {
    const page = kinds.slice(p * per, (p + 1) * per);
    const rows = Math.ceil(page.length / 2);
    const H = TITLE_H + rows * (HEAD_H + CELL_H);
    const comps = [{ input: svgText(W, TITLE_H, [{ t: `${s.title}: ${s.size} prop kinds, page ${p + 1} of ${Math.ceil(kinds.length / per)}. Left: the source (library preview, owner card, or the code recipe). Right: a dated photo of the real object.`, size: 15, bold: true, y: 25 }], '#0b0b0b'), top: 0, left: 0 }];
    for (const [i, k] of page.entries()) {
      const pl = k.plan;
      const x = (i % 2) * COL;
      const y = TITLE_H + Math.floor(i / 2) * (HEAD_H + CELL_H);
      const rec = records.get(pl.licenceRecord);
      const lic = pl.licenceRecord ? `${pl.licence.slice(0, 40)} (record ${pl.licenceRecord}${rec ? `, read ${rec.fetched}` : ', MISSING'})` : pl.licence;
      comps.push({ input: svgText(COL, HEAD_H, [
        { t: `${pl.n}. ${k.name}  [${k.id}]`.slice(0, 92), size: 14, bold: true, y: 17 },
        { t: `${k.class}, planned ${pl.source}, ${pl.task}; licence: ${lic}`.slice(0, 118), size: 11, color: '#bbb', y: 36 },
      ], i % 4 < 2 ? '#202020' : '#262626'), top: y, left: x });
      comps.push({ input: await sourceCell(k, { root, cacheDir }), top: y + HEAD_H, left: x });
      comps.push({ input: await photoCellOf(k, { root }), top: y + HEAD_H, left: x + CELL_W });
    }
    const file = path.join(dir, `${base}_${p + 1}.jpg`);
    await sharp({ create: { width: W, height: H, channels: 3, background: '#0d0d0d' } }).composite(comps).jpeg({ quality: 82 }).toFile(file);
    pages.push({ file, kinds: page.map((k) => k.id) });
  }
  return pages;
}
