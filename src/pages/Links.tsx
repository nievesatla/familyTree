import { useAuth } from '../auth/AuthContext';
import { api, useFamilyData } from '../data/useFamilyData';

export function Links() {
  const { user } = useAuth();
  const data = useFamilyData();
  const treeName = (id: string) => data.trees.find((t) => t.id === id)?.name ?? 'another family\'s tree';
  const incoming = data.links.filter((l) => l.status === 'pending' && data.hasEditorRole(l.toTreeId));
  const outgoing = data.links.filter((l) => l.status === 'pending' && data.roles.has(l.fromTreeId) && !data.hasEditorRole(l.toTreeId));
  const done = data.links.filter((l) => l.status !== 'pending');

  return (
    <div className="pad page">
      <h2>Link requests</h2>
      <p className="muted">
        A link says two records in different trees are the same person. Once accepted, "My family" joins the trees at
        that person, and one set of visibility rules covers the joined family.
      </p>
      <h3>Waiting for you</h3>
      {incoming.length === 0 ? <p className="muted">Nothing to review.</p> : null}
      <ul>
        {incoming.map((l) => (
          <li key={l.id} className="card link-row">
            <span>
              {l.fromName} in {treeName(l.fromTreeId)} is the same person as {l.toName} in {treeName(l.toTreeId)}?
            </span>
            <button className="primary" onClick={() => user && api.respondToLink(l, true, user.uid)}>
              Accept
            </button>
            <button onClick={() => user && api.respondToLink(l, false, user.uid)}>Decline</button>
          </li>
        ))}
      </ul>
      <h3>Sent</h3>
      {outgoing.length === 0 ? <p className="muted">No pending requests.</p> : null}
      <ul>
        {outgoing.map((l) => (
          <li key={l.id} className="card link-row">
            <span>
              {l.fromName} ↔ {l.toName} in {treeName(l.toTreeId)} · waiting
            </span>
            <button onClick={() => api.removeLink(l.id)}>Cancel</button>
          </li>
        ))}
      </ul>
      <h3>Decided</h3>
      <ul>
        {done.map((l) => (
          <li key={l.id} className="card link-row">
            <span>
              {l.fromName} ({treeName(l.fromTreeId)}) ↔ {l.toName} ({treeName(l.toTreeId)}) ·{' '}
              <span className={`status ${l.status}`}>{l.status}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
