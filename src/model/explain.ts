import {
  attack, chain, explainLock, indexNodes, lockout, lockWaves, reason,
  type Closure, type Graph, type GraphNode,
} from '../engine';
import type { DominoMap, Scenario } from './types';

export interface Outcome {
  scenario: Scenario;
  waves: string[][];
  waveOf: Record<string, number>;
  count: number;
  total: number;
  closure: Closure;
}

export function run(graph: Graph, scenario: Scenario): Outcome {
  const total = graph.nodes.filter((n) => n.kind === 'account').length;
  const result = scenario.mode === 'attack' ? attack(graph, scenario.items) : lockout(graph, scenario.items);
  const waves = 'waves' in result ? result.waves : lockWaves(graph, result.closure).waves;
  const waveOf = Object.fromEntries(waves.flatMap((wave, i) => wave.map((id) => [id, i + 1])));
  return { scenario, waves, waveOf, count: result.count, total, closure: result.closure };
}

export const list = (words: string[], join = 'and'): string =>
  words.length < 2 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} ${join} ${words.at(-1)!}`;

const plural = (label: string): boolean => / codes$/.test(label);
const isPassword = (id: string): boolean => id.startsWith('vault:');

/** Names of the things in the chain, leaving out saved passwords: "Bitwarden → Instagram" is enough. */
export function chainLabels(graph: Graph, outcome: Outcome, id: string): string[] {
  const nodes = indexNodes(graph);
  return chain(graph, outcome.closure, id).filter((x) => !isPassword(x)).map((x) => attackName(nodes.get(x)!.label));
}

/** An attacker needs the phone to be unlocked, so the chain says so. */
export const attackName = (label: string): string => (label === 'Phone, unlocked' ? 'Unlocked phone' : label);

/** What directly let an account fall, with saved passwords replaced by where they are kept. */
export function causes(graph: Graph, outcome: Outcome, id: string): string[] {
  const nodes = indexNodes(graph);
  const node = nodes.get(id);
  const needs = node ? (reason(node, outcome.closure)?.needs ?? []) : [];
  const shown = needs.flatMap((need) => (isPassword(need) ? (reason(nodes.get(need)!, outcome.closure)?.needs ?? []) : [need]));
  return [...new Set(shown)];
}

/** "Gmail backup codes are inside Bitwarden, and Bitwarden needs Gmail." */
export function loopSentence(nodes: Map<string, GraphNode>, loop: string[]): string {
  const label = (id: string) => nodes.get(id)?.label ?? id;
  const first = loop.findIndex((id) => nodes.get(id)?.kind === 'stored');
  const turn = first > 0 ? [...loop.slice(first), ...loop.slice(0, first)] : loop;
  const parts = turn.flatMap((id, i) => {
    const next = turn[(i + 1) % turn.length]!;
    if (nodes.get(id)?.kind === 'stored') return [`${label(id)} ${plural(label(id)) ? 'are' : 'is'} inside ${label(next)}`];
    // "Gmail needs its codes" is already said by "the codes are inside …".
    return nodes.get(next)?.kind === 'stored' ? [] : [`${label(id)} needs ${label(next)}`];
  });
  return `${parts.length > 1 ? `${parts.slice(0, -1).join(', ')}, and ${parts.at(-1)!}` : (parts[0] ?? '')}.`;
}

export interface LockStory {
  sentence: string;
  loop: string[] | null;
}

export function lockStory(graph: Graph, outcome: Outcome, id: string): LockStory {
  const nodes = indexNodes(graph);
  const lost = new Set(outcome.scenario.items);
  const why = explainLock(graph, outcome.closure, id);
  if (why.blocked.length === 0) return { sentence: 'No confirmed way in. Check its settings.', loop: null };
  if (why.loop?.includes(id)) return { sentence: loopSentence(nodes, why.loop), loop: why.loop };

  // A way in that needs more than another blocked way adds nothing to the story.
  const simplest = why.blocked.filter((needs, i) =>
    !why.blocked.some((other, j) => i !== j && other.every((x) => needs.includes(x)) && (other.length < needs.length || j < i)));
  const direct = [...new Set(simplest.flat().flatMap((need) => (isPassword(need) ? (nodes.get(need)!.paths[0]?.needs ?? []) : [need])))];
  const label = (need: string) => nodes.get(need)?.label ?? need;
  const say = (ids: string[], what: string) =>
    ids.length === 0 ? [] : [`${list(ids.map((x) => thingName(label(x))))} ${ids.length > 1 || plural(label(ids[0]!)) ? 'are' : 'is'} ${what}`];
  const neverHad = direct.filter((x) => !lost.has(x) && nodes.get(x)?.kind !== 'account');
  const forgotten = neverHad.filter((x) => label(x).endsWith('(forgotten)'));
  const parts = [
    ...say(direct.filter((x) => lost.has(x)), 'lost'),
    ...say(direct.filter((x) => !lost.has(x) && nodes.get(x)?.kind === 'account'), 'locked too'),
    ...say(forgotten, 'forgotten'),
    ...say(neverHad.filter((x) => !forgotten.includes(x)), 'out of reach'),
  ];
  return { sentence: `${parts.length > 1 ? `${parts.slice(0, -1).join(', ')}, and ${parts.at(-1)!}` : parts[0]!}.`, loop: why.loop };
}

/** Labels carry a hint such as "(forgotten)" that sentences say in their own words. */
export const thingName = (label: string): string => label.replace(/ \(forgotten\)$/, '').replace(/^Phone, unlocked$/, 'Phone');

/** The clearest loop in a lockout, for the headline. */
export function mainLoop(graph: Graph, outcome: Outcome): string | null {
  if (outcome.scenario.mode !== 'lockout') return null;
  const nodes = indexNodes(graph);
  const locked = Object.keys(outcome.waveOf).sort((a, b) => nodes.get(b)!.importance - nodes.get(a)!.importance || (a < b ? -1 : 1));
  for (const id of locked) {
    const { loop } = explainLock(graph, outcome.closure, id);
    if (loop?.includes(id)) return loopSentence(nodes, loop);
  }
  return null;
}

/** True when this result leans on settings nobody has checked. */
export function unconfirmed(map: DominoMap, graph: Graph, id: string): boolean {
  const nodes = indexNodes(graph);
  const behind = (nodes.get(id)?.paths ?? []).flatMap((p) => p.needs).flatMap((need) =>
    nodes.get(need)?.kind === 'stored' ? (nodes.get(need)?.paths ?? []).flatMap((p) => p.needs) : [need]);
  return [id, ...behind].some((x) => map.info[x]?.confirmed === false);
}
