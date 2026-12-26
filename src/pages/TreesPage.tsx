import { Link } from 'react-router-dom';
import { useFamilyData } from '../data/useFamilyData';

export function TreesPage() {
  const data = useFamilyData();
  return (
    <div className="pad page">
      <h2>Trees and sharing</h2>
      <p className="muted">
        Trees hold the records. Linked trees join into one family in "My family", where the same visibility rules apply
        to everyone. Open a tree to invite people or manage who can edit it.
      </p>
      <ul className="tree-list">
        {data.trees.map((t) => (
          <li key={t.id} className="card">
            <Link to={`/tree/${t.id}`}>
              <strong>{t.name}</strong>
            </Link>
            <span className="muted">you are {data.roles.get(t.id) === 'owner' ? 'the owner' : `an ${data.roles.get(t.id) === 'editor' ? 'editor' : 'viewer'}`}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
