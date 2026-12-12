// P2-1165 (gameplay lane, M03 and M04 block): the no-combat zones in play (GAME.md respect rule, quiet ground) at
// Gurdwara Sis Ganj Sahib on Chandni Chowk, beside the M04 lane at Dariba Kalan. Real inputs only: the player is staged
// on foot (foot('stage')), presses attack and walks with move_forward through the InputMap; combat('zone') reads.
//   1. Inside the zone (2 m in from its north edge, the walking street side) with a training dummy in front: an attack
//      press starts no attack (no combat:move for the player, no hit) and the caption row shows 'Not here' once (a
//      second press in the same entry shows nothing more), the weapon card shows the fists lowered. The player walks out
//      with move_forward until it stands outside the zone, one step more; a dummy in front: an attack lands.
//   2. A thug spawned inside the zone (the player inside too) starts 0 attacks over 20 s of sim; a thug spawned outside
//      (the player outside) starts an attack within 5 s.
//   3. R-244: combat('zonelanes') of the Raj Ghat zone lists 0 Ring Road lane pieces inside it (the Ring Road's ids from
//      harness/data/fixtures/ring_road_raj_ghat_q1210083.json, the scenario's data).
// Shots: no_combat_zone_inside (the refused press, the caption and the lowered card), no_combat_zone_outside (the hit
// lands), no_combat_zone_thug (the thug following inside, from 10 m).
const S = window.__sim;
const D = S.D;
await S.until(() => D.state().world && D.state().world.ready, { sim: 60, label: 'the city ring is attached' });
await S.waitSim(1.0);
const problems = [];
const out = {};
const ZID = 'gurdwara_sis_ganj_sahib_q5620491';
const now = () => D.clock().t;

let z = await D.combat('zone', { id: ZID });
// the north edge: the walking street in front of the gurdwara
z = await D.combat('zone', { id: ZID, from: [z.centre[0], z.centre[1] - 60] });
out.edge = z.edge;
S.log('zone', { centre: z.centre, edge: z.edge, outline: z.outline });
const e = z.edge;
const into = (e.normalDeg + 180) % 360;
const nx = Math.sin((e.normalDeg * Math.PI) / 180);
const nz = -Math.cos((e.normalDeg * Math.PI) / 180);

async function press(action, s = 0.1) {
  D.input(action, true);
  await S.waitSim(s);
  D.input(action, false);
  await S.waitSim(0.1);
}
async function playerHits() {
  const st = await D.combat('state');
  return st.hits.filter((h) => h.by === 'player');
}

// ---- 1. the player's attack ---------------------------------------------------------------------------------------
await D.combat('reset');
await D.foot('stage', { x: e.inside[0], z: e.inside[1], h: e.normalDeg });
await S.waitSim(0.6);
let zr = await D.combat('zone', { id: ZID, mark: true });
out.insideStage = { pos: (await D.foot('info')).pos, player: zr.player };
S.log('staged inside', out.insideStage);
if (zr.player.zone !== ZID) problems.push(`staged 2 m inside, the player's zone is "${zr.player.zone}" (want ${ZID})`);
await D.combat('spawn', { kind: 'dummy', distM: 1.6 });
await S.waitSim(0.3);
const seqBefore = zr.lines.seq;
const hitsBefore = (await playerHits()).length;
await press('attack');
await S.waitSim(0.3);
zr = await D.combat('zone', { id: ZID });
const capLine = zr.lines;
const wIn = await D.hud('weapon');
out.inside = { counts: zr.counts.player || { moves: 0, refused: 0 }, player: zr.player, line: capLine, weapon: { id: wIn.id, lowered: wIn.lowered, visible: wIn.visible, iconDeg: wIn.iconDeg, iconAlpha: wIn.iconAlpha } };
await S.shot('no_combat_zone_inside');
await press('attack');
await S.waitSim(1.0);
zr = await D.combat('zone', { id: ZID });
out.inside.after2 = { counts: zr.counts.player || { moves: 0, refused: 0 }, shown: zr.player.shown, entries: zr.player.entries };
out.inside.hits = (await playerHits()).length - hitsBefore;
S.log('inside', out.inside);
if (out.inside.after2.counts.moves !== 0) problems.push(`inside the zone the player started ${out.inside.after2.counts.moves} attack moves (want 0)`);
if (out.inside.hits !== 0) problems.push(`inside the zone ${out.inside.hits} player contacts were recorded (want 0)`);
if (!(capLine.text === 'Not here' && capLine.seq > seqBefore)) problems.push(`the caption row after the refused press: ${JSON.stringify(capLine)} (want 'Not here')`);
if (zr.player.shown !== 1) problems.push(`'Not here' showed ${zr.player.shown} times for two presses in one entry (want 1)`);
if (!(out.inside.weapon.lowered && out.inside.weapon.id === 'fists')) problems.push(`the weapon card inside: ${JSON.stringify(out.inside.weapon)} (want fists lowered)`);
await D.combat('despawn', {});
await S.waitSim(0.3);

// walk out with the keys: until the player is out of the zone, then one step more
D.input('move_forward', 1);
const tw = now();
for (;;) {
  await S.waitSim(1 / 30);
  zr = await D.combat('zone', { id: ZID });
  if (zr.player.zone === '' || now() - tw > 8) break;
}
await S.waitSim(0.45);
D.input('move_forward', 0);
await S.waitSim(1.0);
zr = await D.combat('zone', { id: ZID, mark: true });
const posOut = (await D.foot('info')).pos;
const pastEdge = (posOut[0] - e.point[0]) * nx + (posOut[2] - e.point[1]) * nz;
out.outsideWalk = { seconds: Number((now() - tw).toFixed(2)), pos: posOut, pastEdgeM: Number(pastEdge.toFixed(2)), player: zr.player };
S.log('walked out', out.outsideWalk);
if (zr.player.zone !== '') problems.push(`after the walk the player still stands in "${zr.player.zone}"`);
const wOut = await D.hud('weapon');
out.outsideWalk.weaponLowered = wOut.lowered;
if (wOut.lowered) problems.push('outside the zone the weapon card still shows the weapon lowered');
await D.combat('spawn', { kind: 'dummy', distM: 1.6 });
await S.waitSim(0.3);
const hb = (await playerHits()).length;
await press('attack');
await S.waitSim(0.5);
const hitsOut = (await playerHits()).slice(hb);
await S.shot('no_combat_zone_outside');
zr = await D.combat('zone', { id: ZID });
out.outside = { counts: zr.counts.player || { moves: 0, refused: 0 }, hits: hitsOut.map((h) => ({ target: h.target, landed: h.landed, reason: h.reason, damage: h.damage })) };
S.log('outside', out.outside);
if (!hitsOut.some((h) => h.landed)) problems.push(`one step outside the attack did not land: ${JSON.stringify(out.outside)}`);
await D.combat('despawn', {});

// ---- 2. thugs ------------------------------------------------------------------------------------------------------
async function thug(inside) {
  await D.combat('reset');
  const p = inside ? e.inside : [e.point[0] + nx * 8, e.point[1] + nz * 8];
  await D.foot('stage', { x: p[0], z: p[1], h: inside ? e.normalDeg : into });
  await S.waitSim(0.5);
  // inside: the thug 2.5 m deeper in, under the gurdwara's arch behind the player; outside: 3 m to its side
  const tx = inside ? p[0] - nx * 2.5 : p[0] + nz * 3;
  const tz = inside ? p[1] - nz * 2.5 : p[1] - nx * 3;
  await D.combat('watch', { on: true, reset: true });
  const sp = await D.combat('spawn', { kind: 'thug', n: 1, place: [tx, tz], seed: 7 });
  const id = sp.ids[0];
  let r = await D.combat('zone', { id: ZID, mark: true });
  const t0 = now();
  const span = inside ? 20 : 5;
  let first = -1;
  let shot = false;
  for (;;) {
    await S.waitSim(0.25);
    r = await D.combat('zone', { id: ZID });
    const c = r.counts[id] || { moves: 0, refused: 0 };
    if (c.moves > 0 && first < 0) first = now() - t0;
    if (inside && !shot && now() - t0 >= 6) {
      const f = await D.combat('fighters');
      const fp = f.fighters[id].pos;
      S.log('thug shot', { thug: [fp[0], fp[2]], player: f.player.pos, state: f.fighters[id].state });
      const y = (await D.foot('info')).pos[1];
      const cx = (fp[0] + f.player.pos[0]) / 2;
      const cz = (fp[2] + f.player.pos[1]) / 2;
      await D.hold({ at: now() + 1 / 60 });
      await S.until(() => D.hold().paused, { sim: 3, label: 'hold' });
      D.setCamera({ pos: [cx + nx * 10, y + 3, cz + nz * 10], target: [cx, y + 1, cz] });
      await S.frames(3);
      await S.shot('no_combat_zone_thug');
      D.setCamera(null);
      await S.frames(1);
      await D.hold({ release: true });
      await S.until(() => !D.hold().paused, { sim: 2, label: 'release' });
      shot = true;
    }
    if (now() - t0 >= span || (!inside && first >= 0)) break;
  }
  const f = await D.combat('fighters');
  const res = { inside, id, spawnZone: sp.zone, counts: r.counts[id] || { moves: 0, refused: 0 }, firstAttackS: first >= 0 ? Number(first.toFixed(2)) : null, seconds: Number((now() - t0).toFixed(2)), state: f.fighters[id] && f.fighters[id].state, watch: { inside: f.watch.inside, under: f.watch.under }, thugZoneEnd: f.fighters[id] && f.fighters[id].pos, player: r.player.zone, playerHealth: f.player.health, thinkUsMean: f.thinkUsMean, stepUs: f.stepUs };
  S.log(`thug ${inside ? 'inside' : 'outside'}`, res);
  return res;
}
out.thugIn = await thug(true);
if (out.thugIn.spawnZone !== ZID) problems.push(`the inside thug spawned in "${out.thugIn.spawnZone}" (want ${ZID})`);
if (out.thugIn.counts.moves !== 0 || out.thugIn.seconds < 20) problems.push(`the thug inside started ${out.thugIn.counts.moves} attacks in ${out.thugIn.seconds} s (want 0 over 20 s)`);
out.thugOut = await thug(false);
if (out.thugOut.spawnZone !== '') problems.push(`the outside thug spawned in "${out.thugOut.spawnZone}"`);
if (!(out.thugOut.firstAttackS !== null && out.thugOut.firstAttackS <= 5)) problems.push(`the thug outside attacked after ${out.thugOut.firstAttackS} s (want within 5 s)`);
await D.combat('reset');

// ---- 3. R-244 ------------------------------------------------------------------------------------------------------
// the tiles carry no road names: the Ring Road's lane and path ids come from the bake's lane model
// (tools/combat/ring_road_fixture.mjs; near Raj Ghat the bake classes Mahatma Gandhi Marg secondary)
const ring = window.__scriptData && window.__scriptData.ring;
if (!ring || !ring.lanes) problems.push('script data: harness/data/fixtures/ring_road_raj_ghat_q1210083.json is needed');
const rl = await D.combat('zonelanes', { id: 'raj_ghat_q1210083', ids: ring ? [...ring.lanes, ...ring.paths] : [] });
out.rajGhat = { tiles: rl.tiles.length, pieces: rl.pieces, inside: rl.inside.length, byCls: rl.byCls, roads: rl.roads, ringRoad: rl.ringRoad, named: rl.named, ringNearestM: rl.ringNearestM, bakeHash: rl.bakeHash, fixtureBake: ring && ring.bakeHash };
S.log('raj ghat lanes', out.rajGhat);
if (!(rl.pieces > 0)) problems.push('the Raj Ghat tiles gave no lane pieces');
if (!(rl.named > 0)) problems.push('none of the Ring Road ids is in the Raj Ghat tiles (a rebake: run tools/combat/ring_road_fixture.mjs)');
if (ring && ring.bakeHash !== rl.bakeHash) problems.push(`the Ring Road fixture is of bake ${ring.bakeHash}, the tiles of ${rl.bakeHash}`);
if (rl.ringRoad.length) problems.push(`${rl.ringRoad.length} Ring Road lane pieces inside the Raj Ghat zone: ${rl.ringRoad.slice(0, 8).join(', ')}`);

S.log('result', out);
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
