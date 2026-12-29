// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PersonSearch, type SearchItem } from './PersonSearch';

afterEach(cleanup);

const items: SearchItem[] = [
  { key: 'maya', name: 'Maya Chen', detail: 'Queens, New York' },
  { key: 'luis', name: 'Luis Reyes', disabledReason: 'Luis Reyes is an ancestor.' },
  { key: 'ana', name: 'Ana Reyes', detail: 'Miami, Florida' },
];

function Harness({ onAddNew }: { onAddNew?: (t: string) => void }) {
  const [key, setKey] = useState('');
  return (
    <>
      <PersonSearch items={items} selectedKey={key} onChange={setKey} label="Find" placeholder="Search" onAddNew={onAddNew} />
      <output>{key || 'none'}</output>
    </>
  );
}

describe('PersonSearch', () => {
  it('suggests matches as you type and picks one with a tap', () => {
    render(<Harness />);
    const box = screen.getByRole('combobox');
    fireEvent.focus(box);
    fireEvent.change(box, { target: { value: 'rey' } });
    const options = screen.getAllByRole('option');
    expect(options.map((o) => o.textContent)).toEqual(['Ana ReyesMiami, Florida', 'Luis ReyesLuis Reyes is an ancestor.']);
    fireEvent.click(options[1]); // disabled: ignored
    expect(document.querySelector('output')!.textContent).toBe('none');
    fireEvent.click(options[0]);
    expect(document.querySelector('output')!.textContent).toBe('ana');
    expect((box as HTMLInputElement).value).toBe('Ana Reyes');
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('works with the keyboard', () => {
    render(<Harness />);
    const box = screen.getByRole('combobox');
    fireEvent.focus(box);
    fireEvent.change(box, { target: { value: 'a' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(document.querySelector('output')!.textContent).toBe('ana');
  });

  it('offers to add someone new when nothing matches', () => {
    const onAddNew = vi.fn();
    render(<Harness onAddNew={onAddNew} />);
    const box = screen.getByRole('combobox');
    fireEvent.focus(box);
    fireEvent.change(box, { target: { value: 'Nora Chen' } });
    expect(screen.getByText(/No one named/)).toBeTruthy();
    fireEvent.click(screen.getByText(/Add “Nora Chen” as someone new/));
    expect(onAddNew).toHaveBeenCalledWith('Nora Chen');
    expect((box as HTMLInputElement).value).toBe('');
  });
});
