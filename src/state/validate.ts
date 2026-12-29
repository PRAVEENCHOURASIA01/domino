import { CATEGORIES, service, SLOTS } from '../catalog';
import type { GraphNode, Path } from '../engine';
import type { DominoMap, NodeInfo } from '../model/types';

/** Data from storage or a file is untrusted. Rebuild it field by field, or refuse it. */
const MAX_NODES = 6000;
const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isText = (x: unknown, max = 300): x is string => typeof x === 'string' && x.length <= max;
const RESERVED = new Set(['__proto__', 'constructor', 'prototype']);
const isId = (x: unknown): x is string => isText(x) && x !== '' && !RESERVED.has(x);

function readPath(x: unknown): Path | undefined {
  if (!isObject(x) || !Array.isArray(x.needs) || x.needs.length === 0 || x.needs.length > 20 || !x.needs.every(isId)) return undefined;
  if (x.certainty !== 'sure' && x.certainty !== 'maybe') return undefined;
  return { needs: [...x.needs], certainty: x.certainty };
}

function readNode(x: unknown): GraphNode | undefined {
  if (!isObject(x) || !isId(x.id) || !isText(x.label) || typeof x.held !== 'boolean' || !Array.isArray(x.paths) || x.paths.length > 50) return undefined;
  const { kind, importance } = x;
  if (kind !== 'thing' && kind !== 'known' && kind !== 'stored' && kind !== 'account') return undefined;
  if (typeof importance !== 'number' || !Number.isInteger(importance) || importance < 0 || importance > 5) return undefined;
  if ((kind === 'account') !== importance > 0) return undefined;
  const paths = x.paths.map(readPath);
  if (paths.includes(undefined)) return undefined;
  return { id: x.id, kind, label: x.label, importance, held: x.held, paths: paths as Path[] };
}

function readInfo(x: unknown): NodeInfo | undefined {
  if (!isObject(x) || typeof x.confirmed !== 'boolean') return undefined;
  const category = CATEGORIES.find((c) => c === x.category);
  const origin = (['sample', 'csv', 'hand'] as const).find((o) => o === x.origin);
  if (!category || !origin) return undefined;
  const info: NodeInfo = { category, origin, confirmed: x.confirmed };
  if (isText(x.service) && service(x.service)) info.service = x.service;
  if (isText(x.username)) info.username = x.username;
  if (isText(x.site)) info.site = x.site;
  if (isObject(x.slots)) {
    info.slots = {};
    for (const slot of SLOTS) if (isId(x.slots[slot])) info.slots[slot] = x.slots[slot];
  }
  return info;
}

export function readMap(x: unknown): DominoMap | undefined {
  if (!isObject(x) || x.version !== 1 || typeof x.sample !== 'boolean' || !isObject(x.graph) || !isObject(x.info)) return undefined;
  if (!Array.isArray(x.graph.nodes) || x.graph.nodes.length > MAX_NODES) return undefined;
  const nodes = x.graph.nodes.map(readNode);
  if (nodes.includes(undefined)) return undefined;
  const good = nodes as GraphNode[];
  const ids = new Set(good.map((n) => n.id));
  if (ids.size !== good.length) return undefined;
  const info: DominoMap['info'] = {};
  for (const n of good) {
    if (n.kind !== 'account') continue;
    const entry = readInfo(x.info[n.id]);
    if (!entry) return undefined;
    info[n.id] = entry;
  }
  return { version: 1, sample: x.sample, graph: { nodes: good }, info };
}
