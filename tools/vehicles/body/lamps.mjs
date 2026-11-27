// The lamps of an imported body (P2-341, tools/vehicles/body/intake.mjs): which pieces of a model file's lamp nodes carry
// a lamp role (CUSTOM0 spare byte: 1 low, 2 high, 3 tail and brake, 4 reverse, 5 indicator, 6 fog, 7 brake only), and
// where a lamp's light centre is (its mount, where the head lamp's pool light stands).
import { CORNER } from './assign.mjs';

/**
 * Lamp roles of an imported file (map `lamp_mask`, P2-341): the map's `roles` name a role by the file's node and
 * material label, and a label like "headlight_f.2" also sits on the mirrors and in the cabin (the file reuses its lamp
 * materials), so a role stays only on the lamp parts (lamp_*) and an indicator (role 5) on any part (the mirrors'
 * repeaters); a lens part (lens_*) takes the most common role of the lamp it sits in (its mount parent), so a red tail
 * lens glows with the tail lamp and a high stop lamp's lens with the brake. The corner's role slot keeps its cut flag
 * (64). Map `role_clear` clears roles below a height on matching parts (a bumper reflector in a tail lamp node).
 * Answers {part: role} for the lenses and the corners cleared.
 */
export function lampRoles(order, buckets, map) {
  const R = CORNER - 1;
  const roleAt = (c, k) => c[k + R] % 64;
  const setRole = (c, k, r) => { c[k + R] = c[k + R] - (c[k + R] % 64) + r; };
  const out = { cleared: 0, lens: {} };
  for (const pid of order) {
    if (pid.startsWith('lamp_') || pid.startsWith('lens_')) continue;
    const c = buckets.get(pid).corners;
    for (let k = 0; k < c.length; k += CORNER) {
      const r = roleAt(c, k);
      if (r && r !== 5) { setRole(c, k, 0); out.cleared++; }
    }
  }
  // map `role_clear` [{parts (regex), below_y, roles}]: a lamp node that reaches down into the bumper (the Scorpio N's
  // tail lamp node holds the bumper's reflector housing too) loses those roles below a height: a reflector is not lit.
  // With `set` (P2-451) the role becomes that one instead: the Eeco's one lamp node gives the rear cluster the head
  // lamps' label, so the cluster's cells take the tail, indicator and reverse roles by height
  for (const rc of map.role_clear || []) {
    const re = new RegExp(rc.parts);
    for (const pid of order) {
      if (!re.test(pid)) continue;
      const c = buckets.get(pid).corners;
      for (let k = 0; k < c.length; k += CORNER) {
        if (c[k + 1] < rc.below_y && rc.roles.includes(roleAt(c, k))) { setRole(c, k, rc.set || 0); out.cleared++; }
      }
    }
  }
  // the lenses after role_clear, so a lens takes its lamp's roles as set there
  for (const pid of order) {
    if (!pid.startsWith('lens_')) continue;
    const par = map.parts[pid]?.mount?.parent;
    if (!par || !buckets.has(par)) continue;
    const n = new Map();
    const pc = buckets.get(par).corners;
    for (let k = 0; k < pc.length; k += CORNER) { const r = roleAt(pc, k); if (r) n.set(r, (n.get(r) || 0) + 1); }
    const top = [...n].sort((a, b) => b[1] - a[1])[0];
    if (!top) continue;
    const c = buckets.get(pid).corners;
    for (let k = 0; k < c.length; k += CORNER) setRole(c, k, top[0]);
    out.lens[pid] = top[0];
  }
  return out;
}

/**
 * The light centre of a lamp (map `lamp_mask`, P2-341): the mean of the player level's vertices of `role` that are
 * light in the file's colour (the LED and the bowls: the pieces vehicle_p lights), its depth at their front face (front:
 * the least z, else the most). Null when the lamp has fewer than 8 such vertices.
 */
export function emitterOf(l0, role, front) {
  if (!l0) return null;
  let n = 0;
  let z = front ? Infinity : -Infinity;
  const s = [0, 0];
  for (let j = 0; j < l0.verts.length; j++) {
    if (l0.custom[j * 4 + 3] % 64 !== role || Math.max(...l0.cols[j]) < 0.5) continue;
    const p = l0.verts[j];
    s[0] += p[0];
    s[1] += p[1];
    z = front ? Math.min(z, p[2]) : Math.max(z, p[2]);
    n++;
  }
  return n >= 8 ? [+(s[0] / n).toFixed(4), +(s[1] / n).toFixed(4), +z.toFixed(4)] : null;
}
