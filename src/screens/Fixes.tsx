import { advice, service } from '../catalog';
import { indexNodes, type Graph } from '../engine';
import { list } from '../model/explain';
import type { FixReport, RejectedCard } from '../model/fixes';
import type { DominoMap } from '../model/types';
import { Button } from '../ui/Button';
import css from './Fixes.module.css';

interface Props {
  map: DominoMap;
  graph: Graph;
  report: FixReport;
  on: string[];
  onToggle: (id: string) => void;
  onDownload: () => void;
}

const NUMBERS = ['No', 'One fix that helps', 'Two fixes that help most', 'Three fixes that help most'];

export function Fixes({ map, report, on, onToggle, onDownload }: Props) {
  const { cards, rejected } = report;
  const india = map.sample || Object.values(map.info).some((i) => service(i.service)?.region === 'india');
  return (
    <div className={css.section}>
      <section aria-labelledby="fixes">
        <div className={css.head}>
          <div>
            <h2 id="fixes">{cards.length === 0 ? 'No fix to suggest' : NUMBERS[cards.length]}</h2>
            {cards.length > 0 && <p>Each one was tested by running every situation above again. Each count builds on the fixes before it.</p>}
          </div>
          {cards.length > 0 && <Button onClick={onDownload}>Download my fixes</Button>}
        </div>
        {cards.length === 0 ? (
          <p className={css.empty}>
            Domino knows no change that lowers the counts above without locking you out of something. Checking the settings of your most important accounts may show more.
          </p>
        ) : (
          <ol className={css.cards}>
            {cards.map(({ fix, changes }, i) => {
              const active = on.includes(fix.id);
              return (
                <li key={fix.id} className={css.card}>
                  <p className={css.meta}><span>Fix {i + 1}</span><span>{fix.minutes} minutes</span></p>
                  <h3>{fix.label}</h3>
                  <dl className={css.changes}>
                    {changes.slice(0, 3).map((c) => (
                      <div key={c.scenario.id}>
                        <dt>{c.scenario.label}: {c.scenario.mode === 'attack' ? 'fall' : 'locked out'}</dt>
                        <dd>{c.before} <span aria-hidden="true">→</span><span className="sr-only">to</span> <b>{c.after}</b></dd>
                      </div>
                    ))}
                    {changes.length === 0 && <div><dt>Fewer important accounts at risk, though no count changes</dt></div>}
                  </dl>
                  <ol className={css.steps}>{fix.steps.map((step) => <li key={step}>{step}</li>)}</ol>
                  <Button look={active ? 'on' : 'plain'} aria-pressed={active} onClick={() => onToggle(fix.id)}>
                    {active ? 'Undo this fix' : 'Try this fix'}
                  </Button>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      {rejected.length > 0 && <Rejected map={map} rejected={rejected} />}

      <section className={css.advice} aria-labelledby="advice">
        <h2 id="advice">Also worth doing</h2>
        <p>Domino can't measure these, so they aren't part of the counts.</p>
        <ul>
          {advice.filter((a) => a.region === 'global' || india).map((a) => (
            <li key={a.id}>
              <h3>{a.title}</h3>
              <p>{a.body}</p>
              <a href={a.source.url} target="_blank" rel="noopener noreferrer">Official page<span className="sr-only"> about: {a.title}</span></a>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Rejected({ map, rejected }: { map: DominoMap; rejected: RejectedCard[] }) {
  const nodes = indexNodes(map.graph);
  const shown = rejected.slice(0, 4);
  return (
    <section className={css.rejected} aria-labelledby="rejected">
      <div>
        <h2 id="rejected">Fixes we rejected</h2>
        <p>These sound sensible, and would make an attack harder. But on this map they would also lock you out, so Domino won't suggest them.</p>
      </div>
      <ul>
        {shown.map(({ fix, wouldLock, when }) => (
          <li key={fix.id}>
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 2l12 12M14 2L2 14" strokeWidth="1.8" fill="none" /></svg>
            <strong>{fix.label}</strong>
            <p>
              {when ? `If ${when.when}, you` : 'Even with nothing lost, you'} could no longer get into {list(wouldLock.map((id) => nodes.get(id)?.label ?? id))}.
            </p>
          </li>
        ))}
        {rejected.length > shown.length && <li><span /><p>{rejected.length - shown.length} more were rejected for the same reason.</p></li>}
      </ul>
    </section>
  );
}
