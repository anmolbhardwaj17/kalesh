// P2-073: a forced draw (covered or parked window) must carry the frame's step, or shader TIME freezes in every harness
// shot (LED signs and any animated shader look static). Measured: city_sign_led shots 0.2 s apart differ (mean 0.33 levels)
// with force_draw(false, delta) and are identical pixel for pixel with force_draw(false, 0.0).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const src = readFileSync(new URL('../../game/debug/debug_server.gd', import.meta.url), 'utf8');

describe('debug server forced draw', () => {
  it('passes the process delta so shader TIME advances', () => {
    const calls = src.match(/RenderingServer\.force_draw\([^)]*\)/g) || [];
    expect(calls.length).toBeGreaterThan(0);
    for (const c of calls) expect(c).toMatch(/force_draw\(false,\s*delta\)/);
  });
});
