import { byId, closure, indexNodes, type Closure } from './closure';
import type { Graph, Scenarios } from './types';

export interface AttackResult {
  /** Accounts only, grouped by wave, with empty waves dropped. */
  waves: string[][];
  count: number;
  /** Sum of importance. Used to rank fixes, never shown as a score. */
  points: number;
  closure: Closure;
}

export interface LockoutResult {
  accounts: string[];
  count: number;
  points: number;
  closure: Closure;
}

const sumImportance = (graph: Graph, ids: Iterable<string>): number => {
  const nodes = indexNodes(graph);
  let total = 0;
  for (const id of ids) total += nodes.get(id)?.importance ?? 0;
  return total;
};

/** What could fall if someone has the `taken` nodes. */
export function attack(graph: Graph, taken: string[]): AttackResult {
  const result = closure(taken, graph, 'attack');
  const accounts = new Set(graph.nodes.filter((n) => n.kind === 'account').map((n) => n.id));
  const waves = result.waves.map((wave) => wave.filter((id) => accounts.has(id))).filter((wave) => wave.length > 0);
  const all = waves.flat();
  return { waves, count: all.length, points: sumImportance(graph, all), closure: result };
}

/** What the owner can't get back into after losing the `lost` nodes. */
export function lockout(graph: Graph, lost: string[]): LockoutResult {
  const gone = new Set(lost);
  const start = graph.nodes.filter((n) => n.held && !gone.has(n.id)).map((n) => n.id);
  const result = closure(start, graph, 'lockout');
  const accounts = graph.nodes
    .filter((n) => n.kind === 'account' && !result.waveOf.has(n.id))
    .map((n) => n.id)
    .sort(byId);
  return { accounts, count: accounts.length, points: sumImportance(graph, accounts), closure: result };
}

export interface Impact {
  attack: number;
  lockout: number;
}

export function impact(graph: Graph, scenarios: Scenarios): Impact {
  let a = 0;
  let l = 0;
  for (const taken of Object.values(scenarios.attack)) a += attack(graph, taken).points;
  for (const lost of Object.values(scenarios.lockout)) l += lockout(graph, lost).points;
  return { attack: a, lockout: l };
}
