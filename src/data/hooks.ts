// Live Firestore subscriptions as React hooks.
import {
  collection,
  collectionGroup,
  doc,
  onSnapshot,
  query,
  where,
  type DocumentData,
  type Query,
  type DocumentReference,
} from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
import { firestore } from '../firebase';
import type { Invite, Member, Person, PersonLink, Relationship, Tree } from '../lib/types';

import type { Live } from './backend';
import { inviteFromDoc } from './firestoreBackend';

/** Subscribe to several queries at once and concatenate their results. */
function useQueries<T>(makeQueries: () => Query<DocumentData>[], deps: unknown[]): Live<T[]> {
  const [state, setState] = useState<Live<T[]>>({ data: [], loading: true, error: null });
  useEffect(() => {
    const queries = makeQueries();
    if (queries.length === 0) {
      setState({ data: [], loading: false, error: null });
      return;
    }
    const results: (T[] | undefined)[] = queries.map(() => undefined);
    const unsubs = queries.map((q, i) =>
      onSnapshot(
        q,
        (snap) => {
          results[i] = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as T);
          const loading = results.some((r) => r === undefined);
          setState({ data: results.flatMap((r) => r ?? []), loading, error: null });
        },
        (error) => setState((s) => ({ ...s, loading: false, error })),
      ),
    );
    return () => unsubs.forEach((u) => u());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return state;
}

function useDocs<T>(makeRefs: () => DocumentReference<DocumentData>[], deps: unknown[]): Live<T[]> {
  const [state, setState] = useState<Live<T[]>>({ data: [], loading: true, error: null });
  useEffect(() => {
    const refs = makeRefs();
    if (refs.length === 0) {
      setState({ data: [], loading: false, error: null });
      return;
    }
    const results: (T | null | undefined)[] = refs.map(() => undefined);
    const unsubs = refs.map((r, i) =>
      onSnapshot(
        r,
        (snap) => {
          results[i] = snap.exists() ? ({ id: snap.id, ...snap.data() } as T) : null;
          setState({
            data: results.filter((x): x is T => !!x),
            loading: results.some((x) => x === undefined),
            error: null,
          });
        },
        (error) => setState((s) => ({ ...s, loading: false, error })),
      ),
    );
    return () => unsubs.forEach((u) => u());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return state;
}

const db = () => firestore();

/** Trees you belong to, with your role in each. */
export function useMemberships(uid: string | undefined): Live<Member[]> {
  return useQueries<Member>(
    () => (uid ? [query(collectionGroup(db(), 'members'), where('uid', '==', uid))] : []),
    [uid],
  );
}

export function useTrees(treeIds: string[]): Live<Tree[]> {
  const key = [...treeIds].sort().join(',');
  return useDocs<Tree>(() => treeIds.map((id) => doc(db(), 'trees', id)), [key]);
}

export function usePeople(treeIds: string[]): Live<Person[]> {
  const key = [...treeIds].sort().join(',');
  return useQueries<Person>(() => treeIds.map((id) => collection(db(), 'trees', id, 'people')), [key]);
}

export function useRelationships(treeIds: string[]): Live<Relationship[]> {
  const key = [...treeIds].sort().join(',');
  return useQueries<Relationship>(
    () => treeIds.map((id) => collection(db(), 'trees', id, 'relationships')),
    [key],
  );
}

export function useMembers(treeId: string | undefined): Live<Member[]> {
  return useQueries<Member>(() => (treeId ? [collection(db(), 'trees', treeId, 'members')] : []), [treeId]);
}

export function useInvites(treeId: string | undefined, isOwner: boolean): Live<Invite[]> {
  const live = useQueries<Record<string, unknown> & { id: string }>(
    () => (treeId && isOwner ? [query(collection(db(), 'invites'), where('treeId', '==', treeId))] : []),
    [treeId, isOwner],
  );
  const data = useMemo(() => live.data.map((d) => inviteFromDoc(d.id, d)), [live.data]);
  return { ...live, data };
}

/** Same-person links that touch any of these trees (deduplicated). */
export function useLinks(treeIds: string[]): Live<PersonLink[]> {
  const key = [...treeIds].sort().join(',');
  const live = useQueries<PersonLink>(
    () =>
      treeIds.flatMap((id) => [
        query(collection(db(), 'personLinks'), where('fromTreeId', '==', id)),
        query(collection(db(), 'personLinks'), where('toTreeId', '==', id)),
      ]),
    [key],
  );
  const data = useMemo(() => {
    const seen = new Map<string, PersonLink>();
    live.data.forEach((l) => seen.set(l.id, l));
    return [...seen.values()];
  }, [live.data]);
  return { ...live, data };
}
