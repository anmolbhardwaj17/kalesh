// P2-653: the parked e-rickshaws of the PD-01 mouth rank (harness/data/plot_edges.json chandni_red_fort_end, south of
// the Chowk's mouth) and the Lal Mandir court: the fixed view pd01_market_fp_s (the rank runs south from its camera),
// then close views of the nearest parked e-rickshaw to RANK (VERIFY.md "Severity rule": 1 to 3 m and 10 m): both
// sides, the four three-quarters about 2 m off its corners, and 10 m off its side (the whole rank), the camera 1.4 m up. The e-rickshaws come from traffic('life', {zone, kind: 'erick'}) and their yaw from the static box each parked
// vehicle carries (traffic('solid')). Read only: the sim is held, nothing is moved but the camera.
// Use: node harness/bin/shoot.mjs --query "time=15" --hud off --script harness/verify/scripts/parked_erick_rank.js
// params: {tag ('parked_erick'), dist (2.4), pick (0: the nearest to RANK; n: the n-th nearest)}.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const TAG = P.tag || 'parked_erick';
const DIST = P.dist || 2.4;
const RANK = [1322.0, -4280.0];
const VIEW = { eye: [1323.8, -4287.8], h: 1.7, target: [1316.9, -4248.4, 0.5] };

await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
await D.teleport([RANK[0], 0, RANK[1] - 14]);
await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 40, label: 'tiles attached at the rank' });
D.hud(false);
const groundY = async (x, z) => {
  const s = (await D.city('surface', { points: [[x, z]] }))[0] || {};
  return Number.isFinite(s.colliderY) ? s.colliderY : Number.isFinite(s.drawnY) ? s.drawnY : D.state().player.pos[1];
};
const life = await D.traffic('life', { zone: 'pd01', kind: 'erick' });
const list = ((life && life.list) || []).slice().sort((a, b) => Math.hypot(a[0] - RANK[0], a[1] - RANK[1]) - Math.hypot(b[0] - RANK[0], b[1] - RANK[1]));
if (!list.length) return S.failed('no parked e-rickshaw in the zone pd01');
const near = list.filter((p) => Math.hypot(p[0] - RANK[0], p[1] - RANK[1]) < 25);
S.log('parked e-rickshaws in pd01', { total: list.length, nearRank: near.length, near });
await D.hold({ at: D.clock().t });
await S.until(() => D.hold().paused, { sim: 1, label: 'hold' });
const where = {};
try {
  // the fixed view, then a lower one from the camera spot straight down the rank
  const vy = await groundY(VIEW.eye[0], VIEW.eye[1]);
  await D.setCamera({ pos: [VIEW.eye[0], vy + VIEW.h, VIEW.eye[1]], target: [VIEW.target[0], vy + VIEW.target[2], VIEW.target[1]] });
  await D.frames(8);
  await S.shot(`${TAG}_view_fp_s`);
  const e = list[Math.min(P.pick || 0, list.length - 1)];
  const ey = await groundY(e[0], e[1]);
  const solid = await D.traffic('solid', { at: [e[0], e[1]], r: 3 });
  const box = ((solid && solid.boxes) || []).filter((b) => !b.moving).sort((a, b) => Math.hypot(a.pos[0] - e[0], a.pos[2] - e[1]) - Math.hypot(b.pos[0] - e[0], b.pos[2] - e[1]))[0];
  const yaw = box ? box.yaw : 0;
  // compass yaw: 0 north (-Z), 90 east (+X)
  const hx = Math.sin((yaw * Math.PI) / 180);
  const hz = -Math.cos((yaw * Math.PI) / 180);
  const lx = hz;
  const lz = -hx;
  const mid = [e[0], ey + 0.9, e[1]];
  S.log('close', { at: e, ground: ey, yaw, half: box && box.half });
  // a rank stands nose to tail about 0.5 to 1 m apart, so the ends are shot three-quarter (a camera straight off an end
  // would stand inside the next e-rickshaw): front left, front right, rear left, rear right at about 2 m, both sides
  const VIEWS = [
    ['side_l', 0, DIST + 0.6, 1.4],
    ['side_r', 0, -(DIST + 0.6), 1.4],
    ['front34_r', 2.0, -1.9, 1.4],
    ['front34_l', 2.0, 1.9, 1.4],
    ['rear34_l', -2.0, 1.9, 1.4],
    ['rear34_r', -2.0, -1.9, 1.4],
    ['side10', 1.5, 10, 1.6],
  ];
  for (const [name, f, l, h] of VIEWS) {
    const eye = [e[0] + hx * f + lx * l, ey + h, e[1] + hz * f + lz * l];
    await D.setCamera({ pos: eye, target: mid });
    await D.frames(6);
    where[name] = eye.map((v) => +v.toFixed(2));
    await S.shot(`${TAG}_${name}`);
  }
} finally {
  await D.setCamera(null);
  await D.hold({ release: true });
}
return { ok: true, log: [JSON.stringify({ total: list.length, nearRank: near.length, where })] };
