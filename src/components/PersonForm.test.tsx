// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PersonInput } from '../lib/types';
import { PersonForm } from './PersonForm';

afterEach(cleanup);

const places = vi.fn(async (q: string) => (q.toLowerCase().startsWith('pon') ? ['Ponce, Puerto Rico'] : []));
const save = () => vi.fn(async (_input: PersonInput) => {});

function fields() {
  const [first, last] = screen.getAllByRole('textbox');
  return { first, last, place: screen.getByRole('combobox') };
}

describe('PersonForm checks', () => {
  it('shows a message under each bad field and does not save', async () => {
    const onSubmit = save();
    render(<PersonForm submitLabel="Add child" onSubmit={onSubmit} placeSearch={places} />);
    const { first, last, place } = fields();
    fireEvent.change(first, { target: { value: 'Ma7a' } });
    fireEvent.change(last, { target: { value: '' } });
    fireEvent.change(place, { target: { value: '12345' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add child' }));
    expect(await screen.findByText(/can't have numbers/)).toBeTruthy();
    expect(screen.getByText(/Last name is needed/)).toBeTruthy();
    expect(screen.getByText(/City, Country or City, State, Country\./)).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('does not accept a well-formed place that was typed instead of picked', async () => {
    const onSubmit = save();
    render(<PersonForm submitLabel="Add child" onSubmit={onSubmit} placeSearch={places} />);
    const { first, last, place } = fields();
    fireEvent.change(first, { target: { value: 'Ana' } });
    fireEvent.change(last, { target: { value: 'Reyes' } });
    fireEvent.change(place, { target: { value: 'Gotham, United States' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add child' }));
    expect(await screen.findByText(/Pick the place from the suggestions/)).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('counts a place typed out exactly like a real one as picked', async () => {
    const onSubmit = save();
    render(<PersonForm submitLabel="Add child" onSubmit={onSubmit} placeSearch={places} />);
    const { first, last, place } = fields();
    fireEvent.change(first, { target: { value: 'Ana' } });
    fireEvent.change(last, { target: { value: 'Reyes' } });
    fireEvent.change(place, { target: { value: 'ponce, puerto rico' } });
    await vi.waitFor(() => expect((place as HTMLInputElement).value).toBe('Ponce, Puerto Rico'), { timeout: 2000 });
    fireEvent.click(screen.getByRole('button', { name: 'Add child' }));
    await vi.waitFor(() => expect(onSubmit).toHaveBeenCalled());
  });

  it('does not flag an empty field you only passed through', () => {
    render(<PersonForm submitLabel="Add child" onSubmit={save()} placeSearch={places} />);
    const { first } = fields();
    fireEvent.focus(first);
    fireEvent.blur(first);
    expect(screen.queryByText(/First name is needed/)).toBeNull();
    fireEvent.change(first, { target: { value: 'M4' } });
    fireEvent.blur(first);
    expect(screen.getByText(/can't have numbers/)).toBeTruthy();
  });

  it('saves a picked place and tidied names', async () => {
    const onSubmit = save();
    render(<PersonForm submitLabel="Add child" onSubmit={onSubmit} placeSearch={places} />);
    const { first, last, place } = fields();
    fireEvent.change(first, { target: { value: '  Ana   Sofía ' } });
    fireEvent.change(last, { target: { value: 'Reyes' } });
    fireEvent.focus(place);
    fireEvent.change(place, { target: { value: 'pon' } });
    fireEvent.click(await screen.findByText('Ponce, Puerto Rico', {}, { timeout: 2000 }));
    fireEvent.click(screen.getByRole('button', { name: 'Add child' }));
    await vi.waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ firstName: 'Ana Sofía', lastName: 'Reyes', livedIn: 'Ponce, Puerto Rico' });
  });

  it('keeps a place saved earlier in the right form without asking again', async () => {
    const onSubmit = save();
    render(
      <PersonForm
        submitLabel="Save"
        initial={{ firstName: 'Ana', lastName: 'Reyes', livedIn: 'Ponce, Puerto Rico' }}
        onSubmit={onSubmit}
        placeSearch={places}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await vi.waitFor(() => expect(onSubmit).toHaveBeenCalled());
  });

  it('flags an old place that is not in the new form when editing', async () => {
    const onSubmit = save();
    render(
      <PersonForm submitLabel="Save" initial={{ firstName: 'Ana', lastName: 'Reyes', livedIn: 'Queens, New York' }} onSubmit={onSubmit} placeSearch={places} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText(/isn’t a country/)).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
