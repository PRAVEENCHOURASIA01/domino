import { service, type CatalogPath, type Category, type Slot } from '../catalog';
import type { Graph, GraphNode, Path } from '../engine';
import type { DominoMap, NodeInfo } from './types';

/** One saved login from an export file. Nothing else ever leaves the worker. */
export interface ImportRow {
  /** Registrable domain, for example "amazon.co.in". */
  site: string;
  username: string;
  /** Catalog id, when the site is known. */
  service?: string;
}

export interface Answers {
  sims: string[];
  emails: { service: string; name: string }[];
  authenticator: boolean;
  /** Where the export came from: the place that now holds these passwords. */
  place?: { service?: string; name: string };
  /** Services a password file can't show, such as UPI apps. */
  extras: string[];
}

export interface Draft {
  id: string;
  service?: string;
  site?: string;
  name: string;
  username?: string;
  category: Category;
  importance: number;
  origin: 'csv' | 'hand';
}

export interface Choice {
  /** Positions of the ticked paths in `pathsFor(draft)`. */
  ticked: number[];
  sim?: string;
  email?: string;
  password: 'head' | 'place' | 'forgotten';
  codes: 'paper' | 'place' | 'unsure';
  importance: number;
}

/** What an account needs to know about the rest of the map. */
export interface Surroundings {
  sims: { id: string; label: string }[];
  mailboxes: { id: string; label: string; username?: string }[];
  /** The account that stores passwords. */
  place?: { id: string; label: string };
  authenticator: boolean;
  /** Service id → account id, for "sign in with GitHub". */
  byService: Record<string, string>;
}

const UNKNOWN_SITE: CatalogPath[] = [
  { label: 'Your password', needs: ['password'], status: 'typical', certainty: 'maybe', usual: true },
  { label: 'A reset link sent to your email', needs: ['email'], status: 'typical', certainty: 'maybe', usual: true },
  { label: 'A code sent by text to your number', needs: ['sim'], status: 'typical', certainty: 'maybe', usual: false },
];

export const pathsFor = (draft: Pick<Draft, 'service'>): CatalogPath[] => service(draft.service)?.paths ?? UNKNOWN_SITE;

const same = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Turn answers and imported rows into a list of accounts, merging duplicates. Most important first. */
export function makeDrafts(answers: Answers, rows: ImportRow[]): Draft[] {
  const drafts: Draft[] = [];
  const used = new Map<string, number>();
  const add = (d: Omit<Draft, 'id' | 'name' | 'category' | 'importance'> & { name?: string }): Draft => {
    const s = service(d.service);
    const base = d.service ?? d.site ?? 'account';
    const n = (used.get(base) ?? 0) + 1;
    used.set(base, n);
    const draft: Draft = {
      ...d,
      id: n === 1 ? base : `${base}-${n}`,
      name: d.name ?? s?.name ?? d.site ?? 'Account',
      category: s?.category ?? 'other',
      importance: s?.defaultImportance ?? 2,
    };
    drafts.push(draft);
    return draft;
  };

  for (const email of answers.emails) {
    const fallback = service(email.service)?.name ?? 'Email';
    const name = email.name.trim() || fallback;
    add({ service: email.service, name, username: name, origin: 'hand' });
  }
  const place = answers.place;
  if (place && !drafts.some((d) => place.service && d.service === place.service)) {
    const draft = add({ service: place.service, name: place.name, origin: 'hand' });
    if (!place.service) Object.assign(draft, { category: 'manager', importance: 5 });
  }
  for (const row of rows) {
    const twin = drafts.find((d) =>
      row.service
        ? d.service === row.service && (!d.username || !row.username || same(d.username, row.username))
        : d.site === row.site && same(d.username ?? '', row.username),
    );
    if (twin) {
      twin.username ??= row.username || undefined;
      continue;
    }
    add({ service: row.service, site: row.site, username: row.username || undefined, origin: 'csv' });
  }
  for (const id of answers.extras) if (!drafts.some((d) => d.service === id)) add({ service: id, origin: 'hand' });

  // Two accounts on the same service need something to tell them apart.
  for (const d of drafts) {
    const twins = drafts.filter((x) => x.name === d.name && x !== d);
    if (twins.length > 0 && d.username && d.username !== d.name) d.name = `${d.name} (${d.username})`;
  }
  return drafts.map((d, i) => ({ d, i })).sort((a, b) => b.d.importance - a.d.importance || a.i - b.i).map((x) => x.d);
}

const isMailbox = (serviceId: string | undefined, category: Category): boolean => service(serviceId)?.mailbox === true || category === 'email';

export function surroundingsOf(answers: Answers, drafts: Draft[]): Surroundings {
  const place = answers.place && drafts.find((d) => (answers.place!.service ? d.service === answers.place!.service : d.name === answers.place!.name));
  const byService: Record<string, string> = {};
  for (const d of drafts) if (d.service) byService[d.service] ??= d.id;
  return {
    sims: answers.sims.map((name, i) => ({ id: i === 0 ? 'sim' : `sim-${i + 1}`, label: name.trim() || (i === 0 ? 'SIM card' : `SIM card ${i + 1}`) })),
    mailboxes: drafts.filter((d) => isMailbox(d.service, d.category)).map((d) => ({ id: d.id, label: d.name, username: d.username })),
    place: place && { id: place.id, label: place.name },
    authenticator: answers.authenticator,
    byService,
  };
}

/** The same picture, read back from a finished map, for adding one more account by hand. */
export function surroundingsOfMap(map: DominoMap): Surroundings {
  const accounts = map.graph.nodes.filter((n) => n.kind === 'account');
  const of = (id: string): NodeInfo | undefined => map.info[id];
  const byService: Record<string, string> = {};
  for (const n of accounts) {
    const s = of(n.id)?.service;
    if (s) byService[s] ??= n.id;
  }
  const manager = accounts.find((n) => of(n.id)?.category === 'manager');
  return {
    sims: map.graph.nodes.filter((n) => isSim(n.id)).map((n) => ({ id: n.id, label: n.label })),
    mailboxes: accounts
      .filter((n) => isMailbox(of(n.id)?.service, of(n.id)?.category ?? 'other'))
      .map((n) => ({ id: n.id, label: n.label, username: of(n.id)?.username })),
    place: manager && { id: manager.id, label: manager.label },
    authenticator: map.graph.nodes.some((n) => n.id === 'authenticator'),
    byService,
  };
}

export const isSim = (id: string): boolean => /^sim(-\d+)?$/.test(id);

/** The catalog's usual settings, before the person has corrected anything. */
export function usualChoice(draft: Draft, around: Surroundings): Choice {
  const others = around.mailboxes.filter((m) => m.id !== draft.id);
  const byName = draft.username ? others.find((m) => m.username && same(m.username, draft.username!)) : undefined;
  const mailbox = isMailbox(draft.service, draft.category);
  const inHead = mailbox || draft.category === 'manager' || draft.origin === 'hand' || !around.place;
  return {
    ticked: pathsFor(draft).flatMap((p, i) => (p.usual && canUse(p, draft, around) ? [i] : [])),
    sim: around.sims[0]?.id,
    email: (byName ?? others[0])?.id,
    password: inHead ? 'head' : 'place',
    codes: 'unsure',
    importance: draft.importance,
  };
}

/** Whether the person owns what a path asks for. A path needing a missing thing isn't offered. */
export function canUse(path: CatalogPath, draft: Pick<Draft, 'id'>, around: Surroundings): boolean {
  return path.needs.every((slot) => {
    if (slot === 'sim') return around.sims.length > 0;
    if (slot === 'email') return around.mailboxes.some((m) => m.id !== draft.id);
    if (slot === 'authenticator') return around.authenticator;
    if (slot === 'google' || slot === 'github' || slot === 'indianbank') {
      const id = around.byService[slot];
      return id !== undefined && id !== draft.id;
    }
    return true;
  });
}

const node = (id: string, kind: GraphNode['kind'], label: string, held: boolean, paths: Path[] = [], importance = 0): GraphNode => ({
  id, kind, label, importance, held, paths,
});

/** Add or replace one account, together with its password, codes and PIN. */
export function addAccount(map: DominoMap, draft: Draft, choice: Choice, confirmed: boolean, around: Surroundings): DominoMap {
  const extra = new Map<string, GraphNode>();
  const slots: Partial<Record<Slot, string>> = {};
  const inPlace: Path[] = around.place ? [{ needs: [around.place.id], certainty: 'sure' }] : [];

  const slotNode = (slot: Slot): string | undefined => {
    switch (slot) {
      case 'password': {
        if (choice.password === 'place' && around.place) {
          extra.set(`vault:${draft.id}`, node(`vault:${draft.id}`, 'stored', `${draft.name} password`, false, inPlace));
          return `vault:${draft.id}`;
        }
        const held = choice.password !== 'forgotten';
        extra.set(`know:${draft.id}`, node(`know:${draft.id}`, 'known', `${draft.name} password${held ? '' : ' (forgotten)'}`, held));
        return `know:${draft.id}`;
      }
      case 'codes': {
        const id = `codes:${draft.id}`;
        const paper = choice.codes === 'paper';
        const paths = choice.codes === 'place' ? inPlace : [];
        extra.set(id, node(id, 'stored', `${draft.name} backup codes`, paper, paths));
        return id;
      }
      case 'pin':
        extra.set(`pin:${draft.id}`, node(`pin:${draft.id}`, 'known', `${draft.name} PIN`, true));
        return `pin:${draft.id}`;
      case 'sim':
        return choice.sim ?? around.sims[0]?.id;
      case 'email':
        return choice.email !== draft.id ? choice.email : undefined;
      case 'google':
      case 'github':
      case 'indianbank':
        return around.byService[slot] !== draft.id ? around.byService[slot] : undefined;
      case 'authenticator':
        return around.authenticator ? 'authenticator' : undefined;
      case 'phone':
        return 'phone';
      case 'bank_card':
        extra.set('bank_card', node('bank_card', 'thing', 'Debit card', true));
        return 'bank_card';
      case 'aadhaar':
        extra.set('aadhaar', node('aadhaar', 'thing', 'Aadhaar number', true));
        return 'aadhaar';
      case 'pan':
        extra.set('pan', node('pan', 'thing', 'PAN', true));
        return 'pan';
      case 'secret_key':
        extra.set('secret_key', node('secret_key', 'thing', '1Password Secret Key', true));
        return 'secret_key';
    }
  };

  const options = pathsFor(draft);
  const paths: Path[] = [];
  for (const i of choice.ticked) {
    const option = options[i];
    if (!option || !canUse(option, draft, around)) continue;
    const needs = option.needs.map((slot) => {
      const id = slotNode(slot);
      if (id) slots[slot] = id;
      return id;
    });
    if (needs.some((id) => id === undefined)) continue;
    // A saved login is itself evidence that the password opens the account.
    const saved = draft.origin === 'csv' && option.needs.length === 1 && option.needs[0] === 'password';
    paths.push({ needs: needs as string[], certainty: confirmed || saved ? 'sure' : option.certainty });
  }
  // Fixes may need slots that no ticked path uses yet.
  const before = new Set(extra.keys());
  for (const slot of ['password', 'sim', 'email', 'authenticator'] as const) slots[slot] ??= slotNode(slot);
  slots.codes ??= `codes:${draft.id}`;
  slots.pin ??= `pin:${draft.id}`;
  for (const id of extra.keys()) if (!before.has(id) && !id.startsWith('vault:') && !id.startsWith('know:')) extra.delete(id);

  const account = node(draft.id, 'account', draft.name, false, paths, choice.importance);
  const own = new Set([draft.id, ...['vault', 'know', 'codes', 'pin'].map((p) => `${p}:${draft.id}`)]);
  const kept = map.graph.nodes.filter((n) => !own.has(n.id));
  const added = [...extra.values()].filter((n) => own.has(n.id) || !kept.some((k) => k.id === n.id));
  return {
    ...map,
    graph: { nodes: [...kept, ...added, account] },
    info: {
      ...map.info,
      [draft.id]: { service: draft.service, category: draft.category, username: draft.username, site: draft.site, confirmed, origin: draft.origin, slots },
    },
  };
}

export function buildMap(answers: Answers, drafts: Draft[], choices: Record<string, Choice>): DominoMap {
  const around = surroundingsOf(answers, drafts);
  const things = [
    ...around.sims.map((s) => node(s.id, 'thing', s.label, true)),
    node('phone', 'thing', 'Phone, unlocked', true),
    ...(answers.authenticator ? [node('authenticator', 'thing', 'Authenticator app', true)] : []),
  ];
  let map: DominoMap = { version: 1, sample: false, graph: { nodes: things }, info: {} };
  for (const draft of drafts) {
    const choice = choices[draft.id];
    map = addAccount(map, draft, choice ?? usualChoice(draft, around), choice !== undefined, around);
  }
  return map;
}

/** Remove an item and every way in that relied on it. */
export function removeNode(map: DominoMap, id: string): DominoMap {
  const gone = new Set([id, ...['vault', 'know', 'codes', 'pin'].map((p) => `${p}:${id}`)]);
  const graph: Graph = {
    nodes: map.graph.nodes
      .filter((n) => !gone.has(n.id))
      .map((n) => ({ ...n, paths: n.paths.filter((p) => !p.needs.some((need) => gone.has(need))) })),
  };
  const info = Object.fromEntries(Object.entries(map.info).filter(([key]) => !gone.has(key)));
  return { ...map, graph, info };
}

export function updateNode(map: DominoMap, id: string, change: Partial<GraphNode>, info?: Partial<NodeInfo>): DominoMap {
  return {
    ...map,
    graph: { nodes: map.graph.nodes.map((n) => (n.id === id ? { ...n, ...change, id } : n)) },
    info: info && map.info[id] ? { ...map.info, [id]: { ...map.info[id], ...info } } : map.info,
  };
}

export function addThing(map: DominoMap, kind: 'sim' | 'thing', label: string): DominoMap {
  const taken = new Set(map.graph.nodes.map((n) => n.id));
  let n = 1;
  const name = () => (kind === 'sim' ? (n === 1 ? 'sim' : `sim-${n}`) : `thing-${n}`);
  while (taken.has(name())) n++;
  return { ...map, graph: { nodes: [node(name(), 'thing', label, true), ...map.graph.nodes] } };
}

export const freeId = (map: DominoMap, base: string): string => {
  const taken = new Set(map.graph.nodes.map((n) => n.id));
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  return id;
};
