// P2-162: sheets of the crowd stand-ins on flat ground (the scaffold scene), for the look check and the reality
// scores. Shots: people_sheet_looks (12 looks at 3 m, front), people_sheet_back (the same from behind),
// people_sheet_walks, people_sheet_stands, people_sheet_sits (every clip on a man and a woman), people_sheet_close
// (two people at 1.6 m). Use: node harness/bin/shoot.mjs --args "--scene=scaffold" --query "time=15" --hud off
//   --script harness/verify/scripts/people_sheet.js
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const st = D.state();
const base = st.player.pos;
const X = base[0] + 30;
const Y = base[1];
const Z = base[2] + 30;
const out = {};
async function sheet(name, opts, cam) {
  const r = await D.people('sheet', { at: [X, Y, Z], heading: 180, ...opts });
  if (r.error) throw new Error(`sheet ${name}: ${r.error}`);
  await D.setCamera({ pos: [X + cam[0], Y + cam[1], Z + cam[2]], target: [X + cam[3], Y + cam[4], Z + cam[5]], fov: cam[6] || 40 });
  await S.waitSim(P.wait || 1.2);
  await S.shot(name);
  out[name] = { people: r.people.length, looks: [...new Set(r.people.map((p) => p.look))], info: r.info };
  return r;
}
// P2-735: Mixamo clips only (owner 2026-11-29): walk_a (loco) and sit_b (UAL) are gone
const walks = ['walk_b', 'walk_c', 'walk_d', 'walk_f', 'walk_text', 'walk_b'];
const stands = ['idle_a', 'idle_b', 'idle_c', 'idle_d', 'idle_e', 'bored', 'talk_a', 'talk_b', 'phone', 'text', 'wave', 'lean_wall'];
const sits = ['sit_a', 'sit_talk', 'sit_a'];
const only = P.only || null;
const want = (n) => !only || only.includes(n);
if (want('looks')) await sheet('people_sheet_looks', { n: 12, cols: 12, spacing: 0.85, clips: ['idle_a', 'idle_b', 'idle_c', 'look'], seed: P.seed || 11 }, [4.7, 1.25, 6.4, 4.7, 0.95, 0, 46]);
if (want('back')) await sheet('people_sheet_back', { n: 12, cols: 12, spacing: 0.85, clips: ['idle_a', 'idle_b', 'idle_c', 'look'], seed: P.seed || 11 }, [4.7, 1.25, -6.4, 4.7, 0.95, 0, 46]);
if (want('looks2')) await sheet('people_sheet_looks2', { n: 12, cols: 12, spacing: 0.85, clips: ['idle_b', 'talk_a', 'think'], seed: 29 }, [4.7, 1.25, 6.4, 4.7, 0.95, 0, 46]);
if (want('walks')) await sheet('people_sheet_walks', { n: 12, cols: 12, spacing: 0.9, clips: walks.flatMap((c) => [c, c]), seed: 5 }, [4.95, 1.3, 6.6, 4.95, 0.95, 0, 46]);
if (want('stands')) await sheet('people_sheet_stands', { n: 12, cols: 12, spacing: 0.95, clips: stands, seed: 3 }, [5.2, 1.3, 6.9, 5.2, 0.95, 0, 46]);
if (want('sits')) await sheet('people_sheet_sits', { n: 6, cols: 6, spacing: 1.0, clips: sits.flatMap((c) => [c, c]), seed: 9, seated: false }, [3.5, 1.0, 5.4, 3.5, 0.6, 0, 46]);
if (want('close')) await sheet('people_sheet_close', { n: 4, cols: 4, spacing: 0.8, clips: ['idle_a', 'talk_a', 'idle_b', 'text'], seed: P.seed || 21 }, [1.2, 1.5, 2.9, 1.2, 1.0, 0, 50]);
if (want('side')) await sheet('people_sheet_walk_side', { n: 4, cols: 4, spacing: 1.4, clips: ['walk_d', 'walk_b', 'walk_f', 'walk_c'], seed: 5, heading: 90 }, [2.1, 1.2, 4.6, 2.1, 0.95, 0, 46]);
if (!P.keep) await D.people('sheet', { clear: true });
await D.setCamera(null);
return S.ok(out);
