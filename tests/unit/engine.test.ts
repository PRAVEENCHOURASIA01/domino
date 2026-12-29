import { describe, expect, it } from 'vitest';
import {
  applyFix, attack, chain, chooseFixes, explainLock, impact, lockout, lockWaves, smallestDoors,
  type Fix, type Graph, type Scenarios,
} from '../../src/engine';
import data from '../../src/engine/fixtures/ananya.json';
import expected from '../../src/engine/fixtures/ananya.expected.json';

const graph = { nodes: data.nodes } as Graph;
const fixes = data.fixes as Fix[];
const scenarios: Scenarios = { attack: data.attack, lockout: data.lockout };

function report(g: Graph) {
  return {
    attack: Object.fromEntries(
      Object.entries(scenarios.attack).map(([id, taken]) => {
        const { count, points, waves } = attack(g, taken);
        return [id, { count, points, waves }];
      }),
    ),
    lockout: Object.fromEntries(
      Object.entries(scenarios.lockout).map(([id, lost]) => {
        const { count, points, accounts } = lockout(g, lost);
        return [id, { count, points, accounts }];
      }),
    ),
    impact: impact(g, scenarios),
  };
}

describe('exact results for Ananya', () => {
  const plan = chooseFixes(graph, fixes, scenarios);

  it('locks nothing when nothing is lost', () => {
    expect(lockout(graph, []).accounts).toEqual(expected.baselineLocked);
  });
  it('matches every number before the fixes', () => expect(report(graph)).toEqual(expected.before));
  it('picks the three fixes, in order, with their gains', () => {
    expect(plan.chosen.map((c) => c.fix.id)).toEqual(expected.topFixes);
    expect(plan.chosen.map((c) => c.gain)).toEqual(expected.topFixGains);
  });
  it('rejects the fixes that would lock her out', () => {
    expect(Object.fromEntries(plan.rejected.map((r) => [r.fix.id, r.wouldLock]))).toEqual(expected.rejectedFixes);
  });
  it('matches every number after the fixes', () => expect(report(plan.after)).toEqual(expected.after));
  it.each(Object.entries(expected.smallestDoors))('finds the smallest ways into %s', (account, doors) => {
    const tidy = (sets: string[][]) => sets.map((s) => [...s].sort()).sort((a, b) => a.join().localeCompare(b.join()));
    expect(tidy(smallestDoors(graph, account))).toEqual(tidy(doors));
  });
  it('does not change the graph it was given', () => {
    const copy = structuredClone(graph);
    for (const fix of fixes) applyFix(graph, fix);
    expect(graph).toEqual(copy);
  });
});

describe('explanations', () => {
  it('gives the chain behind each fallen account', () => {
    const run = attack(graph, ['sim']);
    expect(chain(graph, run.closure, 'registrar')).toEqual(['sim', 'yahoo', 'gmail', 'registrar']);
    expect(chain(graph, run.closure, 'amazon')).toEqual(['sim', 'amazon']);
  });
  it('finds the Gmail and Bitwarden loop', () => {
    const run = lockout(graph, scenarios.lockout.phone_lost!);
    expect(explainLock(graph, run.closure, 'gmail').loop).toEqual(['gmail', 'codes:gmail', 'bitwarden']);
    expect(explainLock(graph, run.closure, 'bitwarden').loop).toEqual(['bitwarden', 'gmail', 'codes:gmail']);
    expect(explainLock(graph, run.closure, 'whatsapp')).toEqual({
      blocked: [['sim'], ['phone']], missing: ['phone', 'sim'], loop: null,
    });
  });
  it('tells the lost phone story in order, with the loop shutting before what hangs off it', () => {
    const run = lockout(graph, scenarios.lockout.phone_lost!);
    const { waves } = lockWaves(graph, run.closure);
    expect(waves).toEqual([
      ['digilocker', 'github', 'netbanking', 'upi', 'whatsapp', 'yahoo'],
      ['vercel'],
      ['bitwarden', 'gmail'],
      ['amazon', 'instagram', 'linkedin', 'netflix', 'registrar', 'spotify'],
    ]);
  });
  it('shows two accounts that only recover each other as locked', () => {
    const pair: Graph = {
      nodes: ['a', 'b'].map((id) => ({
        id, kind: 'account', label: id, importance: 1, held: false,
        paths: [{ needs: [id === 'a' ? 'b' : 'a'], certainty: 'sure' }],
      })),
    };
    const run = lockout(pair, []);
    expect(run.accounts).toEqual(['a', 'b']);
    expect(explainLock(pair, run.closure, 'a').loop).toEqual(['a', 'b']);
  });
});
