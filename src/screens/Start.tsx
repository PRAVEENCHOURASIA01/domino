import { useMemo, useRef } from 'react';
import { sampleMap } from '../data/sample';
import { run } from '../model/explain';
import { scenariosFor } from '../model/scenarios';
import { Ring } from '../ring/Ring';
import { Button } from '../ui/Button';
import { useNarrow } from '../ui/hooks';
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
          Everything stays on this device. There is no account and no tracking, and the page can't send anything out. <button type="button" onClick={onProof}>Check it yourself</button>
        </p>
      </div>
      <figure className={css.figure} ref={ref}>
        <Ring map={map} graph={map.graph} outcome={outcome} step={outcome.waves.length} compact={narrow} />
        <figcaption>Sample data: someone gets one SIM, and <b>{outcome.count} of {outcome.total}</b> accounts could fall.</figcaption>
      </figure>
    </main>
  );
}
