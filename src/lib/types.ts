// Shared shapes for Firestore documents. Timestamps are kept loose (unknown)
// so this file has no Firebase import and the pure logic stays testable.

export type Role = 'owner' | 'editor' | 'viewer';

export interface UserProfile {
  uid: string;
  displayName: string;
  photoURL: string | null;
  homeTreeId: string;
  selfPersonId: string;
  createdAt?: unknown;
}

export interface Tree {
  id: string;
  name: string;
  ownerId: string;
  /** When true, deceased people in this tree show up in other users' searches. */
  discoverable: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Member {
  uid: string;
  treeId: string;
  role: Role;
  displayName: string;
  joinedAt?: unknown;
  inviteId?: string | null;
}

export interface Person {
  id: string;
  treeId: string;
  firstName: string;
  lastName: string;
  /** Free text, "generally where they lived", e.g. "Ponce, Puerto Rico". */
  livedIn: string;
  isLiving: boolean;
  photoUrl: string | null;
  photoPath: string | null;
  /** Set when this person is a signed-in user ("this is me"). */
  linkedUid: string | null;
  discoverable: boolean;
  searchTokens: string[];
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type PersonInput = Pick<
  Person,
  'firstName' | 'lastName' | 'livedIn' | 'isLiving'
>;

/** parent: fromId is a parent of toId. partner: undirected (ids stored sorted). */
export type RelationshipType = 'parent' | 'partner';

export interface Relationship {
  id: string;
  treeId: string;
  type: RelationshipType;
  fromId: string;
  toId: string;
  createdBy: string;
  createdAt?: unknown;
}

export interface Invite {
  id: string;
  treeId: string;
  treeName: string;
  role: Exclude<Role, 'owner'>;
  createdBy: string;
  createdAt?: unknown;
  /** Firestore Timestamp. */
  expiresAt: { toMillis(): number };
}

export type LinkStatus = 'pending' | 'accepted' | 'declined';

/** Says that two person records in different trees are the same human. */
export interface PersonLink {
  id: string;
  fromTreeId: string;
  fromPersonId: string;
  fromName: string;
  toTreeId: string;
  toPersonId: string;
  toName: string;
  status: LinkStatus;
  requestedBy: string;
  respondedBy: string | null;
  createdAt?: unknown;
}

/** A person key unique across trees. */
export const personKey = (treeId: string, personId: string) =>
  `${treeId}/${personId}`;
