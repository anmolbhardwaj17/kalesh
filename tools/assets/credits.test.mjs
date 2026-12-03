// P2-828: every CC-BY asset has its line in game/data/credits.json. Pure checks on fixtures, then the real files of
// this checkout (read only). Well under 5 s.
import { describe, it, expect } from 'vitest';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { creditProblems, creditLineFor, isCcByText, isPlainCcBy, loadCreditInputs, CREDITS_FILE } from './credits_lib.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PAGE = 'https://sketchfab.com/3d-models/bollard-0123';
const LINE = { id: 'prop_bollard', text: 'Bollard model by Someone (Sketchfab)', licence: 'CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)', source: PAGE };
const CREDITS = { lines: [LINE] };
const kind = (id, licence, sourceUrl = null, extra = {}) => ({ id, licence, sourceUrl, ...extra });
const ids = (r) => r.map((p) => p.id);

describe('CC-BY credit lines (P2-828)', () => {
  it('reads CC-BY licence texts, and not SA, NC or ND', () => {
    for (const t of ['CC-BY-4.0', 'CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)', 'cc-by', 'CC0 or CC-BY per style']) expect(isCcByText(t)).toBe(true);
    for (const t of ['CC0-1.0', 'own code (project)', 'own work (project)', 'CC-BY-SA-4.0', 'CC BY-NC 4.0', '', null]) expect(isCcByText(t)).toBe(false);
    expect(isPlainCcBy('CC-BY-4.0')).toBe(true);
    expect(isPlainCcBy('CC0 or CC-BY per style (game/data/people/hair.json)')).toBe(false);
  });

  it('a library entry with a CC-BY licence and no credits line fails with its id; CC0 and own work pass', () => {
    const library = { kinds: [kind('road_bollard', 'CC-BY-4.0', 'https://sketchfab.com/3d-models/other-9'), kind('cc0_bin', 'CC0-1.0', 'https://polyhaven.com/a/bin'), kind('code_gate', 'own code (project)')] };
    const r = creditProblems({ library, credits: CREDITS });
    expect(ids(r)).toEqual(['road_bollard']);
    expect(r[0].problem).toMatch(/CC-BY licence "CC-BY-4.0" with no CC-BY line in game\/data\/credits.json: add one whose source names https:\/\/sketchfab.com\/3d-models\/other-9/);
    // CC0 and own work only: nothing to credit, nothing refused
    expect(creditProblems({ library: { kinds: library.kinds.slice(1) }, credits: { lines: [] } })).toEqual([]);
  });

  it('the line is found by source page (trailing slash and query ignored) or by the credit id the intake recorded', () => {
    const library = { kinds: [kind('a', 'CC-BY-4.0', `${PAGE}/?utm=x`), kind('b', 'CC-BY-4.0', null, { intake: { licence: 'CC-BY-4.0', sourceUrl: null, credit: 'prop_bollard' } })] };
    // b's kind row has no page and no credit, so it is named; its intake row (credit id) passes
    expect(creditProblems({ library, credits: CREDITS }).map((p) => `${p.id} ${p.where}`)).toEqual([`b harness/data/asset_library.json kind`]);
    expect(creditLineFor({ credit: 'prop_bollard' }, CREDITS)?.id).toBe('prop_bollard');
    expect(creditLineFor({ url: PAGE }, CREDITS)?.id).toBe('prop_bollard');
  });

  it('a CC0 line does not credit a CC-BY asset, and a CC-BY line needs its text and source', () => {
    const cc0Line = { lines: [{ ...LINE, licence: 'CC0 1.0 Universal' }] };
    expect(ids(creditProblems({ library: { kinds: [kind('a', 'CC-BY-4.0', PAGE)] }, credits: cc0Line }))).toEqual(['a']);
    const bad = creditProblems({ library: { kinds: [] }, credits: { lines: [{ id: 'x', licence: 'CC BY 4.0', text: '', source: '' }] } });
    expect(bad).toEqual([{ id: 'x', where: CREDITS_FILE, problem: 'a CC-BY line needs text, source' }]);
    expect(ids(creditProblems({ library: { kinds: [] }, credits: { lines: {} } }))).toEqual(['(credits)']);
    // no credits file reads as no lines: nothing CC-BY passes, nothing else is refused
    expect(ids(creditProblems({ library: { kinds: [kind('a', 'CC-BY-4.0', PAGE), kind('b', 'CC0-1.0', PAGE)] }, credits: null }))).toEqual(['a']);
  });

  it('the intake record and the library folder asset.json are checked too', () => {
    const library = { kinds: [kind('k', 'own work (project)', null, { intake: { licence: 'CC-BY-4.0', sourceUrl: 'https://example.org/scan' } })] };
    const assetFiles = [{ file: 'game/assets/library/k2/asset.json', json: { kind: 'k2', licence: 'CC-BY-4.0', sourceUrl: 'https://example.org/k2' } }, { file: 'game/assets/library/k3/asset.json', json: { kind: 'k3', licence: 'CC0-1.0' } }];
    const r = creditProblems({ library, credits: CREDITS, assetFiles });
    expect(r.map((p) => `${p.id} ${p.where}`)).toEqual(['k harness/data/asset_library.json kind intake', 'k2 game/assets/library/k2/asset.json']);
  });

  it('a mixed CC0 and CC-BY licence names its per-item file; each CC-BY item needs a line naming its author', () => {
    const hair = 'game/data/people/hair.json';
    const lib = (licence) => ({ kinds: [kind('hair_x', licence, 'http://www.makehumancommunity.org/')] });
    const items = { [hair]: { styles: [{ id: 'm_slick', licence: 'CC-BY', author: 'Elvaerwyn' }, { id: 'f_bob', licence: 'CC0', author: 'MargaretToigo' }, { id: 'f_long', licence: 'CC-BY', author: 'punkduck' }] } };
    const credits = { lines: [{ id: 'mh_hair_elvaerwyn', text: 'Hair by Elvaerwyn (MakeHuman community)', licence: 'CC BY 4.0', source: 'http://www.makehumancommunity.org/node/2796' }] };
    expect(creditProblems({ library: lib('CC0 or CC-BY per style (game/data/people/hair.json licence and author)'), credits, itemFiles: items }).map((p) => `${p.id} ${p.where}`)).toEqual([`f_long ${hair}`]);
    expect(ids(creditProblems({ library: lib('CC0 or CC-BY, see the pack'), credits, itemFiles: {} }))).toEqual(['hair_x']);
    // an author named only inside another word does not count
    expect(creditLineFor({ author: 'duck' }, { lines: [{ ...credits.lines[0], text: 'Hair by punkduck' }] })).toBe(null);
  });

  it('this checkout: every CC-BY entry of the library, its folders and the people items has its credits line', () => {
    const inputs = loadCreditInputs(REPO);
    expect(inputs.credits?.lines?.length).toBeGreaterThan(0);
    expect(inputs.library.kinds.length).toBeGreaterThan(0);
    expect(Object.keys(inputs.itemFiles).sort()).toEqual(['game/data/people/hair.json', 'game/data/people/wardrobe.json']);
    expect(inputs.assetFiles.length).toBeGreaterThan(0);
    expect(creditProblems(inputs)).toEqual([]);
  });

  it('credits.json _doc says CC-BY lines are required (P2-028 reads it for the screen)', () => {
    const doc = loadCreditInputs(REPO).credits._doc;
    expect(doc).toMatch(/CC-BY/);
    expect(doc).toMatch(/required/i);
    expect(doc).toMatch(/P2-028/);
  });
});
