import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { createInvite, removeMember, revokeInvite, setMemberRole, updateTree } from '../data/api';
import { useInvites, useMembers } from '../data/hooks';
import { useFamilyData } from '../data/useFamilyData';

function inviteUrl(id: string) {
  return `${window.location.origin}${import.meta.env.BASE_URL}#/join/${id}`;
}

export function TreeSettings() {
  const { treeId = '' } = useParams();
  const { user } = useAuth();
  const data = useFamilyData();
  const tree = data.trees.find((t) => t.id === treeId);
  const isOwner = data.roles.get(treeId) === 'owner';
  const members = useMembers(treeId);
  const invites = useInvites(treeId, isOwner);
  const [name, setName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!tree || !user) return <p className="pad">Loading…</p>;
  const people = data.people.filter((p) => p.treeId === treeId);

  const act = (fn: () => Promise<unknown>) => fn().catch((e) => setError(e instanceof Error ? e.message : String(e)));

  return (
    <div className="pad page">
      <p>
        <Link to={`/tree/${treeId}`}>← Back to {tree.name}</Link>
      </p>
      <h2>Settings and sharing</h2>
      {error ? <p className="error">{error}</p> : null}

      {isOwner ? (
        <>
          <section className="card">
            <h3>Name</h3>
            <form
              className="row"
              onSubmit={(e) => {
                e.preventDefault();
                if (name !== null) act(() => updateTree(tree, { name }, people));
              }}
            >
              <input value={name ?? tree.name} onChange={(e) => setName(e.target.value)} maxLength={100} />
              <button type="submit">Save</button>
            </form>
          </section>

          <section className="card">
            <h3>Findable by other families</h3>
            <label className="inline">
              <input
                type="checkbox"
                checked={tree.discoverable}
                onChange={(e) => act(() => updateTree(tree, { discoverable: e.target.checked }, people))}
              />{' '}
              Let signed-in users find deceased people from this tree by name, so they can link their trees to yours.
            </label>
            <p className="muted">Living people are never shown in search.</p>
          </section>

          <section className="card">
            <h3>Invite people to contribute</h3>
            <p className="muted">
              Anyone with an invite link can join for 14 days. Editors can add and change people; viewers can only look.
            </p>
            <div className="actions">
              <button onClick={() => act(() => createInvite(tree, 'editor', user.uid))}>New editor link</button>
              <button onClick={() => act(() => createInvite(tree, 'viewer', user.uid))}>New viewer link</button>
            </div>
            <ul>
              {invites.data.map((inv) => {
                const expired = inv.expiresAt.toMillis() < Date.now();
                return (
                  <li key={inv.id} className="invite">
                    <span className="badge">{inv.role}</span>
                    <input readOnly value={inviteUrl(inv.id)} onFocus={(e) => e.target.select()} />
                    <button onClick={() => navigator.clipboard?.writeText(inviteUrl(inv.id))}>Copy</button>
                    <button onClick={() => act(() => revokeInvite(inv.id))}>Revoke</button>
                    {expired ? <span className="muted">expired</span> : null}
                  </li>
                );
              })}
            </ul>
          </section>
        </>
      ) : null}

      <section className="card">
        <h3>People with access</h3>
        <ul>
          {members.data.map((m) => (
            <li key={m.uid} className="member">
              <span>{m.displayName}</span>
              {isOwner && m.role !== 'owner' ? (
                <>
                  <select value={m.role} onChange={(e) => act(() => setMemberRole(treeId, m.uid, e.target.value as 'editor' | 'viewer'))}>
                    <option value="editor">editor</option>
                    <option value="viewer">viewer</option>
                  </select>
                  <button onClick={() => act(() => removeMember(treeId, m.uid))}>Remove</button>
                </>
              ) : (
                <span className="badge">{m.role}</span>
              )}
              {!isOwner && m.uid === user.uid ? (
                <button onClick={() => act(() => removeMember(treeId, user.uid))}>Leave tree</button>
              ) : null}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
