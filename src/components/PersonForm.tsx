import { useState, type FormEvent } from 'react';
import type { PersonInput } from '../lib/types';
import { checkPlaceFormat, searchPlaces } from '../lib/places';
import { NAME_MAX, checkPerson, tidy, type PersonErrors } from '../lib/validation';
import { PlaceSearch } from './PlaceSearch';

interface Props {
  initial?: Partial<PersonInput>;
  submitLabel: string;
  onSubmit: (input: PersonInput) => Promise<void>;
  onCancel?: () => void;
  /** Place lookup, swappable in tests. */
  placeSearch?: typeof searchPlaces;
}

export const EMPTY_PERSON: PersonInput = { firstName: '', lastName: '', livedIn: '', isLiving: true };

type Field = keyof PersonErrors;

export function PersonForm({ initial, submitLabel, onSubmit, onCancel, placeSearch }: Props) {
  const [start] = useState<PersonInput>({ ...EMPTY_PERSON, ...initial });
  const [form, setForm] = useState<PersonInput>(start);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // A field shows its problem once you've typed in it and left it, or after you press the button.
  // Just passing through an empty field (or tapping elsewhere) doesn't flag it.
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({});
  const [submitted, setSubmitted] = useState(false);

  // A place saved earlier in the right form counts as confirmed; anything
  // typed since has to be picked from the real-place suggestions.
  const [placeConfirmed, setPlaceConfirmed] = useState(() => !start.livedIn || !checkPlaceFormat(start.livedIn));
  const errors = checkPerson(form, placeConfirmed);
  const shown = (f: Field) => ((touched[f] || submitted) && errors[f]) || null;
  const set = <K extends keyof PersonInput>(key: K, value: PersonInput[K]) => setForm((f) => ({ ...f, [key]: value }));
  const blur = (f: Field) => {
    if (form[f] !== start[f]) setTouched((t) => ({ ...t, [f]: true }));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (Object.keys(errors).length) return;
    setBusy(true);
    setError(null);
    try {
      await onSubmit({ ...form, firstName: tidy(form.firstName), lastName: tidy(form.lastName), livedIn: tidy(form.livedIn) });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const field = (f: Field, label: string, props: { maxLength: number; placeholder?: string; autoFocus?: boolean; autoComplete: string }) => (
    <label className={shown(f) ? 'invalid' : undefined}>
      {label}
      <input
        value={form[f]}
        onChange={(e) => set(f, e.target.value)}
        onBlur={() => blur(f)}
        aria-invalid={!!shown(f)}
        aria-describedby={shown(f) ? `${f}-error` : undefined}
        // A little room over the limit so the message can explain, instead of typing silently stopping.
        maxLength={props.maxLength + 20}
        placeholder={props.placeholder}
        autoFocus={props.autoFocus}
        autoComplete={props.autoComplete}
        autoCapitalize="words"
        spellCheck={false}
      />
      {shown(f) ? (
        <span className="field-error" id={`${f}-error`} role="alert">
          {shown(f)}
        </span>
      ) : null}
    </label>
  );

  return (
    <form className="person-form" onSubmit={submit} noValidate>
      <div className="row">
        {field('firstName', 'First name', { maxLength: NAME_MAX, autoFocus: true, autoComplete: 'off' })}
        {field('lastName', 'Last name', { maxLength: NAME_MAX, autoComplete: 'off' })}
      </div>
      <label className={shown('livedIn') ? 'invalid' : undefined}>
        Generally where they lived (optional)
        <PlaceSearch
          value={form.livedIn}
          search={placeSearch}
          invalid={!!shown('livedIn')}
          describedBy={shown('livedIn') ? 'livedIn-error' : 'livedIn-hint'}
          onType={(text) => {
            set('livedIn', text);
            setPlaceConfirmed(!text.trim());
          }}
          onPick={(label) => {
            set('livedIn', label);
            setPlaceConfirmed(true);
            setTouched((t) => ({ ...t, livedIn: true }));
          }}
          onBlur={() => blur('livedIn')}
        />
        {shown('livedIn') ? (
          <span className="field-error" id="livedIn-error" role="alert">
            {shown('livedIn')}
          </span>
        ) : (
          <span className="field-hint" id="livedIn-hint">
            Pick from the suggestions. Saved as City, Country or City, State, Country.
          </span>
        )}
      </label>
      <fieldset className="living">
        <legend>Status</legend>
        <label className="inline">
          <input type="radio" checked={form.isLiving} onChange={() => set('isLiving', true)} /> Living
        </label>
        <label className="inline">
          <input type="radio" checked={!form.isLiving} onChange={() => set('isLiving', false)} /> Deceased
        </label>
      </fieldset>
      {submitted && Object.keys(errors).length ? <p className="error">Fix the highlighted fields to continue.</p> : null}
      {error ? <p className="error">{error}</p> : null}
      <div className="actions">
        <button type="submit" className="primary" disabled={busy}>
          {busy ? 'Saving…' : submitLabel}
        </button>
        {onCancel ? (
          <button type="button" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
        ) : null}
      </div>
    </form>
  );
}
