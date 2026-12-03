// The base colour audit of the current library (P2-827, `node tools/assets/intake.mjs audit`): every model the intake
// kept in game/assets/library/<kind>/<kind>.glb, measured through Godot like an intake run, plus every library
// material tone of game/data/materials.json, against 30 to 240 sRGB. Existing assets are reported, never refused:
// the report names the count and the ids outside the range, for the look-dev work to bring each in from measurement.
// Written by intake.mjs to harness/reports/lookdev/base_colour_audit.json.
import fs from 'node:fs';
import path from 'node:path';
import { RANGE, measureRanges, judgeBaseColour, materialToneRows, rangeLine } from './base_colour_lib.mjs';

/**
 * Audits the library. `lib` harness/data/asset_library.json; `dir` the library model folder; `measure(file)` the Godot
 * measurement (intake.mjs measureModel; a test passes its own); `materials`, `exceptions` as colourInputs gives them.
 */
export async function auditLibrary({ lib, dir, measure, materials = {}, exceptions = [], problems = [], rel = (f) => f, date = new Date().toISOString() }) {
  const rows = [];
  const errors = [];
  const ids = fs.existsSync(dir) ? fs.readdirSync(dir).filter((d) => fs.existsSync(path.join(dir, d, `${d}.glb`))).sort() : [];
  for (const id of ids) {
    const file = path.join(dir, id, `${id}.glb`);
    let m;
    try { m = await measure(file); } catch (e) { errors.push({ id, error: e.message }); continue; }
    const ranges = measureRanges(m, { materials });
    const v = judgeBaseColour(id, ranges, { exceptions, mode: { refuse: true } });
    const kind = (lib?.kinds || []).find((k) => k.id === id);
    rows.push({
      id, file: rel(file), source: kind?.intake?.source || kind?.source || null, ok: v.ok,
      outside: v.problems.map((p) => p.replace(/; base colours come from.*$/, '')), excepted: v.excepted,
      slots: ranges.map((r) => (r.from === 'exempt' ? { slot: r.slot, exempt: r.why } : { slot: r.slot, from: r.from, min: r.min, max: r.max, low: r.low, high: r.high, ...(r.metal ? { metal: true } : {}), ...(r.texture ? { texture: true } : {}) })),
      lines: ranges.map(rangeLine),
    });
  }
  const tones = materialToneRows(materials);
  const bad = rows.filter((r) => !r.ok);
  const badTones = [...new Set(tones.filter((t) => t.problems.length).map((t) => t.id))];
  return {
    _doc: 'Base colour audit (P2-827, node tools/assets/intake.mjs audit). Every library model (game/assets/library) and every library material tone (game/data/materials.json) against 30 to 240 sRGB, as the game draws the slot (tools/assets/base_colour_lib.mjs). Existing assets are reported, never refused; a new asset outside the range is refused by the intake unless harness/data/base_colour_exceptions.json lists it with a reason. Levels are the sRGB grey of the same luminance; a texture is judged on its 1st to 99th percentile, metal on the low end only. Prop kind OPTS that override a library tone are not read.',
    date, range: RANGE,
    models: { count: rows.length, outside: bad.length, ids: bad.map((r) => r.id), excepted: rows.filter((r) => r.excepted.length).map((r) => r.id) },
    materialTones: { count: new Set(tones.map((t) => t.id)).size, outside: badTones.length, ids: badTones },
    exceptionProblems: problems, errors,
    rows, tones,
  };
}

/** The audit as a few printed lines. */
export function auditText(rep) {
  const l = [`base colour audit (${rep.range.join(' to ')} sRGB): ${rep.models.outside} of ${rep.models.count} library models outside, ${rep.materialTones.outside} of ${rep.materialTones.count} library material tones outside`];
  for (const r of rep.rows.filter((x) => !x.ok)) l.push(`  ${r.id}: ${r.outside.join('; ')}`);
  for (const t of rep.tones.filter((x) => x.problems.length)) l.push(`  material ${t.id}: ${t.problems.join('; ')}`);
  for (const e of rep.errors) l.push(`  ${e.id}: not measured (${e.error})`);
  for (const p of rep.exceptionProblems) l.push(`  exceptions file: ${p}`);
  return l.join('\n');
}
