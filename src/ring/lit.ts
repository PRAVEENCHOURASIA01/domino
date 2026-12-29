import { indexNodes, reason, type Graph } from '../engine';
import type { Outcome } from '../model/explain';
import type { Ring } from './layout';

/** Which edges carry this fall, and the wave each one lights up in. */
export function litEdges(graph: Graph, ring: Ring, outcome: Outcome): Map<string, number> {
  const nodes = indexNodes(graph);
  const lit = new Map<string, number>();
  const kept = (need: string): string[] => {
    const node = nodes.get(need);
    return node?.kind === 'stored' && !node.held ? node.paths.flatMap((p) => p.needs) : [need];
  };
  const light = (needs: string[], account: string, wave: number) => {
    const to = ring.itemOf.get(account);
    for (const need of needs.flatMap(kept)) {
      const key = `${ring.itemOf.get(need)}>${to}`;
      lit.set(key, Math.min(wave, lit.get(key) ?? Infinity));
    }
  };

  const lost = new Set(outcome.scenario.items);
  for (const [id, wave] of Object.entries(outcome.waveOf)) {
    const node = nodes.get(id)!;
    if (outcome.scenario.mode === 'attack') light(reason(node, outcome.closure)?.needs ?? [], id, wave);
    else {
      // Show what closed: things that were lost, and accounts that shut no later than this one.
      const closed = node.paths.flatMap((p) => p.needs).flatMap(kept).filter((need) => lost.has(need) || (outcome.waveOf[need] ?? Infinity) <= wave);
      light(closed, id, wave);
    }
  }
  return lit;
}
