import type { Person, Relationship } from './types';

/** Tiny builder for test families, all in one tree unless given. */
export function family(treeId = 't1') {
  const people: Person[] = [];
  const relationships: Relationship[] = [];
  const add = (id: string, extra: Partial<Person> = {}) => {
    people.push({
      id,
      treeId,
      firstName: id,
      lastName: 'Test',
      livedIn: '',
      isLiving: true,
      photoUrl: null,
      photoPath: null,
      linkedUid: null,
      discoverable: false,
      searchTokens: [],
      createdBy: 'u',
      ...extra,
    });
    return id;
  };
  const child = (parent: string, kid: string) =>
    relationships.push({ id: `parent_${parent}_${kid}`, treeId, type: 'parent', fromId: parent, toId: kid, createdBy: 'u' });
  const partners = (a: string, b: string) =>
    relationships.push({ id: `partner_${a}_${b}`, treeId, type: 'partner', fromId: a, toId: b, createdBy: 'u' });
  /** Adds a chain of descendants under `from`, returns the last id. */
  const line = (from: string, ...ids: string[]) => {
    let cur = from;
    for (const id of ids) {
      add(id);
      child(cur, id);
      cur = id;
    }
    return cur;
  };
  return { people, relationships, add, child, partners, line };
}
