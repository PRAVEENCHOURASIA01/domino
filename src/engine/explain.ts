import { byId, counts, indexNodes, type Closure } from './closure';
import type { Graph, GraphNode, Path } from './types';

/** The path that let a node fall, chosen the same way every time whatever the node order. */
export function reason(node: GraphNode, result: Closure): Path | undefined {
  const wave = result.waveOf.get(node.id);
  if (!wave) return undefined;
  const key = (p: Path) => [...p.needs].sort(byId).join('\n');
  return node.paths
    .filter((p) => p.needs.every((need) => (result.waveOf.get(need) ?? Infinity) < wave))
    .sort(
      (a, b) =>
        Number(a.certainty === 'maybe') - Number(b.certainty === 'maybe') ||
        a.needs.length - b.needs.length ||
        byId(key(a), key(b)),
    )[0];
}

/**
 * Everything that had to be obtained for `id` to fall, in the order it was obtained,
 * ending with `id`. Example: SIM → Old Yahoo → Gmail → Domain registrar.
 */
export function chain(graph: Graph, result: Closure, id: string): string[] {
  const nodes = indexNodes(graph);
  const seen = new Set<string>();
  const todo = [id];
  while (todo.length > 0) {
    const current = todo.pop()!;
    if (seen.has(current)) continue;
    seen.add(current);
    const node = nodes.get(current);
    if (node) todo.push(...(reason(node, result)?.needs ?? []));
  }
  const wave = (x: string) => result.waveOf.get(x) ?? Infinity;
  return [...seen].sort((a, b) => wave(a) - wave(b) || byId(a, b));
}

export interface LockReason {
  /** For each sure path: the needs that can't be met. Empty when there is no sure path at all. */
  blocked: string[][];
  /** Starting items (nothing leads to them) that are missing somewhere behind this account. */
  missing: string[];
  /** Accounts and items waiting on each other, in order. Each needs the next; the last needs the first. */
  loop: string[] | null;
}

/** Why an account is locked. `result` must come from a lockout run on the same graph. */
export function explainLock(graph: Graph, result: Closure, id: string): LockReason {
  const nodes = indexNodes(graph);
  const unmet = (nodeId: string): string[][] =>
    (nodes.get(nodeId)?.paths ?? [])
      .filter((p) => counts(p, 'lockout'))
      .map((p) => [...new Set(p.needs)].filter((need) => !result.waveOf.has(need)).sort(byId));
  const waitsOn = (nodeId: string): string[] => [...new Set(unmet(nodeId).flat())].sort(byId);

  const order = [id];
  const seen = new Set(order);
  for (const current of order) {
    for (const next of waitsOn(current)) {
      if (!seen.has(next)) {
        seen.add(next);
        order.push(next);
      }
    }
  }

  const missing = order.filter((x) => x !== id && (nodes.get(x)?.paths.length ?? 0) === 0).sort(byId);

  // Nearest loop first, starting with one that goes through the account itself.
  let loop: string[] | null = null;
  for (const from of order) {
    loop = shortestLoop(from, waitsOn);
    if (loop) break;
  }
  return { blocked: unmet(id), missing, loop };
}

function shortestLoop(from: string, next: (id: string) => string[]): string[] | null {
  const cameFrom = new Map<string, string>();
  const queue = [from];
  for (const current of queue) {
    for (const step of next(current)) {
      if (step === from) {
        const loop = [current];
        while (loop[0] !== from) loop.unshift(cameFrom.get(loop[0]!)!);
        return loop;
      }
      if (!cameFrom.has(step)) {
        cameFrom.set(step, current);
        queue.push(step);
      }
    }
  }
  return null;
}
