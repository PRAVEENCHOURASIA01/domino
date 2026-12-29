import type { Graph, GraphNode, Mode, Path } from './types';

export interface Closure {
  /** Newly added node ids for each round, sorted. The starting set is not included. */
  waves: string[][];
  /** Node id → round it was added in. Starting nodes are round 0. */
  waveOf: Map<string, number>;
}

/** Plain code-unit order, so results never depend on the machine's language. */
export const byId = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** Attack believes "maybe" paths. Lockout doesn't rely on them. Both assume the worse outcome. */
export const counts = (path: Path, mode: Mode): boolean => mode === 'attack' || path.certainty === 'sure';

/**
 * Grow a set of nodes until nothing new can be obtained.
 *
 * Each path keeps a count of needs that are still unmet. When a node joins the set, only the
 * paths that mention it are touched, so the total work is proportional to nodes + needs.
 */
export function closure(start: Iterable<string>, graph: Graph, mode: Mode): Closure {
  const known = new Set(graph.nodes.map((n) => n.id));
  const waveOf = new Map<string, number>();
  for (const id of start) if (known.has(id)) waveOf.set(id, 0);

  const unmet: number[] = [];
  const target: string[] = [];
  const waitingOn = new Map<string, number[]>();
  const readyNow: string[] = [];

  for (const node of graph.nodes) {
    for (const path of node.paths) {
      if (!counts(path, mode)) continue;
      const needs = new Set(path.needs);
      if (needs.size === 0) readyNow.push(node.id);
      const index = unmet.push(needs.size) - 1;
      target.push(node.id);
      for (const need of needs) {
        const list = waitingOn.get(need);
        if (list) list.push(index);
        else waitingOn.set(need, [index]);
      }
    }
  }

  const waves: string[][] = [];
  let frontier = [...waveOf.keys()];
  let ready = readyNow;
  for (let round = 1; ; round++) {
    for (const id of frontier) {
      for (const index of waitingOn.get(id) ?? []) {
        unmet[index]! -= 1;
        if (unmet[index] === 0) ready.push(target[index]!);
      }
    }
    const added: string[] = [];
    for (const id of ready) {
      if (waveOf.has(id)) continue;
      waveOf.set(id, round);
      added.push(id);
    }
    if (added.length === 0) return { waves, waveOf };
    waves.push(added.sort(byId));
    frontier = added;
    ready = [];
  }
}

export const indexNodes = (graph: Graph): Map<string, GraphNode> => new Map(graph.nodes.map((n) => [n.id, n]));
