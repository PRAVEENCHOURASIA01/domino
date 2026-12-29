import { useEffect, useMemo, useRef, useState } from 'react';
import { catalog, service } from '../catalog';
import { readExport } from '../import/client';
import type { ColumnLabel } from '../import/formats';
import type { ParseReply } from '../import/parse';
import { buildMap, makeDrafts, surroundingsOf, usualChoice, type Answers, type Choice, type ImportRow } from '../model/build';
import type { DominoMap } from '../model/types';
import { Button } from '../ui/Button';
import form from '../ui/Form.module.css';
import { AccountCard, Select } from './AccountCard';
import css from './Setup.module.css';

interface Props {
  /** A file already dropped on or picked from the start screen. */
  file?: File;
  withFile: boolean;
  onDone: (map: DominoMap) => void;
  onCancel: () => void;
}

const QUESTIONS = 12;
const PLACES = [
  { id: 'google', name: 'Google' }, { id: 'microsoft', name: 'Microsoft' }, { id: 'apple', name: 'Apple' }, { id: 'bitwarden', name: 'Bitwarden' },
  { id: 'onepassword', name: '1Password' }, { id: 'proton', name: 'Proton' }, { id: '', name: 'Firefox account' }, { id: '', name: 'LastPass' }, { id: '', name: 'Another password manager' },
];
const placeKey = (p: { service?: string; id?: string; name: string }) => (p.service ?? p.id) || p.name;

const ERRORS: Record<Extract<ParseReply, { type: 'error' }>['reason'], string> = {
  empty: 'That file is empty. Export your passwords again, then choose the new file.',
  too_big: 'That file is larger than 10 MB, so it is probably not a password export. Choose the CSV file your password manager made.',
  no_logins: 'Domino found no websites in that file. Check that it is a password export, then try again.',
  not_csv: 'That does not look like a CSV file. In your password manager, choose Export and pick the CSV format.',
  unreadable: 'The file could not be read. Check that it is still there, then try again.',
};

const mailboxes = catalog.filter((s) => s.mailbox);
const COMMON = ['whatsapp', 'telegram', 'instagram', 'facebook', 'amazon', 'github', 'linkedin', 'paypal'];
const INDIA = catalog.filter((s) => s.region === 'india').map((s) => s.id);

/** Guess the person's mailboxes from the names they sign in with. They can correct the list. */
function guessEmails(rows: ImportRow[]): Answers['emails'] {
  const seen = new Map<string, { service: string; name: string; uses: number }>();
  for (const row of rows) {
    const domain = /^[^\s@]+@([^\s@]+)$/.exec(row.username)?.[1]?.toLowerCase();
    const found = domain && mailboxes.find((s) => s.domains.includes(domain));
    if (!found) continue;
    const key = row.username.toLowerCase();
    const entry = seen.get(key) ?? { service: found.id, name: row.username, uses: 0 };
    entry.uses++;
    seen.set(key, entry);
  }
  return [...seen.values()].sort((a, b) => b.uses - a.uses).slice(0, 4).map(({ service: s, name }) => ({ service: s, name }));
}

export default function Setup({ file, withFile, onDone, onCancel }: Props) {
  const [stage, setStage] = useState<'file' | 'things' | 'accounts'>(withFile ? 'file' : 'things');
  const [reading, setReading] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [columns, setColumns] = useState<{ file: File; list: ColumnLabel[] }>();
  const [imported, setImported] = useState<{ rows: ImportRow[]; skipped: number; format?: string; incomplete: boolean }>();
  const [answers, setAnswers] = useState<Answers>({ sims: ['SIM card'], emails: withFile ? [] : [{ service: 'google', name: 'Gmail' }], authenticator: false, extras: [] });
  const [choices, setChoices] = useState<Record<string, Choice>>({});
  const [at, setAt] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);

  const read = async (chosen: File, pick?: { site: number; username: number }) => {
    setProblem(undefined);
    setReading(true);
    try {
      const reply = await readExport({ file: chosen, columns: pick });
      if (reply.type === 'error') return setProblem(ERRORS[reply.reason]);
      if (reply.type === 'columns') return setColumns({ file: chosen, list: reply.columns });
      setColumns(undefined);
      setImported({ rows: reply.rows, skipped: reply.skipped, format: reply.format?.name, incomplete: reply.incomplete });
      const emails = guessEmails(reply.rows);
      setAnswers((a) => ({ ...a, emails: emails.length > 0 ? emails : [{ service: 'google', name: 'Gmail' }], place: reply.format?.place ?? { name: 'Another password manager' } }));
    } catch {
      setProblem('The file reader stopped working. Reload the page, then try again.');
    } finally {
      setReading(false);
    }
  };

  const given = useRef(false);
  useEffect(() => {
    if (!file || given.current) return;
    given.current = true;
    void read(file);
  });

  const drafts = useMemo(() => makeDrafts(answers, imported?.rows ?? []), [answers, imported]);
  const around = useMemo(() => surroundingsOf(answers, drafts), [answers, drafts]);
  const asked = drafts.slice(0, QUESTIONS);
  const draft = asked[at];
  const finish = (all: Record<string, Choice>) => onDone(buildMap(answers, drafts, all));

  useEffect(() => {
    heading.current?.focus();
    scrollTo(0, 0);
  }, [stage, at]);

  const total = asked.length + 1;
  const done = stage === 'accounts' ? at + 1 : 0;
  const progress = stage !== 'file' && (
    <div className={css.progress}>
      <span>{stage === 'things' ? 'Your things' : `Account ${at + 1} of ${asked.length}`}</span>
      <span className={css.bar} aria-hidden="true">{Array.from({ length: total }, (_, i) => <i key={i} data-done={i <= done || undefined} />)}</span>
    </div>
  );

  if (stage === 'file') {
    return (
      <main className={css.setup}>
        <div>
          <h1 ref={heading} tabIndex={-1}>{imported ? 'Your accounts are in' : 'Use your saved passwords file'}</h1>
          {!imported && <p className={css.lead}>In your browser or password manager, export your passwords as a CSV file. Domino reads which sites you use from it.</p>}
        </div>
        {imported ? (
          <>
            <p role="status">
              Domino kept {imported.rows.length} {imported.rows.length === 1 ? 'login' : 'logins'}{imported.format ? ` from ${imported.format}` : ''}: the site and username only.
              {imported.skipped > 0 && ` ${imported.skipped} ${imported.skipped === 1 ? 'entry' : 'entries'} had no public web address and ${imported.skipped === 1 ? 'was' : 'were'} skipped.`}
              {imported.incomplete && ' The file seems to stop halfway, so some logins may be missing.'}
            </p>
            <p className={css.warning}>Your export file still contains your passwords. Delete it now, and empty your recycle bin.</p>
            <Select
              label="Where are these passwords saved?"
              value={answers.place && placeKey(answers.place)}
              options={PLACES.map((p) => ({ id: placeKey(p), label: p.name === 'Google' ? 'Google (Chrome)' : p.name === 'Microsoft' ? 'Microsoft (Edge)' : p.name === 'Apple' ? 'Apple (Safari, iPhone, Mac)' : p.name }))}
              onChange={(key) => {
                const p = PLACES.find((x) => placeKey(x) === key)!;
                setAnswers({ ...answers, place: { service: p.id || undefined, name: p.name } });
              }}
            />
            <div className={css.actions}><Button look="primary" onClick={() => setStage('things')}>Continue</Button></div>
          </>
        ) : columns ? (
          <ColumnPicker list={columns.list} busy={reading} problem={problem} onPick={(pick) => void read(columns.file, pick)} onBack={() => { setColumns(undefined); setProblem(undefined); }} />
        ) : (
          <>
            <DropZone busy={reading} onFile={(f) => void read(f)} />
            {problem && <p role="alert" className={form.error}>{problem}</p>}
            <p className={form.hint}>
              The file is read on this device. Domino keeps the site and username and discards the rest. It works with exports from Chrome, Edge, Firefox, Safari, Bitwarden, 1Password, LastPass and Proton Pass.
            </p>
            <div className={css.actions}><Button onClick={onCancel}>Cancel</Button><Button look="quiet" onClick={() => setStage('things')}>Continue without a file</Button></div>
          </>
        )}
      </main>
    );
  }

  if (stage === 'things') {
    return (
      <main className={css.setup}>
        {progress}
        <div>
          <h1 ref={heading} tabIndex={-1}>What do you use?</h1>
          <p className={css.lead}>Nicknames are fine, like "My Jio SIM". Never type a password, PIN or card number here.</p>
        </div>
        <Things answers={answers} imported={imported?.rows ?? []} onChange={setAnswers} />
        <div className={css.actions}>
          <Button look="primary" disabled={asked.length === 0} onClick={() => { setAt(0); setStage('accounts'); }}>Continue</Button>
          <Button onClick={() => (withFile ? setStage('file') : onCancel())}>Back</Button>
          <Button look="quiet" disabled={asked.length === 0} onClick={() => finish({})}>Skip the questions</Button>
        </div>
      </main>
    );
  }

  const choice = choices[draft!.id] ?? usualChoice(draft!, around);
  const next = () => {
    const all = { ...choices, [draft!.id]: choice };
    setChoices(all);
    if (at + 1 < asked.length) setAt(at + 1);
    else finish(all);
  };
  return (
    <main className={css.setup}>
      {progress}
      <div>
        <h1 ref={heading} tabIndex={-1}>{draft!.name}</h1>
        <p className={css.lead}>The usual settings are filled in. Correct anything that is different for you.</p>
      </div>
      <AccountCard key={draft!.id} draft={draft!} around={around} choice={choice} onChange={(c) => setChoices({ ...choices, [draft!.id]: c })} />
      <div className={css.actions}>
        <Button look="primary" onClick={next}>{at + 1 < asked.length ? 'This is right, next' : 'See my results'}</Button>
        <Button onClick={() => (at > 0 ? setAt(at - 1) : setStage('things'))}>Back</Button>
        <Button look="quiet" onClick={() => finish(Object.fromEntries(asked.slice(0, at).map((d) => [d.id, choices[d.id]!])))}>Skip the rest</Button>
      </div>
    </main>
  );
}

function DropZone({ busy, onFile }: { busy: boolean; onFile: (file: File) => void }) {
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  return (
    <div
      className={`${css.drop} ${over ? css.over : ''}`}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const file = e.dataTransfer.files[0];
        if (file) onFile(file);
      }}
    >
      <p>{busy ? 'Reading your file…' : 'Drop the CSV file here, or'}</p>
      <Button look="primary" disabled={busy} onClick={() => input.current?.click()}>Choose the file</Button>
      <input ref={input} type="file" accept=".csv,text/csv" hidden aria-label="Password export file" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFile(f); }} />
    </div>
  );
}

function ColumnPicker({ list, busy, problem, onPick, onBack }: { list: ColumnLabel[]; busy: boolean; problem?: string; onPick: (pick: { site: number; username: number }) => void; onBack: () => void }) {
  const allowed = list.filter((c) => c.allowed);
  const [site, setSite] = useState(String(allowed[0]?.index ?? ''));
  const [username, setUsername] = useState(String(allowed[1]?.index ?? allowed[0]?.index ?? ''));
  const options = allowed.map((c) => ({ id: String(c.index), label: c.label }));
  return (
    <>
      <p>Domino doesn't recognise this file. Tell it which column has the website and which has the username. Columns that look private can't be chosen.</p>
      <Select label="Website column" value={site} options={options} onChange={setSite} />
      <Select label="Username column" value={username} options={options} onChange={setUsername} />
      <p className={form.hint}>Make sure the username column doesn't hold passwords. Domino keeps whatever is in it.</p>
      {problem && <p role="alert" className={form.error}>{problem}</p>}
      <div className={css.actions}>
        <Button look="primary" disabled={busy || site === username} onClick={() => onPick({ site: Number(site), username: Number(username) })}>Read these columns</Button>
        <Button onClick={onBack}>Choose another file</Button>
      </div>
    </>
  );
}

function Things({ answers, imported, onChange }: { answers: Answers; imported: ImportRow[]; onChange: (a: Answers) => void }) {
  const have = new Set(imported.map((r) => r.service));
  const extras = (ids: string[]) => ids.filter((id) => !have.has(id));
  const toggle = (id: string) => onChange({ ...answers, extras: answers.extras.includes(id) ? answers.extras.filter((x) => x !== id) : [...answers.extras, id] });
  const picks = (title: string, ids: string[]) => ids.length > 0 && (
    <fieldset className={form.group}>
      <legend>{title}</legend>
      <div className={css.picks}>
        {ids.map((id) => (
          <label key={id} className={form.tick}><input type="checkbox" checked={answers.extras.includes(id)} onChange={() => toggle(id)} /><span>{service(id)!.name}</span></label>
        ))}
      </div>
    </fieldset>
  );
  const cross = <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="1.6" /></svg>;

  return (
    <>
      <div className={css.stack} role="group" aria-label="Phone numbers">
        <p className={form.legend}>Phone numbers</p>
        {answers.sims.map((name, i) => (
          <div key={i} className={css.pair}>
            <input className={form.input} aria-label={`Nickname for number ${i + 1}`} value={name} maxLength={40} onChange={(e) => onChange({ ...answers, sims: answers.sims.map((s, j) => (j === i ? e.target.value : s)) })} />
            <button type="button" className={css.remove} aria-label={`Remove ${name || `number ${i + 1}`}`} onClick={() => onChange({ ...answers, sims: answers.sims.filter((_, j) => j !== i) })}>{cross}</button>
          </div>
        ))}
        {answers.sims.length < 4 && <div><Button onClick={() => onChange({ ...answers, sims: [...answers.sims, `SIM card ${answers.sims.length + 1}`] })}>Add a number</Button></div>}
      </div>

      <div className={css.stack} role="group" aria-label="Email accounts">
        <p className={form.legend}>Email accounts</p>
        <p className={form.hint}>Include old ones you never open. They are often the way in.</p>
        {answers.emails.map((email, i) => {
          const set = (change: Partial<typeof email>) => onChange({ ...answers, emails: answers.emails.map((e, j) => (j === i ? { ...e, ...change } : e)) });
          return (
            <div key={i} className={css.line}>
              <Select label="Provider" value={email.service} options={mailboxes.map((m) => ({ id: m.id, label: m.name }))} onChange={(s) => set({ service: s })} />
              <label className={form.field}>
                <span className={form.label}>Nickname or address</span>
                <input className={form.input} value={email.name} maxLength={80} autoComplete="off" onChange={(e) => set({ name: e.target.value })} />
              </label>
              <button type="button" className={css.remove} aria-label={`Remove ${email.name || `email ${i + 1}`}`} onClick={() => onChange({ ...answers, emails: answers.emails.filter((_, j) => j !== i) })}>{cross}</button>
            </div>
          );
        })}
        {answers.emails.length < 6 && <div><Button onClick={() => onChange({ ...answers, emails: [...answers.emails, { service: 'yahoo', name: 'Old Yahoo' }] })}>Add an email account</Button></div>}
      </div>

      <label className={form.tick}>
        <input type="checkbox" checked={answers.authenticator} onChange={(e) => onChange({ ...answers, authenticator: e.target.checked })} />
        <span>I use an authenticator app on my phone<small>An app that shows six-digit codes, such as Google Authenticator</small></span>
      </label>
      <hr />
      {picks('Do you also use any of these?', extras([...COMMON, ...(imported.length === 0 ? ['bitwarden', 'onepassword'] : [])]))}
      {picks('In India', extras(INDIA))}
    </>
  );
}
