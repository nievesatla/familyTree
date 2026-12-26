import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { requestLink, searchDirectory } from '../data/api';
import { useFamilyData } from '../data/useFamilyData';
import { matchesQuery, queryToken } from '../lib/search';
import { personKey, type Person } from '../lib/types';

export function Search() {
  const { user } = useAuth();
  const data = useFamilyData();
  const [params] = useSearchParams();
  const linkFrom = params.get('link'); // "treeId/personId" when linking someone
  const fromPerson = linkFrom ? data.people.find((p) => personKey(p.treeId, p.id) === linkFrom) : undefined;
  const [text, setText] = useState('');
  const [directory, setDirectory] = useState<Person[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const mine = text.trim() ? data.people.filter((p) => matchesQuery(p.firstName, p.lastName, text)) : [];
  const treeName = (id: string) => data.trees.find((t) => t.id === id)?.name;

  const run = async () => {
    const token = queryToken(text);
    if (!token) return;
    setBusy(true);
    setMessage(null);
    try {
      const found = await searchDirectory(token);
      setDirectory(found.filter((p) => !data.roles.has(p.treeId)));
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const linkButton = (p: Person) =>
    fromPerson && user && p.treeId !== fromPerson.treeId && data.canEdit(fromPerson.treeId) ? (
      <button
        onClick={async () => {
          try {
            await requestLink(fromPerson, p, user.uid);
            setMessage(`Asked to link ${fromPerson.firstName} with ${p.firstName} ${p.lastName}. Their tree's editors need to accept.`);
          } catch (e) {
            setMessage(e instanceof Error ? e.message : String(e));
          }
        }}
      >
        Same person as {fromPerson.firstName}
      </button>
    ) : null;

  const row = (p: Person, inMyTrees: boolean) => (
    <li key={personKey(p.treeId, p.id)} className="result card">
      {p.photoUrl ? <img src={p.photoUrl} alt="" /> : <div className="photo placeholder small">{p.firstName[0]}</div>}
      <div>
        <strong>
          {p.firstName} {p.lastName}
        </strong>
        {!p.isLiving ? ' †' : ''}
        <div className="muted">
          {p.livedIn ? `${p.livedIn} · ` : ''}
          {inMyTrees ? <Link to={`/tree/${p.treeId}`}>{treeName(p.treeId)}</Link> : "another family's tree"}
        </div>
      </div>
      {linkButton(p)}
    </li>
  );

  return (
    <div className="pad page">
      <h2>Look someone up</h2>
      {fromPerson ? (
        <p className="notice">
          Finding a match for <strong>{fromPerson.firstName} {fromPerson.lastName}</strong> in another tree. Linking two
          records joins the trees at that person once the other tree's editors accept.
        </p>
      ) : null}
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          run();
        }}
      >
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Name, e.g. Nilsa Algarin" autoFocus />
        <button className="primary" type="submit" disabled={busy}>
          Search
        </button>
      </form>
      {message ? <p className="notice">{message}</p> : null}
      {mine.length ? (
        <>
          <h3>In your trees</h3>
          <ul className="results">{mine.map((p) => row(p, true))}</ul>
        </>
      ) : null}
      {directory ? (
        <>
          <h3>In other families' trees</h3>
          <p className="muted">Only deceased people from trees whose owners made them findable.</p>
          {directory.length === 0 ? <p className="muted">No matches.</p> : null}
          <ul className="results">{directory.map((p) => row(p, false))}</ul>
        </>
      ) : null}
    </div>
  );
}
