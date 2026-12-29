import { indexNodes, type Graph } from '../engine';
import { CATEGORIES } from '../catalog';
import { isSim } from '../model/build';
import type { NodeInfo } from '../model/types';

/**
 * Fixed positions for the ring diagram. Nothing here depends on the scenario, so nodes never jump.
 * Things you hold are in the middle, email and password managers around them, everything else outside.
 */
export type Icon = 'sim' | 'phone' | 'authenticator' | 'card' | 'id' | 'memory' | 'paper' | 'thing';

export interface RingItem {
  /** An account id, a thing id, or one of the grouped items: "memory", "paper", "more:<category>". */
  id: string;
  type: 'account' | 'thing' | 'more';
  icon?: Icon;
  /** Account or thing ids this item stands for. */
  members: string[];
  label: string;
  lines: string[];
  x: number;
  y: number;
  labelX: number;
  labelY: number;
  anchor: 'start' | 'middle' | 'end';
  /** Degrees. Only used when the outer ring is too full for level labels. */
  labelTurn: number;
}

export interface RingEdge {
  id: string;
  from: string;
  to: string;
  maybe: boolean;
  d: string;
}

export interface Ring {
  width: number;
  height: number;
  compact: boolean;
  tile: { w: number; h: number };
  dot: number;
  font: number;
  /** Radii of the guide circles, inner first. */
  guides: { rx: number; ry: number }[];
  items: RingItem[];
  edges: RingEdge[];
  /** Any node id → the item that stands for it. */
  itemOf: Map<string, string>;
}

const LIMITS = { wide: { outer: 40, middle: 8, level: 16 }, compact: { outer: 14, middle: 5, level: 14 } };

const iconFor = (id: string): Icon => {
  if (isSim(id)) return 'sim';
  if (id === 'phone') return 'phone';
  if (id === 'authenticator') return 'authenticator';
  if (id === 'bank_card') return 'card';
  return id === 'aadhaar' || id === 'pan' ? 'id' : 'thing';
};

const SHORT: Record<string, string> = { phone: 'Phone', authenticator: 'Authenticator', bank_card: 'Card', aadhaar: 'Aadhaar', secret_key: 'Secret Key' };

/** Break a name over at most two lines, shortening only what can't fit. The full name is in the list. */
export function wrap(label: string, max: number): string[] {
  const words = label.split(' ');
  const lines = [''];
  for (const word of words) {
    const last = lines.length - 1;
    const joined = lines[last] ? `${lines[last]} ${word}` : word;
    if (joined.length <= max || lines[last] === '') lines[last] = joined;
    else lines.push(word);
  }
  const kept = lines.length > 2 ? [lines[0]!, lines.slice(1).join(' ')] : lines;
  return kept.map((line) => (line.length > max ? `${line.slice(0, max - 1).trimEnd()}…` : line));
}

/** Points spaced evenly along an ellipse, starting at `start` radians. */
function around(count: number, rx: number, ry: number, start: number, gaps: number[] = []): { x: number; y: number; angle: number }[] {
  const samples = 720;
  const at = (a: number) => ({ x: rx * Math.cos(a), y: ry * Math.sin(a) });
  const lengths = [0];
  for (let i = 1; i <= samples; i++) {
    const p = at(start + ((i - 1) / samples) * 2 * Math.PI);
    const q = at(start + (i / samples) * 2 * Math.PI);
    lengths.push(lengths[i - 1]! + Math.hypot(q.x - p.x, q.y - p.y));
  }
  const total = lengths[samples]!;
  // `gaps` adds a little space between categories, measured in fractions of one slot.
  const weights = Array.from({ length: count }, (_, i) => 1 + (gaps[i] ?? 0));
  const sum = weights.reduce((a, b) => a + b, 0) || 1;
  let run = 0;
  return weights.map((w) => {
    const target = ((run + (w - 1)) / sum) * total;
    run += w;
    let i = lengths.findIndex((l) => l >= target);
    if (i < 0) i = samples;
    const angle = start + (i / samples) * 2 * Math.PI;
    return { ...at(angle), angle };
  });
}

export function layoutRing(graph: Graph, info: Record<string, NodeInfo>, compact: boolean): Ring {
  const limits = compact ? LIMITS.compact : LIMITS.wide;
  const nodes = indexNodes(graph);
  const rank = (id: string) => CATEGORIES.indexOf(info[id]?.category ?? 'other');
  const accounts = graph.nodes.filter((n) => n.kind === 'account');
  const isCore = (id: string) => ['email', 'manager'].includes(info[id]?.category ?? '');
  const order = (a: { id: string }, b: { id: string }) => rank(a.id) - rank(b.id) || (a.id < b.id ? -1 : 1);

  const itemOf = new Map<string, string>();
  type Draft = Pick<RingItem, 'id' | 'type' | 'icon' | 'members' | 'label'> & { category?: string };

  const group = (list: typeof accounts, limit: number): Draft[] => {
    const single = (n: (typeof accounts)[number]): Draft => ({ id: n.id, type: 'account', members: [n.id], label: n.label, category: info[n.id]?.category ?? 'other' });
    const sorted = [...list].sort(order);
    if (sorted.length <= limit) return sorted.map(single);
    // Keep the most important ones, leaving room for one "+N more" per category that loses some.
    const byImportance = [...sorted].sort((a, b) => b.importance - a.importance || order(a, b));
    let keep = limit;
    for (; keep > 0; keep--) {
      const lost = new Set(byImportance.slice(keep).map((n) => info[n.id]?.category ?? 'other'));
      if (keep + lost.size <= limit) break;
    }
    const kept = new Set(byImportance.slice(0, keep).map((n) => n.id));
    const result: Draft[] = [];
    for (const category of CATEGORIES) {
      const own = sorted.filter((n) => (info[n.id]?.category ?? 'other') === category);
      result.push(...own.filter((n) => kept.has(n.id)).map(single));
      const rest = own.filter((n) => !kept.has(n.id)).map((n) => n.id);
      // A group of one would only hide a name without saving any room.
      if (rest.length === 1) result.push(...own.filter((n) => n.id === rest[0]).map(single));
      else if (rest.length > 0) result.push({ id: `more:${category}`, type: 'more', members: rest, label: `+${rest.length} more`, category });
    }
    return result;
  };

  const outer = group(accounts.filter((n) => !isCore(n.id)), limits.outer);
  const middle = group(accounts.filter((n) => isCore(n.id)), limits.middle).map((d) => (d.type === 'more' ? { ...d, id: `${d.id}:core` } : d));

  const things = graph.nodes.filter((n) => n.kind === 'thing');
  const memory = graph.nodes.filter((n) => n.kind === 'known').map((n) => n.id);
  const paper = graph.nodes.filter((n) => n.kind === 'stored' && n.held).map((n) => n.id);
  const inner: Draft[] = [
    ...things.slice(0, 7).map((n): Draft => ({
      id: n.id, type: 'thing', icon: iconFor(n.id), members: [n.id],
      label: isSim(n.id) && n.label === 'SIM card' ? 'SIM' : (SHORT[n.id] ?? n.label),
    })),
    ...(things.length > 7 ? [{ id: 'more:things', type: 'thing', icon: 'thing', members: things.slice(7).map((n) => n.id), label: `+${things.length - 7} more` } satisfies Draft] : []),
    ...(memory.length > 0 ? [{ id: 'memory', type: 'thing', icon: 'memory', members: memory, label: 'Memory' } satisfies Draft] : []),
    // Always present, so trying a fix that prints codes doesn't move anything.
    { id: 'paper', type: 'thing', icon: 'paper', members: paper, label: 'Paper' },
  ];

  const level = outer.length <= limits.level;
  const size = compact
    ? { width: 360, height: 590, cy: 285, outer: [139, 246], middle: [78, 150], inner: [30, 74], tile: { w: 20, h: 28 }, dot: 13, font: 10.5, wrap: 11 }
    : level
      ? { width: 760, height: 730, cy: 352, outer: [312, 300], middle: [196, 184], inner: [98, 88], tile: { w: 28, h: 40 }, dot: 17, font: 13, wrap: 15 }
      : { width: 900, height: 860, cy: 430, outer: [306, 300], middle: [190, 184], inner: [98, 88], tile: { w: 20, h: 28 }, dot: 17, font: 13.5, wrap: 15 };
  const cx = size.width / 2;
  const { cy, tile, dot } = size;

  const items: RingItem[] = [];
  const place = (drafts: Draft[], [rx, ry]: number[], start: number, ring: 'inner' | 'middle' | 'outer') => {
    const gaps = drafts.map((d, i) => (ring === 'outer' && i > 0 && drafts[i - 1]!.category !== d.category ? 0.22 : 0));
    const points = around(drafts.length, rx!, ry!, start, gaps);
    drafts.forEach((d, i) => {
      const p = points[i]!;
      const x = cx + p.x;
      const y = cy + p.y;
      const radial = ring === 'outer' && !level;
      const half = d.type === 'thing' ? dot : tile.h / 2;
      let label = { labelX: x, labelY: y + half + size.font + 1, anchor: 'middle' as RingItem['anchor'], labelTurn: 0 };
      if (radial) {
        const reach = tile.h / 2 + 9;
        const left = Math.cos(p.angle) < 0;
        const degrees = (p.angle * 180) / Math.PI;
        label = {
          labelX: x + Math.cos(p.angle) * reach,
          labelY: y + Math.sin(p.angle) * reach,
          anchor: left ? 'end' : 'start',
          labelTurn: left ? degrees + 180 : degrees,
        };
      }
      const lines = radial ? [d.label.length > 17 ? `${d.label.slice(0, 16)}…` : d.label] : wrap(d.label, d.type === 'thing' ? 13 : size.wrap);
      items.push({ id: d.id, type: d.type, icon: d.icon, members: d.members, label: d.label, lines, x, y, ...label });
      for (const member of d.members) itemOf.set(member, d.id);
    });
  };
  place(inner, size.inner, -Math.PI / 2, 'inner');
  place(middle, size.middle, middle.length === 1 ? -Math.PI / 2 : -Math.PI / 2 + Math.PI / Math.max(middle.length, 2) / 2, 'middle');
  place(outer, size.outer, -Math.PI / 2, 'outer');

  // Saved passwords and codes aren't drawn. Their edges start where they are kept.
  const source = (need: string): string[] => {
    const node = nodes.get(need);
    if (!node) return [];
    if (node.kind === 'stored' && !node.held) return node.paths.flatMap((p) => p.needs).flatMap((n) => itemOf.get(n) ?? []);
    return [itemOf.get(need) ?? []].flat();
  };
  const found = new Map<string, { from: string; to: string; maybe: boolean }>();
  for (const account of accounts) {
    const to = itemOf.get(account.id)!;
    for (const path of account.paths) {
      for (const from of path.needs.flatMap(source)) {
        if (from === to) continue;
        const key = `${from}>${to}`;
        const old = found.get(key);
        found.set(key, { from, to, maybe: path.certainty === 'maybe' && (old?.maybe ?? true) });
      }
    }
  }
  const at = new Map(items.map((i) => [i.id, i]));
  const edges = [...found].map(([id, e]): RingEdge => ({ id, ...e, d: curve(at.get(e.from)!, at.get(e.to)!, cx, cy, tile, dot) }));

  return {
    width: size.width, height: size.height, compact, tile, dot, font: size.font, items, edges, itemOf,
    guides: [size.inner, size.middle, size.outer].map(([rx, ry]) => ({ rx: rx!, ry: ry! })),
  };
}

function curve(a: RingItem, b: RingItem, cx: number, cy: number, tile: { w: number; h: number }, dot: number): string {
  // Bend a little toward the centre, so long edges don't run along the rings.
  const mx = (a.x + b.x) / 2 + (cx - (a.x + b.x) / 2) * 0.22;
  const my = (a.y + b.y) / 2 + (cy - (a.y + b.y) / 2) * 0.22;
  const trim = (p: RingItem) => {
    const r = p.type === 'thing' ? dot + 3 : tile.h / 2 + 3;
    const length = Math.hypot(mx - p.x, my - p.y) || 1;
    return { x: p.x + ((mx - p.x) / length) * r, y: p.y + ((my - p.y) / length) * r };
  };
  const s = trim(a);
  const e = trim(b);
  const f = (n: number) => n.toFixed(1);
  return `M${f(s.x)} ${f(s.y)}Q${f(mx)} ${f(my)} ${f(e.x)} ${f(e.y)}`;
}
