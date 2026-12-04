// P2-829 (RP-168): the frame line table from the frame_line_* scenarios (harness/verify/scripts/frame_line.js) and the
// CP trial share. Pure functions, tested in frameline.test.mjs; the CLI is frameline.mjs.
//
// A view's frame is the larger of its GPU cost p95 (ballast method) and its game CPU p95 (the CPU split, without the
// harness forced draw, P2-770). The share is what is left under each line for the CP kit, its roofs and its contact
// sets at a view: line minus frame, and the draw call budget minus the calls drawn. A row taken with the 1 minute load
// over the comparison limit (4, knowledge world-runtime P2-770) is `loaded`: its numbers stand, but they are not a
// quiet number to promise a line on.

const num = (v) => typeof v === 'number' && Number.isFinite(v);
const r2 = (v) => (num(v) ? Math.round(v * 100) / 100 : null);

export const FRAME_LINE_DEFAULTS = Object.freeze({ compareLoad: 4, lines: [10, 12, 14], calls: { warn: 2500, fail: 3500 } });

/** The scenario's measured views as rows: one per view and run (tag). `res` is a verify report's scenarios[name]. */
export function rowsOf(scenario, res) {
  const s = res?.summary || res?.result || res || {};
  const views = s.views || {};
  const out = [];
  for (const [view, v] of Object.entries(views)) {
    const gpu = num(v.gpuCostP95Ms) ? v.gpuCostP95Ms : null;
    const cpu = num(v.cpuGameP95Ms) ? v.cpuGameP95Ms : null;
    const frame = gpu == null && cpu == null ? null : Math.max(gpu ?? 0, cpu ?? 0);
    out.push({
      scenario, view, group: v.group || null, tag: s.tag || null, hour: num(s.hour) ? r2(s.hour) : null, lightCal: s.lightCal === true,
      gpuP95Ms: gpu, gpuP50Ms: num(v.gpuCostP50Ms) ? v.gpuCostP50Ms : null, cpuP95Ms: cpu, cpuP50Ms: num(v.cpuGameP50Ms) ? v.cpuGameP50Ms : null,
      cpuWithForcedDrawP95Ms: num(v.cpuWithForcedDrawP95Ms) ? v.cpuWithForcedDrawP95Ms : null,
      frameP95Ms: r2(frame), bound: frame == null ? null : gpu != null && gpu >= (cpu ?? 0) ? 'gpu' : 'cpu',
      drawCalls: num(v.drawCalls) ? v.drawCalls : null, triangles: num(v.triangles) ? v.triangles : null,
      loads: Array.isArray(v.loads) ? v.loads : [], loadMax: num(v.loadMax) ? v.loadMax : null, clean: v.clean !== false,
    });
  }
  return out;
}

/** Marks each row loaded when its window's load went over `compareLoad`. */
export function markLoad(rows, compareLoad = FRAME_LINE_DEFAULTS.compareLoad) {
  return rows.map((r) => ({ ...r, loaded: !(num(r.loadMax) && r.loadMax <= compareLoad) }));
}

/** What is left for new work at one view and hour: ms under each line and draw calls under the budget. */
export function shareOf(row, { lines = FRAME_LINE_DEFAULTS.lines, calls = FRAME_LINE_DEFAULTS.calls } = {}) {
  if (!row) return null;
  const left = {};
  for (const l of lines) left[`under${l}ms`] = num(row.frameP95Ms) ? r2(l - row.frameP95Ms) : null;
  const gpuLeft = {};
  for (const l of lines) gpuLeft[`under${l}ms`] = num(row.gpuP95Ms) ? r2(l - row.gpuP95Ms) : null;
  return {
    view: row.view, tag: row.tag, lightCal: row.lightCal, frameP95Ms: row.frameP95Ms, bound: row.bound, msLeft: left, gpuMsLeft: gpuLeft,
    callsLeft: { underWarn: num(row.drawCalls) ? calls.warn - row.drawCalls : null, underFail: num(row.drawCalls) ? calls.fail - row.drawCalls : null },
    loadMax: row.loadMax, loaded: row.loaded ?? null,
  };
}

/** The light switch cost: the same view and hour with and without --light-cal (cal row minus plain row). */
export function lightCalDelta(rows) {
  const out = [];
  for (const cal of rows.filter((r) => r.lightCal)) {
    const plain = rows.find((r) => !r.lightCal && r.view === cal.view && r.hour === cal.hour);
    if (!plain) continue;
    const d = (k) => (num(cal[k]) && num(plain[k]) ? r2(cal[k] - plain[k]) : null);
    out.push({ view: cal.view, hour: cal.hour, gpuP95Ms: d('gpuP95Ms'), cpuP95Ms: d('cpuP95Ms'), frameP95Ms: d('frameP95Ms'), drawCalls: d('drawCalls'), triangles: d('triangles'), loads: [plain.loadMax, cal.loadMax] });
  }
  return out;
}

/** One printed line of the table. */
export function rowText(r) {
  const k = (v) => (num(v) ? `${Math.round(v / 1000)}k` : '-');
  return `${r.view.padEnd(22)} ${String(r.tag).padEnd(9)} gpu ${r.gpuP95Ms ?? '-'} ms, cpu ${r.cpuP95Ms ?? '-'} ms, frame ${r.frameP95Ms ?? '-'} (${r.bound ?? '-'}), ${r.drawCalls ?? '-'} calls, ${k(r.triangles)} tris, load ${r.loadMax ?? '-'}${r.loaded ? ' (over the compare limit)' : ''}`;
}

/** The share as one printed line. */
export function shareText(s) {
  if (!s) return 'no row';
  const ms = Object.entries(s.msLeft).map(([k, v]) => `${v ?? '-'} ms ${k.replace('under', 'under ')}`).join(', ');
  return `${s.view} ${s.tag}: frame ${s.frameP95Ms ?? '-'} ms (${s.bound ?? '-'}) leaves ${ms}; ${s.callsLeft.underWarn ?? '-'} draw calls under the warn, ${s.callsLeft.underFail ?? '-'} under the fail; load ${s.loadMax ?? '-'}${s.loaded ? ' (over the compare limit)' : ''}`;
}

/**
 * P2-1006: the table beside an earlier one (the loaded P2-829 table beside the quiet remeasure). Pairs rows by view and
 * tag; each pair gets the change (now minus before) of GPU p95, game CPU p95, frame, draw calls and triangles, and both
 * loads. A row only in one table is listed with `missing` 'before' or 'now'. Rows keep the order of `now`, then the
 * rows only in `before`.
 */
export function compareRows(before = [], now = []) {
  const key = (r) => `${r.view}|${r.tag}`;
  const old = new Map((before || []).map((r) => [key(r), r]));
  const d = (a, b) => (num(a) && num(b) ? r2(a - b) : null);
  const out = [];
  const seen = new Set();
  for (const r of now || []) {
    const b = old.get(key(r));
    seen.add(key(r));
    if (!b) { out.push({ view: r.view, tag: r.tag, missing: 'before', now: { frameP95Ms: r.frameP95Ms, loadMax: r.loadMax } }); continue; }
    out.push({
      view: r.view, tag: r.tag, missing: null,
      before: { gpuP95Ms: b.gpuP95Ms, cpuP95Ms: b.cpuP95Ms, frameP95Ms: b.frameP95Ms, drawCalls: b.drawCalls, triangles: b.triangles, loadMax: b.loadMax },
      now: { gpuP95Ms: r.gpuP95Ms, cpuP95Ms: r.cpuP95Ms, frameP95Ms: r.frameP95Ms, drawCalls: r.drawCalls, triangles: r.triangles, loadMax: r.loadMax },
      change: { gpuP95Ms: d(r.gpuP95Ms, b.gpuP95Ms), cpuP95Ms: d(r.cpuP95Ms, b.cpuP95Ms), frameP95Ms: d(r.frameP95Ms, b.frameP95Ms), drawCalls: d(r.drawCalls, b.drawCalls), triangles: d(r.triangles, b.triangles) },
      framePct: num(r.frameP95Ms) && num(b.frameP95Ms) && b.frameP95Ms > 0 ? Math.round(((r.frameP95Ms - b.frameP95Ms) / b.frameP95Ms) * 100) : null,
    });
  }
  for (const b of before || []) if (!seen.has(key(b))) out.push({ view: b.view, tag: b.tag, missing: 'now', before: { frameP95Ms: b.frameP95Ms, loadMax: b.loadMax } });
  return out;
}

/** One printed line of the comparison. */
export function compareText(c) {
  const head = `${String(c.view).padEnd(22)} ${String(c.tag).padEnd(9)}`;
  if (c.missing === 'before') return `${head} new row: frame ${c.now.frameP95Ms ?? '-'} ms at load ${c.now.loadMax ?? '-'} (not in the earlier table)`;
  if (c.missing === 'now') return `${head} not remeasured: frame ${c.before.frameP95Ms ?? '-'} ms at load ${c.before.loadMax ?? '-'}`;
  const sg = (v) => (num(v) ? `${v > 0 ? '+' : ''}${v}` : '-');
  return `${head} frame ${c.before.frameP95Ms ?? '-'} -> ${c.now.frameP95Ms ?? '-'} ms (${sg(c.change.frameP95Ms)}, ${sg(c.framePct)}%), gpu ${sg(c.change.gpuP95Ms)}, cpu ${sg(c.change.cpuP95Ms)}, calls ${sg(c.change.drawCalls)}; load ${c.before.loadMax ?? '-'} -> ${c.now.loadMax ?? '-'}`;
}
