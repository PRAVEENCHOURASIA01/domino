import { describe, expect, it } from 'vitest';
import { catalog } from '../../src/catalog';
import { sampleMap } from '../../src/data/sample';
import { applyFix, lockout, type Graph } from '../../src/engine';
import expected from '../../src/engine/fixtures/ananya.expected.json';
import { addAccount, buildMap, makeDrafts, removeNode, surroundingsOf, surroundingsOfMap, usualChoice, type Answers, type ImportRow } from '../../src/model/build';
import { chainLabels, lockStory, mainLoop, run, unconfirmed } from '../../src/model/explain';
import { checklist, countFor, fixReport } from '../../src/model/fixes';
import { scenariosFor } from '../../src/model/scenarios';

const answers = (more: Partial<Answers> = {}): Answers => ({
  sims: ['My Jio SIM'], emails: [{ service: 'google', name: 'asha@gmail.com' }], authenticator: true,
  place: { service: 'bitwarden', name: 'Bitwarden' }, extras: [], ...more,
});
const row = (service: string, username = 'asha@gmail.com'): ImportRow => ({ service, site: catalog.find((s) => s.id === service)!.domains[0]!, username });
const paths = (graph: Graph, id: string) => graph.nodes.find((n) => n.id === id)!.paths;

describe('the sample, as the app sees it', () => {
  const map = sampleMap();
  const scenarios = scenariosFor(map);
  const at = (id: string) => scenarios.find((s) => s.id === id)!;

  it('shows the same counts as the engine test data', () => {
    for (const s of scenarios) {
      const want = (expected.before[s.mode] as Record<string, { count: number }>)[s.id]!.count;
      expect(run(map.graph, s)).toMatchObject({ count: want, total: 15 });
      expect(run(map.graph, s).waves.flat()).toHaveLength(want);
    }
  });
  it('explains the chain, the loop and a plain lockout in words', () => {
    const stolen = run(map.graph, at('sim_stolen'));
    expect(chainLabels(map.graph, stolen, 'registrar')).toEqual(['SIM card', 'Old Yahoo mail', 'Gmail', 'Domain registrar']);
    const lost = run(map.graph, at('phone_lost'));
    expect(mainLoop(map.graph, lost)).toBe('Gmail backup codes are inside Bitwarden, and Bitwarden needs Gmail.');
    expect(lockStory(map.graph, lost, 'whatsapp').sentence).toBe('SIM card and Phone are lost.');
    expect(lockStory(map.graph, lost, 'vercel').sentence).toBe('GitHub is locked too.');
    expect(lockStory(map.graph, lost, 'yahoo').sentence).toBe('SIM card is lost, and Old Yahoo password is forgotten.');
  });
  it('proves each fix with before and after counts', () => {
    const report = fixReport(map, scenarios);
    expect(report.cards.map((c) => [c.fix.id, ...c.changes.map((x) => `${x.scenario.id} ${x.before}→${x.after}`)])).toEqual([
      ['gmail_codes_paper', 'phone_lost 15→7'],
      ['github_codes', 'phone_lost 7→5', 'phone_lost_new_sim 2→0'],
      ['gmail_drop_yahoo', 'sim_stolen 9→6'],
    ]);
    expect(report.rejected.map((r) => [r.fix.id, r.when?.id])).toEqual([['registrar_2fa', 'phone_lost_new_sim'], ['yahoo_drop_sim', undefined]]);
  });
});

describe('building a map from answers', () => {
  it('merges the export with the answers and puts the most important first', () => {
    const drafts = makeDrafts(answers(), [row('netflix'), row('google'), row('github'), { site: 'shop.com', username: 'a' }, { site: 'shop.com', username: 'A' }]);
    expect(drafts.map((d) => d.id)).toEqual(['google', 'bitwarden', 'github', 'shop.com', 'netflix']);
  });

  it('reaches saved passwords through the place the file came from', () => {
    const map = buildMap(answers(), makeDrafts(answers(), [row('netflix')]), {});
    expect(paths(map.graph, 'vault:netflix')).toEqual([{ needs: ['bitwarden'], certainty: 'sure' }]);
    const s = scenariosFor(map).find((x) => x.id === 'hacked:bitwarden')!;
    expect(run(map.graph, s).waveOf.netflix).toBe(1);
  });

  it('turns ticked paths into sure ones and removes unticked ones', () => {
    const a = answers();
    const drafts = makeDrafts(a, []);
    const google = drafts.find((d) => d.id === 'google')!;
    const around = surroundingsOf(a, drafts);
    const guess = buildMap(a, drafts, {});
    expect(guess.info.google!.confirmed).toBe(false);
    expect(paths(guess.graph, 'google').some((p) => p.certainty === 'maybe')).toBe(true);

    const map = buildMap(a, drafts, { google: { ...usualChoice(google, around), ticked: [0, 5] } });
    expect(map.info.google!.confirmed).toBe(true);
    expect(paths(map.graph, 'google')).toEqual([{ needs: ['know:google', 'sim'], certainty: 'sure' }, { needs: ['phone'], certainty: 'sure' }]);
  });

  it('says when a result leans on settings nobody has checked', () => {
    const a = answers();
    const drafts = makeDrafts(a, [row('netflix')]);
    const around = surroundingsOf(a, drafts);
    const all = Object.fromEntries(drafts.map((d) => [d.id, usualChoice(d, around)]));
    expect(unconfirmed(buildMap(a, drafts, {}), buildMap(a, drafts, {}).graph, 'netflix')).toBe(true);
    expect(unconfirmed(buildMap(a, drafts, all), buildMap(a, drafts, all).graph, 'netflix')).toBe(false);
    delete all.google;
    expect(unconfirmed(buildMap(a, drafts, all), buildMap(a, drafts, all).graph, 'netflix')).toBe(true);
  });

  it('never drains an Indian bank or UPI app with a stolen SIM alone', () => {
    const ids = ['gpay', 'phonepe', 'paytm', 'bhim', 'indianbank'];
    const a = answers({ extras: ids });
    const drafts = makeDrafts(a, []);
    const around = surroundingsOf(a, drafts);
    for (const choices of [{}, Object.fromEntries(drafts.map((d) => [d.id, usualChoice(d, around)]))]) {
      const map = buildMap(a, drafts, choices);
      const out = run(map.graph, scenariosFor(map).find((s) => s.id === 'stolen:sim')!);
      for (const id of ids) expect(out.waveOf[id]).toBeUndefined();
    }
  });

  it('works without a SIM, email or authenticator', () => {
    const a = answers({ sims: [], emails: [], authenticator: false, place: undefined, extras: ['whatsapp', 'github'] });
    const map = buildMap(a, makeDrafts(a, []), {});
    expect(paths(map.graph, 'whatsapp')).toEqual([{ needs: ['phone'], certainty: 'maybe' }]);
    expect(paths(map.graph, 'github')).toEqual([]);
    expect(() => scenariosFor(map).map((s) => run(map.graph, s))).not.toThrow();
  });

  it('refers only to nodes that exist, for every service in the catalog', () => {
    const a = answers({ sims: ['A', 'B'], emails: [{ service: 'google', name: 'G' }, { service: 'yahoo', name: 'Y' }], extras: catalog.map((s) => s.id) });
    const drafts = makeDrafts(a, []);
    const around = surroundingsOf(a, drafts);
    const everything = Object.fromEntries(drafts.map((d) => [d.id, { ...usualChoice(d, around), ticked: Array.from({ length: 10 }, (_, i) => i), codes: 'place' as const }]));
    for (const choices of [{}, everything]) {
      const { graph } = buildMap(a, drafts, choices);
      const ids = new Set(graph.nodes.map((n) => n.id));
      expect(ids.size).toBe(graph.nodes.length);
      for (const n of graph.nodes) for (const p of n.paths) for (const need of p.needs) expect(ids.has(need), `${n.id} needs ${need}`).toBe(true);
    }
  });
});

describe('editing', () => {
  it('adds an account by hand with the rest of the map in view', () => {
    const map = sampleMap();
    const around = surroundingsOfMap(map);
    const draft = { id: 'dropbox', service: 'dropbox', name: 'Dropbox', category: 'files' as const, importance: 4, origin: 'hand' as const };
    const next = addAccount(map, draft, usualChoice(draft, around), true, around);
    expect(paths(next.graph, 'dropbox')).toContainEqual({ needs: ['gmail'], certainty: 'sure' });
    expect(next.graph.nodes.filter((n) => n.kind === 'account')).toHaveLength(16);
  });
  it('removes an item with every way in that used it', () => {
    const next = removeNode(sampleMap(), 'yahoo');
    expect(JSON.stringify(next)).not.toContain('"yahoo"');
    expect(paths(next.graph, 'gmail')).toHaveLength(3);
    expect(() => fixReport(next, scenariosFor(next))).not.toThrow();
  });
});

describe('fixes for a person\'s own map', () => {
  const a = answers({ emails: [{ service: 'google', name: 'asha@gmail.com' }, { service: 'yahoo', name: 'secret-old@yahoo.com' }] });
  const drafts = makeDrafts(a, ['github', 'amazon', 'netflix', 'instagram', 'linkedin', 'dropbox'].map((s) => row(s)));
  const map = buildMap(a, drafts, {});
  const scenarios = scenariosFor(map);
  const report = fixReport(map, scenarios);

  it('finds three, each with a real change, and none that locks the person out', () => {
    expect(report.cards).toHaveLength(3);
    let graph = map.graph;
    for (const { fix, changes } of report.cards) {
      const after = applyFix(graph, fix);
      for (const c of changes) expect([countFor(graph, c.scenario), countFor(after, c.scenario)]).toEqual([c.before, c.after]);
      for (const s of [{ items: [] as string[] }, ...scenarios.filter((x) => x.mode === 'lockout')]) {
        const old = lockout(graph, s.items).accounts;
        for (const id of lockout(after, s.items).accounts) expect(old).toContain(id);
      }
      graph = after;
    }
  });
  it('rejects turning on two-factor without saving the codes', () => {
    expect(report.rejected.some((r) => r.fix.id.startsWith('two_factor:'))).toBe(true);
  });
  it('writes a checklist with no usernames or nicknames', () => {
    const text = checklist(report);
    expect(text).toContain('[ ] 1.');
    expect(text).not.toMatch(/@|asha|secret-old|Jio/);
  });
  it('stays quick with 340 accounts', () => {
    const many = makeDrafts(a, [...catalog.map((s) => row(s.id)), ...Array.from({ length: 300 }, (_, i) => ({ site: `s${i}.com`, username: 'asha@gmail.com' }))]);
    const big = buildMap(a, many, {});
    const start = performance.now();
    fixReport(big, scenariosFor(big));
    expect(performance.now() - start).toBeLessThan(3000);
  });
});
