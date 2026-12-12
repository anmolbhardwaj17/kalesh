// P2-1170 (gameplay lane, M03 and M04 block): the busted and wasted outcomes outside a mission
// (game/police/wanted_wake.gd, the card game/ui/hud/wake_card.gd). Chandni Chowk east (PD-02), the north walking lane
// (footpath pd02:walk_n) 30 m in from its west end, outside every no-combat zone. Real inputs only: the player raises the
// level with a pistol shot (input('attack'), the pistol staged in hand and in the save with combat('player', {weapon,
// own})), walks up to an officer with move_forward and stops (busted), or stands while staged thugs beat him (wasted).
// Nothing writes the player's place: the game's own wake moves him. wanted('info').wake and state().progress read.
// params.part:
//   busted  the officers come; stopped beside one for 3 s: the card 'Busted' and the fade, then the player stands on
//           the nearest station pin (thana_qila_road, within 3 m of it) within 2 s of sim after the black, with 10
//           percent less money (the ledger's last entry -10 percent, reason busted), no pistol in hand or in the save,
//           level 0, and the autosave (save:written reason busted, seq up) shows both. Shots wanted_busted_card_<tag>,
//           wanted_busted_wake_<tag>.
//   wasted  three staged thugs beat the standing player to health 0: the card 'Wasted', then the nearest hospital pin
//           (jan_kalyan) within 2 s of sim after the black, 10 percent less money (reason wasted), the pistol kept, the
//           player up at full health. Shots wanted_wasted_card_<tag>, wanted_wasted_wake_<tag>.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const PART = P.part || 'busted';
await S.until(() => D.state().world && D.state().world.ready, { sim: 60, label: 'the city ring is attached' });
await S.waitSim(1.0);
const problems = [];
const out = { part: PART };
const now = () => D.clock().t;
const hour = D.state().time.hour;
const tag = hour >= 20 || hour < 5 ? 'night' : 'day';
const r2 = (v) => Number(Number(v).toFixed(2));
const WANT = { busted: 'thana_qila_road', wasted: 'jan_kalyan' };

const spot = await D.combat('where', { path: 'pd02:walk_n', s: 30 });
out.spot = spot;
if (spot.zone) problems.push(`the spot stands in the no-combat zone ${spot.zone}`);
const W = async () => (await D.wanted('info'));
const FP = () => D.wanted('police');
const me = async () => (await D.foot('info')).pos;
const prog = () => D.state().progress;

async function press(action, s = 0.1) {
  D.input(action, true);
  await S.waitSim(s);
  D.input(action, false);
  await S.waitSim(0.1);
}
async function stage() {
  await D.combat('reset');
  await D.foot('stage', { x: spot.x, z: spot.z, h: (spot.heading * 180) / Math.PI });
  await S.waitSim(0.6);
  await D.wanted('reset');
  await D.wanted('police', { on: PART === 'busted' });
  const own = await D.combat('player', { weapon: 'pistol', own: true });
  await S.waitSim(0.2);
  return own;
}
function nearest(fp, p) {
  let best = null;
  for (const [id, o] of Object.entries(fp.officers)) {
    if (!o.pos) continue;
    const d = Math.hypot(o.pos[0] - p[0], o.pos[1] - p[2]);
    if (!best || d < best.d) best = { id, d };
  }
  return best;
}

// The card in the fade, then the wake: waits on the game's own phases (sim time), shoots both beats.
async function followWake(kind) {
  const t0 = now();
  let w = await W();
  let cardShot = null;
  for (;;) {
    await S.waitSim(1 / 30);
    w = await W();
    const k = w.wake || {};
    if (!cardShot && k.phase === 'fade' && k.card && k.card.titleAlpha >= 1 && k.card.black >= 0.3) {
      cardShot = { black: k.card.black, title: k.card.title, sub: k.card.sub, t: r2(now() - t0) };
      await S.shot(`wanted_${kind}_card_${tag}`);
    }
    if (k.phase === '' && k.wokeT > 0 && k.count >= 1) break;
    if (now() - t0 > 30) { problems.push(`${kind}: no wake 30 s after the outcome (${JSON.stringify(k).slice(0, 400)})`); break; }
  }
  await S.waitSim(0.5);
  await S.shot(`wanted_${kind}_wake_${tag}`);
  return { w, cardShot };
}

async function check(kind, before, w, cardShot) {
  const k = w.wake;
  const p = await me();
  const pr = prog();
  const lead = k.lead;
  const L = pr.leads[lead];
  const offM = r2(Math.hypot(p[0] - k.wake.x, p[2] - k.wake.z));
  const hand = await D.combat('player', {});
  const fb = await D.combat('fighters');
  const saves = D.events().filter((e) => e.type === 'save:written' && e.data && e.data.reason === kind);
  const wakes = D.events().filter((e) => e.type === 'wanted:wake');
  const r = { wake: k.wake, phase: k.phase, wokeAfterS: k.wokeAfterS, startT: k.startT, blackT: k.blackT, wokeT: k.wokeT,
    offM, pos: p, lead, moneyBefore: before.money, moneyAfter: L.money, lost: k.lost, guns: k.guns, lastLedger: L.lastLedger,
    weaponsSaved: L.weapons, hand: hand.weapon, seqBefore: before.seq, seq: pr.seq, saved: k.saved, saveEvents: saves.length,
    wakeEvents: wakes.length, level: w.level, health: fb.player.health, phaseFighter: fb.player.phase, card: cardShot,
    teleport: k.teleport };
  out[kind] = r;
  S.log(kind, r);
  const want = before.money - Math.floor(before.money * 0.1);
  if (k.wake.id !== WANT[kind]) problems.push(`${kind}: woke at ${k.wake.id} (want the nearest, ${WANT[kind]})`);
  if (!(offM <= 3)) problems.push(`${kind}: the player stands ${offM} m from the pin (want within 3)`);
  if (!(k.wokeAfterS >= 0 && k.wokeAfterS <= 2)) problems.push(`${kind}: woke ${k.wokeAfterS} s of sim after the black (want 2 or less)`);
  if (L.money !== want || k.lost !== before.money - want) problems.push(`${kind}: money ${before.money} -> ${L.money}, lost ${k.lost} (want ${want})`);
  if (!L.lastLedger || L.lastLedger.why !== kind || L.lastLedger.d !== -(before.money - want)) problems.push(`${kind}: the last ledger entry is ${JSON.stringify(L.lastLedger)}`);
  if (!(saves.length >= 1 && k.saved && pr.seq > before.seq)) problems.push(`${kind}: no autosave (events ${saves.length}, saved ${k.saved}, seq ${before.seq} -> ${pr.seq})`);
  if (w.level !== 0) problems.push(`${kind}: level ${w.level} after the wake`);
  if (!cardShot || !/Busted|Wasted/.test(cardShot.title)) problems.push(`${kind}: the card did not show (${JSON.stringify(cardShot)})`);
  if (fb.player.health < 100 || !['idle', 'recovery'].includes(fb.player.phase)) problems.push(`${kind}: the player's fighter is ${fb.player.phase} at ${fb.player.health} after the wake`);
  if (!k.teleport) problems.push(`${kind}: the teleport did not answer`);
  if (kind === 'busted') {
    if (L.weapons.includes('pistol') || hand.weapon === 'pistol') problems.push(`busted: the pistol is still there (save ${JSON.stringify(L.weapons)}, hand ${hand.weapon})`);
    if (!k.guns.includes('pistol')) problems.push(`busted: the bust took ${JSON.stringify(k.guns)} (want the pistol)`);
  } else if (!L.weapons.includes('pistol')) problems.push(`wasted: the pistol was taken (${JSON.stringify(L.weapons)})`);
  // control: the player walks on the wake place
  const p0 = await me();
  D.input('move_forward', 1);
  await S.waitSim(1.0);
  D.input('move_forward', 0);
  const p1 = await me();
  r.walkedM = r2(Math.hypot(p1[0] - p0[0], p1[2] - p0[2]));
  if (!(r.walkedM > 1)) problems.push(`${kind}: the player walked ${r.walkedM} m in 1 s after the wake`);
}

async function busted() {
  const own = await stage();
  if (!own.owned || !own.owned.includes('pistol')) problems.push(`the save does not own the staged pistol (${JSON.stringify(own)})`);
  const before = { money: prog().leads[prog().lead].money, seq: prog().seq };
  await press('attack');
  await S.waitSim(0.2);
  const w0 = await W();
  if (w0.level < 1) problems.push(`the shot gave level ${w0.level}`);
  // the officers come; the player steps up to the first and stops
  const t0 = now();
  for (;;) {
    await S.waitSim(1 / 30);
    const n = nearest(await FP(), await me());
    if (n && n.d <= 9) break;
    if (now() - t0 > 70) throw new Error('no officer within 9 m after 70 s');
  }
  D.input('move_forward', 1);
  const t1 = now();
  for (;;) {
    await S.waitSim(1 / 60);
    const n = nearest(await FP(), await me());
    if (n && n.d <= 1.9) break;
    if (now() - t1 > 6) { problems.push('never within 1.9 m of an officer'); break; }
  }
  D.input('move_forward', 0);
  const t2 = now();
  for (;;) {
    await S.waitSim(1 / 60);
    const w = await W();
    if ((w.outcome && w.outcome.kind) || (w.wake && w.wake.phase)) break;
    if (now() - t2 > 15) throw new Error('no bust 15 s after stopping by the officer');
  }
  before.lead = prog().lead;
  const { w, cardShot } = await followWake('busted');
  await check('busted', before, w, cardShot);
}

async function wasted() {
  await stage();
  const before = { money: prog().leads[prog().lead].money, seq: prog().seq };
  const th = await D.combat('spawn', { kind: 'thug', n: 3, distM: 2.5, spreadDeg: 120, seed: 3 });
  out.thugs = th.ids;
  const t0 = now();
  for (;;) {
    await S.waitSim(0.1);
    const w = await W();
    if ((w.outcome && w.outcome.kind) || (w.wake && w.wake.phase)) break;
    if (now() - t0 > 90) throw new Error(`the thugs did not beat the player in 90 s (${JSON.stringify((await D.combat('fighters')).player)})`);
  }
  out.beatenS = r2(now() - t0);
  const { w, cardShot } = await followWake('wasted');
  await check('wasted', before, w, cardShot);
}

try {
  if (PART === 'busted') await busted();
  else if (PART === 'wasted') await wasted();
  else problems.push(`unknown part ${PART}`);
} catch (e) {
  problems.push(String(e && e.message ? e.message : e));
}
await D.combat('reset');
await D.wanted('reset');
await D.wanted('police', { on: true });
S.log('result', out);
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
