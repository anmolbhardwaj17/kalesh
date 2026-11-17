// P2-206: the dashboard's Grey test page data and its answers, on a scratch checkout.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { describe, it, expect } from 'vitest';
import { flyJump, openQuestions, normalChecks, ownerDrives, answerLines, readAnswers, greytestData, greytestHandler, stage4Checks } from './greytestapi.mjs';

const REPO = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
const put = (root, rel, v) => { const f = path.join(root, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof v === 'string' ? v : JSON.stringify(v)); return f; };

function scratch() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'greytest-'));
  put(root, 'harness/data/greytest_page.json', {
    steps: [{ title: 'Fly', text: 'pick B ({jump:b})' }], keys: [{ key: 'N', does: 'map' }],
    chase: { targetS: [60, 120], ids: ['loop01', 'loop02'] },
    spots: [{ id: 'b', kind: 'big junction', why: 'look' }],
    known: [{ name: 'Far wall', x: 5000, z: 5000, what: 'stuck', task: 'P2-235' }, { name: 'Ramp foot', x: 290.4, z: 20, what: 'fell', kind: 'fell' }],
    questions: ['Q1?', 'Q2?', 'Q3?', 'Q4?', 'Q5?', 'Q6?'],
  });
  put(root, 'game/data/grey_fly_places.json', { places: [{ id: 'a', name: 'A', x: 10, z: 10 }, { id: 'b', name: 'B', x: 300, z: -10 }] });
  put(root, 'harness/reports/greytest/drives.json', {
    made: '2026-11-17', fixtures: { core: { bakeHash: 'h1' } },
    summary: { drives: 2, driven: 1, failed: [{ id: 'loop02' }] },
    drives: [
      { id: 'loop01', group: 'loops', label: 'CP Inner Circle', vehicle: 'car', status: 'driven', design: { km: 0.8, min: 1 }, roadMap: { km: 0.7, min: 0.9 }, driven: { km: 1.3, min: 2.01, simS: 90.4 }, diff: { pct: 12 }, why: ['slow'] },
      { id: 'loop02', group: 'loops', label: 'CP Outer Circle', vehicle: 'car', status: 'failed', reason: 'stuck', design: null, roadMap: { km: 1.8, min: 1.6 } },
    ],
  });
  put(root, 'harness/design/map/roads/FINAL_MAP.md', '## 8. x\n| 1 | no | no |\n## 9. For the owner\n\n| # | Question | My recommendation |\n| --- | --- | --- |\n| 1 | **The east end.** It runs on | Keep it |\n| 2 | **M01** is 5.6 min | Leave it |\n\nCarried over\n## 10. Files\n');
  put(root, 'harness/design/map/STAGE4_GREY_TEST.md', '## Automatic checks (no human needed)\n\n| Check | Rule | On fail |\n|---|---|---|\n| Ground | One ground | Lists the cell |\n| Road slope | 6% | Lists |\n\n## How you play it\n');
  return root;
}

describe('grey test page data (P2-206)', () => {
  it('works out the fly mode keys of a place from the list order, ten to a page, leaving out places outside the tiles', () => {
    const places = Array.from({ length: 23 }, (_, i) => ({ id: `p${i}`, x: i * 10, z: 0 }));
    expect(flyJump(places, 'p0')).toMatchObject({ page: 1, key: '1', text: 'F8, M, then 1' });
    expect(flyJump(places, 'p9')).toMatchObject({ page: 1, key: '0' });
    expect(flyJump(places, 'p12')).toMatchObject({ page: 2, key: '3', text: 'F8, M, Right once, then 3' });
    // 3 pages: page 3 is one Left from the first (the list wraps round)
    expect(flyJump(places, 'p22').text).toBe('F8, M, Left once, then 3');
    const many = Array.from({ length: 95 }, (_, i) => ({ id: `q${i}`, x: 0, z: 0 }));
    expect(flyJump(many, 'q35').text).toBe('F8, M, Right 3 times, then 6');
    expect(flyJump(many, 'q80').text).toBe('F8, M, Left 2 times, then 1');
    // a place whose tile the frame set does not hold drops out of the game's list, and the rows after it move up
    const tiles = new Set(['0_0']);
    const two = [{ id: 'far', x: 5000, z: 0 }, { id: 'near', x: 10, z: -10 }, { id: 'n2', x: 5, z: 5 }];
    expect(flyJump(two, 'far', tiles)).toBeNull();
    expect(flyJump(two, 'n2', new Set(['0_0', '0_-1']))).toMatchObject({ index: 1, key: '2' });
  });

  it('reads the open questions of FINAL_MAP section 9 and the STAGE4 check list', () => {
    const root = scratch();
    const q = openQuestions(fs.readFileSync(path.join(root, 'harness/design/map/roads/FINAL_MAP.md'), 'utf8'));
    expect(q).toEqual([{ n: 1, question: '**The east end.** It runs on', recommendation: 'Keep it' }, { n: 2, question: '**M01** is 5.6 min', recommendation: 'Leave it' }]);
    expect(stage4Checks(fs.readFileSync(path.join(root, 'harness/design/map/STAGE4_GREY_TEST.md'), 'utf8')).map((c) => c.name)).toEqual(['Ground', 'Road slope']);
    fs.rmSync(root, { recursive: true, force: true });
  });

  it('the real design files give the 19 STAGE4 checks and the section 9 questions', () => {
    const s4 = stage4Checks(fs.readFileSync(path.join(REPO, 'harness/design/map/STAGE4_GREY_TEST.md'), 'utf8'));
    expect(s4.length).toBe(19);
    expect(openQuestions(fs.readFileSync(path.join(REPO, 'harness/design/map/roads/FINAL_MAP.md'), 'utf8')).length).toBeGreaterThanOrEqual(6);
    // every close look spot is a place of the grey list, on its first two pages
    const page = JSON.parse(fs.readFileSync(path.join(REPO, 'harness/data/greytest_page.json'), 'utf8'));
    const places = JSON.parse(fs.readFileSync(path.join(REPO, 'game/data/grey_fly_places.json'), 'utf8')).places;
    expect(page.spots.length).toBeGreaterThanOrEqual(10);
    expect(page.spots.length).toBeLessThanOrEqual(15);
    for (const s of page.spots) expect(flyJump(places, s.id)?.page, s.id).toBeLessThanOrEqual(2);
    expect(page.questions.length).toBe(6);
  });

  it('says checks are not run when checks.json is missing, and reads the shapes a runner may write', () => {
    expect(normalChecks(null)).toEqual({ present: false, rows: [] });
    const a = normalChecks({ made: 't', checks: [{ name: 'Ground', ok: true, detail: '0 cells' }, { id: 'slope', status: 'FAIL', fails: [1, 2] }] });
    expect(a.present).toBe(true);
    expect(a.ok).toBe(false);
    expect(a.rows).toEqual([{ name: 'Ground', id: null, ok: true, result: null, detail: '0 cells' }, { name: 'slope', id: 'slope', ok: false, result: null, detail: '2 listed' }]);
    // greytest.mjs --checks rows (P2-204): a deferred or report-only row keeps its result word and ok null
    expect(normalChecks({ ok: true, checks: [{ name: 'Trains', result: 'deferred', ok: null, detail: 'roads only' }] }).rows[0]).toMatchObject({ ok: null, result: 'deferred' });
    expect(normalChecks({ checks: { reach: { pass: true } } }).rows[0]).toMatchObject({ name: 'reach', ok: true });
  });

  it('keeps the newest owner record per drive', () => {
    const m = ownerDrives({ drives: [{ id: 'x', min: 10, at: '2026-11-17T01:00Z' }, { id: 'x', min: 12.34, at: '2026-11-17T02:00Z', vehicle: 'car' }, { min: 3 }] });
    expect([...m.values()]).toEqual([{ id: 'x', vehicle: 'car', km: null, min: 12.3, at: '2026-11-17T02:00Z', label: null }]);
  });

  it('builds the page data from the report files and changes when owner_drives.json changes', () => {
    const root = scratch();
    const d = greytestData(root);
    expect(d.play.steps[0].text).toBe('pick B (F8, M, then 2)');
    expect(d.spots[0]).toMatchObject({ id: 'b', name: 'B', jump: { key: '2' } });
    expect(d.drives.rows.map((r) => r.id)).toEqual(['loop01', 'loop02']);
    // known spots (P2-232): the fix task defaults to P2-234, the nearest fly place within 800 m is the jump
    expect(d.known.map((k) => [k.name, k.task, k.x, k.near?.id ?? null, k.near?.jump.key ?? null])).toEqual([['Ramp foot', 'P2-234', 290, 'b', '2'], ['Far wall', 'P2-235', 5000, null, null]]);
    expect(d.drives.rows[0].owner).toBeNull();
    expect(d.chase.rows.map((r) => [r.id, r.lapS, r.inTarget])).toEqual([['loop01', 90, true], ['loop02', null, null]]);
    expect(d.checks.present).toBe(false);
    expect(d.checks.expected.length).toBe(2);
    expect(d.questionsOpen.length).toBe(2);
    expect(d.files['owner_drives.json']).toBeNull();
    const before = d.stamp;
    put(root, 'harness/reports/greytest/owner_drives.json', { drives: [{ id: 'loop01', min: 2.5, km: 1.3, vehicle: 'car', at: '2026-11-17T06:00Z' }, { id: 'mine', min: 4, label: 'Home to work' }] });
    const d2 = greytestData(root);
    expect(d2.stamp).not.toBe(before);
    expect(d2.drives.rows[0].owner).toMatchObject({ min: 2.5, km: 1.3 });
    expect(d2.drives.ownerOnly.map((o) => o.id)).toEqual(['mine']);
    expect(d2.drives.ownerCount).toBe(2);
    put(root, 'harness/reports/greytest/checks.json', { checks: [{ name: 'Ground', ok: true }] });
    expect(greytestData(root).checks).toMatchObject({ present: true, rows: [{ name: 'Ground', ok: true }] });
    fs.rmSync(root, { recursive: true, force: true });
  });

  it('writes one inbox line per answered question, word for word, with source greytest', () => {
    const qs = ['Q1?', 'Q2?', 'Q3?', 'Q4?', 'Q5?', 'Q6?'];
    const lines = answerLines(['Too long, by 3 min', ' Yes: AIIMS to Hauz Khas ', 'Pushta Road', 'no', 'a bit', 'the Metro'], qs, { now: 'T', idBase: 'x' });
    expect(lines.length).toBe(6);
    expect(lines[1]).toEqual({ id: 'mx2', ts: 'T', text: 'Grey test, question 2 of 6 (Q2?): Yes: AIIMS to Hauz Khas', source: 'greytest', question: 2, questionText: 'Q2?', answer: 'Yes: AIIMS to Hauz Khas' });
    expect(answerLines(['a', '', '', '', '', ''], qs).length).toBe(1);
    expect(() => answerLines(['', '', '', '', '', ''], qs)).toThrow(/empty/);
    expect(() => answerLines(['a'], qs)).toThrow(/6 answers/);
  });

  it('serves the page, takes the six answers into the inbox and shows them back', async () => {
    const root = scratch();
    const dash = fs.mkdtempSync(path.join(os.tmpdir(), 'greydash-'));
    fs.writeFileSync(path.join(dash, 'greytest.html'), '<title>Grey test</title>');
    const inbox = path.join(root, 'inbox.jsonl');
    fs.writeFileSync(inbox, JSON.stringify({ id: 'm0', ts: 'T0', text: 'hello', source: 'terminal' }) + '\n');
    const h = greytestHandler(root, dash, { inbox: () => inbox, append: (lines) => lines.forEach((l) => fs.appendFileSync(inbox, JSON.stringify(l) + '\n')) });
    const server = http.createServer(async (req, res) => { if (!(await h(req, res, new URL(req.url, 'http://x')))) { res.writeHead(404); res.end(); } });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    const base = `http://127.0.0.1:${server.address().port}`;
    try {
      expect(await (await fetch(`${base}/greytest`)).text()).toContain('Grey test');
      const six = ['Felt right', 'No jump', 'Pushta Road', 'Never lost', 'No', 'A wall at ITO'];
      const r = await fetch(`${base}/api/greytest/answers`, { method: 'POST', body: JSON.stringify({ answers: six }) });
      expect(r.status).toBe(200);
      expect((await r.json()).written).toBe(6);
      const rows = fs.readFileSync(inbox, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((m) => m.source === 'greytest');
      expect(rows.map((m) => m.answer)).toEqual(six);
      const d = await (await fetch(`${base}/api/greytest`)).json();
      expect(d.answers.map((a) => [a.q, a.answer])).toEqual(six.map((a, i) => [i + 1, a]));
      expect(readAnswers(inbox).length).toBe(6);
      const bad = await fetch(`${base}/api/greytest/answers`, { method: 'POST', body: JSON.stringify({ answers: ['', '', '', '', '', ''] }) });
      expect(bad.status).toBe(400);
    } finally {
      server.close();
      fs.rmSync(root, { recursive: true, force: true });
      fs.rmSync(dash, { recursive: true, force: true });
    }
  });
});
