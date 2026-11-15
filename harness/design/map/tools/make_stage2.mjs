// Stage 2 drawings: one map per district, with its blocks.
// Run: node harness/design/map/tools/make_stage2.mjs [version tag] [district id]
import * as L from './layers.mjs';
import { save, INSP, REAL, wrap } from './svg.mjs';
import { ROADS } from './design_geo.mjs';

const ver = process.argv[2] || 'v1';
const only = process.argv[3];
export const DVIEW = {
  PD: [-1.3, 2.85, 1.95, 5.45], ST: [-2.3, 2.45, -0.05, 5.05], CP: [-1.85, 0.8, 0.5, 2.85], IT: [-0.45, -1.15, 2.8, 3.7], RL: [-3.6, -2.75, 1.35, 1.45],
  KG: [-1.45, 5.05, 1.95, 6.75], JP: [1.45, 0.45, 4.65, 6.15], SS: [-4.45, -4.65, 3.15, -1.85], HM: [-4.65, -7.4, -0.85, -3.95], AR: [-9.1, -5.45, -3.95, -0.95],
  GG: [-8.0, -7.55, -4.4, -4.95], RG: [-4.85, -1.55, -1.35, 3.85],
};
const RENAME = { 'Chawri Bazar': ['Kagazi Bazaar', 1], 'Khari Baoli Road': ['Meethi Baoli', 1], 'Main Bazar Road': ['Musafir Bazaar', 1], 'Nai Sarak': ['Kitab Sadak', 1], 'Kinari Bazar': ['Jhalar Bazaar', 1],
  'Dariba Kalan': ['Kucha Zargaran', 1], 'Ballimaran': ['Kucha Shayar', 1], 'Meena Bazaar': ['Sitara Bazaar', 1], 'Urdu Bazaar Road': ['Bazaar Dastarkhwan', 1], 'Arakashan Road': ['Sarai Road', 1],
  'Katra Neel': ['Katra Resham', 1], 'Shraddhanand Road': ['GB Road', 0], 'Mahatma Gandhi Marg': ['Ring Road', 0], 'Deen Dayal Upadhyay Road': ['DDU Marg', 0], 'Bahadur Shah Zafar Marg': ['BSZ Marg', 0],
  'Jawaharlal Nehru Marg': ['JLN Marg', 0], 'Shyama Prasad Mukherji Marg': ['SPM Marg', 0], 'Kasturba Gandhi Marg': ['KG Marg', 0], 'Maharaja Ranjeet Singh Marg': ['Ranjit Singh flyover', 0], 'Shivaji Flyover': ['', 0],
  'New Delhi Railway Station Flyover': ['Station flyover', 0], 'Sachivalaya Road Flyover': ['IP flyover', 0], 'Pragati Maidan Tunnel': ['Pragati Maidan tunnel', 0], 'Hanuman Mandir Flyover': ['ISBT flyover', 0] };
const SKIP = /Chowk|rotary|Rotary|Radial|Ramp|Lane|[^\x00-\x7F]|Sachivalaya Road$|Velodrome|Babu Ram|Nishadraj|Satyagraha|Kela Ghat|Lothiyan|Raja Ram|Shanti Desai|Rai Kedarnath|Church Mission|Naya Ba|Katra Bariyan|Sirkeenwalan|Jama Masjid Road|Lal Kuan|Sitaram|Chitragupta|Ramdwara|Bhavbhuti|Jahangir|Mir Dard|Bangla Sahib|Ghata|Tansen|Jai Singh|Jaswant|Madhavrao|Rajendra Prasad|Maulana|Pandara|Purana Quila|Indraprastha Marg|Bhagwan Das|Sikandra|Copernicus|Man Singh|Shahjahan|Zakir|Sher Shah|Ansari|Mori Gate|Grand Trunk|Sadar Thana|Idgah|Shaheed|Geeta|Ring Road|Firoz Shah|Kartavya|Vivekanand|Tolstoy|Chelmsford|Outer Circle|Inner Circle|Middle Circle|Qutab Road|Deshbandhu|Baba Kharak|Akbar Road|Ashoka Road|Tilak Marg|Bhairon|Asaf Ali|Netaji|Panchkuian|Sansad|Janpath|Barakhamba|Vikas Marg|ITO Flyover/;
const KEEP = /Qutab Road|Deshbandhu|Baba Kharak|Akbar Road|Ashoka Road|Tilak Marg|Bhairon|Asaf Ali|Netaji|Panchkuian|Sansad|Janpath$|Barakhamba|Vikas Marg|Kartavya|Outer Circle|Tolstoy|Chelmsford|Ansari|Sher Shah|Firoz Shah|Sikandra|ITO Flyover$/;

function autoRoadNames(c, size) {
  const best = new Map();
  for (const r of [...L.base.roads, ...L.base.minor]) {
    if (!r.n) continue;
    const ren = RENAME[r.n];
    if (!ren && (SKIP.test(r.n) && !KEEP.test(r.n))) continue;
    if (!ren && !L.base.roads.includes(r)) continue;
    const inPts = r.p.filter((p) => c.inView(p, -0.08)); if (inPts.length < 2) continue;
    let len = 0; for (let i = 1; i < inPts.length; i++) len += Math.hypot(inPts[i][0] - inPts[i - 1][0], inPts[i][1] - inPts[i - 1][1]);
    const cur = best.get(r.n); if (!cur || len > cur.len) best.set(r.n, { len, pts: inPts });
  }
  for (const [n, b] of best) {
    if (b.len < 0.16) continue;
    const ren = RENAME[n]; const name = ren ? ren[0] : n; if (!name) continue;
    const a = b.pts[0], z = b.pts[b.pts.length - 1]; const mid = b.pts[Math.floor(b.pts.length / 2)];
    let ang = (-Math.atan2(z[1] - a[1], z[0] - a[0]) * 180) / Math.PI; if (ang > 90) ang -= 180; if (ang < -90) ang += 180;
    c.text(mid, name, { size, rot: ang, anchor: 'middle', dy: -4, fill: ren && ren[1] ? INSP : '#3d3d3d', italic: !!(ren && ren[1]), weight: ren && ren[1] ? 600 : 500 });
  }
  for (const r of ROADS) {
    if (!r.n || r.k === 'lane') continue;
    const inPts = r.p.filter((p) => c.inView(p, -0.1)); if (inPts.length < 2) continue;
    const i = Math.max(1, Math.floor(inPts.length / 2)); const a = inPts[i - 1], z = inPts[i]; const mid = [(a[0] + z[0]) / 2, (a[1] + z[1]) / 2];
    let ang = (-Math.atan2(z[1] - a[1], z[0] - a[0]) * 180) / Math.PI; if (ang > 90) ang -= 180; if (ang < -90) ang += 180;
    c.text(mid, r.n, { size, rot: ang, anchor: 'middle', dy: -5, fill: '#3d3d3d', weight: 500 });
  }
}

async function district(d, idx) {
  const v = DVIEW[d.id]; const s = Math.min(520, 1500 / (v[2] - v[0]));
  const pad = { l: 16, t: 98, r: 16, b: 78 };
  const c = new L.Canvas(v, s, pad);
  c.textPx(16, 34, `District ${idx + 1}: ${d.name}`, { size: 25, weight: 700, fill: d.color, halo: false });
  const lines = wrap(`${d.purpose} Day: ${d.day} Night: ${d.night}`, Math.floor(c.W / 6.7));
  lines.slice(0, 3).forEach((l, i) => c.textPx(16, 56 + i * 16, l, { size: 12.5, fill: '#333', halo: false }));
  c.clipStart('m' + d.id);
  // geometry first
  L.drawGround(c); L.drawReliefAll(c, 0.6); L.drawWater(c);
  L.drawDistricts(c, { fill: 0.0, w: 1.2 }); L.drawDistricts(c, { only: [d.id], fill: 0.0, w: 3.2 });
  L.tileGrid(c);
  L.drawRail(c);
  const k = Math.min(2.2, Math.max(1.2, s / 200));
  L.drawPilotRoads(c, { minor: true, structures: true, scale: k, minorW: Math.max(0.8, k * 0.6) }); L.drawOutRoads(c, { scale: k, structures: true });
  L.drawBlocks(c, { opacity: 0.5 });
  L.drawMetro(c, { w: 3.6, stations: false });
  L.drawSightlines(c);
  autoRoadNames(c, 10.5);
  // labels next, most important first. A label is moved or left out if it would cover an earlier one.
  L.blockLabels(c, { only: [d.id], names: true });
  L.drawLandmarks(c, { size: 11.5, auto: true });
  L.drawMetro(c, { stationsOnly: true, names: true, all: true, size: 11, r: 5, auto: true });
  L.drawRail(c, { marksOnly: true, labels: true, all: true, exits: true, notes: true, size: 10.5, auto: true });
  L.drawEdge(c, { labels: true, notes: true, size: 10, auto: true });
  L.drawHeights(c, { size: 10.5, auto: true });
  L.drawStructures(c, { labels: true, notes: true, fob: true, minLen: 150, auto: true });
  L.drawHydro(c, { size: 10, auto: true });
  L.drawBeats(c, { labels: true, auto: true });
  L.gapLabels(c, { size: 10.5, chars: 24, auto: true });
  L.DISTRICTS.forEach((o, i) => { if (o.id !== d.id && c.inView(o.label, -0.15)) c.text(o.label, `to ${i + 1}. ${o.name}`, { size: 12.5, weight: 700, fill: o.color, anchor: 'middle', haloW: 4 }); });
  c.clipEnd();
  c.rectPx(pad.l, pad.t, c.mw, c.mh, { fill: 'none', stroke: '#bbb' });
  // legend strip
  let x = 20; const y = c.H - 50;
  const sw = (fill, label, o = {}) => { c.rectPx(x, y - 10, 15, 12, { fill, stroke: '#666', strokeWidth: 0.6, opacity: 0.8 }); c.textPx(x + 21, y, label, { size: 11.5, halo: false, ...o }); x += 27 + label.length * 6.1; };
  sw(L.TIER.A.fill, 'Dense walkable block'); sw(L.TIER.S.fill, 'Mission set'); sw(L.TIER.H.fill, 'Hero strip');
  c.textPx(x, y, 'Real name', { size: 11.5, weight: 600, halo: false }); x += 66; c.textPx(x, y, 'Invented name', { size: 11.5, weight: 600, italic: true, fill: INSP, halo: false }); x += 92;
  c.rectPx(x, y - 8, 12, 6, { fill: '#222' }); c.textPx(x + 17, y, 'flyover (+m)', { size: 11.5, halo: false }); x += 92;
  c.add(`<path d="M${x},${y} a6,6 0 0 1 12,0 Z" fill="#222"/>`); c.textPx(x + 17, y, 'tunnel or underpass (-m)', { size: 11.5, halo: false }); x += 152;
  c.add(`<path d="M${x + 5},${y - 11} C${x + 11},${y - 4} ${x + 10},${y + 2} ${x + 5},${y + 2} C${x},${y + 2} ${x - 1},${y - 4} ${x + 5},${y - 11} Z" fill="#0d47a1"/>`); c.textPx(x + 17, y, 'floods in monsoon', { size: 11.5, halo: false }); x += 124;
  c.add(`<path d="M${x},${y} l5,-9 l5,9 Z" fill="#e3c088" stroke="#333"/>`); c.textPx(x + 16, y, 'height in m', { size: 11.5, halo: false }); x += 84;
  c.add(`<circle cx="${x + 5}" cy="${y - 4}" r="3" fill="#fff" stroke="#b03a2e" stroke-width="1.6"/>`); c.textPx(x + 14, y, 'road beat', { size: 11.5, halo: false });
  c.textPx(20, c.H - 28, 'Ground colour and heights are from the one ground model (key on the 3D map). Grid squares are 250 m tiles. Dashed Metro is underground. A cross (+) is a foot bridge. Hatched = beyond the map edge.', { size: 11, fill: '#555', halo: false });
  L.scaleBar(c, c.W - 16 - s * 0.5 - 60, c.H - 22, 0.5); L.northArrow(c, c.W - 34, 46);
  await save(c, `district_${String(idx + 1).padStart(2, '0')}_${d.id}`, `stage2_district_${String(idx + 1).padStart(2, '0')}_${d.id}_${ver}`, { dir: (await import('./svg.mjs')).mapDir + '/districts', width: Math.min(2600, c.W * 2), noSvg: true });
}
await L.prepareDem();
let i = 0;
for (const d of L.DISTRICTS) { if (!only || only === d.id) await district(d, i); i++; }
console.log('done');
