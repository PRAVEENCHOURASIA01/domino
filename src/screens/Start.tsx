import { useMemo, useRef } from 'react';
import { sampleMap } from '../data/sample';
import { run } from '../model/explain';
import { scenariosFor } from '../model/scenarios';
import { Ring } from '../ring/Ring';
import { Button } from '../ui/Button';
import { useNarrow } from '../ui/hooks';
import poster from '../film-poster.jpg';
import css from './Start.module.css';

interface Props {
  onSample: () => void;
  onFile: (file: File) => void;
  onHand: () => void;
  onOpen: () => void;
  onProof: () => void;
}

export function Start({ onSample, onFile, onHand, onOpen, onProof }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const map = useMemo(() => sampleMap(), []);
  // The picture is a real result from the engine, shown at its last wave.
  const outcome = useMemo(() => run(map.graph, scenariosFor(map)[0]!), [map]);
  const [ref, narrow] = useNarrow(560);

  return (
    <main
      className={css.start}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const file = e.dataTransfer.files[0];
        if (file) onFile(file);
      }}
    >
      <div>
        <h1>One lost SIM can tip over the rest</h1>
        <p className={css.lead}>Domino shows which of your accounts could fall if someone gets your SIM, phone or email, what you could lose if they went missing, and the three fixes that help most.</p>
        <div className={css.actions}>
          <Button look="primary" onClick={onSample}>Try with sample data</Button>
          <Button onClick={() => input.current?.click()}>Use my saved passwords file</Button>
          <input ref={input} type="file" accept=".csv,text/csv" hidden aria-label="Password export file" onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); }} />
        </div>
        <div className={css.more}>
          <Button look="quiet" onClick={onHand}>Add by hand</Button>
          <Button look="quiet" onClick={onOpen}>Open a saved copy</Button>
        </div>
        <p className={css.privacy}>
          Everything stays on this device. There is no account, no tracking and no server collecting your data. <button type="button" onClick={onProof}>Check it yourself</button>
        </p>
      </div>
      <figure className={css.figure} ref={ref}>
        <Ring map={map} graph={map.graph} outcome={outcome} step={outcome.waves.length} compact={narrow} />
        <figcaption>Sample data: someone gets one SIM, and <b>{outcome.count} of {outcome.total}</b> accounts could fall.</figcaption>
      </figure>
      {/* A link, not a player: a video loading here would be a request after the page has loaded. */}
      <a className={css.film} href="/film.html">
        <span className={css.poster}>
          <img src={poster} alt="" width="1280" height="720" />
          <svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="31" /><path d="M26 20.5v23L45 32z" /></svg>
        </span>
        <span>
          <strong>Watch Domino in 43 seconds</strong>
          <span>One stolen SIM, one lost phone, and what helps. Opens on its own page.</span>
        </span>
      </a>
    </main>
  );
}
