// Decal atlases (P2-753): the source side of tools/assets/decal_atlas.mjs. Fetches the ambientCG decal and atlas
// archives (CC0) and copies the owner's delivered decal sheets into the gitignored data/decals/, pins every file in
// data/SOURCES.json with its licence and credit, unpacks each archive into its own fresh empty folder after checking
// every entry name, and loads a source as raw RGBA plus its normal, roughness and occlusion maps when it has them.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';
import { unsafeEntries } from './surface_sets_lib.mjs';
import { SOURCES, LICENCES } from './decal_atlas_lib.mjs';

export const UA = 'asset-fetch/1.0';
const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const today = () => new Date().toISOString().slice(0, 10);

async function fetchBuf(url, fetchImpl = fetch) {
  let last;
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetchImpl(url, { headers: { 'User-Agent': UA } });
      if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
      return Buffer.from(await r.arrayBuffer());
    } catch (e) { last = e; }
  }
  throw last;
}

/** Pins one local file (path under data/) in the pin list object. */
export function pinFile(pins, key, file, { root, url, licence, note }) {
  const buf = fs.readFileSync(file);
  pins.files[key] = {
    file: path.relative(root, file), bytes: buf.length, sha256: sha(buf), date: today(), url,
    licence: licence.licence, licenceUrl: licence.licenceUrl, credit: licence.credit, note: `P2-753 decal atlases: ${note}`,
  };
}

/** The pinned file of `key`, checked on disk against its sha256. Throws when missing or changed. */
export function pinnedFile(pins, key, root) {
  const p = pins.files[key];
  if (!p) throw new Error(`${key} is not pinned in data/SOURCES.json (run once without --offline)`);
  const f = path.join(root, p.file);
  if (!fs.existsSync(f)) throw new Error(`${p.file} is missing (pinned as ${key})`);
  const s = sha(fs.readFileSync(f));
  if (s !== p.sha256) throw new Error(`${p.file} changed since it was pinned (sha256 ${s.slice(0, 12)}, pin ${p.sha256.slice(0, 12)})`);
  return f;
}

export const pinKey = (id) => `decal_${id}`;

/** Fetches (or, offline, checks) one source of the SOURCES table and returns its local folder or file. */
export async function ensureSource(id, ctx) {
  const s = SOURCES[id];
  const dataDir = path.join(ctx.root, 'data', 'decals');
  if (s.kind === 'owner') {
    const dst = path.join(dataDir, 'owner', path.basename(s.file));
    if (!ctx.offline) {
      const src = path.join(ctx.root, s.file);
      if (!fs.existsSync(src)) throw new Error(`${s.file} is missing (owner delivery ${s.request})`);
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      const old = ctx.pins.files[pinKey(id)];
      const buf = fs.readFileSync(src);
      if (!(old && fs.existsSync(dst) && old.sha256 === sha(buf))) {
        fs.writeFileSync(dst, buf);
        pinFile(ctx.pins, pinKey(id), dst, { root: ctx.root, url: `${s.file} (owner delivery of request ${s.request}, harness/requests/assets.json)`, licence: LICENCES.owner(s.request), note: `a copy of the owner's ${s.file}` });
      }
    }
    return { file: pinnedFile(ctx.pins, pinKey(id), ctx.root) };
  }
  // ambientCG: the API record and the 2K-PNG archive, unpacked into a fresh empty folder
  const dir = path.join(dataDir, 'ambientcg', s.asset);
  const zipName = `${s.asset}_2K-PNG.zip`;
  const zip = path.join(dir, zipName);
  const url = `https://ambientcg.com/get?file=${zipName}`;
  if (!ctx.offline) {
    fs.mkdirSync(dir, { recursive: true });
    const apiUrl = `https://ambientcg.com/api/v2/full_json?id=${s.asset}&include=dimensionsData`;
    const api = JSON.parse((await fetchBuf(apiUrl, ctx.fetch)).toString('utf8'));
    const a = (api.foundAssets || [])[0];
    if (!a) throw new Error(`ambientCG has no ${s.asset}`);
    fs.writeFileSync(path.join(dir, 'info.json'), `${JSON.stringify(a, null, 1)}\n`);
    pinFile(ctx.pins, `${pinKey(id)}_info`, path.join(dir, 'info.json'), { root: ctx.root, url: apiUrl, licence: LICENCES.ambientcg(s.asset), note: `the API record of ${s.asset}` });
    const old = ctx.pins.files[pinKey(id)];
    if (!(old && fs.existsSync(zip) && sha(fs.readFileSync(zip)) === old.sha256)) {
      fs.writeFileSync(zip, await fetchBuf(url, ctx.fetch));
      pinFile(ctx.pins, pinKey(id), zip, { root: ctx.root, url, licence: LICENCES.ambientcg(s.asset), note: `the 2K-PNG archive of ${s.asset}` });
    }
  }
  pinnedFile(ctx.pins, pinKey(id), ctx.root);
  const names = execFileSync('unzip', ['-Z1', zip], { encoding: 'utf8' }).split('\n').map((n) => n.trim()).filter(Boolean);
  const bad = unsafeEntries(names);
  if (bad.length) throw new Error(`${zipName} has unsafe entries: ${bad.join(', ')}`);
  const un = path.join(dir, 'unpacked');
  fs.rmSync(un, { recursive: true, force: true });
  fs.mkdirSync(un);
  execFileSync('unzip', ['-q', zip, '-d', un]);
  const pick = (re) => { const n = names.find((x) => re.test(x)); return n ? path.join(un, n) : null; };
  return {
    color: pick(/_Color\.png$/i), opacity: pick(/_Opacity\.png$/i), normal: pick(/_NormalGL\.png$/i),
    rough: pick(/_Roughness\.png$/i), ao: pick(/_AmbientOcclusion\.png$/i), disp: pick(/_Displacement\.png$/i),
  };
}

const raw = async (s) => { const { data, info } = await s.raw().toBuffer({ resolveWithObject: true }); return { data: new Uint8Array(data), w: info.width, h: info.height, c: info.channels }; };

/** Loads a source as { rgba, normal?, rough?, ao?, w, h } (raw Uint8 buffers). */
export async function loadSource(local) {
  if (local.file) {
    const rgba = await raw(sharp(local.file).ensureAlpha().toColourspace('srgb'));
    return { rgba: rgba.data, w: rgba.w, h: rgba.h };
  }
  const col = await raw(sharp(local.color).removeAlpha().toColourspace('srgb'));
  const { w, h } = col;
  const one = async (f) => (f ? (await raw(sharp(f).extractChannel(0).resize(w, h, { fit: 'fill' }))).data : null);
  const op = await one(local.opacity);
  const rgba = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    rgba[i * 4] = col.data[i * 3]; rgba[i * 4 + 1] = col.data[i * 3 + 1]; rgba[i * 4 + 2] = col.data[i * 3 + 2];
    rgba[i * 4 + 3] = op ? op[i] : 255;
  }
  const normal = local.normal ? (await raw(sharp(local.normal).removeAlpha().resize(w, h, { fit: 'fill' }))).data : null;
  return { rgba, w, h, normal, rough: await one(local.rough), ao: await one(local.ao) };
}
