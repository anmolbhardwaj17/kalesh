// P2-078: the current build at every pilot area, for the area layout studies (harness/design/areas/<area>_layout.md).
// Per area a top view (camera `alt` metres over the centre, looking down, north up) and two street views at eye height
// (the player waits 14 m behind the camera, out of frame). Views are world metres of the pilot frame; the lat and lon
// and what each view looks at are in the last field. Heading is a compass bearing (0 north, 90 east); -1 = top view.
// The shots are judged by eye against the layout study; the script only checks the ring is attached.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const only = P.only || (window.__areaOnly ? window.__areaOnly : null);
const VIEWS = [
  ["cp_inner_top",-341.2,-1739,-1,420,"28.6328,77.2196 CP inner circle from above"],
  ["cp_inner_st1",-253.2,-1650.3,70,1.7,"28.632,77.2205 inner circle parking band south-east, F block (fixed)"],
  ["cp_inner_st2",-341.1,-1966.2,95,1.7,"28.63485,77.2196 middle circle north between C and K blocks (fixed)"],
  ["cp_outer_top",-341.2,-1739,-1,620,"28.6328,77.2196 CP outer circle from above"],
  ["cp_outer_st1",-81.1,-1589.4,25,1.7,"28.63145,77.22226 outer circle at Barakhamba Road, north along M block"],
  ["cp_outer_st2",-356.8,-1370.7,3,1.7,"28.6295,77.21925 Janpath into CP, north to Palika and the outer circle"],
  ["cp_outer_st3",-643.5,-1955.9,123,1.7,"28.6346,77.2164 outer circle north-west, along H block"],
  ["cp_inner_st3",-502.6,-1850.3,303,1.7,"28.6339,77.218 inner circle north-west carriageway, along B block"],
  ["india_gate_top",578,466.5,-1,700,"28.6129,77.229 India Gate hexagon and Kartavya Path"],
  ["india_gate_st1",382.6,444.8,93,1.7,"28.6131,77.227 Kartavya Path walk, east to India Gate"],
  ["india_gate_st2",736.6,379,153,1.7,"28.61385,77.23095 hexagon north-east, south-west to India Gate"],
  ["red_fort_top",1702.2,-4332.4,-1,750,"28.6562,77.2405 Red Fort, moat and Lahori Gate"],
  ["red_fort_st1",1348.1,-4328.9,3,1.7,"28.656,77.2372 Lahori Gate plaza from Netaji Subhash Marg"],
  ["red_fort_st2",1308.8,-4143.5,2,1.7,"28.6545,77.2367 Netaji Subhash Marg north along the fort lawns"],
  ["chandni_main_top",675.8,-4343.5,-1,520,"28.6563,77.23 Chandni Chowk main"],
  ["chandni_main_st1",968.9,-4323.1,273,1.7,"28.656,77.233 west past Sis Ganj"],
  ["chandni_main_st2",389.6,-4370.2,93,1.7,"28.6566,77.227 east from Town Hall"],
  ["chandni_galis_top",578,-3977.7,-1,620,"28.653,77.229 galis south of Chandni Chowk"],
  ["chandni_galis_st1",953,-4171.2,207,1.7,"28.6548,77.2327 Dariba Kalan south"],
  ["chandni_galis_st2",340,-4154.9,206,1.7,"28.6545,77.2266 Nai Sarak south"],
  ["gb_road_top",-155.3,-3368.2,-1,700,"28.6475,77.2215 GB Road and Ajmeri Gate"],
  ["gb_road_st1",-93.5,-3519.7,332,1.7,"28.6488,77.222 GB Road north"],
  ["gb_road_st2",27.8,-3121.4,44,1.7,"28.6455,77.2232 toward Ajmeri Gate"],
  ["paharganj_top",-693,-2880.6,-1,460,"28.6431,77.216 Paharganj Main Bazar and the station side"],
  ["paharganj_st1",-984.3,-2704.2,93,1.7,"28.6414,77.213 Main Bazar east"],
  ["paharganj_st2",-510.1,-2847.1,82,1.7,"28.6428,77.2178 station forecourt, east"],
  ["ito_top",2191.5,-1162.8,-1,620,"28.6276,77.2455 ITO crossing"],
  ["ito_st1",1898.1,-1262.5,90,1.7,"28.6285,77.2425 Vikas Marg east to the crossing"],
  ["ito_st2",1774.3,-1431.4,174,1.7,"28.63,77.241 Bahadur Shah Zafar Marg south to ITO"],
  ["jantar_top",-683.5,-1162.7,-1,480,"28.6276,77.2161 Jantar Mantar and Sansad Marg"],
  ["jantar_st1",-644.1,-983.6,99,1.7,"28.626,77.2165 Sansad Marg north"],
  ["jantar_st2",-693.2,-1118.4,0,1.7,"28.6272,77.216 Jantar Mantar Road north"],
  ["janpath_top",-380.3,-896.7,-1,640,"28.6252,77.2192 Janpath"],
  ["janpath_st1",-373,-1094.4,4,1.7,"28.627,77.2192 Janpath market stretch north"],
  ["janpath_st2",-394.4,-653.5,3,1.7,"28.623,77.2192 lower Janpath north"],
];
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
const problems = [];
const out = {};
for (const [name, x, z, heading, h] of VIEWS) {
  if (only && !only.some((p) => name.startsWith(p))) continue;
  const rad = (heading * Math.PI) / 180;
  const fx = heading < 0 ? 0 : Math.sin(rad);
  const fz = heading < 0 ? 0 : -Math.cos(rad);
  const ok = await D.teleport([x - fx * 14, 0, z - fz * 14]);
  await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 30, label: `${name}: tiles attached` });
  const y = D.state().player.pos[1];
  if (heading < 0) await D.setCamera({ pos: [x, y + h, z + h * 0.06], target: [x, y, z] });
  else await D.setCamera({ pos: [x, y + h, z], target: [x + fx * 40, y + 2.2, z + fz * 40] });
  await S.waitSim(heading < 0 ? 3 : 2);
  out[name] = { teleport: ok, y: Math.round(y * 10) / 10, player: D.state().player.pos.map((v) => Math.round(v)) };
  await S.shot(name);
}
await D.setCamera(null);
const info = await D.stream('info');
if (info.errors && info.errors.length) problems.push(`tile errors: ${info.errors.join('; ')}`);
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
