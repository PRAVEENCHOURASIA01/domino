import { useMemo, useRef, useState } from 'react';
import { catalog, CATEGORIES, service, type Category } from '../catalog';
import { addAccount, addThing, freeId, removeNode, surroundingsOfMap, updateNode, usualChoice, type Choice, type Draft } from '../model/build';
import type { DominoMap } from '../model/types';
import { openMap, sealMap } from '../state/crypto';
import { download } from '../state/download';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { Field } from '../ui/Field';
import form from '../ui/Form.module.css';
import { AccountCard, Select } from './AccountCard';
import css from './Panels.module.css';

const CATEGORY_NAMES: Record<Category, string> = {
  email: 'Email', manager: 'Password manager', money: 'Money', government: 'Government', messages: 'Messages', social: 'Social',
  work: 'Work', files: 'Files', shopping: 'Shopping and travel', fun: 'Fun', other: 'Other',
};

interface MapProps {
  map: DominoMap;
  onSave: (map: DominoMap) => void;
  onClose: () => void;
}

export function AddDialog({ map, onSave, onClose }: MapProps) {
  const [picked, setPicked] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<Category>('other');
  const [choice, setChoice] = useState<Choice>();
  const around = useMemo(() => surroundingsOfMap(map), [map]);
  const s = service(picked);
  const other = picked === 'other';
  const id = useMemo(() => freeId(map, s?.id ?? 'account'), [map, s]);
  const draft: Draft = { id, service: s?.id, name: name.trim() || s?.name || 'New account', category: s?.category ?? category, importance: s?.defaultImportance ?? 2, origin: 'hand' };
  const current = choice ?? usualChoice(draft, around);
  const chosen = s !== undefined || other;

  return (
    <Dialog title="Add an account" onClose={onClose}>
      <label className={form.field}>
        <span className={form.label}>Service</span>
        <select className={form.input} value={picked} onChange={(e) => { setPicked(e.target.value); setChoice(undefined); }}>
          <option value="" disabled>Choose one</option>
          {CATEGORIES.map((c) => {
            const own = catalog.filter((x) => x.category === c);
            return own.length > 0 && <optgroup key={c} label={CATEGORY_NAMES[c]}>{own.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup>;
          })}
          <option value="other">Something else</option>
        </select>
      </label>
      {chosen && (
        <Field label={other ? 'Name' : 'Nickname (optional)'} value={name} maxLength={60} autoComplete="off" onChange={(e) => setName(e.target.value)} />
      )}
      {other && <Select label="Kind" value={category} options={CATEGORIES.map((c) => ({ id: c, label: CATEGORY_NAMES[c] }))} onChange={(c) => setCategory(c as Category)} />}
      {chosen && <AccountCard key={picked} draft={draft} around={around} choice={current} onChange={setChoice} />}
      <div className={form.row}>
        <Button look="primary" disabled={!chosen || (other && !name.trim())} onClick={() => { onSave(addAccount(map, draft, current, true, around)); onClose(); }}>Add this account</Button>
        <Button onClick={onClose}>Cancel</Button>
      </div>
    </Dialog>
  );
}

export function ItemsDialog({ map, onSave, onClose, onAccount }: MapProps & { onAccount: (id: string) => void }) {
  const [renaming, setRenaming] = useState<{ id: string; label: string }>();
  const [label, setLabel] = useState('');
  const [kind, setKind] = useState<'sim' | 'thing'>('sim');
  const things = map.graph.nodes.filter((n) => n.kind !== 'account' && !n.id.startsWith('vault:'));
  const accounts = map.graph.nodes.filter((n) => n.kind === 'account');
  return (
    <Dialog title="Your items" side onClose={onClose}>
      <section className={css.block}>
        <h3>Things and secrets</h3>
        <p>Deleting an item also removes every way in that uses it.</p>
        <ul className={css.items}>
          {things.map((n) =>
            renaming?.id === n.id ? (
              <li key={n.id}>
                <input className={form.input} aria-label="New name" value={renaming.label} maxLength={60} autoFocus onChange={(e) => setRenaming({ id: n.id, label: e.target.value })} />
                <Button onClick={() => { onSave(updateNode(map, n.id, { label: renaming.label.trim() || n.label })); setRenaming(undefined); }}>Save</Button>
                <Button look="quiet" onClick={() => setRenaming(undefined)}>Cancel</Button>
              </li>
            ) : (
              <li key={n.id}>
                <span>{n.label}</span>
                <Button look="quiet" aria-label={`Rename ${n.label}`} onClick={() => setRenaming({ id: n.id, label: n.label })}>Rename</Button>
                <Button look="quiet" aria-label={`Delete ${n.label}`} onClick={() => onSave(removeNode(map, n.id))}>Delete</Button>
              </li>
            ),
          )}
        </ul>
        <Select label="Add a new item" value={kind} options={[{ id: 'sim', label: 'SIM card or phone number' }, { id: 'thing', label: 'Something else you hold, such as a security key' }]} onChange={(k) => setKind(k as 'sim' | 'thing')} />
        <Field label="Its nickname" hint="A nickname only. Don't type the number itself." value={label} maxLength={60} onChange={(e) => setLabel(e.target.value)} />
        <div><Button disabled={!label.trim()} onClick={() => { onSave(addThing(map, kind, label.trim())); setLabel(''); }}>Add item</Button></div>
      </section>
      <section className={css.block}>
        <h3>Accounts</h3>
        <ul className={css.items}>
          {accounts.map((n) => (
            <li key={n.id}>
              <span>{n.label}</span>
              <Button look="quiet" aria-label={`Open ${n.label}`} onClick={() => onAccount(n.id)}>Open</Button>
              <Button look="quiet" aria-label={`Delete ${n.label}`} onClick={() => onSave(removeNode(map, n.id))}>Delete</Button>
            </li>
          ))}
        </ul>
      </section>
    </Dialog>
  );
}

const MIN_LENGTH = 10;

export function SaveDialog({ map, onClose }: { map: DominoMap; onClose: () => void }) {
  const [phrase, setPhrase] = useState('');
  const [again, setAgain] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'failed'>('idle');
  const ready = phrase.length >= MIN_LENGTH && phrase === again;
  const save = async () => {
    setState('busy');
    try {
      download('my-domino-map.domino', await sealMap(map, phrase), 'application/json');
      setState('done');
    } catch {
      setState('failed');
    }
    setPhrase('');
    setAgain('');
  };
  return (
    <Dialog title="Save a copy" onClose={onClose}>
      {state === 'done' ? (
        <>
          <p role="status">Your copy is downloading. Domino can only open it with the passphrase you just chose.</p>
          <div className={form.row}><Button look="primary" onClick={onClose}>Done</Button></div>
        </>
      ) : (
        <form className={css.block} onSubmit={(e) => { e.preventDefault(); if (ready) void save(); }}>
          <p>The file is locked with a passphrase. Make up a new one, not the password of any account. If you forget it, nobody can open the file.</p>
          <Field label="Passphrase" hint={`At least ${MIN_LENGTH} characters. Four or five random words work well.`} type="password" autoComplete="off" value={phrase} onChange={(e) => setPhrase(e.target.value)} />
          <Field label="The same passphrase again" hint={again !== '' && phrase !== again ? "These two don't match yet." : undefined} type="password" autoComplete="off" value={again} onChange={(e) => setAgain(e.target.value)} />
          {state === 'failed' && <p role="alert" className={form.error}>The copy could not be made. Reload the page and try again.</p>}
          <div className={form.row}>
            <Button type="submit" look="primary" disabled={!ready || state === 'busy'}>{state === 'busy' ? 'Locking the file…' : 'Save the file'}</Button>
            <Button onClick={onClose}>Cancel</Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}

export function OpenDialog({ onOpen, onClose }: { onOpen: (map: DominoMap) => void; onClose: () => void }) {
  const [file, setFile] = useState<File>();
  const [phrase, setPhrase] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const input = useRef<HTMLInputElement>(null);
  const open = async () => {
    setBusy(true);
    setProblem(undefined);
    try {
      const result = await openMap(await file!.text(), phrase);
      if (result.ok) return onOpen(result.map);
      setProblem(result.reason === 'wrong_passphrase' ? "That passphrase doesn't open this file. Check for typing mistakes and try again." : 'That is not a copy saved by Domino. Choose the file that ends in .domino.');
    } catch {
      setProblem('The file could not be read. Check that it is still there, then try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog title="Open a copy" onClose={onClose}>
      <form className={css.block} onSubmit={(e) => { e.preventDefault(); if (file && phrase) void open(); }}>
        <div className={form.row}>
          <Button onClick={() => input.current?.click()}>{file ? 'Choose another file' : 'Choose the file'}</Button>
          <span>{file?.name}</span>
          <input ref={input} type="file" accept=".domino,application/json" hidden aria-label="Saved copy" onChange={(e) => { setFile(e.target.files?.[0]); setProblem(undefined); }} />
        </div>
        <Field label="Passphrase" type="password" autoComplete="off" value={phrase} onChange={(e) => setPhrase(e.target.value)} />
        {problem && <p role="alert" className={form.error}>{problem}</p>}
        <div className={form.row}>
          <Button type="submit" look="primary" disabled={!file || !phrase || busy}>{busy ? 'Opening…' : 'Open it'}</Button>
          <Button onClick={onClose}>Cancel</Button>
        </div>
      </form>
    </Dialog>
  );
}

export function ClearDialog({ onClear, onClose }: { onClear: () => void; onClose: () => void }) {
  return (
    <Dialog title="Clear everything?" onClose={onClose}>
      <p>This removes your map from this tab. Domino keeps no other copy, so save one first if you want it back.</p>
      <div className={form.row}><Button look="primary" onClick={onClear}>Clear everything</Button><Button onClick={onClose}>Keep my map</Button></div>
    </Dialog>
  );
}

export function ProofDialog({ onClose }: { onClose: () => void }) {
  return (
    <Dialog title="Check it yourself" onClose={onClose}>
      <div className={css.proof}>
        <p>Don't take our word for it. Here are some ways to check.</p>
        <h3>The browser blocks background requests</h3>
        <p>Domino is served with the rule <code>connect-src 'none'</code>. With it, the browser blocks the usual ways a page's code sends data in the background. It doesn't cover everything, such as opening another web address, so the source code is public too.</p>
        <h3>See it in the Network tab</h3>
        <ol>
          <li>Press F12, or right-click the page and choose Inspect.</li>
          <li>Open the Network tab, then use Domino as normal.</li>
          <li>After the page has loaded, the list stays empty.</li>
        </ol>
        <h3>Or turn off your Wi-Fi</h3>
        <p>Once the page has loaded, everything still works offline.</p>
        <h3>What this can't protect you from</h3>
        <p>Browser extensions, and harmful software on your device, can still read what is on the page. If that worries you, use a private window with extensions off.</p>
        <p><a href="https://github.com/PRAVEENCHOURASIA01/domino" target="_blank" rel="noopener noreferrer">Read the source code</a></p>
      </div>
    </Dialog>
  );
}
