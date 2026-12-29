// Test mode: the same operations as Firestore, kept in this browser's local
// storage. No sign-in, no Firebase project. Comes with a sample family and a
// few demo users you can switch between to see each person's view.
import { useMemo, useSyncExternalStore } from 'react';
import { blobToDataUrl, resizeImage } from '../lib/image';
import type { AppUser, Invite, Member, Person, PersonLink, Relationship, Tree, UserProfile } from '../lib/types';
import { cleanPerson, fullName, INVITE_DAYS, relationshipId, splitName, type Backend, type FamilySnapshot } from './backend';

const STORAGE_KEY = 'familytree:test-mode:v2';

interface Db {
  currentUid: string;
  users: Record<string, UserProfile>;
  trees: Record<string, Tree>;
  members: Record<string, Member>; // key treeId/uid
  people: Record<string, Person>; // key treeId/personId
  relationships: Record<string, Relationship>; // key treeId/relId
  invites: Record<string, Invite>;
  links: Record<string, PersonLink>;
}

let db: Db = load();
const listeners = new Set<() => void>();

function load(): Db {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
    if (raw) return JSON.parse(raw) as Db;
  } catch {
    // fall through to the sample family
  }
  return sampleFamily();
}

function commit(change: (draft: Db) => void) {
  const next: Db = structuredClone(db);
  change(next);
  db = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    // Storage full (large photos). Keep working in memory.
  }
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const getDb = () => db;

const newId = () => Math.random().toString(36).slice(2, 12);
function k(a: string, b: string) {
  return `${a}/${b}`;
}

function roleOf(d: Db, treeId: string, uid: string) {
  return d.members[k(treeId, uid)]?.role;
}
function requireEditor(d: Db, treeId: string) {
  const role = roleOf(d, treeId, d.currentUid);
  if (role !== 'owner' && role !== 'editor') throw new Error('You need to be an editor of this tree to change it.');
}

// ---- Demo users -------------------------------------------------------------

export function useTestUsers() {
  const d = useSyncExternalStore(subscribe, getDb);
  return { currentUid: d.currentUid, users: Object.values(d.users) };
}

export function switchTestUser(uid: string) {
  commit((d) => {
    d.currentUid = uid;
  });
}

export function resetTestData() {
  db = sampleFamily();
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // no storage (tests)
  }
  listeners.forEach((l) => l());
}

export function currentTestUser(d: Db = db): AppUser | null {
  const profile = d.users[d.currentUid];
  return profile ? { uid: profile.uid, displayName: profile.displayName, photoURL: profile.photoURL } : null;
}

export function useCurrentTestUser() {
  const d = useSyncExternalStore(subscribe, getDb);
  return useMemo(() => ({ user: currentTestUser(d), profile: d.users[d.currentUid] ?? null }), [d]);
}

// ---- Reads ------------------------------------------------------------------

export function useLocalFamily(uid: string | undefined): FamilySnapshot {
  const d = useSyncExternalStore(subscribe, getDb);
  return useMemo(() => {
    const memberships = Object.values(d.members).filter((m) => m.uid === uid);
    const ids = new Set(memberships.map((m) => m.treeId));
    return {
      memberships,
      trees: Object.values(d.trees).filter((t) => ids.has(t.id)),
      people: Object.values(d.people).filter((p) => ids.has(p.treeId)),
      relationships: Object.values(d.relationships).filter((r) => ids.has(r.treeId)),
      links: Object.values(d.links).filter((l) => ids.has(l.fromTreeId) || ids.has(l.toTreeId)),
    };
  }, [d, uid]);
}

export function useLocalMembers(treeId: string | undefined): Member[] {
  const d = useSyncExternalStore(subscribe, getDb);
  return useMemo(() => Object.values(d.members).filter((m) => m.treeId === treeId), [d, treeId]);
}

export function useLocalInvites(treeId: string | undefined): Invite[] {
  const d = useSyncExternalStore(subscribe, getDb);
  return useMemo(() => Object.values(d.invites).filter((i) => i.treeId === treeId), [d, treeId]);
}

// ---- Writes -----------------------------------------------------------------

export const localBackend: Backend = {
  async ensureUserProfile(user) {
    if (db.users[user.uid]) return db.users[user.uid];
    const treeId = newId();
    const personId = newId();
    const name = splitName(user.displayName);
    const profile: UserProfile = {
      uid: user.uid,
      displayName: user.displayName ?? 'Me',
      photoURL: user.photoURL,
      homeTreeId: treeId,
      selfPersonId: personId,
    };
    commit((d) => {
      d.trees[treeId] = { id: treeId, name: `${name.lastName || name.firstName} family`, ownerId: user.uid };
      d.members[k(treeId, user.uid)] = { uid: user.uid, treeId, role: 'owner', displayName: profile.displayName };
      d.people[k(treeId, personId)] = person(treeId, personId, name.firstName, name.lastName, '', true, user.uid);
      d.users[user.uid] = profile;
    });
    return profile;
  },

  async renameTree(treeId, name) {
    commit((d) => {
      if (roleOf(d, treeId, d.currentUid) !== 'owner') throw new Error('Only the owner can rename a tree.');
      d.trees[treeId].name = name.trim() || 'Family tree';
    });
  },

  async addPerson(treeId, input, uid) {
    const id = newId();
    commit((d) => {
      requireEditor(d, treeId);
      d.people[k(treeId, id)] = { ...person(treeId, id, '', '', '', true, null), ...cleanPerson(input), createdBy: uid };
    });
    return id;
  },

  async updatePerson(treeId, personId, input) {
    commit((d) => {
      requireEditor(d, treeId);
      Object.assign(d.people[k(treeId, personId)], cleanPerson(input));
    });
  },

  async claimPerson(treeId, personId, uid) {
    commit((d) => {
      const p = d.people[k(treeId, personId)];
      if (p.linkedUid) throw new Error('That record is already someone else.');
      p.linkedUid = uid;
    });
  },

  async deletePerson(p) {
    commit((d) => {
      requireEditor(d, p.treeId);
      delete d.people[k(p.treeId, p.id)];
      for (const [key, r] of Object.entries(d.relationships)) {
        if (r.treeId === p.treeId && (r.fromId === p.id || r.toId === p.id)) delete d.relationships[key];
      }
    });
  },

  async uploadPhoto(treeId, personId, file) {
    // Small, because it is stored in the browser.
    const url = await blobToDataUrl(await resizeImage(file, 256));
    commit((d) => {
      requireEditor(d, treeId);
      d.people[k(treeId, personId)].photoUrl = url;
    });
  },

  async removePhoto(p) {
    commit((d) => {
      d.people[k(p.treeId, p.id)].photoUrl = null;
    });
  },

  async addRelationship(treeId, type, fromId, toId, uid) {
    if (fromId === toId) throw new Error('A person cannot be related to themselves.');
    const [a, b] = type === 'partner' ? [fromId, toId].sort() : [fromId, toId];
    const id = relationshipId(type, a, b);
    commit((d) => {
      requireEditor(d, treeId);
      d.relationships[k(treeId, id)] = { id, treeId, type, fromId: a, toId: b, createdBy: uid };
    });
  },

  async removeRelationship(treeId, relId) {
    commit((d) => {
      requireEditor(d, treeId);
      delete d.relationships[k(treeId, relId)];
    });
  },

  async createInvite(tree, role, uid) {
    const id = newId() + newId();
    commit((d) => {
      d.invites[id] = { id, treeId: tree.id, treeName: tree.name, role, createdBy: uid, expiresAtMs: Date.now() + INVITE_DAYS * 86400000 };
    });
    return id;
  },

  async getInvite(inviteId) {
    return db.invites[inviteId] ?? null;
  },

  async revokeInvite(inviteId) {
    commit((d) => {
      delete d.invites[inviteId];
    });
  },

  async acceptInvite(invite, user) {
    commit((d) => {
      if (d.members[k(invite.treeId, user.uid)]) return;
      d.members[k(invite.treeId, user.uid)] = {
        uid: user.uid,
        treeId: invite.treeId,
        role: invite.role,
        displayName: user.displayName ?? 'Family member',
        inviteId: invite.id,
      };
    });
  },

  async setMemberRole(treeId, uid, role) {
    commit((d) => {
      d.members[k(treeId, uid)].role = role;
    });
  },

  async removeMember(treeId, uid) {
    commit((d) => {
      delete d.members[k(treeId, uid)];
    });
  },

  async requestLink(from, to, uid) {
    const id = newId();
    commit((d) => {
      requireEditor(d, from.treeId);
      d.links[id] = {
        id,
        fromTreeId: from.treeId,
        fromPersonId: from.id,
        fromName: fullName(from),
        toTreeId: to.treeId,
        toPersonId: to.id,
        toName: fullName(to),
        status: 'pending',
        requestedBy: uid,
        respondedBy: null,
      };
    });
  },

  async respondToLink(link, accept, uid) {
    commit((d) => {
      requireEditor(d, link.toTreeId);
      d.links[link.id].status = accept ? 'accepted' : 'declined';
      d.links[link.id].respondedBy = uid;
    });
  },

  async removeLink(linkId) {
    commit((d) => {
      delete d.links[linkId];
    });
  },
};

// ---- Sample family ----------------------------------------------------------

function person(treeId: string, id: string, firstName: string, lastName: string, livedIn: string, isLiving: boolean, linkedUid: string | null): Person {
  return { id, treeId, firstName, lastName, livedIn, isLiving, photoUrl: null, photoPath: null, linkedUid, createdBy: 'seed' };
}

/**
 * Jordan Reyes (you) and partner Maya Chen, with enough relatives to show the
 * visibility window: a 3rd cousin (Nora, also a demo user), a 4th cousin who
 * stays hidden, and Maya's family in her own tree, linked at Maya.
 */
export function sampleFamily(): Db {
  const d: Db = { currentUid: 'jordan', users: {}, trees: {}, members: {}, people: {}, relationships: {}, invites: {}, links: {} };
  const tree = (id: string, name: string, ownerId: string) => {
    d.trees[id] = { id, name, ownerId };
  };
  const member = (treeId: string, uid: string, role: Member['role'], displayName: string) => {
    d.members[k(treeId, uid)] = { uid, treeId, role, displayName };
  };
  const add = (treeId: string, id: string, first: string, last: string, livedIn: string, living = true, uid: string | null = null) => {
    d.people[k(treeId, id)] = person(treeId, id, first, last, livedIn, living, uid);
  };
  const parent = (treeId: string, p: string, c: string) => {
    const id = relationshipId('parent', p, c);
    d.relationships[k(treeId, id)] = { id, treeId, type: 'parent', fromId: p, toId: c, createdBy: 'seed' };
  };
  const partners = (treeId: string, a: string, b: string) => {
    const [x, y] = [a, b].sort();
    const id = relationshipId('partner', x, y);
    d.relationships[k(treeId, id)] = { id, treeId, type: 'partner', fromId: x, toId: y, createdBy: 'seed' };
  };
  const user = (uid: string, displayName: string, homeTreeId: string, selfPersonId: string) => {
    d.users[uid] = { uid, displayName, photoURL: null, homeTreeId, selfPersonId };
  };

  // Reyes family tree (Jordan's).
  const R = 'reyes';
  tree(R, 'Reyes family', 'jordan');
  add(R, 'jordan', 'Jordan', 'Reyes', 'Queens, New York, United States', true, 'jordan');
  add(R, 'maya', 'Maya', 'Chen', 'Queens, New York, United States');
  partners(R, 'jordan', 'maya');
  add(R, 'sofia', 'Sofia', 'Reyes', 'Queens, New York, United States');
  parent(R, 'jordan', 'sofia');
  parent(R, 'maya', 'sofia');
  add(R, 'luis', 'Luis', 'Reyes', 'San Juan, Puerto Rico');
  add(R, 'elena', 'Elena', 'Ortiz', 'San Juan, Puerto Rico');
  partners(R, 'luis', 'elena');
  for (const kid of ['jordan', 'ana']) {
    if (kid === 'ana') add(R, 'ana', 'Ana', 'Reyes', 'Miami, Florida, United States');
    parent(R, 'luis', kid);
    parent(R, 'elena', kid);
  }
  add(R, 'leo', 'Leo', 'Reyes', 'Miami, Florida, United States');
  parent(R, 'ana', 'leo');
  // Dad's side.
  add(R, 'miguel', 'Miguel', 'Reyes', 'Ponce, Puerto Rico', false);
  add(R, 'rosa', 'Rosa', 'Reyes', 'Ponce, Puerto Rico', false);
  partners(R, 'miguel', 'rosa');
  for (const kid of ['luis', 'tomas']) {
    if (kid === 'tomas') add(R, 'tomas', 'Tomás', 'Reyes', 'Ponce, Puerto Rico');
    parent(R, 'miguel', kid);
    parent(R, 'rosa', kid);
  }
  add(R, 'carmen', 'Carmen', 'Díaz', 'Ponce, Puerto Rico');
  partners(R, 'tomas', 'carmen');
  add(R, 'diego', 'Diego', 'Reyes', 'Orlando, Florida, United States');
  parent(R, 'tomas', 'diego');
  parent(R, 'carmen', 'diego');
  // Mom's side.
  add(R, 'jose', 'José', 'Ortiz', 'Mayagüez, Puerto Rico', false);
  add(R, 'lucia', 'Lucía', 'Ortiz', 'Mayagüez, Puerto Rico');
  partners(R, 'jose', 'lucia');
  parent(R, 'jose', 'elena');
  parent(R, 'lucia', 'elena');
  // Great-grandparents and a 2nd cousin.
  add(R, 'rafael', 'Rafael', 'Reyes', 'Ponce, Puerto Rico', false);
  parent(R, 'rafael', 'miguel');
  add(R, 'ines', 'Inés', 'Reyes', 'Ponce, Puerto Rico', false);
  parent(R, 'rafael', 'ines');
  add(R, 'pablo', 'Pablo', 'Vega', 'Bronx, New York, United States', false);
  parent(R, 'ines', 'pablo');
  add(R, 'clara', 'Clara', 'Vega', 'Bronx, New York, United States');
  parent(R, 'pablo', 'clara');
  // Great-great-grandfather (shared with a 3rd cousin) and the 3rd cousin.
  add(R, 'antonio', 'Antonio', 'Reyes', 'Ponce, Puerto Rico', false);
  parent(R, 'antonio', 'rafael');
  add(R, 'teresa', 'Teresa', 'Reyes', 'Ponce, Puerto Rico', false);
  parent(R, 'antonio', 'teresa');
  add(R, 'marta', 'Marta', 'Luna', 'Chicago, Illinois, United States', false);
  parent(R, 'teresa', 'marta');
  add(R, 'hector', 'Héctor', 'Luna', 'Chicago, Illinois, United States');
  parent(R, 'marta', 'hector');
  add(R, 'nora', 'Nora', 'Luna', 'Chicago, Illinois, United States', true, 'nora');
  parent(R, 'hector', 'nora');
  // One more generation up: a 4th cousin, hidden from Jordan.
  add(R, 'francisco', 'Francisco', 'Reyes', 'Seville, Spain', false);
  parent(R, 'francisco', 'antonio');
  add(R, 'isabel', 'Isabel', 'Reyes', 'Seville, Spain', false);
  parent(R, 'francisco', 'isabel');
  add(R, 'ramon', 'Ramón', 'Mora', 'Seville, Spain', false);
  parent(R, 'isabel', 'ramon');
  add(R, 'alba', 'Alba', 'Mora', 'Seville, Spain', false);
  parent(R, 'ramon', 'alba');
  add(R, 'jaime', 'Jaime', 'Mora', 'Madrid, Spain');
  parent(R, 'alba', 'jaime');
  add(R, 'felix', 'Félix', 'Mora', 'Madrid, Spain');
  parent(R, 'jaime', 'felix');

  // Chen family tree (Maya's), linked to the Reyes tree at Maya.
  const C = 'chen';
  tree(C, 'Chen family', 'maya');
  add(C, 'maya', 'Maya', 'Chen', 'Queens, New York, United States', true, 'maya');
  add(C, 'wei', 'Wei', 'Chen', 'Vancouver, British Columbia, Canada');
  add(C, 'grace', 'Grace', 'Chen', 'Vancouver, British Columbia, Canada');
  partners(C, 'wei', 'grace');
  for (const kid of ['maya', 'ben']) {
    if (kid === 'ben') add(C, 'ben', 'Ben', 'Chen', 'Seattle, Washington, United States');
    parent(C, 'wei', kid);
    parent(C, 'grace', kid);
  }
  add(C, 'lily', 'Lily', 'Chen', 'Seattle, Washington, United States');
  parent(C, 'ben', 'lily');
  add(C, 'henry', 'Henry', 'Chen', 'Kowloon, Hong Kong', false);
  add(C, 'ruth', 'Ruth', 'Chen', 'Vancouver, British Columbia, Canada');
  partners(C, 'henry', 'ruth');
  parent(C, 'henry', 'wei');
  parent(C, 'ruth', 'wei');
  add(C, 'amy', 'Amy', 'Chen', 'Toronto, Ontario, Canada');
  parent(C, 'henry', 'amy');
  parent(C, 'ruth', 'amy');
  add(C, 'kevin', 'Kevin', 'Lam', 'Toronto, Ontario, Canada');
  parent(C, 'amy', 'kevin');

  d.links.l1 = {
    id: 'l1',
    fromTreeId: R,
    fromPersonId: 'maya',
    fromName: 'Maya Chen',
    toTreeId: C,
    toPersonId: 'maya',
    toName: 'Maya Chen',
    status: 'accepted',
    requestedBy: 'jordan',
    respondedBy: 'maya',
  };

  member(R, 'jordan', 'owner', 'Jordan Reyes');
  member(R, 'maya', 'editor', 'Maya Chen');
  member(R, 'nora', 'viewer', 'Nora Luna');
  member(C, 'maya', 'owner', 'Maya Chen');
  member(C, 'jordan', 'editor', 'Jordan Reyes');
  user('jordan', 'Jordan Reyes', R, 'jordan');
  user('maya', 'Maya Chen', C, 'maya');
  user('nora', 'Nora Luna', R, 'nora');
  return d;
}
