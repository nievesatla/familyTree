// Run with: npm run test:rules (starts the Firestore emulator; needs Java).
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import {
  Timestamp,
  collection,
  collectionGroup,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-familytree',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  });
});
afterAll(() => env.cleanup());
beforeEach(() => env.clearFirestore());

const db = (uid: string) => env.authenticatedContext(uid).firestore();

const person = (treeId: string, uid: string, extra: Record<string, unknown> = {}) => ({
  treeId,
  firstName: 'Ana',
  lastName: 'Nieves',
  livedIn: 'Ponce',
  isLiving: true,
  discoverable: false,
  searchTokens: ['an', 'ana'],
  photoUrl: null,
  photoPath: null,
  linkedUid: null,
  createdBy: uid,
  createdAt: serverTimestamp(),
  updatedAt: serverTimestamp(),
  ...extra,
});

async function createTree(uid: string, treeId = 't1', discoverable = false) {
  const d = db(uid);
  const batch = writeBatch(d);
  batch.set(doc(d, 'trees', treeId), { name: 'Nieves family', ownerId: uid, discoverable, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  batch.set(doc(d, 'trees', treeId, 'members', uid), { uid, treeId, role: 'owner', displayName: uid, joinedAt: serverTimestamp(), inviteId: null });
  await batch.commit();
}

async function seedMember(treeId: string, uid: string, role: string) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'trees', treeId, 'members', uid), { uid, treeId, role, displayName: uid, inviteId: null });
  });
}

describe('trees and members', () => {
  it('lets a user create a tree with themselves as owner', async () => {
    await assertSucceeds(createTree('alex'));
  });

  it('refuses a tree without the owner membership', async () => {
    await assertFails(setDoc(doc(db('alex'), 'trees', 't1'), { name: 'x', ownerId: 'alex', discoverable: false }));
  });

  it('refuses making yourself owner of someone else\'s tree', async () => {
    await createTree('alex');
    await assertFails(
      setDoc(doc(db('eve'), 'trees', 't1', 'members', 'eve'), { uid: 'eve', treeId: 't1', role: 'owner', displayName: 'eve', inviteId: null }),
    );
  });

  it('hides trees from non-members', async () => {
    await createTree('alex');
    await assertFails(getDoc(doc(db('eve'), 'trees', 't1')));
    await assertSucceeds(getDoc(doc(db('alex'), 'trees', 't1')));
  });

  it('lets you list your own memberships across trees', async () => {
    await createTree('alex');
    await assertSucceeds(getDocs(query(collectionGroup(db('alex'), 'members'), where('uid', '==', 'alex'))));
    await assertFails(getDocs(query(collectionGroup(db('eve'), 'members'), where('uid', '==', 'alex'))));
  });
});

describe('first sign-in setup (mirrors ensureUserProfile)', () => {
  it('creates a home tree, then the person for you and your profile', async () => {
    await createTree('alex', 'home');
    const d = db('alex');
    const batch = writeBatch(d);
    batch.set(doc(d, 'trees', 'home', 'people', 'me'), person('home', 'alex', { linkedUid: 'alex' }));
    batch.set(doc(d, 'users', 'alex'), { uid: 'alex', homeTreeId: 'home', selfPersonId: 'me' });
    await assertSucceeds(batch.commit());
  });
});

describe('invites', () => {
  beforeEach(async () => {
    await createTree('alex');
    await setDoc(doc(db('alex'), 'invites', 'inv1'), {
      treeId: 't1', treeName: 'Nieves family', role: 'editor', createdBy: 'alex', createdAt: serverTimestamp(),
      expiresAt: Timestamp.fromMillis(Date.now() + 86400000),
    });
  });

  it('lets someone with the invite join with its role', async () => {
    await assertSucceeds(
      setDoc(doc(db('mom'), 'trees', 't1', 'members', 'mom'), { uid: 'mom', treeId: 't1', role: 'editor', displayName: 'Mom', inviteId: 'inv1' }),
    );
  });

  it('refuses a higher role than the invite gives', async () => {
    await assertFails(
      setDoc(doc(db('mom'), 'trees', 't1', 'members', 'mom'), { uid: 'mom', treeId: 't1', role: 'owner', displayName: 'Mom', inviteId: 'inv1' }),
    );
  });

  it('refuses an expired invite', async () => {
    await env.withSecurityRulesDisabled((ctx) =>
      updateDoc(doc(ctx.firestore(), 'invites', 'inv1'), { expiresAt: Timestamp.fromMillis(Date.now() - 1000) }),
    );
    await assertFails(
      setDoc(doc(db('mom'), 'trees', 't1', 'members', 'mom'), { uid: 'mom', treeId: 't1', role: 'editor', displayName: 'Mom', inviteId: 'inv1' }),
    );
  });

  it('only lets the owner create invites', async () => {
    await seedMember('t1', 'mom', 'editor');
    await assertFails(
      setDoc(doc(db('mom'), 'invites', 'inv2'), {
        treeId: 't1', treeName: 'x', role: 'editor', createdBy: 'mom', createdAt: serverTimestamp(),
        expiresAt: Timestamp.fromMillis(Date.now() + 86400000),
      }),
    );
  });
});

describe('people', () => {
  beforeEach(() => createTree('alex'));

  it('lets editors add people and viewers only read', async () => {
    await seedMember('t1', 'mom', 'editor');
    await seedMember('t1', 'cousin', 'viewer');
    await assertSucceeds(setDoc(doc(db('mom'), 'trees', 't1', 'people', 'p1'), person('t1', 'mom')));
    await assertFails(setDoc(doc(db('cousin'), 'trees', 't1', 'people', 'p2'), person('t1', 'cousin')));
    await assertSucceeds(getDoc(doc(db('cousin'), 'trees', 't1', 'people', 'p1')));
    await assertFails(getDoc(doc(db('eve'), 'trees', 't1', 'people', 'p1')));
  });

  it('requires a first name', async () => {
    await assertFails(setDoc(doc(db('alex'), 'trees', 't1', 'people', 'p1'), person('t1', 'alex', { firstName: '' })));
  });

  it('never lets a living person be discoverable', async () => {
    await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), 'trees', 't1'), { discoverable: true }));
    await assertFails(setDoc(doc(db('alex'), 'trees', 't1', 'people', 'p1'), person('t1', 'alex', { discoverable: true })));
    await assertSucceeds(
      setDoc(doc(db('alex'), 'trees', 't1', 'people', 'p2'), person('t1', 'alex', { discoverable: true, isLiving: false })),
    );
  });

  it('does not let you mark a record as someone else', async () => {
    await assertFails(setDoc(doc(db('alex'), 'trees', 't1', 'people', 'p1'), person('t1', 'alex', { linkedUid: 'mom' })));
    await assertSucceeds(setDoc(doc(db('alex'), 'trees', 't1', 'people', 'p2'), person('t1', 'alex', { linkedUid: 'alex' })));
  });

  it('turns on discoverable for a tree and its deceased people in one batch', async () => {
    await setDoc(doc(db('alex'), 'trees', 't1', 'people', 'p1'), person('t1', 'alex', { isLiving: false }));
    const d = db('alex');
    const batch = writeBatch(d);
    batch.update(doc(d, 'trees', 't1'), { discoverable: true, updatedAt: serverTimestamp() });
    batch.update(doc(d, 'trees', 't1', 'people', 'p1'), { discoverable: true });
    await assertSucceeds(batch.commit());
  });

  it('lets anyone signed in search discoverable people, and nothing else', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const f = ctx.firestore();
      await setDoc(doc(f, 'trees', 't1'), { name: 'x', ownerId: 'alex', discoverable: true });
      await setDoc(doc(f, 'trees', 't1', 'people', 'p1'), person('t1', 'alex', { isLiving: false, discoverable: true }));
      await setDoc(doc(f, 'trees', 't1', 'people', 'p2'), person('t1', 'alex'));
    });
    const q = query(collectionGroup(db('eve'), 'people'), where('discoverable', '==', true), where('searchTokens', 'array-contains', 'ana'));
    await assertSucceeds(getDocs(q));
    await assertFails(getDocs(query(collectionGroup(db('eve'), 'people'), where('searchTokens', 'array-contains', 'ana'))));
  });
});

describe('relationships', () => {
  beforeEach(async () => {
    await createTree('alex');
    await setDoc(doc(db('alex'), 'trees', 't1', 'people', 'a'), person('t1', 'alex'));
    await setDoc(doc(db('alex'), 'trees', 't1', 'people', 'b'), person('t1', 'alex'));
  });

  it('accepts a well-formed relationship', async () => {
    await assertSucceeds(
      setDoc(doc(db('alex'), 'trees', 't1', 'relationships', 'parent_a_b'), {
        treeId: 't1', type: 'parent', fromId: 'a', toId: 'b', createdBy: 'alex', createdAt: serverTimestamp(),
      }),
    );
  });

  it('refuses relationships to people who are not in the tree', async () => {
    await assertFails(
      setDoc(doc(db('alex'), 'trees', 't1', 'relationships', 'parent_a_zz'), {
        treeId: 't1', type: 'parent', fromId: 'a', toId: 'zz', createdBy: 'alex', createdAt: serverTimestamp(),
      }),
    );
  });
});

describe('person links', () => {
  beforeEach(async () => {
    await createTree('alex', 'A');
    await createTree('ella', 'B');
    await setDoc(doc(db('alex'), 'trees', 'A', 'people', 'gma'), person('A', 'alex', { isLiving: false }));
    await setDoc(doc(db('ella'), 'trees', 'B', 'people', 'gma2'), person('B', 'ella', { isLiving: false }));
  });

  const link = {
    fromTreeId: 'A', fromPersonId: 'gma', fromName: 'Ana Nieves', toTreeId: 'B', toPersonId: 'gma2', toName: 'Ana Nieves',
    status: 'pending', requestedBy: 'alex', respondedBy: null,
  };

  it('refuses linking to a record you cannot see', async () => {
    await assertFails(setDoc(doc(db('alex'), 'personLinks', 'l1'), { ...link, createdAt: serverTimestamp() }));
  });

  it('allows linking to a discoverable record, and the other side accepts', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await updateDoc(doc(ctx.firestore(), 'trees', 'B'), { discoverable: true });
      await updateDoc(doc(ctx.firestore(), 'trees', 'B', 'people', 'gma2'), { discoverable: true });
    });
    await assertSucceeds(setDoc(doc(db('alex'), 'personLinks', 'l1'), { ...link, createdAt: serverTimestamp() }));
    // The requester can't accept their own request.
    await assertFails(updateDoc(doc(db('alex'), 'personLinks', 'l1'), { status: 'accepted', respondedBy: 'alex' }));
    await assertSucceeds(updateDoc(doc(db('ella'), 'personLinks', 'l1'), { status: 'accepted', respondedBy: 'ella' }));
    await assertSucceeds(getDocs(query(collection(db('ella'), 'personLinks'), where('toTreeId', '==', 'B'))));
    await assertSucceeds(getDocs(query(collection(db('alex'), 'personLinks'), where('fromTreeId', '==', 'A'))));
    await assertFails(getDocs(query(collection(db('eve'), 'personLinks'), where('fromTreeId', '==', 'A'))));
  });
});
