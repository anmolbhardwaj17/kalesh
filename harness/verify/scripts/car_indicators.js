// P2-634: the player's indicators and hazards with real inputs, in the car bay (load('carbay'), the car on its wheels as
// bichhoo_lamps.js stages it). The keys are the InputMap actions indicator_left (Q), indicator_right (E) and hazard (X)
// pressed through D.input / S.press, the way a player's keys are.
//  1. day (15:30) then night (21:00): left, right and hazards in turn. For each, the lamp state (car('lamps').indicators)
//     names the side; the sim is held on a lit frame and on a dark frame of the blink and the pair is shot from the
//     front and the rear at about 3 m (ind_<tag>_<view>_<state>_<on|off>_<light>; views bay_front, bay_rear) plus the
//     side (bay_side) lit. Needs: left lights only lamp_ind_l, right only lamp_ind_r, hazards both; a dark frame has both 0.
//  2. the blink: about 1.5 Hz (flashes counted over 6 s of sim: 7 to 11).
//  3. self cancel: left on, the wheel held hard left for 1.2 s and let go: the signal is off; right on, the wheel held
//     left and let go: still right (a turn the other way never cancels it). Then off.
//  4. 0 console errors (the harness).
// params: {car (build sheet id, default suv_bichhoo), tag (default bichhoo), night (default true)}.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const CAR = P.car || 'suv_bichhoo';
const TAG = P.tag || 'bichhoo';
await D.load('carbay');
await S.frames(3);
D.hud(false);
await D.timeOfDay({ hour: 15.5, pin: true });
const problems = [];
const sum = { car: CAR, states: {} };
const use = await D.vehicle('use', { id: CAR });
if (!use || use.ok === false) problems.push(`vehicle('use') did not take ${CAR}: ${use && use.error}`);
await D.car('block', { at: 'none' });
await S.waitSim(2.5);

const lamps = async () => D.car('lamps');
const ind = async () => (await lamps()).indicators || {};
const press = async (action) => { await S.press(action, 1, 0.1); await S.waitSim(0.05); };
const view = async (name) => {
  const r = await D.car('view', { name, body: true });
  if (r && r.error) problems.push(`${name}: ${r.error}`);
  await D.frames(3);
};
// waits for the wanted blink phase, holds the sim there, shoots, lets go
const shotAt = async (lit, name) => {
  for (let k = 0; k < 80; k++) {
    const s = await ind();
    if ((s.litL || s.litR) === lit) break;
    await S.waitSim(0.02);
  }
  await D.hold({ at: D.clock().t });
  await S.until(() => D.hold().paused, { sim: 1, label: 'hold' });
  try {
    const l = await lamps();
    await D.frames(3);
    await S.shot(name);
    return { l: l.lamp_ind_l, r: l.lamp_ind_r };
  } finally { await D.hold({ release: true }); }
};

const light = async (lt) => {
  for (const [state, keys] of [['left', ['indicator_left']], ['right', ['indicator_right']], ['hazard', ['hazard']]]) {
    for (const k of keys) await press(k);
    const s = await ind();
    const want = state === 'hazard' ? { side: 'off', hazard: true } : { side: state, hazard: false };
    if (s.side !== want.side || s.hazard !== want.hazard) problems.push(`${lt} ${state}: the state is ${JSON.stringify(s)}`);
    const row = {};
    for (const v of ['bay_front', 'bay_rear']) {
      await view(v);
      row[`${v}_on`] = await shotAt(true, `ind_${TAG}_${v}_${state}_on_${lt}`);
      row[`${v}_off`] = await shotAt(false, `ind_${TAG}_${v}_${state}_off_${lt}`);
    }
    // the far pair (P2-634 round 2): the left signal by day from 20 m ahead and 20 m behind, a little to the side
    if (state === 'left' && lt === 'day') {
      for (const [nm, eye, tg] of [['far_front', [-4, 1.6, -20], [0, 0.8, 0]], ['far_rear', [-4, 1.6, 20], [0, 0.8, 0]]]) {
        const r = await D.car('view', { name: 'bay_front', body: true, eye, target: tg, fov: 30 });
        if (r && r.error) problems.push(`${nm}: ${r.error}`);
        await D.frames(3);
        row[`${nm}_on`] = await shotAt(true, `ind_${TAG}_${nm}_${state}_on_${lt}`);
        row[`${nm}_off`] = await shotAt(false, `ind_${TAG}_${nm}_${state}_off_${lt}`);
      }
    }
    await view('bay_side');
    row.side_on = await shotAt(true, `ind_${TAG}_bay_side_${state}_on_${lt}`);
    const on = row.bay_front_on;
    const okOn = state === 'left' ? on.l === 1 && on.r === 0 : state === 'right' ? on.l === 0 && on.r === 1 : on.l === 1 && on.r === 1;
    if (!okOn) problems.push(`${lt} ${state}: the lit frame has left ${on.l} right ${on.r}`);
    if (row.bay_front_off.l || row.bay_front_off.r) problems.push(`${lt} ${state}: the dark frame is lit ${JSON.stringify(row.bay_front_off)}`);
    sum.states[`${state}_${lt}`] = row;
    // off again: the same key
    for (const k of keys) await press(k);
    const o = await ind();
    if (o.side !== 'off' || o.hazard) problems.push(`${lt} ${state}: the same key did not switch it off (${JSON.stringify(o)})`);
  }
};

await light('day');

// 2. the blink rate
await press('indicator_right');
const f0 = (await ind()).flashes;
await S.waitSim(6);
const f1 = (await ind()).flashes;
sum.flashes6s = f1 - f0;
if (!(sum.flashes6s >= 7 && sum.flashes6s <= 11)) problems.push(`${sum.flashes6s} flashes in 6 s (7 to 11: about 1.5 Hz)`);
await press('indicator_right');

// 3. self cancel
await press('indicator_left');
await S.press('steer_left', 1, 1.2);
await S.waitSim(1.2);
const c1 = await ind();
sum.cancelAfterLeftTurn = c1.side;
if (c1.side !== 'off') problems.push(`a left turn and the wheel back left the signal ${c1.side}`);
await press('indicator_right');
await S.press('steer_left', 1, 1.2);
await S.waitSim(1.2);
const c2 = await ind();
sum.rightAfterLeftTurn = c2.side;
if (c2.side !== 'right') problems.push(`a turn the other way cancelled the right signal (${c2.side})`);
await press('indicator_right');

if (P.night !== false) {
  await D.timeOfDay({ hour: 21, pin: true });
  await S.waitSim(1.0);
  await light('night');
}
S.log('indicators', sum);
return problems.length ? S.failed(problems.join('; '), sum) : S.ok(sum);
