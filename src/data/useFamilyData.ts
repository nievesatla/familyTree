import { useMemo } from 'react';
import { useAuth } from '../auth/AuthContext';
import { isTestMode } from '../firebase';
import type { Invite, Member, Role } from '../lib/types';
import type { Backend, FamilySnapshot, Live } from './backend';
import { firestoreBackend } from './firestoreBackend';
import * as fs from './hooks';
import { localBackend, useLocalFamily, useLocalInvites, useLocalMembers } from './localBackend';

/** Writes go to Firestore, or to the browser in test mode. */
export const api: Backend = isTestMode ? localBackend : firestoreBackend;

// isTestMode is fixed at build time, so each hook below always calls the same
// inner hooks and React's rules of hooks hold.

function useFirestoreFamily(uid: string | undefined): FamilySnapshot & { loading: boolean; error: Error | null } {
  const memberships = fs.useMemberships(uid);
  const treeIds = useMemo(() => memberships.data.map((m) => m.treeId), [memberships.data]);
  const trees = fs.useTrees(treeIds);
  const people = fs.usePeople(treeIds);
  const relationships = fs.useRelationships(treeIds);
  const links = fs.useLinks(treeIds);
  return {
    memberships: memberships.data,
    trees: trees.data,
    people: people.data,
    relationships: relationships.data,
    links: links.data,
    loading: memberships.loading || trees.loading || people.loading || relationships.loading,
    error: memberships.error ?? trees.error ?? people.error ?? relationships.error ?? links.error,
  };
}

function useTestFamily(uid: string | undefined) {
  return { ...useLocalFamily(uid), loading: false, error: null };
}

/** Everything in the trees you belong to: the input for the family view. */
export function useFamilyData() {
  const { user } = useAuth();
  const snap = isTestMode ? useTestFamily(user?.uid) : useFirestoreFamily(user?.uid);
  const roles = useMemo(() => new Map<string, Role>(snap.memberships.map((m) => [m.treeId, m.role])), [snap.memberships]);
  return {
    ...snap,
    treeIds: snap.memberships.map((m) => m.treeId),
    roles,
    hasEditorRole: (treeId: string) => ['owner', 'editor'].includes(roles.get(treeId) ?? ''),
  };
}

export function useMembers(treeId: string | undefined): Live<Member[]> {
  if (isTestMode) return { data: useLocalMembers(treeId), loading: false, error: null };
  return fs.useMembers(treeId);
}

export function useInvites(treeId: string | undefined, isOwner: boolean): Live<Invite[]> {
  if (isTestMode) return { data: useLocalInvites(isOwner ? treeId : undefined), loading: false, error: null };
  return fs.useInvites(treeId, isOwner);
}
