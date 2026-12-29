import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  attack, chain, chooseFixes, closure, explainLock, lockout, lockWaves, newLockouts, smallestDoors,
  type Fix, type FixOp, type Graph, type GraphNode, type Mode, type NodeKind, type Scenarios,
} from '../../src/engine';

/** The obvious version: look at every path again in every round. Kept only to check the fast one. */
function simpleClosure(start: string[], graph: Graph, mode: Mode): string[][] {
  const have = new Set(start.filter((id) => graph.nodes.some((n) => n.id === id)));
  const waves: string[][] = [];
  for (;;) {
    const added = graph.nodes
      .filter((n) => !have.has(n.id))
      .filter((n) => n.paths.some((p) => (mode === 'attack' || p.certainty === 'sure') && p.needs.every((x) => have.has(x))))
      .map((n) => n.id);
    if (added.length === 0) return waves;
    added.forEach((id) => have.add(id));
    waves.push(added.sort());
  }
}

const ids = Array.from({ length: 12 }, (_, i) => `n${String(i).padStart(2, '0')}`);
// "ghost" is never in the graph, so paths that need it can never be used.
const need = fc.constantFrom(...ids, 'ghost');
const needs = fc.array(need, { maxLength: 3 });
const path = fc.record({ needs, certainty: fc.constantFrom('sure' as const, 'maybe' as const) });

const graphs: fc.Arbitrary<Graph> = fc.integer({ min: 1, max: ids.length }).chain((size) =>
  fc.tuple(
    ...ids.slice(0, size).map((id) =>
      fc
        .record({
          kind: fc.constantFrom<NodeKind>('thing', 'known', 'stored', 'account', 'account', 'account'),
          importance: fc.integer({ min: 1, max: 5 }),
          held: fc.boolean(),
          paths: fc.array(path, { maxLength: 4 }),
        })
        .map((n): GraphNode => ({
          id, label: id, ...n,
          importance: n.kind === 'account' ? n.importance : 0,
          held: n.kind !== 'account' && n.held,
        })),
    ),
  ).map((nodes) => ({ nodes })),
);
const starts = fc.uniqueArray(fc.constantFrom(...ids), { maxLength: 5 });
const modes = fc.constantFrom<Mode>('attack', 'lockout');
const ops: fc.Arbitrary<FixOp> = fc.oneof(
  fc.record({ op: fc.constant('removePath' as const), node: need, needs }),
  fc.record({ op: fc.constant('addPath' as const), node: need, needs }),
  fc.record({ op: fc.constant('setPaths' as const), node: need, paths: fc.array(needs, { maxLength: 3 }) }),
  fc.record({ op: fc.constant('hold' as const), node: fc.constantFrom('paper1', 'paper2') }),
);
const fixLists: fc.Arbitrary<Fix[]> = fc
  .array(fc.record({ minutes: fc.integer({ min: 1, max: 20 }), ops: fc.array(ops, { minLength: 1, maxLength: 3 }) }), { maxLength: 6 })
  .map((list) => list.map((f, i) => ({ id: `fix${i}`, label: `fix${i}`, ...f })));
const scenarioSets: fc.Arbitrary<Scenarios> = fc.record({
  attack: fc.record({ a1: starts, a2: starts }),
  lockout: fc.record({ l1: starts, l2: starts }),
});
const runs = { numRuns: 1000 };

describe('properties on random graphs, cycles included', () => {
  it('the fast and simple versions give the same waves', () => {
    fc.assert(fc.property(graphs, starts, modes, (g, s, m) => {
      expect(closure(s, g, m).waves).toEqual(simpleClosure(s, g, m));
    }), runs);
  });

  it('starting with more never makes fewer accounts fall', () => {
    fc.assert(fc.property(graphs, starts, starts, (g, s, extra) => {
      const small = closure(s, g, 'attack').waveOf;
      const big = closure([...s, ...extra], g, 'attack').waveOf;
      for (const id of small.keys()) expect(big.has(id)).toBe(true);
    }), runs);
  });

  it('running closure on its own result adds nothing', () => {
    fc.assert(fc.property(graphs, starts, modes, (g, s, m) => {
      expect(closure(closure(s, g, m).waveOf.keys(), g, m).waves).toEqual([]);
    }), runs);
  });

  it('node order never changes a result', () => {
    const shuffled = graphs.chain((g) =>
      fc.tuple(fc.constant(g), fc.shuffledSubarray(g.nodes, { minLength: g.nodes.length }).map((nodes) => ({ nodes }))));
    fc.assert(fc.property(shuffled, starts, fixLists, scenarioSets, ([g, h], s, fixes, sc) => {
      const one = attack(g, s);
      const two = attack(h, s);
      expect(two.waves).toEqual(one.waves);
      for (const id of one.waves.flat()) expect(chain(h, two.closure, id)).toEqual(chain(g, one.closure, id));
      const lockOne = lockout(g, s);
      const lockTwo = lockout(h, s);
      expect(lockTwo.accounts).toEqual(lockOne.accounts);
      for (const id of lockOne.accounts) {
        expect(explainLock(h, lockTwo.closure, id)).toEqual(explainLock(g, lockOne.closure, id));
        expect(smallestDoors(h, id)).toEqual(smallestDoors(g, id));
      }
      const a = chooseFixes(g, fixes, sc);
      const b = chooseFixes(h, fixes, sc);
      expect([b.chosen, b.rejected]).toEqual([a.chosen, a.rejected]);
    }), { numRuns: 300 });
  });

  it('no recommended fix ever creates a new lockout', () => {
    fc.assert(fc.property(graphs, fixLists, scenarioSets, (g, fixes, sc) => {
      const plan = chooseFixes(g, fixes, sc);
      expect(newLockouts(g, plan.after, sc)).toEqual([]);
      for (const c of plan.chosen) expect(c.gain).toBeGreaterThan(0);
    }), runs);
  });

  it('every chain can really be followed, and every loop really is one', () => {
    fc.assert(fc.property(graphs, starts, (g, s) => {
      const run = attack(g, s);
      for (const id of run.waves.flat()) {
        const steps = chain(g, run.closure, id);
        expect(steps.at(-1)).toBe(id);
        const first = steps.filter((x) => run.closure.waveOf.get(x) === 0);
        expect(closure(first, g, 'attack').waveOf.has(id)).toBe(true);
      }
      const lock = lockout(g, s);
      for (const id of lock.accounts) {
        const loop = explainLock(g, lock.closure, id).loop;
        loop?.forEach((x, i) => {
          const next = loop[(i + 1) % loop.length]!;
          expect(g.nodes.find((n) => n.id === x)!.paths.some((p) => p.certainty === 'sure' && p.needs.includes(next))).toBe(true);
          expect(lock.closure.waveOf.has(x)).toBe(false);
        });
      }
    }), runs);
  });

  it('the order a lockout is told in covers exactly the locked accounts', () => {
    fc.assert(fc.property(graphs, starts, (g, s) => {
      const lock = lockout(g, s);
      const order = lockWaves(g, lock.closure);
      expect(order.waves.flat().sort()).toEqual(lock.accounts);
      for (const wave of order.waves) expect(wave.length).toBeGreaterThan(0);
    }), runs);
  });
});
