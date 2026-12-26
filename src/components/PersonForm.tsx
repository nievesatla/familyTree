import { useState, type FormEvent } from 'react';
import type { PersonInput } from '../lib/types';

interface Props {
  initial?: Partial<PersonInput>;
  submitLabel: string;
  onSubmit: (input: PersonInput) => Promise<void>;
  onCancel?: () => void;
}

export const EMPTY_PERSON: PersonInput = { firstName: '', lastName: '', livedIn: '', isLiving: true };

export function PersonForm({ initial, submitLabel, onSubmit, onCancel }: Props) {
  const [form, setForm] = useState<PersonInput>({ ...EMPTY_PERSON, ...initial });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = <K extends keyof PersonInput>(key: K, value: PersonInput[K]) => setForm((f) => ({ ...f, [key]: value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.firstName.trim() || !form.lastName.trim()) {
      setError('First and last name are both needed.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onSubmit(form);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="person-form" onSubmit={submit}>
      <div className="row">
        <label>
          First name
          <input value={form.firstName} onChange={(e) => set('firstName', e.target.value)} maxLength={100} required autoFocus />
        </label>
        <label>
          Last name
          <input value={form.lastName} onChange={(e) => set('lastName', e.target.value)} maxLength={100} required />
        </label>
      </div>
      <label>
        Generally where they lived
        <input
          value={form.livedIn}
          onChange={(e) => set('livedIn', e.target.value)}
          placeholder="e.g. Ponce, Puerto Rico"
          maxLength={200}
        />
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
