import { sampleScenarios } from '../data/sample';
import type { Scenarios } from '../engine';
import { isSim } from './build';
import type { DominoMap, Scenario } from './types';

const SAMPLE_TEXT: Record<string, [label: string, when: string]> = {
  sim_stolen: ['SIM stolen', 'someone gets your SIM'],
  phone_taken_unlocked: ['Phone taken, unlocked', 'someone takes your unlocked phone'],
  gmail_hacked: ['Gmail broken into', 'someone gets into your Gmail'],
  yahoo_hacked: ['Old Yahoo broken into', 'someone gets into your old Yahoo mail'],
  sim_lost: ['SIM lost', 'you lose your SIM'],
  phone_lost: ['Phone lost', 'you lose your phone, with the SIM in it'],
  phone_lost_new_sim: ['Phone lost, new SIM', 'you lose your phone but get your number back on a new SIM'],
};

/** Everything that can go wrong on this map, attacks first. */
export function scenariosFor(map: DominoMap): Scenario[] {
  const has = new Set(map.graph.nodes.map((n) => n.id));
  if (map.sample) {
    return (['attack', 'lockout'] as const).flatMap((mode) =>
      Object.entries(sampleScenarios[mode])
        .map(([id, items]): Scenario => ({ id, mode, label: SAMPLE_TEXT[id]![0], when: SAMPLE_TEXT[id]![1], items: items.filter((x) => has.has(x)) }))
        .filter((s) => s.items.length > 0),
    );
  }

  const sims = map.graph.nodes.filter((n) => isSim(n.id));
  const onPhone = [...sims.map((s) => s.id), 'phone', 'authenticator'].filter((id) => has.has(id));
  const name = (label: string) => (sims.length > 1 ? label : 'SIM');
  const doors = map.graph.nodes
    .filter((n) => n.kind === 'account' && ['email', 'manager'].includes(map.info[n.id]?.category ?? ''))
    .sort((a, b) => b.importance - a.importance)
    .slice(0, 6);

  const list: Scenario[] = [
    ...sims.map((s): Scenario => ({ id: `stolen:${s.id}`, mode: 'attack', label: `${name(s.label)} stolen`, when: `someone gets your ${name(s.label)}`, items: [s.id] })),
    { id: 'phone_taken', mode: 'attack', label: 'Phone taken, unlocked', when: 'someone takes your unlocked phone', items: has.has('phone') ? onPhone : [] },
    ...doors.map((d): Scenario => ({ id: `hacked:${d.id}`, mode: 'attack', label: `${d.label} broken into`, when: `someone gets into ${d.label}`, items: [d.id] })),
    ...sims.map((s): Scenario => ({ id: `lost:${s.id}`, mode: 'lockout', label: `${name(s.label)} lost`, when: `you lose your ${name(s.label)}`, items: [s.id] })),
    { id: 'phone_lost', mode: 'lockout', label: 'Phone lost', when: 'you lose your phone, with the SIM in it', items: has.has('phone') ? onPhone : [] },
    { id: 'phone_lost_new_sim', mode: 'lockout', label: 'Phone lost, new SIM', when: 'you lose your phone but get your number back on a new SIM', items: has.has('phone') && sims.length > 0 ? onPhone.filter((id) => !isSim(id)) : [] },
  ];
  return list.filter((s) => s.items.length > 0);
}

export const toEngine = (scenarios: Scenario[]): Scenarios => ({
  attack: Object.fromEntries(scenarios.filter((s) => s.mode === 'attack').map((s) => [s.id, s.items])),
  lockout: Object.fromEntries(scenarios.filter((s) => s.mode === 'lockout').map((s) => [s.id, s.items])),
});
