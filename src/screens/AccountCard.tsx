import { service } from '../catalog';
import { canUse, pathsFor, type Choice, type Draft, type Surroundings } from '../model/build';
import css from '../ui/Form.module.css';

interface Props {
  draft: Draft;
  around: Surroundings;
  choice: Choice;
  onChange: (choice: Choice) => void;
}

export const IMPORTANCE = ['', 'Hardly matters', 'Matters a little', 'Matters', 'Matters a lot', 'Critical'];

/** The questions about one account: which ways in are real, and what they use. */
export function AccountCard({ draft, around, choice, onChange }: Props) {
  const s = service(draft.service);
  const paths = pathsFor(draft);
  const offered = paths.map((path, i) => ({ path, i })).filter(({ path }) => canUse(path, draft, around));
  const uses = (slot: string) => choice.ticked.some((i) => paths[i]?.needs.some((n) => n === slot));
  const others = around.mailboxes.filter((m) => m.id !== draft.id);
  const canStore = around.place !== undefined && around.place.id !== draft.id;
  const toggle = (i: number) => onChange({ ...choice, ticked: choice.ticked.includes(i) ? choice.ticked.filter((x) => x !== i) : [...choice.ticked, i].sort((a, b) => a - b) });

  return (
    <>
      <fieldset className={css.group}>
        <legend>Which of these would let you in?</legend>
        {offered.map(({ path, i }) => (
          <label key={i} className={css.tick}>
            <input type="checkbox" checked={choice.ticked.includes(i)} onChange={() => toggle(i)} />
            <span>
              {path.label}
              {path.status === 'typical' && <small>Usual setting. Please check yours.</small>}
            </span>
          </label>
        ))}
        {s && (
          <p className={css.hint}>
            {s.note} <a href={s.sources[0]!.url} target="_blank" rel="noopener noreferrer">{s.name}'s help page</a>
          </p>
        )}
        {!s && <p className={css.hint}>Domino doesn't know this service, so these are only common settings.</p>}
      </fieldset>

      {uses('sim') && around.sims.length > 1 && (
        <Select label="Which number does it use?" value={choice.sim} options={around.sims} onChange={(sim) => onChange({ ...choice, sim })} />
      )}
      {uses('email') && others.length > 0 && (
        <Select label={others.length > 1 ? 'Which email does it use?' : 'Email it uses'} value={choice.email} options={others} onChange={(email) => onChange({ ...choice, email })} />
      )}
      {uses('password') && (
        <Select
          label="Where is this password?"
          value={choice.password}
          options={[
            { id: 'head', label: 'I know it by heart' },
            ...(canStore ? [{ id: 'place', label: `Saved in ${around.place!.label}` }] : []),
            { id: 'forgotten', label: 'I have forgotten it' },
          ]}
          onChange={(password) => onChange({ ...choice, password: password as Choice['password'] })}
        />
      )}
      {uses('codes') && (
        <Select
          label="Where are the backup codes?"
          value={choice.codes}
          options={[
            { id: 'unsure', label: "I'm not sure" },
            { id: 'paper', label: 'On paper, away from my phone' },
            ...(canStore ? [{ id: 'place', label: `Saved in ${around.place!.label}` }] : []),
          ]}
          onChange={(codes) => onChange({ ...choice, codes: codes as Choice['codes'] })}
        />
      )}
      <Select
        label="How much does this account matter?"
        value={String(choice.importance)}
        options={IMPORTANCE.slice(1).map((label, i) => ({ id: String(i + 1), label }))}
        onChange={(value) => onChange({ ...choice, importance: Number(value) })}
      />
    </>
  );
}

export function Select({ label, value, options, onChange }: { label: string; value: string | undefined; options: { id: string; label: string }[]; onChange: (value: string) => void }) {
  return (
    <label className={css.field}>
      <span className={css.label}>{label}</span>
      <select className={css.input} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
      </select>
    </label>
  );
}
