// Stage 1 drawings: the overview map and its layers.
// Run: node harness/design/map/tools/make_stage1.mjs [version tag, e.g. v3]
import * as L from './layers.mjs';
import { save, INSP, REAL, wrap } from './svg.mjs';
import { BLOCKS as PBLOCKS } from './design_play.mjs';
import { A, pos, vpos, BLOCKS as WBLOCKS, placeByRule } from './world.mjs';
import { METRO } from './design_geo.mjs';

const ver = process.argv[2] || 'v1';
const VIEW = [-9.4, -7.8, 5.2, 7.2];
const S = 100;
const PAD = { l: 20, t: 78, r: 20, b: 24 };

const LM_OFF = {
  'Lotus Temple (skyline)': [9, 4], 'Chhatarpur temple spires (skyline)': [9, 4], 'Vasant Kunj mall lights (skyline)': [0, 16, 'middle'], 'Purani Rangshala': [-9, 4, 'end'], 'Bhuli Bhatiyari ka Mahal': [-9, -6, 'end'],
  'India Gate': [9, 14], 'Rashtrapati Bhavan': [-8, -8, 'end'], 'Red Fort': [10, -4], 'Jama Masjid': [-8, 14, 'end'], 'CP Central Park flag': [-9, -8, 'end'],
  'Jantar Mantar': [-8, 12, 'end'], 'Agrasen ki Baoli': [6, 14], 'Vikas Minar': [8, -5], 'Khooni Darwaza': [-7, -5, 'end'], 'Feroz Shah Kotla ruins': [8, 12], 'Raj Ghat': [9, 4],
  'Purana Qila': [9, 4], 'Fatehpuri Masjid': [-8, -9, 'end'], 'Kashmere Gate': [-8, 4, 'end'], 'Old Delhi station': [-8, 12, 'end'], 'New Delhi station': [-8, 12, 'end'],
  'Civic Centre tower': [7, 13], 'Barakhamba towers': [7, -6], 'Safdarjung\'s Tomb': [-8, -6, 'end'], 'Lodhi tombs': [8, 4], 'Humayun\'s Tomb': [9, -6], 'Nizamuddin Dargah': [-4, 15, 'end'],
  'AIIMS': [9, 12], 'Hauz Khas madrasa and lake': [-9, -5, 'end'], 'Qutub Minar': [10, 4], 'Lal Kot walls': [-8, -6, 'end'], 'Malcha Mahal': [-9, 4, 'end'], 'Hanuman statue': [-9, -4, 'end'],
  'Dhaula Kuan': [-9, -6, 'end'], 'Shiv Murti': [9, 4], 'Terminal 3 and the control tower': [-10, -10, 'end'], 'Cyber City towers': [-10, -8, 'end'], 'Loha Pul': [8, -7],
  'Akshardham (skyline)': [9, 4], 'Signature Bridge (skyline)': [9, 4], 'Ghazipur landfill (skyline)': [-4, -9, 'middle'],
};
const ROADNAMES = [
  ['Ring Road', 2.13, 4.05, 80], ['Ring Road south arc', -3.3, -2.5, 35], ['NH-48', -5.02, -2.95, -70], ['Airport road', -6.55, -3.55, 0], ['MG Road', -4.75, -6.5, 8],
  ['Aurobindo Marg', -1.34, -4.45, 88], ['Barapullah', 0.9, -3.12, 6], ['Sardar Patel Marg', -4.2, -1.22, -40], ['Vikas Marg', 3.05, 1.6, 0], ['Kartavya Path', -1.2, 0.22, 3],
  ['Lodhi Road', 0.15, -2.45, 3], ['Upper Ridge Road', -3.5, 1.72, -58], ['Mathura Road', 1.38, -1.45, 76], ['Pushta Road', 3.68, 3.4, 88], ['Akbar Road', -1.5, -0.75, 29], ['Mother Teresa Crescent', -3.55, 0.75, -80],
];

// Place labels on the overview: [name, x, y, inspired?, dx, dy, anchor]
const PLACES = [
  ['ISBT', 0.0, 6.12, 0, 30, 4], ['Kashti Ghat', 1.0, 5.62, 1, 30, 22], ['Meethi Baoli', -0.75, 4.9, 1, -34, 24, 'end'], ['GB Road', -0.75, 4.05, 0, -32, 4, 'end'],
  ['Musafir Bazaar', -1.4, 3.12, 1, -42, 16, 'end'], ['Patal Bazaar', -1.0, 1.86, 1, -30, 12, 'end'], ['Nawab Market', -0.25, -1.38, 1, 30, 4], ['Laxmi Nagar', 3.6, 1.2, 0, 0, 14, 'middle'],
  ['Bela basti', 3.25, 2.5, 1, 30, -6], ['Nalini Nagar Market', -2.5, -3.12, 1, -30, -8, 'end'], ['Fauji Market', -1.5, -3.38, 1, -30, 26, 'end'], ['Talaab Wali Gali', -2.4, -4.5, 1, 12, 20],
  ['Phoolwalon ki Gali', -3.0, -6.12, 1, -30, 14, 'end'], ['Shehnai Farms', -4.12, -6.12, 1, 0, -12, 'middle'], ['Mehmaanpur', -5.51, -3.63, 1, 16, -14], ['Udaan City', -6.38, -3.38, 1, 0, 30, 'middle'],
  ['Cyber Adda', -6.75, -6.38, 1, -30, 14, 'end'], ['Mall Mile', -6.25, -6.62, 1, 30, 14], ['Border Naka', -6.12, -5.38, 1, 16, 2], ['Sector 99A', -7.25, -6.75, 1, -30, 4, 'end'],
  ['Kagazi Bazaar', -0.15, 4.12, 1, -8, 26, 'end'], ['Nizamuddin station', 2.38, -2.5, 0, 16, 16], ['Rangrez Gali', -0.38, -3.12, 1, 16, -14],
];
function frame(c, title, sub) {
  c.textPx(PAD.l, 34, title, { size: 25, weight: 700, halo: false });
  c.textPx(PAD.l, 58, sub, { size: 13.5, fill: '#444', halo: false });
  c.rectPx(PAD.l, PAD.t, c.mw, c.mh, { fill: 'none', stroke: '#bbb', strokeWidth: 1 });
}
function legendBox(c, x, y, w, h) { c.rectPx(x, y, w, h, { fill: '#fffdf8', stroke: '#c9c2b2', strokeWidth: 1, rx: 6, opacity: 0.96 }); }
function swatch(c, x, y, fill, label, o = {}) { c.rectPx(x, y - 10, 16, 12, { fill, stroke: '#666', strokeWidth: 0.6, opacity: o.opacity || 1 }); c.textPx(x + 24, y, label, { size: 12, halo: false, ...o.t }); }
function lineKey(c, x, y, st, label, dash) { c.add(`<line x1="${x}" y1="${y - 4}" x2="${x + 30}" y2="${y - 4}" stroke="${st.c}" stroke-width="${st.w}" ${dash ? `stroke-dasharray="${dash}"` : ''}/>`); c.textPx(x + 38, y, label, { size: 12, halo: false }); }

function tierTotals() {
  const t = {}; const byD = {};
  for (const b of PBLOCKS) { const km2 = b.r.reduce((s, r) => s + r[2] * r[3], 0); t[b.tier] = (t[b.tier] || 0) + km2; byD[b.d] = byD[b.d] || { A: 0, S: 0, H: 0 }; byD[b.d][b.tier] += km2; }
  return { t, byD };
}

async function overview() {
  const c = new L.Canvas(VIEW, S, PAD);
  frame(c, 'Kalesh: the whole map (Stage 1 overview)', 'North up. True scale inside the dashed pilot and within 3 km of India Gate. Farther places sit on their true bearing, pulled closer. Outside the pilot the roads are the final road map (roads/FINAL_MAP.md).');
  c.clipStart('m');
  L.drawGround(c); L.drawWater(c); L.drawDistricts(c, { fill: 0.16 });
  L.drawRail(c, { marks: true }); L.drawPilotRoads(c, { scale: 0.75 }); L.drawOutRoads(c, { scale: 1 });
  L.drawEdge(c);
  L.drawMetro(c, { w: 2, stations: false });
  L.drawBlocks(c, { opacity: 0.8 });
  L.drawPilotOutline(c);
  L.drawSightlines(c);
  L.roadNames(c, ROADNAMES, { size: 11 });
  L.drawLandmarks(c, { offsets: LM_OFF, size: 11 });
  for (const [n, x, y, nk, dx, dy, an] of PLACES) c.text([x, y], n, { size: 11, dx, dy, anchor: an || 'start', fill: nk ? INSP : REAL, italic: !!nk, weight: 600 });
  L.districtLabels(c, { size: 15.5 });
  c.clipEnd();
  // legend, top left (empty ground)
  const lx = PAD.l + 14, ly = PAD.t + 14;
  legendBox(c, lx, ly, 452, 640);
  let y = ly + 26;
  c.textPx(lx + 14, y, 'How to read this map', { size: 15, weight: 700, halo: false }); y += 24;
  c.textPx(lx + 14, y, 'Detail tiers (the GTA way)', { size: 12.5, weight: 700, halo: false }); y += 20;
  for (const k of ['A', 'S', 'H']) { swatch(c, lx + 14, y, L.TIER[k].fill, `${L.TIER[k].name}`, { t: { weight: 600 } }); y += 15; for (const l of wrap(L.TIER[k].text, 62)) { c.textPx(lx + 38, y, l, { size: 11, fill: '#555', halo: false }); y += 14; } y += 4; }
  swatch(c, lx + 14, y, '#ddd3c4', 'Drive-through: every coloured road on this map', { t: { weight: 600 } }); y += 15; c.textPx(lx + 38, y, 'Finished frontage. Side lanes closed the Delhi way.', { size: 11, fill: '#555', halo: false }); y += 18;
  swatch(c, lx + 14, y, '#f1ede4', 'Backdrop: all other ground inside a district', { t: { weight: 600 } }); y += 15; c.textPx(lx + 38, y, 'Not reachable. Shells, trees, lights at night.', { size: 11, fill: '#555', halo: false }); y += 24;
  c.textPx(lx + 14, y, 'Roads', { size: 12.5, weight: 700, halo: false }); y += 19;
  lineKey(c, lx + 14, y, L.ROAD.express, 'Expressway or elevated road, no signals'); y += 17;
  lineKey(c, lx + 14, y, L.ROAD.fast, 'Ring Road, bridges, flyovers'); y += 17;
  lineKey(c, lx + 14, y, L.ROAD.avenue, 'Lutyens and Ridge avenues'); y += 17;
  lineKey(c, lx + 14, y, L.ROAD.city, 'Main city road'); y += 17;
  lineKey(c, lx + 14, y, { c: '#f5c518', w: 2.5 }, 'Metro (dashed where underground)', '7 4'); y += 17;
  lineKey(c, lx + 14, y, { c: '#c1121f', w: 1.6 }, 'Designed sightline to a landmark', '2 4'); y += 24;
  c.textPx(lx + 14, y, 'Places and names', { size: 12.5, weight: 700, halo: false }); y += 19;
  c.add(`<path d="M${lx + 22},${y - 11} l2,5 l5,0 l-4,3.5 l1.5,5.5 l-4.5,-3.4 l-4.5,3.4 l1.5,-5.5 l-4,-3.5 l5,0 Z" fill="#c1121f"/>`); c.textPx(lx + 38, y, 'Hero or compass landmark (kept in view)', { size: 12, halo: false }); y += 17;
  c.add(`<circle cx="${lx + 22}" cy="${y - 4}" r="3.6" fill="#c1121f"/>`); c.textPx(lx + 38, y, 'Landmark', { size: 12, halo: false });
  c.add(`<rect x="${lx + 150}" y="${y - 9}" width="9" height="9" transform="rotate(45 ${lx + 154.5} ${y - 4.5})" fill="#2b2d42"/>`); c.textPx(lx + 168, y, 'Dark place with a story', { size: 12, halo: false }); y += 17;
  c.textPx(lx + 14, y, 'India Gate', { size: 12, weight: 600, halo: false }); c.textPx(lx + 84, y, 'real name, real place', { size: 12, fill: '#555', halo: false }); y += 17;
  c.textPx(lx + 14, y, 'Meethi Baoli', { size: 12, weight: 600, italic: true, fill: INSP, halo: false }); c.textPx(lx + 96, y, 'invented name, inspired by a real place', { size: 12, fill: '#555', halo: false }); y += 28;
  c.textPx(lx + 14, y - 8, 'The edge and the gaps', { size: 12.5, weight: 700, halo: false }); y += 12;
  c.add(`<line x1="${lx + 14}" y1="${y - 4}" x2="${lx + 44}" y2="${y - 4}" stroke="#2b2b2b" stroke-width="2.4" stroke-dasharray="12 4 2 4"/>`); c.textPx(lx + 52, y, 'Map edge. Hatched ground beyond it is never seen up close', { size: 12, halo: false }); y += 17;
  c.add(`<rect x="${lx + 16}" y="${y - 9}" width="16" height="8" fill="#fff" stroke="#b00020" stroke-width="1.2"/>`); c.textPx(lx + 52, y, 'A road closed the Delhi way (works, wall, gate)', { size: 12, halo: false }); y += 17;
  swatch(c, lx + 14, y, L.GAPCOLOR.city, 'Backdrop city'); c.rectPx(lx + 150, y - 10, 16, 12, { fill: L.GAPCOLOR.forest, stroke: '#666', strokeWidth: 0.6 }); c.textPx(lx + 174, y, 'Forest', { size: 12, halo: false }); c.rectPx(lx + 240, y - 10, 16, 12, { fill: L.GAPCOLOR.defence, stroke: '#666', strokeWidth: 0.6 }); c.textPx(lx + 264, y, 'Army and embassy land', { size: 12, halo: false }); y += 30;
  L.scaleBar(c, lx + 18, y, 2); L.northArrow(c, lx + 410, ly + 50);
  // district table, bottom right
  const { t, byD } = tierTotals();
  const tx = c.X(0.35), ty = c.Y(-4.3);
  legendBox(c, tx, ty, 476, 330);
  let yy = ty + 24;
  c.textPx(tx + 14, yy, 'The 12 districts', { size: 15, weight: 700, halo: false });
  c.textPx(tx + 300, yy, 'walk', { size: 11, anchor: 'end', fill: '#555', halo: false }); c.textPx(tx + 345, yy, 'sets', { size: 11, anchor: 'end', fill: '#555', halo: false }); c.textPx(tx + 392, yy, 'strips', { size: 11, anchor: 'end', fill: '#555', halo: false }); c.textPx(tx + 420, yy, 'opens', { size: 11, fill: '#555', halo: false });
  yy += 20;
  L.DISTRICTS.forEach((d, i) => {
    const v = byD[d.id] || { A: 0, S: 0, H: 0 };
    c.rectPx(tx + 14, yy - 10, 12, 12, { fill: d.color });
    c.textPx(tx + 32, yy, `${i + 1}. ${d.name}`, { size: 12.5, weight: 600, halo: false });
    c.textPx(tx + 300, yy, v.A.toFixed(2), { size: 12, anchor: 'end', halo: false }); c.textPx(tx + 345, yy, v.S ? v.S.toFixed(2) : '', { size: 12, anchor: 'end', halo: false }); c.textPx(tx + 392, yy, v.H ? v.H.toFixed(2) : '', { size: 12, anchor: 'end', halo: false });
    c.textPx(tx + 420, yy, `Act ${d.act}`, { size: 12, halo: false });
    yy += 19;
  });
  yy += 4; c.add(`<line x1="${tx + 14}" y1="${yy - 12}" x2="${tx + 470}" y2="${yy - 12}" stroke="#999"/>`);
  c.textPx(tx + 32, yy + 4, 'Total, km2', { size: 12.5, weight: 700, halo: false });
  c.textPx(tx + 300, yy + 4, (t.A || 0).toFixed(2), { size: 12.5, weight: 700, anchor: 'end', halo: false }); c.textPx(tx + 345, yy + 4, (t.S || 0).toFixed(2), { size: 12.5, weight: 700, anchor: 'end', halo: false }); c.textPx(tx + 392, yy + 4, (t.H || 0).toFixed(2), { size: 12.5, weight: 700, anchor: 'end', halo: false });
  yy += 26;
  for (const l of ['walk = dense walkable blocks. sets = mission sets, closed in free roam.', 'strips = drive-through hero strips. All in km2, from the block list.']) { c.textPx(tx + 14, yy, l, { size: 11, fill: '#555', halo: false }); yy += 14; }
  await save(c, 'map_overview', `stage1_overview_${ver}`);
  return { t, byD };
}

async function refRelief() {
  const c = new L.Canvas([-2.7, -1.1, 3.1, 6.2], 200, { l: 16, t: 70, r: 16, b: 16 });
  c.textPx(16, 30, 'Reference: the built pilot, its structures, and the ground the bake uses today', { size: 22, weight: 700, halo: false });
  c.textPx(16, 52, 'The raw 30 m ground model of the bake, before the one ground model replaces it (2 m colour bands). Black bars are flyover decks, dashed lines are tunnels and underpasses, with their solved height above or below ground.', { size: 12.5, fill: '#444', halo: false });
  c.clipStart('r');
  L.drawGround(c, { relief: true }); L.drawRelief(c, 0.9); L.drawWater(c);
  L.drawRail(c); L.drawPilotRoads(c, { minor: true, structures: true, scale: 1.2, minorW: 0.7 });
  L.drawPilotOutline(c, false); L.drawStructures(c, { labels: true, fob: true, minLen: 200 });
  c.clipEnd();
  // height key
  let x = 30, y = 100; c.rectPx(x - 8, y - 22, 150, 190, { fill: '#fffdf8', stroke: '#c9c2b2', rx: 5 });
  c.textPx(x, y - 4, 'Ground height', { size: 12, weight: 700, halo: false });
  [198, 204, 210, 216, 222, 228, 236, 246].forEach((h, i) => { c.rectPx(x, y + 6 + i * 19, 20, 15, { fill: L.rampCss(h), stroke: '#777', strokeWidth: 0.5 }); c.textPx(x + 28, y + 18 + i * 19, `${h} m`, { size: 11.5, halo: false }); });
  L.scaleBar(c, 30, c.H - 40, 1); L.northArrow(c, c.W - 50, 110);
  await save(c, 'ref_pilot_relief', `ref_pilot_relief_${ver}`, { dir: (await import('./svg.mjs')).mapDir + '/refs', noSvg: true, width: 2000 });
}

await L.prepareDem();
await refRelief();
const tot = await overview();
console.log(JSON.stringify(tot, null, 1));
