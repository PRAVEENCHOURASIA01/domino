import { byId, closure, indexNodes } from './closure';
import type { Graph } from './types';

/**
 * The smallest sets of starting items that make `account` fall. A starting item isn't an
 * account and has no paths of its own. Sets of 1, 2 and 3 are tried, and any set that
 * contains a smaller answer is skipped.
 */
export function smallestDoors(graph: Graph, account: string): string[][] {
  // Only things that could lead to this account matter, so walk backwards from it first.
  const nodes = indexNodes(graph);
  const behind = new Set([account]);
  for (const id of behind) {
    for (const path of nodes.get(id)?.paths ?? []) for (const need of path.needs) behind.add(need);
  }
  const part: Graph = { nodes: graph.nodes.filter((n) => behind.has(n.id)) };
  const items = part.nodes
    .filter((n) => n.kind !== 'account' && n.paths.length === 0)
    .map((n) => n.id)
    .sort(byId);

  const found: string[][] = [];
  const tryFrom = (first: number, chosen: string[], size: number): void => {
    if (chosen.length === size) {
      if (closure(chosen, part, 'attack').waveOf.has(account)) found.push(chosen);
      return;
    }
    for (let i = first; i < items.length; i++) {
      const next = [...chosen, items[i]!];
      if (!found.some((door) => door.every((id) => next.includes(id)))) tryFrom(i + 1, next, size);
    }
  };
  for (const size of [1, 2, 3]) tryFrom(0, [], size);
  return found;
}
