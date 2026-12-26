import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { PersonPanel } from '../components/PersonPanel';
import { TreeCanvas } from '../components/TreeCanvas';
import { useFamilyData } from '../data/useFamilyData';
import { buildGraph } from '../lib/graph';
import { computeVisibility } from '../lib/kinship';
import { layoutFamily } from '../lib/layout';
import { personKey } from '../lib/types';

/**
 * "My family": everyone across the trees you belong to, merged where people
 * are linked, then cut down to what the visibility rules let you see from
 * where you stand in the family.
 */
export function FamilyView() {
  const { user, profile } = useAuth();
  const data = useFamilyData();
  const [selected, setSelected] = useState<string | null>(null);

  const graph = useMemo(
    () => buildGraph(data.people, data.relationships, data.links, profile?.homeTreeId),
    [data.people, data.relationships, data.links, profile?.homeTreeId],
  );
  const selfId = useMemo(() => {
    if (profile) {
      const fromProfile = graph.canonical(personKey(profile.homeTreeId, profile.selfPersonId));
      if (fromProfile) return fromProfile;
    }
    const mine = data.people.find((p) => p.linkedUid === user?.uid);
    return mine ? graph.canonical(personKey(mine.treeId, mine.id)) : undefined;
  }, [graph, profile, data.people, user?.uid]);

  const visible = useMemo(() => (selfId ? computeVisibility(graph, selfId) : new Map()), [graph, selfId]);
  const layout = useMemo(() => {
    const gens = new Map([...visible.values()].map((v) => [v.id, v.generation]));
    const dimmed = new Set([...visible.values()].filter((v) => v.kind === 'connector').map((v) => v.id));
    return layoutFamily(graph, gens, dimmed);
  }, [graph, visible]);

  if (data.loading) return <p className="pad">Loading your family…</p>;
  if (data.error) return <p className="pad error">{data.error.message}</p>;
  if (!selfId) {
    return (
      <p className="pad">
        None of your trees has a person marked as you yet. Open a tree, select yourself and choose "This is me".{' '}
        <Link to="/trees">Your trees</Link>
      </p>
    );
  }

  const node = selected ? graph.nodes.get(selected) : undefined;
  const person = node?.primary;

  return (
    <div className="workspace">
      <div className="toolbar">
        <span>
          Showing {visible.size} of {graph.nodes.size} people from your trees. You see blood relatives up to third
          cousins within three generations, and in-laws up to second cousins in your generation.
        </span>
        <Link to={`/tree/${profile?.homeTreeId ?? ''}`} className="button">
          Edit my tree
        </Link>
      </div>
      <TreeCanvas graph={graph} layout={layout} visible={visible} selectedId={selected} focusId={selfId} onSelect={setSelected} />
      {person && user ? (
        <PersonPanel
          key={selected}
          person={person}
          tree={data.trees.find((t) => t.id === person.treeId)}
          canEdit={data.canEdit(person.treeId)}
          uid={user.uid}
          treePeople={data.people.filter((p) => p.treeId === person.treeId)}
          treeRelationships={data.relationships.filter((r) => r.treeId === person.treeId)}
          otherTreePeople={data.people.filter((p) => p.treeId !== person.treeId)}
          trees={data.trees}
          links={data.links}
          kinshipLabel={visible.get(selected!)?.label}
          onSelect={(key) => setSelected(graph.canonical(key) ?? null)}
          onClose={() => setSelected(null)}
        />
      ) : null}
    </div>
  );
}
