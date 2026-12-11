// P2-1162 (gameplay lane, M03 and M04 block): the player's melee in play on real inputs, course scene. The player is
// staged on foot and a training dummy stands in front (combat('spawn'), a lead body as a stand-in); every move after
// that is a key: input('attack') (left mouse), input('block') (hold Q), input('dodge') (V), input('interact') (E). Keys
// go down and up at exact sim times: the sim is held at the tick (hold({at})), the key changes, the sim runs on.
// params.part:
//   combo    three presses land 10, 10 and 20 on the dummy's 100 and the hook knocks it down; each hit lands within
//            2 ticks of its move's contact tick (combat('state').hits prints hitTick, contactTick and the action slot's
//            animTick); the windup lunge closes the 2.4 m gap to about 1.25 m (combat.json player.standM) (at most 1.2 m). Shots melee_combo_<n>.
//   block    the dummy's scripted swing (combat('swing')): no input takes 10, a held block 3 (30 percent), a dodge
//            0.2 s before the contact 0, a dodge pressed just before the swing starts (over 0.25 s before its
//            contact) 10. Shots melee_block_<n>.
//   takedown E before any hit does nothing; two hits within 1.5 s open the stagger and the HUD shows the Takedown prompt
//            (hud('info').elements.prompt); E after the stagger ran out does nothing; two more hits and E inside the
//            stagger play the lead's takedown and knock the dummy out. Shots melee_takedown_<n>.
// No position writes: foot('stage') and combat('spawn') only stage the start.
const S = window.__sim;
const D = S.D || window.__game.debug;
const P = window.__scriptParams || {};
const PART = P.part || 'combo';
const problems = [];
const out = { part: PART };
await D.load('course');
await S.frames(3);
await S.waitSim(0.4);
await D.foot('stage', { x: -290, z: 40, h: 0 });
await S.waitSim(0.6);
await D.combat('player', { shake: true });

async function holdAt(t) {
  await D.hold({ at: t });
  await S.until(() => D.hold().paused, { sim: 3, label: 'hold' });
}
async function release() {
  await D.hold({ release: true });
  await S.until(() => !D.hold().paused, { sim: 2, label: 'release' });
}
const now = () => D.clock().t;
// a key down at sim time t (read on the next tick) and up 3 ticks later
async function tap(action, t) {
  await holdAt(t);
  D.input(action, true);
  await release();
  await holdAt(t + 3 / 60);
  D.input(action, false);
  await release();
}
const state = () => D.combat('state');
async function waitFor(pred, label, simS = 4) {
  const t0 = now();
  for (;;) {
    const s = await state();
    if (pred(s)) return s;
    if (now() - t0 > simS) throw new Error(`${PART}: ${label} never came (${JSON.stringify(s.dummies)} hits ${JSON.stringify(s.hits.map((h) => [h.by, h.move, h.landed, h.reason, h.damage, h.hitTick, h.tick]))} player ${JSON.stringify(s.player.state)})`);
    await S.waitSim(0.02);
  }
}
const landed = (s, by) => s.hits.filter((h) => h.by === by && h.landed);
// a side view of the pair for the reader (the debug camera 4 m to the player's left), then the play camera back
async function side(name) {
  const s = await state();
  const p = s.player.pos;
  const h = s.player.heading;
  const f = [Math.sin(h), -Math.cos(h)];
  const r = [Math.cos(h), Math.sin(h)];
  const y = (await D.foot('info')).pos[1];
  const mid = [p[0] + f[0] * 0.5, p[1] + f[1] * 0.5];
  D.setCamera({ pos: [mid[0] - r[0] * 4.0, y + 1.3, mid[1] - r[1] * 4.0], target: [mid[0], y + 0.95, mid[1]] });
  await S.frames(3);
  await S.shot(name);
  D.setCamera(null);
  await S.frames(1);
}

if (PART === 'combo') {
  await D.combat('spawn', { kind: 'dummy', distM: 2.4 });
  const p0 = (await state()).player.pos;
  const t0 = now() + 0.1;
  // a player's rhythm: each next press goes down just after the move before has landed (the jab starts on the tick
  // after t0 and lands on its tick 16, the cross starts at the jab's tick 18 and lands on its tick 22, so the presses
  // fall in the move before's active window or recovery and chain; a hold that comes a few ticks late still chains)
  await tap('attack', t0);
  await holdAt(t0 + 0.2);
  await S.frames(2);
  await S.shot('melee_combo_0');
  await release();
  // the jab's contact, seen from the side; the second press goes down there
  await holdAt(t0 + 17 / 60);
  await side('melee_combo_side_jab');
  await tap('attack', t0 + 17 / 60);
  await tap('attack', t0 + 42 / 60);
  await holdAt(t0 + 64 / 60);
  await side('melee_combo_side_hook');
  await release();
  const s = await waitFor((x) => landed(x, 'player').length >= 3, 'the third hit');
  await S.shot('melee_combo_1');
  const hits = landed(s, 'player');
  out.hits = hits.map((h) => ({ move: h.move, damage: h.damage, hitTick: h.hitTick, contactTick: h.contactTick, animTick: h.animTick, health: h.health }));
  S.log('hits', out.hits);
  const dmg = hits.map((h) => h.damage);
  if (JSON.stringify(dmg) !== JSON.stringify([10, 10, 20])) problems.push(`damage ${JSON.stringify(dmg)}, want [10, 10, 20]`);
  for (const h of hits) if (Math.abs(h.hitTick - h.contactTick) > 2) problems.push(`${h.move} hit at tick ${h.hitTick}, contact ${h.contactTick}`);
  const d = s.dummies.dummy;
  out.dummy = { health: d.health, phase: d.phase, anim: d.anim.move };
  if (d.health !== 60) problems.push(`the dummy has ${d.health}, want 60`);
  if (d.phase !== 'down') problems.push(`the dummy is ${d.phase} after the hook, want down`);
  const p1 = s.player.pos;
  out.lungeM = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
  out.gapM = Math.hypot(p1[0] - d.pos[0], p1[1] - d.pos[1]);
  if (out.lungeM > 1.25) problems.push(`the lunge moved ${out.lungeM.toFixed(2)} m (at most 1.2)`);
  if (out.gapM > 1.45) problems.push(`the lunge left ${out.gapM.toFixed(2)} m to the dummy`);
  await S.waitSim(0.5);
  await S.shot('melee_combo_2');
  out.stepUs = (await state()).stepUs;
} else if (PART === 'block') {
  await D.combat('spawn', { kind: 'dummy', distM: 1.3 });
  const taken = [];
  // one swing; `setup(contactT)` puts the keys down at the right time; answers the damage it did
  async function swing(label, setup, pre) {
    const s0 = await waitFor((x) => x.dummies.dummy.phase === 'idle' && x.player.phase === 'idle', 'the dummy at rest');
    const h0 = s0.player.health;
    const n0 = landed(s0, 'dummy').length + s0.hits.filter((h) => h.by === 'dummy' && h.reason === 'dodged').length;
    if (pre) await pre();
    const sw = await D.combat('swing');
    if (setup) await setup(sw.contactT);
    const s1 = await waitFor((x) => x.hits.filter((h) => h.by === 'dummy' && (h.landed || h.reason === 'dodged')).length > n0, `the ${label} swing`);
    const hit = s1.hits.filter((h) => h.by === 'dummy').slice(-1)[0];
    const dmg = Math.round((h0 - s1.player.health) * 100) / 100;
    const rec = { label, damage: dmg, reason: hit.reason, blocked: hit.blocked, hitTick: hit.hitTick, contactTick: hit.contactTick, dodgeLeadTicks: label.startsWith('dodge') ? (sw.pressTick + sw.contactTick - s1.player.dodgeTick) : null };
    taken.push(rec);
    S.log(label, rec);
    return rec;
  }
  const full = await swing('no input');
  await S.shot('melee_block_0');
  const blocked = await swing('block', async (ct) => {
    await holdAt(ct - 0.15);
    D.input('block', true);
    await release();
    await holdAt(ct - 2 / 60);
    await S.frames(2);
    await S.shot('melee_block_1');
    await release();
  });
  D.input('block', false);
  const dodged = await swing('dodge 0.2 s early', async (ct) => {
    await tap('dodge', ct - 0.2);
    await holdAt(ct - 1 / 60);
    await S.frames(2);
    await S.shot('melee_block_2');
    await release();
  });
  const early = await swing('dodge too early', null, async () => { await tap('dodge', now() + 0.02); });
  if (full.damage !== 10) problems.push(`no input took ${full.damage}, want 10`);
  if (blocked.damage !== 3 || !blocked.blocked) problems.push(`a held block took ${blocked.damage}, want 3 (blocked ${blocked.blocked})`);
  if (dodged.damage !== 0 || dodged.reason !== 'dodged') problems.push(`a dodge 0.2 s early took ${dodged.damage} (${dodged.reason}), want 0`);
  if (!(dodged.dodgeLeadTicks > 0 && dodged.dodgeLeadTicks <= 15)) problems.push(`the dodge led the contact by ${dodged.dodgeLeadTicks} ticks`);
  if (!(early.dodgeLeadTicks > 15) || early.damage !== 10) problems.push(`a dodge ${early.dodgeLeadTicks} ticks early took ${early.damage}, want 10`);
  out.taken = taken;
  out.hud = (await D.hud('info')).elements.health;
} else {
  await D.combat('spawn', { kind: 'dummy', distM: 1.3 });
  const td = async (label) => {
    await tap('interact', now() + 0.05);
    await S.waitSim(0.1);
    const s = await state();
    S.log(label, s.player.takedown);
    return s;
  };
  const twoHits = async () => {
    const n0 = landed(await state(), 'player').length;
    const t0 = now() + 0.05;
    await tap('attack', t0);
    await tap('attack', t0 + 0.25);
    return waitFor((x) => x.dummies.dummy.phase === 'stagger' && landed(x, 'player').length >= n0 + 2, 'the stagger');
  };
  const before = await td('E before any hit');
  if (before.player.takedown.result === 'done' || before.dummies.dummy.knocked_out || before.dummies.dummy.health !== 100) problems.push(`E before any hit did something (${JSON.stringify(before.player.takedown)})`);
  let s = await twoHits();
  await S.waitSim(0.1);
  const pr = (await D.hud('info')).elements.prompt;
  out.prompt = { visible: pr.visible, text: pr.text };
  S.log('prompt in the stagger', out.prompt);
  if (!pr.visible || !/takedown/i.test(pr.text || '')) problems.push(`no Takedown prompt in the stagger (${JSON.stringify(out.prompt)})`);
  await S.shot('melee_takedown_0');
  await waitFor((x) => x.dummies.dummy.phase === 'idle', 'the stagger to end');
  const late = await td('E after the stagger');
  if (late.player.takedown.result === 'done' || late.dummies.dummy.knocked_out) problems.push(`E after the stagger did something (${JSON.stringify(late.player.takedown)})`);
  const prLate = (await D.hud('info')).elements.prompt;
  if (prLate.visible && /takedown/i.test(prLate.text || '')) problems.push('the Takedown prompt stayed after the stagger');
  await S.waitSim(1.6);
  s = await twoHits();
  const t1 = now();
  await tap('interact', t1 + 0.05);
  s = await waitFor((x) => x.player.takedown.started !== undefined && x.player.takedown.result === 'done' && x.player.takedown.tick > 0 && x.player.anim.move && x.player.anim.move.startsWith('takedown_'), 'the takedown move', 3);
  out.takedown = s.player.takedown;
  out.playerMove = s.player.anim.move;
  S.log('takedown', { takedown: s.player.takedown, playerMove: s.player.anim.move, dummyMove: s.dummies.dummy.anim.move, inStaggerS: (s.player.takedown.t - t1).toFixed(3) });
  if (!s.dummies.dummy.knocked_out) problems.push('E in the stagger did not knock the dummy out');
  if (!s.player.takedown.started) problems.push(`the takedown pair did not start (gap ${s.player.takedown.gap})`);
  await S.waitSim(0.3);
  await S.shot('melee_takedown_1');
  await side('melee_takedown_side');
  await S.waitSim(1.0);
  await S.shot('melee_takedown_2');
  out.dummy = (await state()).dummies.dummy;
}
S.log('result', out);
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
