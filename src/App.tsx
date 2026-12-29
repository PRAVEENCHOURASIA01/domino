import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import css from './App.module.css';
import { sampleMap } from './data/sample';
import { applyFix, type Mode } from './engine';
import { removeNode } from './model/build';
import { checklist, fixReport } from './model/fixes';
import { scenariosFor } from './model/scenarios';
import type { DominoMap } from './model/types';
import { loadSetup, setupNow } from './later';
import { AccountPanel } from './screens/AccountPanel';
import { AddDialog, ClearDialog, ItemsDialog, OpenDialog, ProofDialog, SaveDialog } from './screens/Dialogs';
import { Main } from './screens/Main';
import { Start } from './screens/Start';
import { download } from './state/download';
import { loadSession, saveSession } from './state/session';
import { Button } from './ui/Button';
import { Mark } from './ui/Mark';

/** Fetched right after the first paint (see main.tsx), so opening it later needs no request. */
const LazySetup = lazy(loadSetup);

type Panel = 'add' | 'items' | 'save' | 'open' | 'clear' | 'proof';

export function App() {
  const [saved] = useState(loadSession);
  const [map, setMap] = useState<DominoMap | undefined>(saved?.map);
  const [fixesOn, setFixesOn] = useState<string[]>(saved?.fixesOn ?? []);
  const [scenarioId, setScenarioId] = useState<string | undefined>(saved?.scenarioId);
  const [mode, setMode] = useState<Mode>();
  const [setup, setSetup] = useState<{ file?: File; withFile: boolean; Screen: typeof LazySetup | NonNullable<ReturnType<typeof setupNow>> }>();
  const [panel, setPanel] = useState<Panel>();
  const [account, setAccount] = useState<string>();
  const menu = useRef<HTMLDetailsElement>(null);

  const scenarios = useMemo(() => (map ? scenariosFor(map) : []), [map]);
  const report = useMemo(() => (map ? fixReport(map, scenarios) : { cards: [], rejected: [] }), [map, scenarios]);
  // Applied in the order they are shown, whatever order they were clicked in.
  const active = report.cards.filter((c) => fixesOn.includes(c.fix.id)).map((c) => c.fix);
  const activeKey = active.map((f) => f.id).join();
  const graph = useMemo(() => (map ? active.reduce(applyFix, map.graph) : undefined), [map, activeKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const scenario = scenarios.find((s) => s.id === scenarioId);

  useEffect(() => saveSession(map && { map, fixesOn, scenarioId }), [map, fixesOn, scenarioId]);

  useEffect(() => {
    const close = (event: Event) => {
      if (menu.current?.open && !(event.target instanceof Node && menu.current.contains(event.target))) menu.current.open = false;
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && menu.current?.open) {
        menu.current.open = false;
        menu.current.querySelector('summary')?.focus();
      }
    };
    // A file dropped beside the drop zone would otherwise open in the tab, passwords and all.
    const keepOut = (event: DragEvent) => event.preventDefault();
    addEventListener('dragover', keepOut);
    addEventListener('drop', keepOut);
    addEventListener('click', close);
    addEventListener('keydown', escape);
    return () => {
      removeEventListener('dragover', keepOut);
      removeEventListener('drop', keepOut);
      removeEventListener('click', close);
      removeEventListener('keydown', escape);
    };
  }, []);

  const show = (next: DominoMap | undefined) => {
    setMap(next);
    setFixesOn([]);
    setScenarioId(undefined);
    setMode(undefined);
    setAccount(undefined);
    setPanel(undefined);
    setSetup(undefined);
    scrollTo(0, 0);
  };
  // Picked once here, so the screen can't be swapped (and lose its answers) while it is open.
  const begin = (withFile: boolean, file?: File) => setSetup({ file, withFile, Screen: setupNow() ?? LazySetup });
  const edit = (next: DominoMap) => setMap(next);
  const pickMode = (next: Mode) => {
    setMode(next);
    if (scenario && scenario.mode !== next) setScenarioId(undefined);
  };
  const open = (next: Panel) => {
    if (menu.current) {
      menu.current.open = false;
      // Focus goes back to the menu when the dialog closes.
      menu.current.querySelector('summary')?.focus();
    }
    setPanel(next);
  };
  const close = () => setPanel(undefined);

  /** Trying a fix should be seen, so show the situation it changes most and bring the diagram into view. */
  const toggleFix = (id: string) => {
    if (fixesOn.includes(id)) return setFixesOn(fixesOn.filter((x) => x !== id));
    setFixesOn([...fixesOn, id]);
    const changes = report.cards.find((c) => c.fix.id === id)?.changes ?? [];
    if (changes[0] && !changes.some((c) => c.scenario.id === scenarioId)) {
      setScenarioId(changes[0].scenario.id);
      setMode(changes[0].scenario.mode);
    }
    const target = matchMedia('(min-width: 720px)').matches ? '[data-board]' : '[data-testid=count]';
    requestAnimationFrame(() => document.querySelector(target)?.scrollIntoView({ block: 'start' }));
  };

  return (
    <div className={css.shell}>
      <header className={css.header}>
        <span className={css.brand}><Mark />Domino</span>
        {map?.sample && !setup && <span className={css.sample}>Sample data</span>}
        {(map || setup) && <Button look="quiet" className={css.wide} onClick={() => setPanel('proof')}>Check it yourself</Button>}
        {map && !setup && (
          <details ref={menu} className={css.menu}>
            <summary>Your map</summary>
            <ul>
              <li><button type="button" onClick={() => open('add')}>Add an account</button></li>
              <li><button type="button" onClick={() => open('items')}>Edit your items</button></li>
              <li><button type="button" onClick={() => { if (menu.current) menu.current.open = false; begin(true); }}>Use a passwords file</button></li>
              <li><button type="button" onClick={() => open('save')}>Save a copy</button></li>
              <li><button type="button" onClick={() => open('open')}>Open a copy</button></li>
              <li><button type="button" onClick={() => open('clear')}>Clear everything</button></li>
            </ul>
          </details>
        )}
      </header>

      {setup ? (
        <Suspense fallback={<main><p role="status" className="sr-only">Loading…</p></main>}>
          <setup.Screen file={setup.file} withFile={setup.withFile} onDone={show} onCancel={() => setSetup(undefined)} />
        </Suspense>
      ) : map && graph ? (
        <main>
          <Main
            map={map}
            graph={graph}
            scenarios={scenarios}
            report={report}
            fixesOn={active.map((f) => f.id)}
            mode={mode ?? scenario?.mode ?? 'attack'}
            scenario={scenario}
            selected={account}
            onMode={pickMode}
            onScenario={setScenarioId}
            onAccount={setAccount}
            onToggleFix={toggleFix}
            onUndo={() => setFixesOn([])}
            onDownload={() => download('my-domino-fixes.txt', checklist(report), 'text/plain')}
            onAdd={() => setPanel('add')}
          />
        </main>
      ) : (
        <Start
          onSample={() => show(sampleMap())}
          onFile={(file) => begin(true, file)}
          onHand={() => begin(false)}
          onOpen={() => setPanel('open')}
          onProof={() => setPanel('proof')}
        />
      )}

      <footer className={css.footer}>
        <p>Domino works from the settings you give it. Services make extra checks it can't see, so a real result could be better or worse.</p>
        {(map || setup) && <Button look="quiet" className={css.slim} onClick={() => setPanel('proof')}>Check it yourself</Button>}
        <a href="https://github.com/PRAVEENCHOURASIA01/domino" target="_blank" rel="noopener noreferrer">Source code</a>
      </footer>

      {panel === 'add' && map && <AddDialog map={map} onSave={edit} onClose={close} />}
      {panel === 'items' && map && <ItemsDialog map={map} onSave={edit} onClose={close} onAccount={(id) => { close(); setAccount(id); }} />}
      {panel === 'save' && map && <SaveDialog map={map} onClose={close} />}
      {panel === 'open' && <OpenDialog onOpen={show} onClose={close} />}
      {panel === 'clear' && <ClearDialog onClear={() => show(undefined)} onClose={close} />}
      {panel === 'proof' && <ProofDialog onClose={close} />}
      {account && map && graph && (
        <AccountPanel
          key={account}
          map={map}
          graph={graph}
          id={account}
          scenario={scenario}
          onClose={() => setAccount(undefined)}
          onSave={edit}
          onDelete={(id) => {
            setAccount(undefined);
            edit(removeNode(map, id));
          }}
        />
      )}
    </div>
  );
}
