// The picture preflight: the measurable basics of a cut, pure. Each check reads the facts (schemas/facts.schema.json),
// the frame measures (measure.mjs) and its numbers, which come from the format row and the house rules data
// (checks/picture.json), never from code.
//   PICTURE_CHECKS                 the check ids, in report order
//   loadRules(files)               the house rules data, later files laid over earlier ones, per check
//   rhythmShots(facts)             the shots of the rhythm: seams joined into one take, cards left out
//   repeatedFrames(diffs, rule)    the frame numbers whose difference from the one before marks a repeat
//   runPicture({ facts, measure, row, rules })   [{ id, pass, stage, value, limit, note }] one per check
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const PICTURE_CHECKS = ['length', 'equal_shots', 'same_subject', 'dead_shots', 'repeated_frames', 'subject_frame', 'first_frame', 'hook_line', 'stills', 'transitions'];
export const HOUSE_RULES = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'checks', 'picture.json');

/** The rules per check: the package's house data, then each project file laid over it, check by check. */
export function loadRules(files = []) {
  const out = {};
  for (const f of [HOUSE_RULES, ...files]) {
    const doc = JSON.parse(fs.readFileSync(f, 'utf8'));
    for (const [id, r] of Object.entries(doc.checks || {})) out[id] = { ...(out[id] || {}), ...r };
  }
  return out;
}

const r1 = (v) => Math.round(v * 10) / 10;
const r2 = (v) => Math.round(v * 100) / 100;
const sec = (f, fps) => r2(f / fps);
const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** The shots of the rhythm: a seam joins a shot to the one before (one take), cards are left out. */
export function rhythmShots(facts) {
  const out = [];
  for (const s of facts.shots) {
    if (s.kind === 'card') continue;
    const last = out[out.length - 1];
    if (s.cut === 'seam' && last && last.at + last.frames === s.at) {
      last.frames += s.frames;
      last.parts.push(s);
      continue;
    }
    out.push({ id: s.id, at: s.at, frames: s.frames, parts: [s] });
  }
  return out;
}

/** Frames whose difference from the one before is under rel_max of the local median, or under abs_max. */
export function repeatedFrames(diffs, rule) {
  const half = Math.floor((rule.window || 31) / 2);
  const out = [];
  for (let i = 1; i < diffs.length; i++) {
    const d = diffs[i];
    if (d === null || d === undefined) continue;
    if (d <= rule.abs_max) { out.push(i); continue; }
    const win = [];
    for (let j = Math.max(1, i - half); j <= Math.min(diffs.length - 1, i + half); j++) if (j !== i) win.push(diffs[j]);
    if (win.length && d <= rule.rel_max * median(win)) out.push(i);
  }
  return out;
}

const fmtTimes = (list, fps, n = 4) => list.slice(0, n).map((f) => `${sec(f, fps)} s`).join(', ') + (list.length > n ? ` (+${list.length - n})` : '');

const CHECKS = {
  length({ facts, row }) {
    const s = sec(facts.frames, facts.fps);
    const L = row.length_s;
    if (!L) return { pass: true, value: s, note: `the ${row.id} row has no length` };
    const pass = s >= L.min && (L.max === undefined || s <= L.max);
    return { pass, value: s, limit: L, note: `${s} s against ${L.min} to ${L.max ?? 'any'} s` };
  },

  equal_shots({ facts, row, rule }) {
    const shots = rhythmShots(facts);
    const pct = row.pacing?.slideshow_within_pct ?? rule.within_pct;
    if (shots.length <= 1) return { pass: true, value: shots.length, note: 'one take' };
    if (shots.length < rule.min_shots) return { pass: true, value: shots.length, note: `${shots.length} shots, under ${rule.min_shots}` };
    const m = median(shots.map((s) => s.frames));
    const worst = Math.max(...shots.map((s) => Math.abs(s.frames - m) / m * 100));
    const pass = worst > pct;
    return { pass, value: r1(worst), limit: pct, note: `${shots.length} shots of ${shots.map((s) => sec(s.frames, facts.fps)).join(', ')} s; the furthest is ${r1(worst)} percent from the median ${sec(m, facts.fps)} s${pass ? '' : `: all within ${pct} percent, the slideshow rhythm`}` };
  },

  same_subject({ facts, rule }) {
    const shots = rhythmShots(facts);
    if (shots.length < rule.min_shots) return { pass: true, value: shots.length, note: shots.length <= 1 ? 'one take' : `${shots.length} shots, under ${rule.min_shots}` };
    const by = new Map();
    for (const s of shots) {
      const sub = s.parts.map((p) => p.subject).find((x) => x && x.id);
      if (!sub) continue;
      const h = sub.height_pct && sub.height_pct.length ? sub.height_pct.reduce((a, b) => a + b, 0) / sub.height_pct.length : null;
      if (!by.has(sub.id)) by.set(sub.id, []);
      by.get(sub.id).push({ id: s.id, h });
    }
    if (!by.size) return { pass: true, value: 0, note: 'no shot names a subject' };
    let best = null;
    for (const [id, list] of by) {
      const sized = list.filter((x) => x.h !== null);
      const m = sized.length ? median(sized.map((x) => x.h)) : null;
      const similar = m === null ? list : sized.filter((x) => x.h <= m * rule.size_ratio_max && x.h >= m / rule.size_ratio_max);
      if (!best || similar.length > best.similar.length) best = { id, similar, m };
    }
    const share = best.similar.length / shots.length;
    const pass = share <= rule.share_over;
    return { pass, value: r2(share), limit: rule.share_over, note: `${best.id} in ${best.similar.length} of ${shots.length} shots at a similar size (within x${rule.size_ratio_max} of ${best.m === null ? 'unmeasured' : `${r1(best.m)} percent`}): ${best.similar.map((x) => x.id).join(', ')}` };
  },

  dead_shots({ facts, rule }) {
    const dead = [];
    for (const s of facts.shots.filter((x) => x.kind === 'footage')) {
      if (s.travel_m === null || s.travel_m === undefined || !s.subject_m) continue;
      const pct = s.travel_m / s.subject_m * 100;
      if (pct < rule.travel_pct_max && (s.movers ?? 0) <= rule.movers_max) dead.push({ id: s.id, pct, s: s.frames / facts.fps, movers: s.movers });
    }
    const long = dead.filter((d) => d.s > rule.hold_s_max);
    const pass = !long.length && dead.length <= rule.count_max;
    return { pass, value: dead.length, limit: rule.count_max, note: dead.length ? `${dead.map((d) => `${d.id} travels ${r1(d.pct)} percent of its subject distance, ${d.movers === null || d.movers === undefined ? 'movers not measured' : `${d.movers} movers`}, ${r2(d.s)} s`).join('; ')}${long.length ? `; held over ${rule.hold_s_max} s: ${long.map((d) => d.id).join(', ')}` : ''}` : 'no dead shot' };
  },

  repeated_frames({ facts, measure, rule }) {
    if (!measure) return { pass: false, value: null, note: 'no video measured: the check needs the cut' };
    const holds = facts.shots.filter((s) => s.kind === 'card' || s.hold).map((s) => [s.at, s.at + s.frames]);
    const scale = measure.fps / facts.fps;
    const inHold = (f) => holds.some(([a, b]) => f / scale >= a && f / scale < b);
    const rep = repeatedFrames(measure.diffs, rule).filter((f) => !inHold(f));
    const outside = measure.frames - holds.reduce((n, [a, b]) => n + (b - a) * scale, 0);
    const pct = outside > 0 ? rep.length / outside * 100 : 0;
    const pass = pct <= rule.max_pct;
    return { pass, value: r1(pct), limit: rule.max_pct, note: `${rep.length} repeated of ${Math.round(outside)} frames outside holds${rep.length ? `, from ${fmtTimes(rep, measure.fps)}` : ''}` };
  },

  subject_frame({ facts, rule }) {
    const bad = [];
    let measured = 0;
    const lo = rule.height_pct.min, hi = rule.height_pct.max;
    for (const s of facts.shots.filter((x) => x.kind === 'footage')) {
      const sub = s.subject;
      if (sub && sub.height_pct && sub.height_pct.length) {
        measured++;
        const hs = sub.height_pct;
        if (Math.max(...hs) < lo || Math.min(...hs) > hi) bad.push(`${s.id} ${hs.map(r1).join(' to ')} percent high`);
        if (sub.margin_pct !== null && sub.margin_pct !== undefined && sub.margin_pct < rule.margin_pct) bad.push(`${s.id} ${r1(sub.margin_pct)} percent from an edge`);
      }
      if (s.horizon_deg !== null && s.horizon_deg !== undefined) { measured++; if (Math.abs(s.horizon_deg) >= rule.horizon_deg_max) bad.push(`${s.id} horizon ${r1(s.horizon_deg)} degrees`); }
    }
    for (const st of facts.scout || []) {
      const tag = `${st.shot}${st.label ? ` ${st.label}` : ''}${st.shape ? ` ${st.shape}` : ''}`;
      if (st.height_pct !== null && st.height_pct !== undefined) { measured++; if (st.height_pct < lo || st.height_pct > hi) bad.push(`${tag} ${r1(st.height_pct)} percent high`); }
      if (st.margin_pct !== null && st.margin_pct !== undefined && st.margin_pct < rule.margin_pct) bad.push(`${tag} ${r1(st.margin_pct)} percent from an edge`);
      if (st.horizon_deg !== null && st.horizon_deg !== undefined) { measured++; if (Math.abs(st.horizon_deg) >= rule.horizon_deg_max) bad.push(`${tag} horizon ${r1(st.horizon_deg)} degrees`); }
    }
    return { pass: !bad.length, value: bad.length, limit: { height_pct: rule.height_pct, margin_pct: rule.margin_pct, horizon_deg: rule.horizon_deg_max }, note: bad.length ? bad.join('; ') : measured ? `${measured} measures inside ${lo} to ${hi} percent, ${rule.margin_pct} percent margin, horizon under ${rule.horizon_deg_max} degree` : 'no subject or horizon measured (a place or a top view)' };
  },

  first_frame({ measure, rule }) {
    if (!measure) return { pass: false, value: null, note: 'no video measured: the check needs the cut' };
    const { luma, std } = measure.first;
    const dark = luma < rule.luma_min, empty = std < rule.std_min;
    return { pass: !dark && !empty, value: { luma: r1(luma), std: r1(std) }, limit: { luma_min: rule.luma_min, std_min: rule.std_min }, note: `frame 0 mean luma ${r1(luma)}, spread ${r1(std)}${dark ? ': dark' : ''}${empty ? ': empty' : ''}` };
  },

  hook_line({ facts, row }) {
    const by = row.pacing?.hook?.line_by_s;
    if (by === undefined) return { pass: true, value: null, note: `the ${row.id} row sets no hook time` };
    const lines = (facts.text || []).filter((t) => t.role === 'line').sort((a, b) => a.at - b.at);
    if (!lines.length) return { pass: false, value: null, limit: by, note: `no hook line in the cut; the ${row.id} row wants it by ${by} s` };
    const t = sec(lines[0].at, facts.fps);
    return { pass: t <= by, value: t, limit: by, note: `"${lines[0].text}" whole at ${t} s, the row wants it by ${by} s` };
  },

  stills({ facts, rule }) {
    const beat = facts.bpm ? 60 / facts.bpm : rule.beat_s_default;
    const maxS = beat * rule.beats_max;
    const list = [...facts.shots.filter((s) => s.kind === 'still'), ...(facts.stills || [])];
    const bad = [];
    for (const s of list) {
      const t = s.frames / facts.fps;
      if (t > maxS + 1e-6) bad.push(`${s.id} held ${r2(t)} s (${r1(t / beat)} beats)`);
      if (s.scale !== null && s.scale !== undefined && s.scale > rule.scale_max + 1e-6) bad.push(`${s.id} shown at ${r2(s.scale)}x its native size`);
    }
    return { pass: !bad.length, value: bad.length, limit: { hold_s: r2(maxS), scale: rule.scale_max }, note: bad.length ? bad.join('; ') : list.length ? `${list.length} still${list.length === 1 ? '' : 's'}, each at most ${rule.beats_max} beats (${r2(maxS)} s) and at most native size` : 'no still' };
  },

  transitions({ facts, rule }) {
    const styled = facts.shots.filter((s, i) => i > 0 && !rule.plain.includes(s.cut));
    const win = rule.window_s * facts.fps;
    let most = 0, at = null;
    for (const a of styled) {
      const n = styled.filter((b) => b.at >= a.at && b.at < a.at + win).length;
      if (n > most) { most = n; at = a.at; }
    }
    return { pass: most <= rule.max, value: most, limit: rule.max, note: styled.length ? `${styled.map((s) => `${s.cut} into ${s.id} at ${sec(s.at, facts.fps)} s`).join(', ')}; ${most} inside ${rule.window_s} s from ${sec(at, facts.fps)} s` : 'no styled transition' };
  },
};

/** Every picture check on one cut: [{ id, pass, stage, value, limit, note }]. */
export function runPicture({ facts, measure = null, row, rules }) {
  return PICTURE_CHECKS.map((id) => {
    const rule = rules[id];
    if (!rule) throw new Error(`check ${id} has no rules in the house rules data`);
    const r = CHECKS[id]({ facts, measure, row, rule });
    const out = { id, pass: r.pass, stage: rule.stage };
    if (r.value !== undefined && r.value !== null) out.value = r.value;
    if (r.limit !== undefined) out.limit = r.limit;
    out.note = r.note;
    return out;
  });
}
