import { useMemo } from 'react';
import { useAuth } from '../auth/AuthContext';
import type { Role } from '../lib/types';
import { useLinks, useMemberships, usePeople, useRelationships, useTrees } from './hooks';

/** Everything in the trees you belong to: the input for the family views. */
export function useFamilyData() {
  const { user } = useAuth();
  const memberships = useMemberships(user?.uid);
  const treeIds = useMemo(() => memberships.data.map((m) => m.treeId), [memberships.data]);
  const trees = useTrees(treeIds);
  const people = usePeople(treeIds);
  const relationships = useRelationships(treeIds);
  const links = useLinks(treeIds);

  const roles = useMemo(() => new Map<string, Role>(memberships.data.map((m) => [m.treeId, m.role])), [memberships.data]);
  const loading = memberships.loading || trees.loading || people.loading || relationships.loading;
  const error = memberships.error ?? trees.error ?? people.error ?? relationships.error ?? links.error;

  return {
    treeIds,
    roles,
    trees: trees.data,
    people: people.data,
    relationships: relationships.data,
    links: links.data,
    loading,
    error,
    canEdit: (treeId: string) => ['owner', 'editor'].includes(roles.get(treeId) ?? ''),
  };
}
