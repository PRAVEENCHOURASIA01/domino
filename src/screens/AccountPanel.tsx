import { useMemo, useState } from 'react';
import { service } from '../catalog';
import { indexNodes, smallestDoors, type Graph, type Path } from '../engine';
import { attackName, chainLabels, list, lockStory, run } from '../model/explain';
import { updateNode } from '../model/build';
import type { DominoMap, Scenario } from '../model/types';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import form from '../ui/Form.module.css';
import { IMPORTANCE, Select } from './AccountCard';
import css from './Panels.module.css';

interface Props {
  map: DominoMap;
  graph: Graph;
  id: string;
  scenario?: Scenario;
  onClose: () => void;
  onSave: (map: DominoMap) => void;
  onDelete: (id: string) => void;
}

export function AccountPanel(props: Props) {
  const [editing, setEditing] = useState(false);
  const node = props.map.graph.nodes.find((n) => n.id === props.id);
  if (!node) return null;
  return (
    <Dialog title={editing ? `Edit ${node.label}` : node.label} side onClose={props.onClose}>
      {editing ? <Edit {...props} onDone={() => setEditing(false)} /> : <Details {...props} onEdit={() => setEditing(true)} />}
    </Dialog>
  );
}

const ORIGIN = {
  sample: 'Sample data. Ananya is invented, and her settings are only examples.',
  csv: 'The site and username came from your password file.',
  hand: 'You added this account.',
};

function Details({ map, graph, id, scenario, onEdit }: Props & { onEdit: () => void }) {
  const nodes = useMemo(() => indexNodes(graph), [graph]);
  const node = nodes.get(id)!;
  const info = map.info[id]!;
  const s = service(info.service);
  const outcome = useMemo(() => scenario && run(graph, scenario), [graph, scenario]);
  const doors = useMemo(() => smallestDoors(graph, id), [graph, id]);
  const hit = outcome?.waveOf[id];
  const label = (x: string) => nodes.get(x)?.label ?? x;

  return (
    <>
      {outcome && (
        <p className={css.state} data-state={hit ? outcome.scenario.mode : undefined}>
          {hit
            ? outcome.scenario.mode === 'attack'
              ? <>{outcome.scenario.label}: falls in wave {hit}. {chainLabels(graph, outcome, id).join(' → ')}</>
              : <>{outcome.scenario.label}: locked out. {lockStory(graph, outcome, id).sentence}</>
            : outcome.scenario.items.includes(id) ? <>{outcome.scenario.label}: this is where it starts.</> : <>{outcome.scenario.label}: {outcome.scenario.mode === 'attack' ? 'not reached on this map.' : 'you would still have a way in on this map.'}</>}
        </p>
      )}

      <section className={css.block}>
        <h3>Ways in</h3>
        <ul className={css.ways}>
          {node.paths.map((p) => (
            <li key={p.needs.join()}>
              {list(p.needs.map(label))}
              {p.certainty === 'maybe' && <small>{info.confirmed ? 'The service might allow this, but does not promise it.' : 'Usual setting. Please check yours.'}</small>}
            </li>
          ))}
          {node.paths.length === 0 && <li>No ways in are recorded. Edit this account to add one.</li>}
        </ul>
        {!info.confirmed && <p>You haven't confirmed these settings yet.</p>}
      </section>

      <section className={css.block}>
        <h3>The least someone would need</h3>
        {doors.length > 0 ? (
          <>
            <p>Any one of these could be enough to open it.</p>
            <ul className={css.doors}>{doors.slice(0, 8).map((d) => <li key={d.join()}>{d.map((x) => attackName(label(x))).join(' + ')}</li>)}</ul>
          </>
        ) : (
          <p>No set of three things or fewer opens this account on this map.</p>
        )}
      </section>

      <section className={css.block}>
        <h3>Where this comes from</h3>
        <p>{ORIGIN[info.origin]}</p>
        {info.username && <p>Username: {info.username}</p>}
        {s && (
          <>
            <p>
              {map.sample
                ? `For how ${s.name} really works, read its own help pages.`
                : `${s.status === 'verified' ? `The options come from ${s.name}'s own help pages` : `These are usual settings, not confirmed on ${s.name}'s own pages`}, last checked on ${s.lastChecked}.`}
              {s.note && ` ${s.note}`}
            </p>
            <ul>{s.sources.slice(0, 2).map((x, i) => <li key={x.url}><a href={x.url} target="_blank" rel="noopener noreferrer">{s.name} help page{s.sources.length > 1 ? ` ${i + 1}` : ''}</a></li>)}</ul>
          </>
        )}
      </section>
      <div className={form.row}><Button look="primary" onClick={onEdit}>Edit this account</Button></div>
    </>
  );
}

function Edit({ map, id, onSave, onDelete, onDone }: Props & { onDone: () => void }) {
  const node = map.graph.nodes.find((n) => n.id === id)!;
  const nodes = indexNodes(map.graph);
  const [name, setName] = useState(node.label);
  const [importance, setImportance] = useState(node.importance);
  const [paths, setPaths] = useState<Path[]>(node.paths);
  const [adding, setAdding] = useState<string[]>([]);
  // Other accounts' saved passwords would only be noise here.
  const choices = map.graph.nodes.filter((n) => n.id !== id && (!n.id.startsWith('vault:') || n.id === `vault:${id}`));
  const same = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

  const save = () => {
    // Ticking the box for a new way in and forgetting to press "Add" shouldn't lose it.
    const all = adding.length > 0 && !paths.some((p) => same(p.needs, adding)) ? [...paths, { needs: adding, certainty: 'sure' as const }] : paths;
    onSave(updateNode(map, id, { label: name.trim() || node.label, importance, paths: all }, { confirmed: true }));
    onDone();
  };

  return (
    <>
      <label className={form.field}>
        <span className={form.label}>Name</span>
        <input className={form.input} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
      </label>
      <Select label="How much does it matter?" value={String(importance)} options={IMPORTANCE.slice(1).map((label, i) => ({ id: String(i + 1), label }))} onChange={(v) => setImportance(Number(v))} />

      <section className={css.block}>
        <h3>Ways in</h3>
        <p>Tick the ones you know work. Remove the ones that don't exist.</p>
        <ul>
          {paths.map((p, i) => {
            const text = list(p.needs.map((x) => nodes.get(x)?.label ?? x));
            return (
              <li key={p.needs.join()} className={css.edit}>
                <label className={form.tick}>
                  <input type="checkbox" checked={p.certainty === 'sure'} onChange={(e) => setPaths(paths.map((x, j) => (j === i ? { ...x, certainty: e.target.checked ? 'sure' : 'maybe' } : x)))} />
                  <span>{text}</span>
                </label>
                <button type="button" className={css.remove} aria-label={`Remove: ${text}`} onClick={() => setPaths(paths.filter((_, j) => j !== i))}>
                  <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="1.6" /></svg>
                </button>
              </li>
            );
          })}
          {paths.length === 0 && <li className={css.muted}>None yet.</li>}
        </ul>
      </section>

      <details className={css.more}>
        <summary><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2v12M2 8h12" stroke="currentColor" strokeWidth="1.6" /></svg>Add a way in</summary>
        <fieldset className={form.group}>
          <legend>Tick everything this way needs, all together</legend>
          {choices.map((n) => (
            <label key={n.id} className={form.tick}>
              <input type="checkbox" checked={adding.includes(n.id)} onChange={() => setAdding(adding.includes(n.id) ? adding.filter((x) => x !== n.id) : [...adding, n.id])} />
              <span>{n.label}</span>
            </label>
          ))}
        </fieldset>
        <Button disabled={adding.length === 0 || paths.some((p) => same(p.needs, adding))} onClick={() => { setPaths([...paths, { needs: adding, certainty: 'sure' }]); setAdding([]); }}>Add this way in</Button>
      </details>

      <div className={form.row}>
        <Button look="primary" onClick={save}>Save changes</Button>
        <Button onClick={onDone}>Cancel</Button>
        <Button look="quiet" onClick={() => onDelete(id)}>Delete account</Button>
      </div>
    </>
  );
}
