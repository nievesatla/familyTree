// Every Firestore and Storage write the app makes lives here, so it is easy
// to compare against firestore.rules and storage.rules.
import type { User } from 'firebase/auth';
import {
  Timestamp,
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { deleteObject, getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { firebaseStorage, firestore } from '../firebase';
import { searchTokens } from '../lib/search';
import type {
  Invite,
  Person,
  PersonInput,
  PersonLink,
  RelationshipType,
  Role,
  Tree,
  UserProfile,
} from '../lib/types';

const INVITE_DAYS = 14;

const db = () => firestore();
const treeRef = (treeId: string) => doc(db(), 'trees', treeId);
const memberRef = (treeId: string, uid: string) => doc(db(), 'trees', treeId, 'members', uid);
const personRef = (treeId: string, personId: string) => doc(db(), 'trees', treeId, 'people', personId);

/** Split a Google/Apple display name into first and last. */
export function splitName(displayName: string | null | undefined): { firstName: string; lastName: string } {
  const parts = (displayName ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: 'Me', lastName: '' };
  if (parts.length === 1) return { firstName: parts[0], lastName: '' };
  return { firstName: parts.slice(0, -1).join(' '), lastName: parts[parts.length - 1] };
}

function personFields(input: PersonInput, treeDiscoverable: boolean) {
  return {
    firstName: input.firstName.trim(),
    lastName: input.lastName.trim(),
    livedIn: input.livedIn.trim(),
    isLiving: input.isLiving,
    // Living people are never searchable by strangers.
    discoverable: treeDiscoverable && !input.isLiving,
    searchTokens: searchTokens(input.firstName, input.lastName),
    updatedAt: serverTimestamp(),
  };
}

/**
 * First sign-in: make the user's profile, a home tree, and a person record
 * for them ("you") in it. Later sign-ins just read the profile.
 */
export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const userRef = doc(db(), 'users', user.uid);
  const existing = await getDoc(userRef);
  if (existing.exists()) return existing.data() as UserProfile;

  const batch = writeBatch(db());
  const tree = doc(collection(db(), 'trees'));
  const self = doc(collection(db(), 'trees', tree.id, 'people'));
  const name = splitName(user.displayName);
  const displayName = user.displayName ?? 'Me';

  batch.set(tree, {
    name: `${name.lastName || name.firstName} family`,
    ownerId: user.uid,
    discoverable: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(memberRef(tree.id, user.uid), {
    uid: user.uid,
    treeId: tree.id,
    role: 'owner',
    displayName,
    joinedAt: serverTimestamp(),
    inviteId: null,
  });
  // Security rules check membership against data from before a batch, so
  // the person record goes in a second commit, after the membership exists.
  await batch.commit();
  const second = writeBatch(db());
  second.set(self, {
    treeId: tree.id,
    ...personFields({ ...name, livedIn: '', isLiving: true }, false),
    photoUrl: user.photoURL ?? null,
    photoPath: null,
    linkedUid: user.uid,
    createdBy: user.uid,
    createdAt: serverTimestamp(),
  });
  const profile: UserProfile = {
    uid: user.uid,
    displayName,
    photoURL: user.photoURL ?? null,
    homeTreeId: tree.id,
    selfPersonId: self.id,
  };
  second.set(userRef, { ...profile, createdAt: serverTimestamp() });
  await second.commit();
  return profile;
}

export async function createTree(user: User, name: string): Promise<string> {
  const batch = writeBatch(db());
  const tree = doc(collection(db(), 'trees'));
  batch.set(tree, {
    name: name.trim() || 'New tree',
    ownerId: user.uid,
    discoverable: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(memberRef(tree.id, user.uid), {
    uid: user.uid,
    treeId: tree.id,
    role: 'owner',
    displayName: user.displayName ?? 'Owner',
    joinedAt: serverTimestamp(),
    inviteId: null,
  });
  await batch.commit();
  return tree.id;
}

/** Rename a tree or change whether its deceased people can be found by search. */
export async function updateTree(tree: Tree, changes: { name?: string; discoverable?: boolean }, people: Person[]) {
  const batch = writeBatch(db());
  batch.update(treeRef(tree.id), { ...changes, updatedAt: serverTimestamp() });
  if (changes.discoverable !== undefined && changes.discoverable !== tree.discoverable) {
    for (const p of people) {
      const discoverable = changes.discoverable && !p.isLiving;
      if (p.discoverable !== discoverable) batch.update(personRef(tree.id, p.id), { discoverable });
    }
  }
  // Note: a batch holds up to 500 writes; fine for a first draft.
  await batch.commit();
}

export async function addPerson(treeId: string, input: PersonInput, uid: string, treeDiscoverable: boolean): Promise<string> {
  const ref = doc(collection(db(), 'trees', treeId, 'people'));
  const batch = writeBatch(db());
  batch.set(ref, {
    treeId,
    ...personFields(input, treeDiscoverable),
    photoUrl: null,
    photoPath: null,
    linkedUid: null,
    createdBy: uid,
    createdAt: serverTimestamp(),
  });
  await batch.commit();
  return ref.id;
}

export async function updatePerson(treeId: string, personId: string, input: PersonInput, treeDiscoverable: boolean) {
  await updateDoc(personRef(treeId, personId), personFields(input, treeDiscoverable));
}

/** "This is me": link a person record to the signed-in user. */
export async function claimPerson(treeId: string, personId: string, uid: string) {
  await updateDoc(personRef(treeId, personId), { linkedUid: uid, updatedAt: serverTimestamp() });
}

export async function deletePerson(person: Person) {
  const rels = collection(db(), 'trees', person.treeId, 'relationships');
  const [asFrom, asTo] = await Promise.all([
    getDocs(query(rels, where('fromId', '==', person.id))),
    getDocs(query(rels, where('toId', '==', person.id))),
  ]);
  const batch = writeBatch(db());
  [...asFrom.docs, ...asTo.docs].forEach((d) => batch.delete(d.ref));
  batch.delete(personRef(person.treeId, person.id));
  await batch.commit();
  if (person.photoPath) {
    await deleteObject(ref(firebaseStorage(), person.photoPath)).catch(() => undefined);
  }
}

/** Shrink a picture in the browser before upload (max 512px, JPEG). */
async function resizeImage(file: File, max = 512): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not read that image'))), 'image/jpeg', 0.85),
  );
}

export async function uploadPhoto(treeId: string, personId: string, file: File) {
  const blob = await resizeImage(file);
  const path = `trees/${treeId}/people/${personId}/photo.jpg`;
  const storageRef = ref(firebaseStorage(), path);
  await uploadBytes(storageRef, blob, { contentType: 'image/jpeg' });
  const url = await getDownloadURL(storageRef);
  await updateDoc(personRef(treeId, personId), { photoUrl: url, photoPath: path, updatedAt: serverTimestamp() });
}

export async function removePhoto(person: Person) {
  if (person.photoPath) await deleteObject(ref(firebaseStorage(), person.photoPath)).catch(() => undefined);
  await updateDoc(personRef(person.treeId, person.id), { photoUrl: null, photoPath: null, updatedAt: serverTimestamp() });
}

/** Ids are deterministic so the same relationship can't be added twice. */
export function relationshipId(type: RelationshipType, fromId: string, toId: string) {
  if (type === 'partner') {
    const [a, b] = [fromId, toId].sort();
    return `partner_${a}_${b}`;
  }
  return `parent_${fromId}_${toId}`;
}

export async function addRelationship(treeId: string, type: RelationshipType, fromId: string, toId: string, uid: string) {
  if (fromId === toId) throw new Error('A person cannot be related to themselves.');
  const [a, b] = type === 'partner' ? [fromId, toId].sort() : [fromId, toId];
  const id = relationshipId(type, a, b);
  const batch = writeBatch(db());
  batch.set(doc(db(), 'trees', treeId, 'relationships', id), {
    treeId,
    type,
    fromId: a,
    toId: b,
    createdBy: uid,
    createdAt: serverTimestamp(),
  });
  await batch.commit();
}

export async function removeRelationship(treeId: string, relId: string) {
  await deleteDoc(doc(db(), 'trees', treeId, 'relationships', relId));
}

// ---- Contributors ---------------------------------------------------------

export async function createInvite(tree: Tree, role: Exclude<Role, 'owner'>, uid: string): Promise<string> {
  const ref = doc(collection(db(), 'invites')); // the random id is the secret
  const batch = writeBatch(db());
  batch.set(ref, {
    treeId: tree.id,
    treeName: tree.name,
    role,
    createdBy: uid,
    createdAt: serverTimestamp(),
    expiresAt: Timestamp.fromMillis(Date.now() + INVITE_DAYS * 24 * 3600 * 1000),
  });
  await batch.commit();
  return ref.id;
}

export async function getInvite(inviteId: string): Promise<Invite | null> {
  const snap = await getDoc(doc(db(), 'invites', inviteId));
  return snap.exists() ? ({ id: snap.id, ...snap.data() } as Invite) : null;
}

export async function revokeInvite(inviteId: string) {
  await deleteDoc(doc(db(), 'invites', inviteId));
}

export async function acceptInvite(invite: Invite, user: User) {
  const batch = writeBatch(db());
  batch.set(memberRef(invite.treeId, user.uid), {
    uid: user.uid,
    treeId: invite.treeId,
    role: invite.role,
    displayName: user.displayName ?? 'Family member',
    joinedAt: serverTimestamp(),
    inviteId: invite.id,
  });
  await batch.commit();
}

export async function setMemberRole(treeId: string, uid: string, role: Exclude<Role, 'owner'>) {
  await updateDoc(memberRef(treeId, uid), { role });
}

export async function removeMember(treeId: string, uid: string) {
  await deleteDoc(memberRef(treeId, uid));
}

// ---- Look up and link -------------------------------------------------------

/** People in other users' trees that their owners made findable (deceased only). */
export async function searchDirectory(token: string): Promise<Person[]> {
  const q = query(
    collectionGroup(db(), 'people'),
    where('discoverable', '==', true),
    where('searchTokens', 'array-contains', token),
    limit(25),
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Person);
}

const fullName = (p: Person) => `${p.firstName} ${p.lastName}`.trim();

/** Ask the other tree's editors to confirm two records are the same person. */
export async function requestLink(from: Person, to: Person, uid: string) {
  const ref = doc(collection(db(), 'personLinks'));
  const batch = writeBatch(db());
  batch.set(ref, {
    fromTreeId: from.treeId,
    fromPersonId: from.id,
    fromName: fullName(from),
    toTreeId: to.treeId,
    toPersonId: to.id,
    toName: fullName(to),
    status: 'pending',
    requestedBy: uid,
    respondedBy: null,
    createdAt: serverTimestamp(),
  });
  await batch.commit();
}

export async function respondToLink(link: PersonLink, accept: boolean, uid: string) {
  await updateDoc(doc(db(), 'personLinks', link.id), {
    status: accept ? 'accepted' : 'declined',
    respondedBy: uid,
  });
}

export async function removeLink(linkId: string) {
  await deleteDoc(doc(db(), 'personLinks', linkId));
}
