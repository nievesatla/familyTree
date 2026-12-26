// The real backend: every Firestore and Storage write lives here, so it is
// easy to compare against firestore.rules and storage.rules.
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { deleteObject, getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { firebaseStorage, firestore } from '../firebase';
import { resizeImage } from '../lib/image';
import type { Invite, UserProfile } from '../lib/types';
import { cleanPerson, fullName, INVITE_DAYS, relationshipId, splitName, type Backend } from './backend';

const db = () => firestore();
const memberRef = (treeId: string, uid: string) => doc(db(), 'trees', treeId, 'members', uid);
const personRef = (treeId: string, personId: string) => doc(db(), 'trees', treeId, 'people', personId);

export const firestoreBackend: Backend = {
  /**
   * First sign-in: make the user's profile, a home tree, and a person record
   * for them ("you") in it. Later sign-ins just read the profile.
   */
  async ensureUserProfile(user) {
    const userRef = doc(db(), 'users', user.uid);
    const existing = await getDoc(userRef);
    if (existing.exists()) return existing.data() as UserProfile;

    const tree = doc(collection(db(), 'trees'));
    const self = doc(collection(db(), 'trees', tree.id, 'people'));
    const name = splitName(user.displayName);
    const displayName = user.displayName ?? 'Me';

    const first = writeBatch(db());
    first.set(tree, {
      name: `${name.lastName || name.firstName} family`,
      ownerId: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    first.set(memberRef(tree.id, user.uid), {
      uid: user.uid,
      treeId: tree.id,
      role: 'owner',
      displayName,
      joinedAt: serverTimestamp(),
      inviteId: null,
    });
    // Security rules check membership against data from before a batch, so
    // the person record goes in a second commit, after the membership exists.
    await first.commit();

    const second = writeBatch(db());
    second.set(self, {
      treeId: tree.id,
      ...cleanPerson({ ...name, livedIn: '', isLiving: true }),
      photoUrl: user.photoURL ?? null,
      photoPath: null,
      linkedUid: user.uid,
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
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
  },

  async renameTree(treeId, name) {
    await updateDoc(doc(db(), 'trees', treeId), { name: name.trim() || 'Family tree', updatedAt: serverTimestamp() });
  },

  async addPerson(treeId, input, uid) {
    const ref = doc(collection(db(), 'trees', treeId, 'people'));
    const batch = writeBatch(db());
    batch.set(ref, {
      treeId,
      ...cleanPerson(input),
      photoUrl: null,
      photoPath: null,
      linkedUid: null,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return ref.id;
  },

  async updatePerson(treeId, personId, input) {
    await updateDoc(personRef(treeId, personId), { ...cleanPerson(input), updatedAt: serverTimestamp() });
  },

  async claimPerson(treeId, personId, uid) {
    await updateDoc(personRef(treeId, personId), { linkedUid: uid, updatedAt: serverTimestamp() });
  },

  async deletePerson(person) {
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
  },

  async uploadPhoto(treeId, personId, file) {
    const blob = await resizeImage(file);
    const path = `trees/${treeId}/people/${personId}/photo.jpg`;
    const storageRef = ref(firebaseStorage(), path);
    await uploadBytes(storageRef, blob, { contentType: 'image/jpeg' });
    const url = await getDownloadURL(storageRef);
    await updateDoc(personRef(treeId, personId), { photoUrl: url, photoPath: path, updatedAt: serverTimestamp() });
  },

  async removePhoto(person) {
    if (person.photoPath) await deleteObject(ref(firebaseStorage(), person.photoPath)).catch(() => undefined);
    await updateDoc(personRef(person.treeId, person.id), { photoUrl: null, photoPath: null, updatedAt: serverTimestamp() });
  },

  async addRelationship(treeId, type, fromId, toId, uid) {
    if (fromId === toId) throw new Error('A person cannot be related to themselves.');
    const [a, b] = type === 'partner' ? [fromId, toId].sort() : [fromId, toId];
    const batch = writeBatch(db());
    batch.set(doc(db(), 'trees', treeId, 'relationships', relationshipId(type, a, b)), {
      treeId,
      type,
      fromId: a,
      toId: b,
      createdBy: uid,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  },

  async removeRelationship(treeId, relId) {
    await deleteDoc(doc(db(), 'trees', treeId, 'relationships', relId));
  },

  async createInvite(tree, role, uid) {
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
  },

  async getInvite(inviteId) {
    const snap = await getDoc(doc(db(), 'invites', inviteId));
    return snap.exists() ? inviteFromDoc(snap.id, snap.data()) : null;
  },

  async revokeInvite(inviteId) {
    await deleteDoc(doc(db(), 'invites', inviteId));
  },

  async acceptInvite(invite, user) {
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
  },

  async setMemberRole(treeId, uid, role) {
    await updateDoc(memberRef(treeId, uid), { role });
  },

  async removeMember(treeId, uid) {
    await deleteDoc(memberRef(treeId, uid));
  },

  /** Ask the other tree's editors to confirm two records are the same person. */
  async requestLink(from, to, uid) {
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
  },

  async respondToLink(link, accept, uid) {
    await updateDoc(doc(db(), 'personLinks', link.id), {
      status: accept ? 'accepted' : 'declined',
      respondedBy: uid,
    });
  },

  async removeLink(linkId) {
    await deleteDoc(doc(db(), 'personLinks', linkId));
  },
};

export function inviteFromDoc(id: string, data: Record<string, unknown>): Invite {
  const expiresAt = data.expiresAt as Timestamp | undefined;
  return { ...(data as Omit<Invite, 'id' | 'expiresAtMs'>), id, expiresAtMs: expiresAt ? expiresAt.toMillis() : 0 };
}
