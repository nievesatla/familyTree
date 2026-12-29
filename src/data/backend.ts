import type {
  AppUser,
  Invite,
  Member,
  Person,
  PersonInput,
  PersonLink,
  Relationship,
  RelationshipType,
  Role,
  Tree,
  UserProfile,
} from '../lib/types';
import { tidy } from '../lib/validation';

/**
 * Everything the screens can change. Two implementations: Firestore
 * (firestoreBackend.ts) and the test-mode browser store (localBackend.ts).
 */
export interface Backend {
  ensureUserProfile(user: AppUser): Promise<UserProfile>;
  renameTree(treeId: string, name: string): Promise<void>;
  addPerson(treeId: string, input: PersonInput, uid: string): Promise<string>;
  updatePerson(treeId: string, personId: string, input: PersonInput): Promise<void>;
  claimPerson(treeId: string, personId: string, uid: string): Promise<void>;
  deletePerson(person: Person): Promise<void>;
  uploadPhoto(treeId: string, personId: string, file: File): Promise<void>;
  removePhoto(person: Person): Promise<void>;
  addRelationship(treeId: string, type: RelationshipType, fromId: string, toId: string, uid: string): Promise<void>;
  removeRelationship(treeId: string, relId: string): Promise<void>;
  createInvite(tree: Tree, role: Exclude<Role, 'owner'>, uid: string): Promise<string>;
  getInvite(inviteId: string): Promise<Invite | null>;
  revokeInvite(inviteId: string): Promise<void>;
  acceptInvite(invite: Invite, user: AppUser): Promise<void>;
  setMemberRole(treeId: string, uid: string, role: Exclude<Role, 'owner'>): Promise<void>;
  removeMember(treeId: string, uid: string): Promise<void>;
  requestLink(from: Person, to: Person, uid: string): Promise<void>;
  respondToLink(link: PersonLink, accept: boolean, uid: string): Promise<void>;
  removeLink(linkId: string): Promise<void>;
}

export interface Live<T> {
  data: T;
  loading: boolean;
  error: Error | null;
}

/** Everything in the trees a user belongs to. */
export interface FamilySnapshot {
  memberships: Member[];
  trees: Tree[];
  people: Person[];
  relationships: Relationship[];
  links: PersonLink[];
}

export const INVITE_DAYS = 14;

/** Ids are deterministic so the same relationship can't be added twice. */
export function relationshipId(type: RelationshipType, fromId: string, toId: string) {
  if (type === 'partner') {
    const [a, b] = [fromId, toId].sort();
    return `partner_${a}_${b}`;
  }
  return `parent_${fromId}_${toId}`;
}

/** Split a Google/Apple display name into first and last. */
export function splitName(displayName: string | null | undefined): { firstName: string; lastName: string } {
  const parts = (displayName ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: 'Me', lastName: '' };
  if (parts.length === 1) return { firstName: parts[0], lastName: '' };
  return { firstName: parts.slice(0, -1).join(' '), lastName: parts[parts.length - 1] };
}

export const fullName = (p: Pick<Person, 'firstName' | 'lastName'>) => `${p.firstName} ${p.lastName}`.trim();

export function cleanPerson(input: PersonInput) {
  return {
    firstName: tidy(input.firstName),
    lastName: tidy(input.lastName),
    livedIn: tidy(input.livedIn),
    isLiving: input.isLiving,
  };
}
