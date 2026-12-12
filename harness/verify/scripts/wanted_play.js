// P2-1166 (gameplay lane, M03 and M04 block): wanted in play (game/police/wanted_runtime.gd on the wanted core).
// Chandni Chowk east (PD-02), the north walking lane (footpath pd02:walk_n) 30 m in from its west end, outside every
// no-combat zone. Real inputs only: the player fights and shoots with input('attack'); fighters are staged with
// combat('spawn') (officers are police units), the pistol with combat('player', {weapon}); wanted('info') reads.
// params.part:
//   raise    the raise table: punching a thug in an officer's sight gives level 1 (one assault for three punches);
//            a shot with no police near +1 (SEARCHING), with an officer 30 m behind (facing away) +2; a punch on an
//            officer at least 3. Then shots wanted_seen_<tag> and wanted_search_<tag> (the live corner, SEEN solid and
//            the face and clothes chips, SEARCHING blinking).
//   shots    only the first case and its two shots (the night run).
//   escape   level 1 on foot from a shot (no police): the player sprints out of the 150 m circle and stays unseen; the
//            level clears 14.5 to 16 s after the exit. Again: at 10 s outside an officer sees the player, the count goes
//            back to 0 (SEEN, the circle on the player), still level 1 at 16 s; the player runs out of the new circle
//            and the level clears 14.5 to 16 s after that exit.
//            P2-1167: first the search look (below), then on every sample to the clear the minimap's circle and the
//            compass tint show while the level is above 0 and are gone on the sample the level reads 0.
//   look     (P2-1167, the night run) the search look only: after a shot the minimap circle is centred on the shot place
//            within 5 m (its map px offset from the arrow over px per m) and its radius is 150 m at the minimap's scale
//            within 5 percent, the compass carries the police tint; the map screen (M, two wheel steps at the player)
//            draws the circle round the player; an officer 8 m behind facing the player sees the player: one minimap
//            dot on him; the player sprints on until he loses sight at 40 m: no dot; on to 112 m from the circle's
//            centre (the ring in view); wanted('reset'): the circle and the tint gone at once. Shots
//            wanted_search_minimap_<tag>, wanted_search_map_<tag>, wanted_seen_dot_<tag>, wanted_search_edge_<tag>.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const PART = P.part || 'raise';
await S.until(() => D.state().world && D.state().world.ready, { sim: 60, label: 'the city ring is attached' });
await S.waitSim(1.0);
const problems = [];
const out = { part: PART };
const now = () => D.clock().t;
const hour = D.state().time.hour;
const tag = hour >= 20 || hour < 5 ? 'night' : 'day';
out.time = { hour, tag };

const spot = await D.combat('where', { path: 'pd02:walk_n', s: 30 });
out.spot = spot;
S.log('spot', spot);
if (spot.zone) problems.push(`the spot stands in the no-combat zone ${spot.zone}`);
const h = spot.heading;
const hDeg = (h * 180) / Math.PI;
const fwd = [Math.sin(h), -Math.cos(h)];
const side = [Math.cos(h), Math.sin(h)];

async function press(action, s = 0.1) {
  D.input(action, true);
  await S.waitSim(s);
  D.input(action, false);
  await S.waitSim(0.1);
}
const W = () => D.wanted('info');
const MM = async () => (await D.hud('minimap')).value;
const CP = async () => (await D.hud('compass')).value;
const dist2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const r2 = (v) => Number(v.toFixed(2));
async function waitFor(pred, sim, label) {
  const t0 = now();
  for (;;) {
    const w = await W();
    if (pred(w)) return w;
    if (now() - t0 > sim) throw new Error(`${label}: not true after ${sim} s (${JSON.stringify(w).slice(0, 600)})`);
    await S.waitSim(1 / 30);
  }
}
function short(w) {
  return { level: w.level, state: w.state, seenBy: w.seenBy, crimes: w.crimes.map((c) => `${c.kind}${c.seen ? ' seen' : ''}${c.near ? ' near' : ''} ${c.from}->${c.to}`), hud: w.hud, units: w.units.map((u) => ({ id: u.id, d: u.d, sees: u.sees, blocked: u.blocked })) };
}
async function stage() {
  await D.combat('reset');
  await D.combat('player', { weapon: 'fists' });
  await D.foot('stage', { x: spot.x, z: spot.z, h: hDeg });
  await S.waitSim(0.6);
  await D.wanted('reset');
  // P2-1168: these parts stage their own officers for sight alone; the foot police would send more and make them hostile
  await D.wanted('police', { on: false });
  await S.waitSim(0.1);
}
// the corner shown and, searching, on a lit beat of the blink
async function cornerShot(name, searching) {
  const t0 = now();
  for (;;) {
    const c = await D.hud('wanted');
    if (c.alpha > 0.99 && c.level > 0 && (!searching || c.lit === c.level)) break;
    if (now() - t0 > 4) { problems.push(`${name}: the corner never showed (${JSON.stringify(c).slice(0, 300)})`); break; }
    await S.frames(1);
  }
  const c = await D.hud('wanted');
  const top = c.stars[4] || {};
  out[name] = { level: c.level, searching: c.searching, chips: c.chips, lit: c.lit, filled: c.filled, alpha: c.alpha, rect: c.rect, star: { tint: top.tint, alpha: top.alpha } };
  await S.shot(name);
  return c;
}

// ---- 1. a punch on a thug in an officer's sight ---------------------------------------------------------------------
async function assaultSeen() {
  await stage();
  const th = await D.combat('spawn', { kind: 'thug', distM: 1.6, seed: 5 });
  const op = [spot.x + side[0] * 7 + fwd[0] * 3, spot.z + side[1] * 7 + fwd[1] * 3];
  const of = await D.combat('spawn', { kind: 'officer', place: op });
  await S.waitSim(0.3);
  let w = await W();
  const before = short(w);
  await press('attack');
  await S.waitSim(0.8);
  w = await W();
  const first = short(w);
  await press('attack');
  await S.waitSim(0.25);
  await press('attack');
  await S.waitSim(0.8);
  w = await W();
  const r = { thug: th.ids[0], officer: of.ids[0], before, first, after: short(w) };
  out.assault = r;
  S.log('assault seen', r);
  const assaults = w.crimes.filter((c) => c.kind === 'assault');
  if (!(first.level === 1 && first.state === 'SEEN')) problems.push(`a punch on the thug in the officer's sight: level ${first.level} ${first.state} (want 1 SEEN)`);
  if (w.level !== 1 || assaults.length !== 1) problems.push(`three punches: level ${w.level}, ${assaults.length} assaults (want 1 and 1)`);
  if (!(assaults[0] && assaults[0].seen)) problems.push('the assault was not seen by police');
  if (!(w.hud.level === 1 && !w.hud.searching && w.hud.known.includes('face'))) problems.push(`the corner's state: ${JSON.stringify(w.hud)} (want level 1, not searching, face known)`);
  const seen = await cornerShot(`wanted_seen_${tag}`, false);
  if (!(out[`wanted_seen_${tag}`].star.tint === 'ffffff' && out[`wanted_seen_${tag}`].star.alpha === 1)) problems.push(`wanted_seen_${tag}: the filled star is ${JSON.stringify(out[`wanted_seen_${tag}`].star)} (want solid white)`);
  if (!(seen.level === 1 && seen.filled === 1 && !seen.searching && seen.chips.includes('face'))) problems.push(`wanted_seen_${tag}: the corner ${JSON.stringify(out[`wanted_seen_${tag}`])}`);
  // police gone: SEARCHING, the stars blink
  await D.combat('despawn', {});
  w = await waitFor((x) => x.state === 'SEARCHING', 3, 'searching once the officer is gone');
  // the lock brackets fade out in 0.15 s once the fighters are gone (lock_brackets.gd FADE_S); the blink's lit beat
  // lasts 0.5 s from the start of searching
  await S.waitSim(0.25);
  const sr = await cornerShot(`wanted_search_${tag}`, true);
  if (out[`wanted_search_${tag}`].star.tint === 'ffffff') problems.push(`wanted_search_${tag}: the lit beat is white like seen (want the search tint)`);
  if (!(sr.level === 1 && sr.searching)) problems.push(`wanted_search_${tag}: the corner ${JSON.stringify(out[`wanted_search_${tag}`])}`);
  // the dim beat of the blink: a still that shows searching apart from seen
  const td = now();
  for (;;) {
    const c = await D.hud('wanted');
    if (c.searching && c.lit === 0) break;
    if (now() - td > 2) { problems.push(`wanted_search_${tag}_dim: no dim beat in 2 s`); break; }
    await S.frames(1);
  }
  const cd = await D.hud('wanted');
  out[`wanted_search_${tag}_dim`] = { level: cd.level, searching: cd.searching, lit: cd.lit, chips: cd.chips, star: { tint: cd.stars[4].tint, alpha: cd.stars[4].alpha } };
  if (!(cd.stars[4].alpha <= 0.35)) problems.push(`wanted_search_${tag}_dim: the dim beat's alpha ${cd.stars[4].alpha} (want 0.35 or less)`);
  await S.shot(`wanted_search_${tag}_dim`);
  const lm = (await W()).lockMarks;
  out.lockMarksAfterDespawn = lm;
  if (lm && lm.shown) problems.push(`the lock brackets still show after every fighter is gone: ${JSON.stringify(lm)}`);
}

// ---- 2. shots ---------------------------------------------------------------------------------------------------------
async function shot(officerBehindM) {
  await stage();
  let unit = null;
  if (officerBehindM) {
    const op = [spot.x - fwd[0] * officerBehindM, spot.z - fwd[1] * officerBehindM];
    unit = (await D.combat('spawn', { kind: 'officer', place: op, headingDeg: hDeg + 180 })).ids[0];
  }
  const pw = await D.combat('player', { weapon: 'pistol' });
  await S.waitSim(0.3);
  await press('attack');
  await S.waitSim(0.3);
  const w = await W();
  const pf = (await D.combat('state')).player;
  return { officer: unit, weapon: pw, shots: pf.shots, rounds: pf.rounds, w: short(w) };
}
async function raiseTable() {
  const s0 = await shot(0);
  out.shotNoPolice = s0;
  S.log('shot, no police', s0);
  if (!(s0.weapon.rounds - s0.rounds === 1 && s0.w.level === 1 && s0.w.state === 'SEARCHING')) problems.push(`a shot with no police near: ${s0.weapon.rounds - s0.rounds} shots, level ${s0.w.level} ${s0.w.state} (want 1 shot, 1 SEARCHING)`);
  const s30 = await shot(30);
  out.shotNear = s30;
  S.log('shot, an officer 30 m behind', s30);
  if (!(s30.weapon.rounds - s30.rounds === 1 && s30.w.level === 2)) problems.push(`a shot with an officer 30 m away: ${s30.weapon.rounds - s30.rounds} shots, level ${s30.w.level} (want 2)`);
  if (!s30.w.crimes.some((c) => c.includes('near'))) problems.push('the shot near the officer was not read as near police');
  // a punch on an officer
  await stage();
  const of = await D.combat('spawn', { kind: 'officer', distM: 1.6 });
  await S.waitSim(0.3);
  await press('attack');
  await S.waitSim(0.8);
  const w = await W();
  const hits = (await D.combat('state')).hits.filter((x) => x.by === 'player' && x.target === of.ids[0]);
  out.policeHurt = { officer: of.ids[0], hits: hits.map((x) => ({ landed: x.landed, damage: x.damage })), w: short(w) };
  S.log('police hurt', out.policeHurt);
  if (!(w.level >= 3 && w.crimes.some((c) => c.kind === 'police_hurt'))) problems.push(`a punch on an officer: level ${w.level} (want at least 3), crimes ${JSON.stringify(out.policeHurt.w.crimes)}`);
  await D.combat('reset');
}

// ---- 3. the search look (P2-1167) ------------------------------------------------------------------------------------
async function untilMap(pred, n, label) {
  for (let i = 0; i < n; i++) {
    const m = await D.hud('map');
    if (pred(m)) return m;
    await S.frames(1);
  }
  throw new Error(`${label}: not within ${n} frames`);
}
async function searchLook() {
  await stage();
  await D.combat('player', { weapon: 'pistol' });
  const p0 = (await D.foot('info')).pos;
  await press('attack');
  await S.waitSim(0.3);
  let w = await W();
  let m = await MM();
  let c = await CP();
  const s = m.search;
  const look = { level: w.level, state: w.state, mapWhy: m.why, compassWhy: c.why, compassTint: c.tintColour };
  if (!s) problems.push(`no minimap circle at level ${w.level} (${JSON.stringify(look)})`);
  else {
    look.circle = { centreOffM: r2(dist2(s.centrePx, m.centre) / m.pxPerM), worldOffM: r2(dist2(s.world, [p0[0], p0[2]])), radiusM: r2(s.radiusPx / m.pxPerM), radiusPx: s.radiusPx, pxPerM: m.pxPerM, ring: s.ring };
    if (!(look.circle.centreOffM <= 5 && look.circle.worldOffM <= 5)) problems.push(`the minimap circle is not centred on the shot place: ${JSON.stringify(look.circle)} (want within 5 m)`);
    if (!(Math.abs(look.circle.radiusM - 150) <= 7.5)) problems.push(`the minimap circle's radius reads ${look.circle.radiusM} m at the scale (want 150 within 5 percent)`);
  }
  if (!c.tint) problems.push(`the compass has no police tint at level ${w.level}`);
  out.searchAtShot = look;
  S.log('search at the shot', look);
  await S.shot(`wanted_search_minimap_${tag}`);
  // the map screen: M, two wheel steps at the player, the circle round the player
  await D.fly('key', { key: 'M' });
  let mp = await untilMap((x) => x.open, 30, 'the map opens on M');
  await S.frames(4);
  mp = await D.hud('map');
  const ps = mp.markers.player.screen.map((v) => Math.round(v));
  await D.hud('map', { wheel: [ps[0], ps[1], 2] });
  mp = await untilMap((x) => x.zoomStep === 2, 30, 'map zoom step 2');
  await S.frames(4);
  mp = await D.hud('map');
  const ms = mp.markers.search;
  const mapLook = ms ? { radiusPx: r2(ms.radiusPx), offM: r2(dist2(ms.screen, mp.markers.player.screen) / (ms.radiusPx / 150)), world: ms.world } : null;
  out.searchMap = mapLook;
  if (!mapLook || !(mapLook.radiusPx > 20 && mapLook.offM <= 5)) problems.push(`the map screen circle: ${JSON.stringify(mapLook)} (want drawn, over 20 px, centred on the player within 5 m)`);
  await S.shot(`wanted_search_map_${tag}`);
  await D.fly('key', { key: 'M' });
  await untilMap((x) => !x.open, 30, 'M closes the map');
  await S.waitSim(0.3);
  // an officer 8 m behind, facing the player: a dot while he sees the player, none once he loses sight
  const op = [p0[0] - fwd[0] * 8, p0[2] - fwd[1] * 8];
  const of = (await D.combat('spawn', { kind: 'officer', place: op, headingDeg: hDeg })).ids[0];
  w = await waitFor((x) => x.seenBy.includes(of), 2, 'the officer behind sees the player');
  await S.waitSim(0.2);
  w = await W();
  m = await MM();
  const dot = { seenBy: w.seenBy, dots: m.police.map((d) => d.id) };
  if (!(m.police.length === 1 && m.police[0].id === of && w.seenBy.length === 1)) problems.push(`one seeing officer: dots ${JSON.stringify(dot)} (want one, on ${of})`);
  await S.shot(`wanted_seen_dot_${tag}`);
  D.input('sprint', true);
  D.input('move_forward', 1);
  const t0 = now();
  const track = { samples: 0, mismatch: 0, seenSamples: 0, lostAt: null, edge: null };
  let lostFor = 0;
  for (;;) {
    await S.waitSim(1 / 30);
    w = await W();
    m = await MM();
    track.samples++;
    const seen = w.seenBy.slice().sort().join(',');
    const drawn = m.police.map((d) => d.id).sort().join(',');
    if (w.seenBy.length) track.seenSamples++;
    if (seen !== drawn) track.mismatch++;
    const u = w.units.find((x) => x.id === of);
    if (u && !u.sees && track.lostAt === null) track.lostAt = { t: r2(now() - t0), d: u.d, dots: m.police.length, level: w.level };
    lostFor = u && !u.sees ? lostFor + 1 : 0;
    const me = (await D.foot('info')).pos;
    const fromCentre = m.search ? dist2(m.search.world, [me[0], me[2]]) : 0;
    if (lostFor > 10 && fromCentre >= 112) { track.edge = { fromCentreM: r2(fromCentre), level: w.level, state: w.state }; break; }
    if (now() - t0 > 40) { problems.push(`the officer run: not lost and 112 m out after 40 s (${JSON.stringify(short(w))})`); break; }
  }
  D.input('move_forward', 0);
  D.input('sprint', false);
  await S.waitSim(0.4);
  m = await MM();
  w = await W();
  track.after = { level: w.level, state: w.state, seenBy: w.seenBy, dots: m.police.length, units: w.units.length };
  if (m.search) {
    const me = (await D.foot('info')).pos;
    track.after.circle = { radiusPx: m.search.radiusPx, ringFromArrowPx: r2(m.search.radiusPx - dist2(m.search.centrePx, m.centre)),
      projOffM: r2(Math.abs(dist2(m.search.centrePx, m.centre) / m.pxPerM - dist2(m.search.world, [me[0], me[2]]))) };
    if (!(track.after.circle.projOffM <= 5)) problems.push(`the circle's map place is ${track.after.circle.projOffM} m off its world place (want within 5)`);
  }
  out.officerDot = { officer: of, dot, track };
  S.log('officer dot', out.officerDot);
  if (!track.lostAt) problems.push('the officer never lost sight of the player');
  if (track.mismatch > 2) problems.push(`the dots differ from the seeing units on ${track.mismatch} of ${track.samples} samples (want at most 2: a frame behind)`);
  if (!(w.level >= 1 && track.after.dots === 0 && w.units.length >= 1 && !w.seenBy.length)) problems.push(`out of sight: ${JSON.stringify(track.after)} (want the level on, the unit there, no dot)`);
  // the ring on its red beat (the hard case on the red fill; reader 2026-12-12)
  for (let i = 0; i < 40; i++) {
    const mr = await MM();
    if (mr.search && mr.search.ring === 'e8333a') break;
    await S.waitSim(1 / 30);
  }
  out.edgeRing = ((await MM()).search || {}).ring;
  await S.shot(`wanted_search_edge_${tag}`);
  // the level cleared at once: circle and tint gone on the same read
  await D.wanted('reset');
  m = await MM();
  c = await CP();
  out.resetClear = { search: m.search, dots: m.police.length, tint: c.tint };
  if (m.search || m.police.length || c.tint) problems.push(`wanted('reset') left ${JSON.stringify(out.resetClear)} (want no circle, no dot, no tint at once)`);
  await D.combat('reset');
}

// ---- 4. the escape --------------------------------------------------------------------------------------------------
async function sprintOut(label, limit = 60) {
  D.input('sprint', true);
  D.input('move_forward', 1);
  const t0 = now();
  let w;
  let seenTicks = 0;
  for (;;) {
    await S.waitSim(1 / 30);
    w = await W();
    if (w.seenBy.length) seenTicks++;
    if (w.circle && w.circle.unseen > 0) break;
    if (now() - t0 > limit) { problems.push(`${label}: not out of the circle after ${limit} s (${JSON.stringify(short(w))}, at ${JSON.stringify((await D.foot('info')).pos)})`); break; }
  }
  const tExit = now() - (w.circle ? w.circle.unseen : 0);
  // a few steps more, then stand still outside
  await S.waitSim(1.0);
  D.input('move_forward', 0);
  D.input('sprint', false);
  return { tExit, runS: Number((tExit - t0).toFixed(2)), seenTicks, pos: (await D.foot('info')).pos };
}
async function untilClear(tExit, label) {
  let seen = 0;
  const hud = { samples: 0, noCircle: 0, noTint: 0 };
  for (;;) {
    const w = await W();
    if (w.seenBy.length) seen++;
    // P2-1167: the circle and the compass tint while the level is on, gone on the read the level is 0
    const m = await MM();
    const c = await CP();
    if (w.level === 0) {
      hud.atClear = { search: m.search, tint: c.tint };
      if (m.search || c.tint) problems.push(`${label}: the level cleared but ${JSON.stringify(hud.atClear)} (want no circle, no tint on that tick)`);
      return { clearS: Number((now() - tExit).toFixed(3)), seen, hud };
    }
    hud.samples++;
    if (!m.search) hud.noCircle++;
    if (!c.tint) hud.noTint++;
    if (hud.noCircle > 1 || hud.noTint > 1) { problems.push(`${label}: level ${w.level} but no circle on ${hud.noCircle} or no tint on ${hud.noTint} samples`); hud.noCircle = hud.noTint = -1e9; }
    if (now() - tExit > 30) { problems.push(`${label}: still level ${w.level} 30 s after the exit`); return { clearS: null, seen }; }
    await S.waitSim(1 / 30);
  }
}
async function escape() {
  await searchLook();
  // a: out and unseen
  await stage();
  await D.combat('player', { weapon: 'pistol' });
  const p0 = (await D.foot('info')).pos;
  await press('attack');
  await S.waitSim(0.2);
  let w = await W();
  if (!(w.level === 1 && w.state === 'SEARCHING')) problems.push(`the shot gave level ${w.level} ${w.state} (want 1 SEARCHING)`);
  const a = await sprintOut('escape a');
  const ca = await untilClear(a.tExit, 'escape a');
  a.clear = ca;
  a.fromShotM = Number(Math.hypot(a.pos[0] - p0[0], a.pos[2] - p0[2]).toFixed(1));
  out.escapeA = a;
  S.log('escape a', a);
  if (!(ca.clearS !== null && ca.clearS >= 14.5 && ca.clearS <= 16)) problems.push(`escape a: cleared ${ca.clearS} s after the exit (want 14.5 to 16)`);
  if (a.seenTicks || ca.seen) problems.push(`escape a: seen on ${a.seenTicks + ca.seen} samples (want 0)`);
  await S.shot('wanted_escape_clear');

  // b: a sighting at second 10 outside restarts the count
  await stage();
  await D.combat('player', { weapon: 'pistol' });
  await press('attack');
  await S.waitSim(0.2);
  const b = await sprintOut('escape b');
  w = await waitFor((x) => x.circle && x.circle.unseen >= 10, 20, 'ten seconds unseen outside');
  const atTen = { t: Number((now() - b.tExit).toFixed(2)), unseen: w.circle.unseen, level: w.level };
  const of = await D.combat('spawn', { kind: 'officer', distM: 6 });
  w = await waitFor((x) => x.state === 'SEEN', 1.0, 'the officer sees the player');
  const sight = { t: Number((now() - b.tExit).toFixed(2)), state: w.state, unseen: w.circle.unseen, level: w.level, units: short(w).units };
  await S.shot(`wanted_seen_escape_${tag}`);
  await S.waitSim(0.5);
  await D.combat('despawn', {});
  w = await waitFor((x) => x.state === 'SEARCHING', 2, 'searching again');
  await S.waitSim(Math.max(0, b.tExit + 16 - now()));
  w = await W();
  const at16 = { t: Number((now() - b.tExit).toFixed(2)), level: w.level, state: w.state, unseen: w.circle ? w.circle.unseen : null };
  // out of the new circle round the sighting
  const b2 = await sprintOut('escape b, out of the new circle');
  const cb = await untilClear(b2.tExit, 'escape b');
  out.escapeB = { first: b, atTen, officer: of.ids[0], sight, at16, second: b2, clear: cb };
  S.log('escape b', out.escapeB);
  if (!(sight.state === 'SEEN' && sight.unseen === 0)) problems.push(`the sighting at 10 s: ${JSON.stringify(sight)} (want SEEN and the count 0)`);
  if (!(at16.level === 1)) problems.push(`16 s after the first exit with a sighting at 10 s the level is ${at16.level} (want 1)`);
  if (!(cb.clearS !== null && cb.clearS >= 14.5 && cb.clearS <= 16)) problems.push(`escape b: cleared ${cb.clearS} s after the new exit (want 14.5 to 16)`);
}

try {
  if (PART === 'raise') {
    await assaultSeen();
    await raiseTable();
  } else if (PART === 'shots') {
    await assaultSeen();
  } else if (PART === 'escape') {
    await escape();
  } else if (PART === 'look') {
    await searchLook();
  } else problems.push(`unknown part ${PART}`);
} catch (e) {
  problems.push(String(e && e.message ? e.message : e));
}
const wi = await W();
out.tickUs = wi.tickUs;
S.log('result', out);
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
