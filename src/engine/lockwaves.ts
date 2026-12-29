import { byId, counts, indexNodes, type Closure } from './closure';
import type { Graph } from './types';

export interface LockWaves {
  /** Accounts only, in the order they shut, with empty waves dropped. */
  waves: string[][];
  /** Every node that can't be reached → the round it shut in. Missing starting items are round 0. */
  shutAt: Map<string, number>;
}

/**
 * The order in which a lockout spreads. This only decides how a result is told; which accounts
 * are locked comes from `lockout`.
 *
 * A node shuts once every sure path to it needs something that is already gone. When nothing
 * else shuts that way, what is left is waiting on itself, so the innermost loops shut together.
 */
export function lockWaves(graph: Graph, result: Closure): LockWaves {
  const nodes = indexNodes(graph);
  const shutAt = new Map<string, number>();
  const open = new Set<string>();
  for (const node of graph.nodes) {
    if (result.waveOf.has(node.id)) continue;
    if (node.kind !== 'account' && node.paths.length === 0) shutAt.set(node.id, 0);
    else open.add(node.id);
  }

  const unmet = new Map<string, string[][]>();
  for (const id of open) {
    const paths = nodes.get(id)!.paths.filter((p) => counts(p, 'lockout'));
    unmet.set(id, paths.map((p) => p.needs.filter((need) => !result.waveOf.has(need))));
  }
  const gone = (need: string): boolean => shutAt.has(need) || !nodes.has(need);

  const waves: string[][] = [];
  for (let round = 1; open.size > 0; round++) {
    let shut = [...open].filter((id) => unmet.get(id)!.every((needs) => needs.some(gone)));
    if (shut.length === 0) shut = innerLoops(open, unmet, gone);
    for (const id of shut) {
      shutAt.set(id, round);
      open.delete(id);
    }
    const accounts = shut.filter((id) => nodes.get(id)!.kind === 'account').sort(byId);
    if (accounts.length > 0) waves.push(accounts);
  }
  return { waves, shutAt };
}

/** Groups that wait only on each other, and on nothing else that is still undecided. */
function innerLoops(open: Set<string>, unmet: Map<string, string[][]>, gone: (id: string) => boolean): string[] {
  const reach = new Map<string, Set<string>>();
  for (const id of open) {
    const seen = new Set<string>();
    const todo = [id];
    while (todo.length > 0) {
      for (const needs of unmet.get(todo.pop()!)!) {
        if (needs.some(gone)) continue;
        for (const need of needs) {
          if (!seen.has(need)) {
            seen.add(need);
            todo.push(need);
          }
        }
      }
    }
    reach.set(id, seen);
  }
  return [...open].filter((id) => [...reach.get(id)!].every((other) => reach.get(other)!.has(id)));
}
