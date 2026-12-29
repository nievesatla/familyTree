import { useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { fullName } from '../data/backend';
import { api } from '../data/useFamilyData';
import { personKey, type Person, type PersonLink, type Relationship, type Tree } from '../lib/types';
import { checkRelationship } from '../lib/validation';
import { PersonForm } from './PersonForm';
import { PersonSearch } from './PersonSearch';
import { splitName } from '../data/backend';

interface Props {
  /** "sheet" slides up from the bottom (phones), "side" sits beside the tree (iPad, desktop). */
  mode: 'sheet' | 'side';
  person: Person;
  /** Outside your visibility window (a faded connector): name only, no editing. */
  limited: boolean;
  /** Editor role on this person's tree and inside your window. */
  canEdit: boolean;
  uid: string;
  /** Everyone in this person's tree, and that tree's relationships. */
  treePeople: Person[];
  treeRelationships: Relationship[];
  /** Whether a "treeId/personId" is inside your visibility window. */
  isVisible: (key: string) => boolean;
  /** People in your other trees, offered as "same person" link targets. */
  linkCandidates: Person[];
  trees: Tree[];
  links: PersonLink[];
  kinshipLabel?: string;
  /** Married into your family: shown with the in-law styling. */
  marriedIn?: boolean;
  onSelect: (key: string) => void;
  onClose: () => void;
}

type AddKind = 'parent' | 'child' | 'partner';

/**
 * The frame around person details. On phones it is a bottom sheet: it opens
 * half height, and you tap or swipe its handle up for full height, or swipe
 * down to close.
 */
export function PanelFrame(props: {
  mode: 'sheet' | 'side';
  title: string;
  forceExpanded?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const swipe = useRef<number | null>(null);
  const full = expanded || props.forceExpanded;

  const onHandleDown = (e: PointerEvent) => {
    swipe.current = e.clientY;
    capture(e);
  };
  const onHandleUp = (e: PointerEvent) => {
    if (swipe.current === null) return;
    const dy = e.clientY - swipe.current;
    swipe.current = null;
    if (dy > 60) {
      if (full && !props.forceExpanded) setExpanded(false);
      else props.onClose();
    } else if (dy < -40) setExpanded(true);
    else if (!props.forceExpanded) setExpanded(!expanded);
  };

  return (
    <aside className={`panel ${props.mode}${full ? ' expanded' : ''}`} role="dialog" aria-label={props.title}>
      {props.mode === 'sheet' ? (
        <button
          className="sheet-handle"
          aria-label={full ? 'Show less' : 'Show more'}
          onPointerDown={onHandleDown}
          onPointerUp={onHandleUp}
          onPointerCancel={() => (swipe.current = null)}
        >
          <span />
        </button>
      ) : null}
      <button className="close" onClick={props.onClose} aria-label="Close">
        ✕
      </button>
      <div className="panel-body">{props.children}</div>
    </aside>
  );
}

export function PersonPanel(props: Props) {
  const { person, canEdit, uid, treePeople, treeRelationships, isVisible, linkCandidates, trees, links } = props;
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState<AddKind | null>(null);
  const [existingId, setExistingId] = useState('');
  const [linkTarget, setLinkTarget] = useState('');
  // Name typed in the search box with no match, used to start the new-person form.
  const [prefill, setPrefill] = useState<{ firstName: string; lastName: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Only people inside your window are listed anywhere in the panel.
  const visibleInTree = useMemo(
    () => new Map(treePeople.filter((p) => isVisible(personKey(p.treeId, p.id))).map((p) => [p.id, p])),
    [treePeople, isVisible],
  );
  const treeName = (id: string) => trees.find((t) => t.id === id)?.name ?? 'another tree';

  const rels = useMemo(() => {
    const parents: [Relationship, Person][] = [];
    const children: [Relationship, Person][] = [];
    const partners: [Relationship, Person][] = [];
    for (const r of treeRelationships) {
      if (r.type === 'parent' && r.toId === person.id && visibleInTree.has(r.fromId)) parents.push([r, visibleInTree.get(r.fromId)!]);
      if (r.type === 'parent' && r.fromId === person.id && visibleInTree.has(r.toId)) children.push([r, visibleInTree.get(r.toId)!]);
      if (r.type === 'partner' && (r.fromId === person.id || r.toId === person.id)) {
        const other = visibleInTree.get(r.fromId === person.id ? r.toId : r.fromId);
        if (other) partners.push([r, other]);
      }
    }
    return { parents, children, partners };
  }, [treeRelationships, person.id, visibleInTree]);

  if (props.limited) {
    return (
      <PanelFrame mode={props.mode} title={fullName(person)} onClose={props.onClose}>
        <h3>{fullName(person)}</h3>
        <p className="muted">
          Outside what you can see. Shown only so the family lines connect, so their details and relatives are hidden and
          they can't be edited from your view.
        </p>
      </PanelFrame>
    );
  }

  const myLinks = links.filter(
    (l) =>
      (l.fromTreeId === person.treeId && l.fromPersonId === person.id) ||
      (l.toTreeId === person.treeId && l.toPersonId === person.id),
  );
  const treeHasMe = treePeople.some((p) => p.linkedUid === uid);

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const relate = (kind: AddKind, otherId: string) => {
    if (kind === 'parent') return api.addRelationship(person.treeId, 'parent', otherId, person.id, uid);
    if (kind === 'child') return api.addRelationship(person.treeId, 'parent', person.id, otherId, uid);
    return api.addRelationship(person.treeId, 'partner', person.id, otherId, uid);
  };

  const relList = (title: string, list: [Relationship, Person][]) => (
    <div className="rel-list">
      <h4>{title}</h4>
      {list.length === 0 ? <p className="muted">None you can see</p> : null}
      <ul>
        {list.map(([r, p]) => (
          <li key={r.id}>
            <button className="link" onClick={() => props.onSelect(personKey(p.treeId, p.id))}>
              {fullName(p)}
            </button>
            {canEdit ? (
              <button className="small" title="Remove this relationship" disabled={busy} onClick={() => act(() => api.removeRelationship(person.treeId, r.id))}>
                ✕
              </button>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );

  const candidates = [...visibleInTree.values()].filter((p) => p.id !== person.id);
  const nameOf = (id: string) => {
    const p = treePeople.find((x) => x.id === id);
    return p ? fullName(p) : 'This person';
  };
  const relationProblem = (kind: AddKind, otherId: string) =>
    checkRelationship(kind, person.id, otherId, treeRelationships, nameOf);
  // Adding a brand-new parent is blocked once there are already two.
  const newPersonProblem = adding === 'parent' ? relationProblem('parent', '__new__') : null;
  const existingProblem = adding && existingId ? relationProblem(adding, existingId) : null;

  return (
    <PanelFrame mode={props.mode} title={fullName(person)} forceExpanded={editing || adding !== null} onClose={props.onClose}>
      {editing ? (
        <PersonForm
          initial={person}
          submitLabel="Save"
          onCancel={() => setEditing(false)}
          onSubmit={async (input) => {
            await api.updatePerson(person.treeId, person.id, input);
            setEditing(false);
          }}
        />
      ) : (
        <div className="person-head">
          {person.photoUrl ? <img className="photo" src={person.photoUrl} alt="" /> : <div className="photo placeholder">{person.firstName[0]}</div>}
          <div>
            <h3>{fullName(person)}</h3>
            {props.kinshipLabel ? (
              <p className={`kinship${props.marriedIn ? ' married-in' : ''}`}>
                {props.kinshipLabel}
                {props.marriedIn ? <span className="inlaw-chip">IN-LAW</span> : null}
              </p>
            ) : null}
            <p>{person.isLiving ? 'Living' : 'Deceased'}</p>
            {person.livedIn ? <p>Lived in {person.livedIn}</p> : null}
            <p className="muted">
              In {treeName(person.treeId)}
              {person.linkedUid ? ' · has an account' : ''}
            </p>
          </div>
        </div>
      )}

      {canEdit && !editing ? (
        <div className="actions">
          <button onClick={() => setEditing(true)}>Edit</button>
          {/* On iPhone and iPad this opens the menu to take a photo or pick one from the library. */}
          <label className="button">
            {person.photoUrl ? 'Change photo' : 'Add photo'}
            <input
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) act(() => api.uploadPhoto(person.treeId, person.id, file));
                e.target.value = '';
              }}
            />
          </label>
          {person.photoUrl ? (
            <button disabled={busy} onClick={() => act(() => api.removePhoto(person))}>
              Remove photo
            </button>
          ) : null}
          {!treeHasMe && !person.linkedUid ? (
            <button disabled={busy} onClick={() => act(() => api.claimPerson(person.treeId, person.id, uid))}>
              This is me
            </button>
          ) : null}
          {person.linkedUid !== uid ? (
            <button
              className="danger"
              disabled={busy}
              onClick={() => {
                if (confirm(`Remove ${fullName(person)} and their relationships from ${treeName(person.treeId)}?`)) {
                  act(async () => {
                    await api.deletePerson(person);
                    props.onClose();
                  });
                }
              }}
            >
              Delete
            </button>
          ) : null}
        </div>
      ) : null}
      {!canEdit ? <p className="muted">You can view this person but not edit them.</p> : null}

      {relList('Parents', rels.parents)}
      {relList('Partners', rels.partners)}
      {relList('Children', rels.children)}

      {canEdit ? (
        <div className="add-relative">
          <h4>Add a relative</h4>
          <div className="actions">
            {(['parent', 'partner', 'child'] as AddKind[]).map((k) => (
              <button key={k} className={adding === k ? 'primary' : ''} onClick={() => {
                  setAdding(adding === k ? null : k);
                  setExistingId('');
                  setPrefill(null);
                }}>
                + {k[0].toUpperCase() + k.slice(1)}
              </button>
            ))}
          </div>
          {adding && newPersonProblem ? (
            <div className="add-box">
              <p className="muted">{newPersonProblem}</p>
            </div>
          ) : adding ? (
            <div className="add-box">
              {candidates.length ? (
                <div className="row">
                  <PersonSearch
                    key={adding}
                    label={`Find someone already in the family to add as a ${adding}`}
                    placeholder="Search the family by name…"
                    items={candidates.map((p) => ({
                      key: p.id,
                      name: fullName(p),
                      detail: p.livedIn || undefined,
                      extra: p.livedIn,
                      disabledReason: relationProblem(adding, p.id),
                    }))}
                    selectedKey={existingId}
                    onChange={setExistingId}
                    onAddNew={(typed) => setPrefill(splitName(typed))}
                  />
                  <button
                    className={existingId && !existingProblem ? 'primary' : ''}
                    disabled={!existingId || !!existingProblem || busy}
                    onClick={() =>
                      act(async () => {
                        const problem = relationProblem(adding, existingId);
                        if (problem) throw new Error(problem);
                        await relate(adding, existingId);
                        setExistingId('');
                        setAdding(null);
                      })
                    }
                  >
                    Add as {adding}
                  </button>
                </div>
              ) : null}
              {existingProblem ? <p className="field-error">{existingProblem}</p> : null}
              <p className="muted">Or add someone new:</p>
              <PersonForm
                key={prefill ? `${prefill.firstName} ${prefill.lastName}` : 'blank'}
                initial={{
                  ...(adding === 'child' || adding === 'parent' ? { lastName: person.lastName } : {}),
                  ...(prefill ? { firstName: prefill.firstName, ...(prefill.lastName ? { lastName: prefill.lastName } : {}) } : {}),
                }}
                submitLabel={`Add ${adding}`}
                onCancel={() => {
                  setAdding(null);
                  setPrefill(null);
                }}
                onSubmit={async (input) => {
                  const id = await api.addPerson(person.treeId, input, uid);
                  await relate(adding, id);
                  setAdding(null);
                  setPrefill(null);
                }}
              />
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="links">
        <h4>Same person in other trees</h4>
        {myLinks.length === 0 ? <p className="muted">Not linked yet</p> : null}
        <ul>
          {myLinks.map((l) => {
            const outgoing = l.fromTreeId === person.treeId && l.fromPersonId === person.id;
            return (
              <li key={l.id}>
                {outgoing ? l.toName : l.fromName} in {treeName(outgoing ? l.toTreeId : l.fromTreeId)} ·{' '}
                <span className={`status ${l.status}`}>{l.status}</span>
                {canEdit ? (
                  <button className="small" disabled={busy} onClick={() => act(() => api.removeLink(l.id))} title="Remove link">
                    ✕
                  </button>
                ) : null}
              </li>
            );
          })}
        </ul>
        {canEdit && linkCandidates.length ? (
          <div className="row">
            <PersonSearch
              label="Find the same person in another of your trees"
              placeholder="Search your other trees by name…"
              items={linkCandidates.map((p) => ({
                key: personKey(p.treeId, p.id),
                name: fullName(p),
                detail: [p.livedIn, treeName(p.treeId)].filter(Boolean).join(' · '),
                extra: `${p.livedIn} ${treeName(p.treeId)}`,
              }))}
              selectedKey={linkTarget}
              onChange={setLinkTarget}
            />
            <button
              disabled={!linkTarget || busy}
              onClick={() =>
                act(async () => {
                  const target = linkCandidates.find((p) => personKey(p.treeId, p.id) === linkTarget);
                  if (target) await api.requestLink(person, target, uid);
                  setLinkTarget('');
                })
              }
            >
              Link
            </button>
          </div>
        ) : null}
        {canEdit ? (
          <p className="muted">
            Linking needs an editor of the other tree to accept it on <Link to="/links">Link requests</Link>.
          </p>
        ) : null}
      </div>

      {error ? <p className="error">{error}</p> : null}
    </PanelFrame>
  );
}

/** Keep receiving a pointer's events after it leaves the element. Can throw for a pointer the browser already dropped. */
function capture(e: PointerEvent) {
  try {
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  } catch {
    // ignore
  }
}
