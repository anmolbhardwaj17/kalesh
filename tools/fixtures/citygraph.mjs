// The lane graph of the composite city (P2-468): game/world/tiles_city/index.json and every tile's lanes from the set
// the index names, a frame tile's ids and links read with the prefix "f:" (as game/world/systems/lanes.gd does), with
// the bridge links across the pilot outline added. Used by harness/bin/cityjoin.mjs and gen_city_join_drives.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { ALL_MODES, lengthOf } from './lanegraph.mjs';

const PREFIX = 'f:';

/** {index, pieces: Map id -> {id, cls, kind, layer, next, back, modes, pts, len, tile, set}} with the bridges joined. */
export function readComposite(WORLD) {
  const index = JSON.parse(fs.readFileSync(path.join(WORLD, 'tiles_city', 'index.json'), 'utf8'));
  const pieces = new Map();
  for (const rec of index.tiles) {
    const pre = rec.set === 'frame' ? PREFIX : '';
    const buf = fs.readFileSync(path.join(WORLD, rec.file));
    const headLen = buf.readUInt32LE(8);
    const header = JSON.parse(buf.subarray(12, 12 + headLen).toString('latin1'));
    const lanes = header.lanes;
    if (!lanes || !Array.isArray(lanes.list)) continue;
    const base = 12 + headLen + lanes.pts;
    const [ox, oy, oz] = header.origin;
    for (const l of lanes.list) {
      const pts = [];
      for (let i = 0; i < l.count; i++) {
        const at = base + (l.start + i) * 12;
        pts.push([ox + buf.readFloatLE(at), oy + buf.readFloatLE(at + 4), oz + buf.readFloatLE(at + 8)]);
      }
      const id = pre + l.id;
      pieces.set(id, {
        id, cls: l.cls || '', kind: l.kind || '', layer: l.layer || 0, next: (l.next || []).map((r) => pre + r), back: (l.back || []).map((r) => pre + r),
        modes: l.modes || ALL_MODES, pts, len: lengthOf(pts), tile: rec.id, set: rec.set,
      });
    }
  }
  for (const b of index.bridges) {
    const p = pieces.get(b.from);
    if (p && !p.next.includes(b.to)) p.next.push(b.to);
    const q = pieces.get(b.to);
    if (q && !q.back.includes(b.from)) q.back.push(b.from);
  }
  return { index, pieces };
}

