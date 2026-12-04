// The golden street placement report (P2-160): library states, blueprint rows and the audit, on small inputs.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { judgeRow, placementState, report } from './golden_report.mjs';

const ROOT = path.resolve(__dirname, '..', '..');
const blueprint = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness', 'data', 'blueprints', 'chandni_chowk_main.json'), 'utf8'));
const lib = (id, state, score, intakeDate = '2026-11-19T10:00:00Z') => ({ id, state, stateReason: [state], intake: { date: intakeDate }, score });

describe('golden placement report', () => {
  it('names a kind approved only with its intake and a counting pass, or the owner accepting it', () => {
    expect(placementState(null, false).state).toBe('placeholder');
    expect(placementState({ id: 'x', state: 'approved', score: { scorer: 'critic', average: 7.6, date: '2026-11-19' } }, false).state).toBe('placeholder');
    expect(placementState(lib('x', 'approved', { scorer: 'critic', average: 7.6, date: '2026-11-19' }), false)).toMatchObject({ state: 'approved', rescore: false });
    expect(placementState(lib('x', 'placeholder', { scorer: 'critic', average: 7.38, date: '2026-11-20' }), false).state).toBe('placeholder');
    // (P2-1012) approved on the look-dev lock: the reason names the route, not the self score
    expect(placementState({ ...lib('x', 'approved', { scorer: 'builder', average: 6.6, date: '2026-12-03' }), approvedBy: 'lookdev_lock', stateReason: ['the lock stands in for the judge (P2-1012)'] }, false)).toMatchObject({ state: 'approved', lock: true, why: 'the lock stands in for the judge (P2-1012)' });
    expect(placementState(lib('x', 'placeholder', { scorer: 'critic', average: 7.38, date: '2026-11-20' }), true)).toMatchObject({ state: 'approved', owner: true });
    // a model the intake took after the critic scored it is due a rescore
    expect(placementState(lib('x', 'approved', { scorer: 'critic', average: 7.6, date: '2026-11-19' }, '2026-11-21T01:00:00Z'), false).rescore).toBe(true);
    // a kind the one round rule keeps on the street (P2-351) is approved for the street though the library keeps the prop bar
    expect(placementState(lib('x', 'placeholder', { scorer: 'critic', average: 7.25, date: '2026-11-25' }), false, 'one round rule')).toMatchObject({ state: 'approved', oneRound: true });
    expect(placementState({ id: 'x', state: 'placeholder', score: { scorer: 'critic', average: 7.25, date: '2026-11-25' } }, false, 'one round rule').state).toBe('placeholder');
  });

  it('judges a blueprint row per 100 m with 15 percent slack at either end', () => {
    expect(judgeRow(9, [4, 8], 150)).toMatchObject({ value: 6, inRange: true, ok: true });
    expect(judgeRow(13, [4, 8], 150)).toMatchObject({ inRange: false, ok: true });
    expect(judgeRow(15, [4, 8], 150).ok).toBe(false);
    expect(judgeRow(0, [0, 1], 150).inRange).toBe(true);
    expect(judgeRow(1, [1, 1], 0).inRange).toBe(true);
  });

  it('counts the rings, the places, the handcarts and the audit, and fails on a placeholder or a prop in a lane', () => {
    const metric = {
      bakeHash: 'x',
      byArea: { pd01_market: { bollard_striped: 75, handcart: 5 }, pd01_crossing: { police_booth: 1 }, pd01_forecourt: { plot_bench: 6, handcart: 2 } },
      beds: [],
      audit: { pd01_market: { n: 80, lane: 0, crossing: 0, junction: 0, doorway: 0, view: 0 } },
    };
    const library = { kinds: [lib('bollard_striped', 'approved', { scorer: 'critic', average: 7.6, date: '2026-11-19' }), lib('handcart', 'approved', { scorer: 'critic', average: 7.5, date: '2026-11-20' }), lib('police_booth', 'approved', { scorer: 'critic', average: 7.6, date: '2026-11-20' }), lib('plot_bench', 'approved', { scorer: 'critic', average: 7.7, date: '2026-11-20' })] };
    const r = report({ metric, library, dressing: { accepted_by_owner: [] }, blueprint });
    expect(r.checks.placeholders.n).toBe(0);
    expect(r.rings.pd01_market.rows.bollard_striped.inRange).toBe(true);
    expect(r.rings.pd01_market.rows.handcart.extra).toBe(true);
    expect(r.places.rows.police_booth.inRange).toBe(true);
    expect(r.places.rows.plot_bench_forecourt.inRange).toBe(true);
    expect(r.places.rows.traffic_signal.elsewhere).toMatch(/signal/);
    expect(r.checks.row8_handcarts).toMatchObject({ n: 7, inRange: true });
    expect(r.checks.audit).toEqual({ n: 0, ok: true });
    // a kind outside the library, and a prop in a lane, fail the report
    const bad = report({ metric: { ...metric, byArea: { ...metric.byArea, pd01_fort: { gold_statue: 1 } }, audit: { pd01_market: { ...metric.audit.pd01_market, lane: 1 } } }, library, dressing: { accepted_by_owner: [] }, blueprint });
    expect(bad.checks.placeholders.n).toBe(1);
    expect(bad.checks.audit.ok).toBe(false);
    expect(bad.ok).toBe(false);
  });

  it('lists the bus shelters too near a kerb and the jaali beds not closed all round on the golden street (P2-321)', () => {
    const library = { kinds: [lib('bus_stop', 'approved', { scorer: 'critic', average: 7.6, date: '2026-11-19' })] };
    const dressing = { accepted_by_owner: [], kinds: { bus_stop: { half: [1.18, 3.22], kerb_m: 0.3 } } };
    const base = { bakeHash: 'x', byArea: { pd01_crossing: { bus_stop: 1 } }, beds: [], audit: {}, overhangs: [], screenRings: [{ x: 1, z: 2, area: 'pd01_chowk', want: 14, laid: 14 }, { x: 5, z: 2, area: 'cc_main', want: 8, laid: 8 }] };
    const ok = report({ metric: base, library, dressing, blueprint });
    expect(ok.checks.kerb).toMatchObject({ checked: 1, overhangs: 0, ok: true });
    expect(ok.checks.jaali).toMatchObject({ beds: 2, open: 0, ok: true });
    const bad = report({ metric: { ...base, overhangs: [{ k: 'bus_stop', area: 'pd01_crossing', x: 1350.3, z: -4313.3, clear: 0, want: 0.3 }, { k: 'bus_stop', area: 'elsewhere', x: 0, z: 0, clear: 0, want: 0.3 }], screenRings: [{ x: 5, z: 2, area: 'cc_main', want: 8, laid: 6 }] }, library, dressing, blueprint });
    expect(bad.checks.kerb).toMatchObject({ overhangs: 1, city: 2, ok: false });
    expect(bad.checks.jaali).toMatchObject({ open: 1, ok: false });
    expect(bad.ok).toBe(false);
    // an old metric without the lists is no pass
    expect(report({ metric: { bakeHash: 'x', byArea: {}, beds: [], audit: {} }, library, dressing, blueprint }).checks.kerb.ok).toBe(false);
  });
});
