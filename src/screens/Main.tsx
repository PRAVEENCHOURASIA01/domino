import { useMemo } from 'react';
import { indexNodes, type Graph, type Mode } from '../engine';
import { chainLabels, lockStory, mainLoop, run, unconfirmed, type Outcome } from '../model/explain';
import { countFor, type FixReport } from '../model/fixes';
import type { DominoMap, Scenario } from '../model/types';
import { Icon } from '../ring/Icon';
import { Ring } from '../ring/Ring';
import { Button } from '../ui/Button';
import { useNarrow, usePlayback } from '../ui/hooks';
import { Tally } from '../ui/Tally';
import { Fixes } from './Fixes';
import css from './Main.module.css';

export interface MainProps {
  map: DominoMap;
  graph: Graph;
  scenarios: Scenario[];
  report: FixReport;
  fixesOn: string[];
  mode: Mode;
  scenario?: Scenario;
  selected?: string;
  onMode: (mode: Mode) => void;
  onScenario: (id: string) => void;
  onAccount: (id: string) => void;
  onToggleFix: (id: string) => void;
  onDownload: () => void;
  onAdd: () => void;
  onUndo: () => void;
}

const QUESTIONS: Record<Mode, string> = {
  attack: 'If someone gets one of these, what else could they reach?',
  lockout: 'If you lose one of these, what can you not get back into?',
};

export function Main(props: MainProps) {
  const { map, graph, scenarios, scenario, mode, fixesOn } = props;
  const outcome = useMemo(() => scenario && run(graph, scenario), [graph, scenario]);
  const before = useMemo(() => (scenario && graph !== map.graph ? run(map.graph, scenario) : undefined), [map, graph, scenario]);
  const improved = useMemo(
    () => new Set(before && outcome ? Object.keys(before.waveOf).filter((id) => outcome.waveOf[id] === undefined) : []),
    [before, outcome],
  );
  // The waves are part of the key, so editing the map plays the new result from the start.
  const play = usePlayback(scenario && outcome && JSON.stringify([scenario.id, fixesOn, outcome.waves]), outcome?.waves.length ?? 0);
  const [stage, narrow] = useNarrow(560);
  const total = graph.nodes.filter((n) => n.kind === 'account').length;
  const reached = outcome ? outcome.waves.slice(0, play.step).flat().length : 0;

  if (total === 0) {
    return (
      <section className={css.result}>
        <h1>No accounts yet</h1>
        <p className={css.verdict}>Add your email account first. It is usually the one that opens the others.</p>
        <Button look="primary" onClick={props.onAdd}>Add an account</Button>
      </section>
    );
  }

  return (
    <>
      <h1 className="sr-only">What could happen to your accounts</h1>
      <p className="sr-only" role="status">{outcome ? announce(outcome) : ''}</p>

      <div className={css.board} data-board>
        <section className={css.scenarios} aria-label="What could go wrong">
          <div className={css.switch} role="group" aria-label="Which question">
            <button type="button" aria-pressed={mode === 'attack'} onClick={() => props.onMode('attack')}>Attack</button>
            <button type="button" aria-pressed={mode === 'lockout'} onClick={() => props.onMode('lockout')}>Lockout</button>
          </div>
          <p className={css.question}>{QUESTIONS[mode]}</p>
          <ul>
            {scenarios.filter((s) => s.mode === mode).map((s) => (
              <ScenarioRow key={s.id} scenario={s} base={countFor(map.graph, s)} now={countFor(graph, s)} total={total} active={s.id === scenario?.id} onPick={() => props.onScenario(s.id)} />
            ))}
          </ul>
        </section>

        <Result {...props} outcome={outcome} reached={reached} total={total} before={before?.count} />

        <section className={css.diagram} aria-label="Diagram">
          <div ref={stage} className={css.stage}>
            <Ring map={map} graph={graph} outcome={outcome} step={play.step} runId={play.runId} improved={improved} compact={narrow} selected={props.selected} onPick={props.onAccount} />
          </div>
          {narrow && <Legend map={map} graph={graph} />}
          <div className={css.controls}>
            {outcome && outcome.waves.length > 0 && (
              <>
                <Button onClick={play.back} disabled={play.step === 0}>Back</Button>
                <span className={css.progress}>{play.step === 0 ? 'Start' : `Wave ${play.step} of ${outcome.waves.length}`}</span>
                <Button onClick={play.next} disabled={play.step >= outcome.waves.length}>Next</Button>
                <Button onClick={play.replay}>Replay</Button>
              </>
            )}
          </div>
        </section>
      </div>

      <Fixes report={props.report} on={fixesOn} graph={graph} map={map} onToggle={props.onToggleFix} onDownload={props.onDownload} />
    </>
  );
}

function ScenarioRow({ scenario, base, now, total, active, onPick }: { scenario: Scenario; base: number; now: number; total: number; active: boolean; onPick: () => void }) {
  return (
    <li>
      <button type="button" className={css.scenario} aria-pressed={active} onClick={onPick}>
        <strong>{scenario.label}</strong>
        <span className={css.score}>
          {base !== now && <><s><span className="sr-only">was </span>{base}</s> </>}
          {base !== now ? <ins><span className="sr-only">now </span>{now}</ins> : now} of {total}
        </span>
        <Tally count={now} total={total} mode={scenario.mode} />
      </button>
    </li>
  );
}

const announce = (o: Outcome): string =>
  o.count === 0
    ? `${o.scenario.label}: no accounts ${o.scenario.mode === 'attack' ? 'fall' : 'are locked out'} on this map.`
    : `${o.scenario.label}: ${o.count} of ${o.total} accounts could ${o.scenario.mode === 'attack' ? 'fall' : 'be locked out'}, in ${o.waves.length} ${o.waves.length === 1 ? 'wave' : 'waves'}.`;

function Result({ map, graph, report, fixesOn, onUndo, outcome, reached, total, before, onAccount }: MainProps & { outcome?: Outcome; reached: number; total: number; before?: number }) {
  const nodes = useMemo(() => indexNodes(graph), [graph]);
  if (!outcome) {
    return (
      <section className={css.result} aria-label="What happens">
        <p className={css.count}><b>{total}</b><small>accounts</small></p>
        <p className={css.verdict}>All standing. Pick something that could go wrong and watch what follows.</p>
      </section>
    );
  }

  const attack = outcome.scenario.mode === 'attack';
  const loop = mainLoop(graph, outcome);
  const guesses = outcome.waves.flat().filter((id) => unconfirmed(map, graph, id));
  const spared = graph.nodes.filter((n) => n.kind === 'account' && outcome.waveOf[n.id] === undefined && !outcome.scenario.items.includes(n.id));

  return (
    <section className={`${css.result} ${css[outcome.scenario.mode]}`} aria-label="What happens">
      <h2 className="sr-only">{outcome.scenario.label}</h2>
      <p className={css.count} data-testid="count">
        <b>{reached}</b>
        <small>of {total}</small>
      </p>
      <p className={css.verdict}>
        {outcome.count === 0
          ? `Nothing on this map ${attack ? 'falls' : 'locks'} if ${outcome.scenario.when}. Services can have other ways in that Domino can't see.`
          : `${outcome.count === 1 ? 'account' : 'accounts'} could ${attack ? 'fall' : 'lock you out'} if ${outcome.scenario.when}.`}
      </p>
      <div className={css.after}>
        {fixesOn.length > 0 && (
          <>
            <span className={css.on}>{fixesOn.length === 1 ? '1 fix is on' : `${fixesOn.length} fixes are on`}{before !== undefined && before !== outcome.count && `: it was ${before}`}</span>
            <Button look="quiet" onClick={onUndo}>Undo {fixesOn.length === 1 ? 'it' : 'them'}</Button>
          </>
        )}
        {report.cards.length > 0 && <a href="#fixes">{fixesOn.length > 0 ? 'Back to the fixes' : 'See what would help'}</a>}
      </div>
      {loop && <p className={css.key}>{loop} Each one waits for the other.</p>}
      {guesses.length > 0 && (
        <p className={css.note}>
          {guesses.length === outcome.count ? 'This' : `${guesses.length} of these`} {guesses.length === 1 || guesses.length === outcome.count ? 'depends' : 'depend'} on settings you haven't confirmed. Open an account to check it.
        </p>
      )}

      {outcome.waves.map((wave, i) => (
        <div key={i} className={css.wave}>
          <h3><span>Wave {i + 1}</span><span>{wave.length}</span></h3>
          <ul>
            {[...wave].sort((a, b) => nodes.get(b)!.importance - nodes.get(a)!.importance).map((id) => (
              <li key={id}>
                <button type="button" className={css.account} onClick={() => onAccount(id)}>
                  <strong>{nodes.get(id)!.label}</strong>
                  <span>{attack ? chainLabels(graph, outcome, id).join(' → ') : lockStory(graph, outcome, id).sentence}</span>
                  {map.info[id]?.confirmed === false && <em>Not confirmed</em>}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}

      {spared.length > 0 && (
        <details className={css.spared}>
          <summary>{spared.length} {attack ? 'not reached' : 'you could still open'} on this map</summary>
          <ul>
            {spared.map((n) => (
              <li key={n.id}><button type="button" className={css.account} onClick={() => onAccount(n.id)}><strong>{n.label}</strong></button></li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

/** On small screens the inner ring shows only icons, so name them here. */
function Legend({ map, graph }: { map: DominoMap; graph: Graph }) {
  const has = new Set(graph.nodes.map((n) => n.id));
  const kinds = new Set(map.graph.nodes.map((n) => n.kind));
  const entries = [
    has.has('sim') && (['sim', 'SIM'] as const),
    has.has('phone') && (['phone', 'Phone'] as const),
    has.has('authenticator') && (['authenticator', 'Authenticator'] as const),
    has.has('bank_card') && (['card', 'Card'] as const),
    (has.has('aadhaar') || has.has('pan')) && (['id', [has.has('aadhaar') && 'Aadhaar', has.has('pan') && 'PAN'].filter(Boolean).join(', ')] as const),
    kinds.has('known') && (['memory', 'Memory'] as const),
    (['paper', 'Paper'] as const),
  ].filter((x) => x !== false);
  return (
    <ul className={css.legend} aria-label="Icons in the middle">
      {entries.map(([name, label]) => (
        <li key={name}><svg width="16" height="16" viewBox="-8 -8 16 16" aria-hidden="true"><Icon name={name} /></svg>{label}</li>
      ))}
    </ul>
  );
}
