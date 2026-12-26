import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  addPerson,
  addRelationship,
  claimPerson,
  deletePerson,
  removeLink,
  removePhoto,
  removeRelationship,
  requestLink,
  updatePerson,
  uploadPhoto,
} from '../data/api';
import { personKey, type Person, type PersonLink, type Relationship, type Tree } from '../lib/types';
import { PersonForm } from './PersonForm';

interface Props {
  person: Person;
  tree: Tree | undefined;
  canEdit: boolean;
  uid: string;
  /** Everyone in this person's tree, and that tree's relationships. */
  treePeople: Person[];
  treeRelationships: Relationship[];
  /** People in your other trees, offered as "same person" link targets. */
  otherTreePeople: Person[];
  trees: Tree[];
  links: PersonLink[];
  kinshipLabel?: string;
  onSelect: (key: string) => void;
  onClose: () => void;
}

type AddKind = 'parent' | 'child' | 'partner';

const fullName = (p: Person) => `${p.firstName} ${p.lastName}`.trim();

export function PersonPanel(props: Props) {
  const { person, tree, canEdit, uid, treePeople, treeRelationships, otherTreePeople, trees, links } = props;
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState<AddKind | null>(null);
  const [existingId, setExistingId] = useState('');
  const [linkTarget, setLinkTarget] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const byId = useMemo(() => new Map(treePeople.map((p) => [p.id, p])), [treePeople]);
  const treeName = (id: string) => trees.find((t) => t.id === id)?.name ?? 'another tree';
  const discoverable = tree?.discoverable ?? false;

  const rels = useMemo(() => {
    const parents: [Relationship, Person][] = [];
    const children: [Relationship, Person][] = [];
    const partners: [Relationship, Person][] = [];
    for (const r of treeRelationships) {
      if (r.type === 'parent' && r.toId === person.id && byId.has(r.fromId)) parents.push([r, byId.get(r.fromId)!]);
      if (r.type === 'parent' && r.fromId === person.id && byId.has(r.toId)) children.push([r, byId.get(r.toId)!]);
      if (r.type === 'partner' && (r.fromId === person.id || r.toId === person.id)) {
        const other = byId.get(r.fromId === person.id ? r.toId : r.fromId);
        if (other) partners.push([r, other]);
      }
    }
    return { parents, children, partners };
  }, [treeRelationships, person.id, byId]);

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
    if (kind === 'parent') return addRelationship(person.treeId, 'parent', otherId, person.id, uid);
    if (kind === 'child') return addRelationship(person.treeId, 'parent', person.id, otherId, uid);
    return addRelationship(person.treeId, 'partner', person.id, otherId, uid);
  };

  const relList = (title: string, list: [Relationship, Person][]) => (
    <div className="rel-list">
      <h4>{title}</h4>
      {list.length === 0 ? <p className="muted">None yet</p> : null}
      <ul>
        {list.map(([r, p]) => (
          <li key={r.id}>
            <button className="link" onClick={() => props.onSelect(personKey(p.treeId, p.id))}>
              {fullName(p)}
            </button>
            {canEdit ? (
              <button className="small" title="Remove this relationship" disabled={busy} onClick={() => act(() => removeRelationship(person.treeId, r.id))}>
                ✕
              </button>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );

  const candidates = treePeople.filter((p) => p.id !== person.id);

  return (
    <aside className="panel">
      <button className="close" onClick={props.onClose} aria-label="Close">
        ✕
      </button>

      {editing ? (
        <PersonForm
          initial={person}
          submitLabel="Save"
          onCancel={() => setEditing(false)}
          onSubmit={async (input) => {
            await updatePerson(person.treeId, person.id, input, discoverable);
            setEditing(false);
          }}
        />
      ) : (
        <div className="person-head">
          {person.photoUrl ? <img className="photo" src={person.photoUrl} alt="" /> : <div className="photo placeholder">{person.firstName[0]}</div>}
          <div>
            <h3>{fullName(person)}</h3>
            {props.kinshipLabel ? <p className="kinship">{props.kinshipLabel}</p> : null}
            <p>{person.isLiving ? 'Living' : 'Deceased'}</p>
            {person.livedIn ? <p>Lived in {person.livedIn}</p> : null}
            <p className="muted">
              In <Link to={`/tree/${person.treeId}`}>{treeName(person.treeId)}</Link>
              {person.linkedUid ? ' · has an account' : ''}
            </p>
          </div>
        </div>
      )}

      {canEdit && !editing ? (
        <div className="actions">
          <button onClick={() => setEditing(true)}>Edit</button>
          <label className="button">
            {person.photoUrl ? 'Change photo' : 'Add photo'}
            <input
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) act(() => uploadPhoto(person.treeId, person.id, file));
                e.target.value = '';
              }}
            />
          </label>
          {person.photoUrl ? (
            <button disabled={busy} onClick={() => act(() => removePhoto(person))}>
              Remove photo
            </button>
          ) : null}
          {!treeHasMe && !person.linkedUid ? (
            <button disabled={busy} onClick={() => act(() => claimPerson(person.treeId, person.id, uid))}>
              This is me
            </button>
          ) : null}
          {person.linkedUid !== uid ? (
            <button
              className="danger"
              disabled={busy}
              onClick={() => {
                if (confirm(`Remove ${fullName(person)} and their relationships from this tree?`)) act(() => deletePerson(person));
              }}
            >
              Delete
            </button>
          ) : null}
        </div>
      ) : null}

      {relList('Parents', rels.parents)}
      {relList('Partners', rels.partners)}
      {relList('Children', rels.children)}

      {canEdit ? (
        <div className="add-relative">
          <h4>Add a relative</h4>
          <div className="actions">
            {(['parent', 'partner', 'child'] as AddKind[]).map((k) => (
              <button key={k} className={adding === k ? 'primary' : ''} onClick={() => setAdding(adding === k ? null : k)}>
                + {k[0].toUpperCase() + k.slice(1)}
              </button>
            ))}
          </div>
          {adding ? (
            <div className="add-box">
              {candidates.length ? (
                <div className="row">
                  <select value={existingId} onChange={(e) => setExistingId(e.target.value)}>
                    <option value="">Pick someone already in this tree…</option>
                    {candidates.map((p) => (
                      <option key={p.id} value={p.id}>
                        {fullName(p)}
                      </option>
                    ))}
                  </select>
                  <button
                    disabled={!existingId || busy}
                    onClick={() =>
                      act(async () => {
                        await relate(adding, existingId);
                        setExistingId('');
                        setAdding(null);
                      })
                    }
                  >
                    Add
                  </button>
                </div>
              ) : null}
              <p className="muted">Or add someone new:</p>
              <PersonForm
                initial={adding === 'child' || adding === 'parent' ? { lastName: person.lastName } : {}}
                submitLabel={`Add ${adding}`}
                onCancel={() => setAdding(null)}
                onSubmit={async (input) => {
                  const id = await addPerson(person.treeId, input, uid, discoverable);
                  await relate(adding, id);
                  setAdding(null);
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
            const otherTree = outgoing ? l.toTreeId : l.fromTreeId;
            const otherName = outgoing ? l.toName : l.fromName;
            return (
              <li key={l.id}>
                {otherName} in {treeName(otherTree)} · <span className={`status ${l.status}`}>{l.status}</span>
                {canEdit ? (
                  <button className="small" disabled={busy} onClick={() => act(() => removeLink(l.id))} title="Remove link">
                    ✕
                  </button>
                ) : null}
              </li>
            );
          })}
        </ul>
        {canEdit && otherTreePeople.length ? (
          <div className="row">
            <select value={linkTarget} onChange={(e) => setLinkTarget(e.target.value)}>
              <option value="">Link to someone in your other trees…</option>
              {otherTreePeople.map((p) => (
                <option key={personKey(p.treeId, p.id)} value={personKey(p.treeId, p.id)}>
                  {fullName(p)} ({treeName(p.treeId)})
                </option>
              ))}
            </select>
            <button
              disabled={!linkTarget || busy}
              onClick={() =>
                act(async () => {
                  const target = otherTreePeople.find((p) => personKey(p.treeId, p.id) === linkTarget);
                  if (target) await requestLink(person, target, uid);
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
            Or <Link to={`/search?link=${person.treeId}/${person.id}`}>look them up</Link> in other families' trees.
          </p>
        ) : null}
      </div>

      {error ? <p className="error">{error}</p> : null}
    </aside>
  );
}
