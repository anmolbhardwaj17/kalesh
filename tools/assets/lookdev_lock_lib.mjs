// Look-dev lock (P2-950, enforcement E4; rules lk_lookdev_before_placing, ve_lookdev_reader, ve_lookdev_blocks_lock).
// Pure logic, no file access: harness/bin/asset_library_lib.mjs deriveState asks lookdevHolds before a kind turns
// approved, and the asset library validator asks lookdevProblems of every record. The record is written only by
// `node tools/assets/intake.mjs lookdev <kind> ...` (tools/assets/lookdev_lock.mjs), which reads the reader's list beside
// the sheet and runs lookdevread.mjs checkReader first; `asset_library.mjs check` reads the files again.
//
// The record on a library kind:
//   lookdev: { sheet:  'harness/reports/lookdev/<folder>/<date>.jpg'   the look-dev sheet (tools/look/lookdev.mjs)
//              date:   'YYYY-MM-DD'                                     the sheet's date
//              lights: { rig: 'calibrated'|'day_cycle', ids: ['noon','shade','dusk','lamp'] }   the four fixed lights
//              reader: 'harness/reports/lookdev/<folder>/reader.json'   the Sonnet reader's difference list
//              lock:   { ok: true, bar: 'hero'|'common', rows, blocking: 0, reader, checked: 'YYYY-MM-DD' } }
// <folder> is the kind id, or the kind id plus a "__" suffix (a Blender bake, handcart__bake_used).
//
// The 24 kinds approved before the lock (2026-12-03) stay approved and are listed "approved before look-dev": each is
// keyed to the sha256 of the model its intake record held then, so a new or changed model loses it and needs a sheet.
// The list only shrinks (lookdev_lock.test.mjs).
export const LOCK_SINCE = '2026-12-03';
export const LIGHT_RIGS = ['day_cycle', 'calibrated'];
/** The four fixed lights of game/data/lookdev.json (the test keeps them in step). */
export const FIXED_LIGHTS = ['noon', 'shade', 'dusk', 'lamp'];
export const LOCK_BARS = ['hero', 'common'];
export const BEFORE_LOOKDEV_TEXT = 'approved before look-dev';

/** Kind id to the sha256 of its intake model on 2026-12-03 (24 kinds). Never add to it. */
export const APPROVED_BEFORE_LOOKDEV = Object.freeze({
  plot_barricade: '632b376388dbcec2c0309f8f8410f6a929f92293dcd5ac203b7e64638c529d4f',
  plot_bench: 'd438a595dc9ea14acafe54241a6546058d4e62a8292ed6c765f6510bc72189a1',
  wall_railing: '288537d163068c348e3c8351bc2d78716ee131e3ec0abaa99a6e5ebfde15624e',
  road_bollard: 'd51bcd1cbd5103c63e43b7f157118a6f33299034df3f69479741e91f70f7a801',
  barricade_water_red: '01602a46333b740bd8443e543efbf0c26900af7f56fb223bd3939579e677473c',
  bollard_striped: '661b039af06ddce074325dda1839eb8e22f89d7ea70b2acf06ff07590e30306d',
  bus_stop: '4e95320fed7dd9c088715ef67343c786ac3a5b57cc81b8cea048bb79b69f1c42',
  cc_jaali_screen: '3b63843189cc5fc3b408ac8e148195fef302d549b6b43864d236ebb4f0b4f056',
  cc_lamp_heritage: '4c98dea3b6fc54ff9fef4beaf4aaa39b3cf6597e4f75a0b794f03b04f6d5a2f1',
  cc_planter_terracotta: 'bff057f47ac7e049c9d1a5aeb1fdd55b53d83d62665091b6fd472939270bd561',
  dustbin_street: '691730904cbbc1f4f9f38decba74ffbb2d760dc296d6372d966e436069d5fefc',
  electric_box: 'a26569c673a7baa624ced589b3015c829f05a1e55e54f21270a7f6768508cc21',
  lal_qila_road_sign: '3986293d3b4d6fbc3d8ed1d79856bdc4a7dc8bab6c84fa0ec03523b94e81a30e',
  police_booth: '620cfa3f24314882691dfbcf5ce65a431076e7c6a4d8f7e3a02deeef25846870',
  road_sign: '074262118de91f8f653904eae24331c2a200f6339fa0ddcac569f43ed55c19fc',
  sign_post: '1a6d028bebf8e5828997d97b2d3d59692827071446ff59890cd1a19c5f11d57a',
  tea_stall: 'eaf7688946b1ab75fff29486087405d202950befb818799b13652e1b9a600e58',
  traffic_cone: 'e2bc5c7b34b3e998acaa4599cce1b0129abc3834610e6fc76c75776258a30dc0',
  traffic_signal: '7e9fd92c75e40645d2edbad09c6cb9297ef993025557e7c45f681f251d153d95',
  veg_median_shrub: '9b3821a98351bce5b918d830fa29f1e51183aaf6c22a4869d81a7d3e89f36721',
  veg_planter_sapling: '750a82695c74947929085d951c1bf4754da8f2c0d2e17b5732ca29171b974d8d',
  auto_stand_board: '02bbf6fa64fd5a0837df8bf4c2842abd632f136c947d68ddab06f97864114cde',
  subway_entry: 'cf6b1597c5ccb3586f50dbe5d7b5be2cb70acda56526e9ee94ce870b950d9603',
  stand_lamp: '2a2391b12f30b0fcef159ba07c013ba2d35f2c47a14fd887b51c14b70ecb7cbb',
});

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const SHEET = /^harness\/reports\/lookdev\/([a-z0-9][a-z0-9_.-]*)\/[^/]+\.(png|jpe?g|webp)$/i;

/** The kind a look-dev folder is for: the folder id up to its first "__" (handcart__bake_used is handcart). */
export const folderKind = (folder) => String(folder || '').split('__')[0];
/** (P2-1041) Sheets that judge several kinds together, by folder: the wire mass is judged on a street strip, never piece
 * by piece (decisions.md 2026-12-08 P2-840, P2-1039), so its strip sheet is the look-dev record of every piece on it. */
export const SET_SHEETS = Object.freeze({
  wire_strip: Object.freeze(['wire_bundle', 'wire_clamps', 'wire_coil', 'electric_pole', 'kit_cables']),
});
/** Whether a look-dev folder's sheet may be the record of kind `kindId`: its own folder, or a set sheet naming it. */
export const folderFits = (folder, kindId) => folderKind(folder) === kindId || (SET_SHEETS[folderKind(folder)] ?? []).includes(kindId);
/** The folder of a sheet path, or null when the path is not a sheet under harness/reports/lookdev/<folder>/. */
export const sheetFolder = (sheet) => SHEET.exec(String(sheet || ''))?.[1] ?? null;
/** The files the library's look-dev records point at (each sheet and the reader.json beside it), repo-relative and
 * sorted: what a scratch copy of the library needs beside it (tools/assets/scratch_root.mjs). */
export function lookdevFiles(lib) {
  const out = new Set();
  for (const k of lib?.kinds || []) {
    const rec = k.lookdev;
    const folder = sheetFolder(rec?.sheet);
    if (!folder) continue;
    out.add(rec.sheet);
    out.add(`harness/reports/lookdev/${folder}/reader.json`);
  }
  return [...out].sort();
}

/** Problems of one look-dev record for kind `kindId` (empty when it is whole and its lock holds). */
export function lookdevProblems(rec, kindId, { lights = FIXED_LIGHTS } = {}) {
  if (!rec || typeof rec !== 'object' || Array.isArray(rec)) return ['no look-dev record (lookdev {sheet, date, lights, reader})'];
  const p = [];
  const folder = sheetFolder(rec.sheet);
  if (!folder) p.push(`sheet ${rec.sheet ?? '(none)'} is not an image under harness/reports/lookdev/<asset>/`);
  else if (!folderFits(folder, kindId)) p.push(`sheet folder ${folder} is for ${folderKind(folder)}, not ${kindId}`);
  if (!DATE.test(String(rec.date || ''))) p.push(`date ${rec.date ?? '(none)'} is not YYYY-MM-DD`);
  const l = rec.lights;
  if (!l || typeof l !== 'object' || !LIGHT_RIGS.includes(l.rig)) p.push(`lights.rig ${l?.rig ?? '(none)'} is not ${LIGHT_RIGS.join(' or ')}`);
  const ids = Array.isArray(l?.ids) ? l.ids : [];
  const missing = lights.filter((x) => !ids.includes(x));
  if (missing.length || ids.length !== lights.length) p.push(`lights.ids must be the four fixed lights ${lights.join(', ')}${missing.length ? ` (missing ${missing.join(', ')})` : ''}`);
  if (folder && rec.reader !== `harness/reports/lookdev/${folder}/reader.json`) p.push(`reader ${rec.reader ?? '(none)'} is not the list beside the sheet (harness/reports/lookdev/${folder}/reader.json)`);
  const k = rec.lock;
  if (!k || typeof k !== 'object') p.push('no lock: the reader check (lookdevread.mjs checkReader) has not passed it');
  else {
    if (!LOCK_BARS.includes(k.bar)) p.push(`lock.bar ${k.bar ?? '(none)'} is not hero or common`);
    if (k.ok !== true || k.blocking !== 0) p.push(`the reader's list blocks the lock (${k.blocking ?? '?'} row(s) noticed at the ${k.bar === 'hero' ? '3 m' : '10 m'} bar)`);
    if (!DATE.test(String(k.checked || ''))) p.push('lock.checked is not a date');
  }
  return p;
}

/** Whether a kind may turn approved on its look-dev evidence: ok (a whole record whose lock holds), or legacy (approved
 * before the lock with the same model), with the reasons when neither. */
export function lookdevHolds(kind) {
  const reasons = lookdevProblems(kind?.lookdev, kind?.id);
  if (!reasons.length) return { ok: true, legacy: false, reasons: [] };
  const sha = APPROVED_BEFORE_LOOKDEV[kind?.id];
  const legacy = !kind?.lookdev && !!sha && kind?.intake?.sha256 === sha;
  return { ok: false, legacy, reasons };
}

/** The record intake.mjs lookdev writes, from the reader check's result (lookdevread.mjs checkReader). `model` (P2-1012)
 * is the sha256 of the kind's intake model when the record was written: a lock that stands in for the judge holds only
 * for that model (lockApproves). */
export function lookdevRecord({ sheet, date, rig, check, readerName = null, today, model = null }) {
  const folder = sheetFolder(sheet);
  return {
    sheet, date, lights: { rig, ids: [...FIXED_LIGHTS] }, reader: `harness/reports/lookdev/${folder}/reader.json`,
    ...(model ? { model } : {}),
    lock: { ok: !!check.ok, bar: check.bar, rows: check.blocking.length + check.list.length, blocking: check.blocking.length, ...(readerName ? { reader: readerName } : {}), checked: today },
  };
}

// (P2-1012) The FOUR PHASE WORLD PLAN runs no judge or critic score gate: for a Blender-made kind the look-dev lock (a
// sheet, an independent reader's list, no blocking row at the kind's bar) stands in for the verified judge pass.
/** The makers whose look-dev lock stands in for the judge (code_model never: P2-949). */
export const LOCK_MAKERS = Object.freeze(['blender_bake', 'blender_model']);
/** Id prefixes of the kinds that stand only on hero streets (the Chandni Chowk corridor pieces cc_, the CP circle pieces
 * cp_): their bar is hero (3 m), so a common lock never stands in for their judge, and the street list of baked props
 * takes them only with the owner's yes on the CP side by side (tools/assets/baked_props.test.mjs). */
export const HERO_PREFIXES = Object.freeze(['cc_', 'cp_']);
/** The bar a kind is held to: hero for a kind that stands only on hero streets, common for the rest of the map. */
export const kindBar = (id) => (HERO_PREFIXES.some((p) => String(id || '').startsWith(p)) ? 'hero' : 'common');
/** The value that names the lock route on an approved kind (asset_library_lib withState writes it as approvedBy). */
export const BY_LOCK = 'lookdev_lock';

/** Whether a kind's look-dev lock stands in for the judge pass: { ok, bar, maker, reasons }. It needs a Blender-made
 * intake (blender_bake or blender_model), a whole record whose lock holds, a lock at the kind's bar or above (a hero
 * kind needs a hero lock), and, when the record names its model, the same model the intake holds now. */
export function lockApproves(kind) {
  const maker = kind?.intake?.source || null;
  const bar = kindBar(kind?.id);
  const reasons = [];
  if (!LOCK_MAKERS.includes(maker)) reasons.push(`the lock stands in for the judge only for a ${LOCK_MAKERS.join(' or ')} intake, this one is ${maker || 'none'}`);
  const rec = kind?.lookdev;
  if (!rec) reasons.push('no look-dev record');
  else {
    const probs = lookdevProblems(rec, kind?.id);
    if (probs.length) reasons.push(...probs);
    else if (bar === 'hero' && rec.lock.bar !== 'hero') reasons.push(`it stands on hero streets (bar hero, 3 m): its lock is at the ${rec.lock.bar} bar`);
    if (rec.model && kind?.intake?.sha256 && rec.model !== kind.intake.sha256) reasons.push('the look-dev sheet is of an older model than the intake holds now: record a new sheet');
  }
  return { ok: reasons.length === 0, bar, maker, reasons };
}

/** The look-dev standing of the library: kinds approved with a record, approved before look-dev, and kinds the judge
 * passed that wait at candidate for their sheet. */
export function lookdevStatus(lib) {
  const out = { locked: [], before: [], refused: [], waiting: [], byLock: [], records: 0 };
  for (const k of lib?.kinds || []) {
    if (k.lookdev) out.records++;
    if (k.state === 'approved') {
      const h = lookdevHolds(k);
      (h.ok ? out.locked : h.legacy ? out.before : out.refused).push(k.id);
      if (k.approvedBy === BY_LOCK) out.byLock.push(k.id);
    }
    else if (k.state === 'candidate' && (k.stateReason || []).some((r) => /no look-dev record|look-dev record:/.test(r))) out.waiting.push(k.id);
  }
  return out;
}

/** The status as text lines (intake.mjs lookdev with no kind). */
export function statusText(s) {
  return [
    `look-dev lock (P2-950, since ${LOCK_SINCE}): approved needs a look-dev record whose reader check holds`,
    `  approved with look-dev    ${s.locked.length}${s.locked.length ? ` (${s.locked.join(', ')})` : ''}`,
    `    of them the lock stands in for the judge ${(s.byLock || []).length}${(s.byLock || []).length ? ` (${s.byLock.join(', ')}; P2-1012: Blender-made, no blocking row at the kind's bar)` : ''}`,
    `  ${BEFORE_LOOKDEV_TEXT}  ${s.before.length}${s.before.length ? ` (${s.before.join(', ')})` : ''}`,
    ...(s.refused.length ? [`  REFUSED approved without a look-dev record ${s.refused.length} (${s.refused.join(', ')})`] : []),
    `  waiting on look-dev       ${s.waiting.length}${s.waiting.length ? ` (${s.waiting.join(', ')}): the judge passed them; record a sheet to approve` : ''}`,
  ].join('\n');
}
