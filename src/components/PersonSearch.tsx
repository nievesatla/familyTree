import { useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { searchPeople } from '../lib/personSearch';

export interface SearchItem {
  key: string;
  name: string;
  /** Second line under the name, e.g. "Ponce, Puerto Rico · Reyes family". */
  detail?: string;
  /** Also matched when typing, e.g. the place. */
  extra?: string;
  /** Shown greyed out with this reason instead of being pickable. */
  disabledReason?: string | null;
}

interface Props {
  items: SearchItem[];
  selectedKey: string;
  onChange: (key: string) => void;
  placeholder: string;
  label: string;
  /** Offered when nothing matches: start a new person with what was typed. */
  onAddNew?: (typed: string) => void;
}

/**
 * A search box that suggests people as you type. Works with a finger (tap a
 * suggestion) and with a keyboard (arrows, Enter, Escape).
 */
export function PersonSearch({ items, selectedKey, onChange, placeholder, label, onAddNew }: Props) {
  const selected = items.find((i) => i.key === selectedKey);
  const [query, setQuery] = useState(selected?.name ?? '');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = useId();
  const input = useRef<HTMLInputElement>(null);

  // Best matches first, but anyone who can't be picked goes below those who can.
  const results = useMemo(() => {
    const found = searchPeople(query, items);
    return [...found.filter((i) => !i.disabledReason), ...found.filter((i) => i.disabledReason)];
  }, [query, items]);
  const typed = query.trim();
  const showList = open && typed.length > 0 && !selected;

  const pick = (item: SearchItem) => {
    if (item.disabledReason) return;
    onChange(item.key);
    setQuery(item.name);
    setOpen(false);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!showList) {
      if (e.key === 'ArrowDown' && typed) setOpen(true);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, Math.max(results.length - 1, 0)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (results[active]) pick(results[active]);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <div className="person-search">
      <div className="search-field">
        <input
          ref={input}
          type="search"
          role="combobox"
          aria-label={label}
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showList && results[active] ? `${listId}-${active}` : undefined}
          placeholder={placeholder}
          value={query}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="words"
          spellCheck={false}
          enterKeyHint="search"
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
            setOpen(true);
            if (selectedKey) onChange('');
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
        />
        {query ? (
          <button
            type="button"
            className="clear"
            aria-label="Clear search"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setQuery('');
              onChange('');
              setOpen(false);
              input.current?.focus();
            }}
          >
            ✕
          </button>
        ) : null}
      </div>
      {showList ? (
        <ul className="suggestions" role="listbox" id={listId} aria-label={`${label} suggestions`}>
          {results.map((item, i) => (
            <li
              key={item.key}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              aria-disabled={!!item.disabledReason}
              className={`${i === active ? 'active' : ''}${item.disabledReason ? ' disabled' : ''}`}
              // Keep focus in the box so the tap lands before the list closes.
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => setActive(i)}
              onClick={() => pick(item)}
            >
              <span className="name">{item.name}</span>
              {item.disabledReason ? (
                <span className="detail reason">{item.disabledReason}</span>
              ) : item.detail ? (
                <span className="detail">{item.detail}</span>
              ) : null}
            </li>
          ))}
          {results.length === 0 ? (
            <li className="empty" role="presentation">
              No one named “{typed}” here.
            </li>
          ) : null}
          {onAddNew ? (
            <li
              className="add-new"
              role="option"
              aria-selected={false}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onAddNew(typed);
                setQuery('');
                setOpen(false);
              }}
            >
              + Add “{typed}” as someone new
            </li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
}
