import { useId, type InputHTMLAttributes } from 'react';
import css from './Form.module.css';

interface Props extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
}

/** A text box with its label. The hint is linked separately, so it isn't read as part of the name. */
export function Field({ label, hint, ...input }: Props) {
  const id = useId();
  return (
    <div className={css.field}>
      <label className={css.label} htmlFor={id}>{label}</label>
      <input id={id} className={css.input} aria-describedby={hint ? `${id}h` : undefined} {...input} />
      {hint && <span id={`${id}h`} className={css.hint}>{hint}</span>}
    </div>
  );
}
