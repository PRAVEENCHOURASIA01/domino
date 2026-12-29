import { useMemo } from 'react';
import type { Graph } from '../engine';
import { causes, list, type Outcome } from '../model/explain';
import { indexNodes } from '../engine';
import type { DominoMap } from '../model/types';
import { Icon } from './Icon';
import { layoutRing, type RingItem } from './layout';
import { litEdges } from './lit';
import css from './Ring.module.css';

interface Props {
  map: DominoMap;
  /** The graph being simulated: the map's own, or with fixes applied. */
  graph: Graph;
  outcome?: Outcome;
  /** How many waves have happened so far. */
  step: number;
  /** Changes on every replay, so the animation starts again. */
  runId?: number;
  /** Accounts that a fix has kept out of this result. */
  improved?: Set<string>;
  compact: boolean;
  selected?: string;
  onPick?: (id: string) => void;
}

export function Ring({ map, graph, outcome, step, runId = 0, improved, compact, selected, onPick }: Props) {
  // Positions come from the map without fixes. Edges come from the graph being shown.
  const ring = useMemo(() => {
    const base = layoutRing(map.graph, map.info, compact);
    if (graph === map.graph) return base;
    const paper = graph.nodes.filter((n) => n.kind === 'stored' && n.held).map((n) => n.id);
    const now = layoutRing({ nodes: graph.nodes.filter((n) => n.kind !== 'known' || map.graph.nodes.some((m) => m.id === n.id)) }, map.info, compact);
    const items = base.items.map((item) => (item.id === 'paper' ? { ...item, members: paper } : item));
    return { ...now, items };
  }, [map, graph, compact]);

  const lit = useMemo(() => (outcome ? litEdges(graph, ring, outcome) : new Map<string, number>()), [graph, ring, outcome]);
  const mode = outcome?.scenario.mode;
  const started = new Set(outcome?.scenario.items ?? []);

  const waveOf = (item: RingItem): number => {
    const waves = item.members.map((id) => outcome?.waveOf[id] ?? Infinity);
    return Math.min(...waves);
  };

  return (
    <svg
      className={`${css.ring} ${mode ? css[mode] : ''}`}
      viewBox={`0 0 ${ring.width} ${ring.height}`}
      fontSize={ring.font}
      role="group"
      aria-label="Ring diagram of your accounts. The list has the same information in words."
      data-compact={compact || undefined}
    >
      <g className={css.guides} aria-hidden="true">
        {ring.guides.map((g, i) => (
          <ellipse key={i} cx={ring.width / 2} cy={guideCentre(ring.items, ring.height, compact)} rx={g.rx} ry={g.ry} />
        ))}
      </g>

      <g aria-hidden="true">
        {ring.edges.map((e) => {
          const wave = lit.get(e.id);
          const on = wave !== undefined && step >= wave;
          return <path key={on ? `${e.id}:${runId}` : e.id} d={e.d} pathLength={e.maybe ? undefined : 1} className={`${css.edge} ${e.maybe ? css.maybe : ''} ${on ? css.on : ''}`} />;
        })}
      </g>

      {ring.items.map((item) => {
        const wave = waveOf(item);
        const down = step >= wave;
        const start = item.members.some((id) => started.has(id));
        const better = !down && !start && item.members.some((id) => improved?.has(id));
        const state = down ? css.down : start ? css.start : better ? css.better : '';
        const name = describe(item, { graph, outcome, down, wave, start, better });
        const clickable = item.type === 'account' && onPick !== undefined;
        const props = clickable
          ? {
              role: 'button',
              tabIndex: 0,
              onClick: () => onPick(item.id),
              onKeyDown: (event: React.KeyboardEvent) => {
                if (event.key !== 'Enter' && event.key !== ' ') return;
                event.preventDefault();
                onPick(item.id);
              },
            }
          : { role: 'img' };
        const reach = item.type === 'thing' ? ring.dot : Math.max(24, ring.tile.w);
        const above = Math.min(reach, 26);
        // Take in a level label too, so the focus frame never cuts through the name.
        const below = item.type === 'thing' || item.labelTurn !== 0 || item.anchor !== 'middle' ? above : item.labelY - item.y + ring.font * (1.1 * item.lines.length - 0.6);
        const empty = item.id === 'paper' && item.members.length === 0;
        return (
          <g key={item.id} data-item={item.id} className={`${css.item} ${css[item.type]} ${clickable ? css.live : ''} ${state} ${selected === item.id ? css.selected : ''} ${empty ? css.empty : ''}`}>
            {/* The drawing is hidden from screen readers. The button (or image) below it carries the full name. */}
            <g aria-hidden="true">
            {item.type === 'thing' ? (
              <g transform={`translate(${item.x} ${item.y})`} className={css.dot}>
                <circle r={ring.dot} />
                <g transform={`scale(${ring.dot / 15})`}><Icon name={item.icon!} /></g>
                {start && mode === 'lockout' && <path d={`M${-ring.dot * 0.72} ${ring.dot * 0.72}L${ring.dot * 0.72} ${-ring.dot * 0.72}`} className={css.slash} />}
              </g>
            ) : (
              <g transform={`translate(${item.x} ${item.y})`}>
                <Tile key={down ? `d${runId}` : 'up'} w={ring.tile.w} h={ring.tile.h} more={item.type === 'more'} label={down ? String(wave) : start ? '●' : better ? '✓' : ''} crossed={down && mode === 'lockout'} />
              </g>
            )}
            {!(compact && item.type === 'thing') && (
              <text
                className={css.label}
                x={item.labelX}
                y={item.labelY}
                textAnchor={item.anchor}
                dominantBaseline={item.labelTurn !== 0 || item.anchor !== 'middle' ? 'central' : undefined}
                transform={item.labelTurn !== 0 ? `rotate(${item.labelTurn} ${item.labelX} ${item.labelY})` : undefined}
              >
                {item.lines.map((line, i) => (
                  <tspan key={i} x={item.labelX} dy={i === 0 ? 0 : ring.font * 1.1}>{line}</tspan>
                ))}
              </text>
            )}
            </g>
            <g data-node={item.id} className={css.target} aria-label={name} {...props}>
              <rect className={css.hit} x={item.x - reach} y={item.y - above} width={2 * reach} height={above + below} rx="6" />
            </g>
          </g>
        );
      })}
    </svg>
  );
}

function guideCentre(items: RingItem[], height: number, compact: boolean): number {
  const ys = items.filter((i) => i.type !== 'thing').map((i) => i.y);
  return ys.length > 3 ? (Math.min(...ys) + Math.max(...ys)) / 2 : height / 2 - (compact ? 10 : 13);
}

function Tile({ w, h, label, crossed, more }: { w: number; h: number; label: string; crossed: boolean; more: boolean }) {
  return (
    <g className={css.tile}>
      {more && <rect x={-w / 2 + 4} y={-h / 2 - 4} width={w} height={h} rx={w / 7} className={css.behind} />}
      <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={w / 7} className={css.face} />
      {!label && <path d={`M${-w / 2 + 4} 0H${w / 2 - 4}`} className={css.middle} />}
      {crossed && <path d={`M${-w / 2 + 2} ${-h / 2 + 2}L${w / 2 - 2} ${h / 2 - 2}M${w / 2 - 2} ${-h / 2 + 2}L${-w / 2 + 2} ${h / 2 - 2}`} className={css.cross} />}
      {crossed && <circle r={w * 0.36} className={css.badge} />}
      {label && <text className={css.wave} fontSize={w * 0.46} textAnchor="middle" dominantBaseline="central">{label}</text>}
    </g>
  );
}

function describe(item: RingItem, s: { graph: Graph; outcome?: Outcome; down: boolean; wave: number; start: boolean; better: boolean }): string {
  const nodes = indexNodes(s.graph);
  if (item.type === 'thing') {
    if (item.id === 'memory') return `Things you remember: ${item.members.length}`;
    if (item.id === 'paper') return item.members.length > 0 ? `On paper: ${list(item.members.map((id) => nodes.get(id)?.label ?? id))}` : 'On paper: nothing yet';
    const label = nodes.get(item.id)?.label ?? item.label;
    return s.start ? `${label}, ${s.outcome?.scenario.mode === 'attack' ? 'taken' : 'lost'}` : label;
  }
  if (item.type === 'more') {
    const hit = item.members.filter((id) => s.outcome?.waveOf[id] !== undefined).length;
    return `${item.members.length} more accounts${s.down ? `, ${hit} of them ${s.outcome?.scenario.mode === 'attack' ? 'fall' : 'are locked out'}` : ''}`;
  }
  if (s.start) return `${item.label}, where it starts`;
  if (s.better) return `${item.label}, kept standing by a fix`;
  if (!s.down || !s.outcome) return item.label;
  if (s.outcome.scenario.mode === 'lockout') return `${item.label}, locked out in wave ${s.wave}`;
  const why = causes(s.graph, s.outcome, item.id).map((id) => nodes.get(id)?.label ?? id);
  return `${item.label}, falls in wave ${s.wave}, because of ${list(why)}`;
}
