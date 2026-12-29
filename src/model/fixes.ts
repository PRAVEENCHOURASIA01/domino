import { service, type CatalogFix } from '../catalog';
import { sampleFixes } from '../data/sample';
import {
  applyFix, attack, chooseFixes, lockout,
  type FixOp, type Graph, type GraphNode,
} from '../engine';
import { toEngine } from './scenarios';
import type { DominoMap, FixPlanItem, NodeInfo, Scenario } from './types';

/** Checking every fix on every account of a huge import would be slow and wouldn't change the top three. */
const MAX_CANDIDATES = 80;

const sameNeeds = (a: string[], b: string[]): boolean => a.length === b.length && a.every((x) => b.includes(x));

/** Turn one catalog fix into changes to this person's map, or nothing if it doesn't apply. */
function fit(fix: CatalogFix, account: GraphNode, info: NodeInfo, graph: Graph): FixPlanItem | undefined {
  const slots = info.slots ?? {};
  const ops: FixOp[] = [];
  let removes = 0;
  let wantsRemoval = false;
  for (const op of fix.ops) {
    if (op.op === 'hold') {
      const id = slots[op.slot];
      if (!id) return undefined;
      if (op.slot === 'codes' && graph.nodes.some((n) => n.id === id && n.held)) return undefined;
      ops.push({ op: 'hold', node: id, label: `${account.label} ${op.slot === 'codes' ? 'backup codes' : 'PIN'}` });
      continue;
    }
    const needs = op.needs.map((slot) => slots[slot]);
    if (op.op === 'removePath') {
      wantsRemoval = true;
      if (needs.includes(undefined) || !account.paths.some((p) => sameNeeds(p.needs, needs as string[]))) continue;
      removes++;
      ops.push({ op: 'removePath', node: account.id, needs: needs as string[] });
    } else {
      if (op.needs.includes('authenticator') && !slots.authenticator) return undefined;
      if (!needs.includes(undefined)) ops.push({ op: 'addPath', node: account.id, needs: needs as string[] });
    }
  }
  if (wantsRemoval && removes === 0) return undefined;
  const publicName = service(info.service)?.name ?? 'this account';
  return {
    id: `${fix.id}:${account.id}`,
    label: fix.label.replace('{name}', account.label),
    publicLabel: fix.label.replace('{name}', publicName),
    minutes: fix.minutes,
    steps: fix.steps,
    ops,
  };
}

export function candidateFixes(map: DominoMap): FixPlanItem[] {
  const ids = new Set(map.graph.nodes.map((n) => n.id));
  if (map.sample) return sampleFixes.filter((f) => f.ops.every((op) => op.op === 'hold' || ids.has(op.node)));
  return map.graph.nodes
    .filter((n) => n.kind === 'account')
    .sort((a, b) => b.importance - a.importance)
    .flatMap((n) => {
      const info = map.info[n.id];
      return (service(info?.service)?.possibleFixes ?? []).flatMap((fix) => fit(fix, n, info!, map.graph) ?? []);
    })
    .slice(0, MAX_CANDIDATES);
}

export interface CountChange {
  scenario: Scenario;
  before: number;
  after: number;
}

export interface FixCard {
  fix: FixPlanItem;
  /** Scenarios whose count changes when this fix is added to the ones above it. */
  changes: CountChange[];
}

export interface RejectedCard {
  fix: FixPlanItem;
  wouldLock: string[];
  /** The first situation in which it would lock the person out. Undefined means straight away. */
  when?: Scenario;
}

export interface FixReport {
  cards: FixCard[];
  rejected: RejectedCard[];
}

export const countFor = (graph: Graph, s: Scenario): number => (s.mode === 'attack' ? attack(graph, s.items) : lockout(graph, s.items)).count;

/** The three fixes that help most, with proof, and the tempting ones that would backfire. */
export function fixReport(map: DominoMap, scenarios: Scenario[]): FixReport {
  const plan = chooseFixes(map.graph, candidateFixes(map), toEngine(scenarios));
  let graph = map.graph;
  let counts = scenarios.map((s) => countFor(graph, s));
  const cards = plan.chosen.map(({ fix }): FixCard => {
    graph = applyFix(graph, fix);
    const next = scenarios.map((s) => countFor(graph, s));
    const changes = scenarios
      .map((scenario, i) => ({ scenario, before: counts[i]!, after: next[i]! }))
      .filter((c) => c.before !== c.after)
      .sort((a, b) => b.before - b.after - (a.before - a.after));
    counts = next;
    return { fix: fix as FixPlanItem, changes };
  });

  const rejected = plan.rejected.map(({ fix, wouldLock }): RejectedCard => {
    const after = applyFix(map.graph, fix);
    const locks = (items: string[]) => {
      const was = new Set(lockout(map.graph, items).accounts);
      return lockout(after, items).accounts.some((id) => !was.has(id));
    };
    const when = locks([]) ? undefined : scenarios.find((s) => s.mode === 'lockout' && locks(s.items));
    return { fix: fix as FixPlanItem, wouldLock, when };
  });
  return { cards, rejected };
}

/** Plain text to keep. Uses service names only, never usernames or nicknames. */
export function checklist(report: FixReport): string {
  const lines = ['My Domino fixes', ''];
  report.cards.forEach(({ fix }, i) => {
    lines.push(`[ ] ${i + 1}. ${fix.publicLabel} (about ${fix.minutes} minutes)`);
    fix.steps.forEach((step) => lines.push(`      - ${step}`));
    lines.push('');
  });
  if (report.rejected.length > 0) {
    lines.push('Leave these alone for now. They could lock you out:');
    report.rejected.forEach(({ fix }) => lines.push(`  x ${fix.publicLabel}`));
    lines.push('');
  }
  return lines.join('\n');
}
