import { byId } from './closure';
import { impact, lockout } from './simulate';
import type { Fix, FixOp, Graph, GraphNode, Scenarios } from './types';

const sameNeeds = (a: string[], b: string[]): boolean => {
  const left = new Set(a);
  const right = new Set(b);
  return left.size === right.size && [...left].every((x) => right.has(x));
};

/** Apply a fix to a copy. The graph passed in is never changed. */
export function applyFix(graph: Graph, fix: Pick<Fix, 'ops'>): Graph {
  const nodes = new Map(graph.nodes.map((n) => [n.id, n]));
  const edit = (id: string, change: (node: GraphNode) => GraphNode): void => {
    const node = nodes.get(id);
    if (node) nodes.set(id, change(node));
  };
  const run = (op: FixOp): void => {
    switch (op.op) {
      case 'removePath':
        return edit(op.node, (n) => ({ ...n, paths: n.paths.filter((p) => !sameNeeds(p.needs, op.needs)) }));
      case 'addPath':
        return edit(op.node, (n) => ({
          ...n,
          paths: [...n.paths.filter((p) => !sameNeeds(p.needs, op.needs)), { needs: op.needs, certainty: 'sure' }],
        }));
      case 'setPaths':
        return edit(op.node, (n) => ({ ...n, paths: op.paths.map((needs) => ({ needs, certainty: 'sure' })) }));
      case 'hold': {
        const old = nodes.get(op.node);
        const base = old ?? { id: op.node, kind: 'stored', label: op.label ?? op.node, importance: 0 };
        nodes.set(op.node, { ...base, held: true, paths: [] });
      }
    }
  };
  fix.ops.forEach(run);
  return { nodes: [...nodes.values()] };
}

/** Accounts a change would lock that were reachable before, in any lockout scenario or with nothing lost. */
export function newLockouts(before: Graph, after: Graph, scenarios: Scenarios): string[] {
  const added = new Set<string>();
  for (const lost of [[], ...Object.values(scenarios.lockout)]) {
    const old = new Set(lockout(before, lost).accounts);
    for (const id of lockout(after, lost).accounts) if (!old.has(id)) added.add(id);
  }
  return [...added].sort(byId);
}

export interface ChosenFix {
  fix: Fix;
  gain: number;
}

export interface RejectedFix {
  fix: Fix;
  wouldLock: string[];
}

export interface FixPlan {
  chosen: ChosenFix[];
  rejected: RejectedFix[];
  /** The graph with every chosen fix applied. */
  after: Graph;
}

const total = (graph: Graph, scenarios: Scenarios): number => {
  const { attack, lockout: locked } = impact(graph, scenarios);
  return attack + locked;
};

/**
 * Greedy choice: take the fix that helps most, apply it, work everything out again, repeat.
 * A fix that would lock the owner out of anything is never chosen.
 */
export function chooseFixes(graph: Graph, fixes: Fix[], scenarios: Scenarios, limit = 3): FixPlan {
  const chosen: ChosenFix[] = [];
  const rejected = new Map<string, RejectedFix>();
  let current = graph;
  let remaining = fixes;

  while (chosen.length < limit) {
    const before = total(current, scenarios);
    const options: { fix: Fix; gain: number; after: Graph }[] = [];
    for (const fix of remaining) {
      const after = applyFix(current, fix);
      const wouldLock = newLockouts(current, after, scenarios);
      if (wouldLock.length > 0) {
        if (!rejected.has(fix.id)) rejected.set(fix.id, { fix, wouldLock });
        continue;
      }
      const gain = before - total(after, scenarios);
      if (gain > 0) options.push({ fix, gain, after });
    }
    options.sort((a, b) => b.gain - a.gain || a.fix.minutes - b.fix.minutes || byId(a.fix.id, b.fix.id));
    const best = options[0];
    if (!best) break;
    chosen.push({ fix: best.fix, gain: best.gain });
    // An earlier fix can make a rejected one harmless. If it was then chosen, it isn't "rejected".
    rejected.delete(best.fix.id);
    current = best.after;
    remaining = remaining.filter((f) => f !== best.fix);
  }

  return {
    chosen,
    rejected: [...rejected.values()].sort((a, b) => byId(a.fix.id, b.fix.id)),
    after: current,
  };
}
