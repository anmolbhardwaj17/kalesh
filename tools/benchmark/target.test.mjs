// P2-143: the target board logic (tools/benchmark/target.mjs): the schema check, the light of a view, the sign and its
// refusals, the frame status and the frames the board critic and the judge read. Pure: no files.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import * as T from './target.mjs';

const REPO = path.resolve(import.meta.dirname, '..', '..');
const game = (id, shot = '01', g = 'gta', extra = {}) => ({ id, kind: 'game', file: `harness/design/reference/games/${shot}_street_${g}.jpg`, game: g === 'gta' ? 'GTA V' : 'Watch Dogs 2', shot, why: 'craft bar', signed: null, ...extra });
const photo = (id, extra = {}) => ({ id, kind: 'photo', file: `harness/design/target/PD-01/${id}.jpg`, title: `${id}.jpg`, date: '2025-12-01', author: 'A', lic: 'CC0', source: 'https://commons.wikimedia.org/wiki/File:x.jpg', why: 'content', signed: null, ...extra });
const light = (p) => ({ frames: [game(`${p}_g1`), game(`${p}_g2`, '02', 'wd2'), photo(`${p}_p1`), photo(`${p}_p2`)] });
const board = () => ({ districts: [{ id: 'pd01', district: 'PD', street: 'market front', zones: ['PD-01'], areas: ['chandni_chowk_main'], lights: { day: light('d'), dusk: light('k'), night: light('n') } }] });
const ZONES = [{ id: 'PD-01', district: 'PD' }, { id: 'CP-01', district: 'CP' }];
const SIGN = { words: 'Yes, this is the bar', by: 'owner', date: '2026-11-18', sha: 'aa' };

describe('the light of a view', () => {
  it('maps the board times and hours to day, dusk and night', () => {
    expect(['day', 'afternoon', 'golden', 'dusk', 'night', undefined].map(T.lightOf)).toEqual(['day', 'day', 'dusk', 'dusk', 'night', 'day']);
    expect([6, 16.9, 17, 19.4, 19.5, 3, 5.4].map(T.lightOf)).toEqual(['day', 'day', 'dusk', 'dusk', 'night', 'night', 'night']);
    expect(T.lightOf('noon')).toBeNull();
    expect(T.lightOf(Number.NaN)).toBeNull();
  });
});

describe('the board check', () => {
  it('passes the real board with every file on this machine (photos committed, game frames in the main checkout)', () => {
    const b = JSON.parse(fs.readFileSync(path.join(REPO, 'harness/data/target_board.json'), 'utf8'));
    const zones = JSON.parse(fs.readFileSync(path.join(REPO, 'harness/data/zones.json'), 'utf8')).zones;
    expect(T.checkBoard(b, { zones })).toEqual([]);
    // the first entry is the golden street PD-01 in day, dusk and night (only the owner signs, or the orchestrator with his words)
    expect(b.districts[0]).toMatchObject({ district: 'PD', zones: ['PD-01'] });
    for (const l of T.LIGHTS) {
      const f = b.districts[0].lights[l].frames;
      expect(f.filter((x) => x.kind === 'game').length, l).toBeGreaterThanOrEqual(2);
      // P2-146: content frames show Netaji Subhash Marg; Chandni Chowk frames only for the one view down the Chowk
      expect(f.filter((x) => x.kind === 'photo' || x.kind === 'owner').length, l).toBeGreaterThanOrEqual(1);
      expect(f.filter((x) => x.view === 'chowk_from_crossing').length, l).toBeLessThanOrEqual(1);
    }
    // a frame is unsigned, or signed by the owner (his click) or by the orchestrator with his relayed words and the inbox
    // message they came in (PD-01 was signed so on 2026-11-18, commit c3a4dc5d)
    for (const x of T.allFrames(b)) {
      const sg = x.frame.signed;
      if (sg === null) continue;
      expect(['owner', 'orchestrator'], x.frame.id).toContain(sg.by);
      expect(sg.words, x.frame.id).toBeTruthy();
      expect(sg.sha256, x.frame.id).toMatch(/^[0-9a-f]{64}$/);
      if (sg.by === 'orchestrator') expect(sg.inbox, x.frame.id).toBeTruthy();
    }
    // the photos are committed and dated
    for (const x of T.allFrames(b).filter((y) => y.frame.kind === 'photo')) expect(fs.existsSync(path.join(REPO, x.frame.file)), x.frame.file).toBe(true);
  });
  it('a good board has no problems; files are checked only when exists is given', () => {
    expect(T.checkBoard(board(), { zones: ZONES })).toEqual([]);
    expect(T.checkBoard(board(), { exists: (f) => !f.includes('_wd2') }).filter((p) => p.includes('not on this machine')).length).toBe(3);
  });
  it('refuses a missing list, a bad entry, a zone of another district and too few or too many frames', () => {
    expect(T.checkBoard(null)).toEqual(['target_board.json has no districts list']);
    expect(T.checkBoard({ districts: [] })).toEqual(['target_board.json has no districts list']);
    const b = board();
    b.districts.push({ ...board().districts[0], district: 'pd', zones: ['CP-01', 'XX-99'], street: ' ' });
    b.districts[0].lights.day.frames.push(game('d_g3', '31'), game('d_g4', '03'));
    b.districts[0].lights.night.frames = b.districts[0].lights.night.frames.filter((f) => f.kind !== 'photo').slice(0, 1);
    const p = T.checkBoard(b, { zones: ZONES }).join('\n');
    expect(p).toContain('entry pd01: listed twice');
    expect(p).toContain('district must be the two letter district code');
    expect(p).toContain('street (the street type in words) is empty');
    expect(p).toContain('zone CP-01 is in district CP, not pd');
    expect(p).toContain('zone XX-99 is not in harness/data/zones.json');
    expect(p).toContain('entry pd01 day: 4 game frames, wants 2 to 3');
    expect(p).toContain('entry pd01 night: 1 game frames, wants 2 to 3');
    expect(p).toContain('entry pd01 night: no content frame (a dated photo or an owner photo)');
    expect(p).toContain('frame id used twice');
  });
  it('wants 2 content frames a light, or 1 with a wanted line; one frame per light per named view (P2-146)', () => {
    const b = board();
    b.districts[0].lights.dusk.frames = b.districts[0].lights.dusk.frames.filter((f) => f.id !== 'k_p2');
    expect(T.checkBoard(b).join()).toContain('entry pd01 dusk: 1 content frame; 2 or more, or a wanted line naming the missing photo');
    b.districts[0].lights.dusk.wanted = 'a dated dusk photo of the main road';
    expect(T.checkBoard(b)).toEqual([]);
    expect(T.boardPage(b).districts[0].lights[1].wanted).toBe('a dated dusk photo of the main road');
    const [, , p1, p2] = b.districts[0].lights.day.frames;
    p1.view = 'chowk_from_crossing';
    expect(T.checkBoard(b)).toEqual([]);
    expect(T.boardPage(b).districts[0].lights[0].frames[2].view).toBe('chowk_from_crossing');
    p2.view = 'chowk_from_crossing';
    expect(T.checkBoard(b).join()).toContain('entry pd01 day: 2 frames for the view chowk_from_crossing, at most 1');
    p2.view = 'Bad View';
    expect(T.checkBoard(b).join()).toContain('frame d_p2: view must be a view name');
  });
  it('lets a light stay empty only with an open reason; refuses an unknown light', () => {
    const b = board();
    b.districts[0].lights.night = { frames: [] };
    expect(T.checkBoard(b).join()).toContain('entry pd01 night: no frames and no open reason');
    b.districts[0].lights.night = { open: 'no dated night photo yet' };
    expect(T.checkBoard(b)).toEqual([]);
    b.districts[0].lights.noon = { frames: [] };
    expect(T.checkBoard(b).join()).toContain('light noon is not one of day, dusk, night');
    delete b.districts[0].lights.dusk;
    expect(T.checkBoard(b).join()).toContain('entry pd01: no dusk light');
  });
  it('refuses frames in the wrong place, of the wrong game or without their date, source, licence or why', () => {
    const b = board();
    const [g1, g2, p1, p2] = b.districts[0].lights.day.frames;
    g1.file = 'harness/reports/shots/x.png';
    g2.game = 'Hitman 2';
    g2.shot = '05';
    p1.date = '2025';
    p1.source = 'commons';
    p2.lic = '';
    p2.why = ' ';
    b.districts[0].lights.dusk.frames[0].kind = 'film';
    const p = T.checkBoard(b).join('\n');
    expect(p).toContain('frame d_g1: file "harness/reports/shots/x.png" is not where a game frame lives');
    expect(p).toContain('frame d_g2: game must be GTA V or Watch Dogs 2');
    expect(p).toContain('frame d_g2: file does not carry shot 05');
    expect(p).toContain('frame d_p1: a photo needs its date');
    expect(p).toContain('frame d_p1: a photo needs its source page');
    expect(p).toContain('frame d_p2: a photo needs its author and licence');
    expect(p).toContain('frame d_p2: the why line is empty');
    expect(p).toContain('frame k_g1: kind must be game, photo, owner, ours');
  });
  it('takes up to 4 owner photos a light from the gitignored owner folder, with his date and by owner (P2-146)', () => {
    const owner = (id, extra = {}) => ({ id, kind: 'owner', file: `harness/design/reference/owner/chandni_chowk_main/${id}.jpg`, title: id, date: '2026-11-18', by: 'owner', why: 'content now', signed: null, ...extra });
    const b = board();
    b.districts[0].lights.day.frames.push(owner('d_o1'), owner('d_o2'));
    expect(T.checkBoard(b)).toEqual([]);
    const t = T.targetOf(T.entriesOfZone(b, 'PD-01'), 'day');
    expect(t.owner.map((f) => [f.id, f.judgedFor, f.status])).toEqual([['d_o1', 'content', 'default'], ['d_o2', 'content', 'default']]);
    // an owner photo in a tracked folder, without his date, not by him, or a fifth in one light is refused
    b.districts[0].lights.day.frames.push(owner('d_o3', { file: 'harness/design/target/PD-01/owner/x.jpg' }), owner('d_o4', { date: '2026' }), owner('d_o5', { by: 'builder' }));
    const p = T.checkBoard(b).join('\n');
    expect(p).toContain('frame d_o3: file "harness/design/target/PD-01/owner/x.jpg" is not where a owner frame lives');
    expect(p).toContain('frame d_o4: an owner photo needs its date');
    expect(p).toContain('frame d_o5: an owner photo is by: owner (his upload), not builder');
    for (let i = 6; i <= 9; i++) b.districts[0].lights.day.frames.push(owner(`d_o${i}`));
    expect(T.checkBoard(b).join('\n')).toContain('entry pd01 day: 9 owner frames, wants 0 to 8');
    // a capture month is a date too
    expect(T.checkBoard({ districts: [{ ...board().districts[0], lights: { ...board().districts[0].lights, day: { frames: [...light('d').frames, owner('d_o1', { date: '2025-10' })] } } }] })).toEqual([]);
    // the owner signs his own photo like any frame
    expect(T.signFrame(board(), 'd_p1', SIGN).sign.by).toBe('owner');
  });
  it('refuses a sign that is not the owner\'s: no words, no date, a builder or a relay without the inbox message', () => {
    const b = board();
    const [g1, g2, p1, p2] = b.districts[0].lights.day.frames;
    g1.signed = { words: '', date: '2026-11-18', by: 'owner' };
    g2.signed = { words: 'ok', date: 'today', by: 'builder' };
    p1.signed = { words: 'ok', date: '2026-11-18', by: 'orchestrator' };
    p2.signed = { words: 'ok', date: '2026-11-18', by: 'orchestrator', inbox: 'm1' };
    const p = T.checkBoard(b).join('\n');
    expect(p).toContain("frame d_g1: a sign without the owner's words");
    expect(p).toContain('frame d_g2: a sign needs its date');
    expect(p).toContain("frame d_g2: signed by builder: only the owner's click or his relayed words sign");
    expect(p).toContain('frame d_p1: a relayed sign names the inbox message');
    expect(p).not.toContain('frame d_p2');
  });
});

describe('signing a frame', () => {
  it('the owner\'s click signs with his words, the date and the file hash; the input board is not changed', () => {
    const b = board();
    const r = T.signFrame(b, 'k_g1', SIGN);
    expect(r).toMatchObject({ entry: 'pd01', light: 'dusk', sign: { words: 'Yes, this is the bar', by: 'owner', date: '2026-11-18', sha256: 'aa' } });
    expect(T.allFrames(r.board).find((x) => x.frame.id === 'k_g1').frame.signed.words).toBe('Yes, this is the bar');
    expect(b.districts[0].lights.dusk.frames[0].signed).toBeNull();
    expect(T.checkBoard(r.board)).toEqual([]);
    // a second sign keeps the first in the history
    const r2 = T.signFrame(r.board, 'k_g1', { ...SIGN, words: 'still the bar', date: '2026-11-20' });
    expect(r2.frame.signed.words).toBe('still the bar');
    expect(r2.frame.history).toEqual([r.sign]);
  });
  it('refuses an unknown frame, empty or long words, a bad date, a frame not on this machine and any other signer', () => {
    const b = board();
    expect(() => T.signFrame(b, 'nope', SIGN)).toThrow('no frame nope on the target board');
    expect(() => T.signFrame(b, 'd_g1', { ...SIGN, words: '   ' })).toThrow("needs the owner's words");
    expect(() => T.signFrame(b, 'd_g1', { ...SIGN, words: 'x'.repeat(2001) })).toThrow('over 2000 characters');
    expect(() => T.signFrame(b, 'd_g1', { ...SIGN, date: '18/11/2026' })).toThrow('is not YYYY-MM-DD');
    expect(() => T.signFrame(b, 'd_g1', { ...SIGN, sha: null })).toThrow('is not on this machine; the owner signs a frame he can see');
    for (const by of ['builder', 'verifier', 'look-judge', 'critic', undefined]) expect(() => T.signFrame(b, 'd_g1', { ...SIGN, by }), String(by)).toThrow(/cannot sign/);
  });
  it('a relay needs the inbox message, and the message must hold his words (case, quotes and punctuation aside)', () => {
    const b = board();
    const messages = [{ id: 'm1', text: 'The dusk GTA one, "yes this is the bar." Sign it.' }, { id: 'm2', text: 'looks nice' }];
    const relay = { ...SIGN, by: 'orchestrator', messages };
    expect(() => T.signFrame(b, 'k_g1', relay)).toThrow('names the inbox message');
    expect(() => T.signFrame(b, 'k_g1', { ...relay, inbox: 'm9' })).toThrow('no inbox message m9');
    expect(() => T.signFrame(b, 'k_g1', { ...relay, inbox: 'm2' })).toThrow('does not hold the words');
    const r = T.signFrame(b, 'k_g1', { ...relay, inbox: 'm1', words: 'Yes, this is the bar' });
    expect(r.sign).toMatchObject({ by: 'orchestrator', inbox: 'm1' });
    expect(T.frameStatus(r.frame, 'aa').text).toBe('signed by the owner 2026-11-18 (his words, relayed)');
  });
  it('a frame is default until signed, and a signed frame whose file changed is not signed any more', () => {
    const f = board().districts[0].lights.day.frames[0];
    expect(T.frameStatus(f)).toEqual({ status: 'default', text: 'default, not signed' });
    const s = T.signFrame(board(), f.id, SIGN).frame;
    expect(T.frameStatus(s, 'aa').status).toBe('signed');
    expect(T.frameStatus(s, null).status).toBe('signed');
    expect(T.frameStatus(s, 'bb')).toEqual({ status: 'changed', text: T.CHANGED });
  });
});

describe('the frames the critic and the judge read', () => {
  it('a board view gets the game frames of its area and light, signed first, only those on this machine', () => {
    const b = T.signFrame(board(), 'n_g2', SIGN).board;
    const fr = T.viewTargetFrames({ id: 'v', area: 'chandni_chowk_main', time: 'night' }, b, { shaOf: () => 'aa' });
    expect(fr.map((f) => [f.target.id, f.target.status, f.num, f.game])).toEqual([['n_g2', 'signed', '02', 'Watch Dogs 2'], ['n_g1', 'default', '01', 'GTA V']]);
    expect(fr[0]).toMatchObject({ file: '02_street_wd2.jpg', path: 'harness/design/reference/games/02_street_wd2.jpg' });
    expect(T.viewTargetFrames({ area: 'chandni_chowk_main', time: 22 }, b, { exists: (f) => f.includes('_gta') }).map((f) => f.target.id)).toEqual(['n_g1']);
    expect(T.viewTargetFrames({ area: 'janpath', time: 'day' }, b)).toEqual([]);
    expect(T.viewTargetFrames({ area: 'chandni_chowk_main', time: 'noon' }, b)).toEqual([]);
    expect(T.viewTargetFrames({ time: 'day' }, b)).toEqual([]);
  });
  it('a zone gets its entries; a light lists game, photo and ours frames with what each is judged for', () => {
    const b = board();
    expect(T.entriesOfZone(b, 'PD-01').map((e) => e.id)).toEqual(['pd01']);
    expect(T.entriesOfZone(b, 'CP-01')).toEqual([]);
    const t = T.targetOf(T.entriesOfZone(b, 'PD-01'), 'day');
    expect([t.game.length, t.photo.length, t.ours.length]).toEqual([2, 2, 0]);
    expect(t.game[0]).toMatchObject({ judgedFor: 'craft', status: 'default', statusText: 'default, not signed', entry: 'pd01', light: 'day' });
    expect(t.photo[0].judgedFor).toBe('content');
  });
  it('the page data counts frames, signs and files not on this machine', () => {
    const b = T.signFrame(board(), 'd_p1', SIGN).board;
    const p = T.boardPage(b, { exists: (f) => !f.includes('_wd2'), shaOf: () => 'aa' });
    expect(p.counts).toEqual({ frames: 12, signed: 1, missing: 3 });
    const day = p.districts[0].lights[0];
    expect(day.light).toBe('day');
    expect(day.frames.map((f) => [f.id, f.status, f.onDisk])).toEqual([['d_g1', 'default', true], ['d_g2', 'default', false], ['d_p1', 'signed', true], ['d_p2', 'default', true]]);
    expect(day.frames[0].src).toBe('/tfile/d_g1');
  });
});
