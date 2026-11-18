// The issue map's classes and legend (P2-245): one issue of each status, and the legend counts are the counts of
// health.json (report/health.ts mapCounts): an issue fixed by a hand override is not queued.
import { describe, expect, it } from 'vitest';
import type { BlockGraph } from '../graph/build';
import type { Issue, IssueStatus } from '../rules/types';
import { classifyIssues, issuesSvg } from './render';

const graph = { outline: [{ x: 0, z: 0 }, { x: 1000, z: 0 }, { x: 1000, z: 1000 }, { x: 0, z: 1000 }], features: { water: [] }, footprints: [], edges: [] } as unknown as BlockGraph;

const issue = (id: string, status: IssueStatus, impact = 0.3): Issue => ({
  id, rule: 'R-TEST-01', block: 'centre', district: null, tile: [0, 0], lat: 0, lon: 0, x: 100, z: 100, features: [], impact, confidence: 0.5, status, note: '', hero: null, proposals: [],
});

// one of each: repaired on its own, fixed by a hand override, a repair switched off by hand, explained, an explained
// road end the one bake joined, open, open with a high impact
const issues = [
  issue('auto', 'auto_repaired'),
  issue('fixed', 'overridden', 0.9),
  issue('kept', 'overridden'),
  issue('explained', 'explained', 0.7),
  issue('stitch', 'explained', 0.7),
  issue('open', 'open'),
  issue('high', 'open', 0.8),
];
const overrides = [{ outcome: 'fixed', issues: ['fixed'] }, { outcome: 'kept', issues: ['kept'] }];

describe('issue map legend (render.ts)', () => {
  it('draws a hand-fixed issue as fixed, and queued only for issues still open', () => {
    const svg = issuesSvg(graph, issues, { overrides });
    expect(svg).toContain('repaired on its own: 1');
    expect(svg).toContain('fixed by hand (override): 1');
    expect(svg).toContain('repair switched off by hand (override): 1');
    expect(svg).toContain('explained, unchanged: 2');
    expect(svg).toContain('queued, still open: 2');
    expect(svg).toContain('of them high impact: 1');
    // one mark per issue: the fixed one is purple, not orange or red
    expect(svg.match(/fill="#8e44ad" fill-opacity/g)).toHaveLength(1);
    expect(svg.match(/fill="#f08c1a" fill-opacity/g)).toHaveLength(1);
    expect(svg.match(/fill="#d62424" fill-opacity/g)).toHaveLength(1);
    expect(svg).not.toContain('joined in the one bake');
  });

  it('counts as health.json does, and a road end the one bake joined is closed, not explained', () => {
    const { classes, counts } = classifyIssues(issues, { overrides, joined: new Set(['stitch']) });
    expect(classes).toEqual(['auto', 'fixed_by_hand', 'kept_by_hand', 'explained', 'joined', 'queued', 'queued_high']);
    // repairedAuto, fixedByOverrides, repairsSwitchedOff, explained, joinedInOneBake, leftOpen, highImpactOpen
    expect(counts).toEqual({ auto: 1, fixedByHand: 1, keptByHand: 1, settledByHand: 0, explained: 1, joined: 1, open: 2, highOpen: 1 });
    expect(counts.auto + counts.fixedByHand + counts.keptByHand + counts.explained + counts.joined + counts.open).toBe(issues.length);
    const svg = issuesSvg(graph, issues, { overrides, joined: new Set(['stitch']) });
    expect(svg).toContain('explained, unchanged: 1');
    expect(svg).toContain('road end joined in the one bake (closed): 1');
  });

  it('with no override records every overridden issue is fixed by hand', () => {
    expect(classifyIssues(issues).counts).toMatchObject({ fixedByHand: 2, keptByHand: 0, open: 2 });
  });
});
