import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { PersonForm } from '../components/PersonForm';
import { PersonPanel } from '../components/PersonPanel';
import { TreeCanvas } from '../components/TreeCanvas';
import { addPerson } from '../data/api';
import { useFamilyData } from '../data/useFamilyData';
import { buildGraph } from '../lib/graph';
import { generationsFrom, layoutFamily } from '../lib/layout';
import { personKey } from '../lib/types';

/** One tree, everyone in it, for building and editing. */
export function TreeEditor() {
  const { treeId = '' } = useParams();
  const { user } = useAuth();
  const data = useFamilyData();
  const [selected, setSelected] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const tree = data.trees.find((t) => t.id === treeId);
  const people = useMemo(() => data.people.filter((p) => p.treeId === treeId), [data.people, treeId]);
  const relationships = useMemo(() => data.relationships.filter((r) => r.treeId === treeId), [data.relationships, treeId]);
  const graph = useMemo(() => buildGraph(people, relationships), [people, relationships]);
  const me = people.find((p) => p.linkedUid === user?.uid);
  const root = me ? personKey(treeId, me.id) : people[0] ? personKey(treeId, people[0].id) : undefined;
  const layout = useMemo(
    () => layoutFamily(graph, generationsFrom(graph, graph.nodes.keys(), root)),
    [graph, root],
  );

  if (data.loading) return <p className="pad">Loading…</p>;
  if (!data.roles.has(treeId) || !tree) {
    return <p className="pad">This tree doesn't exist, or you haven't been added to it.</p>;
  }
  const canEdit = data.canEdit(treeId);
  const person = selected ? graph.nodes.get(selected)?.primary : undefined;

  return (
    <div className="workspace">
      <div className="toolbar">
        <strong>{tree.name}</strong>
        <span className="muted">
          {people.length} people · you are {data.roles.get(treeId) === 'owner' ? 'the owner' : `a ${data.roles.get(treeId)}`}
        </span>
        {canEdit ? (
          <button className="primary" onClick={() => setAdding(true)}>
            + Add person
          </button>
        ) : null}
        <Link className="button" to={`/tree/${treeId}/settings`}>
          Settings and sharing
        </Link>
      </div>
      {people.length === 0 ? <p className="pad">No one here yet. Add the first person.</p> : null}
      <TreeCanvas graph={graph} layout={layout} selectedId={selected} focusId={root} onSelect={setSelected} />
      {adding && user ? (
        <aside className="panel">
          <h3>Add a person</h3>
          <p className="muted">To add a parent, child or partner of someone, select that person instead.</p>
          <PersonForm
            submitLabel="Add"
            onCancel={() => setAdding(false)}
            onSubmit={async (input) => {
              const id = await addPerson(treeId, input, user.uid, tree.discoverable);
              setAdding(false);
              setSelected(personKey(treeId, id));
            }}
          />
        </aside>
      ) : null}
      {!adding && person && user ? (
        <PersonPanel
          key={selected}
          person={person}
          tree={tree}
          canEdit={canEdit}
          uid={user.uid}
          treePeople={people}
          treeRelationships={relationships}
          otherTreePeople={data.people.filter((p) => p.treeId !== treeId)}
          trees={data.trees}
          links={data.links}
          onSelect={(key) => setSelected(graph.canonical(key) ?? null)}
          onClose={() => setSelected(null)}
        />
      ) : null}
    </div>
  );
}
