// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PersonInput } from '../lib/types';
import { PersonForm } from './PersonForm';

afterEach(cleanup);

describe('PersonForm checks', () => {
  it('shows a message under each bad field and does not save', async () => {
    const onSubmit = vi.fn(async (_input: PersonInput) => {});
    render(<PersonForm submitLabel="Add child" onSubmit={onSubmit} />);
    const [first, last, place] = screen.getAllByRole('textbox');
    fireEvent.change(first, { target: { value: 'Ma7a' } });
    fireEvent.change(last, { target: { value: '' } });
    fireEvent.change(place, { target: { value: '!!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add child' }));
    expect(await screen.findByText(/can't have numbers/)).toBeTruthy();
    expect(screen.getByText(/Last name is needed/)).toBeTruthy();
    expect(screen.getByText(/Place needs a name/)).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('does not flag an empty field you only passed through', () => {
    render(<PersonForm submitLabel="Add child" onSubmit={vi.fn(async (_input: PersonInput) => {})} />);
    const [first] = screen.getAllByRole('textbox');
    fireEvent.focus(first);
    fireEvent.blur(first);
    expect(screen.queryByText(/First name is needed/)).toBeNull();
    fireEvent.change(first, { target: { value: 'M4' } });
    fireEvent.blur(first);
    expect(screen.getByText(/can't have numbers/)).toBeTruthy();
  });

  it('saves tidied values when everything is fine', async () => {
    const onSubmit = vi.fn(async (_input: PersonInput) => {});
    render(<PersonForm submitLabel="Add child" onSubmit={onSubmit} />);
    const [first, last, place] = screen.getAllByRole('textbox');
    fireEvent.change(first, { target: { value: '  Ana   Sofía ' } });
    fireEvent.change(last, { target: { value: 'Reyes' } });
    fireEvent.change(place, { target: { value: 'Ponce,  Puerto Rico' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add child' }));
    await vi.waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ firstName: 'Ana Sofía', lastName: 'Reyes', livedIn: 'Ponce, Puerto Rico' });
  });
});
