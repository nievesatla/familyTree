import { useCallback, useMemo, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { PersonPanel } from '../components/PersonPanel';
import { TreeCanvas } from '../components/TreeCanvas';
import { useViewport } from '../components/useViewport';
import { useFamilyData } from '../data/useFamilyData';
import { buildGraph } from '../lib/graph';
import { computeVisibility, isMarriedIn } from '../lib/kinship';
import { layoutFamily } from '../lib/layout';
import { personKey } from '../lib/types';

/**
 * "My family": everyone across the trees you belong to, merged where people
 * are linked, then cut down to what the visibility rules let you see from
 * where you stand in the family. This is the only view of people, so the
 * same rules decide what you see and what you can edit.
 */
export function FamilyView() {
  const { user, profile } = useAuth();
  const data = useFamilyData();
  const [selected, setSelected] = useState<string | null>(null);
  const viewport = useViewport();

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
    const marriedIn = new Set([...visible.values()].filter((v) => isMarriedIn(v.kind)).map((v) => v.id));
    return layoutFamily(graph, gens, dimmed, marriedIn);
  }, [graph, visible]);

  const isVisible = useCallback(
    (key: string) => {
      const id = graph.canonical(key);
      const v = id ? visible.get(id) : undefined;
      return !!v && v.kind !== 'connector';
    },
    [graph, visible],
  );

  if (data.loading) return <p className="pad">Loading your family…</p>;
  if (data.error) return <p className="pad error">{data.error.message}</p>;
  if (!selfId) {
    return (
      <p className="pad">
        None of your trees has a person marked as you yet. Ask whoever invited you to add you, or open the invite again and
        pick yourself.
      </p>
    );
  }

  const info = selected ? visible.get(selected) : undefined;
  const person = selected ? graph.nodes.get(selected)?.primary : undefined;
  const limited = info?.kind === 'connector';
  // People in your trees who aren't already part of this person's family,
  // offered by name only, so two trees can be joined.
  const linkCandidates = person
    ? data.people.filter((p) => p.treeId !== person.treeId && graph.canonical(personKey(p.treeId, p.id)) !== selected)
    : [];

  const shownCount = visible.size - [...visible.values()].filter((v) => v.kind === 'connector').length;
  const panelOpen = !!(person && info && user);

  return (
    <div className={`workspace layout-${viewport}${panelOpen ? ' with-panel' : ''}`}>
      <div className="toolbar">
        {viewport === 'phone' ? (
          <span>You can see {shownCount} people. Drag to move, pinch to zoom, tap someone to open them.</span>
        ) : (
          <span>
            You can see {shownCount} people: blood relatives up to third cousins within three generations, and in-laws
            up to second cousins in your generation plus your partner's parents and grandparents. Drag to move around,
            pinch or scroll to zoom, double tap to zoom in.
          </span>
        )}
      </div>
      <TreeCanvas graph={graph} layout={layout} visible={visible} selectedId={selected} focusId={selfId} onSelect={setSelected} />
      {person && info && user ? (
        <PersonPanel
          key={selected}
          mode={viewport === 'phone' ? 'sheet' : 'side'}
          person={person}
          limited={limited}
          canEdit={!limited && data.hasEditorRole(person.treeId)}
          uid={user.uid}
          treePeople={data.people.filter((p) => p.treeId === person.treeId)}
          treeRelationships={data.relationships.filter((r) => r.treeId === person.treeId)}
          isVisible={isVisible}
          linkCandidates={linkCandidates}
          trees={data.trees}
          links={data.links}
          kinshipLabel={info.label}
          marriedIn={isMarriedIn(info.kind)}
          onSelect={(key) => setSelected(graph.canonical(key) ?? null)}
          onClose={() => setSelected(null)}
        />
      ) : null}
    </div>
  );
}
