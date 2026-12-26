import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { createTree } from '../data/api';
import { useFamilyData } from '../data/useFamilyData';

export function TreesPage() {
  const { user } = useAuth();
  const data = useFamilyData();
  const navigate = useNavigate();
  const [name, setName] = useState('');

  return (
    <div className="pad page">
      <h2>Your trees</h2>
      <p className="muted">Trees you own or were invited to. Everything here feeds into "My family".</p>
      <ul className="tree-list">
        {data.trees.map((t) => (
          <li key={t.id} className="card">
            <Link to={`/tree/${t.id}`}>
              <strong>{t.name}</strong>
            </Link>
            <span className="muted">
              {data.people.filter((p) => p.treeId === t.id).length} people · {data.roles.get(t.id)}
            </span>
          </li>
        ))}
      </ul>
      <form
        className="row"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!user) return;
          const id = await createTree(user, name);
          setName('');
          navigate(`/tree/${id}`);
        }}
      >
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="New tree name, e.g. Algarin family" maxLength={100} />
        <button className="primary" type="submit">
          Create tree
        </button>
      </form>
    </div>
  );
}
