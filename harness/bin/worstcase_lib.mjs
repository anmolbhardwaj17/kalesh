// P2-508: pure logic of the worst-case frame measurement (harness/bin/worstcase.mjs; tests worstcase.test.mjs).
// - the routes of stream_200_pd01 and stream_140_pd01: slices of the stream fixture's `across` drive (India Gate to the
//   Red Fort) that run through the golden street PD-01 at the right second of each scenario
// - the scaling review's projection (harness/design/audits/2026-11-27_SCALING_REVIEW.md section 2) and the table of
//   measured numbers against it, with the refusals: a loaded window is printed but not judged, a worst case whose
//   stand-ins did not load is refused, a scenario that did not run is "not measured".

/** PD-01's box in world metres [x0, z0, x1, z1] (the golden street's views and the south drive, GOLDEN_STREET.md section 7). */
export const PD01_RECT = [1270, -4420, 1380, -4150];

/** Cumulative length along a polyline of [x, y, z] points (x and z only: the drive's own length). */
export function cumulative(points) {
  const s = [0];
  for (let i = 1; i < points.length; i++) s.push(s[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][2] - points[i - 1][2]));
  return s;
}

function lerpPoint(a, b, t) {
  return [0, 1, 2].map((k) => Math.round((a[k] + (b[k] - a[k]) * t) * 100) / 100);
}

/** The part of a polyline from fromM to toM along it, cut points interpolated. Throws on a range outside the line. */
export function sliceRoute(points, fromM, toM) {
  if (!Array.isArray(points) || points.length < 2) throw new Error('sliceRoute: a route needs 2 or more points');
  const s = cumulative(points);
  const len = s[s.length - 1];
  if (!(fromM >= 0) || !(toM <= len + 1e-6) || !(toM > fromM)) throw new Error(`sliceRoute: ${fromM} to ${toM} m is outside the route (0 to ${len.toFixed(1)} m)`);
  const at = (m) => {
    let i = 1;
    while (i < s.length - 1 && s[i] < m) i++;
    const seg = s[i] - s[i - 1];
    return lerpPoint(points[i - 1], points[i], seg > 0 ? (m - s[i - 1]) / seg : 0);
  };
  const out = [at(fromM)];
  for (let i = 0; i < points.length; i++) if (s[i] > fromM && s[i] < toM) out.push(points[i]);
  out.push(at(toM));
  return { points: out, lengthM: Math.round((toM - fromM) * 10) / 10 };
}

/** Metres along the route where it first enters a rect [x0, z0, x1, z1] (to 1 m, a segment that only crosses it counts), or null. */
export function entryM(points, rect) {
  const [x0, z0, x1, z1] = rect;
  const inside = (p) => p[0] >= Math.min(x0, x1) && p[0] <= Math.max(x0, x1) && p[2] >= Math.min(z0, z1) && p[2] <= Math.max(z0, z1);
  if (points.length && inside(points[0])) return 0;
  const s = cumulative(points);
  for (let i = 1; i < points.length; i++) {
    const seg = s[i] - s[i - 1];
    for (let m = 1; m < seg; m += 1) if (inside(lerpPoint(points[i - 1], points[i], m / seg))) return Math.round((s[i - 1] + m) * 10) / 10;
    if (inside(points[i])) return Math.round(s[i] * 10) / 10;
  }
  return null;
}

/**
 * The two PD-01 drives from a stream routes fixture ({bakeHash, routes: {across}}):
 *   pd01_200  starts so the 200 km/h drive enters PD-01 after `enter200S` s (default 40 of its 60) and lasts 60 s plus 200 m
 *   pd01_140  starts `lead140M` m before PD-01 (default 150) and runs to the end of `across` (the record and the perf window)
 * Refuses (throws) a fixture without `across`, a route that never enters PD-01, and one too short for either drive.
 */
export function pd01Routes(fixture, { rect = PD01_RECT, enter200S = 40, seconds = 60, lead140M = 150 } = {}) {
  const across = fixture?.routes?.across;
  if (!across || !Array.isArray(across.points)) throw new Error('pd01Routes: the fixture has no routes.across');
  const pts = across.points;
  const len = cumulative(pts).at(-1);
  const enter = entryM(pts, rect);
  if (enter == null) throw new Error('pd01Routes: the across route never enters PD-01');
  const v200 = 200 / 3.6;
  const need200 = v200 * seconds + 250; // the scenario asks for 60 s plus 200 m; 50 m spare
  let from200 = enter - v200 * enter200S;
  if (from200 + need200 > len) from200 = len - need200;
  if (from200 < 0 || enter - from200 > need200 - 250) throw new Error(`pd01Routes: the route is too short for a ${seconds} s drive at 200 km/h through PD-01 (PD-01 at ${enter} m of ${len.toFixed(0)} m)`);
  const from140 = Math.max(0, enter - lead140M);
  if (len - from140 < 600) throw new Error(`pd01Routes: only ${(len - from140).toFixed(0)} m from PD-01 to the end of the route`);
  const a = sliceRoute(pts, from200, from200 + need200);
  const b = sliceRoute(pts, from140, len);
  return {
    bakeHash: fixture.bakeHash,
    pd01EntryM: enter,
    routes: {
      pd01_200: { ...a, fromM: Math.round(from200), enterS: Math.round(((enter - from200) / v200) * 10) / 10 },
      pd01_140: { ...b, fromM: Math.round(from140), enterS: Math.round(((enter - from140) / (140 / 3.6)) * 10) / 10 },
    },
  };
}

/** The review's projection for a busy bazaar view of the full game (section 2), [low, high]. */
export const PROJECTED = [
  { key: 'p95Ms', label: 'Frame p95 (ms; warn 10, fail 12)', range: [12, 15], today: '8.2 to 9.3 day' },
  { key: 'cpuP95Ms', label: 'CPU p95 with the forced draw (ms, perf cpuMs; signed total 7.9)', range: [10, 12], today: '8.2 to 9.3' },
  { key: 'p95TrueMs', label: 'Frame p95 without the forced draw (ms)', range: [12, 15], today: '-' },
  { key: 'cpuSplitP95Ms', label: 'CPU p95 without the forced draw (ms, split)', range: [10, 12], today: '-' },
  { key: 'gpuCostP95Ms', label: 'GPU cost p95 (ms)', range: null, today: '6.9 to 8.2' },
  { key: 'drawCalls', label: 'Draw calls (warn 2,500, fail 3,500)', range: [2200, 2800], today: '1,300 to 1,620' },
  { key: 'trianglesM', label: 'Triangles (M, warn 6)', range: [4.5, 6], today: '2.2 to 3.9' },
  { key: 'videoMB', label: 'Video memory (MB, warn 1,200)', range: [1600, 2400], today: '752' },
];

/** Where a measured number sits against a projected range: below, inside, above, or no range / not measured. */
export function place(value, range) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 'not measured';
  if (!range) return 'measured (no projection)';
  if (value < range[0]) return 'below';
  if (value > range[1]) return 'above';
  return 'inside';
}

/** The worst window of a worst_case_frame summary (the view with the largest p95), with trianglesM. */
export function worstWindow(summary) {
  const wins = Object.entries(summary?.windows || {}).filter(([, w]) => w && w.worst);
  if (!wins.length) return null;
  wins.sort((a, b) => (b[1].worst.p95Ms ?? -1) - (a[1].worst.p95Ms ?? -1));
  const [view, w] = wins[0];
  const m = w.worst;
  return { view, ...m, trianglesM: typeof m.triangles === 'number' ? Math.round(m.triangles / 1e4) / 100 : null, base: w.base || null };
}

/**
 * The table rows: one a projected metric, measured from the worst window. A loaded window (clean false) is "not judged";
 * a refused run (the stand-ins did not load: ok false with a summary) is "refused".
 */
export function compareRows(result) {
  const sum = result?.summary;
  const w = worstWindow(sum);
  const status = !result ? 'not run' : !w ? 'not measured' : result.ok === false ? 'refused' : w.clean && sum.judged !== false ? 'judged' : 'not judged (loaded)';
  return PROJECTED.map((p) => {
    const v = w ? w[p.key] : null;
    return { metric: p.label, today: p.today, projected: p.range ? `${p.range[0]} to ${p.range[1]}` : '-', measured: typeof v === 'number' ? v : null, base: w?.base ? (p.key === 'trianglesM' ? (typeof w.base.triangles === 'number' ? Math.round(w.base.triangles / 1e4) / 100 : null) : w.base[p.key] ?? null) : null, place: place(v, p.range), status, load: w ? w.load : null };
  });
}

/** One line for a stream drive: frames over 33 ms and the worst one named. */
export function streamLine(name, result) {
  if (!result) return { name, status: 'not run' };
  const s = result.summary || {};
  const worst = s.worst || (Array.isArray(s.worstList) ? s.worstList[0] : null);
  return {
    name, status: result.ok ? 'ok' : 'failed', over33: s.over33 ?? null, p95Ms: s.frameMs?.p95 ?? null, maxMs: s.frameMs?.max ?? null,
    worst: worst ? { t: worst.t, ms: worst.ms, logicMs: worst.logicMs, drawMs: worst.drawMs, coreMs: worst.coreMs, renderCpuMs: worst.renderCpuMs, physicsSteps: worst.physicsSteps, pipelineCompiles: worst.pipelineCompiles } : null,
    load: s.load ?? null, judged: s.judged ?? null,
  };
}

const fmt = (v) => (v == null ? '-' : typeof v === 'number' ? String(Math.round(v * 100) / 100) : String(v));

/** The report as Markdown: the projection table, the CPU split of the worst window, the stream drives. */
export function renderReport({ rows, split, bySystem, processNodes, streams, meta }) {
  const out = [`# Worst-case frame (P2-508), ${meta.date}`, '', `Commit ${meta.commit || '-'}, report ${meta.source}. Load: ${meta.load ?? '-'} (quiet limit ${meta.limit ?? '-'}). ${meta.note || ''}`, ''];
  out.push('| Metric | Review: today | Review: projected | Measured base | Measured worst case | Where | Status |', '|---|---|---|---|---|---|---|');
  for (const r of rows) out.push(`| ${r.metric} | ${r.today} | ${r.projected} | ${fmt(r.base)} | ${fmt(r.measured)} | ${r.place} | ${r.status} |`);
  if (split) {
    out.push('', '## CPU split of the worst window (ms a frame, p50 / p95)', '', '| Bucket | p50 | p95 | mean |', '|---|---|---|---|');
    for (const [k, v] of Object.entries(split)) out.push(`| ${k} | ${fmt(v.p50)} | ${fmt(v.p95)} | ${fmt(v.mean)} |`);
  }
  if (bySystem && Object.keys(bySystem).length) {
    out.push('', '## Sim scripts by file (mean ms a frame)', '', '| File | ms |', '|---|---|');
    for (const [k, v] of Object.entries(bySystem).sort((a, b) => b[1] - a[1]).slice(0, 15)) out.push(`| ${k} | ${fmt(v)} |`);
  }
  if (processNodes && Object.keys(processNodes).length) {
    out.push('', '## Nodes with _process on, by file (where the process bucket can come from)', '', '| File | nodes |', '|---|---|');
    for (const [k, v] of Object.entries(processNodes)) out.push(`| ${k} | ${v} |`);
  }
  out.push('', '## Streaming at speed through PD-01', '', '| Scenario | Status | Frames over 33 ms | p95 ms | max ms | Worst frame | Load |', '|---|---|---|---|---|---|---|');
  for (const s of streams) out.push(`| ${s.name} | ${s.status} | ${fmt(s.over33)} | ${fmt(s.p95Ms)} | ${fmt(s.maxMs)} | ${s.worst ? `${fmt(s.worst.ms)} ms at ${fmt(s.worst.t)} s (logic ${fmt(s.worst.logicMs)}, draw ${fmt(s.worst.drawMs)}, streaming ${fmt(s.worst.coreMs)}, compiles ${fmt(s.worst.pipelineCompiles)})` : '-'} | ${fmt(s.load)} |`);
  return out.join('\n') + '\n';
}
