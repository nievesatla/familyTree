import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { searchPlaces } from '../lib/places';

interface Props {
  value: string;
  /** Typing: the value is no longer a confirmed place. */
  onType: (text: string) => void;
  /** A real place was picked from the suggestions. */
  onPick: (label: string) => void;
  onBlur?: () => void;
  invalid?: boolean;
  describedBy?: string;
  /** For tests. */
  search?: typeof searchPlaces;
}

type Status = 'idle' | 'loading' | 'done' | 'failed';

const norm = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** A place box that suggests real places as you type. */
export function PlaceSearch({ value, onType, onPick, onBlur, invalid, describedBy, search = searchPlaces }: Props) {
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState<string[]>([]);
  const [status, setStatus] = useState<Status>('idle');
  const [active, setActive] = useState(0);
  const [query, setQuery] = useState('');
  const listId = useId();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Look places up a moment after typing stops, cancelling an older lookup.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      setStatus('idle');
      return;
    }
    const ctrl = new AbortController();
    setStatus('loading');
    timer.current = setTimeout(() => {
      search(q, ctrl.signal)
        .then((r) => {
          // Typed out in full exactly as a real place: count it as picked.
          const same = r.find((label) => norm(label) === norm(q));
          if (same) onPick(same);
          setResults(r);
          setActive(0);
          setStatus('done');
        })
        .catch((e) => {
          if ((e as Error).name !== 'AbortError') setStatus('failed');
        });
    }, 250);
    return () => {
      clearTimeout(timer.current);
      ctrl.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, search]);

  const pick = (label: string) => {
    onPick(label);
    setQuery('');
    setOpen(false);
  };
  const showList = open && query.trim().length >= 2;

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!showList) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, Math.max(results.length - 1, 0)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (results[active]) pick(results[active]);
    } else if (e.key === 'Escape') setOpen(false);
  };

  return (
    <div className="person-search place-search">
      <div className="search-field">
        <input
          type="search"
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-invalid={invalid}
          aria-describedby={describedBy}
          aria-activedescendant={showList && results[active] ? `${listId}-${active}` : undefined}
          value={value}
          placeholder="Start typing a city, e.g. Ponce"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="words"
          spellCheck={false}
          enterKeyHint="search"
          onChange={(e) => {
            onType(e.target.value);
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => value && setOpen(true)}
          onBlur={() => {
            setOpen(false);
            onBlur?.();
          }}
          onKeyDown={onKeyDown}
        />
        {value ? (
          <button
            type="button"
            className="clear"
            aria-label="Clear place"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              onType('');
              setQuery('');
            }}
          >
            ✕
          </button>
        ) : null}
      </div>
      {showList ? (
        <ul className="suggestions" role="listbox" id={listId} aria-label="Place suggestions">
          {status === 'loading' && results.length === 0 ? <li className="empty">Looking up places…</li> : null}
          {status === 'failed' ? <li className="empty">Couldn’t look up places right now. Check your connection and try again.</li> : null}
          {status === 'done' && results.length === 0 ? (
            <li className="empty">No real place found for “{query.trim()}”. Try just the city name.</li>
          ) : null}
          {results.map((label, i) => (
            <li
              key={label}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              className={i === active ? 'active' : ''}
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => setActive(i)}
              onClick={() => pick(label)}
            >
              <span className="name">{label}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
